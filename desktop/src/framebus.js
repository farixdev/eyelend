// Writes video frames into the shared memory the virtual camera reads.
// The layout mirrors camera/eyelend_shared.h.
const koffi = require('koffi');
const k32 = koffi.load('kernel32.dll');
const CreateFileMappingW = k32.func('uintptr_t __stdcall CreateFileMappingW(intptr_t f, void *sa, uint32_t prot, uint32_t hi, uint32_t lo, str16 name)');
const MapViewOfFile = k32.func('uintptr_t __stdcall MapViewOfFile(uintptr_t h, uint32_t access, uint32_t hi, uint32_t lo, uintptr_t n)');
const UnmapViewOfFile = k32.func('int __stdcall UnmapViewOfFile(uintptr_t p)');
const CloseHandle = k32.func('int __stdcall CloseHandle(uintptr_t h)');
const GetTickCount64 = k32.func('uint64_t __stdcall GetTickCount64()');
const copyIn = k32.func('void __stdcall RtlMoveMemory(uintptr_t d, const void *s, uintptr_t n)');
const copyOut = k32.func('void __stdcall RtlMoveMemory(_Out_ void *d, uintptr_t s, uintptr_t n)');

const SLOTS = 3, SLOT_SIZE = 1920 * 1088 * 1.5, DATA = 4096, SIZE = DATA + SLOTS * SLOT_SIZE;
const NAME = 'Local\\EyelendFrameBus.v1';
const FMT = { NV12: 0, I420: 1 };

class FrameBus {
  constructor(name = NAME) {
    this.h = CreateFileMappingW(-1, null, 4, 0, SIZE, name);
    if (!Number(this.h)) throw new Error('Windows would not create the camera memory');
    this.p = Number(MapViewOfFile(this.h, 6, 0, 0, SIZE));
    if (!this.p) { CloseHandle(this.h); throw new Error('Windows would not open the camera memory'); }
    const head = this.read(0, 64);
    // A camera that is already open may be holding memory from an earlier run.
    this.seq = head.readUInt32LE(0) === 0x444c5945 ? head.readUInt32LE(12) : 0;
    this.slot = head.readUInt32LE(8) % SLOTS;
    this.locks = [0, 1, 2].map((i) => (this.read(64 + 32 * i, 4).readUInt32LE(0) + 1) & ~1);
    this.u32(4, 1); this.u32(0, 0x444c5945); this.beat();
  }
  read(off, n) { const b = Buffer.alloc(n); copyOut(b, this.p + off, n); return b; }
  write(off, b) { copyIn(this.p + off, b, b.byteLength); }
  u32(off, v) { const b = Buffer.alloc(4); b.writeUInt32LE(v >>> 0); this.write(off, b); }
  beat(alive = true) { const b = Buffer.alloc(8); b.writeBigUInt64LE(alive ? BigInt(GetTickCount64()) : 0n); this.write(16, b); }
  flags({ mirror, fill }) { this.u32(24, (mirror ? 1 : 0) | (fill ? 2 : 0)); }
  static fits(w, h) { return w >= 16 && h >= 16 && w <= 1920 && h <= 1920 && w * h * 1.5 <= SLOT_SIZE; }
  // data: tightly packed planes, even width and height
  publish(data, w, h, format) {
    if (!FrameBus.fits(w, h) || (w | h) & 1 || !(format in FMT)) throw new Error(`Unsupported frame ${w}x${h} ${format}`);
    const i = (this.slot + 1) % SLOTS, at = 64 + 32 * i;
    this.locks[i] = (this.locks[i] + 1) >>> 0; this.u32(at, this.locks[i]);
    const m = Buffer.alloc(12); m.writeUInt32LE(w, 0); m.writeUInt32LE(h, 4); m.writeUInt32LE(FMT[format], 8);
    this.write(at + 4, m);
    copyIn(this.p + DATA + i * SLOT_SIZE, data, w * h * 1.5);
    this.locks[i] = (this.locks[i] + 1) >>> 0; this.u32(at, this.locks[i]);
    this.slot = i; this.seq = (this.seq + 1) >>> 0 || 1;
    this.u32(8, i); this.u32(12, this.seq); this.beat();
  }
  // Programs that currently have the camera open.
  clients() {
    const b = this.read(1024, 1024), now = BigInt(GetTickCount64()), out = [];
    for (let i = 0; i < 16; i++) {
      const o = i * 64, pid = b.readInt32LE(o), t = b.readBigUInt64LE(o + 16);
      if (!pid || now - t > 3000n) continue;
      const exe = b.toString('latin1', o + 24, o + 64).split('\0')[0];
      out.push({ pid, exe, width: b.readUInt32LE(o + 4), height: b.readUInt32LE(o + 8), fps: b.readUInt32LE(o + 12) });
    }
    return out;
  }
  close() { if (!this.p) return; this.beat(false); UnmapViewOfFile(this.p); CloseHandle(this.h); this.p = 0; }
}
module.exports = { FrameBus, SLOT_SIZE };
