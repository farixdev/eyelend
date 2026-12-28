// Pairing, discovery and signalling. Listens on the local network only and
// never contacts the internet. Video itself flows over WebRTC, not through here.
const https = require('https'), dgram = require('dgram'), os = require('os'), crypto = require('crypto');
const { EventEmitter } = require('events');
const { WebSocketServer } = require('ws');

const PORT = 47810, DISCOVERY = 47809, TOKEN_MS = 120000;
const b64 = (b) => Buffer.from(b).toString('base64url');
const sha = (s) => crypto.createHash('sha256').update(s).digest();
const same = (a, b) => { const x = sha(String(a)), y = sha(String(b)); return crypto.timingSafeEqual(x, y); };
const clean = (s, n = 40) => String(s ?? '').replace(/[\x00-\x1f\x7f]/g, '').trim().slice(0, n);

const VIRTUAL = /vethernet|virtual|vmware|vbox|hyper-v|wsl|docker|tailscale|zerotier|vpn|tap|tun|bluetooth|loopback/i;
function isPrivate(ip) {
  const [a, b] = ip.split('.').map(Number);
  return a === 10 || a === 127 || (a === 172 && b >= 16 && b < 32) || (a === 192 && b === 168) || (a === 169 && b === 254) || (a === 100 && b >= 64 && b < 128);
}
function addresses(ifs = os.networkInterfaces()) {
  const out = [];
  for (const [name, list] of Object.entries(ifs)) for (const i of list || []) {
    if (i.family !== 'IPv4' || i.internal || i.address.startsWith('169.254.')) continue;
    const score = (VIRTUAL.test(name) ? 0 : 10) + (/wi-?fi|wlan|wireless/i.test(name) ? 2 : 0) + (i.address.startsWith('192.168.') ? 1 : 0);
    out.push({ ip: i.address, score });
  }
  return out.sort((a, b) => b.score - a.score).slice(0, 4).map((x) => x.ip);
}

class Server extends EventEmitter {
  // store: { data: { pcId, cert, key, devices: [] }, save() }
  constructor(store, { port = PORT, discovery = DISCOVERY, name = os.hostname() } = {}) {
    super();
    Object.assign(this, { store, wantPort: port, wantDiscovery: discovery, name: clean(name) || 'My PC' });
    this.conns = new Map(); this.active = null; this.tokens = []; this.settings = {};
    this.fp = b64(new crypto.X509Certificate(store.data.cert).fingerprint256.split(':').map((h) => parseInt(h, 16)));
  }
  async start() {
    this.http = https.createServer({ key: this.store.data.key, cert: this.store.data.cert, minVersion: 'TLSv1.2' }, (q, r) => { r.writeHead(404); r.end(); });
    this.http.on('tlsClientError', () => {});
    let port = this.wantPort;
    for (let i = 0; ; i++, port++) {
      try {
        await new Promise((ok, no) => { this.http.once('error', no); this.http.listen(port, '0.0.0.0', () => { this.http.off('error', no); ok(); }); });
        break;
      } catch (e) { if (!['EADDRINUSE', 'EACCES'].includes(e.code) || i >= 9) throw e; }
    }
    this.port = this.http.address().port;
    this.http.on('error', (e) => this.emit('problem', e));
    this.wss = new WebSocketServer({ server: this.http, path: '/v1', maxPayload: 256 * 1024 });
    this.wss.on('error', () => {});
    this.wss.on('connection', (ws, q) => this.onConn(ws, q));
    this.pinger = setInterval(() => { for (const ws of this.wss.clients) { if (ws.missed >= 2) ws.terminate(); else { ws.missed = (ws.missed || 0) + 1; try { ws.ping(); } catch {} } } }, 3000);
    this.udp = dgram.createSocket({ type: 'udp4', reuseAddr: true });
    this.udp.on('error', (e) => { this.emit('discovery-off', e); try { this.udp.close(); } catch {} this.udp = null; });
    this.udp.on('message', (m, from) => {
      if (m.length > 512 || !isPrivate(from.address)) return;
      let q; try { q = JSON.parse(m); } catch { return; }
      if (q?.eyelend === 1 && q.find === this.store.data.pcId) this.udp?.send(JSON.stringify({ eyelend: 1, id: q.find, port: this.port }), from.port, from.address, () => {});
    });
    this.udp.bind(this.wantDiscovery);
    return this;
  }
  stop() { clearInterval(this.pinger); for (const ws of this.wss?.clients || []) ws.terminate(); this.wss?.close(); this.http?.close(); try { this.udp?.close(); } catch {} }

  // One-time pairing code. The previous one stays valid briefly so a code that
  // rotates while someone is scanning it still works.
  pairing() {
    const now = Date.now();
    this.tokens = this.tokens.filter((t) => t.until > now).slice(-1);
    this.tokens.push({ v: b64(crypto.randomBytes(16)), until: now + TOKEN_MS * 2 });
    const hosts = addresses();
    return { hosts, port: this.port, refreshMs: TOKEN_MS, text: ['EYL1', hosts.join(','), this.port, this.store.data.pcId, this.fp, this.tokens.at(-1).v, encodeURIComponent(this.name)].join('|') };
  }

