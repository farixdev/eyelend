// Eyelend virtual camera: a DirectShow capture source written from scratch.
// It reads frames the desktop app places in shared memory and hands them to
// whichever program opened the camera. It has no network or disk access.
// Copyright (c) 2026 Faris (@farixdev). MIT License.
#define WIN32_LEAN_AND_MEAN
#include <windows.h>
#include <initguid.h>
#include <objbase.h>
#include <olectl.h>
#include <dshow.h>
#include <dvdmedia.h>
#include <ks.h>
#include <ksmedia.h>
#include <ksproxy.h>
#include <timeapi.h>
#include <new>
#include "eyelend_shared.h"
#include "convert.h"
#include "splash.h"  // generated: kSplash[], kSplashW, kSplashH

#define CAM_NAME L"Eyelend Camera"
// {7E1D5A3C-4B0E-4C7D-9A52-E7E1E9D0CA01}
static const GUID CLSID_Eyelend = {0x7e1d5a3c, 0x4b0e, 0x4c7d, {0x9a, 0x52, 0xe7, 0xe1, 0xe9, 0xd0, 0xca, 0x01}};
static const wchar_t* kClsid = L"{7E1D5A3C-4B0E-4C7D-9A52-E7E1E9D0CA01}";
static const wchar_t* kCategory = L"{860BB310-5D01-11D0-BD3B-00A0C911CE86}";
static const GUID SUB_NV12 = {0x3231564E, 0, 0x10, {0x80, 0, 0, 0xaa, 0, 0x38, 0x9b, 0x71}};
static const GUID SUB_I420 = {0x30323449, 0, 0x10, {0x80, 0, 0, 0xaa, 0, 0x38, 0x9b, 0x71}};

static HINSTANCE g_inst;
static volatile LONG g_objects;

struct Lock { CRITICAL_SECTION& c; explicit Lock(CRITICAL_SECTION& x) : c(x) { EnterCriticalSection(&c); } ~Lock() { LeaveCriticalSection(&c); } };

// ---------------------------------------------------------------- media types
static void freeMt(AM_MEDIA_TYPE& m) {
  if (m.pbFormat) CoTaskMemFree(m.pbFormat);
  if (m.pUnk) m.pUnk->Release();
  memset(&m, 0, sizeof m);
}
static HRESULT copyMt(AM_MEDIA_TYPE& d, const AM_MEDIA_TYPE& s) {
  d = s; d.pbFormat = nullptr; d.cbFormat = 0;
  if (s.cbFormat && s.pbFormat) {
    d.pbFormat = (BYTE*)CoTaskMemAlloc(s.cbFormat);
    if (!d.pbFormat) { memset(&d, 0, sizeof d); return E_OUTOFMEMORY; }
    memcpy(d.pbFormat, s.pbFormat, s.cbFormat); d.cbFormat = s.cbFormat;
  }
  if (d.pUnk) d.pUnk->AddRef();
  return S_OK;
}
static AM_MEDIA_TYPE* newMt(const AM_MEDIA_TYPE& s) {
  AM_MEDIA_TYPE* m = (AM_MEDIA_TYPE*)CoTaskMemAlloc(sizeof *m);
  if (m && FAILED(copyMt(*m, s))) { CoTaskMemFree(m); m = nullptr; }
  return m;
}

struct Mode { int w, h, fps; };
static const Mode kModes[] = {
  {1920, 1080, 30}, {1280, 720, 30}, {960, 540, 30}, {640, 480, 30}, {640, 360, 30}, {1920, 1080, 60}, {1280, 720, 60}};
static const int kTypes = (int)(sizeof kModes / sizeof *kModes) * OUT_COUNT;

static HRESULT buildMt(int i, AM_MEDIA_TYPE& m) {
  memset(&m, 0, sizeof m);
  if (i < 0) return E_INVALIDARG;
  if (i >= kTypes) return VFW_S_NO_MORE_ITEMS;
  const Mode& k = kModes[i / OUT_COUNT]; const OutFmt f = (OutFmt)(i % OUT_COUNT);
  VIDEOINFOHEADER* v = (VIDEOINFOHEADER*)CoTaskMemAlloc(sizeof *v);
  if (!v) return E_OUTOFMEMORY;
  memset(v, 0, sizeof *v);
  v->bmiHeader.biSize = sizeof(BITMAPINFOHEADER);
  v->bmiHeader.biWidth = k.w; v->bmiHeader.biHeight = k.h; v->bmiHeader.biPlanes = 1;
  v->bmiHeader.biSizeImage = (DWORD)outSize(f, k.w, k.h);
  v->AvgTimePerFrame = 10000000 / k.fps;
  v->dwBitRate = v->bmiHeader.biSizeImage * 8 * k.fps;
  switch (f) {
    case OUT_NV12: m.subtype = SUB_NV12; v->bmiHeader.biBitCount = 12; v->bmiHeader.biCompression = SUB_NV12.Data1; break;
    case OUT_I420: m.subtype = SUB_I420; v->bmiHeader.biBitCount = 12; v->bmiHeader.biCompression = SUB_I420.Data1; break;
    case OUT_YUY2: m.subtype = MEDIASUBTYPE_YUY2; v->bmiHeader.biBitCount = 16; v->bmiHeader.biCompression = MEDIASUBTYPE_YUY2.Data1; break;
    default: m.subtype = MEDIASUBTYPE_RGB24; v->bmiHeader.biBitCount = 24; v->bmiHeader.biCompression = BI_RGB;
  }
  m.majortype = MEDIATYPE_Video; m.formattype = FORMAT_VideoInfo;
  m.bFixedSizeSamples = TRUE; m.lSampleSize = v->bmiHeader.biSizeImage;
  m.pbFormat = (BYTE*)v; m.cbFormat = sizeof *v;
  return S_OK;
}

