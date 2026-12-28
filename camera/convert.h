// Scaling and pixel-format conversion. Everything passes through NV12.
#pragma once
#include <stdint.h>
#include <stdlib.h>
#include <string.h>

struct Buf {
  uint8_t* p = nullptr; size_t cap = 0;
  ~Buf() { free(p); }
  bool need(size_t n) {
    if (n <= cap) return true;
    uint8_t* q = (uint8_t*)realloc(p, n);
    if (!q) return false;
    p = q; cap = n; return true;
  }
};

struct Image { int w = 0, h = 0; Buf b; uint8_t* y() { return b.p; } uint8_t* uv() { return b.p + w * h; }
  bool size(int W, int H) { if (!b.need((size_t)W * H * 3 / 2)) return false; w = W; h = H; return true; } };

// 2x2 box average: keeps large reductions (1080p -> 360p) free of aliasing.
static inline void halvePlane(const uint8_t* s, int sw, uint8_t* d, int dw, int dh, int ch) {
  const int ss = sw * ch;
  for (int y = 0; y < dh; y++) {
    const uint8_t* a = s + (size_t)y * 2 * ss; const uint8_t* b = a + ss;
    uint8_t* o = d + (size_t)y * dw * ch;
    for (int x = 0; x < dw; x++)
      for (int c = 0; c < ch; c++) {
        int i = x * 2 * ch + c;
        o[x * ch + c] = (uint8_t)((a[i] + a[i + ch] + b[i] + b[i + ch] + 2) >> 2);
      }
  }
}

// Bilinear resample of the source rect (sx,sy,sw,sh) into the dest rect.
static inline bool scalePlane(const uint8_t* s, int stride, int sx, int sy, int sw, int sh,
                              uint8_t* d, int dstride, int dx, int dy, int dw, int dh, int ch, bool mirror, Buf& tmp) {
  if (dw <= 0 || dh <= 0 || sw <= 0 || sh <= 0) return true;
  if (!tmp.need(sizeof(int) * 3 * (size_t)dw)) return false;
  int* xi = (int*)tmp.p; int* xj = xi + dw; int* xf = xj + dw;
  const int64_t stepX = ((int64_t)sw << 16) / dw, stepY = ((int64_t)sh << 16) / dh;
  for (int x = 0; x < dw; x++) {
    int64_t p = stepX * x + stepX / 2 - 32768; if (p < 0) p = 0;
    int i = (int)(p >> 16); if (i > sw - 1) i = sw - 1;
    int o = mirror ? dw - 1 - x : x;
    xi[o] = (sx + i) * ch; xj[o] = (sx + (i + 1 < sw ? i + 1 : i)) * ch; xf[o] = (int)((p >> 8) & 255);
  }
  for (int y = 0; y < dh; y++) {
    int64_t p = stepY * y + stepY / 2 - 32768; if (p < 0) p = 0;
    int i = (int)(p >> 16); if (i > sh - 1) i = sh - 1;
    int j = i + 1 < sh ? i + 1 : i, fy = (int)((p >> 8) & 255);
    const uint8_t* a = s + (size_t)(sy + i) * stride; const uint8_t* b = s + (size_t)(sy + j) * stride;
    uint8_t* o = d + (size_t)(dy + y) * dstride + dx * ch;
    for (int x = 0; x < dw; x++) {
      const int f = xf[x], g = 256 - f, l = xi[x], r = xj[x];
      for (int c = 0; c < ch; c++) {
        int t = a[l + c] * g + a[r + c] * f, u = b[l + c] * g + b[r + c] * f;
        o[x * ch + c] = (uint8_t)((t * (256 - fy) + u * fy + 32768) >> 16);
      }
    }
  }
  return true;
}

