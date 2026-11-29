// Prüft, dass fehlende Mod-Bilder bei gemeinsamen Packs nachgeladen werden.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const syncLocal = require('../sync-local');

test('Fehlende Mod-Bilder werden von Modrinth ergänzt', async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'sync-'));
  fs.mkdirSync(path.join(dir, 'Pack'));
  let inst = { id: 'Pack', name: 'Pack', mods: [{ file: 'a.jar', projectId: 'AANobbMI', versionId: 'v1v1' }, { file: 'b.jar', projectId: 'P7dR8mSH', icon: 'https://cdn.modrinth.com/b.png' }, { file: 'c.jar' }] };
  let asked;
  const local = syncLocal({
    readInst: () => JSON.parse(JSON.stringify(inst)), saveInst: (i) => { inst = i; }, instDir: (id) => path.join(dir, id),
    instanceWork: (id, fn) => fn(), fetchIcons: async (ids) => { asked = ids; return { AANobbMI: 'https://cdn.modrinth.com/a.png' }; },
  });
  assert.equal(await local.fillIcons('Pack'), true);
  assert.deepEqual(asked, ['AANobbMI']);
  assert.equal(inst.mods[0].icon, 'https://cdn.modrinth.com/a.png');
  assert.equal(await local.fillIcons('Pack'), false); // nichts mehr offen, keine neue Anfrage
  fs.rmSync(dir, { recursive: true, force: true });
});