struct Fmt { OutFmt f; int stride, w, h; bool bottomUp; LONGLONG interval; size_t bytes; };
static bool parseMt(const AM_MEDIA_TYPE* m, Fmt& o) {
  if (!m || m->majortype != MEDIATYPE_Video || !m->pbFormat) return false;
  const BITMAPINFOHEADER* b; RECT tgt, src;
  if (m->formattype == FORMAT_VideoInfo && m->cbFormat >= sizeof(VIDEOINFOHEADER)) {
    const VIDEOINFOHEADER* v = (const VIDEOINFOHEADER*)m->pbFormat; b = &v->bmiHeader; o.interval = v->AvgTimePerFrame; tgt = v->rcTarget; src = v->rcSource;
  } else if (m->formattype == FORMAT_VideoInfo2 && m->cbFormat >= sizeof(VIDEOINFOHEADER2)) {
    const VIDEOINFOHEADER2* v = (const VIDEOINFOHEADER2*)m->pbFormat; b = &v->bmiHeader; o.interval = v->AvgTimePerFrame; tgt = v->rcTarget; src = v->rcSource;
  } else return false;
  if (m->subtype == SUB_NV12) o.f = OUT_NV12; else if (m->subtype == SUB_I420) o.f = OUT_I420;
  else if (m->subtype == MEDIASUBTYPE_YUY2) o.f = OUT_YUY2; else if (m->subtype == MEDIASUBTYPE_RGB24) o.f = OUT_RGB24; else return false;
  if (b->biHeight == INT_MIN) return false;
  o.stride = b->biWidth; o.w = b->biWidth; o.h = abs(b->biHeight); o.bottomUp = b->biHeight > 0;
  const int tw = tgt.right - tgt.left, sw = src.right - src.left;
  if (tw > 0 && tw < o.w) o.w = tw; else if (sw > 0 && sw < o.w) o.w = sw;
  if (o.interval < 10000000 / 60) o.interval = 10000000 / (o.interval > 0 ? 60 : 30);
  if (o.interval > 10000000) o.interval = 10000000;
  if (o.w < 16 || o.h < 16 || o.stride > 8192 || o.w > 1920 || o.h > 1088 || (o.w | o.h | o.stride) & 1) return false;
  o.bytes = outSize(o.f, o.stride, o.h);
  return true;
}

// ---------------------------------------------------------------- frame source
class FrameSource {
  HANDLE map = nullptr; EylHeader* hdr = nullptr; EylClient* me = nullptr;
  ULONGLONG lastTry = 0;
  Image splash, src; bool haveSrc = false;
  uint32_t srcSeq = 0, outSeq = 0, outFlags = ~0u; int outKind = -1;
  Composer comp; char exe[40] = {};

  void close() {
    if (me) { InterlockedExchange(&me->pid, 0); me = nullptr; }
    if (hdr) UnmapViewOfFile(hdr); if (map) CloseHandle(map);
    hdr = nullptr; map = nullptr;
  }
  void open() {
    const ULONGLONG now = GetTickCount64();
    if (hdr || (lastTry && now - lastTry < 500)) return;
    lastTry = now;
    map = OpenFileMappingW(FILE_MAP_READ | FILE_MAP_WRITE, FALSE, EYL_MAP_NAME);
    if (!map) return;
    hdr = (EylHeader*)MapViewOfFile(map, FILE_MAP_READ | FILE_MAP_WRITE, 0, 0, EYL_MAP_SIZE);
    if (!hdr || hdr->magic != EYL_MAGIC || hdr->version != EYL_VERSION) close();
  }
  void checkIn(const Fmt& f) {
    const ULONGLONG now = GetTickCount64();
    if (!me) for (int i = 0; i < EYL_CLIENTS && !me; i++) {
      EylClient& c = hdr->clients[i]; const long was = c.pid;
      const uint64_t t = c.tick;
      if (was && t <= now && now - t < EYL_STALE_MS) continue;
      if (InterlockedCompareExchange(&c.pid, (long)GetCurrentProcessId(), was) != was) continue;
      me = &c; memcpy(c.exe, exe, sizeof exe);
    }
    if (me) { me->width = f.w; me->height = f.h; me->fps = (uint32_t)(10000000 / f.interval); me->tick = now; }
  }
  bool alive() { if (!hdr) return false; const ULONGLONG n = GetTickCount64(), b = hdr->heartbeat; return b >= n || n - b < EYL_STALE_MS; }

