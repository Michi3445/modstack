// Experimentell: Minecraft ohne den Mojang-Launcher starten (wie Prism oder CurseForge).
// Braucht ein Minecraft-Token aus der Microsoft-Anmeldung (ms-auth.js).
// Ablauf: Version + Loader zusammenführen, fehlende Dateien laden, Natives entpacken, Java starten.
const fs = require('node:fs');
const path = require('node:path');
const { spawn } = require('node:child_process');
const { windowsLibrary } = require('./minecraft-preparation');

const PART = /^[\w.+-]+$/;

// Version mit ihren Eltern (inheritsFrom) zu einer vollständigen Beschreibung zusammenführen
function mergeVersion(child, parent) {
  const args = (key) => [...(parent.arguments?.[key] || []), ...(child.arguments?.[key] || [])];
  const merged = {
    ...parent, ...child,
    jar: child.jar || parent.jar,
    libraries: [...(child.libraries || []), ...(parent.libraries || [])],
    minecraftArguments: child.minecraftArguments || parent.minecraftArguments,
    downloads: parent.downloads || child.downloads,
    assetIndex: child.assetIndex || parent.assetIndex,
    assets: child.assets || parent.assets,
    javaVersion: child.javaVersion || parent.javaVersion,
    logging: child.logging || parent.logging,
    type: child.type || parent.type,
  };
  if (parent.arguments || child.arguments) merged.arguments = { game: args('game'), jvm: args('jvm') };
  return merged;
}

function ruleAllows(rules, features) {
  if (!rules) return true;
  let allowed = false;
  for (const rule of rules) {
    if (rule.features && Object.entries(rule.features).some(([key, value]) => !!features[key] !== value)) continue;
    if (rule.os?.name && rule.os.name !== 'windows') continue;
    if (rule.os?.arch && !['x86_64', 'amd64', 'x64'].includes(rule.os.arch)) continue;
    allowed = rule.action === 'allow';
  }
  return allowed;
}

function flattenArgs(list, features) {
  const out = [];
  for (const arg of list || []) {
    if (typeof arg === 'string') { out.push(arg); continue; }
    if (!arg || !ruleAllows(arg.rules, features)) continue;
    out.push(...(Array.isArray(arg.value) ? arg.value : [arg.value]));
  }
  return out;
}

// Maven-Name "gruppe:name:version[:klassifikator]" -> relativer Pfad
function libraryPath(name) {
  const [group, artifact, version, classifier] = String(name).split(':');
  if (!group || !artifact || !version) return null;
  const parts = [...group.split('.'), artifact, version];
  if (!parts.every((p) => PART.test(p)) || (classifier && !PART.test(classifier))) return null;
  return [...parts, [artifact, version, classifier].filter(Boolean).join('-') + '.jar'].join('/');
}

// Klassenpfad (erste Nennung gewinnt, also der Loader vor Vanilla) und Native-Archive
function collectLibraries(libraries) {
  const seen = new Set(), classpath = [], natives = [];
  for (const lib of libraries || []) {
    if (!windowsLibrary(lib)) continue;
    const [group, artifact, , classifier] = String(lib.name).split(':');
    const nativeKey = lib.natives?.windows?.replace('${arch}', '64');
    if (nativeKey) {
      const item = lib.downloads?.classifiers?.[nativeKey];
      if (item?.path) natives.push(item.path);
    }
    const rel = lib.downloads?.artifact?.path || (!lib.downloads ? libraryPath(lib.name) : (lib.downloads.artifact ? libraryPath(lib.name) : null));
    if (!rel) continue;
    if (/natives-windows/.test(classifier || '')) natives.push(rel);
    const key = [group, artifact, classifier || ''].join(':');
    if (seen.has(key)) continue;
    seen.add(key);
    classpath.push(rel);
  }
  return { classpath, natives };
}

