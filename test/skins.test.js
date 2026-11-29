// Prüft die Skin-Bibliothek: nur echte 64×64- oder 64×32-PNGs, Speichern, doppelte Skins, Löschen.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const registerSkins = require('../skins');

function png(w, h) {
  const buf = Buffer.alloc(64);
  Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]).copy(buf, 0);
  buf.writeUInt32BE(13, 8); buf.write('IHDR', 12, 'ascii');
  buf.writeUInt32BE(w, 16); buf.writeUInt32BE(h, 20);
  buf[40] = w ^ h; // damit verschiedene Größen verschiedene Dateien sind
  return buf;
}

test('checkSkin akzeptiert nur Minecraft-Skins', () => {
  assert.doesNotThrow(() => registerSkins.checkSkin(png(64, 64)));
  assert.doesNotThrow(() => registerSkins.checkSkin(png(64, 32)));
  assert.throws(() => registerSkins.checkSkin(png(128, 128)), /64×64/);
  assert.throws(() => registerSkins.checkSkin(Buffer.from('kein bild')), /PNG/);
});

test('Skins speichern, doppelt erkennen, umbenennen und löschen', async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'skins-'));
  const handlers = {};
  registerSkins({ ipc: { handle: (name, fn) => { handlers[name] = fn; } }, userData: dir, dialog: null, getWindow: () => null, shell: {} });
  const data = 'data:image/png;base64,' + png(64, 64).toString('base64');
  const a = await handlers['skins:addData']({ name: 'Test', data });
  const b = await handlers['skins:addData']({ name: 'Nochmal', data });
  assert.equal(a.id, b.id);
  assert.equal((await handlers['skins:list']()).length, 1);
  const renamed = await handlers['skins:update']({ id: a.id, name: 'Neu', slim: true });
  assert.equal(renamed.name, 'Neu'); assert.equal(renamed.slim, true);
  await handlers['skins:remove'](a.id);
  assert.equal((await handlers['skins:list']()).length, 0);
  assert.throws(() => handlers['skins:remove']('../../evil'), /Unbekannter/);
  fs.rmSync(dir, { recursive: true, force: true });
});
