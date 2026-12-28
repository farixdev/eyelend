// Receives the phone's video over WebRTC and hands each frame to the camera.
const { contextBridge, ipcRenderer: ipc } = require('electron');
const { FrameBus, SLOT_SIZE } = require('./framebus');

let bus = null, busError = null;
try { bus = new FrameBus(); } catch (e) { busError = e.message; }
const listeners = {};
const emit = (k, v) => (listeners[k] || []).forEach((f) => f(v));

let pc = null, peerId = null, reader = null, waitingIce = [], card = 0;
const stats = { fps: 0, w: 0, h: 0, mbps: 0, rtt: 0, live: false };
let frames = 0, lastBytes = 0, lastFrameAt = 0;

// ---- drawing: status cards, and a fallback for unusual frame formats
const cv = new OffscreenCanvas(1280, 720), cx = cv.getContext('2d', { willReadFrequently: true });
function publishCanvas() {
  const w = cv.width, h = cv.height, d = cx.getImageData(0, 0, w, h).data, o = new Uint8Array(w * h * 1.5);
  let u = w * h, v = u + u / 4;
  for (let y = 0, i = 0; y < h; y++) for (let x = 0; x < w; x++, i += 4) {
    const r = d[i], g = d[i + 1], b = d[i + 2];
    o[y * w + x] = (4207 * r + 8260 * g + 1604 * b + 270336) >> 14;
    if (!(y & 1) && !(x & 1)) { o[u++] = (-2428 * r - 4768 * g + 7196 * b + 2105344) >> 14; o[v++] = (7196 * r - 6026 * g - 1170 * b + 2105344) >> 14; }
  }
  bus?.publish(o, w, h, 'I420');
}
const mark = new Path2D('M100 68H256A188 188 0 0 1 444 256V412A32 32 0 0 1 412 444H256A188 188 0 0 1 68 256V100A32 32 0 0 1 100 68Z');
function showCard(title, sub) {
  cv.width = 1280; cv.height = 720;
  cx.fillStyle = '#0A0A0A'; cx.fillRect(0, 0, 1280, 720);
  cx.save(); cx.translate(520, 150); cx.scale(240 / 512, 240 / 512); cx.fillStyle = '#FFD400'; cx.fill(mark);
  cx.fillStyle = '#0A0A0A'; cx.beginPath(); cx.arc(256, 256, 112, 0, 7); cx.fill(); cx.fillStyle = '#fff'; cx.beginPath(); cx.arc(296, 216, 34, 0, 7); cx.fill(); cx.restore();
  cx.textAlign = 'center'; cx.fillStyle = '#fff'; cx.font = '600 52px Bricolage, sans-serif'; cx.fillText(title, 640, 470);
  cx.fillStyle = '#FFD400'; cx.font = '600 30px Bricolage, sans-serif'; cx.fillText(sub, 640, 525);
  try { publishCanvas(); } catch {}
}
const waitingCard = () => showCard('Open Eyelend on your phone', 'It connects by itself on the same Wi-Fi');

let pool = new Uint8Array(SLOT_SIZE);
async function pump(track, mine) {
  const r = reader = new MediaStreamTrackProcessor({ track, maxBufferSize: 1 }).readable.getReader();
  try {
    while (mine === pc) {
      const { value: f, done } = await r.read(); if (done) break;
      try {
        const vr = f.visibleRect, w = vr.width & ~1, h = vr.height & ~1;
        if ((f.format === 'NV12' || f.format === 'I420') && FrameBus.fits(w, h)) {
          const n = w * h, layout = f.format === 'NV12' ? [{ offset: 0, stride: w }, { offset: n, stride: w }] : [{ offset: 0, stride: w }, { offset: n, stride: w / 2 }, { offset: n * 1.25, stride: w / 2 }];
          await f.copyTo(pool, { rect: { x: vr.x, y: vr.y, width: w, height: h }, layout });
          if (mine === pc) bus?.publish(pool, w, h, f.format);
        } else {
          const k = Math.min(1, 1920 / f.displayWidth, 1080 / f.displayHeight);
          cv.width = (f.displayWidth * k) & ~1; cv.height = (f.displayHeight * k) & ~1; cx.drawImage(f, 0, 0, cv.width, cv.height); publishCanvas();
        }
        frames++; stats.w = w; stats.h = h; lastFrameAt = performance.now();
        if (!stats.live) { stats.live = true; clearTimeout(card); emit('stats', { ...stats }); }
      } finally { f.close(); }
    }
  } catch (e) { if (mine === pc) emit('fault', String(e.message || e)); }
}

