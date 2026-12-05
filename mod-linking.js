// Mods ohne Modrinth-Verknuepfung (z.B. aus CurseForge-Import oder manuell hineingezogen)
// nachtraeglich einem Modrinth-Projekt zuordnen, damit sie Updates bekommen.
// Nur oeffentliche Modrinth-API. CurseForge wird hier nicht abgefragt.
//
// Reihenfolge:
// 1. Gleiche Datei (SHA1) auf Modrinth -> sichere Zuordnung.
// 2. Mod-ID aus der Jar (fabric.mod.json / mods.toml) = Modrinth-Projekt-Slug, Projekt passt zu
//    Loader und Minecraft-Version, UND eine Modrinth-Version hat denselben Dateinamen oder dieselbe
//    Versionsnummer wie die installierte Jar. Ohne diese Versionsgleichheit wird nichts verknuepft,
//    damit kein "Update" auf eine aeltere Version angeboten wird.

const RETRY_MS = 3 * 24 * 3600 * 1000; // erfolglose Suche erst nach 3 Tagen wiederholen

const norm = (s) => String(s || '').toLowerCase().normalize('NFKD').replace(/[^a-z0-9]+/g, '');

function tomlValue(section, key) {
  const m = new RegExp('^\\s*' + key + '\\s*=\\s*(?:"([^"]*)"|\'([^\']*)\')', 'm').exec(section);
  return m ? (m[1] ?? m[2]) : undefined;
}

