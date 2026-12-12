const test = require('node:test');
const assert = require('node:assert/strict');
const { explainError, errorReport, crashHelp, nextRamMb } = require('../help-texts');
const { isCleanExit } = require('../crash-diagnostics');

test('Technische Fehler werden verständlich', () => {
  const cases = {
    'HTTP 503 bei https://api.modrinth.com/v2/search': 'Modrinth hat gerade ein Problem',
    'HTTP 429 bei https://api.modrinth.com/v2/search': 'Zu viele Anfragen',
    'Download fehlgeschlagen (404): https://cdn.modrinth.com/x.jar': 'Nicht gefunden',
    'fetch failed': 'Keine Verbindung',
    'Keine Antwort von meta.fabricmc.net. Prüfe deine Internetverbindung und versuche es noch einmal.': 'Keine Verbindung',
    'ENOSPC: no space left on device, write': 'Die Festplatte ist voll',
    "EBUSY: resource busy or locked, unlink 'C:\\x.jar'": 'Eine Datei wird gerade benutzt',
    'Pruefsumme stimmt nicht: x.jar': 'Der Download ist beschädigt',
    'Der Mojang-Launcher laeuft noch. Bitte schliessen, sonst ueberschreibt er das Profil.': 'Der Minecraft-Launcher ist noch offen',
    'Kein NeoForge fuer 1.20.1': 'Diese Kombination gibt es nicht',
    "Cannot read properties of undefined (reading 'mods')": 'Da ist etwas schiefgelaufen',
    'Die Anmeldung ist abgelaufen. Bitte melde dich neu an.': 'Anmeldung nötig',
  };
  for (const [raw, title] of Object.entries(cases)) assert.equal(explainError(raw).title, title, raw);
  assert.match(explainError('Keine Antwort von meta.fabricmc.net.').text, /erreicht Fabric/);
});

test('Verständliche Meldungen bleiben erhalten', () => {
  const raw = 'Code nicht gefunden. Codes sind nur 7 Tage gueltig.';
  assert.deepEqual(explainError(raw), { title: 'Das hat nicht geklappt', text: raw });
});

test('Fehlertext zum Kopieren enthält Technik, aber keinen Windows-Namen', () => {
  const text = errorReport({ message: "EBUSY: unlink 'C:\\Users\\Max Muster\\AppData\\x.jar'", action: 'mr:install', version: '1.2.3', instance: { name: 'Test', mc: '1.21.1', loader: 'fabric' } });
  assert.match(text, /mr:install/);
  assert.match(text, /1\.2\.3/);
  assert.match(text, /Minecraft 1\.21\.1, fabric/);
  assert.match(text, /AppData\\x\.jar/);
  assert.doesNotMatch(text, /Muster/);
});

test('Jede Absturzart hat Ursache und Rat', () => {
  for (const type of ['memory', 'dependency', 'minecraft', 'java', 'duplicate', 'graphics', 'conflict', 'unknown']) {
    for (const extra of [{}, { mod: { title: 'Sodium' }, dependency: 'fabric-api' }]) {
      const help = crashHelp({ type, ...extra });
      assert.ok(help.cause && help.advice, type);
      assert.doesNotMatch(help.cause + help.advice, /undefined|null/);
    }
  }
  assert.match(crashHelp({ type: 'dependency', mod: { title: 'Sodium' }, dependency: 'fabric-api' }).cause, /Sodium.*fabric-api/);
});

test('RAM-Vorschlag bleibt im Rahmen des PCs', () => {
  assert.equal(nextRamMb(undefined, 16384), 4096);
  assert.equal(nextRamMb(4096, 16384), 6144);
  assert.equal(nextRamMb(6144, 8192), null);
  assert.equal(nextRamMb(undefined, 4096), null);
});

test('Normal beendetes Minecraft gilt nicht als Absturz', () => {
  assert.equal(isCleanExit('[12:00:00] [Render thread/ERROR]: Mixin apply failed\n[12:30:00] [Render thread/INFO]: Stopping!\n'), true);
  assert.equal(isCleanExit('[12Dec2026 12:30:00.1] [Render thread/INFO] [net.minecraft.client.Minecraft/]: Stopping!\r\n'), true);
  assert.equal(isCleanExit('[12:00:00] [Render thread/ERROR]: Mixin apply failed\n'), false);
  assert.equal(isCleanExit('[12:00:00] [Render thread/INFO]: <Max> Stopping!\n'), false);
});
