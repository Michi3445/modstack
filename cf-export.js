// Instanz als CurseForge-Profil (.zip) exportieren: manifest.json und overrides/.
// Mods mit bekannter CurseForge-Datei werden nur verlinkt, alles andere liegt als Datei im ZIP.
const fs = require('node:fs');
const path = require('node:path');

const CONFIG_DIRS = ['config', 'defaultconfigs', 'kubejs'];

function curseForgePack({ inst, loaderVersion, includeConfig, dir, entryPath }) {
  if (!loaderVersion) throw new Error('Die Loader-Version konnte nicht ermittelt werden. Prüfe die Internetverbindung.');
  const files = [], overrides = [], missing = [];
  const add = (rel, abs) => overrides.push({ name: 'overrides/' + rel, data: fs.readFileSync(abs) });
  // Vor 1.36.2 blieb nach einem Update die alte CurseForge-Dateinummer stehen. Zeigt der Verlauf
  // dieselbe Nummer bei einer anderen Datei, kommt die echte Datei ins ZIP statt des Links.
  const stale = (m) => (inst.history || []).some((r) => r && [r.old, r.next].some((x) => x && x.cf && x.cf.fileId === m.cf.fileId && x.file !== m.file));
  for (const m of inst.mods.filter((x) => !x.disabled)) {
    if (m.cf && m.cf.projectId && m.cf.fileId && !stale(m)) {
      files.push({ projectID: m.cf.projectId, fileID: m.cf.fileId, required: true });
      continue;
    }
    const abs = entryPath(m);
    if (!fs.existsSync(abs)) { missing.push(m.title || m.file); continue; }
    add(path.basename(path.dirname(abs)) + '/' + m.file, abs);
  }
  const embedded = overrides.length;
  if (includeConfig) {
    const walk = (rel) => {
      for (const e of fs.readdirSync(path.join(dir, rel), { withFileTypes: true })) {
        if (e.isDirectory()) walk(rel + '/' + e.name);
        else if (e.isFile()) add(rel + '/' + e.name, path.join(dir, rel, e.name));
      }
    };
    for (const name of CONFIG_DIRS) if (fs.existsSync(path.join(dir, name))) walk(name);
    if (fs.existsSync(path.join(dir, 'options.txt'))) add('options.txt', path.join(dir, 'options.txt'));
  }
  const manifest = {
    minecraft: { version: inst.mc, modLoaders: [{ id: `${inst.loader}-${loaderVersion}`, primary: true }] },
    manifestType: 'minecraftModpack',
    manifestVersion: 1,
    name: inst.name,
    version: '1.0.0',
    author: 'Modstack',
    files,
    overrides: 'overrides',
  };
  return {
    entries: [{ name: 'manifest.json', data: Buffer.from(JSON.stringify(manifest, null, 2)) }, ...overrides],
    linked: files.length, embedded, missing,
  };
}

module.exports = { curseForgePack };
