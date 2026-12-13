// ---------- Daten ----------
let view = 'home', kindFilter = 'all', S = {};
const KIND = { mod: 'Mod', resourcepack: 'Ressourcenpaket', shader: 'Shader' };
const kindOf = (m) => m.kind || 'mod';

let instancesPrefetch = null;
function prefetchInstances() { instancesPrefetch = call('instances:list', undefined, true).catch(() => null); return instancesPrefetch; }
async function load(selId) {
  const early = instancesPrefetch; instancesPrefetch = null;
  insts = (early && await early) || await call('instances:list');
  insts.sort((a, b) => a.name.localeCompare(b.name, 'de'));
  if (selId) { cur = insts.find((i) => i.id === selId) || null; if (cur && view !== 'inst') markView('inst'); }
  else if (cur) cur = insts.find((i) => i.id === cur.id) || null;
  renderList(); renderHead(); render();
  updatePackSyncStatus();
}
function select(i) { if (view !== 'inst') markView('inst'); cur = i; modFilter = ''; if (tab === 'settings' && !i) tab = 'mods'; renderList(); renderHead(); render(); refreshFolderMods(i); }
function setTab(t) { if (view !== 'inst') setView('inst'); tab = t; renderHead(); render(); }
function openPackSettings(i) { tab = 'settings'; select(i); $('#content').scrollTop = 0; }
$('#packSettingsBtn').onclick = () => openPackSettings(cur);
function showPacks() { setView('packs'); }
function markView(v) { if (v !== 'home') { disposeHomeFriendSkins(); if (skinViewer) { try { skinViewer.dispose(); } catch {} skinViewer = null; } } if (v !== 'skins') disposeSkinPreview(); if (v !== 'friends') { activeFriendChat = undefined; friendShareInstance = undefined; } view = v; document.querySelectorAll('.ri[data-v]').forEach((r) => r.classList.toggle('on', r.dataset.v === v)); $('#side').style.display = v === 'home' || v === 'friends' || v === 'skins' || extraViews.has(v) ? 'none' : ''; }
function setView(v) { markView(v); renderList(); renderHead(); render(); }
document.querySelectorAll('.ri[data-v]').forEach((r) => r.onclick = () => setView(r.dataset.v));
// Haken fuer lokale Erweiterungen: eigener Tab in der linken Leiste. Ohne Erweiterung passiert nichts.
const extraViews = new Map();
function registerView(id, label, svg, renderFn) {
  if (extraViews.has(id)) return;
  extraViews.set(id, renderFn);
  const b = document.createElement('button'); b.type = 'button'; b.className = 'ri'; b.dataset.v = id; b.title = label; b.setAttribute('aria-label', label);
  b.innerHTML = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">' + svg + '</svg><span></span>';
  b.lastChild.textContent = label;
  b.onclick = () => setView(id);
  const anchor = document.querySelector('.ri[data-v="friends"]');
  if (anchor) anchor.after(b); else document.querySelector('.ri[data-v]:last-of-type')?.after(b);
}

function ava(el, i) {
  el.textContent = ''; el.style.background = `linear-gradient(135deg, ${LCOL[i.loader] || '#555'}, #20242c 140%)`;
  const src = instIconUrl(i);
  if (src) { const im = document.createElement('img'); im.src = src; im.onerror = () => { im.remove(); el.textContent = (i.name.trim()[0] || '?').toUpperCase(); }; el.appendChild(im); }
  else el.textContent = (i.name.trim()[0] || '?').toUpperCase();
}

function filteredInsts() {
  const f = $('#instFilter').value.trim().toLowerCase();
  return f ? insts.filter((i) => (i.name + ' ' + i.mc + ' ' + i.loader).toLowerCase().includes(f)) : insts;
}
$('#instFilter').oninput = renderList;

