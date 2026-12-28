const $ = (s) => document.querySelector(s), $$ = (s) => [...document.querySelectorAll(s)];
const api = window.eyelend;
let state = null, stats = { live: false, w: 0, h: 0, fps: 0, mbps: 0, rtt: 0 }, adding = false, qrTimer = 0, qrShown = false, dismissedFault = '';

function toast(t) { const e = $('#toast'); e.textContent = t; e.classList.add('on'); clearTimeout(toast.t); toast.t = setTimeout(() => e.classList.remove('on'), 3500); }

async function drawQr() {
  clearTimeout(qrTimer);
  const q = await api.qr(), box = $('#qr');
  if (!q) { box.textContent = 'Pairing is unavailable. See the message at the top.'; return; }
  if (!q.hosts.length) { box.textContent = 'Connect this PC to Wi-Fi to get a code.'; qrTimer = setTimeout(drawQr, 3000); return; }
  box.innerHTML = q.svg; qrTimer = setTimeout(drawQr, q.refreshMs);
}

const APPS = { 'chrome.exe': 'Chrome', 'msedge.exe': 'Edge', 'firefox.exe': 'Firefox', 'zoom.exe': 'Zoom', 'obs64.exe': 'OBS Studio', 'ms-teams.exe': 'Teams', 'teams.exe': 'Teams', 'discord.exe': 'Discord', 'skype.exe': 'Skype', 'slack.exe': 'Slack', 'brave.exe': 'Brave', 'whatsapp.exe': 'WhatsApp' };
const appName = (e) => APPS[e.toLowerCase()] || e.replace(/\.exe$/i, '');

function render() {
  if (!state) return;
  const { devices, settings: s } = state, active = devices.find((d) => d.active), st = active?.state;
  const pairing = adding || !devices.length;
  $('#pair').hidden = !pairing; $('#pair-cancel').hidden = !devices.length;
  if (pairing && !qrShown) drawQr(); if (!pairing) { clearTimeout(qrTimer); $('#qr').textContent = ''; } qrShown = pairing;
  $('#idle').hidden = pairing || stats.live;
  if (active) { $('#idle-title').textContent = st?.paused ? 'Paused on your phone' : st?.error ? 'Your phone could not start its camera' : `Starting ${active.name}`; $('#idle-text').textContent = st?.paused ? 'Tap Resume on the phone to continue.' : st?.error || 'The picture appears in a moment.'; }
  else { $('#idle-title').textContent = 'Open Eyelend on your phone'; $('#idle-text').textContent = 'It connects by itself when both are on the same Wi-Fi. No need to scan again.'; }
  $('#hud').hidden = pairing || !stats.live;
  $('#hud-text').textContent = `${active?.name || 'Phone'}  ${stats.w}×${stats.h}  ${stats.fps} fps  ${stats.mbps.toFixed(1)} Mbps  ${stats.rtt} ms`;
  $('#live').className = `${s.mirror ? 'mirror' : ''} ${s.fill ? 'fill' : ''}`;
  $('#controls').hidden = !(active && st);
  if (st) {
    $('#torch').disabled = !st.hasTorch; $('#torch').setAttribute('aria-pressed', !!st.torch);
    $('#zoom-row').hidden = !(st.maxZoom > 1); $('#zoom').max = st.maxZoom || 1;
    if (document.activeElement !== $('#zoom') || !$('#zoom').matches(':active')) $('#zoom').value = st.zoom || 1;
    $('#zoom-out').textContent = `${Number($('#zoom').value).toFixed(1)}×`;
  }
  for (const g of $$('[data-set]')) for (const b of g.children) b.setAttribute('aria-pressed', String(s[g.dataset.set]) === b.value);
  for (const c of $$('[data-toggle]')) c.checked = !!s[c.dataset.toggle];
  $('[data-toggle=login]').disabled = !state.packaged;
  const list = $('#devices'); list.replaceChildren(...devices.map((d) => {
    const li = document.createElement('li'), n = document.createElement('div'); n.className = 'n';
    const b = document.createElement('b'); b.textContent = d.name; const t = document.createElement('small'); t.textContent = d.active ? 'Connected' : d.online ? 'Ready' : 'Not open'; n.append(b, t); li.append(n);
    if (d.online && !d.active) { const u = document.createElement('button'); u.className = 'use'; u.textContent = 'Use'; u.onclick = () => api.activate(d.id); li.append(u); }
    const r = document.createElement('button'); r.textContent = 'Remove'; r.setAttribute('aria-label', `Remove ${d.name}`);
    r.onclick = () => { if (r.dataset.sure) api.forget(d.id); else { r.dataset.sure = 1; r.textContent = 'Really?'; } }; li.append(r); return li;
  }));
  $('#clients').textContent = state.clients.length ? [...new Set(state.clients.map((c) => `${appName(c.exe)} (${c.width}×${c.height})`))].join(', ') : 'No app has it open. Choose “Eyelend Camera” in any video app.';
  $('#cam-state').textContent = { ok: 'Installed. Apps can see “Eyelend Camera”.', missing: 'Not installed. Press Repair to add it.', checking: 'Checking…' }[state.camera];
  $('#pc-state').textContent = `${state.pc}, ${state.hosts.join(', ') || 'no network'}`; $('#version').textContent = state.version;
  alerts();
}
function alerts() {
  const list = [];
  if (api.busError) list.push([`The camera cannot receive video: ${api.busError}. Restart Eyelend.`]);
  if (state.problem) list.push([state.problem === 'port' ? 'Another program is using the ports Eyelend needs. Close it, then restart Eyelend.' : `Phones cannot connect: ${state.problem}`]);
  if (!state.hosts.length) list.push(['This PC is not on a network. Connect to the same Wi-Fi as your phone.']);
  if (state.camera === 'missing') list.push(['Other apps cannot see Eyelend Camera yet.', 'Add camera', repair]);
  $('#alerts').replaceChildren(...list.map(([t, l, f]) => { const d = document.createElement('div'); d.className = 'alert'; const s = document.createElement('span'); s.textContent = t; d.append(s); if (l) { const b = document.createElement('button'); b.textContent = l; b.onclick = f; d.append(b); } return d; }));
}
async function repair() { const r = await api.repair(); toast(r === 'ok' ? 'Eyelend Camera is ready. Restart apps that were open.' : 'Windows blocked the camera. Reinstall Eyelend to fix it.'); }

