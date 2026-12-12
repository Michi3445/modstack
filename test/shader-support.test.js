const test = require('node:test');
const assert = require('node:assert/strict');
const { IRIS, OCULUS, isShaderMod, ensureShaderMod } = require('../shader-support');

// available: welche Shader-Mods es für die Instanz gibt
function setup(loader, available, mods = [], extra = {}) {
  const inst = { mc: '1.21.1', loader, mods: [...mods] };
  const installed = [];
  const tools = {
    latestVersion: async (_i, id) => (available.includes(id) ? { id: 'v', dependencies: extra.dependencies || [] } : null),
    install: async (id) => {
      installed.push(id);
      inst.mods.push({ projectId: id, title: id === IRIS.id ? 'Iris Shaders' : 'Oculus' });
      if (extra.fail) throw new Error('offline');
      inst.mods.push({ projectId: 'AANobbMI', title: 'Sodium' });
    },
    autoDeps: extra.autoDeps,
  };
  return { inst, installed, run: () => ensureShaderMod(inst, tools) };
}

test('Shader bringt Iris samt Sodium mit', async () => {
  for (const loader of ['fabric', 'quilt', 'neoforge']) {
    const s = setup(loader, [IRIS.id, OCULUS.id]);
    assert.deepEqual(await s.run(), { added: ['Iris Shaders', 'Sodium'], warnings: [] });
    assert.deepEqual(s.installed, [IRIS.id]);
  }
});

test('Forge und NeoForge ohne Iris bekommen Oculus', async () => {
  for (const loader of ['forge', 'neoforge']) {
    const s = setup(loader, [OCULUS.id]);
    await s.run();
    assert.deepEqual(s.installed, [OCULUS.id]);
  }
});

test('Vorhandene Shader-Mod wird nicht doppelt installiert', async () => {
  for (const mod of [{ projectId: IRIS.id, title: 'Iris Shaders' }, { file: 'iris-fabric-1.8.8+mc1.21.1.jar', title: 'x' }, { file: 'OptiFine_1.21.1_HD_U_J1.jar', title: 'OptiFine' }]) {
    const s = setup('fabric', [IRIS.id], [mod]);
    assert.deepEqual(await s.run(), { added: [], warnings: [] });
    assert.equal(s.installed.length, 0);
  }
});

test('Ähnlich benannte Mods zählen nicht als Shader-Mod', () => {
  assert.equal(isShaderMod({ file: 'iris-flywheel-compat-1.0.jar', title: 'Iris & Oculus Flywheel Compat' }), false);
  assert.equal(isShaderMod({ projectId: 'abcd1234', title: 'Iris' }), false);
  assert.equal(isShaderMod({ kind: 'shader', file: 'iris.zip', title: 'Iris' }), false);
  assert.equal(isShaderMod({ file: 'oculus-mc1.20.1-1.8.0.jar', title: 'oculus-mc1.20.1-1.8.0' }), true);
});

test('Statt stiller Änderungen gibt es einen Hinweis', async () => {
  const cases = [
    [setup('fabric', [IRIS.id], [{ projectId: IRIS.id, title: 'Iris Shaders', disabled: true }]), /ausgeschaltet/],
    [setup('fabric', [IRIS.id], [], { autoDeps: false }), /nicht automatisch/],
    [setup('neoforge', [IRIS.id], [{ projectId: 'sk9rgfiA', title: 'Embeddium' }]), /verträgt/],
    [setup('fabric', [IRIS.id], [{ projectId: 'zzzz1111', title: 'Andere' }], { dependencies: [{ dependency_type: 'incompatible', project_id: 'zzzz1111' }] }), /verträgt/],
    [setup('forge', []), /keine passende Shader-Mod/],
  ];
  for (const [s, text] of cases) {
    const res = await s.run();
    assert.equal(s.installed.length, 0);
    assert.match(res.warnings.join(), text);
  }
});

test('Bricht die Installation ab, bleibt der Shader und es gibt einen Hinweis', async () => {
  const res = await setup('fabric', [IRIS.id], [], { fail: true }).run();
  assert.deepEqual(res.added, ['Iris Shaders']);
  assert.match(res.warnings[0], /nicht vollständig/);
});
