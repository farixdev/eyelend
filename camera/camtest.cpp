// Opens the registered Eyelend Camera through DirectShow in every format it
// advertises, and reports frame rate and a pixel check. Usage: camtest [dumpdir]
#include <windows.h>
#include <initguid.h>
#include <dshow.h>
#include <stdio.h>
#include <stdint.h>
MIDL_INTERFACE("0579154A-2B53-4994-B0D0-E773148EFF85") ISampleGrabberCB : public IUnknown {
  virtual HRESULT STDMETHODCALLTYPE SampleCB(double, IMediaSample*) = 0; virtual HRESULT STDMETHODCALLTYPE BufferCB(double, BYTE*, long) = 0; };
MIDL_INTERFACE("6B652FFF-11FE-4fce-92AD-0266B5D7C78F") ISampleGrabber : public IUnknown {
  virtual HRESULT STDMETHODCALLTYPE SetOneShot(BOOL) = 0; virtual HRESULT STDMETHODCALLTYPE SetMediaType(const AM_MEDIA_TYPE*) = 0;
  virtual HRESULT STDMETHODCALLTYPE GetConnectedMediaType(AM_MEDIA_TYPE*) = 0; virtual HRESULT STDMETHODCALLTYPE SetBufferSamples(BOOL) = 0;
  virtual HRESULT STDMETHODCALLTYPE GetCurrentBuffer(long*, long*) = 0; virtual HRESULT STDMETHODCALLTYPE GetCurrentSample(IMediaSample**) = 0;
  virtual HRESULT STDMETHODCALLTYPE SetCallback(ISampleGrabberCB*, long) = 0; };
static const IID IID_SG = {0x6B652FFF,0x11FE,0x4fce,{0x92,0xAD,0x02,0x66,0xB5,0xD7,0xC7,0x8F}}, IID_CB = {0x0579154A,0x2B53,0x4994,{0xB0,0xD0,0xE7,0x73,0x14,0x8E,0xFF,0x85}};
static const CLSID CLSID_SG = {0xC1F400A0,0x3F08,0x11d3,{0x9F,0x0B,0x00,0x60,0x08,0x03,0x9E,0x37}}, CLSID_NR = {0xC1F400A4,0x3F08,0x11d3,{0x9F,0x0B,0x00,0x60,0x08,0x03,0x9E,0x37}};
struct CB : ISampleGrabberCB { int n = 0, back = 0; double prev = -1; BYTE* buf = nullptr; long len = 0;
  STDMETHODIMP QueryInterface(REFIID r, void** o) { if (r == IID_CB || r == IID_IUnknown) { *o = this; return S_OK; } return E_NOINTERFACE; }
  STDMETHODIMP_(ULONG) AddRef() { return 2; } STDMETHODIMP_(ULONG) Release() { return 1; } STDMETHODIMP SampleCB(double, IMediaSample*) { return S_OK; }
  STDMETHODIMP BufferCB(double t, BYTE* p, long l) { if (t <= prev) back++; prev = t; n++; if (!buf) buf = (BYTE*)malloc(8 << 20); memcpy(buf, p, l); len = l; return S_OK; } };