  bool pull() {
    for (int attempt = 0; attempt < 4; attempt++) {
      const uint32_t seq = hdr->seq; if (!seq) return false;
      if (haveSrc && seq == srcSeq) return true;
      const uint32_t i = hdr->latest; if (i >= EYL_SLOTS) return false;
      EylSlot& s = hdr->slots[i];
      const uint32_t lk = s.lock; MemoryBarrier();
      const uint32_t w = s.width, h = s.height, f = s.format;
      if (lk & 1) { Sleep(0); continue; }
      if (w < 16 || h < 16 || w > EYL_MAX_W * 1u || h > EYL_MAX_W * 1u || (w | h) & 1 || (size_t)w * h * 3 / 2 > EYL_SLOT_SIZE) return false;
      if (!src.size(w, h)) return false;
      const uint8_t* p = (const uint8_t*)hdr + EYL_DATA_OFF + (size_t)i * EYL_SLOT_SIZE;
      if (f == EYL_FMT_I420) {
        memcpy(src.y(), p, (size_t)w * h);
        const uint8_t *u = p + (size_t)w * h, *v = u + (size_t)w * h / 4; uint8_t* o = src.uv();
        for (size_t k = 0, n = (size_t)w * h / 4; k < n; k++) { o[2 * k] = u[k]; o[2 * k + 1] = v[k]; }
      } else memcpy(src.b.p, p, (size_t)w * h * 3 / 2);
      MemoryBarrier();
      if (s.lock != lk) { haveSrc = false; continue; }
      srcSeq = seq; haveSrc = true; return true;
    }
    return haveSrc;
  }
  void loadSplash() {  // run-length coded: count, value
    if (splash.w) return;
    if (!splash.size(kSplashW, kSplashH)) return;
    size_t o = 0; const size_t n = (size_t)kSplashW * kSplashH * 3 / 2;
    for (size_t i = 0; i + 1 < sizeof kSplash; i += 2) for (int k = 0; k < kSplash[i] && o < n; k++) splash.b.p[o++] = kSplash[i + 1];
  }
 public:
  Image out;
  FrameSource() {
    char p[MAX_PATH] = {}; GetModuleFileNameA(nullptr, p, MAX_PATH - 1);
    const char* b = strrchr(p, '\\'); lstrcpynA(exe, b ? b + 1 : p, sizeof exe);
  }
  ~FrameSource() { close(); }
  uint32_t seq() { return hdr ? hdr->seq : 0; }
  void render(const Fmt& f) {
    open(); if (hdr) checkIn(f);
    const bool live = alive() && pull();
    const uint32_t flags = live ? hdr->flags : 0;
    const bool resized = out.w != f.w || out.h != f.h;
    if (!resized && outKind == (int)live && (!live || (outSeq == srcSeq && outFlags == flags))) return;
    if (!live) loadSplash();
    if (!out.size(f.w, f.h)) return;
    if (comp.compose(live ? src : splash, out, flags & EYL_FLAG_MIRROR, flags & EYL_FLAG_FILL)) {
      outKind = live; outSeq = srcSeq; outFlags = flags;
    }
  }
};

// ---------------------------------------------------------------- enumerators
class EnumMt : public IEnumMediaTypes {
  LONG ref = 1; int pos; AM_MEDIA_TYPE only{}; bool single;
 public:
  EnumMt(int p, const AM_MEDIA_TYPE* one) : pos(p), single(one != nullptr) { if (one) copyMt(only, *one); InterlockedIncrement(&g_objects); }
  virtual ~EnumMt() { freeMt(only); InterlockedDecrement(&g_objects); }
  STDMETHODIMP QueryInterface(REFIID r, void** o) override {
    if (!o) return E_POINTER;
    if (r == IID_IUnknown || r == IID_IEnumMediaTypes) { *o = static_cast<IEnumMediaTypes*>(this); AddRef(); return S_OK; }
    *o = nullptr; return E_NOINTERFACE;
  }
  STDMETHODIMP_(ULONG) AddRef() override { return InterlockedIncrement(&ref); }
  STDMETHODIMP_(ULONG) Release() override { LONG r = InterlockedDecrement(&ref); if (!r) delete this; return r; }
  STDMETHODIMP Next(ULONG n, AM_MEDIA_TYPE** o, ULONG* got) override {
    if (!o || (n > 1 && !got)) return E_POINTER;
    ULONG c = 0;
    while (c < n) {
      AM_MEDIA_TYPE t{};
      if (single) { if (pos > 0 || FAILED(copyMt(t, only))) break; }
      else if (buildMt(pos, t) != S_OK) break;
      o[c] = newMt(t); freeMt(t); if (!o[c]) break;
      c++; pos++;
    }
    if (got) *got = c;
    return c == n ? S_OK : S_FALSE;
  }
  STDMETHODIMP Skip(ULONG n) override { const int m = single ? 1 : kTypes; if (n > (ULONG)(m - pos)) { pos = m; return S_FALSE; } pos += n; return S_OK; }
  STDMETHODIMP Reset() override { pos = 0; return S_OK; }
  STDMETHODIMP Clone(IEnumMediaTypes** o) override { if (!o) return E_POINTER; *o = new (std::nothrow) EnumMt(pos, single ? &only : nullptr); return *o ? S_OK : E_OUTOFMEMORY; }
};

class EnumPins : public IEnumPins {
  LONG ref = 1; IPin* pin; int pos;
 public:
  EnumPins(IPin* p, int at) : pin(p), pos(at) { pin->AddRef(); InterlockedIncrement(&g_objects); }
  virtual ~EnumPins() { pin->Release(); InterlockedDecrement(&g_objects); }
  STDMETHODIMP QueryInterface(REFIID r, void** o) override {
    if (!o) return E_POINTER;
    if (r == IID_IUnknown || r == IID_IEnumPins) { *o = static_cast<IEnumPins*>(this); AddRef(); return S_OK; }
    *o = nullptr; return E_NOINTERFACE;
  }
  STDMETHODIMP_(ULONG) AddRef() override { return InterlockedIncrement(&ref); }
  STDMETHODIMP_(ULONG) Release() override { LONG r = InterlockedDecrement(&ref); if (!r) delete this; return r; }
  STDMETHODIMP Next(ULONG n, IPin** o, ULONG* got) override {
    if (!o || (n > 1 && !got)) return E_POINTER;
    ULONG c = 0; if (n && pos == 0) { o[0] = pin; pin->AddRef(); pos = 1; c = 1; }
    if (got) *got = c;
    return c == n ? S_OK : S_FALSE;
  }
  STDMETHODIMP Skip(ULONG n) override { if (n > (ULONG)(1 - pos)) { pos = 1; return S_FALSE; } pos += n; return S_OK; }
  STDMETHODIMP Reset() override { pos = 0; return S_OK; }
  STDMETHODIMP Clone(IEnumPins** o) override { if (!o) return E_POINTER; *o = new (std::nothrow) EnumPins(pin, pos); return *o ? S_OK : E_OUTOFMEMORY; }
};

