// Whole pipeline: simulated phone -> desktop app -> virtual camera -> a video
// app (Chromium getUserMedia). Run: npm run test:e2e [-- shots-folder]
const { app, BrowserWindow, session } = require('electron');
const { spawn } = require('child_process'), fs = require('fs'), os = require('os'), path = require('path'), http = require('http');
const WebSocket = require('ws');
const shots = process.argv.slice(2).find((a) => !a.startsWith('-') && !a.endsWith('.js'));
const data = fs.mkdtempSync(path.join(os.tmpdir(), 'eyl-e2e-'));
app.setPath('userData', path.join(data, 'harness'));
app.commandLine.appendSwitch('disable-features', 'WebRtcHideLocalIpsWithMdns,CalculateNativeWinOcclusion');
app.commandLine.appendSwitch('disable-renderer-backgrounding');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let child, failed = 0; const check = (ok, name, extra = '') => { console.log(`${ok ? 'ok  ' : 'FAIL'} ${name} ${extra}`); if (!ok) failed++; };
const until = async (f, ms, what) => { const end = Date.now() + ms; let v; while (Date.now() < end) { v = await f(); if (v) return v; await sleep(150); } throw new Error(`timed out: ${what}`); };

function launch() { child = spawn(process.execPath, [path.join(__dirname, '..'), '--remote-debugging-port=9377'], { env: { ...process.env, EYELEND_DATA: data }, stdio: ['ignore', 'pipe', 'pipe'] }); for (const s of [child.stdout, child.stderr]) s.on('data', (d) => { const t = String(d); if (/error|exception/i.test(t) && !/gpu|cache|DevTools/i.test(t)) console.log('[app]', t.trim().slice(0, 300)); }); }
const json = (u) => new Promise((ok) => http.get(u, (r) => { let s = ''; r.on('data', (d) => (s += d)); r.on('end', () => ok(JSON.parse(s))); }).on('error', () => ok(null)));
async function cdp(method, params = {}) {
  const t = (await until(() => json('http://127.0.0.1:9377/json'), 8000, 'app window')).find((x) => x.type === 'page'); const ws = new WebSocket(t.webSocketDebuggerUrl);
  await new Promise((r) => ws.on('open', r)); ws.send(JSON.stringify({ id: 1, method, params })); const m = await new Promise((r) => ws.on('message', (d) => { const j = JSON.parse(d); if (j.id === 1) r(j); })); ws.close(); return m.result;
}
const ui = async (expression) => (await cdp('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true })).result?.value;
async function shot(name) { if (!shots) return; fs.mkdirSync(shots, { recursive: true }); fs.writeFileSync(path.join(shots, `${name}.png`), Buffer.from((await cdp('Page.captureScreenshot')).data, 'base64')); }

app.whenReady().then(async () => {
  session.defaultSession.setPermissionRequestHandler((_w, _p, cb) => cb(true)); session.defaultSession.setPermissionCheckHandler(() => true);
  const mk = async () => { const w = new BrowserWindow({ show: false, width: 1280, height: 760, webPreferences: { backgroundThrottling: false, nodeIntegration: true, contextIsolation: false } }); await w.loadFile(path.join(__dirname, 'page.html')); return w; };
  const phone = await mk(), viewer = await mk();
  const P = async (s) => phone.webContents.executeJavaScript(s), V = (s) => viewer.webContents.executeJavaScript(s);

  // The video app: reads the virtual camera and decodes the picture.
  await V(`window.cam=async(w,h)=>{const d=(await navigator.mediaDevices.enumerateDevices()).find(x=>x.kind==='videoinput'&&x.label.startsWith('Eyelend Camera'));if(!d)return null;window.st?.getTracks().forEach(t=>t.stop());
    window.st=await navigator.mediaDevices.getUserMedia({video:{deviceId:{exact:d.deviceId},width:w,height:h,frameRate:30}});v.srcObject=st;await v.play();const s=st.getVideoTracks()[0].getSettings();return [d.label,s.width,s.height]};
    window.motion=async(ms)=>{const k=st.getVideoTracks()[0].clone(),r=new MediaStreamTrackProcessor({track:k,maxBufferSize:2}).readable.getReader(),seen=new Set(),lag=[];let n=0;const begin=performance.now(),buf=new Uint8Array(1920*2*4);
      while(performance.now()-begin<ms){const {value:f,done}=await r.read();if(done)break;const now=Date.now(),W=f.codedWidth;await f.copyTo(buf,{rect:{x:0,y:(f.codedHeight/2)&~1,width:W,height:2}});const y=f.format==='BGRA'||f.format==='BGRX'?4:1;f.close();n++;let t=0;for(let i=0;i<24;i++)t=t*2+(buf[((i+.5)*W/24|0)*y]>127?1:0);const l=((now%16777216)-t+16777216)%16777216;if(l<5000){seen.add(t);lag.push(l)}}
      await r.cancel();k.stop();const secs=(performance.now()-begin)/1000;lag.sort((a,b)=>a-b);return {n,secs,unique:seen.size,median:lag[lag.length>>1],p95:lag[lag.length*.95|0]}};
    window.look=async(ms)=>{const c=new OffscreenCanvas(480,270),x=c.getContext('2d',{willReadFrequently:true}),lag=[],seen=new Set(),k=st.getVideoTracks()[0].clone(),r=new MediaStreamTrackProcessor({track:k,maxBufferSize:1}).readable.getReader();let n=0,px;const begin=performance.now();
      while(performance.now()-begin<ms||!n){const {value:f,done}=await r.read();if(done)break;const now=Date.now();x.drawImage(f,0,0,480,270);window.raw=[f.displayWidth,f.displayHeight];f.close();const D=x.getImageData(0,0,480,270).data,g=(a,b)=>{const o=((b*270|0)*480+(a*480|0))*4;return [D[o],D[o+1],D[o+2]]};px=[g(.2,.2),g(.8,.2),g(.2,.8),g(.8,.8)];n++;
        let t=0;for(let i=0;i<24;i++)t=t*2+(g((i+.5)/24,.5)[0]>127?1:0);const l=((now%16777216)-t+16777216)%16777216;if(l<5000){lag.push(l);seen.add(t)}}
      await r.cancel();k.stop();const secs=(performance.now()-begin)/1000;lag.sort((a,b)=>a-b);return {n,secs,unique:seen.size,px,median:lag[lag.length>>1],p95:lag[lag.length*.95|0]}};0`);
  // The phone: a test card with a clock encoded in 24 black/white blocks.
  await P(`{const {ipcRenderer:_}=require('electron');const c=document.getElementById('c'),x=c.getContext('2d');window.size=(w,h)=>{c.width=w;c.height=h};size(1920,1080);
    window.draw=()=>{const W=c.width,H=c.height;[['#f00',0,0],['#0f0',1,0],['#00f',0,1],['#fff',1,1]].forEach(([k,a,b])=>{x.fillStyle=k;x.fillRect(a*W/2,b*H/2,W/2,H/2)});const t=Date.now()%16777216;for(let i=0;i<24;i++){x.fillStyle=t>>(23-i)&1?'#fff':'#000';x.fillRect(i*W/24,H*.42,W/24+1,H*.16)}};
    setInterval(draw,33);window.out=[];window.offer=async()=>{window.pc?.close();const p=window.pc=new RTCPeerConnection();p.onicecandidate=e=>e.candidate&&out.push({t:'ice',c:e.candidate.toJSON()});const s=c.captureStream(30);const tr=p.addTransceiver(s.getVideoTracks()[0],{direction:'sendonly',streams:[s]});
    const caps=RTCRtpSender.getCapabilities('video').codecs;tr.setCodecPreferences([...caps.filter(k=>/H264/.test(k.mimeType)),...caps.filter(k=>!/H264/.test(k.mimeType))]);await p.setLocalDescription(await p.createOffer());out.push({t:'offer',sdp:p.localDescription.sdp})};
    window.back=async m=>{if(m.t==='answer')await pc.setRemoteDescription({type:'answer',sdp:m.sdp});if(m.t==='ice')await pc.addIceCandidate(m.c)};0}`);
  let ws, secret, port; const inbox = [];
  const connect = (hello) => new Promise((ok, no) => {
    ws = new WebSocket(`wss://127.0.0.1:${port}/v1`, { rejectUnauthorized: false }); ws.on('error', no); ws.on('open', () => ws.send(JSON.stringify(hello)));
    ws.on('message', async (d) => { const m = JSON.parse(d); inbox.push(m); if (m.t === 'paired') secret = m.secret; if (m.t === 'go') { ws.send(JSON.stringify({ t: 'state', facing: 'back', hasTorch: true, torch: false, zoom: 1, maxZoom: 8 })); await P('offer()'); ok(); } if (m.t === 'denied') no(new Error(m.reason)); if (m.t === 'answer' || m.t === 'ice') await P(`back(${JSON.stringify(m)})`).catch((e) => console.log('rtc', e.message)); });
  });
  setInterval(async () => { for (const m of await P('out.splice(0)').catch(() => [])) if (ws?.readyState === 1) ws.send(JSON.stringify(m)); }, 30);
  const near = (p, q) => p.every((v, i) => Math.abs(v - q[i]) < 60);
  const card = [[255, 0, 0], [0, 255, 0], [0, 0, 255], [255, 255, 255]];
  const dark = (px) => px.every((p) => near(p, [10, 10, 10]));

  try {
    const first = await until(() => V('cam(1280,720)'), 5000, 'camera in list'); check(first, 'Chromium lists the camera', JSON.stringify(first));
    let r = await V('look(700)'); check(dark(r.px), 'shows the splash while Eyelend is closed');
    launch();
    const pair = (await until(() => { try { return fs.readFileSync(path.join(data, 'pair.txt'), 'utf8'); } catch {} }, 15000, 'QR code')).split('|'); port = pair[2];
    await sleep(600); await shot('1-pairing');
    await connect({ t: 'pair', token: pair[5], id: 'sim', name: 'Test phone' }); const t0 = Date.now();
    await until(async () => near((await V('look(100)')).px[0], card[0]), 10000, 'first live frame'); console.log(`     first picture ${Date.now() - t0} ms after connecting`);
    await sleep(3000); // let the encoder ramp up
    const at = await V('cam(1920,1080)'); check(at[1] === 1920 && at[2] === 1080, 'opens at 1920x1080'); await sleep(500);
    r = await V('look(300)'); check(r.px.every((p, i) => near(p, card[i])), 'colours and orientation are right', JSON.stringify(r.px));
    r = await V('motion(6000)'); check(r.unique / r.secs > 24, 'smooth motion', `${(r.unique / r.secs).toFixed(1)} new frames/s, camera delivered ${(r.n / r.secs).toFixed(1)}/s`); check(r.median < 250, 'low delay, glass to app', `median ${r.median} ms, p95 ${r.p95} ms`);
    const s = await ui(`document.querySelector('#hud-text').textContent`); check(/1920×1080/.test(s), 'app reports 1080p', s); await shot('2-live');
    check(/1920×1080/.test(await ui(`document.querySelector('#clients').textContent`)), 'app shows who is using the camera');
    await ui(`eyelend.set('mirror',true)`); await sleep(400); r = await V('look(200)'); check(near(r.px[0], card[1]) && near(r.px[1], card[0]), 'mirror'); await ui(`eyelend.set('mirror',false)`);
    await P('size(1080,1920)'); await sleep(2500); r = await V('look(300)'); const edge = await V(`(()=>{const c=document.createElement('canvas');c.width=v.videoWidth;c.height=v.videoHeight;const x=c.getContext('2d');x.drawImage(v,0,0);return [...x.getImageData(20,540,1,1).data,...x.getImageData(c.width*.4,200,1,1).data]})()`);
    check(near(edge.slice(0, 3), [0, 0, 0]) && near(edge.slice(4, 7), card[0]), 'portrait phone gets side bars, not stretching', edge.join());
    await ui(`eyelend.set('fill',true)`); await sleep(400); r = await V('look(200)'); check(near(r.px[0], card[0]) && near(r.px[3], card[3]), 'fill crops instead'); await ui(`eyelend.set('fill',false)`); await P('size(1920,1080)');
    await ui(`eyelend.cmd('flip');eyelend.set('quality','720')`); await sleep(300); check(inbox.some((m) => m.op === 'flip') && inbox.some((m) => m.op === 'quality' && m.v.h === 720), 'phone receives remote controls');
    const state = (o) => ws.send(JSON.stringify({ t: 'state', facing: 'back', hasTorch: false, zoom: 1, maxZoom: 5, ...o })); state({ paused: true }); await sleep(900); r = await V('look(200)'); check(dark(r.px) && await ui(`document.querySelector('#idle-title').textContent`) === 'Paused on your phone', 'pausing hides the picture at once');
    state({ paused: false }); await P('offer()'); await until(async () => near((await V('look(100)')).px[0], card[0]), 8000, 'picture after resume'); check(true, 'resumes');
    ws.terminate(); await P('pc.close()'); await sleep(2600); r = await V('look(300)'); check(dark(r.px), 'Wi-Fi drop shows a card, camera stays open'); await shot('3-offline');
    const t1 = Date.now(); await connect({ t: 'hello', id: 'sim', secret }); await until(async () => near((await V('look(100)')).px[0], card[0]), 10000, 'picture after reconnect'); check(true, 'reconnects without scanning', `${Date.now() - t1} ms`);
    await ui(`document.querySelector('[data-tab=how]').click()`); await sleep(150); await shot('4-how'); await ui(`document.querySelector('[data-tab=settings]').click()`); await sleep(150); await shot('5-settings');
    child.kill(); await sleep(3800); r = await V('look(300)'); check(dark(r.px), 'closing Eyelend returns to the splash, viewer keeps running');
    ws.removeAllListeners('error'); ws.on('error', () => {}); launch(); await sleep(3500); await connect({ t: 'hello', id: 'sim', secret }); await until(async () => near((await V('look(100)')).px[0], card[0]), 10000, 'picture after app restart'); check(true, 'recovers after Eyelend restarts');
  } catch (e) { check(false, 'run stopped:', e.message); await shot('failure').catch(() => {}); }
  child?.kill(); console.log(failed ? `${failed} FAILED` : 'pipeline passed'); setTimeout(() => app.exit(failed ? 1 : 0), 300);
});
