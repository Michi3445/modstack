// Prüft, dass die Oberfläche vollständig ist: jede eingebundene Datei existiert und ist gültiges JavaScript.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const root = path.join(__dirname, '..');
const html = fs.readFileSync(path.join(root, 'index.html'), 'utf8');

test('index.html bindet nur vorhandene Dateien ein', () => {
  const files = [...html.matchAll(/<(?:script src|link rel="stylesheet" href)="([^"]+)"/g)].map((m) => m[1]);
  assert.ok(files.includes('ui/app.css'));
  for (const file of files) assert.ok(fs.existsSync(path.join(root, file)), file + ' fehlt');
});

test('Alle eigenen Oberflächen-Skripte sind gültiges JavaScript', () => {
  const scripts = [...html.matchAll(/<script src="([^"]+)"/g)].map((m) => m[1]).filter((file) => !file.startsWith('node_modules/'));
  assert.ok(scripts.length > 10);
  for (const file of scripts) assert.doesNotThrow(() => new vm.Script(fs.readFileSync(path.join(root, file), 'utf8'), { filename: file }), file);
});

test('Jede Datei in ui/ wird auch eingebunden', () => {
  for (const file of fs.readdirSync(path.join(root, 'ui'))) assert.ok(html.includes('ui/' + file), 'ui/' + file + ' wird nicht geladen');
});

test('Patchnotes passen zur App-Version', () => {
  const { version } = require('../package.json');
  const notes = require('../patch-notes.json');
  assert.equal(notes.version, version);
  assert.ok(notes.changes.length > 0);
  for (const change of notes.changes) assert.ok(change.title.trim() && change.text.trim());
});

test('Hauptprozess-Dateien sind gültiges JavaScript', () => {
  for (const file of fs.readdirSync(root).filter((name) => name.endsWith('.js'))) {
    const source = fs.readFileSync(path.join(root, file), 'utf8');
    assert.doesNotThrow(() => new vm.Script('(function(){' + source + '\n})', { filename: file }), file);
  }
});

// Alle Oberflächen-Skripte teilen sich einen Namensraum: ein doppelter const/let-Name
// lässt das spätere Skript komplett ausfallen (so fielen in 1.32.0 die Such-Tabs aus).
test('Oberflächen-Skripte deklarieren keine Namen doppelt', () => {
  const scripts = [...html.matchAll(/<script src="([^"]+)"/g)].map((m) => m[1]).filter((file) => !file.startsWith('node_modules/'));
  const seen = new Map();
  for (const file of scripts) {
    const source = fs.readFileSync(path.join(root, file), 'utf8');
    for (const m of source.matchAll(/^(?:async\s+)?(const|let|class|function)\s+([A-Za-z_$][\w$]*)/gm)) {
      const [, kind, name] = m;
      const before = seen.get(name);
      if (before && (kind !== 'function' || before.kind !== 'function')) assert.fail(`${name} doppelt: ${before.file} und ${file}`);
      seen.set(name, { kind, file });
    }
  }
});
