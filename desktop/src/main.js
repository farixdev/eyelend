const { app, BrowserWindow, Tray, Menu, ipcMain, shell, nativeImage, dialog, session } = require('electron');
const path = require('path'), fs = require('fs'), os = require('os');
const { execFile } = require('child_process');
const QR = require('qrcode');
const { Store } = require('./store'), { Server, addresses } = require('./server');

const REPO = 'https://github.com/farixdev/eyelend';
const LINKS = { github: 'https://github.com/farixdev', repo: REPO, site: 'https://eyelend.edgebrainsoftware.com', download: 'https://eyelend.edgebrainsoftware.com/download', edgebrain: 'https://www.edgebrainsoftware.com/' };
const testDir = !app.isPackaged && process.env.EYELEND_DATA;
if (testDir) app.setPath('userData', testDir);
// The phone needs this PC's real local address to connect directly.
app.commandLine.appendSwitch('disable-features', 'WebRtcHideLocalIpsWithMdns,CalculateNativeWinOcclusion');
app.commandLine.appendSwitch('disable-renderer-backgrounding');

let win, tray, store, server, quitting = false, toldTray = false, clients = [], problem = null;
const ICON = path.join(__dirname, '..', 'ui', 'tray.png');

if (!app.requestSingleInstanceLock()) app.quit(); else {
  app.on('second-instance', () => show());
  app.whenReady().then(boot).catch((e) => { dialog.showErrorBox('Eyelend could not start', `${e.message}\n\nRestart your PC and try again. If it keeps happening, report it at ${REPO}/issues`); app.exit(1); });
}
app.on('before-quit', () => { quitting = true; });
app.on('window-all-closed', () => {});
app.on('will-quit', () => server?.stop());

function phoneSettings() { const s = store.data.settings; return { h: Number(s.quality), fps: s.fps }; }

async function boot() {
  Menu.setApplicationMenu(null);
  app.setAppUserModelId('dev.farisx.eyelend');
  store = await new Store(path.join(app.getPath('userData'), 'eyelend.json')).ready();
  server = new Server(store, testDir ? { port: Number(process.env.EYELEND_PORT) || 47910, discovery: 47909 } : {});
  server.settings = phoneSettings();
  server.on('change', push);
  server.on('paired', (d) => send('paired', { name: d.name }));
  server.on('offer', (id, sdp) => send('rtc', { t: 'offer', id, sdp }));
  server.on('ice', (id, c) => send('rtc', { t: 'ice', id, c }));
  server.on('left', (id, bye) => send('rtc', { t: 'left', id, bye }));
  server.on('problem', (e) => { problem = e.message; push(); });
  try { await server.start(); } catch (e) { problem = e.code === 'EADDRINUSE' ? 'port' : e.message; }
  session.defaultSession.setPermissionRequestHandler((_w, _p, cb) => cb(false));

  win = new BrowserWindow({
    width: 1080, height: 700, minWidth: 860, minHeight: 580, show: false, backgroundColor: '#0A0A0A', icon: ICON, title: 'Eyelend',
    titleBarStyle: 'hidden', titleBarOverlay: { color: '#0A0A0A', symbolColor: '#FFFFFF', height: 44 },
    webPreferences: { preload: path.join(__dirname, 'preload.js'), sandbox: false, contextIsolation: true, nodeIntegration: false, backgroundThrottling: false },
  });
  win.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
  win.webContents.on('will-navigate', (e) => e.preventDefault());
  win.webContents.on('render-process-gone', () => { if (!quitting) { win.reload(); setTimeout(() => server.restart(), 1500); } });
  win.on('close', (e) => {
    if (quitting) return;
    if (!store.data.settings.tray) { quitting = true; return app.quit(); }
    e.preventDefault(); win.hide();
    if (!toldTray) { toldTray = true; tray?.displayBalloon({ title: 'Eyelend is still running', content: 'Your phone stays available as a camera. Right-click the eye icon to quit.', iconType: 'info' }); }
  });
  if (!process.argv.includes('--hidden')) win.once('ready-to-show', () => win.show());
  await win.loadFile(path.join(__dirname, '..', 'ui', 'index.html'));

  tray = new Tray(nativeImage.createFromPath(ICON).resize({ width: 16, height: 16, quality: 'best' }));
  tray.on('click', show); trayMenu();
  // Addresses change when the PC moves network, so keep the QR code truthful.
  let last = addresses().join(); setInterval(() => { const n = addresses().join(); if (n !== last) { last = n; push(); send('network', null); } }, 3000);
}
function show() { if (!win) return; if (win.isMinimized()) win.restore(); win.show(); win.focus(); }
function trayMenu() {
  const live = server.devices().find((d) => d.active);
  tray?.setToolTip(live ? `Eyelend: ${live.name} connected` : 'Eyelend: waiting for your phone');
  tray?.setContextMenu(Menu.buildFromTemplate([
    { label: live ? `${live.name} connected` : 'No phone connected', enabled: false }, { type: 'separator' },
    { label: 'Open Eyelend', click: show }, { label: 'Quit', click: () => { quitting = true; app.quit(); } }]));
}
const send = (ch, v) => { if (win && !win.isDestroyed()) win.webContents.send(ch, v); };