function renderList() {
  const l = $('#list'); l.innerHTML = '';
  $('#instCount').textContent = insts.length || '';
  const vis = filteredInsts();
  if (!insts.length) l.innerHTML = '<div class="empty" style="padding:30px 10px">Noch keine Instanzen.</div>';
  else if (!vis.length) l.innerHTML = '<div class="empty" style="padding:30px 10px">Kein Treffer.</div>';
  for (const i of vis) {
    const d = document.createElement('div');
    d.className = 'inst' + (view === 'inst' && cur && cur.id === i.id ? ' sel' : '');
    d.innerHTML = '<div class="ava"></div><div class="meta"><b></b><small></small></div>';
    ava(d.firstChild, i);
    d.querySelector('b').textContent = i.name;
    d.querySelector('small').textContent = `${i.mc} · ${LNAME[i.loader] || i.loader} · ${i.mods.filter((m) => kindOf(m) === 'mod').length} Mods`;
    d.onclick = () => select(i);
    d.ondblclick = () => play(i);
    { const nu = updOf(i.id).length; if (nu && S.showBadges !== false) d.insertAdjacentHTML('beforeend', `<span class="upill" title="${nu} Update(s) verfügbar">↑ ${nu}</span>`); }
    const sync = packSyncState.get(i.id);
    if (i.sync && S.packSync !== false) {
      const behind = sync && sync.revision > sync.current;
      const badge = document.createElement('span');
      badge.className = 'grp-pill' + (behind ? ' new' : '');
      badge.textContent = behind ? '👥 neu' : '👥';
      badge.title = behind ? 'Gemeinsames Pack: Version ' + sync.revision + ' verfügbar' : 'Gemeinsames Pack';
      d.append(badge);
    }
    d.oncontextmenu = (e) => { e.preventDefault(); select(i); showAt(instItems(i), e.clientX, e.clientY); };
    l.appendChild(d);
  }
}

function renderHead() {
  const has = view === 'inst' && !!cur;
  watchMinecraftPreparation(has ? cur : null);
  const screenshots = S.screenshotsEnabled !== false;
  document.querySelector('.tab[data-t="screenshots"]').hidden = !screenshots;
  if (!screenshots && tab === 'screenshots') tab = 'mods';
  drawPackSyncBanner();
  const crash = $('#crashNotice');
  if (!has || crash.dataset.instance !== cur.id || S.crashDiagnostics === false) crash.hidden = true;
  crash.dataset.instance = has ? cur.id : '';
  $('#head').style.display = has ? 'flex' : 'none';
  $('#tabs').style.display = has ? 'flex' : 'none';
  if (!has) return;
  checkInstanceCrash(cur);
  ava($('#headAva'), cur);
  $('#title').textContent = cur.name;
  const b = $('#badges'); b.innerHTML = '';
  const add = (t) => { const s = document.createElement('span'); s.className = 'badge'; s.textContent = t; b.appendChild(s); };
  add('Minecraft ' + cur.mc);
  add((LNAME[cur.loader] || cur.loader) + (cur.loaderVersion ? ' ' + cur.loaderVersion : ''));
  const nm = cur.mods.filter((m) => kindOf(m) === 'mod').length;
  add(nm + ' Mods');
  const np = cur.mods.length - nm; if (np) add(np + ' Pakete');
  if (cur.ram) add((cur.ram / 1024).toFixed(cur.ram % 1024 ? 1 : 0) + ' GB RAM');
  if (cur.source === 'curseforge') add('aus CurseForge');
  if (cur.pack) add('Modpack ' + (cur.pack.version || ''));
  { const nu = updOf(cur.id).length; if (nu) { const s = document.createElement('span'); s.className = 'badge bupd'; s.textContent = nu + ' Update' + (nu > 1 ? 's' : ''); s.onclick = () => { kindFilter = 'upd'; setTab('mods'); }; b.appendChild(s); } }
  $('#modCnt').textContent = cur.mods.length;
  $('#playBtn').disabled = !!busy;
  document.querySelectorAll('.tab').forEach((t) => t.classList.toggle('on', t.dataset.t === tab));
}
document.querySelectorAll('.tab').forEach((t) => t.onclick = () => setTab(t.dataset.t));
$('#mcPreparation').onclick = () => watchMinecraftPreparation(cur, true);

function render() {
  cancelSearchLoading();
  const c = $('#content');
  if (view === 'packs') return renderPacks();
  if (view === 'home') return renderHome();
  if (view === 'skins') return renderSkins();
  if (extraViews.has(view)) { c.replaceChildren(); return extraViews.get(view)(c); }
  if (view === 'friends') {
    if (!friendShareInstance && messenger?.panel.isConnected) return activeFriendChat ? activeFriendChat.refresh() : messenger.refresh();
    return renderFriends();
  }
  if (!cur) {
    c.innerHTML = `<div class="empty"><h2>${insts.length ? 'Keine Instanz gewählt' : 'Willkommen bei Modstack'}</h2>
      ${insts.length ? 'Wähle links eine Instanz aus.' : 'Lege eine Instanz an, installiere ein fertiges Modpack oder importiere ein CurseForge-Profil.'}
      <div class="acts"><button class="primary" id="eNew">Neue Instanz</button><button class="ghost" id="ePk">Modpacks entdecken</button><button class="ghost" id="eCf">CurseForge importieren</button></div></div>`;
    $('#eNew').onclick = newInstance; $('#eCf').onclick = () => openCf(); $('#ePk').onclick = showPacks;
    return;
  }
  if (tab === 'mods') renderMods();
  else if (tab === 'settings') renderSettings();
  else if (tab === 'screenshots') renderScreenshots(cur);
  else {
    const type = tab.replace('search-', '');
    if (!refreshSearchView(type)) renderSearch(type);
  }
}

