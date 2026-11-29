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

test('Pack-Bild: erlaubte Bilder bleiben, alles andere fliegt raus', () => {
  const { checkedPack } = require('../friends-sync');
  const base = { owner: 'abc', mc: '1.20.1', loaderVersion: '0.16.9', loader: 'fabric', name: 'P', revision: 1, entries: {}, manual: [] };
  assert.equal(checkedPack({ ...base, icon: 'https://cdn.modrinth.com/data/x/icon.png' }).icon, 'https://cdn.modrinth.com/data/x/icon.png');
  assert.equal(checkedPack({ ...base, icon: 'data:image/jpeg;base64,AAAA' }).icon, 'data:image/jpeg;base64,AAAA');
  assert.equal(checkedPack({ ...base, icon: 'https://evil.example/x.png' }).icon, undefined);
  assert.deepEqual(checkedPack({ ...base, iconGen: { i: 'sword', p: 'smaragd' } }).iconGen, { i: 'sword', p: 'smaragd' });
  assert.equal(checkedPack({ ...base, iconGen: { i: '<script>' } }).iconGen, undefined);
});

test('Mitglied behält das Pack-Bild des Besitzers', () => {
  const previous = { name: 'P', icon: 'https://cdn.modrinth.com/a.png', entries: {} };
  const out = memberDraft({ name: 'x', icon: 'data:image/jpeg;base64,BBBB', entries: {} }, previous, { optional: [] });
  assert.equal(out.icon, 'https://cdn.modrinth.com/a.png');
});
