// Renders video/scene.html frame by frame, mixes the voiceover and small sounds, and writes the MP4.
// electron video/render.js <out.mp4> [--stills folder]
const { app, BrowserWindow } = require('electron'), { spawn } = require('child_process'), fs = require('fs'), path = require('path');
const root = path.join(__dirname, '..'), media = path.join(root, '.tools/media'), ff = path.join(media, 'node_modules/ffmpeg-static/ffmpeg.exe'), W = 1920, H = 1080, FPS = 30, LEN = 20.5, SR = 48000;
app.commandLine.appendSwitch('force-device-scale-factor', '1');
const starts = [0.3, 2.65, 3.85, 7.95, 11.85, 15.65];
function sound() {
  const n = Math.round(LEN * SR), mix = new Float32Array(n);
  starts.forEach((s, i) => { const b = fs.readFileSync(path.join(media, `vo/af_heart-${i}.f32`)), a = new Float32Array(b.buffer.slice(b.byteOffset, b.byteOffset + b.length)); for (let k = 0; k < a.length * 2 - 2; k++) { const q = k >> 1; mix[Math.round(s * SR) + k] += (k & 1 ? (a[q] + a[q + 1]) / 2 : a[q]) * 1.25; } });
  const tone = (at, f, d, g) => { for (let k = 0; k < d * SR; k++) { const x = k / SR; mix[Math.round(at * SR) + k] += Math.sin(6.2832 * f * x) * Math.exp(-x * 9 / d * .6) * Math.min(1, k / 200) * g; } };
  let seed = 7; const rnd = () => ((seed = (seed * 16807) % 2147483647) / 1073741824 - 1);
  const whoosh = (at, d, g) => { let l = 0; for (let k = 0; k < d * SR; k++) { const p = k / (d * SR), c = .02 + .12 * Math.sin(Math.PI * p); l += (rnd() - l) * c; mix[Math.round(at * SR) + k] += l * Math.sin(Math.PI * p) ** 2 * g; } };
  whoosh(2.35, .45, .35); whoosh(7.2, .75, .5); whoosh(11.45, .5, .35); whoosh(15.35, .55, .4);
  tone(6.05, 880, .16, .07); tone(6.15, 1320, .25, .07); tone(8.65, 660, .12, .05); tone(15.75, 523, .7, .05); tone(15.85, 784, .8, .05);
  const o = Buffer.alloc(n * 2); let peak = 0; for (const v of mix) peak = Math.max(peak, Math.abs(v)); const g = Math.min(1.6, .89 / peak); for (let k = 0; k < n; k++) o.writeInt16LE(Math.round(Math.max(-1, Math.min(1, mix[k] * g)) * 32767), k * 2); fs.writeFileSync(path.join(media, 'mix.raw'), o);
}
app.whenReady().then(async () => {
  const w = new BrowserWindow({ show: false, width: W, height: H, useContentSize: true, frame: false, webPreferences: { offscreen: true, backgroundThrottling: false } });
  const J = (s) => w.webContents.executeJavaScript(s); const svg = fs.readFileSync(path.join(root, 'website/public/scene.svg'), 'utf8');
  w.webContents.on('dom-ready', () => J(`window.giveSvg&&giveSvg()`).catch(() => {}));
  const html = fs.readFileSync(path.join(__dirname, 'scene.html'), 'utf8').replace('<body>', `<body><script>window.sceneSvg=Promise.resolve(${JSON.stringify(svg)})</script>`); const tmp = path.join(__dirname, '.scene.tmp.html'); fs.writeFileSync(tmp, html);
  await w.loadFile(tmp); while (!(await J('!!window.ready'))) await new Promise((r) => setTimeout(r, 50));
  const frame = async (t) => { await J(`tl.seek(${t},false);new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r)))`); const i = await w.webContents.capturePage({ x: 0, y: 0, width: W, height: H }); return i; };
  const st = process.argv.indexOf('--stills');
  if (st > 0) { const dir = process.argv[st + 1]; fs.mkdirSync(dir, { recursive: true }); for (const t of [.9, 2, 3.4, 5.7, 7.35, 7.85, 8.9, 11.2, 13.4, 15.2, 15.6, 19]) fs.writeFileSync(path.join(dir, `${t}.jpg`), (await frame(t)).resize({ width: 640 }).toJPEG(85)); fs.unlinkSync(tmp); return app.exit(0); }
  sound(); const out = process.argv[2];
  const enc = spawn(ff, ['-y', '-loglevel', 'error', '-f', 'rawvideo', '-pix_fmt', 'bgra', '-s', `${W}x${H}`, '-r', String(FPS), '-i', '-', '-f', 's16le', '-ar', String(SR), '-ac', '1', '-i', path.join(media, 'mix.raw'), '-vf', 'scale=out_color_matrix=bt709:out_range=tv,format=yuv420p', '-colorspace', 'bt709', '-color_primaries', 'bt709', '-color_trc', 'bt709', '-c:v', 'libx264', '-preset', 'medium', '-crf', '17', '-c:a', 'aac', '-b:a', '192k', '-ac', '2', '-movflags', '+faststart', '-shortest', out], { stdio: ['pipe', 'inherit', 'inherit'] });
  const N = Math.round(LEN * FPS), t0 = Date.now(); for (let i = 0; i < N; i++) { const b = (await frame(i / FPS)).toBitmap(); if (b.length !== W * H * 4) throw new Error(`frame size ${b.length}`); if (!enc.stdin.write(b)) await new Promise((r) => enc.stdin.once('drain', r)); }
  enc.stdin.end(); const code = await new Promise((r) => enc.on('close', r)); fs.unlinkSync(tmp); console.log('video', code, N, 'frames', Math.round((Date.now() - t0) / 1000), 's'); app.exit(code);
}).catch((e) => { console.error(e); app.exit(1); });