function modTag(m) {
  // CurseForge-Mods bekommen Updates nur, wenn sie auf Modrinth gefunden wurden
  if (m.cf) return m.projectId ? ['cf', 'CurseForge', 'Updates kommen über Modrinth'] : ['cf', 'CurseForge · keine Updates', 'Diese Mod gibt es nicht passend auf Modrinth. Updates für reine CurseForge-Mods gehen erst mit dem offiziellen CurseForge-Zugang.'];
  if (m.projectId) return ['mr', 'Modrinth'];
  return ['man', 'Manuell'];
}

function renderMods() {
  const c = $('#content');
  const ups = updOf(cur.id);
  c.innerHTML = `${ups.length ? `<div class="updbanner"><div class="ub-ico">↑</div><div class="ub-t"><b>${ups.length} Update${ups.length > 1 ? 's' : ''} verfügbar</b><span>${ups.slice(0, 3).map((u) => u.title).join(', ')}${ups.length > 3 ? ' und ' + (ups.length - 3) + ' weitere' : ''}</span></div><button class="primary" id="ubAll">Alle aktualisieren</button></div>` : ''}
    <div class="toolbar"><input id="mf" placeholder="Installiertes filtern ..."><button class="ghost" id="chk">Updates prüfen</button><button class="ghost" id="cfl">Konflikte prüfen</button>${ups.length ? '' : '<button id="updAll">Alle aktualisieren</button>'}</div>
    <div class="chips" id="chips"></div>
    <div id="drop">Dateien irgendwo ins Fenster ziehen: Mods, Ressourcenpakete, Shader (.jar/.zip) oder Modpacks (.mrpack)</div><div id="mods"></div>`;
  const counts = { all: cur.mods.length, upd: ups.length, mod: 0, resourcepack: 0, shader: 0, off: 0 };
  for (const m of cur.mods) { counts[kindOf(m)]++; if (m.disabled) counts.off++; }
  // Filter von einer anderen Instanz, den es hier nicht gibt (z.B. Shader), zurück auf Alle
  if (kindFilter !== 'all' && !counts[kindFilter]) kindFilter = 'all';
  const chips = $('#chips');
  for (const [k, l] of [['all', 'Alle'], ['upd', 'Updates'], ['mod', 'Mods'], ['resourcepack', 'Ressourcenpakete'], ['shader', 'Shader'], ['off', 'Deaktiviert']]) {
    if (k !== 'all' && !counts[k]) continue;
    const ch = document.createElement('div'); ch.className = 'chip' + (kindFilter === k ? ' on' : '') + (k === 'upd' ? ' chip-upd' : ''); ch.textContent = `${l} (${counts[k]})`;
    ch.onclick = () => { kindFilter = k; renderMods(); };
    chips.appendChild(ch);
  }
  const mf = $('#mf'); mf.value = modFilter;
  mf.oninput = () => { modFilter = mf.value; drawMods(); };
  $('#cfl').disabled = !!busy;
  syncUpdateSearchButtons();
  $('#chk').onclick = checkUpdates;
  $('#cfl').onclick = checkConflicts;
  const scan = syncButton('Ordner abgleichen', () => refreshFolderMods(cur, true));
  $('#chk').before(scan);
  if ($('#updAll')) { $('#updAll').disabled = !!busy; $('#updAll').onclick = updateAll; }
  if ($('#ubAll')) { $('#ubAll').disabled = !!busy; $('#ubAll').onclick = updateAll; }
  drawMods();
}

function modPageRow(row, open) {
  row.classList.add('mod-page-row');
  row.addEventListener('click', (event) => {
    if (!event.defaultPrevented && !event.target.closest('button, .sw')) open();
  });
}

