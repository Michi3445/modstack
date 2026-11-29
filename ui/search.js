// ---------- Suche (Mods, Ressourcenpakete, Shader) ----------
const searchState = {};
const SEARCH_PH = { mod: 'Mods', resourcepack: 'Ressourcenpakete', shader: 'Shader' };
// Modrinth-Kategorien (Stand 11/2026) mit deutschen Namen
const SEARCH_CATEGORIES = {
  mod: { adventure: 'Abenteuer', cursed: 'Verflucht', decoration: 'Deko', economy: 'Wirtschaft', equipment: 'Ausrüstung', food: 'Essen', 'game-mechanics': 'Spielmechanik', library: 'Bibliothek', magic: 'Magie', management: 'Verwaltung', minigame: 'Minispiel', mobs: 'Mobs', optimization: 'Optimierung', social: 'Sozial', storage: 'Lagerung', technology: 'Technik', transportation: 'Transport', utility: 'Werkzeuge', worldgen: 'Weltgenerierung' },
  resourcepack: { combat: 'Kampf', cursed: 'Verflucht', decoration: 'Deko', modded: 'Für Mods', realistic: 'Realistisch', simplistic: 'Schlicht', themed: 'Thematisch', tweaks: 'Anpassungen', utility: 'Werkzeuge', 'vanilla-like': 'Wie Vanilla' },
  shader: { cartoon: 'Cartoon', cursed: 'Verflucht', fantasy: 'Fantasy', realistic: 'Realistisch', 'semi-realistic': 'Halb-realistisch', 'vanilla-like': 'Wie Vanilla' },
  modpack: { adventure: 'Abenteuer', challenging: 'Herausfordernd', combat: 'Kampf', 'kitchen-sink': 'Von allem etwas', lightweight: 'Leichtgewichtig', magic: 'Magie', multiplayer: 'Mehrspieler', optimization: 'Optimierung', quests: 'Quests', technology: 'Technik' },
};
const SEARCH_SORT_OPTIONS = [['', 'Beste Treffer'], ['downloads', 'Meiste Downloads'], ['follows', 'Beliebteste'], ['newest', 'Neueste'], ['updated', 'Zuletzt aktualisiert']];
function searchFilterOptions(type) {
  const cats = Object.entries(SEARCH_CATEGORIES[type] || {}).sort((a, b) => a[1].localeCompare(b[1], 'de'));
  return {
    category: '<option value="">Alle Kategorien</option>' + cats.map(([k, l]) => `<option value="${k}">${l}</option>`).join(''),
    sort: SEARCH_SORT_OPTIONS.map(([k, l]) => `<option value="${k}">${l}</option>`).join(''),
  };
}
function fuzzyNote(query, hits, retry) {
  const best = hits.find((h) => h.fuzzy);
  if (!best) return null;
  const note = document.createElement('p'); note.className = 'fuzzy-note';
  const pick = document.createElement('button'); pick.type = 'button'; pick.textContent = best.title;
  pick.onclick = () => retry(best.title);
  note.append(hits.some((h) => !h.fuzzy) ? 'Wenige genaue Treffer für „' + query + '“. Meintest du ' : 'Keine genauen Treffer für „' + query + '“. Meintest du ', pick, '?');
  return note;
}
function renderSearch(type) {
  const st = searchState[type] || (searchState[type] = { q: '', category: '', sort: '' });
  const instance = cur;
  const c = $('#content');
  const opts = searchFilterOptions(type);
  c.innerHTML = `<div class="toolbar search-sticky"><input id="q" placeholder="${SEARCH_PH[type]} auf Modrinth suchen (leer = beliebteste) ..."><select id="qcat" aria-label="Kategorie">${opts.category}</select><select id="qsort" aria-label="Sortierung">${opts.sort}</select><button class="primary" id="go">Suchen</button></div>
    ${type === 'shader' && (cur.loader === 'fabric' || cur.loader === 'quilt') ? '<div class="chips"><span class="cats">Für Shader brauchst du den Mod „Iris“ (Tab Mods).</span></div>' : ''}
    <div id="res"></div><div class="more" id="more"></div>`;
  const input = $('#q');
  const results = $('#res');
  const more = $('#more');
  let timer, generation = 0, offset = 0;
  input.value = st.q;
  const cat = $('#qcat'), sort = $('#qsort');
  cat.value = st.category || ''; sort.value = st.sort || '';
  cat.onchange = () => { st.category = cat.value; run(false); };
  sort.onchange = () => { st.sort = sort.value; run(false); };
  fancySelect(cat); fancySelect(sort);
  const run = async (append) => {
    clearTimeout(timer);
    if (!results.isConnected) return;
    const request = ++generation;
    if (!append) {
      st.q = input.value.trim();
      offset = 0;
      results.innerHTML = '<div class="empty"><span class="spin"></span></div>';
    }
    more.replaceChildren();
    let hits;
    try { hits = await searchModrinth({ query: st.q, mc: instance.mc, loader: instance.loader, offset, type, category: st.category, sort: st.sort }); }
    catch {
      if (!results.isConnected || request !== generation) return;
      if (!append) results.innerHTML = '<div class="empty">Suche fehlgeschlagen.</div>';
      more.append(syncButton('Erneut versuchen', () => run(append)));
      return;
    }
    if (!results.isConnected || request !== generation) return;
    if (!append) results.replaceChildren();
    if (!hits.length && !append) results.innerHTML = '<div class="empty">Nichts gefunden für diese Version' + (type === 'mod' ? ' und diesen Loader' : '') + (st.category ? ' in dieser Kategorie' : '') + '.</div>';
    const note = !append && fuzzyNote(st.q, hits, (title) => { input.value = title; run(false); });
    if (note) results.append(note);
    for (const h of hits) results.appendChild(hitRow(h, type));
    offset += hits.filter((h) => !h.fuzzy).length;
    if (hits.length === 20 && !note) more.append(syncButton('Mehr laden', () => run(true)));
  };
  input.oninput = (event) => {
    clearTimeout(timer);
    cancelSearchLoading();
    generation++;
    st.q = input.value.trim();
    more.replaceChildren();
    results.innerHTML = '<div class="empty"><span class="spin"></span></div>';
    if (!event.isComposing) timer = setTimeout(() => run(false), 300);
  };
  input.oncompositionend = () => input.oninput({ isComposing: false });
  $('#go').onclick = () => run(false);
  input.onkeydown = (e) => { if (e.key === 'Enter' && !e.isComposing) run(false); };
  input.focus();
  run(false);
}