// ---------------------------------------------------------------- filter + pin
class Filter;
class Pin : public IPin, public IAMStreamConfig, public IKsPropertySet, public IQualityControl {
  Filter* f;
  IPin* peer = nullptr; IMemInputPin* sink = nullptr; IMemAllocator* alloc = nullptr;
  AM_MEDIA_TYPE mt{}, pref{}; bool havePref = false;
  HANDLE thread = nullptr, stopEv;
  friend class Filter;
  static DWORD WINAPI entry(void* p) { HRESULT c = CoInitializeEx(nullptr, COINIT_MULTITHREADED); timeBeginPeriod(1); ((Pin*)p)->loop(); timeEndPeriod(1); if (SUCCEEDED(c)) CoUninitialize(); return 0; }
  void loop();
  HRESULT tryConnect(IPin* to, const AM_MEDIA_TYPE* t);
  void dropConnection();
 public:
  explicit Pin(Filter* o) : f(o) { stopEv = CreateEventW(nullptr, TRUE, FALSE, nullptr); }
  virtual ~Pin() { dropConnection(); freeMt(pref); if (stopEv) CloseHandle(stopEv); }
  HRESULT start(); void stop();
  STDMETHODIMP QueryInterface(REFIID r, void** o) override;
  STDMETHODIMP_(ULONG) AddRef() override; STDMETHODIMP_(ULONG) Release() override;
  // IPin
  STDMETHODIMP Connect(IPin*, const AM_MEDIA_TYPE*) override;
  STDMETHODIMP ReceiveConnection(IPin*, const AM_MEDIA_TYPE*) override { return E_UNEXPECTED; }
  STDMETHODIMP Disconnect() override;
  STDMETHODIMP ConnectedTo(IPin** o) override;
  STDMETHODIMP ConnectionMediaType(AM_MEDIA_TYPE* o) override;
  STDMETHODIMP QueryPinInfo(PIN_INFO* o) override;
  STDMETHODIMP QueryDirection(PIN_DIRECTION* o) override { if (!o) return E_POINTER; *o = PINDIR_OUTPUT; return S_OK; }
  STDMETHODIMP QueryId(LPWSTR* o) override { if (!o) return E_POINTER; *o = (LPWSTR)CoTaskMemAlloc(16); if (!*o) return E_OUTOFMEMORY; lstrcpyW(*o, L"Capture"); return S_OK; }
  STDMETHODIMP QueryAccept(const AM_MEDIA_TYPE* m) override { Fmt x; return parseMt(m, x) ? S_OK : S_FALSE; }
  STDMETHODIMP EnumMediaTypes(IEnumMediaTypes** o) override;
  STDMETHODIMP QueryInternalConnections(IPin**, ULONG*) override { return E_NOTIMPL; }
  STDMETHODIMP EndOfStream() override { return E_UNEXPECTED; }
  STDMETHODIMP BeginFlush() override { return E_UNEXPECTED; }
  STDMETHODIMP EndFlush() override { return E_UNEXPECTED; }
  STDMETHODIMP NewSegment(REFERENCE_TIME, REFERENCE_TIME, double) override { return S_OK; }
  // IAMStreamConfig
  STDMETHODIMP SetFormat(AM_MEDIA_TYPE*) override;
  STDMETHODIMP GetFormat(AM_MEDIA_TYPE**) override;
  STDMETHODIMP GetNumberOfCapabilities(int* n, int* s) override { if (!n || !s) return E_POINTER; *n = kTypes; *s = sizeof(VIDEO_STREAM_CONFIG_CAPS); return S_OK; }
  STDMETHODIMP GetStreamCaps(int, AM_MEDIA_TYPE**, BYTE*) override;
  // IKsPropertySet
  STDMETHODIMP Set(REFGUID, ULONG, LPVOID, ULONG, LPVOID, ULONG) override { return E_NOTIMPL; }
  STDMETHODIMP Get(REFGUID s, ULONG id, LPVOID, ULONG, LPVOID d, ULONG n, ULONG* got) override {
    if (s != AMPROPSETID_Pin) return E_PROP_SET_UNSUPPORTED;
    if (id != AMPROPERTY_PIN_CATEGORY) return E_PROP_ID_UNSUPPORTED;
    if (!d && !got) return E_POINTER;
    if (got) *got = sizeof(GUID);
    if (!d) return S_OK;
    if (n < sizeof(GUID)) return E_UNEXPECTED;
    *(GUID*)d = PIN_CATEGORY_CAPTURE; return S_OK;
  }
  STDMETHODIMP QuerySupported(REFGUID s, ULONG id, ULONG* t) override {
    if (s != AMPROPSETID_Pin) return E_PROP_SET_UNSUPPORTED;
    if (id != AMPROPERTY_PIN_CATEGORY) return E_PROP_ID_UNSUPPORTED;
    if (t) *t = KSPROPERTY_SUPPORT_GET;
    return S_OK;
  }
  // IQualityControl
  STDMETHODIMP Notify(IBaseFilter*, Quality) override { return S_OK; }
  STDMETHODIMP SetSink(IQualityControl*) override { return S_OK; }
};

