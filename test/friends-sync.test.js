// Prüft, dass Änderungen eines Mitglieds optionale Mods und den Pack-Namen des Besitzers nicht verlieren.
const test = require('node:test');
const assert = require('node:assert/strict');
const { memberDraft } = require('../friends-sync');

test('Mitglied teilt Änderungen ohne optionale Mods zu löschen', () => {
  const previous = { name: 'Unser Pack', entries: {
    AAAA: { versionId: 'v1aa', kind: 'mod', optional: false, title: 'A', version: '1' },
    BBBB: { versionId: 'v1bb', kind: 'mod', optional: true, title: 'B', version: '1' },
    CCCC: { versionId: 'v1cc', kind: 'shader', optional: true, title: 'C', version: '1' },
  } };
  const draft = { name: 'Meine Kopie', entries: {
    AAAA: { versionId: 'v2aa', kind: 'mod', optional: false, title: 'A', version: '2' },
    CCCC: { versionId: 'v1cc', kind: 'shader', optional: false, title: 'C', version: '1' },
    DDDD: { versionId: 'v1dd', kind: 'mod', optional: false, title: 'D', version: '1' },
  } };
  const out = memberDraft(draft, previous, { optional: ['CCCC'] });
  assert.equal(out.name, 'Unser Pack');
  assert.deepEqual(Object.keys(out.entries).sort(), ['AAAA', 'BBBB', 'CCCC', 'DDDD']);
  assert.equal(out.entries.AAAA.versionId, 'v2aa');
  assert.equal(out.entries.CCCC.optional, true);
  assert.equal(out.entries.DDDD.optional, false);
  // Hat das Mitglied einen optionalen Mod gewählt und dann gelöscht, verschwindet er
  assert.ok(!memberDraft({ name: 'x', entries: {} }, previous, { optional: ['BBBB'] }).entries.BBBB);
});