function baseRow(h) {
  const r = document.createElement('div'); r.className = 'row';
  r.innerHTML = '<img alt=""><div class="t"><b></b><span class="d"></span><span class="a"></span></div><button class="primary"></button>';
  const img = r.querySelector('img');
  if (h.icon) img.src = h.icon; else img.replaceWith(Object.assign(document.createElement('div'), { className: 'ph', textContent: '▣' }));
  r.querySelector('b').textContent = h.title;
  r.querySelector('.d').textContent = h.description;
  r.querySelector('.a').textContent = `von ${h.author} · ${h.downloads.toLocaleString('de-DE')} Downloads`;
  return r;
}

// Vor dem Installieren Kompatibilität prüfen. true = installieren.
async function confirmInstall(instanceId, projectId, kind, title) {
  let check;
  try { check = await withLoading(() => api.invoke('mr:precheck', { id: instanceId, projectId, kind })); }
  catch { return true; } // Prüfung nicht möglich: die Installation meldet echte Fehler selbst
  if (!check.problems.length) return true;
  if (check.blocked) { toast(check.problems[0], true); return false; }
  return !!(await ask({
    title: '„' + title + '“ installieren?',
    text: 'Mögliche Probleme:\n• ' + check.problems.join('\n• ') + '\n\nDas kann zu Abstürzen führen.',
    okText: 'Trotzdem installieren', danger: true,
  }));
}

function hitRow(h, type) {
  const r = baseRow(h);
  const openDetails = () => openModPage(cur, { ...h, projectId: h.id, kind: type });
  modPageRow(r, openDetails);
  const btn = r.querySelector('button');
  const setBtn = () => { const has = cur.mods.some((m) => m.projectId === h.id); btn.textContent = has ? '✓ Installiert' : 'Installieren'; btn.disabled = has; btn.className = has ? 'ghost' : 'primary'; };
  setBtn();
  const info = syncButton(h.title, openDetails);
  info.className = 'mod-title-button';
  r.querySelector('.t b').replaceChildren(info);
  btn.onclick = async () => {
    btn.disabled = true; btn.innerHTML = '<span class="spin"></span> Prüft';
    if (!(await confirmInstall(cur.id, h.id, type, h.title))) { setBtn(); return; }
    btn.innerHTML = '<span class="spin"></span> Lädt';
    try {
      await work('Installiere ' + h.title + ' ...', async () => {
        const res = await call('mr:install', { id: cur.id, projectId: h.id, kind: type });
        cur = res.inst;
        if (res.warnings.length) toast('Achtung: ' + res.warnings.join('; '), true); else toast(h.title + ' installiert');
      });
      renderList(); renderHead();
    } catch {}
    setBtn();
  };
  r.oncontextmenu = (e) => { e.preventDefault(); showAt([
    { l: 'Mod-Seite öffnen', a: openDetails },
    { l: 'Installieren', d: cur.mods.some((m) => m.projectId === h.id), a: () => btn.click() },
    { l: 'Auf Modrinth öffnen', a: () => call('app:openUrl', 'https://modrinth.com/project/' + (h.slug || h.id)) },
  ], e.clientX, e.clientY); };
  return r;
}

