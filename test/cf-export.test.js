const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { curseForgePack } = require('../cf-export');

function instance(t) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'cf-export-'));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  const put = (rel, text) => { fs.mkdirSync(path.dirname(path.join(dir, rel)), { recursive: true }); fs.writeFileSync(path.join(dir, rel), text); };
  put('mods/sodium.jar', 'sodium');
  put('mods/cfmod.jar', 'cf');
  put('mods/off.jar.disabled', 'off');
  put('shaderpacks/bsl.zip', 'bsl');
  put('config/a/b.toml', 'x=1');
  put('options.txt', 'fov:1');
  const inst = { name: 'Test', mc: '1.21.1', loader: 'neoforge', mods: [
    { file: 'sodium.jar' },
    { file: 'cfmod.jar', cf: { projectId: 11, fileId: 22 } },
    { file: 'off.jar', disabled: true },
    { file: 'bsl.zip', kind: 'shader' },
    { file: 'weg.jar', title: 'Weg' },
  ] };
  const folders = { shader: 'shaderpacks', resourcepack: 'resourcepacks' };
  return { inst, dir, entryPath: (m) => path.join(dir, folders[m.kind] || 'mods', m.file) };
}

test('CurseForge-Profil: verlinkte Mods im Manifest, Rest als overrides', (t) => {
  const pack = curseForgePack({ ...instance(t), loaderVersion: '21.1.77', includeConfig: true });
  const manifest = JSON.parse(pack.entries[0].data);
  assert.equal(pack.entries[0].name, 'manifest.json');
  assert.equal(manifest.manifestType, 'minecraftModpack');
  assert.deepEqual(manifest.minecraft, { version: '1.21.1', modLoaders: [{ id: 'neoforge-21.1.77', primary: true }] });
  assert.deepEqual(manifest.files, [{ projectID: 11, fileID: 22, required: true }]);
  assert.deepEqual(pack.entries.slice(1).map((e) => e.name).sort(), ['overrides/config/a/b.toml', 'overrides/mods/sodium.jar', 'overrides/options.txt', 'overrides/shaderpacks/bsl.zip']);
  assert.deepEqual([pack.linked, pack.embedded, pack.missing], [1, 2, ['Weg']]);
});

test('CurseForge-Profil ohne Einstellungen und ohne Loader-Version', (t) => {
  const base = instance(t);
  const pack = curseForgePack({ ...base, loaderVersion: '21.1.77', includeConfig: false });
  assert.ok(pack.entries.every((e) => !/config|options/.test(e.name)));
  assert.throws(() => curseForgePack({ ...base, loaderVersion: null }), /Loader-Version/);
});

test('CurseForge-Profil: veraltete Dateinummer nach Update wird nicht verlinkt', (t) => {
  const base = instance(t);
  base.inst.history = [{ old: { file: 'cfmod-alt.jar', cf: { projectId: 11, fileId: 22 } }, next: { file: 'cfmod.jar', cf: { projectId: 11, fileId: 22 } } }];
  const pack = curseForgePack({ ...base, loaderVersion: '21.1.77', includeConfig: false });
  assert.equal(pack.linked, 0);
  assert.ok(pack.entries.some((e) => e.name === 'overrides/mods/cfmod.jar'));
});
