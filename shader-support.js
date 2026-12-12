// Shader laufen nur mit einer Shader-Mod. Kommt ein Shader in eine Instanz, installiert Modstack sie gleich mit:
// Iris (Fabric, Quilt, NeoForge) oder Oculus (Forge, NeoForge 1.20.1).
const IRIS = { id: 'YL57xq9U', name: 'Iris' };
const OCULUS = { id: 'GchcoXML', name: 'Oculus' };
const CANDIDATES = { fabric: [IRIS], quilt: [IRIS], neoforge: [IRIS, OCULUS], forge: [OCULUS] };

// Von Hand eingefügte Dateien haben keine Projekt-ID, dann zählt der Name. "Iris Flywheel Compat" und
// "iris-explorer" sind eigene Mods und keine Shader-Mod.
const BY_NAME = /^(?:iris|oculus)(?:[-_ ]?(?:shaders?|fabric|quilt|neoforge|forge|mc))*[-_ +]*(?:v?\d|$)|optifine|optifabric/i;
const isShaderMod = (m) => (m.kind || 'mod') === 'mod' &&
  (m.projectId ? [IRIS.id, OCULUS.id].includes(m.projectId)
    : BY_NAME.test(String(m.file || '').replace(/\.(jar|zip)$/i, '')) || BY_NAME.test(String(m.title || '')));

// Mods, mit denen Iris laut eigener Datei nicht startet, obwohl Modrinth es nicht immer angibt
const IRIS_CLASH = /^(?:embeddium|canvas(?: renderer)?)(?:[-_ ]?(?:fabric|neoforge|mc))*[-_ +]*(?:v?\d|$)/i;

// Liefert { added: [Titel], warnings: [Text] }. Wirft nie: der Shader selbst ist dann schon installiert.
async function ensureShaderMod(inst, { latestVersion, install, autoDeps = true }) {
  const added = [], warnings = [];
  const present = inst.mods.filter(isShaderMod);
  if (present.some((m) => !m.disabled)) return { added, warnings };
  if (present.length) {
    warnings.push(`„${present[0].title}“ ist ausgeschaltet. Schalte die Mod ein, damit Shader funktionieren.`);
    return { added, warnings };
  }
  const list = CANDIDATES[inst.loader] || [];
  const names = list.map((c) => c.name).join(' oder ') || 'Iris';
  if (!autoDeps) {
    warnings.push(`Für Shader brauchst du noch die Mod ${names}. Benötigte Mods werden laut deinen Einstellungen nicht automatisch installiert.`);
    return { added, warnings };
  }
  const before = new Set(inst.mods);
  let current = names;
  try {
    for (const c of list) {
      current = c.name;
      const v = await latestVersion(inst, c.id, 'mod');
      if (!v) continue;
      const active = inst.mods.filter((m) => !m.disabled && (m.kind || 'mod') === 'mod');
      const blocked = new Set((v.dependencies || []).filter((d) => d.dependency_type === 'incompatible' && d.project_id).map((d) => d.project_id));
      const clash = active.find((m) => blocked.has(m.projectId) ||
        (c === IRIS && (IRIS_CLASH.test(String(m.title || '')) || IRIS_CLASH.test(String(m.file || '')))));
      if (clash) {
        warnings.push(`${c.name} wurde nicht mitinstalliert, weil es sich nicht mit „${clash.title}“ verträgt. Ohne ${c.name} funktionieren Shader nicht.`);
        return { added, warnings };
      }
      await install(c.id, warnings);
      added.push(...inst.mods.filter((m) => !before.has(m)).map((m) => m.title));
      return { added, warnings };
    }
    warnings.push(`Für Minecraft ${inst.mc} gibt es mit diesem Loader keine passende Shader-Mod. Der Shader funktioniert hier nicht.`);
  } catch {
    added.push(...inst.mods.filter((m) => !before.has(m)).map((m) => m.title));
    warnings.push(`${current} konnte nicht vollständig mitinstalliert werden. Prüfe deine Internetverbindung und installiere ${current} im Tab „Mods“.`);
  }
  return { added, warnings };
}

module.exports = { IRIS, OCULUS, isShaderMod, ensureShaderMod };