// ---------- Modpacks ----------
const packState = { q: '', offset: 0, loader: '', mc: '', category: '', sort: '' };
async function renderPacks() {
  const c = $('#content');
  c.innerHTML = `<div class="pagehead" style="margin:-16px -24px 16px"><h1>Modpacks entdecken</h1><div>Fertige Modpacks von Modrinth. Installieren legt automatisch eine neue Instanz an.</div></div>
    <div class="toolbar"><input id="pq" placeholder="Modpacks suchen (leer = beliebteste) ...">
      <select id="pl"><option value="">Alle Loader</option><option value="fabric">Fabric</option><option value="forge">Forge</option><option value="neoforge">NeoForge</option><option value="quilt">Quilt</option></select>
      <select id="pv"><option value="">Alle Versionen</option></select>
      <select id="pc" aria-label="Kategorie">${searchFilterOptions('modpack').category}</select>
      <select id="ps" aria-label="Sortierung">${searchFilterOptions('modpack').sort}</select>
      <button class="primary" id="pgo">Suchen</button></div>
    <div id="res"></div><div class="more" id="more"></div>`;
  $('#pq').value = packState.q; $('#pl').value = packState.loader; $('#pc').value = packState.category; $('#ps').value = packState.sort;
  const fillV = () => { $('#pv').innerHTML = '<option value="">Alle Versionen</option>' + versionGroups(allVersions || []); $('#pv').value = packState.mc; fancySelect($('#pv')); };
  if (allVersions) fillV(); else call('mc:versions', undefined, true).then((v) => { allVersions = v; if ($('#pv')) fillV(); }).catch(() => {});
  const results = $('#res');
  const more = $('#more');
  let generation = 0;
  const run = async (append) => {
    if (!results.isConnected) return;
    const request = ++generation;
    if (!append) { packState.q = $('#pq').value; packState.loader = $('#pl').value; packState.mc = $('#pv').value; packState.category = $('#pc').value; packState.sort = $('#ps').value; packState.offset = 0; results.innerHTML = '<div class="empty"><span class="spin"></span></div>'; }
    more.replaceChildren();
    let hits;
    try { hits = await searchModrinth({ query: packState.q, type: 'modpack', loader: packState.loader, mc: packState.mc, offset: packState.offset, category: packState.category, sort: packState.sort }); }
    catch {
      if (!results.isConnected || request !== generation) return;
      if (!append) results.innerHTML = '<div class="empty">Suche fehlgeschlagen.</div>';
      more.append(syncButton('Erneut versuchen', () => run(append)));
      return;
    }
    if (!results.isConnected || request !== generation) return;
    if (!append) results.replaceChildren();
    if (!hits.length && !append) results.innerHTML = '<div class="empty">Keine Modpacks gefunden.</div>';
    const note = !append && fuzzyNote(packState.q, hits, (title) => { $('#pq').value = title; run(false); });
    if (note) results.append(note);
    for (const h of hits) results.appendChild(packRow(h));
    packState.offset += hits.filter((h) => !h.fuzzy).length;
    if (hits.length === 20 && !note) more.append(syncButton('Mehr laden', () => run(true)));
  };
  $('#pgo').onclick = () => run(false);
  $('#pq').onkeydown = (e) => { if (e.key === 'Enter') run(false); };
  $('#pl').onchange = $('#pv').onchange = $('#pc').onchange = $('#ps').onchange = () => run(false);
  fancySelect($('#pl')); fancySelect($('#pv')); fancySelect($('#pc')); fancySelect($('#ps'));
  run(false);
}

function packRow(h) {
  const r = baseRow(h);
  const vs = (h.versions || []).filter((v) => /^\d+\.\d+(\.\d+)?$/.test(v));
  const span = vs.length ? (vs.length > 1 ? `${vs[0]} – ${vs[vs.length - 1]}` : vs[0]) : '';
  if (span) r.querySelector('.a').textContent += ' · Minecraft ' + span;
  const btn = r.querySelector('button'); btn.textContent = 'Installieren';
  btn.onclick = () => installPack(h, btn);
  r.oncontextmenu = (e) => { e.preventDefault(); showAt([
    { l: 'Installieren', a: () => btn.click() },
    { l: 'Auf Modrinth öffnen', a: () => call('app:openUrl', 'https://modrinth.com/modpack/' + (h.slug || h.id)) },
  ], e.clientX, e.clientY); };
  return r;
}

async function installPack(h, btn) {
  if (busy) { toast('Bitte warten, bis die aktuelle Aktion fertig ist.', true); return; }
  if (!(await ask({ title: 'Modpack installieren', text: `„${h.title}“ als neue Instanz installieren? Das lädt alle Mods des Packs herunter und kann ein paar Minuten dauern.`, okText: 'Installieren' }))) return;
  btn.disabled = true; btn.innerHTML = '<span class="spin"></span> Installiert ...';
  try {
    const inst = await work('Installiere Modpack ' + h.title + ' ...', () => call('mr:installPack', { projectId: h.id }));
    tab = 'mods'; await load(inst.id); toast('„' + inst.name + '“ installiert');
  } catch { btn.disabled = false; btn.textContent = 'Installieren'; }
}
