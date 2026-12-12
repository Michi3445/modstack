const test = require('node:test');
const assert = require('node:assert/strict');
const { neoforgeKey, parse, loadLoaderSupport, loaderSupports, SOURCES } = require('../loader-support');

// Kleine Auszüge im Format der echten Listen
const DATA = {
  [SOURCES.fabric]: [{ version: '1.21.1', stable: true }, { version: '1.14', stable: true }, { version: '24w14a', stable: false }],
  [SOURCES.quilt]: [{ version: '1.20.1', stable: true }],
  [SOURCES.forge]: { homepage: 'x', promos: { '1.8-latest': '11.14.4.1577', '1.8-recommended': '11.14.4.1563', '1.20.1-latest': '47.3.0', '1.7.10_pre4-latest': '10.12.2.1149' } },
  [SOURCES.neoforge]: { isSnapshot: false, versions: ['20.2.3-beta', '20.4.237', '21.0.167', '21.1.77', '26.3.0.5-beta'] },
};
const fakeGet = async (url) => { if (!(url in DATA)) throw new Error('404'); return DATA[url]; };

test('NeoForge-Kennung aus der Minecraft-Version', () => {
  assert.equal(neoforgeKey('1.21.1'), '21.1');
  assert.equal(neoforgeKey('1.21'), '21.0');
  assert.equal(neoforgeKey('1.20.4'), '20.4');
  assert.equal(neoforgeKey('26.3'), '26.3');
  assert.equal(neoforgeKey('26.3.1'), '26.3');
  assert.equal(neoforgeKey('24w14a'), null);
  assert.equal(neoforgeKey(''), null);
});

test('liest die Listen aller vier Loader', async () => {
  const s = await loadLoaderSupport(fakeGet);
  assert.ok(s.fabric.includes('1.21.1') && !s.fabric.includes('1.8'));
  assert.deepEqual(s.forge.sort(), ['1.20.1', '1.7.10_pre4', '1.8']);
  assert.deepEqual(s.neoforge.sort(), ['20.2', '20.4', '21.0', '21.1', '26.3']);
});

test('sperrt Loader, die es für die Version nicht gibt', async () => {
  const s = await loadLoaderSupport(fakeGet);
  assert.equal(loaderSupports(s, 'fabric', '1.8'), false);
  assert.equal(loaderSupports(s, 'forge', '1.8'), true);
  assert.equal(loaderSupports(s, 'neoforge', '1.8'), false);
  assert.equal(loaderSupports(s, 'quilt', '1.8'), false);
  assert.equal(loaderSupports(s, 'neoforge', '1.21.1'), true);
  assert.equal(loaderSupports(s, 'neoforge', '1.21'), true);
  assert.equal(loaderSupports(s, 'neoforge', '1.20.1'), false); // NeoForge 1.20.1 ist ein eigenes Paket, das Modstack nicht installiert
  assert.equal(loaderSupports(s, 'neoforge', '26.3'), true);
  assert.equal(loaderSupports(s, 'forge', '1.21.1'), false);
});

test('fehlt eine Liste, wird nichts gesperrt', async () => {
  const s = await loadLoaderSupport(async (url) => { if (url === SOURCES.fabric) throw new Error('offline'); return fakeGet(url); });
  assert.equal(s.fabric, null);
  assert.equal(loaderSupports(s, 'fabric', '1.8'), null);
  assert.equal(loaderSupports(null, 'forge', '1.8'), null);
  assert.equal(parse('fabric', { kaputt: true }), null);
  assert.equal(parse('forge', []), null);
});

test('Versionen unter 1.8.9 werden ausgeblendet', () => {
  const { mcAtLeast } = require('../loader-support');
  for (const v of ['1.8.9', '1.9', '1.12.2', '1.21.11', '26.3', '26.3.1']) assert.equal(mcAtLeast(v), true, v);
  for (const v of ['1.8.8', '1.8', '1.7.10', '1.0', '24w14a', '']) assert.equal(mcAtLeast(v), false, v);
});
