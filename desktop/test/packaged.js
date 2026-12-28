// Starts the built app from dist/ and checks that its engine, server and pairing work.
const { spawn } = require('child_process'), http = require('http'), path = require('path'), fs = require('fs'), os = require('os'), WebSocket = require('ws');
const exe = path.join(__dirname, '..', 'dist', 'win-unpacked', 'Eyelend.exe'), sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const app = spawn(exe, [`--user-data-dir=${fs.mkdtempSync(path.join(os.tmpdir(), 'eyl-pkg-'))}`, '--remote-debugging-port=9388', '--hidden'], { stdio: 'ignore' });
const pages = () => new Promise((r) => http.get('http://127.0.0.1:9388/json', (x) => { let s = ''; x.on('data', (c) => (s += c)); x.on('end', () => r(JSON.parse(s))); }).on('error', () => r([])));
(async () => {
  let t; for (let i = 0; i < 80 && !t; i++) { await sleep(250); t = (await pages()).find((x) => x.type === 'page'); }
  if (!t) throw new Error('window never opened');
  const w = new WebSocket(t.webSocketDebuggerUrl); await new Promise((r) => w.on('open', r)); let v, ok = false; const began = Date.now();
  while (!ok && Date.now() - began < 20000) {
    w.send(JSON.stringify({ id: 1, method: 'Runtime.evaluate', params: { awaitPromise: true, returnByValue: true, expression: `eyelend.snapshot().then(s=>({engine:!eyelend.busError,server:!s.problem,packaged:s.packaged,qr:!!document.querySelector('#qr svg'),camera:s.camera,settings:document.querySelectorAll('.seg [aria-pressed=true]').length===2}))` } }));
    const { result: r } = await new Promise((done) => w.once('message', (m) => done(JSON.parse(m))));
    v = r.result.value || { error: r.exceptionDetails?.exception.description }; ok = !!(v.engine && v.server && v.packaged && v.qr && v.settings); if (!ok) await sleep(300);
  }
  if (ok) v.readyMs = Date.now() - began; console.log(ok ? 'packaged app passed' : 'packaged app FAILED', JSON.stringify(v)); app.kill(); process.exit(ok ? 0 : 1);
})().catch((e) => { console.log('packaged app FAILED', e.message); app.kill(); process.exit(1); });
