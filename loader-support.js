// Welche Loader es für welche Minecraft-Version gibt. Kommt aus den offiziellen Listen der Loader,
// nicht aus festen Zahlen. Läuft im Hauptprozess (Laden) und in der Oberfläche (Prüfen).
(function (root) {
  const SOURCES = {
    fabric: 'https://meta.fabricmc.net/v2/versions/game',
    quilt: 'https://meta.quiltmc.org/v3/versions/game',
    forge: 'https://files.minecraftforge.net/net/minecraftforge/forge/promotions_slim.json',
    neoforge: 'https://maven.neoforged.net/api/maven/versions/releases/net/neoforged/neoforge',
  };

  // NeoForge-Versionen beginnen mit der Minecraft-Version ohne "1.": 1.21.1 -> 21.1, 1.21 -> 21.0, 26.3 -> 26.3
  function neoforgeKey(mc) {
    const p = String(mc || '').split('.');
    if (!p.slice(0, 3).every((x) => /^\d+$/.test(x)) || p.length < 2) return null;
    return p[0] === '1' ? `${p[1]}.${p[2] || '0'}` : `${p[0]}.${p[1]}`;
  }

  // Rohdaten der Listen in "für welche Versionen gibt es den Loader" umwandeln
  function parse(loader, data) {
    if (loader === 'fabric' || loader === 'quilt') {
      if (!Array.isArray(data)) return null;
      return [...new Set(data.map((x) => x && x.version).filter((v) => typeof v === 'string'))];
    }
    if (loader === 'forge') {
      const promos = data && data.promos;
      if (!promos || typeof promos !== 'object') return null;
      return [...new Set(Object.keys(promos).map((k) => k.replace(/-(latest|recommended)$/, '')))];
    }
    if (loader === 'neoforge') {
      const list = data && data.versions;
      if (!Array.isArray(list)) return null;
      return [...new Set(list.filter((v) => typeof v === 'string').map((v) => v.split('.').slice(0, 2).join('.')))];
    }
    return null;
  }

  // Lädt alle Listen. Fällt eine aus, steht dort null: dann wird der Loader nicht eingeschränkt.
  async function loadLoaderSupport(getJson) {
    const out = {};
    await Promise.all(Object.entries(SOURCES).map(async ([loader, url]) => {
      try { out[loader] = parse(loader, await getJson(url)); } catch { out[loader] = null; }
    }));
    return out;
  }

  // true/false, oder null wenn unbekannt (Liste nicht geladen)
  function loaderSupports(support, loader, mc) {
    const list = support && support[loader];
    if (!Array.isArray(list)) return null;
    if (loader === 'neoforge') { const k = neoforgeKey(mc); return !!k && list.includes(k); }
    return list.includes(mc);
  }

  // Ältere Versionen als 1.8.9 zeigt Modstack nicht mehr an
  const OLDEST_MC = '1.8.9';
  function mcAtLeast(mc, min = OLDEST_MC) {
    const num = (v) => String(v).split('.').map((x) => (/^\d+$/.test(x) ? +x : NaN));
    const a = num(mc), b = num(min);
    if (a.some(Number.isNaN)) return false;
    for (let i = 0; i < Math.max(a.length, b.length); i++) { const d = (a[i] || 0) - (b[i] || 0); if (d) return d > 0; }
    return true;
  }

  const api = { SOURCES, OLDEST_MC, mcAtLeast, neoforgeKey, parse, loadLoaderSupport, loaderSupports };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else Object.assign(root, api);
})(typeof window !== 'undefined' ? window : globalThis);
