// Prüft den Direktstart: Versionen zusammenführen, Regeln für Argumente, Klassenpfad und Natives.
const test = require('node:test');
const assert = require('node:assert/strict');
const { mergeVersion, flattenArgs, collectLibraries } = require('../direct-launch');

test('Loader-Version erbt von Vanilla, Loader-Bibliotheken zuerst', () => {
  const parent = { id: '1.21.1', jar: '1.21.1', mainClass: 'net.minecraft.client.main.Main', libraries: [{ name: 'org.ow2.asm:asm:9.3' }], arguments: { game: ['--a'], jvm: ['-cp', '${classpath}'] }, assetIndex: { id: '17' }, javaVersion: { majorVersion: 21 } };
  const child = { id: 'fabric', inheritsFrom: '1.21.1', mainClass: 'Knot', libraries: [{ name: 'org.ow2.asm:asm:9.8' }], arguments: { game: ['--b'], jvm: ['-Dx'] } };
  const v = mergeVersion(child, parent);
  assert.equal(v.mainClass, 'Knot');
  assert.equal(v.jar, '1.21.1');
  assert.equal(v.assetIndex.id, '17');
  assert.deepEqual(v.arguments.game, ['--a', '--b']);
  assert.deepEqual(v.arguments.jvm, ['-cp', '${classpath}', '-Dx']);
  const cp = collectLibraries(v.libraries).classpath;
  assert.deepEqual(cp, ['org/ow2/asm/asm/9.8/asm-9.8.jar']);
});

test('Argument-Regeln: nur Windows, Features beachten', () => {
  const args = ['--x',
    { rules: [{ action: 'allow', os: { name: 'osx' } }], value: '-XstartOnFirstThread' },
    { rules: [{ action: 'allow', os: { name: 'windows' } }], value: ['-Dwin', '-Dwin2'] },
    { rules: [{ action: 'allow', features: { is_demo_user: true } }], value: '--demo' },
    { rules: [{ action: 'allow', features: { has_custom_resolution: true } }], value: ['--width', '${resolution_width}'] }];
  assert.deepEqual(flattenArgs(args, {}), ['--x', '-Dwin', '-Dwin2']);
  assert.deepEqual(flattenArgs(args, { has_custom_resolution: true }), ['--x', '-Dwin', '-Dwin2', '--width', '${resolution_width}']);
});

test('Alte Natives kommen nicht in den Klassenpfad, neue natives-windows schon', () => {
  const libs = [
    { name: 'org.lwjgl.lwjgl:lwjgl-platform:2.9.4', natives: { windows: 'natives-windows-${arch}' }, downloads: { classifiers: { 'natives-windows-64': { path: 'old/natives.jar', url: 'x' } } } },
    { name: 'org.lwjgl:lwjgl:3.3.3:natives-windows', downloads: { artifact: { path: 'org/lwjgl/lwjgl/3.3.3/lwjgl-3.3.3-natives-windows.jar', url: 'x' } }, rules: [{ action: 'allow', os: { name: 'windows' } }] },
    { name: 'org.lwjgl:lwjgl:3.3.3:natives-macos', downloads: { artifact: { path: 'mac.jar', url: 'x' } }, rules: [{ action: 'allow', os: { name: 'osx' } }] },
  ];
  const { classpath, natives } = collectLibraries(libs);
  assert.deepEqual(classpath, ['org/lwjgl/lwjgl/3.3.3/lwjgl-3.3.3-natives-windows.jar']);
  assert.deepEqual(natives, ['old/natives.jar', 'org/lwjgl/lwjgl/3.3.3/lwjgl-3.3.3-natives-windows.jar']);
});