class Filter : public IBaseFilter, public IAMFilterMiscFlags {
  LONG ref = 1;
 public:
  CRITICAL_SECTION cs; FILTER_STATE state = State_Stopped;
  IReferenceClock* clock = nullptr; REFERENCE_TIME t0 = 0;
  IFilterGraph* graph = nullptr; wchar_t name[128];
  Pin pin;
  Filter() : pin(this) { InitializeCriticalSection(&cs); lstrcpyW(name, CAM_NAME); InterlockedIncrement(&g_objects); }
  virtual ~Filter() { pin.stop(); if (clock) clock->Release(); DeleteCriticalSection(&cs); InterlockedDecrement(&g_objects); }
  STDMETHODIMP QueryInterface(REFIID r, void** o) override {
    if (!o) return E_POINTER;
    if (r == IID_IUnknown || r == IID_IPersist || r == IID_IMediaFilter || r == IID_IBaseFilter) *o = static_cast<IBaseFilter*>(this);
    else if (r == IID_IAMFilterMiscFlags) *o = static_cast<IAMFilterMiscFlags*>(this);
    else { *o = nullptr; return E_NOINTERFACE; }
    AddRef(); return S_OK;
  }
  STDMETHODIMP_(ULONG) AddRef() override { return InterlockedIncrement(&ref); }
  STDMETHODIMP_(ULONG) Release() override { LONG r = InterlockedDecrement(&ref); if (!r) delete this; return r; }
  STDMETHODIMP GetClassID(CLSID* c) override { if (!c) return E_POINTER; *c = CLSID_Eyelend; return S_OK; }
  STDMETHODIMP Stop() override { Lock l(cs); pin.stop(); state = State_Stopped; return S_OK; }
  STDMETHODIMP Pause() override {
    Lock l(cs); pin.stop();
    if (state == State_Stopped && pin.alloc) { HRESULT h = pin.alloc->Commit(); if (FAILED(h)) return h; }
    state = State_Paused; return S_OK;
  }
  STDMETHODIMP Run(REFERENCE_TIME t) override {
    Lock l(cs); t0 = t;
    if (state == State_Running) return S_OK;
    if (state == State_Stopped && pin.alloc) { HRESULT h = pin.alloc->Commit(); if (FAILED(h)) return h; }
    HRESULT h = pin.start(); if (FAILED(h)) return h;
    state = State_Running; return S_OK;
  }
  STDMETHODIMP GetState(DWORD, FILTER_STATE* s) override { if (!s) return E_POINTER; *s = state; return state == State_Paused ? VFW_S_CANT_CUE : S_OK; }
  STDMETHODIMP SetSyncSource(IReferenceClock* c) override { Lock l(cs); if (c) c->AddRef(); if (clock) clock->Release(); clock = c; return S_OK; }
  STDMETHODIMP GetSyncSource(IReferenceClock** c) override { if (!c) return E_POINTER; Lock l(cs); *c = clock; if (clock) clock->AddRef(); return S_OK; }
  STDMETHODIMP EnumPins(IEnumPins** o) override { if (!o) return E_POINTER; *o = new (std::nothrow) ::EnumPins(&pin, 0); return *o ? S_OK : E_OUTOFMEMORY; }
  STDMETHODIMP FindPin(LPCWSTR id, IPin** o) override {
    if (!o || !id) return E_POINTER;
    if (lstrcmpW(id, L"Capture")) { *o = nullptr; return VFW_E_NOT_FOUND; }
    *o = &pin; pin.AddRef(); return S_OK;
  }
  STDMETHODIMP QueryFilterInfo(FILTER_INFO* i) override { if (!i) return E_POINTER; lstrcpynW(i->achName, name, 128); i->pGraph = graph; if (graph) graph->AddRef(); return S_OK; }
  STDMETHODIMP JoinFilterGraph(IFilterGraph* g, LPCWSTR n) override { Lock l(cs); graph = g; lstrcpynW(name, n ? n : CAM_NAME, 128); return S_OK; }
  STDMETHODIMP QueryVendorInfo(LPWSTR*) override { return E_NOTIMPL; }
  STDMETHODIMP_(ULONG) GetMiscFlags() override { return AM_FILTER_MISC_FLAGS_IS_SOURCE; }
};

STDMETHODIMP Pin::QueryInterface(REFIID r, void** o) {
  if (!o) return E_POINTER;
  if (r == IID_IUnknown || r == IID_IPin) *o = static_cast<IPin*>(this);
  else if (r == IID_IAMStreamConfig) *o = static_cast<IAMStreamConfig*>(this);
  else if (r == IID_IKsPropertySet) *o = static_cast<IKsPropertySet*>(this);
  else if (r == IID_IQualityControl) *o = static_cast<IQualityControl*>(this);
  else { *o = nullptr; return E_NOINTERFACE; }
  AddRef(); return S_OK;
}
STDMETHODIMP_(ULONG) Pin::AddRef() { return f->AddRef(); }
STDMETHODIMP_(ULONG) Pin::Release() { return f->Release(); }

