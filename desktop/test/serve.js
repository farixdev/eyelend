// Headless server for the phone app's own tests: prints a pairing code.
const os = require('os'), fs = require('fs'), path = require('path');
const { Store } = require('../src/store'), { Server } = require('../src/server');
(async () => {
  const store = await new Store(path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'eyl-')), 's.json')).ready();
  const s = await new Server(store, { port: 0, discovery: 0, name: 'Test PC' }).start(); s.settings = { h: 720, fps: 30 };
  await new Promise((r) => setTimeout(r, 100));
  const out = (o) => process.stdout.write(JSON.stringify(o) + '\n'), code = () => { const p = s.pairing().text.split('|'); p[1] = '127.0.0.1'; return p.join('|'); };
  out({ code: code(), udp: s.udp.address().port });
  require('readline').createInterface({ input: process.stdin }).on('line', (l) => { if (l === 'code') out({ code: code() }); if (l === 'forget') s.forget(s.devices()[0].id); if (l === 'quit') process.exit(0); });
})();
