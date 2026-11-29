const test = require('node:test');
const assert = require('node:assert/strict');
const { updateOptionDefaults } = require('../minecraft-options');

test('Gültige Vorgaben werden gespeichert und ungültige alte entfernt', () => {
  const result = updateOptionDefaults({ renderDistance: 99, enableVsync: true }, { id: 'renderDistance', value: 16 });
  assert.deepEqual(result, { renderDistance: 16, enableVsync: true });
});

test('"Keine Vorgabe" löscht den Wert', () => {
  assert.deepEqual(updateOptionDefaults({ renderDistance: 12 }, { id: 'renderDistance', value: null }), {});
});

test('Werte außerhalb des Bereichs und unbekannte Optionen werfen einen Fehler', () => {
  assert.throws(() => updateOptionDefaults({}, { id: 'renderDistance', value: 64 }));
  assert.throws(() => updateOptionDefaults({}, { id: 'renderDistance', value: 12.5 }));
  assert.throws(() => updateOptionDefaults({}, { id: 'enableVsync', value: 'ja' }));
  assert.throws(() => updateOptionDefaults({}, { id: 'gibtEsNicht', value: 1 }));
});