void Pin::dropConnection() {
  if (alloc) { alloc->Decommit(); alloc->Release(); alloc = nullptr; }
  if (sink) { sink->Release(); sink = nullptr; }
  if (peer) { peer->Release(); peer = nullptr; }
  freeMt(mt);
}
HRESULT Pin::tryConnect(IPin* to, const AM_MEDIA_TYPE* t) {
  Fmt x; if (!parseMt(t, x)) return VFW_E_TYPE_NOT_ACCEPTED;
  HRESULT h = copyMt(mt, *t); if (FAILED(h)) return h;
  peer = to; peer->AddRef();
  h = to->ReceiveConnection(this, t);
  if (SUCCEEDED(h)) {
    h = to->QueryInterface(IID_IMemInputPin, (void**)&sink);
    if (SUCCEEDED(h)) {
      ALLOCATOR_PROPERTIES want{}, got{};
      sink->GetAllocatorRequirements(&want);
      if (want.cbAlign <= 0) want.cbAlign = 1;
      if (want.cBuffers < 3) want.cBuffers = 3;
      if (want.cbBuffer < (long)x.bytes) want.cbBuffer = (long)x.bytes;
      for (int own = 0; own < 2; own++) {
        h = own ? CoCreateInstance(CLSID_MemoryAllocator, nullptr, CLSCTX_INPROC_SERVER, IID_IMemAllocator, (void**)&alloc) : sink->GetAllocator(&alloc);
        if (FAILED(h) || !alloc) { alloc = nullptr; continue; }
        h = alloc->SetProperties(&want, &got);
        if (SUCCEEDED(h) && got.cbBuffer < (long)x.bytes) h = E_FAIL;
        if (SUCCEEDED(h)) h = sink->NotifyAllocator(alloc, FALSE);
        if (SUCCEEDED(h)) return S_OK;
        alloc->Release(); alloc = nullptr;
      }
      if (SUCCEEDED(h)) h = VFW_E_NO_ALLOCATOR;
    }
    to->Disconnect();
  }
  dropConnection();
  return h;
}
STDMETHODIMP Pin::Connect(IPin* to, const AM_MEDIA_TYPE* t) {
  if (!to) return E_POINTER;
  Lock l(f->cs);
  if (peer) return VFW_E_ALREADY_CONNECTED;
  if (f->state != State_Stopped) return VFW_E_NOT_STOPPED;
  PIN_DIRECTION d; if (SUCCEEDED(to->QueryDirection(&d)) && d != PINDIR_INPUT) return VFW_E_INVALID_DIRECTION;
  if (t && t->majortype != GUID_NULL && t->subtype != GUID_NULL && t->formattype != GUID_NULL && t->pbFormat) return tryConnect(to, t);
  if (havePref) return tryConnect(to, &pref);
  for (int i = 0; i < kTypes; i++) {
    AM_MEDIA_TYPE m; if (buildMt(i, m) != S_OK) break;
    const bool fits = !t || ((t->majortype == GUID_NULL || t->majortype == m.majortype) && (t->subtype == GUID_NULL || t->subtype == m.subtype) && (t->formattype == GUID_NULL || t->formattype == m.formattype));
    const HRESULT h = fits ? tryConnect(to, &m) : E_FAIL; freeMt(m);
    if (SUCCEEDED(h)) return S_OK;
  }
  return VFW_E_NO_ACCEPTABLE_TYPES;
}
STDMETHODIMP Pin::Disconnect() { Lock l(f->cs); if (f->state != State_Stopped) return VFW_E_NOT_STOPPED; if (!peer) return S_FALSE; dropConnection(); return S_OK; }
STDMETHODIMP Pin::ConnectedTo(IPin** o) { if (!o) return E_POINTER; Lock l(f->cs); *o = peer; if (!peer) return VFW_E_NOT_CONNECTED; peer->AddRef(); return S_OK; }
STDMETHODIMP Pin::ConnectionMediaType(AM_MEDIA_TYPE* o) { if (!o) return E_POINTER; Lock l(f->cs); if (!peer) { memset(o, 0, sizeof *o); return VFW_E_NOT_CONNECTED; } return copyMt(*o, mt); }
STDMETHODIMP Pin::QueryPinInfo(PIN_INFO* o) { if (!o) return E_POINTER; o->pFilter = f; f->AddRef(); o->dir = PINDIR_OUTPUT; lstrcpyW(o->achName, L"Capture"); return S_OK; }
STDMETHODIMP Pin::EnumMediaTypes(IEnumMediaTypes** o) { if (!o) return E_POINTER; Lock l(f->cs); *o = new (std::nothrow) EnumMt(0, havePref ? &pref : nullptr); return *o ? S_OK : E_OUTOFMEMORY; }
STDMETHODIMP Pin::SetFormat(AM_MEDIA_TYPE* m) {
  Lock l(f->cs);
  if (f->state != State_Stopped) return VFW_E_NOT_STOPPED;
  if (!m) { freeMt(pref); havePref = false; return S_OK; }
  Fmt x; if (!parseMt(m, x)) return VFW_E_INVALIDMEDIATYPE;
  AM_MEDIA_TYPE c; HRESULT h = copyMt(c, *m); if (FAILED(h)) return h;
  freeMt(pref); pref = c; havePref = true;
  if (peer && f->graph) {
    IPin* p = peer; p->AddRef();
    if (p->QueryAccept(&pref) == S_OK) h = f->graph->Reconnect(this); else h = VFW_E_INVALIDMEDIATYPE;
    p->Release();
  }
  return h;
}
STDMETHODIMP Pin::GetFormat(AM_MEDIA_TYPE** o) {
  if (!o) return E_POINTER; Lock l(f->cs);
  if (peer) *o = newMt(mt); else if (havePref) *o = newMt(pref);
  else { AM_MEDIA_TYPE m; HRESULT h = buildMt(0, m); if (FAILED(h)) return h; *o = newMt(m); freeMt(m); }
  return *o ? S_OK : E_OUTOFMEMORY;
}
STDMETHODIMP Pin::GetStreamCaps(int i, AM_MEDIA_TYPE** o, BYTE* c) {
  if (!o || !c) return E_POINTER;
  if (i < 0) return E_INVALIDARG; if (i >= kTypes) return S_FALSE;
  AM_MEDIA_TYPE m; HRESULT h = buildMt(i, m); if (FAILED(h)) return h;
  *o = newMt(m); freeMt(m); if (!*o) return E_OUTOFMEMORY;
  const Mode& k = kModes[i / OUT_COUNT]; VIDEO_STREAM_CONFIG_CAPS* v = (VIDEO_STREAM_CONFIG_CAPS*)c; memset(v, 0, sizeof *v);
  SIZE s = {k.w, k.h};
  v->guid = FORMAT_VideoInfo; v->InputSize = s; v->MinCroppingSize = s; v->MaxCroppingSize = s; v->MinOutputSize = s; v->MaxOutputSize = s;
  v->CropGranularityX = v->CropGranularityY = v->CropAlignX = v->CropAlignY = 1;
  v->MinFrameInterval = 10000000 / k.fps; v->MaxFrameInterval = 10000000 / 5;
  v->MinBitsPerSecond = k.w * k.h * 12 * 5; v->MaxBitsPerSecond = (LONG)((LONGLONG)k.w * k.h * 24 * k.fps > 0x7fffffff ? 0x7fffffff : (LONGLONG)k.w * k.h * 24 * k.fps);
  return S_OK;
}
HRESULT Pin::start() {
  if (!sink || !alloc) return S_OK;
  ResetEvent(stopEv);
  thread = CreateThread(nullptr, 0, entry, this, 0, nullptr);
  if (!thread) return E_OUTOFMEMORY;
  SetThreadPriority(thread, THREAD_PRIORITY_ABOVE_NORMAL);
  return S_OK;
}
void Pin::stop() {
  if (thread) {
    SetEvent(stopEv); if (alloc) alloc->Decommit();  // unblocks GetBuffer
    WaitForSingleObject(thread, INFINITE); CloseHandle(thread); thread = nullptr;
    if (alloc && f->state != State_Stopped) alloc->Commit();
  } else if (alloc && f->state == State_Paused) alloc->Decommit();
}
void Pin::loop() {
  FrameSource* fs = new (std::nothrow) FrameSource; if (!fs) return;
  Fmt x; if (!parseMt(&mt, x)) { delete fs; return; }
  LARGE_INTEGER qf, q, last{}; QueryPerformanceFrequency(&qf);
  QueryPerformanceCounter(&q); const LONGLONG origin = q.QuadPart;
  auto since = [&](LONGLONG a) { QueryPerformanceCounter(&q); return (q.QuadPart - a) * 10000000 / qf.QuadPart; };
  uint32_t shown = 0; REFERENCE_TIME prevEnd = -1; LONGLONG frame = 0; bool first = true, stalled = true;
  while (WaitForSingleObject(stopEv, 0) == WAIT_TIMEOUT) {
    // Follow the phone's cadence: send as soon as a new frame lands, and
    // repeat the previous one if the phone stalls so apps never time out.
    if (!first) while (true) {
      const LONGLONG gone = since(last.QuadPart);
      if (gone >= (stalled ? x.interval - 5000 : x.interval * 3 / 2) || (gone >= x.interval * 4 / 5 && fs->seq() != shown)) break;
      if (WaitForSingleObject(stopEv, 1) != WAIT_TIMEOUT) { delete fs; return; }
    }
    QueryPerformanceCounter(&last);
    fs->render(x); stalled = fs->seq() == shown; shown = fs->seq();
    IMediaSample* s = nullptr;
    HRESULT h = alloc->GetBuffer(&s, nullptr, nullptr, 0);
    if (FAILED(h) || !s) { if (WaitForSingleObject(stopEv, 5) != WAIT_TIMEOUT) break; continue; }
    AM_MEDIA_TYPE* nt = nullptr;
    if (s->GetMediaType(&nt) == S_OK && nt) {  // renderer asked for another layout
      Fmt y; if (parseMt(nt, y) && (long)y.bytes <= s->GetSize()) { freeMt(mt); copyMt(mt, *nt); x = y; fs->render(x); }
      freeMt(*nt); CoTaskMemFree(nt);
    }
    BYTE* p = nullptr; s->GetPointer(&p);
    if (p && s->GetSize() >= (long)x.bytes && fs->out.w == x.w && fs->out.h == x.h) {
      emit(fs->out, x.f, p, x.stride, x.bottomUp);
      REFERENCE_TIME a = since(origin);
      REFERENCE_TIME now; if (f->clock && SUCCEEDED(f->clock->GetTime(&now))) a = now - f->t0;
      if (a < 0) a = 0; if (a <= prevEnd) a = prevEnd + 1;
      REFERENCE_TIME b = a + x.interval; prevEnd = a;
      s->SetTime(&a, &b); LONGLONG m0 = frame++, m1 = frame; s->SetMediaTime(&m0, &m1);
      s->SetActualDataLength((long)x.bytes); s->SetSyncPoint(TRUE); s->SetPreroll(FALSE); s->SetDiscontinuity(first);
      h = sink->Receive(s); first = false;
    }
    s->Release();
    if (h != S_OK) { if (WaitForSingleObject(stopEv, 30) != WAIT_TIMEOUT) break; }
  }
  delete fs;
}

