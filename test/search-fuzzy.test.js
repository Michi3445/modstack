const test = require('node:test');
const assert = require('node:assert/strict');
const { similarity, fallbackQueries, MIN_SCORE } = require('../search-fuzzy');

test('Tippfehler werden als ähnlich erkannt', () => {
  for (const [typo, title, slug] of [
    ['essetial', 'Essential Mod', 'essential'],
    ['sodum', 'Sodium', 'sodium'],
    ['jouneymap', 'JourneyMap', 'journeymap'],
    ['fabirc api', 'Fabric API', 'fabric-api'],
    ['irsi shaders', 'Iris Shaders', 'iris'],
  ]) {
    assert.ok(similarity(typo, { title, slug }) >= MIN_SCORE, `${typo} -> ${title}`);
  }
});

test('Unpassende Treffer liegen unter der Schwelle', () => {
  assert.ok(similarity('essetial', { title: 'Waystones', slug: 'waystones' }) < MIN_SCORE);
  assert.ok(similarity('sodum', { title: 'Create', slug: 'create' }) < MIN_SCORE);
});

test('Ersatz-Suchwörter nehmen den Anfang des längsten Worts', () => {
  assert.deepEqual(fallbackQueries('essetial'), ['esse', 'ess']);
  assert.deepEqual(fallbackQueries('mod essetial'), ['esse', 'ess']);
  assert.deepEqual(fallbackQueries('abc'), []);
});

test('Leere Eingaben sind harmlos', () => {
  assert.equal(similarity('', { title: 'Sodium' }), 0);
  assert.equal(similarity('sodium', {}), 0);
});
