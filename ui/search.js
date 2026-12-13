// ---------- Suche (Mods, Ressourcenpakete, Shader) ----------
const searchState = {};
// Gerade angezeigte Suche: bei Hintergrund-Aktualisierungen (load) nicht neu aufbauen, sonst springt die Liste nach oben
let searchView = null;
function refreshSearchView(type) {
  const v = searchView;
  if (!v || v.type !== type || !cur || v.inst !== cur.id || v.mc !== cur.mc || v.loader !== cur.loader || !v.results.isConnected) return false;
  for (const row of v.results.querySelectorAll('.row')) row._refresh?.();
  return true;
}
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
// Suche hat nicht geklappt: meist fehlt das Internet oder Modrinth ist kurz nicht erreichbar
function searchFailed(retry) {
  return emptyState('Suche fehlgeschlagen', 'Modrinth ist gerade nicht erreichbar. Prüfe deine Internetverbindung und versuch es dann noch einmal.', [['Erneut versuchen', retry, true]]);
}
function renderSearch(type) {
  const st = searchState[type] || (searchState[type] = { q: '', category: '', sort: '' });
  const instance = cur;
  const c = $('#content');
  const opts = searchFilterOptions(type);
  c.innerHTML = `<div class="toolbar search-sticky"><input id="q" placeholder="${SEARCH_PH[type]} auf Modrinth suchen (leer = beliebteste) ..."><select id="qcat" aria-label="Kategorie">${opts.category}</select><select id="qsort" aria-label="Sortierung">${opts.sort}</select><button class="primary" id="go">Suchen</button></div>
    ${type === 'shader' && S.autoDeps !== false ? '<div class="chips"><span class="cats">Shader brauchen die Mod „' + (cur.loader === 'forge' ? 'Oculus' : 'Iris') + '“. Fehlt sie, installiert Modstack sie automatisch mit.</span></div>' : ''}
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
      if (append) more.append(syncButton('Erneut versuchen', () => run(append)));
      else results.replaceChildren(searchFailed(() => run(false)));
      return;
    }
    if (!results.isConnected || request !== generation) return;
    if (!append) results.replaceChildren();
    if (!hits.length && !append) {
      const where = 'für Minecraft ' + instance.mc + (type === 'mod' ? ' mit ' + (LNAME[instance.loader] || instance.loader) : '')
        + (st.category ? ' in der Kategorie „' + (SEARCH_CATEGORIES[type]?.[st.category] || st.category) + '“' : '');
      const buttons = [];
      if (st.category) buttons.push(['Kategorie entfernen', () => { st.category = ''; renderSearch(type); }, true]);
      if (st.q) buttons.push(['Suche leeren', () => { st.q = ''; input.value = ''; run(false); }, !st.category]);
      results.append(emptyState('Nichts gefunden', (st.q ? 'Zu „' + st.q + '“ gibt es nichts ' : 'Hier gibt es nichts ') + where + '. '
        + (type === 'mod' ? 'Nicht jede Mod gibt es für jede Version und jeden Loader. ' : '') + 'Probier einen anderen Suchbegriff.', buttons));
    }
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
  searchView = { type, inst: instance.id, mc: instance.mc, loader: instance.loader, results };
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

// Mods, die ein Shader mitgebracht hat (Iris, Sodium), in der Meldung nennen
function withAdded(text, added) {
  return added?.length ? text + ' · automatisch dazu: ' + added.join(', ') : text;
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
  r._refresh = () => { if (!btn.querySelector('.spin')) setBtn(); };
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
        if (res.warnings.length) toast('Achtung: ' + res.warnings.join('; '), true);
        if (!res.warnings.length || res.added?.length) toast(withAdded(h.title + ' installiert', res.added));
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
      if (append) more.append(syncButton('Erneut versuchen', () => run(append)));
      else results.replaceChildren(searchFailed(() => run(false)));
      return;
    }
    if (!results.isConnected || request !== generation) return;
    if (!append) results.replaceChildren();
    if (!hits.length && !append) {
      const filtered = packState.loader || packState.mc || packState.category;
      const buttons = [];
      if (filtered) buttons.push(['Filter zurücksetzen', () => { Object.assign(packState, { loader: '', mc: '', category: '' }); renderPacks(); }, true]);
      if (packState.q) buttons.push(['Suche leeren', () => { packState.q = ''; renderPacks(); }, !filtered]);
      results.append(emptyState('Keine Modpacks gefunden', (packState.q ? 'Zu „' + packState.q + '“ gibt es kein Modpack' : 'Es gibt kein Modpack')
        + (filtered ? ' mit diesen Filtern (Loader, Version, Kategorie).' : '.') + ' Probier einen anderen Suchbegriff' + (filtered ? ' oder setz die Filter zurück.' : '.'), buttons));
    }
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
  const open = () => openPackPage(h);
  modPageRow(r, open);
  const title = syncButton(h.title, open); title.className = 'mod-title-button';
  r.querySelector('.t b').replaceChildren(title);
  r.oncontextmenu = (e) => { e.preventDefault(); showAt([
    { l: 'Details und Versionen', a: open },
    { l: 'Installieren', a: () => btn.click() },
    { l: 'Auf Modrinth öffnen', a: () => call('app:openUrl', 'https://modrinth.com/modpack/' + (h.slug || h.id)) },
  ], e.clientX, e.clientY); };
  return r;
}

async function installPack(h, btn, version) {
  if (busy) { toast('Bitte warten, bis die aktuelle Aktion fertig ist.', 'hint'); return false; }
  const which = version ? ' in Version ' + version.number : '';
  if (!(await ask({ title: 'Modpack installieren', text: `„${h.title}“${which} als neue Instanz installieren? Das lädt alle Mods des Packs herunter und kann ein paar Minuten dauern.`, okText: 'Installieren' }))) return false;
  const label = btn.textContent;
  btn.disabled = true; btn.innerHTML = '<span class="spin"></span> Installiert ...';
  try {
    const inst = await work('Installiere Modpack ' + h.title + (version ? ' ' + version.number : '') + ' ...', () => call('mr:installPack', { projectId: h.id, versionId: version?.id }));
    tab = 'mods'; await load(inst.id); toast('„' + inst.name + '“ installiert');
    return true;
  } catch { btn.disabled = false; btn.textContent = label; return false; }
}

// Modpack-Seite: Beschreibung, Bilder und alle Versionen (auch ältere) zum Installieren
async function openPackPage(h) {
  if (document.querySelector('dialog[open]')) return;
  const { dialog, heading, body, footer } = detailDialog(h.title, 'mod-detail-dialog pack-page');
  body.innerHTML = '<div class="empty"><span class="spin"></span></div>';
  const modrinth = syncButton('Auf Modrinth öffnen', () => call('app:openUrl', 'https://modrinth.com/modpack/' + (h.slug || h.id)));
  footer.prepend(modrinth);
  let info, versions;
  try { [info, versions] = await Promise.all([call('mr:packInfo', h.id, true), call('mr:packVersions', h.id, true)]); }
  catch (error) { if (dialog.open) body.textContent = errText(error); return; }
  if (!dialog.open) return;
  heading.textContent = info.title;
  body.replaceChildren();
  // Kopf
  const top = document.createElement('div'); top.className = 'pp-top';
  if (info.icon) { const img = new Image(); img.src = info.icon; img.alt = ''; img.className = 'pp-icon'; top.append(img); }
  const meta = document.createElement('div'); meta.className = 'pp-meta';
  const sum = document.createElement('p'); sum.textContent = info.summary;
  const facts = document.createElement('div'); facts.className = 'pp-facts';
  const fact = (t) => { const s = document.createElement('span'); s.textContent = t; facts.append(s); };
  if (Number.isFinite(info.downloads)) fact('⬇ ' + info.downloads.toLocaleString('de-DE') + ' Downloads');
  if (Number.isFinite(info.followers)) fact('♥ ' + info.followers.toLocaleString('de-DE'));
  if (info.loaders.length) fact(info.loaders.map((l) => LNAME[l] || l).join(', '));
  if (info.gameVersions.length) fact('Minecraft ' + info.gameVersions.at(-1));
  if (info.updated) fact('aktualisiert ' + new Date(info.updated).toLocaleDateString('de-DE'));
  meta.append(sum, facts); top.append(meta); body.append(top);
  // Reiter
  const tabs = document.createElement('div'); tabs.className = 'pp-tabs';
  const panes = {};
  const show = (k) => { for (const [key, pane] of Object.entries(panes)) pane.hidden = key !== k; tabs.querySelectorAll('button').forEach((b) => b.classList.toggle('on', b.dataset.k === k)); };
  const addTab = (k, label) => { const b = document.createElement('button'); b.type = 'button'; b.dataset.k = k; b.textContent = label; b.onclick = () => show(k); tabs.append(b); const pane = document.createElement('div'); pane.className = 'pp-pane'; panes[k] = pane; return pane; };
  const descPane = addTab('desc', 'Beschreibung');
  const verPane = addTab('ver', 'Versionen (' + versions.length + ')');
  const galPane = info.gallery.length ? addTab('gal', 'Bilder (' + info.gallery.length + ')') : null;
  body.append(tabs, ...Object.values(panes));
  // Beschreibung
  if (info.description) { const d = document.createElement('div'); d.className = 'library-description'; showModDescription(d, info.description); descPane.append(d); }
  else descPane.textContent = 'Keine Beschreibung vorhanden.';
  // Bilder
  if (galPane) {
    const g = document.createElement('div'); g.className = 'library-gallery';
    for (const item of info.gallery) { const img = new Image(); img.src = item.url; img.loading = 'lazy'; img.alt = item.title; img.title = item.title; g.append(img); }
    enableImageZoom(g);
    galPane.append(g);
  }
  // Versionen mit Filter
  const filter = document.createElement('div'); filter.className = 'pp-filter';
  const mcSel = document.createElement('select');
  const mcs = [...new Set(versions.flatMap((v) => v.mc || []))].filter((v) => /^\d+\.\d+(\.\d+)?$/.test(v))
    .sort((a, b) => b.localeCompare(a, 'en', { numeric: true }));
  mcSel.innerHTML = '<option value="">Alle Minecraft-Versionen</option>' + mcs.map((v) => `<option value="${v}">Minecraft ${v}</option>`).join('');
  const betaBox = document.createElement('label'); betaBox.className = 'check'; betaBox.innerHTML = '<input type="checkbox"> Beta und Alpha zeigen';
  filter.append(mcSel, betaBox);
  const list = document.createElement('div'); list.className = 'pp-versions';
  verPane.append(filter, list);
  const typeName = { release: 'Stabil', beta: 'Beta', alpha: 'Alpha' };
  const drawVersions = () => {
    list.replaceChildren();
    const beta = betaBox.querySelector('input').checked;
    const rows = versions.filter((v) => (!mcSel.value || (v.mc || []).includes(mcSel.value)) && (beta || v.type === 'release' || !versions.some((x) => x.type === 'release')));
    if (!rows.length) { list.textContent = 'Keine passende Version.'; return; }
    rows.slice(0, 60).forEach((v, i) => {
      const row = document.createElement('div'); row.className = 'pp-ver';
      const txt = document.createElement('div');
      const name = document.createElement('b'); name.textContent = v.number + (v === versions[0] ? '  · neueste' : '');
      const sub = document.createElement('small');
      sub.textContent = [typeName[v.type] || v.type, 'Minecraft ' + (v.mc || []).slice(-1)[0], (v.loaders || []).map((l) => LNAME[l] || l).join(', '), v.date ? new Date(v.date).toLocaleDateString('de-DE') : ''].filter(Boolean).join(' · ');
      txt.append(name, sub);
      const btn = document.createElement('button'); btn.className = i === 0 && !mcSel.value ? 'primary sm' : 'ghost sm'; btn.textContent = 'Installieren';
      btn.onclick = async () => { if (await installPack(h, btn, v)) dialog.close(); };
      row.append(txt, btn); list.append(row);
    });
    if (rows.length > 60) { const more = document.createElement('small'); more.className = 'muted'; more.textContent = '… und ' + (rows.length - 60) + ' ältere. Wähle oben eine Minecraft-Version, um sie zu finden.'; list.append(more); }
  };
  mcSel.onchange = drawVersions; betaBox.querySelector('input').onchange = drawVersions;
  drawVersions();
  show('desc');
  // Hauptknopf: neueste stabile Version
  const latest = versions.find((v) => v.type === 'release') || versions[0];
  if (latest) {
    const main = document.createElement('button'); main.className = 'primary'; main.textContent = 'Neueste installieren (' + latest.number + ')';
    main.onclick = async () => { if (await installPack(h, main, latest)) dialog.close(); };
    footer.append(main);
  }
}