// ---------------------------------------------------------------- COM plumbing
class Factory : public IClassFactory {
  LONG ref = 1;
 public:
  virtual ~Factory() {}
  STDMETHODIMP QueryInterface(REFIID r, void** o) override { if (!o) return E_POINTER; if (r == IID_IUnknown || r == IID_IClassFactory) { *o = this; AddRef(); return S_OK; } *o = nullptr; return E_NOINTERFACE; }
  STDMETHODIMP_(ULONG) AddRef() override { return InterlockedIncrement(&ref); }
  STDMETHODIMP_(ULONG) Release() override { LONG r = InterlockedDecrement(&ref); if (!r) delete this; return r; }
  STDMETHODIMP CreateInstance(IUnknown* outer, REFIID r, void** o) override {
    if (!o) return E_POINTER; *o = nullptr; if (outer) return CLASS_E_NOAGGREGATION;
    Filter* f = new (std::nothrow) Filter; if (!f) return E_OUTOFMEMORY;
    HRESULT h = f->QueryInterface(r, o); f->Release(); return h;
  }
  STDMETHODIMP LockServer(BOOL b) override { if (b) InterlockedIncrement(&g_objects); else InterlockedDecrement(&g_objects); return S_OK; }
};

BOOL WINAPI DllMain(HINSTANCE h, DWORD why, LPVOID) { if (why == DLL_PROCESS_ATTACH) { g_inst = h; DisableThreadLibraryCalls(h); } return TRUE; }
STDAPI DllGetClassObject(REFCLSID c, REFIID r, void** o) {
  if (!o) return E_POINTER; *o = nullptr; if (c != CLSID_Eyelend) return CLASS_E_CLASSNOTAVAILABLE;
  Factory* f = new (std::nothrow) Factory; if (!f) return E_OUTOFMEMORY;
  HRESULT h = f->QueryInterface(r, o); f->Release(); return h;
}
STDAPI DllCanUnloadNow() { return g_objects ? S_FALSE : S_OK; }