struct Composer {
  Image half[2]; Buf tmp;
  // Draw src into out (already sized), letterboxed or cropped to fill.
  bool compose(const Image& srcIn, Image& out, bool mirror, bool fill) {
    Image* src = const_cast<Image*>(&srcIn);
    if (src->w == out.w && src->h == out.h && !mirror) {
      memcpy(out.b.p, src->b.p, (size_t)out.w * out.h * 3 / 2); return true;
    }
    int n = 0;
    while (true) {
      double r = fill ? (double)src->h / out.h : (double)src->w / out.w;
      double q = fill ? (double)src->w / out.w : (double)src->h / out.h;
      double k = fill ? (r < q ? r : q) : (r > q ? r : q);
      if (k < 2.0 || src->w < 8 || src->h < 8) break;
      int hw = (src->w / 2) & ~1, hh = (src->h / 2) & ~1;
      Image& t = half[n & 1];
      if (!t.size(hw, hh)) return false;
      halvePlane(src->y(), src->w, t.y(), hw, hh, 1);
      halvePlane(src->uv(), src->w / 2, t.uv(), hw / 2, hh / 2, 2);
      src = &t; n++;
    }
    int sx = 0, sy = 0, sw = src->w, sh = src->h, dx = 0, dy = 0, dw = out.w, dh = out.h;
    if (fill) {
      if ((int64_t)sw * dh > (int64_t)sh * dw) { sw = (int)((int64_t)sh * dw / dh) & ~1; sx = ((src->w - sw) / 2) & ~1; }
      else { sh = (int)((int64_t)sw * dh / dw) & ~1; sy = ((src->h - sh) / 2) & ~1; }
    } else {
      if ((int64_t)sw * dh > (int64_t)sh * dw) { dh = (int)((int64_t)dw * sh / sw) & ~1; dy = ((out.h - dh) / 2) & ~1; }
      else { dw = (int)((int64_t)dh * sw / sh) & ~1; dx = ((out.w - dw) / 2) & ~1; }
      if (dw != out.w || dh != out.h) { memset(out.y(), 16, (size_t)out.w * out.h); memset(out.uv(), 128, (size_t)out.w * out.h / 2); }
    }
    return scalePlane(src->y(), src->w, sx, sy, sw, sh, out.y(), out.w, dx, dy, dw, dh, 1, mirror, tmp) &&
           scalePlane(src->uv(), src->w, sx / 2, sy / 2, sw / 2, sh / 2, out.uv(), out.w, dx / 2, dy / 2, dw / 2, dh / 2, 2, mirror, tmp);
  }
};

static inline uint8_t clamp8(int v) { return v < 0 ? 0 : v > 255 ? 255 : (uint8_t)v; }

enum OutFmt { OUT_NV12, OUT_I420, OUT_YUY2, OUT_RGB24, OUT_COUNT };

static inline size_t outSize(OutFmt f, int stridePx, int h) {
  if (f == OUT_YUY2) return (size_t)stridePx * 2 * h;
  if (f == OUT_RGB24) return (size_t)((stridePx * 3 + 3) & ~3) * h;
  return (size_t)stridePx * h * 3 / 2;
}

// stridePx is the buffer width in pixels (renderers may ask for padding).
static inline void emit(Image& im, OutFmt f, uint8_t* d, int stridePx, bool bottomUp) {
  const int w = im.w, h = im.h;
  const uint8_t *Y = im.y(), *C = im.uv();
  if (f == OUT_NV12 || f == OUT_I420) {
    for (int y = 0; y < h; y++) memcpy(d + (size_t)y * stridePx, Y + (size_t)y * w, w);
    uint8_t* c = d + (size_t)stridePx * h;
    if (f == OUT_NV12) { for (int y = 0; y < h / 2; y++) memcpy(c + (size_t)y * stridePx, C + (size_t)y * w, w); return; }
    const int cs = stridePx / 2; uint8_t* v = c + (size_t)cs * (h / 2);
    for (int y = 0; y < h / 2; y++) {
      const uint8_t* s = C + (size_t)y * w; uint8_t *U = c + (size_t)y * cs, *V = v + (size_t)y * cs;
      for (int x = 0; x < w / 2; x++) { U[x] = s[2 * x]; V[x] = s[2 * x + 1]; }
    }
  } else if (f == OUT_YUY2) {
    for (int y = 0; y < h; y++) {
      const uint8_t *s = Y + (size_t)y * w, *c = C + (size_t)(y / 2) * w; uint8_t* o = d + (size_t)y * stridePx * 2;
      for (int x = 0; x < w; x += 2) { o[2 * x] = s[x]; o[2 * x + 1] = c[x]; o[2 * x + 2] = s[x + 1]; o[2 * x + 3] = c[x + 1]; }
    }
  } else {
    const size_t st = (stridePx * 3 + 3) & ~3;
    for (int y = 0; y < h; y++) {
      const uint8_t *s = Y + (size_t)y * w, *c = C + (size_t)(y / 2) * w;
      uint8_t* o = d + (size_t)(bottomUp ? h - 1 - y : y) * st;
      for (int x = 0; x < w; x += 2) {
        const int u = c[x] - 128, v = c[x + 1] - 128;
        const int r = 409 * v + 128, g = -100 * u - 208 * v + 128, b = 516 * u + 128;
        for (int k = 0; k < 2; k++, o += 3) {
          const int l = 298 * (s[x + k] - 16);
          o[0] = clamp8((l + b) >> 8); o[1] = clamp8((l + g) >> 8); o[2] = clamp8((l + r) >> 8);
        }
      }
    }
  }
}
