// Skin-Bibliothek: Minecraft-Skins (PNG) lokal sammeln, ansehen und zum Hochladen bereitlegen.
// Zum Ändern des echten Skins bräuchte Modstack eine Microsoft-Anmeldung mit Mojang-Freigabe.
// Deshalb übernimmt man den Skin über die offizielle Minecraft-Seite; Modstack legt die Datei dafür bereit.
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');

const PNG = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
const SKIN_PAGE = 'https://www.minecraft.net/msaprofile/mygames/editskin';

// Gültiger Skin: PNG mit 64x64 oder 64x32 Pixeln, höchstens 256 KB
function checkSkin(buf) {
  if (!Buffer.isBuffer(buf) || buf.length < 33 || buf.length > 256 * 1024 || !buf.subarray(0, 8).equals(PNG) || buf.toString('ascii', 12, 16) !== 'IHDR') {
    throw new Error('Das ist keine gültige PNG-Datei.');
  }
  const w = buf.readUInt32BE(16), h = buf.readUInt32BE(20);
  if (w !== 64 || (h !== 64 && h !== 32)) throw new Error(`Ein Minecraft-Skin muss 64×64 oder 64×32 Pixel groß sein (diese Datei: ${w}×${h}).`);
}

module.exports = function registerSkins({ ipc, userData, dialog, getWindow, shell }) {
  const dir = path.join(userData, 'skins');
  const listFile = path.join(dir, 'skins.json');
  const read = () => { try { const list = JSON.parse(fs.readFileSync(listFile, 'utf8')); return Array.isArray(list) ? list : []; } catch { return []; } };
  const write = (list) => { fs.mkdirSync(dir, { recursive: true }); fs.writeFileSync(listFile, JSON.stringify(list, null, 2)); };
  const fileOf = (id) => {
    if (!/^[a-f0-9]{16}$/.test(String(id))) throw new Error('Unbekannter Skin.');
    return path.join(dir, id + '.png');
  };
  const withData = (entry) => {
    try { return { ...entry, data: 'data:image/png;base64,' + fs.readFileSync(fileOf(entry.id)).toString('base64') }; } catch { return null; }
  };
  const cleanName = (name) => String(name || '').replace(/[\r\n\t]/g, ' ').trim().slice(0, 40) || 'Skin';
  // Classic oder Slim erkennt die Oberfläche beim Hinzufügen (sie kann die Pixel lesen); hier Classic als Start
  const guessSlim = () => false;

  function add(buf, name, slim) {
    checkSkin(buf);
    const list = read();
    const hash = crypto.createHash('sha1').update(buf).digest('hex').slice(0, 16);
    const known = list.find((entry) => entry.id === hash);
    if (known) return withData(known);
    fs.mkdirSync(dir, { recursive: true });
    fs.writeFileSync(fileOf(hash), buf);
    const entry = { id: hash, name: cleanName(name), slim: slim === undefined ? guessSlim(buf) : !!slim, added: new Date().toISOString() };
    list.unshift(entry);
    write(list);
    return withData(entry);
  }

  ipc.handle('skins:list', () => read().map(withData).filter(Boolean));
  ipc.handle('skins:get', (id) => { const entry = read().find((e) => e.id === id); return entry ? withData(entry) : null; });
  ipc.handle('skins:addFile', async () => {
    const res = await dialog.showOpenDialog(getWindow(), { title: 'Skin hinzufügen', filters: [{ name: 'Minecraft-Skin', extensions: ['png'] }], properties: ['openFile', 'multiSelections'] });
    if (res.canceled) return [];
    return res.filePaths.map((p) => add(fs.readFileSync(p), path.basename(p, path.extname(p))));
  });
  ipc.handle('skins:addPaths', (paths) => (Array.isArray(paths) ? paths : []).filter((p) => typeof p === 'string' && /\.png$/i.test(p))
    .map((p) => add(fs.readFileSync(p), path.basename(p, path.extname(p)))));
  ipc.handle('skins:addData', ({ name, data, slim } = {}) => {
    if (typeof data !== 'string' || !data.startsWith('data:image/png;base64,')) throw new Error('Kein Skin-Bild.');
    return add(Buffer.from(data.slice(22), 'base64'), name, slim);
  });
  ipc.handle('skins:update', ({ id, name, slim } = {}) => {
    const list = read(); const entry = list.find((e) => e.id === id);
    if (!entry) throw new Error('Unbekannter Skin.');
    if (name !== undefined) entry.name = cleanName(name);
    if (slim !== undefined) entry.slim = !!slim;
    write(list);
    return withData(entry);
  });
  ipc.handle('skins:remove', (id) => {
    const list = read().filter((e) => e.id !== id);
    write(list);
    fs.rmSync(fileOf(id), { force: true });
    return true;
  });
  // Für minecraft.net: Datei im Explorer zeigen und die offizielle Skin-Seite öffnen
  ipc.handle('skins:apply', (id) => {
    const file = fileOf(id);
    if (!fs.existsSync(file)) throw new Error('Die Skin-Datei fehlt.');
    shell.showItemInFolder(file);
    shell.openExternal(SKIN_PAGE);
    return true;
  });
};
module.exports.checkSkin = checkSkin;