static LONG put(HKEY root, const wchar_t* path, const wchar_t* name, DWORD type, const void* d, DWORD n) {
  HKEY k; LONG e = RegCreateKeyExW(root, path, 0, nullptr, 0, KEY_WRITE, nullptr, &k, nullptr); if (e) return e;
  e = RegSetValueExW(k, name, 0, type, (const BYTE*)d, n); RegCloseKey(k); return e;
}
static LONG putS(HKEY r, const wchar_t* p, const wchar_t* n, const wchar_t* v) { return put(r, p, n, REG_SZ, v, (lstrlenW(v) + 1) * 2); }
static void paths(wchar_t* cls, wchar_t* inproc, wchar_t* inst) {
  wsprintfW(cls, L"Software\\Classes\\CLSID\\%s", kClsid);
  wsprintfW(inproc, L"%s\\InprocServer32", cls);
  wsprintfW(inst, L"Software\\Classes\\CLSID\\%s\\Instance\\%s", kCategory, kClsid);
}
static HRESULT unreg(HKEY root) {
  wchar_t a[200], b[200], c[200]; paths(a, b, c);
  LONG e1 = RegDeleteTreeW(root, c), e2 = RegDeleteTreeW(root, a);
  if (e1 && e1 != ERROR_FILE_NOT_FOUND) return HRESULT_FROM_WIN32(e1);
  if (e2 && e2 != ERROR_FILE_NOT_FOUND) return HRESULT_FROM_WIN32(e2);
  return S_OK;
}
static HRESULT reg(HKEY root) {
  wchar_t dll[MAX_PATH], a[200], b[200], c[200]; paths(a, b, c);
  if (!GetModuleFileNameW(g_inst, dll, MAX_PATH)) return E_FAIL;
  struct { DWORD ver, merit, pins, r0, sig, flags, inst, types, mediums, cat, tsig, r1, maj, min; GUID g[2]; } fd =
    {2, 0x00200000 /* MERIT_DO_NOT_USE */, 1, 0, 0x33697030, 8 /* output */, 0, 1, 0, 0, 0x33797430, 0, 0x38, 0x48, {MEDIATYPE_Video, SUB_NV12}};
  static_assert(sizeof fd == 88, "FilterData layout");
  LONG e = putS(root, a, nullptr, CAM_NAME);
  if (!e) e = putS(root, b, nullptr, dll);
  if (!e) e = putS(root, b, L"ThreadingModel", L"Both");
  if (!e) e = putS(root, c, L"CLSID", kClsid);
  if (!e) e = putS(root, c, L"FriendlyName", CAM_NAME);
  if (!e) e = put(root, c, L"FilterData", REG_BINARY, &fd, sizeof fd);
  if (e) { unreg(root); return HRESULT_FROM_WIN32(e); }
  return S_OK;
}
STDAPI DllRegisterServer() { return reg(HKEY_LOCAL_MACHINE); }
STDAPI DllUnregisterServer() { return unreg(HKEY_LOCAL_MACHINE); }
// regsvr32 /n /i:user  -> registers for the current user only, no admin needed
STDAPI DllInstall(BOOL on, LPCWSTR arg) {
  HKEY r = arg && !lstrcmpiW(arg, L"user") ? HKEY_CURRENT_USER : HKEY_LOCAL_MACHINE;
  return on ? reg(r) : unreg(r);
}
