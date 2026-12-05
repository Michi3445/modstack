const test = require('node:test');
const assert = require('node:assert/strict');
const { jarMeta, versionMatches, linkOpenMods, RETRY_MS } = require('../mod-linking');

// Falsches readZip: "Jar" ist hier ein Objekt mit Dateinamen -> Inhalt
const fakeZip = (jar) => Object.entries(jar.files).map(([name, body]) => ({ name, data: () => Buffer.from(body) }));
const jar = (files, tag) => ({ files, tag });

test('liest Mod-ID und Version aus fabric.mod.json und mods.toml', () => {
  assert.deepEqual(jarMeta(jar({ 'fabric.mod.json': '{"id":"sodium","name":"Sodium","version":"0.5.8+mc1.20.1"}' }), fakeZip),
    { id: 'sodium', name: 'Sodium', version: '0.5.8+mc1.20.1' });
  const toml = 'modLoader="javafml"\n[[mods]]\nmodId="create"\nversion="${file.jarVersion}"\ndisplayName="Create"\n';
  assert.deepEqual(jarMeta(jar({ 'META-INF/mods.toml': toml, 'META-INF/MANIFEST.MF': 'Implementation-Version: 0.5.1.f\n' }), fakeZip),
    { id: 'create', name: 'Create', version: '0.5.1.f' });
  assert.equal(jarMeta(jar({ 'pack.mcmeta': '{}' }), fakeZip), null);
  assert.equal(jarMeta(jar({ 'META-INF/neoforge.mods.toml': '[[mods]] #mandatory\nmodId="minecolonies"\nversion="1.1"\n' }), fakeZip).id, 'minecolonies');
});

test('Versionsvergleich: gleicher Dateiname oder gleiche Nummer, aber keine Teiltreffer', () => {
  assert.ok(versionMatches({ version_number: 'x', files: [{ filename: 'Foo-1.2.jar' }] }, 'foo-1.2.jar', ''));
  assert.ok(versionMatches({ version_number: '1.2.3+1.20.1', files: [] }, 'a.jar', '1.2.3'));
  assert.ok(versionMatches({ version_number: 'fabric-1.2.3', files: [] }, 'a.jar', '1.2.3'));
  assert.ok(!versionMatches({ version_number: '1.2.30', files: [] }, 'a.jar', '1.2.3'));
  assert.ok(!versionMatches({ version_number: '11.2.3', files: [] }, 'a.jar', '1.2.3'));
  assert.ok(!versionMatches({ version_number: '1.2.4', files: [] }, 'a.jar', '1.2.3'));
});

function deps(over) {
  const MR = 'https://mr';
  return {
    MR, loaders: ['fabric'], now: 1000,
    readZip: fakeZip, sha1: (d) => d.tag,
    readFile: (m) => over.files[m.file] || null,
    postJson: async () => over.byHash || {},
    getJson: async (url) => {
      if (url in over.get) return over.get[url];
      throw new Error('404 ' + url);
    },
  };
}

test('verknuepft per Hash, per Mod-ID mit passender Version, und laesst Unklares offen', async () => {
  const inst = { mc: '1.20.1', loader: 'fabric', mods: [
    { file: 'a.jar', title: 'a', cf: { projectId: 1 } },
    { file: 'sodium-0.5.8.jar', title: 'sodium', cf: { projectId: 2 } },
    { file: 'neu.jar', title: 'neu', cf: { projectId: 3 } },
    { file: 'nurcf.jar', title: 'nurcf', cf: { projectId: 4 } },
  ] };
  const files = {
    'a.jar': jar({}, 'hashA'),
    'sodium-0.5.8.jar': jar({ 'fabric.mod.json': '{"id":"sodium","name":"Sodium","version":"0.5.8"}' }, 'hashS'),
    'neu.jar': jar({ 'fabric.mod.json': '{"id":"neu","version":"9.9.9"}' }, 'hashN'),
    'nurcf.jar': jar({ 'fabric.mod.json': '{"id":"nurcf","version":"1.0.0"}' }, 'hashC'),
  };
  const vq = (pid) => `https://mr/project/${pid}/version?game_versions=${encodeURIComponent('["1.20.1"]')}&loaders=${encodeURIComponent('["fabric"]')}`;
  const proj = (id, slug) => ({ id, slug, title: slug.toUpperCase(), project_type: 'mod', game_versions: ['1.20.1'], loaders: ['fabric'] });
  const d = deps({
    files,
    byHash: { hashA: { id: 'vA', project_id: 'PA', version_number: '1.0' } },
    get: {
      ['https://mr/projects?ids=' + encodeURIComponent('["PA"]')]: [proj('PA', 'a')],
      'https://mr/project/sodium': proj('PS', 'sodium'),
      [vq('PS')]: [{ id: 'vS2', project_id: 'PS', version_number: '0.5.9', files: [] }, { id: 'vS1', project_id: 'PS', version_number: 'mc1.20.1-0.5.8', files: [] }],
      'https://mr/project/neu': proj('PN', 'neu'),
      [vq('PN')]: [{ id: 'vN', project_id: 'PN', version_number: '1.0.0', files: [] }],
    },
  });
  const res = await linkOpenMods(inst, d);
  assert.equal(res.linked, 2);
  assert.ok(res.changed);
  const [a, s, n, c] = inst.mods;
  assert.equal(a.projectId, 'PA'); assert.equal(a.versionId, 'vA');
  assert.equal(s.projectId, 'PS'); assert.equal(s.versionId, 'vS1'); // die installierte, nicht die neueste
  assert.equal(n.projectId, undefined); assert.equal(n.mrTry.at, 1000); // Version unklar -> nicht verknuepfen
  assert.equal(c.projectId, undefined); assert.ok(c.mrTry);

  // erneuter Lauf kurz danach fragt nichts mehr an
  let calls = 0;
  const again = { ...d, now: 2000, postJson: async () => { calls++; return {}; }, getJson: async () => { calls++; throw new Error('x'); } };
  assert.equal((await linkOpenMods(inst, again)).changed, false);
  assert.equal(calls, 0);
  // nach der Wartezeit wird wieder gesucht
  await linkOpenMods(inst, { ...again, now: 1000 + RETRY_MS + 1 });
  assert.ok(calls > 0);
});