function drop() {
  const old = pc; pc = null; peerId = null; waitingIce = []; stats.live = false; lastBytes = 0;
  try { reader?.cancel().catch(() => {}); } catch {} reader = null;
  if (old) { old.onconnectionstatechange = old.ontrack = old.onicecandidate = null; old.close(); }
  emit('stream', null); emit('stats', { ...stats });
}
// Without this extension the phone rotates pixels itself, so every app sees
// the picture the right way up. Bitrate hints suit a local network.
const noRotationTag = (s) => s.replace(/a=extmap:\d+[^\r\n]*urn:3gpp:video-orientation\r?\n/g, '');
function boost(sdp) {
  const pts = [...sdp.matchAll(/a=rtpmap:(\d+) (?:H264|VP8|VP9|AV1|H265)\/90000/g)].map((m) => m[1]);
  for (const pt of pts) {
    const hint = 'x-google-start-bitrate=8000;x-google-min-bitrate=1500;x-google-max-bitrate=25000';
    const re = new RegExp(`(a=fmtp:${pt} [^\\r\\n]*)`);
    sdp = re.test(sdp) ? sdp.replace(re, `$1;${hint}`) : sdp.replace(new RegExp(`(a=rtpmap:${pt} [^\\r\\n]*)`), `$1\r\na=fmtp:${pt} ${hint}`);
  }
  return sdp;
}
async function onOffer(id, sdp) {
  drop(); peerId = id;
  const p = pc = new RTCPeerConnection({ iceServers: [], bundlePolicy: 'max-bundle' });
  p.onicecandidate = (e) => { if (e.candidate && p === pc) ipc.invoke('rtc', { t: 'ice', id, c: e.candidate.toJSON() }); };
  p.ontrack = (e) => {
    if (e.track.kind !== 'video') return;
    try { e.receiver.jitterBufferTarget = 0; } catch {}
    emit('stream', new MediaStream([e.track])); pump(e.track, p);
  };
  let grace;
  p.onconnectionstatechange = () => {
    if (p !== pc) return; clearTimeout(grace);
    if (p.connectionState === 'failed') ipc.invoke('restart');
    else if (p.connectionState === 'disconnected') grace = setTimeout(() => p === pc && ipc.invoke('restart'), 3000);
  };
  try {
    await p.setRemoteDescription({ type: 'offer', sdp: noRotationTag(sdp) });
    for (const c of waitingIce.splice(0)) await p.addIceCandidate(c).catch(() => {});
    await p.setLocalDescription(await p.createAnswer());
    if (p === pc) await ipc.invoke('rtc', { t: 'answer', id, sdp: boost(p.localDescription.sdp) });
  } catch (e) { if (p === pc) { emit('fault', String(e.message || e)); drop(); } }
}
ipc.on('rtc', (_e, m) => {
  if (m.t === 'offer') onOffer(m.id, m.sdp);
  else if (m.t === 'ice' && m.id === peerId) { if (pc?.remoteDescription) pc.addIceCandidate(m.c).catch(() => {}); else waitingIce.push(m.c); }
  else if (m.t === 'left' && (m.id === peerId || !peerId)) {
    drop(); clearTimeout(card);
    if (m.bye === 'paused') return showCard('Paused on your phone', 'Tap Resume on it to continue');
    // Hold the last picture through a short dropout before showing a card.
    card = setTimeout(() => showCard('Reconnecting to your phone', 'Keep Eyelend open on it'), m.bye ? 0 : 1500);
    setTimeout(() => { if (!pc) waitingCard(); }, m.bye ? 0 : 12000);
  }
});

setInterval(() => { bus?.beat(); if (bus) ipc.invoke('clients', bus.clients().filter((c) => c.pid !== process.pid)); }, 1000);
setInterval(async () => {
  stats.fps = frames; frames = 0;
  if (stats.live && performance.now() - lastFrameAt > 3000) { stats.live = false; emit('stats', { ...stats }); }
  const p = pc; if (!p) return;
  try {
    for (const s of (await p.getStats()).values()) {
      if (s.type === 'inbound-rtp' && s.kind === 'video') { if (lastBytes) stats.mbps = Math.max(0, (s.bytesReceived - lastBytes) * 8 / 1e6); lastBytes = s.bytesReceived; }
      if (s.type === 'candidate-pair' && s.nominated && s.currentRoundTripTime != null) stats.rtt = Math.round(s.currentRoundTripTime * 1000);
    }
  } catch {}
  if (p === pc) emit('stats', { ...stats });
}, 1000);
window.addEventListener('beforeunload', () => bus?.beat(false));

const invoke = (ch) => (...a) => ipc.invoke(ch, ...a);
for (const ch of ['state', 'paired', 'network']) ipc.on(ch, (_e, v) => { if (ch === 'state') bus?.flags(v.settings); emit(ch, v); });
// The live stream cannot cross into the page's own JavaScript world, so the
// engine attaches it to the page's <video> element directly.
listeners.stream = [(s) => { const v = document.getElementById('live'); if (v) { v.srcObject = s; if (s) v.play().catch(() => {}); } }];
contextBridge.exposeInMainWorld('eyelend', {
  on: (k, f) => { (listeners[k] ||= []).push(f); }, busError,
  snapshot: async () => { const s = await ipc.invoke('snapshot'); bus?.flags(s.settings); return s; },
  qr: invoke('qr'), cmd: invoke('cmd'), set: invoke('set'), activate: invoke('activate'), forget: invoke('forget'), repair: invoke('repair'), open: invoke('open'),
});
window.addEventListener('DOMContentLoaded', () => document.fonts.load('600 52px Bricolage').catch(() => {}).then(() => { if (!pc) waitingCard(); }));