const quoteArg = (a) => '"' + String(a).replace(/\\/g, '\\\\').replace(/"/g, '\\"') + '"';

module.exports = function directLaunch({ mcDir, preparation, ensureJava, readZip, status }) {
  const versionFile = (id) => {
    if (!PART.test(id)) throw new Error('Ungültige Versionskennung.');
    return path.join(mcDir(), 'versions', id, id + '.json');
  };
  const readVersion = (id) => JSON.parse(fs.readFileSync(versionFile(id), 'utf8').replace(/^﻿/, ''));

  function resolveVersion(id, depth = 0) {
    if (depth > 5) throw new Error('Versionskette zu lang.');
    const v = readVersion(id);
    if (!v.inheritsFrom) return { ...v, jar: v.jar || v.id };
    return mergeVersion(v, resolveVersion(v.inheritsFrom, depth + 1));
  }

  function extractNatives(list, dir) {
    fs.rmSync(dir, { recursive: true, force: true });
    fs.mkdirSync(dir, { recursive: true });
    for (const rel of list) {
      const file = path.join(mcDir(), 'libraries', ...rel.split('/'));
      if (!fs.existsSync(file)) continue;
      for (const entry of readZip(fs.readFileSync(file))) {
        if (entry.dir || entry.name.startsWith('META-INF/') || !/\.(dll)$/i.test(entry.name)) continue;
        if (/(^|\/)(arm64|x86)\//i.test(entry.name)) continue;
        fs.writeFileSync(path.join(dir, path.basename(entry.name)), entry.data(64 * 1024 * 1024));
      }
    }
  }

  // Alte Versionen (vor 1.7.10) erwarten die Ressourcen unter ihren echten Namen
  function virtualAssets(resources, indexId, gameDir) {
    if (!resources.virtual && !resources.map_to_resources) return null;
    const target = resources.map_to_resources ? path.join(gameDir, 'resources') : path.join(mcDir(), 'assets', 'virtual', indexId);
    for (const [name, { hash }] of Object.entries(resources.objects || {})) {
      const out = path.resolve(target, name);
      if (!out.startsWith(path.resolve(target) + path.sep) || fs.existsSync(out)) continue;
      fs.mkdirSync(path.dirname(out), { recursive: true });
      fs.copyFileSync(path.join(mcDir(), 'assets', 'objects', hash.slice(0, 2), hash), out);
    }
    return target;
  }

  async function launch({ versionId, gameDir, ram, javaArgs, resolution, auth, launcherVersion, defaultJava }) {
    const version = resolveVersion(versionId);
    status('Prüfe Spieldateien ...');
    let last = 0;
    const resources = await preparation.ensureVersionFiles(version, (done, total) => {
      if (Date.now() - last > 400 || done === total) { last = Date.now(); status(`Lade Spieldateien ${done}/${total} ...`); }
    });
    const libs = collectLibraries(version.libraries);
    const missing = libs.classpath.find((rel) => !fs.existsSync(path.join(mcDir(), 'libraries', ...rel.split('/'))));
    if (missing) throw new Error('Eine Bibliothek fehlt: ' + missing + '. Starte das Pack einmal über den Launcher oder installiere den Loader neu.');
    const nativesDir = path.join(mcDir(), 'versions', versionId, 'natives-modstack');
    extractNatives(libs.natives, nativesDir);

    const major = version.javaVersion?.majorVersion || defaultJava;
    const java = await ensureJava(major);
    const javaw = path.join(path.dirname(java), 'javaw.exe');
    const exe = fs.existsSync(javaw) ? javaw : java;

    // Wie der offizielle Launcher: das Spiel-JAR unter dem Namen der Loader-Version ablegen
    // (Forge ignoriert genau diesen Namen im Klassenpfad, sonst gibt es Modul-Konflikte)
    const baseJar = path.join(mcDir(), 'versions', version.jar, version.jar + '.jar');
    let jarFile = baseJar;
    if (version.jar !== versionId) {
      jarFile = path.join(mcDir(), 'versions', versionId, versionId + '.jar');
      const a = fs.statSync(baseJar), b = fs.statSync(jarFile, { throwIfNoEntry: false });
      if (!b || b.size !== a.size) fs.copyFileSync(baseJar, jarFile);
    }
    const classpath = [...libs.classpath.map((rel) => path.join(mcDir(), 'libraries', ...rel.split('/'))), jarFile].join(';');
    const assetsRoot = path.join(mcDir(), 'assets');
    const gameAssets = virtualAssets(resources, version.assetIndex.id, gameDir) || assetsRoot;
    const values = {
      auth_player_name: auth.name, auth_uuid: auth.uuid, auth_access_token: auth.token, auth_session: `token:${auth.token}:${auth.uuid}`,
      auth_xuid: auth.xuid || '0', clientid: auth.clientId || '', user_type: 'msa', user_properties: '{}',
      version_name: versionId, version_type: version.type || 'release',
      game_directory: gameDir, assets_root: assetsRoot, game_assets: gameAssets, assets_index_name: version.assetIndex.id,
      natives_directory: nativesDir, library_directory: path.join(mcDir(), 'libraries'), classpath, classpath_separator: ';',
      launcher_name: 'Modstack', launcher_version: launcherVersion,
      resolution_width: resolution ? String(resolution.width) : '', resolution_height: resolution ? String(resolution.height) : '',
    };
    const fill = (a) => String(a).replace(/\$\{(\w+)\}/g, (m, k) => (k in values ? values[k] : m));
    const features = { has_custom_resolution: !!resolution };
    const jvm = version.arguments ? flattenArgs(version.arguments.jvm, features) : ['-Djava.library.path=${natives_directory}', '-cp', '${classpath}'];
    const game = version.arguments ? flattenArgs(version.arguments.game, features) : String(version.minecraftArguments || '').split(' ').filter(Boolean);
    if (!version.arguments && resolution) game.push('--width', '${resolution_width}', '--height', '${resolution_height}');
    const log = version.logging?.client;
    const logArg = log?.argument && log.file?.id ? [log.argument.replace('${path}', path.join(mcDir(), 'assets', 'log_configs', log.file.id))] : [];
    const jvmArgs = [`-Xmx${ram || 2048}M`, ...String(javaArgs || '').split(/\s+/).filter(Boolean), ...jvm.map(fill), ...logArg];
    const gameArgs = [version.mainClass, ...game.map(fill)];

    // Ab Java 9 stehen die JVM-Argumente (langer Klassenpfad) in einer Datei, damit die Befehlszeile nicht zu lang wird.
    // Die Spiel-Argumente bleiben sichtbar (wie beim offiziellen Launcher), damit Modstack laufende Instanzen am --gameDir erkennt.
    let commandLine = [...jvmArgs, ...gameArgs];
    if (major >= 9) {
      const argFile = path.join(mcDir(), 'versions', versionId, 'modstack-jvm-args.txt');
      fs.writeFileSync(argFile, jvmArgs.map(quoteArg).join('\n'));
      commandLine = ['@' + argFile, ...gameArgs];
    }
    fs.mkdirSync(path.join(gameDir, 'logs'), { recursive: true });
    const out = fs.openSync(path.join(gameDir, 'logs', 'modstack-launch.log'), 'w');
    const started = Date.now();
    const child = spawn(exe, commandLine, { cwd: gameDir, detached: true, stdio: ['ignore', out, out], windowsHide: false });
    fs.closeSync(out);
    return await new Promise((resolve, reject) => {
      let settled = false;
      const done = (fn, v) => { if (!settled) { settled = true; fn(v); } };
      child.on('error', (e) => done(reject, new Error('Java konnte nicht gestartet werden: ' + e.message)));
      child.on('exit', (code) => {
        if (code && !settled) done(reject, new Error('Minecraft hat sich sofort beendet (Code ' + code + '). Details: logs\\modstack-launch.log im Instanz-Ordner.'));
        else if (code && Date.now() - started < 120000) status('Minecraft wurde mit einem Fehler beendet. Details: logs\\modstack-launch.log im Instanz-Ordner.');
      });
      setTimeout(() => { child.unref(); done(resolve, child.pid); }, 4000);
    });
  }

  return { launch, resolveVersion };
};
module.exports.mergeVersion = mergeVersion;
module.exports.flattenArgs = flattenArgs;
module.exports.collectLibraries = collectLibraries;
