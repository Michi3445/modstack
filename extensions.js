// Lokale Erweiterungen: Jede Datei <name>.js im Ordner "extensions" des Benutzerordners wird beim Start geladen.
// <name>.ui.js (optional) wird in die Oberfläche eingefügt. Ohne diesen Ordner passiert nichts.
// Eine Erweiterung ist normaler Code mit vollem Zugriff, also nur eigene Dateien dort ablegen.
const fs = require('node:fs');
const path = require('node:path');

module.exports = function loadExtensions({ dir, context, getWindow, log = () => {} }) {
  let files = [];
  try { files = fs.readdirSync(dir).filter((f) => f.endsWith('.js') && !f.endsWith('.ui.js')).sort(); } catch { return { uiScripts: () => [] }; }
  const uiFiles = [];
  for (const file of files) {
    try {
      const mod = require(path.join(dir, file));
      if (typeof mod === 'function') mod({ ...context, dir });
      const ui = path.join(dir, file.replace(/\.js$/, '.ui.js'));
      if (fs.existsSync(ui)) uiFiles.push(ui);
    } catch (e) { log('Erweiterung ' + file + ' konnte nicht geladen werden: ' + (e && e.message || e)); }
  }
  // Oberflächen-Skripte nach dem Laden des Fensters einfügen
  const inject = () => {
    const win = getWindow();
    if (!win || win.isDestroyed()) return;
    for (const f of uiFiles) {
      let code = '';
      try { code = fs.readFileSync(f, 'utf8'); } catch { continue; }
      win.webContents.executeJavaScript(code).catch((e) => log('Erweiterungs-Oberfläche ' + path.basename(f) + ': ' + (e && e.message || e)));
    }
  };
  return { uiScripts: () => uiFiles, inject };
};