  onConn(ws, q) {
    const ip = (q.socket.remoteAddress || '').replace(/^::ffff:/, '');
    if (!isPrivate(ip)) return ws.terminate();
    ws.on('pong', () => { ws.missed = 0; });
    ws.on('error', () => {});
    const late = setTimeout(() => ws.terminate(), 8000);
    const deny = (reason) => { this.tx(ws, { t: 'denied', reason }); setTimeout(() => ws.close(4001, reason), 50); };
    ws.on('message', (raw) => {
      let m; try { m = JSON.parse(raw); } catch { return; }
      if (!m || typeof m !== 'object') return;
      ws.missed = 0;
      if (ws.device) return this.onMsg(ws, m);
      const devices = this.store.data.devices;
      if (m.t === 'pair') {
        const i = this.tokens.findIndex((t) => t.until > Date.now() && same(t.v, m.token));
        const id = clean(m.id, 64);
        if (i < 0) return deny('expired');
        if (!id) return deny('bad');
        this.tokens = [];
        const secret = b64(crypto.randomBytes(32));
        const d = { id, name: clean(m.name) || 'Phone', hash: b64(sha(secret)), added: Date.now() };
        const at = devices.findIndex((x) => x.id === id);
        if (at >= 0) devices[at] = d; else devices.push(d);
        this.store.save();
        this.tx(ws, { t: 'paired', secret, pcId: this.store.data.pcId, pcName: this.name });
        clearTimeout(late); this.join(ws, d); this.emit('paired', d);
      } else if (m.t === 'hello') {
        const d = devices.find((x) => x.id === m.id);
        if (!d || !same(d.hash, b64(sha(String(m.secret))))) return deny('unknown');
        if (m.name) d.name = clean(m.name) || d.name;
        this.tx(ws, { t: 'welcome', pcName: this.name });
        clearTimeout(late); this.join(ws, d);
      } else deny('bad');
    });
    ws.on('close', () => {
      clearTimeout(late);
      if (!ws.device || this.conns.get(ws.device.id) !== ws) return;
      const id = ws.device.id;
      this.conns.delete(id);
      if (this.active === id) { this.active = null; this.emit('left', id, !!ws.bye); const next = [...this.conns.keys()].at(-1); if (next) this.activate(next); }
      this.emit('change');
    });
  }
  join(ws, d) {
    const old = this.conns.get(d.id);
    ws.device = d; this.conns.set(d.id, ws);
    if (old) { old.device = null; old.terminate(); if (this.active === d.id) { this.active = null; this.emit('left', d.id, false); } }
    if (!this.active) this.activate(d.id); else this.tx(ws, { t: 'standby', by: clean(this.conns.get(this.active)?.device?.name) });
    this.emit('change');
  }
  activate(id) {
    const ws = this.conns.get(id); if (!ws) return false;
    if (this.active === id) return true;
    const prev = this.active; this.active = id;
    if (prev) { this.emit('left', prev, true); this.tx(this.conns.get(prev), { t: 'standby', by: ws.device.name }); }
    this.tx(ws, { t: 'go', settings: this.settings }); this.emit('change'); return true;
  }
  onMsg(ws, m) {
    const id = ws.device.id;
    if (m.t === 'bye') { ws.bye = true; return ws.close(); }
    if (m.t === 'claim') return void this.activate(id);
    if (this.active !== id) return;
    if (m.t === 'offer' && typeof m.sdp === 'string') this.emit('offer', id, m.sdp);
    else if (m.t === 'ice' && m.c && typeof m.c === 'object') this.emit('ice', id, m.c);
    else if (m.t === 'state') { if (m.paused && !ws.state?.paused) this.emit('left', id, 'paused'); ws.state = m; this.emit('change'); }
  }
  tx(ws, m) { if (ws?.readyState === 1) ws.send(JSON.stringify(m)); }
  toActive(m) { this.tx(this.conns.get(this.active), m); }
  // Ask the active phone to start over with a fresh connection.
  restart() { this.toActive({ t: 'go', settings: this.settings }); }
  forget(id) {
    const d = this.store.data.devices; const i = d.findIndex((x) => x.id === id); if (i < 0) return;
    d.splice(i, 1); this.store.save();
    const ws = this.conns.get(id);
    if (ws) { this.tx(ws, { t: 'denied', reason: 'removed' }); setTimeout(() => ws.close(), 50); }
    this.emit('change');
  }
  devices() { return this.store.data.devices.map((d) => { const ws = this.conns.get(d.id); return { id: d.id, name: d.name, online: !!ws, active: this.active === d.id, state: this.active === d.id ? ws?.state ?? null : null }; }); }
}
module.exports = { Server, addresses, isPrivate, PORT, DISCOVERY };
