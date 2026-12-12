// Aus einer Instanz einen fertigen Server-Ordner machen: Server-Loader, nur Server-taugliche Mods,
// Konfiguration und Startdatei. Die Minecraft-EULA wird nicht automatisch akzeptiert.
const fs = require('node:fs');
const path = require('node:path');

const MR = 'https://api.modrinth.com/v2';
const CONFIG_DIRS = ['config', 'defaultconfigs', 'kubejs'];
const LOADER_NAMES = { fabric: 'Fabric', quilt: 'Quilt', forge: 'Forge', neoforge: 'NeoForge' };

module.exports = function registerServerPack({ ipc, readInst, instDir, entryPath, kindOf, getJson, download, resolveLoaderVersion, chooseFolder, openFolder, status }) {
  async function loaderFiles(inst, target, ram) {
    const lv = await resolveLoaderVersion(inst);
    if (!lv) throw new Error('Die Loader-Version konnte nicht ermittelt werden.');
    const java = `java -Xmx${ram}M -Xms${Math.min(ram, 1024)}M`;
    if (inst.loader === 'fabric') {
      const installers = await getJson('https://meta.fabricmc.net/v2/versions/installer');
      const installer = (installers.find((x) => x.stable) || installers[0])?.version;
      if (!installer) throw new Error('Kein Fabric-Installer gefunden.');
      status('Lade Fabric-Server …');
      await download(`https://meta.fabricmc.net/v2/versions/loader/${inst.mc}/${lv}/${installer}/server/jar`, path.join(target, 'server.jar'));
      return { lv, start: `${java} -jar server.jar nogui`, sh: `${java} -jar server.jar nogui` };
    }
    if (inst.loader === 'quilt') {
      const installers = await getJson('https://meta.quiltmc.org/v3/versions/installer');
      const url = installers[0]?.url;
      if (!url) throw new Error('Kein Quilt-Installer gefunden.');
      status('Lade Quilt-Installer …');
      await download(url, path.join(target, 'quilt-installer.jar'));
      return {
        lv,
        start: [
          'if not exist quilt-server-launch.jar (',
          `  java -jar quilt-installer.jar install server ${inst.mc} ${lv} --download-server --install-dir=.`,
          ')',
          `${java} -jar quilt-server-launch.jar nogui`,
        ].join('\r\n'),
        sh: [
          'if [ ! -f quilt-server-launch.jar ]; then',
          `  java -jar quilt-installer.jar install server ${inst.mc} ${lv} --download-server --install-dir=.`,
          'fi',
          `${java} -jar quilt-server-launch.jar nogui`,
        ].join('\n'),
      };
    }
    const installerUrl = inst.loader === 'forge'
      ? `https://maven.minecraftforge.net/net/minecraftforge/forge/${inst.mc}-${lv}/forge-${inst.mc}-${lv}-installer.jar`
      : `https://maven.neoforged.net/releases/net/neoforged/neoforge/${lv}/neoforge-${lv}-installer.jar`;
    status('Lade ' + (inst.loader === 'forge' ? 'Forge' : 'NeoForge') + '-Installer …');
    await download(installerUrl, path.join(target, 'installer.jar'));
    fs.writeFileSync(path.join(target, 'user_jvm_args.txt'), `-Xmx${ram}M\r\n`);
    return {
      lv,
      start: [
        'if not exist run.bat if not exist forge-*.jar (',
        '  java -jar installer.jar --installServer',
        ')',
        'if exist run.bat (',
        '  call run.bat nogui',
        ') else (',
        `  for %%f in (forge-*.jar) do ${java} -jar "%%f" nogui`,
        ')',
      ].join('\r\n'),
      sh: [
        'if [ ! -f run.sh ] && ! ls forge-*.jar >/dev/null 2>&1; then',
        '  java -jar installer.jar --installServer',
        'fi',
        'if [ -f run.sh ]; then',
        '  bash run.sh nogui',
        'else',
        `  for f in forge-*.jar; do ${java} -jar "$f" nogui; done`,
        'fi',
      ].join('\n'),
    };
  }

  // Baut den Server-Ordner in `parent`. Wird auch von Erweiterungen genutzt (openAfter = false).
  async function build(id, parent, openAfter) {
    const inst = readInst(id);
    let target = path.join(parent, (inst.name.replace(/[<>:"/\\|?*]+/g, '').trim() || 'Modstack') + ' Server');
    for (let n = 2; fs.existsSync(target); n++) target = target.replace(/( \d+)?$/, ' ' + n);
    fs.mkdirSync(path.join(target, 'mods'), { recursive: true });
    const ram = Math.max(2048, Math.min(16384, Number(inst.ram) || 4096));

    // Mods: Client-only (laut Modrinth) weglassen
    const mods = inst.mods.filter((m) => kindOf(m) === 'mod' && !m.disabled);
    const sides = {};
    const ids = [...new Set(mods.map((m) => m.projectId).filter(Boolean))];
    for (let i = 0; i < ids.length; i += 100) {
      status('Prüfe Mods für den Server …');
      for (const p of await getJson(`${MR}/projects?ids=${encodeURIComponent(JSON.stringify(ids.slice(i, i + 100)))}`)) sides[p.id] = p.server_side;
    }
    const copied = [], clientOnly = [], unknown = [], missing = [];
    for (const m of mods) {
      if (m.projectId && sides[m.projectId] === 'unsupported') { clientOnly.push(m.title); continue; }
      const from = entryPath(inst.id, m);
      if (!fs.existsSync(from)) { missing.push(m.title); continue; }
      fs.copyFileSync(from, path.join(target, 'mods', path.basename(m.file)));
      (m.projectId ? copied : unknown).push(m.title);
    }
    for (const dir of CONFIG_DIRS) {
      const from = path.join(instDir(inst.id), dir);
      if (fs.existsSync(from)) fs.cpSync(from, path.join(target, dir), { recursive: true });
    }

    const { lv, start, sh } = await loaderFiles(inst, target, ram);
    fs.writeFileSync(path.join(target, 'start.bat'), ['@echo off', 'cd /d "%~dp0"', start, 'pause', ''].join('\r\n'));
    fs.writeFileSync(path.join(target, 'start.sh'), ['#!/bin/bash', 'cd "$(dirname "$0")"', sh, ''].join('\n'));
    fs.writeFileSync(path.join(target, 'eula.txt'), [
      '# Lies die Minecraft-EULA: https://aka.ms/MinecraftEULA',
      '# Wenn du einverstanden bist, ändere die nächste Zeile auf eula=true',
      'eula=false', '',
    ].join('\r\n'));
    const list = (title, items) => items.length ? [title, ...items.map((x) => '  - ' + x), ''] : [];
    fs.writeFileSync(path.join(target, 'LIES MICH.txt'), [
      `Server für „${inst.name}“ (Minecraft ${inst.mc}, ${LOADER_NAMES[inst.loader] || inst.loader} ${lv})`,
      'Erstellt mit Modstack.',
      '',
      'So startest du den Server:',
      '  1. Java 17 oder neuer installieren (bei Minecraft 1.20.5+ Java 21).',
      '  2. eula.txt öffnen, die Minecraft-EULA lesen und eula=false auf eula=true ändern.',
      '  3. start.bat doppelklicken. Beim ersten Start wird der Loader eingerichtet, das kann dauern.',
      `  4. Arbeitsspeicher: ${ram} MB. Ändern in start.bat` + (inst.loader === 'forge' || inst.loader === 'neoforge' ? ' bzw. user_jvm_args.txt.' : '.'),
      '  5. Freunde verbinden sich mit deiner IP-Adresse (Port 25565, ggf. im Router freigeben).',
      '',
      ...list(`Mods auf dem Server (${copied.length + unknown.length}):`, [...copied, ...unknown.map((x) => x + '  (eigene Datei, bitte prüfen)')]),
      ...list('Weggelassen, weil nur für den Client:', clientOnly),
      ...list('Fehlten im Instanzordner:', missing),
    ].join('\r\n'));
    status('Server-Ordner erstellt');
    if (openAfter) openFolder(target);
    return {
      path: target, mods: copied.length + unknown.length, clientOnly: clientOnly.length, unknown: unknown.length, missing: missing.length,
      loader: inst.loader, mc: inst.mc, loaderVersion: lv,
    };
  }

  ipc.handle('instances:serverPack', async (id) => {
    const parent = await chooseFolder('Wo soll der Server-Ordner hin?');
    if (!parent) return null;
    return build(id, parent, true);
  });
  return { build };
};
