const fs = require('fs'), crypto = require('crypto');
const DEFAULTS = { quality: '1080', fps: 30, mirror: false, fill: false, tray: true };
// Small JSON file, written atomically. A damaged file is set aside, not fatal.
class Store {
  constructor(file) {
    this.file = file; let d = {};
    try { d = JSON.parse(fs.readFileSync(file, 'utf8')); } catch (e) { if (e.code !== 'ENOENT') { try { fs.renameSync(file, `${file}.damaged`); } catch {} } }
    if (!d || typeof d !== 'object') d = {};
    this.data = { ...d, devices: Array.isArray(d.devices) ? d.devices : [], settings: { ...DEFAULTS, ...d.settings } };
  }
  async ready() {
    if (this.data.cert && this.data.key && this.data.pcId) return this;
    const until = new Date(); until.setFullYear(until.getFullYear() + 20);
    const p = await require('selfsigned').generate([{ name: 'commonName', value: 'Eyelend' }], { keyType: 'ec', algorithm: 'sha256', notBeforeDate: new Date(Date.now() - 864e5), notAfterDate: until });
    Object.assign(this.data, { cert: p.cert, key: p.private, pcId: crypto.randomBytes(9).toString('base64url'), devices: [] });
    this.save(); return this;
  }
  save() { const t = `${this.file}.tmp`; fs.writeFileSync(t, JSON.stringify(this.data, null, 1), { mode: 0o600 }); fs.renameSync(t, this.file); }
}
module.exports = { Store };