function drawMods() {
  const box = $('#mods'); if (!box) return; box.innerHTML = '';
  const f = modFilter.trim().toLowerCase();
  const ups = updOf(cur.id);
  const upFor = (m) => m.projectId && ups.find((u) => u.projectId === m.projectId);
  const list = [...cur.mods].sort((a, b) => (upFor(b) ? 1 : 0) - (upFor(a) ? 1 : 0) || a.title.localeCompare(b.title, 'de'))
    .filter((m) => kindFilter === 'all' || (kindFilter === 'off' ? m.disabled : kindFilter === 'upd' ? upFor(m) : kindOf(m) === kindFilter))
    .filter((m) => !f || (m.title + ' ' + m.file).toLowerCase().includes(f));
  if (!cur.mods.length) {
    box.append(emptyState('Noch nichts installiert', 'Such dir Mods, Ressourcenpakete oder Shader auf Modrinth aus. Du kannst auch Dateien einfach ins Fenster ziehen.', [
      ['Mods suchen', () => setTab('search-mod'), true],
      ['Ressourcenpakete suchen', () => setTab('search-resourcepack')],
      ['Shader suchen', () => setTab('search-shader')],
    ]));
    return;
  }
  if (!list.length) {
    const kind = { upd: 'Updates', mod: 'Mods', resourcepack: 'Ressourcenpakete', shader: 'Shader', off: 'Deaktiviert' }[kindFilter];
    const buttons = [];
    if (f) buttons.push(['Filter leeren', () => { modFilter = ''; const mf = $('#mf'); if (mf) mf.value = ''; drawMods(); }, true]);
    if (kind) buttons.push(['Alle anzeigen', () => { kindFilter = 'all'; renderMods(); }]);
    box.append(emptyState('Kein Treffer', (f ? 'Nichts in dieser Instanz passt zu „' + modFilter.trim() + '“' : 'Hier ist nichts') + (kind ? ' unter „' + kind + '“.' : '.'), buttons));
    return;
  }
  for (const m of list) {
    const u = upFor(m);
    const r = document.createElement('div'); r.className = 'row' + (m.disabled ? ' off' : '') + (u ? ' hasupd' : '');
    const openDetails = () => openModPage(cur, m);
    modPageRow(r, openDetails);
    r.innerHTML = '<div class="ph">▣</div><div class="t"><b></b><span></span></div>' + (u ? '<button class="primary sm upbtn">Aktualisieren</button>' : '') + (m.cf && !m.projectId ? '<button type="button" class="ghost sm cf-files" title="Öffnet die Dateien dieser Mod auf CurseForge, passend zu Minecraft-Version und Loader">Neue Version suchen</button>' : '') + '<button type="button" class="ghost sm mod-details">Details</button><div class="sw" title="Ein/Aus"></div><button class="iconbtn more" title="Mehr">⋯</button>';
    if (m.icon) { const im = document.createElement('img'); im.src = m.icon; im.alt = ''; im.onerror = () => im.replaceWith(Object.assign(document.createElement('div'), { className: 'ph', textContent: '▣' })); r.firstChild.replaceWith(im); }
    const [cls, lbl, tip] = modTag(m);
    const b = r.querySelector('b');
    const details = syncButton(m.title, openDetails);
    details.className = 'mod-title-button'; b.append(details);
    const detailsButton = r.querySelector('.mod-details');
    detailsButton.setAttribute('aria-label', 'Details zu ' + m.title);
    detailsButton.onclick = openDetails;
    b.insertAdjacentHTML('beforeend', `<span class="tag ${cls}"${tip ? ` title="${tip}"` : ''}>${lbl}</span>`);
    if (kindOf(m) !== 'mod') b.insertAdjacentHTML('beforeend', `<span class="tag man">${KIND[kindOf(m)]}</span>`);
    if (S.packSync !== false && cur.sync && packSyncState.get(cur.id)?.extraFiles.includes(m.file)) {
      { const st = packSyncState.get(cur.id); b.insertAdjacentHTML('beforeend', st.revision > st.current ? '<span class="tag man">Nur bei dir</span>' : '<span class="tag upd">Noch nicht geteilt</span>'); }
    }
    const sp = r.querySelector('.t > span');
    if (u) {
      b.insertAdjacentHTML('beforeend', '<span class="tag upd">Update</span>');
      sp.innerHTML = '<span class="vfrom"></span> <span class="varrow">→</span> <span class="vto"></span>';
      sp.querySelector('.vfrom').textContent = u.from || m.version || '?'; sp.querySelector('.vto').textContent = u.to;
    } else sp.textContent = (m.version ? m.version + ' · ' : '') + m.file + (m.disabled ? ' · deaktiviert' : '');
    const sw = r.querySelector('.sw'); sw.classList.toggle('on', !m.disabled);
    sw.onclick = () => toggleMod(m);
    if (u) r.querySelector('.upbtn').onclick = (e) => updateOne(m, e.currentTarget);
    const cfBtn = r.querySelector('.cf-files');
    if (cfBtn) cfBtn.onclick = (e) => { e.stopPropagation(); openCfFiles(m); };
    const items = () => [
      { l: 'Mod-Seite öffnen', a: openDetails },
      { l: 'Aktualisieren auf ' + (u ? u.to : ''), d: !u || busy, a: () => updateOne(m) },
      { l: 'Vorherige Version wiederherstellen', d: busy || !cur.history?.some((item) => item.next?.file === m.file && item.next?.versionId === m.versionId),
        a: async () => {
          const instance = cur;
          try { await undoModChange(instance, await call('history:previous', { id: instance.id, file: m.file })); } catch {}
        } },
      { l: m.disabled ? 'Aktivieren' : 'Deaktivieren', a: () => toggleMod(m) },
      { l: 'Im Ordner zeigen', a: () => call('app:showMod', { id: cur.id, file: m.file, kind: kindOf(m), disabled: !!m.disabled }) },
      { l: 'Auf Modrinth öffnen', d: !m.projectId, a: () => call('app:openUrl', 'https://modrinth.com/project/' + m.projectId) },
      { l: 'Änderungen ansehen (Changelog)', d: !u, a: () => call('app:openUrl', 'https://modrinth.com/project/' + m.projectId + '/version/' + (u && u.versionId)) },
      { l: 'Auf CurseForge öffnen', d: !m.cf, a: () => call('app:openUrl', 'https://www.curseforge.com/projects/' + (m.cf && m.cf.projectId)) },
      { l: 'CurseForge-Dateien öffnen', d: !m.cf, a: () => openCfFiles(m) },
      { l: 'Datei ersetzen …', d: !!m.projectId || busy, a: () => replaceModFile(m) },
      '-',
      { l: 'Entfernen', danger: true, a: () => removeMod(m) },
    ];
    r.oncontextmenu = (e) => { e.preventDefault(); showAt(items(), e.clientX, e.clientY); };
    r.querySelector('.more').onclick = (e) => { e.stopPropagation(); const rc = e.currentTarget.getBoundingClientRect(); showAt(items(), rc.right - 260, rc.bottom + 4); };
    box.appendChild(r);
  }
}

