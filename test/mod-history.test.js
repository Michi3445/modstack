// Datei ersetzen (CurseForge- oder manuelle Mod) und wieder rückgängig machen.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const modHistory = require('../mod-history');

function setup(mods) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'hist-'));
  fs.mkdirSync(path.join(dir, 'Pack', 'mods'), { recursive: true });
  let inst = { id: 'Pack', mods };
  for (const m of mods) fs.writeFileSync(path.join(dir, 'Pack', 'mods', m.file), 'alt:' + m.file);
  const h = modHistory({
    instDir: (id) => path.join(dir, id),
    entryPath: (id, m) => path.join(dir, id, 'mods', m.file + (m.disabled ? '.disabled' : '')),
    saveInst: (i) => { inst = JSON.parse(JSON.stringify(i)); },
    settings: () => ({}),
  });
  const replace = (old, next) => {
    const stage = path.join(dir, 'Pack', 'stage');
    fs.writeFileSync(stage, 'neu:' + next.file);
    h.replace(inst, inst.mods.find((m) => m.file === old), next, stage);
  };
  return { dir, h, replace, get inst() { return inst; } };
}

for (const [name, old, next] of [
  ['CurseForge-Mod', { file: 'godwand-1.8.3.jar', title: 'God Wand', cf: { projectId: 1760928, fileId: 1 }, kind: 'mod' },
    { file: 'godwand-1.8.4.jar', title: 'God Wand', cf: { projectId: 1760928 }, kind: 'mod' }],
  ['manuelle Mod', { file: 'eigen-1.0.jar', title: 'Eigen', manual: true, kind: 'mod' },
    { file: 'eigen-1.1.jar', title: 'Eigen', manual: true, kind: 'mod', slot: 'eigen-1.0.jar' }],
]) {
  test(`Datei ersetzen und rückgängig: ${name}`, () => {
    const t = setup([old]);
    const mods = path.join(t.dir, 'Pack', 'mods');
    t.replace(old.file, next);
    assert.deepEqual(fs.readdirSync(mods), [next.file]);
    assert.equal(fs.readFileSync(path.join(mods, next.file), 'utf8'), 'neu:' + next.file);
    assert.equal(t.inst.mods[0].file, next.file);
    const key = t.h.previous(t.inst, next.file);
    assert.ok(key, 'Rückgängig ist möglich');
    t.h.undo(t.inst, key, false);
    assert.deepEqual(fs.readdirSync(mods), [old.file]);
    assert.equal(fs.readFileSync(path.join(mods, old.file), 'utf8'), 'alt:' + old.file);
    assert.equal(t.inst.mods[0].file, old.file);
    fs.rmSync(t.dir, { recursive: true, force: true });
  });
}
