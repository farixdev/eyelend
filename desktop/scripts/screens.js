// Takes the product screenshots with a simulated phone. Run: electron scripts/screens.js <out-dir>
const { app, BrowserWindow } = require('electron'); const { spawn } = require('child_process'), fs = require('fs'), os = require('os'), path = require('path'), http = require('http'), WebSocket = require('ws');
const out = process.argv[2], data = fs.mkdtempSync(path.join(os.tmpdir(), 'eyl-shots-')), sleep = (ms) => new Promise((r) => setTimeout(r, ms)); app.setPath('userData', path.join(data, 'h'));
app.commandLine.appendSwitch('disable-features', 'WebRtcHideLocalIpsWithMdns'); app.commandLine.appendSwitch('disable-renderer-backgrounding');
app.whenReady().then(async () => {
  const child = spawn(process.execPath, [path.join(__dirname, '..'), '--remote-debugging-port=9378', '--force-device-scale-factor=2'], { env: { ...process.env, EYELEND_DATA: data, EYELEND_PORT: '47930' }, stdio: 'ignore' });
  const json = () => new Promise((r) => http.get('http://127.0.0.1:9378/json', (x) => { let s = ''; x.on('data', (c) => (s += c)); x.on('end', () => r(JSON.parse(s))); }).on('error', () => r([])));
  let t; while (!(t = (await json()).find((x) => x.type === 'page'))) await sleep(200); const c = new WebSocket(t.webSocketDebuggerUrl); await new Promise((r) => c.on('open', r)); let id = 0;
  const cdp = (method, params = {}) => new Promise((r) => { const n = ++id; const h = (d) => { const j = JSON.parse(d); if (j.id === n) { c.off('message', h); r(j.result); } }; c.on('message', h); c.send(JSON.stringify({ id: n, method, params })); });
  const shot = async (n) => fs.writeFileSync(path.join(out, n), Buffer.from((await cdp('Page.captureScreenshot')).data, 'base64'));
  while (!fs.existsSync(path.join(data, 'pair.txt'))) await sleep(200); const p = fs.readFileSync(path.join(data, 'pair.txt'), 'utf8').split('|'); await sleep(1500);
  // Never publish a real pairing code: it holds this PC's name and address.
  const qr = await require('qrcode').toString('https://eyelend.edgebrainsoftware.com/download', { type: 'svg', margin: 0, color: { dark: '#0A0A0A', light: '#0000' } });
  await cdp('Runtime.evaluate', { expression: `document.querySelector('#qr').innerHTML=${JSON.stringify(qr)}` }); await sleep(200); await shot('app-pair.png');
  const w = new BrowserWindow({ show: false, webPreferences: { backgroundThrottling: false, nodeIntegration: true, contextIsolation: false } }); await w.loadFile(path.join(__dirname, 'blank.html')); const J = (s) => w.webContents.executeJavaScript(s);
  const svg = fs.readFileSync(path.join(__dirname, '../../website/public/scene.svg')).toString('base64');
  await J(`(async()=>{const i=new Image();i.src='data:image/svg+xml;base64,${svg}';await i.decode();const c=document.createElement('canvas');c.width=1920;c.height=1080;const x=c.getContext('2d');window.n=0;setInterval(()=>{x.drawImage(i,0,0,1920,1080);x.fillStyle=n++%2?'#efe9dc':'#efe9db';x.fillRect(0,0,2,2)},33);window.out=[];window.offer=async()=>{const p=window.pc=new RTCPeerConnection();p.onicecandidate=e=>e.candidate&&out.push({t:'ice',c:e.candidate.toJSON()});const s=c.captureStream(30);p.addTrack(s.getVideoTracks()[0],s);await p.setLocalDescription(await p.createOffer());out.push({t:'offer',sdp:p.localDescription.sdp})};window.back=async m=>{if(m.t==='answer')await pc.setRemoteDescription({type:'answer',sdp:m.sdp});if(m.t==='ice')await pc.addIceCandidate(m.c)}})()`);
  const ws = new WebSocket(`wss://127.0.0.1:${p[2]}/v1`, { rejectUnauthorized: false }); ws.on('open', () => ws.send(JSON.stringify({ t: 'pair', token: p[5], id: 'x', name: 'My phone' })));
  ws.on('message', async (d) => { const m = JSON.parse(d); if (m.t === 'go') { ws.send(JSON.stringify({ t: 'state', facing: 'back', hasTorch: true, torch: false, zoom: 1.4, maxZoom: 5 })); await J('offer()'); } if (m.t === 'answer' || m.t === 'ice') J(`back(${JSON.stringify(m)})`).catch(() => {}); });
  const iv = setInterval(async () => { for (const m of await J('out.splice(0)').catch(() => [])) ws.send(JSON.stringify(m)); }, 40);
  await sleep(9000); await shot('app-live.png'); clearInterval(iv); child.kill(); app.exit(0);
});