int main(int ac, char** av) {
  CoInitializeEx(nullptr, COINIT_MULTITHREADED);
  ICreateDevEnum* de; IEnumMoniker* em = nullptr; IMoniker *m, *cam = nullptr;
  if (FAILED(CoCreateInstance(CLSID_SystemDeviceEnum, 0, CLSCTX_INPROC_SERVER, IID_ICreateDevEnum, (void**)&de))) return 2;
  if (de->CreateClassEnumerator(CLSID_VideoInputDeviceCategory, &em, 0) != S_OK) { puts("no cameras"); return 2; }
  while (em->Next(1, &m, 0) == S_OK) { IPropertyBag* b; VARIANT v; VariantInit(&v); m->BindToStorage(0, 0, IID_IPropertyBag, (void**)&b); b->Read(L"FriendlyName", &v, 0); wprintf(L"device: %ls\n", v.bstrVal);
    if (v.bstrVal && !lstrcmpW(v.bstrVal, L"Eyelend Camera")) cam = m; b->Release(); }
  if (!cam) { puts("FAIL Eyelend Camera not listed"); return 1; }
  int bad = 0;
  for (int i = 0;; i++) {
    IGraphBuilder* g; ICaptureGraphBuilder2* c; IBaseFilter *src, *sg, *nr; ISampleGrabber* s; IAMStreamConfig* sc; IMediaControl* mc;
    CoCreateInstance(CLSID_FilterGraph, 0, CLSCTX_INPROC_SERVER, IID_IGraphBuilder, (void**)&g); CoCreateInstance(CLSID_CaptureGraphBuilder2, 0, CLSCTX_INPROC_SERVER, IID_ICaptureGraphBuilder2, (void**)&c); c->SetFiltergraph(g);
    HRESULT h = cam->BindToObject(0, 0, IID_IBaseFilter, (void**)&src); if (FAILED(h)) { printf("FAIL bind %08lx\n", h); return 1; }
    CoCreateInstance(CLSID_SG, 0, CLSCTX_INPROC_SERVER, IID_IBaseFilter, (void**)&sg); CoCreateInstance(CLSID_NR, 0, CLSCTX_INPROC_SERVER, IID_IBaseFilter, (void**)&nr);
    g->AddFilter(src, L"src"); g->AddFilter(sg, L"sg"); g->AddFilter(nr, L"nr"); sg->QueryInterface(IID_SG, (void**)&s);
    h = c->FindInterface(&PIN_CATEGORY_CAPTURE, &MEDIATYPE_Video, src, IID_IAMStreamConfig, (void**)&sc); if (FAILED(h)) { printf("FAIL streamconfig %08lx\n", h); return 1; }
    AM_MEDIA_TYPE* t; BYTE caps[256]; if (sc->GetStreamCaps(i, &t, caps) != S_OK) break;
    VIDEOINFOHEADER* v = (VIDEOINFOHEADER*)t->pbFormat; const int w = v->bmiHeader.biWidth, H = v->bmiHeader.biHeight, fps = (int)(10000000 / v->AvgTimePerFrame); const DWORD fc = v->bmiHeader.biCompression;
    s->SetMediaType(t); h = sc->SetFormat(t); CB cb; s->SetCallback(&cb, 1);
    HRESULT h2 = c->RenderStream(&PIN_CATEGORY_CAPTURE, &MEDIATYPE_Video, src, sg, nr); g->QueryInterface(IID_IMediaControl, (void**)&mc);
    HRESULT h3 = mc->Run(); LARGE_INTEGER q0, q1, qf; QueryPerformanceFrequency(&qf); QueryPerformanceCounter(&q0); Sleep(1000); QueryPerformanceCounter(&q1); int n = cb.n; mc->Stop();
    // restart must work too
    cb.prev = -1; int n1 = cb.n; mc->Run(); Sleep(150); mc->Stop(); const bool again = cb.n > n1;
    double real = n / ((q1.QuadPart - q0.QuadPart) / (double)qf.QuadPart); char cc[5] = "RGB "; if (fc) memcpy(cc, &fc, 4);
    const bool ok = SUCCEEDED(h) && SUCCEEDED(h2) && SUCCEEDED(h3) && real > fps * .85 && !cb.back && again && cb.len == (long)t->lSampleSize; if (!ok) bad++;
    printf("%s %2d %4dx%-4d %s@%d  got %.1f fps, %ld bytes, back %d, restart %d (%08lx %08lx %08lx)\n", ok ? "ok  " : "FAIL", i, w, H, cc, fps, real, cb.len, cb.back, again, h, h2, h3);
    if (ac > 1 && cb.buf) { char p[MAX_PATH]; snprintf(p, sizeof p, "%s\\%02d_%dx%d_%s.raw", av[1], i, w, H, fc ? cc : "RGB"); FILE* f = fopen(p, "wb"); if (f) { fwrite(cb.buf, 1, cb.len, f); fclose(f); } }
    free(cb.buf); mc->Release(); sc->Release(); s->Release(); sg->Release(); nr->Release(); src->Release(); c->Release(); g->Release();
  }
  printf(bad ? "%d formats FAILED\n" : "all formats passed\n", bad); return bad != 0;
}
