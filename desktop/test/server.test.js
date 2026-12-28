const test = require('node:test'), assert = require('node:assert'), os = require('os'), path = require('path'), fs = require('fs'), dgram = require('dgram'), tls = require('tls');
const WebSocket = require('ws');
const { Store } = require('../src/store'), { Server, addresses, isPrivate } = require('../src/server');
const tmp = () => path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'eyl-')), 's.json');
async function up(file = tmp()) { const store = await new Store(file).ready(); const s = await new Server(store, { port: 0, discovery: 0 }).start(); s.settings = { h: 1080, fps: 30 }; return s; }
function phone(s, first) {
  const ws = new WebSocket(`wss://127.0.0.1:${s.port}/v1`, { rejectUnauthorized: false }), got = [], wait = [];
  ws.on('open', () => first && ws.send(JSON.stringify(first)));
  ws.on('message', (m) => { got.push(JSON.parse(m)); wait.splice(0).forEach((f) => f()); });
  const next = async (t) => { const end = Date.now() + 3000; while (Date.now() < end) { const i = got.findIndex((g) => g.t === t); if (i >= 0) return got.splice(i, 1)[0]; await new Promise((r) => { wait.push(r); setTimeout(r, 100); }); } throw new Error(`no ${t}, got ${JSON.stringify(got)}`); };
  return { ws, next, tx: (m) => ws.send(JSON.stringify(m)), closed: new Promise((r) => ws.on('close', r)) };
}
const token = (s) => s.pairing().text.split('|')[5];

test('pair once, then reconnect without a code', async () => {
  const file = tmp(); let s = await up(file);
  const a = phone(s, { t: 'pair', token: token(s), id: 'p1', name: 'Pixel' });
  const p = await a.next('paired'); assert.ok(p.secret); assert.deepEqual((await a.next('go')).settings, { h: 1080, fps: 30 });
  s.stop(); s = await up(file); // PC restarted
  const b = phone(s, { t: 'hello', id: 'p1', secret: p.secret }); await b.next('welcome'); await b.next('go');
  assert.ok(!fs.readFileSync(file, 'utf8').includes(p.secret), 'secret is stored hashed only'); s.stop();
});
test('codes are single use; wrong, reused and stranger attempts are refused', async () => {
  const s = await up(), t = token(s);
  await phone(s, { t: 'pair', token: t, id: 'p1', name: 'A' }).next('paired');
  const again = phone(s, { t: 'pair', token: t, id: 'p2', name: 'B' }); assert.equal((await again.next('denied')).reason, 'expired'); await again.closed;
  assert.equal((await phone(s, { t: 'pair', token: 'nope', id: 'p2' }).next('denied')).reason, 'expired');
  assert.equal((await phone(s, { t: 'hello', id: 'p1', secret: 'guess' }).next('denied')).reason, 'unknown');
  assert.equal((await phone(s, { t: 'hello', id: 'zz', secret: 'x' }).next('denied')).reason, 'unknown');
  const junk = phone(s); junk.ws.on('open', () => { junk.ws.send('not json'); junk.ws.send('null'); junk.ws.send('{"t":"offer","sdp":"x"}'); }); assert.equal((await junk.next('denied')).reason, 'bad'); s.stop();
});
test('previous code still works after a refresh, older ones do not', async () => {
  const s = await up(), a = token(s), b = token(s), c = token(s); assert.ok(a && c);
  assert.equal((await phone(s, { t: 'pair', token: a, id: 'x' }).next('denied')).reason, 'expired');
  await phone(s, { t: 'pair', token: b, id: 'x' }).next('paired'); s.stop();
});
test('two phones: standby, claim, and hand back when one leaves', async () => {
  const s = await up(); const left = []; s.on('left', (id) => left.push(id));
  const a = phone(s, { t: 'pair', token: token(s), id: 'a', name: 'A' }); await a.next('go');
  const b = phone(s, { t: 'pair', token: token(s), id: 'b', name: 'B' }); assert.equal((await b.next('standby')).by, 'A');
  let offers = 0; s.on('offer', () => offers++); b.tx({ t: 'offer', sdp: 'x' });
  b.tx({ t: 'claim' }); await b.next('go'); assert.equal((await a.next('standby')).by, 'B'); assert.equal(offers, 0, 'standby phone cannot send video');
  b.tx({ t: 'bye' }); await a.next('go'); assert.deepEqual(left, ['a', 'b']); s.stop();
});
test('removing a phone locks it out', async () => {
  const s = await up(); const a = phone(s, { t: 'pair', token: token(s), id: 'a', name: 'A' }); const { secret } = await a.next('paired');
  s.forget('a'); assert.equal((await a.next('denied')).reason, 'removed'); await a.closed;
  assert.equal((await phone(s, { t: 'hello', id: 'a', secret }).next('denied')).reason, 'unknown'); s.stop();
});
test('same phone reconnecting replaces its stale link', async () => {
  const s = await up(); const a = phone(s, { t: 'pair', token: token(s), id: 'a', name: 'A' }); const { secret } = await a.next('paired');
  const b = phone(s, { t: 'hello', id: 'a', secret }); await b.next('go'); await a.closed; assert.equal(s.devices().filter((d) => d.active).length, 1); s.stop();
});
test('QR fingerprint matches the certificate the phone will see', async () => {
  const s = await up(), f = s.pairing().text.split('|'); assert.equal(f[0], 'EYL1');
  const c = await new Promise((ok) => { const k = tls.connect({ port: s.port, host: '127.0.0.1', rejectUnauthorized: false }, () => { ok(k.getPeerCertificate()); k.destroy(); }); });
  assert.equal(Buffer.from(c.fingerprint256.replace(/:/g, ''), 'hex').toString('base64url'), f[4]); s.stop();
});
test('discovery answers only for this PC', async () => {
  const s = await up(); await new Promise((r) => setTimeout(r, 50)); const u = dgram.createSocket('udp4'), got = []; u.on('message', (m) => got.push(JSON.parse(m)));
  const port = s.udp.address().port; for (const m of ['junk', '{"eyelend":1,"find":"other"}', JSON.stringify({ eyelend: 1, find: s.store.data.pcId })]) u.send(m, port, '127.0.0.1');
  await new Promise((r) => setTimeout(r, 300)); assert.deepEqual(got, [{ eyelend: 1, id: s.store.data.pcId, port: s.port }]); u.close(); s.stop();
});
test('busy port moves to the next one', async () => {
  const a = await up(); const b = await new Server(await new Store(tmp()).ready(), { port: a.port, discovery: 0 }).start(); assert.ok(b.port > a.port); a.stop(); b.stop();
});
test('damaged settings file is set aside', async () => { const f = tmp(); fs.writeFileSync(f, '{oops'); const s = await new Store(f).ready(); assert.ok(s.data.pcId); assert.ok(fs.existsSync(`${f}.damaged`)); });
test('address ranking prefers real Wi-Fi over virtual adapters', () => {
  const i = (address) => [{ family: 'IPv4', internal: false, address }];
  assert.deepEqual(addresses({ 'vEthernet (WSL)': i('172.20.0.1'), Ethernet: i('10.0.0.5'), 'Wi-Fi': i('192.168.1.7'), x: i('169.254.1.1') }), ['192.168.1.7', '10.0.0.5', '172.20.0.1']);
  assert.ok(isPrivate('192.168.1.2') && !isPrivate('8.8.8.8') && !isPrivate('172.32.0.1'));
});