for (const t of $$('[data-tab]')) t.onclick = () => { for (const o of $$('[data-tab]')) { const on = o === t; o.setAttribute('aria-selected', on); $(`#tab-${o.dataset.tab}`).hidden = !on; } };
for (const b of $$('[data-cmd]')) b.onclick = () => api.cmd(b.dataset.cmd, b.dataset.cmd === 'torch' ? b.getAttribute('aria-pressed') !== 'true' : undefined);
$('#zoom').oninput = (e) => { $('#zoom-out').textContent = `${Number(e.target.value).toFixed(1)}×`; api.cmd('zoom', Number(e.target.value)); };
for (const g of $$('[data-set]')) for (const b of g.children) b.onclick = () => api.set(g.dataset.set, g.dataset.set === 'fps' ? Number(b.value) : b.value);
for (const c of $$('[data-toggle]')) c.onchange = () => api.set(c.dataset.toggle, c.checked);
for (const b of $$('[data-open]')) b.onclick = () => api.open(b.dataset.open);
const acts = { add: () => { adding = true; qrShown = false; render(); }, cancel: () => { adding = false; render(); }, 'get-app': () => api.open('download'), repair };
for (const b of $$('[data-act]')) b.onclick = acts[b.dataset.act];

api.on('state', (s) => { state = s; render(); });
api.on('stats', (s) => { const was = stats.live; stats = s; if (was !== s.live) render(); else if (s.live && state) render(); });
api.on('paired', (d) => { adding = false; toast(`${d.name} is paired. It will connect by itself from now on.`); render(); });
api.on('network', () => { if (qrShown) drawQr(); });
api.on('fault', (m) => { if (m !== dismissedFault) { dismissedFault = m; toast(`Video problem: ${m}`); } });
api.snapshot().then((s) => { state = s; render(); });