// ---- virtual camera registration
const CLSID = '{7E1D5A3C-4B0E-4C7D-9A52-E7E1E9D0CA01}';
const dll = (a) => app.isPackaged ? path.join(process.resourcesPath, 'camera', `eyelend-camera-${a}.dll`) : path.join(__dirname, '..', '..', 'camera', 'build', `eyelend-camera-${a}.dll`);
const run = (f, a) => new Promise((ok) => execFile(f, a, { windowsHide: true }, (e, out) => ok(e ? null : out)));
const reg = path.join(process.env.SystemRoot || 'C:\\Windows', 'System32', 'reg.exe');
let camera = 'checking';
async function checkCamera() {
  const out = await run(reg, ['query', `HKCR\\CLSID\\${CLSID}\\InprocServer32`, '/ve', '/reg:64']);
  const file = out?.match(/REG_SZ\s+(.+?)\s*$/m)?.[1];
  camera = file && fs.existsSync(file) ? 'ok' : 'missing'; push(); return camera;
}
async function installCamera() {
  const root = process.env.SystemRoot || 'C:\\Windows';
  await Promise.all([['System32', 'x86_64'], ['SysWOW64', 'x86']].map(([d, a]) => run(path.join(root, d, 'regsvr32.exe'), ['/s', '/n', '/i:user', dll(a)])));
  return checkCamera();
}

function snapshot() {
  const l = app.getLoginItemSettings({ args: ['--hidden'] });
  return { devices: server.devices(), settings: { ...store.data.settings, login: l.openAtLogin }, clients, camera, problem, hosts: addresses(), pc: server.name, version: app.getVersion(), packaged: app.isPackaged };
}
let queued; function push() { clearTimeout(queued); queued = setTimeout(() => { send('state', snapshot()); trayMenu(); }, 30); }

ipcMain.handle('snapshot', () => { checkCamera(); return snapshot(); });
ipcMain.handle('qr', async () => {
  if (!server.port) return null;
  const p = server.pairing();
  if (testDir) fs.writeFileSync(path.join(testDir, 'pair.txt'), p.text);
  return { ...p, svg: await QR.toString(p.text, { type: 'svg', margin: 0, errorCorrectionLevel: 'M', color: { dark: '#0A0A0A', light: '#0000' } }) };
});
ipcMain.handle('rtc', (_e, m) => { if (m.id === server.active) { const { id, ...x } = m; server.toActive(x); } });
ipcMain.handle('restart', () => server.restart());
ipcMain.handle('cmd', (_e, op, v) => { if (['flip', 'torch', 'zoom'].includes(op)) server.toActive({ t: 'cmd', op, v }); });
ipcMain.handle('activate', (_e, id) => server.activate(id));
ipcMain.handle('forget', (_e, id) => server.forget(id));
ipcMain.handle('clients', (_e, c) => { if (JSON.stringify(c) !== JSON.stringify(clients)) { clients = c; push(); } });
ipcMain.handle('repair', installCamera);
ipcMain.handle('open', (_e, k) => { if (LINKS[k]) shell.openExternal(LINKS[k]); });
ipcMain.handle('set', (_e, k, v) => {
  const ok = { quality: ['720', '1080'], fps: [30, 60], mirror: [true, false], fill: [true, false], tray: [true, false], login: [true, false] };
  if (!ok[k]?.includes(v)) return;
  if (k === 'login') { if (app.isPackaged) app.setLoginItemSettings({ openAtLogin: v, args: ['--hidden'] }); }
  else {
    store.data.settings[k] = v; store.save();
    if (k === 'quality' || k === 'fps') { server.settings = phoneSettings(); server.toActive({ t: 'cmd', op: 'quality', v: server.settings }); }
  }
  push();
});