async function updateOne(m, btn) {
  if (busy) return;
  if (btn) { btn.disabled = true; btn.innerHTML = '<span class="spin"></span>'; }
  try {
    await work('Aktualisiere ' + m.title + ' ...', async () => { cur = await call('mr:updateOne', { id: cur.id, projectId: m.projectId }); });
    upd[cur.id] = updOf(cur.id).filter((u) => u.projectId !== m.projectId);
    await load(); refreshUpdBadges(); toast(m.title + ' aktualisiert');
  } catch { if (btn) { btn.disabled = false; btn.textContent = 'Aktualisieren'; } }
}

async function toggleMod(m) {
  try { cur = await call('mods:toggle', { id: cur.id, file: m.file }); await load(); } catch {}
}

// CurseForge-Dateiliste im Browser öffnen (gefiltert auf Version und Loader der Instanz)
async function openCfFiles(m) {
  if (!m.cf) return;
  const instance = cur;
  try {
    const how = await call('cf:openFiles', { projectId: m.cf.projectId, mc: instance.mc, loader: instance.loader }, true);
    toast(how === 'files' ? 'CurseForge-Dateien im Browser geöffnet. Neue Datei laden, dann hier „Datei ersetzen …“.' : 'CurseForge-Seite im Browser geöffnet. Dort auf „Files“ klicken.');
  } catch {}
}
// Selbst geladene neue Datei an die Stelle der alten setzen (Rückgängig über den Verlauf)
async function replaceModFile(m) {
  const instance = cur;
  try {
    const res = await call('mods:replaceFile', { id: instance.id, file: m.file });
    if (!res) return;
    await load(instance.id);
    if (res.same) toast('Das ist schon genau diese Datei');
    else if (res.warnings.length) toast('Ersetzt. Achtung: ' + res.warnings.join(' · '), true);
    else toast(m.title + ': Datei ersetzt');
  } catch {}
}

async function removeMod(m) {
  const instance = cur;
  if (!(await ask({ title: 'Entfernen', text: `„${m.title}“ aus „${instance.name}“ entfernen?`, okText: 'Entfernen', danger: true }))) return;
  try { await call('mods:remove', { id: instance.id, file: m.file }); await load(cur?.id); toast(m.title + ' entfernt'); } catch {}
}
