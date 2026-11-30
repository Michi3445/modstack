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

test('Beitreten lädt alle Mods (parallel) und meldet den Fortschritt', async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'join-'));
  const saved = {}; const reports = [];
  const pack = { name: 'Gruppe', mc: '1.20.1', loader: 'fabric', loaderVersion: '0.16.9', revision: 2, chat: 'g-x', owner: 'o', manual: [], entries: {
    AAAA: { versionId: 'va11', kind: 'mod', optional: false, title: 'A', version: '1' },
    BBBB: { versionId: 'vb11', kind: 'mod', optional: false, title: 'B', version: '1' },
    CCCC: { versionId: 'vc11', kind: 'mod', optional: true, title: 'C', version: '1' },
  } };
  const local = syncLocal({
    readInst: (id) => JSON.parse(JSON.stringify(saved[id])), saveInst: (i) => { saved[i.id] = i; }, saveNewInst: (i) => { saved[i.id] = i; },
    instDir: (id) => path.join(dir, id), instRoot: () => dir, newInstId: () => 'Gruppe', instanceWork: (id, fn) => fn(),
    kindOf: (m) => m.kind, entryPath: (id, m) => path.join(dir, id, 'mods', m.file),
    fetchVersion: async (id) => ({ id, project_id: { va11: 'AAAA', vb11: 'BBBB', vc11: 'CCCC' }[id], game_versions: ['1.20.1'], loaders: ['fabric'], version_number: '1', files: [{ primary: true, filename: id + '.jar' }] }),
    download: async (record, file) => { await new Promise((r) => setTimeout(r, 5)); fs.writeFileSync(file, record.filename); },
    report: (text) => reports.push(text),
  });
  const inst = await local.join('s-' + 'a'.repeat(32), pack, 'me', []);
  assert.deepEqual(inst.mods.map((m) => m.file).sort(), ['va11.jar', 'vb11.jar']);
  assert.ok(fs.existsSync(path.join(dir, 'Gruppe', 'mods', 'va11.jar')));
  assert.equal(reports.at(-1), 'Lade Mods für „Gruppe“ 2 von 2 …');
  fs.rmSync(dir, { recursive: true, force: true });
});

test('Übernehmen blockiert die Instanz nicht (keine Sperre in der Sperre)', async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'apply-'));
  fs.mkdirSync(path.join(dir, 'Pack', 'mods'), { recursive: true });
  let inst = { id: 'Pack', name: 'Pack', mc: '1.20.1', loader: 'fabric', loaderVersion: '0.16.9', mods: [],
    sync: { packId: 's-' + 'a'.repeat(32), account: 'me', revision: 1, chat: 'g-x', optional: [], managed: [] } };
  // Gleiche Sperre wie in main.js: Aufgaben pro Instanz laufen nacheinander
  const jobs = new Map();
  const instanceWork = (id, fn) => { const task = (jobs.get(id) || Promise.resolve()).catch(() => {}).then(fn); jobs.set(id, task); return task.finally(() => { if (jobs.get(id) === task) jobs.delete(id); }); };
  const pack = { name: 'Pack', mc: '1.20.1', loader: 'fabric', loaderVersion: '0.16.9', revision: 2, chat: 'g-x', owner: 'o', manual: [], entries: {
    AAAA: { versionId: 'va11', kind: 'mod', optional: false, title: 'A', version: '1' } } };
  const local = syncLocal({
    readInst: () => JSON.parse(JSON.stringify(inst)), saveInst: (i) => { inst = i; }, instDir: (id) => path.join(dir, id), instanceWork,
    kindOf: (m) => m.kind, entryPath: (id, m) => path.join(dir, id, 'mods', m.file),
    backups: { ensureIdle: async () => {}, snapshot: async () => {} },
    history: { replaceMany: (i, changes, patch) => { for (const c of changes) { fs.renameSync(c.staged, path.join(dir, 'Pack', 'mods', c.next.file)); i.mods.push(c.next); } Object.assign(i, patch); inst = i; } },
    fetchVersion: async (id) => ({ id, project_id: 'AAAA', game_versions: ['1.20.1'], loaders: ['fabric'], version_number: '1', files: [{ primary: true, filename: 'a.jar' }] }),
    download: async (record, file) => fs.writeFileSync(file, 'x'),
    fetchIcons: async () => ({ AAAA: 'https://cdn.modrinth.com/a.png' }),
  });
  const done = await Promise.race([local.apply('Pack', 's-' + 'a'.repeat(32), pack, 'me', []).then(() => 'fertig'), new Promise((r) => setTimeout(() => r('hängt'), 2000))]);
  assert.equal(done, 'fertig');
  assert.equal(inst.mods[0].icon, 'https://cdn.modrinth.com/a.png');
  fs.rmSync(dir, { recursive: true, force: true });
});