// Mod-ID, Name und Version aus einer Jar lesen. readZip kommt aus main.js.
function jarMeta(data, readZip) {
  let entries;
  try { entries = readZip(data); } catch { return null; }
  const text = (name) => {
    const e = entries.find((x) => x.name === name);
    if (!e) return null;
    try { return e.data(4 * 1024 * 1024).toString('utf8').replace(/^\uFEFF/, ''); } catch { return null; }
  };
  const json = (name) => {
    const t = text(name);
    if (!t) return null;
    // manche fabric.mod.json enthalten Zeilenumbrueche in Strings
    try { return JSON.parse(t); } catch { try { return JSON.parse(t.replace(/[\r\n\t]+/g, ' ')); } catch { return null; } }
  };
  const fab = json('fabric.mod.json');
  if (fab && fab.id) return { id: String(fab.id), name: fab.name ? String(fab.name) : '', version: String(fab.version || '') };
  const qu = json('quilt.mod.json');
  const ql = qu && qu.quilt_loader;
  if (ql && ql.id) return { id: String(ql.id), name: String((ql.metadata && ql.metadata.name) || ''), version: String(ql.version || '') };
  const toml = text('META-INF/neoforge.mods.toml') || text('META-INF/mods.toml');
  if (toml) {
    const section = toml.split(/^\s*\[\[\s*mods\s*\]\](?:\s*#.*)?\s*$/m)[1] || '';
    const id = tomlValue(section, 'modId');
    if (!id) return null;
    let version = tomlValue(section, 'version') || '';
    if (/\$\{/.test(version)) {
      const mf = text('META-INF/MANIFEST.MF') || '';
      version = (/^Implementation-Version:\s*(.+)$/m.exec(mf) || [])[1] || '';
    }
    return { id, name: tomlValue(section, 'displayName') || '', version: version.trim() };
  }
  return null;
}

// Passt eine Modrinth-Version zur installierten Datei?
function versionMatches(v, fileName, jarVersion) {
  const fn = String(fileName || '').toLowerCase();
  if (fn && (v.files || []).some((f) => String(f.filename || '').toLowerCase() === fn)) return true;
  const a = norm(jarVersion), b = norm(v.version_number);
  if (a.length < 3 || b.length < 3) return false;
  if (a === b) return true;
  // "1.2.3" gegen "1.2.3+1.20.1" oder "fabric-1.2.3": nur wenn die kuerzere eine echte Versionsnummer mit Punkt ist
  const raw = String(jarVersion || '').toLowerCase();
  const num = String(v.version_number || '').toLowerCase();
  const contains = (long, short) => /\d+\.\d+/.test(short) && new RegExp('(^|[^0-9a-z.])' + short.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '($|[^0-9])').test(long);
  return contains(num, raw) || contains(raw, num);
}

// Kandidaten-Slugs aus der Mod-ID ("journeymap", "jei", "create_new" -> "create-new")
function slugCandidates(id) {
  const s = String(id || '').toLowerCase();
  if (!/^[a-z0-9_.-]{2,64}$/.test(s)) return [];
  return [...new Set([s, s.replace(/[_.]/g, '-')])];
}

function projectFits(p, inst, loaders) {
  if (!p || p.project_type !== 'mod') return false;
  const gv = p.game_versions || [];
  if (gv.length && !gv.includes(inst.mc)) return false;
  const pl = p.loaders || [];
  return !pl.length || pl.some((l) => loaders.includes(l));
}

/**
 * Verknuepft offene Eintraege einer Instanz mit Modrinth. Aendert inst.mods direkt.
 * deps: { readFile(m) -> Buffer|null, sha1(buf), readZip, getJson(url), postJson(url, body), MR, loaders, now }
 * Gibt { linked, changed } zurueck; changed heisst: inst muss gespeichert werden.
 */
async function linkOpenMods(inst, deps) {
  const now = deps.now || Date.now();
  const open = inst.mods.filter((m) => !m.projectId && m.file && !(m.mrTry && m.mrTry.file === m.file && now - m.mrTry.at < RETRY_MS));
  if (!open.length) return { linked: 0, changed: false };
  const items = [];
  for (const m of open) {
    const data = deps.readFile(m);
    if (data) items.push({ m, data, sha1: deps.sha1(data) });
  }
  let linked = 0;
  const setLink = (m, v, p) => {
    m.projectId = v.project_id; m.versionId = v.id; m.version = v.version_number;
    if (p) { if (p.title) m.title = p.title; if (p.icon_url) m.icon = p.icon_url; }
    delete m.manual; delete m.mrTry;
    linked++;
  };

  // 1. Hash
  let byHash = {};
  if (items.length) {
    try { byHash = (await deps.postJson(`${deps.MR}/version_files`, { hashes: items.map((x) => x.sha1), algorithm: 'sha1' })) || {}; } catch {}
  }
  const pids = [...new Set(Object.values(byHash).map((v) => v.project_id))];
  const projs = {};
  for (let i = 0; i < pids.length; i += 100) {
    try { for (const p of await deps.getJson(`${deps.MR}/projects?ids=${encodeURIComponent(JSON.stringify(pids.slice(i, i + 100)))}`)) projs[p.id] = p; } catch {}
  }
  const rest = [];
  for (const x of items) {
    const v = byHash[x.sha1];
    if (v) setLink(x.m, v, projs[v.project_id]);
    else rest.push(x);
  }

  // 2. Mod-ID + Versionsgleichheit (nur Mods, keine Ressourcen-/Shaderpakete)
  const taken = new Set(inst.mods.filter((m) => m.projectId).map((m) => m.projectId));
  for (const x of rest) {
    let ok = false;
    if ((x.m.kind || 'mod') === 'mod') {
      const meta = jarMeta(x.data, deps.readZip);
      if (meta) {
        // Erst Slug = Mod-ID, dann Modrinth-Suche nach Name/ID (z.B. "sereneseasons" -> "serene-seasons").
        // Verknuepft wird in beiden Faellen nur bei passender Version.
        const tried = new Set();
        const candidates = async function* () {
          for (const slug of slugCandidates(meta.id)) {
            try { yield await deps.getJson(`${deps.MR}/project/${encodeURIComponent(slug)}`); } catch {}
          }
          const facets = JSON.stringify([['project_type:mod'], ['versions:' + inst.mc], deps.loaders.map((l) => 'categories:' + l)]);
          for (const q of [...new Set([meta.name, meta.id.replace(/[_-]+/g, ' ')].filter((q) => q && q.length >= 3))]) {
            let hits = [];
            try { hits = (await deps.getJson(`${deps.MR}/search?query=${encodeURIComponent(q)}&facets=${encodeURIComponent(facets)}&limit=3`)).hits || []; } catch {}
            for (const h of hits) yield { id: h.project_id, slug: h.slug, title: h.title, icon_url: h.icon_url, project_type: h.project_type, game_versions: h.versions, loaders: h.categories };
          }
        };
        for await (const p of candidates()) {
          if (!p || tried.has(p.id)) continue;
          tried.add(p.id);
          if (!projectFits(p, inst, deps.loaders) || taken.has(p.id)) continue;
          let vs = [];
          try { vs = await deps.getJson(`${deps.MR}/project/${p.id}/version?game_versions=${encodeURIComponent(JSON.stringify([inst.mc]))}&loaders=${encodeURIComponent(JSON.stringify(deps.loaders))}`); } catch { continue; }
          // Name muss passen (Titel oder Slug = Mod-Name oder Mod-ID); sonst nur bei identischem Dateinamen
          const nameOk = [norm(p.title), norm(p.slug)].some((n) => n && (n === norm(meta.name) || n === norm(meta.id)));
          const sameFile = (y) => (y.files || []).some((f) => String(f.filename || '').toLowerCase() === String(x.m.file).toLowerCase());
          const v = vs.find((y) => sameFile(y) || (nameOk && versionMatches(y, x.m.file, meta.version)));
          if (v) { setLink(x.m, v, p); taken.add(p.id); ok = true; break; }
        }
      }
    }
    if (!ok) x.m.mrTry = { file: x.m.file, at: now };
  }
  return { linked, changed: items.length > 0 };
}

module.exports = { jarMeta, versionMatches, slugCandidates, linkOpenMods, RETRY_MS };
