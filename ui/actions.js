// ---------- Aktionen ----------
// ---------- Updates ----------
let upd = {}, lastNotified = -1, checkTimer = null, lastCheck = null;
let modUpdateChecking = false, checkingInstance;
const updOf = (id) => upd[id] || [];
const updTotal = () => Object.values(upd).reduce((s, a) => s + a.length, 0);

function syncUpdateSearchButtons() {
  for (const [button, searching, blocked] of [
    [$('#appUpdateCheck'), appUpdateChecking],
    [$('#allModUpdateCheck'), modUpdateChecking],
    [$('#chk'), Boolean(cur && checkingInstance === cur.id), !!busy],
  ]) {
    if (!button) continue;
    button.classList.add('update-search');
    button.disabled = searching || Boolean(blocked);
    button.setAttribute('aria-busy', String(searching));
  }
}
function refreshUpdBadges() {
  const n = updTotal();
  const ri = document.querySelector('.ri[data-v="inst"]');
  let bd = ri.querySelector('.rbadge');
  if (n && S.showBadges !== false) { if (!bd) { bd = document.createElement('i'); bd.className = 'rbadge'; ri.appendChild(bd); } bd.textContent = n > 99 ? '99+' : n; }
  else if (bd) bd.remove();
  renderList(); renderHead();
  if (view === 'inst' && cur && tab === 'mods') renderMods();
  if (view === 'home') { const hu = $('#hUpd'); if (hu) fillHomeUpd(hu); }
}
async function autoCheck(manual) {
  if (modUpdateChecking || (busy && !manual)) return;
  modUpdateChecking = true;
  syncUpdateSearchButtons();
  try { await runModUpdateCheck(manual); }
  finally {
    modUpdateChecking = false;
    if ($('#setDlg').open && setSec === 'updates') renderSettingsBody();
  }
}

async function runModUpdateCheck(manual) {
  try { upd = await call('mr:checkAll', undefined, !manual); } catch { return; }
  lastCheck = new Date();
  const n = updTotal();
  refreshUpdBadges();
  if (S.autoUpdate && n && !manual) {
    for (const [id, list] of Object.entries(upd)) {
      if (!list.length) continue;
      try { await work('Aktualisiere automatisch ...', () => call('mr:updateAll', id)); } catch {}
    }
    toast(n + ' Update(s) automatisch installiert');
    upd = await call('mr:checkAll', undefined, true).catch(() => ({})); await load(); refreshUpdBadges();
    return;
  }
  if (n && n !== lastNotified) {
    lastNotified = n;
    const ni = Object.keys(upd).filter((k) => upd[k].length).length;
    toast(`${n} Update${n > 1 ? 's' : ''} verfügbar in ${ni} Instanz${ni > 1 ? 'en' : ''}`);
    if (S.notify !== false && document.hidden !== false && window.Notification) { try { new Notification('Modstack', { body: `${n} Mod-Update${n > 1 ? 's' : ''} verfügbar` }); } catch {} }
  } else if (manual) toast(n ? n + ' Update(s) verfügbar' : 'Alles aktuell');
}

let appUpdateInfo, appUpdateChecking = false, startupInteracted = false;
for (const type of ['pointerdown', 'keydown']) window.addEventListener(type, () => { startupInteracted = true; }, { once: true, capture: true });
const startupIdle = () => !startupInteracted && !busy && !document.querySelector('dialog[open]');
async function checkAppUpdate(manual, startup = false) {
  if (appUpdateChecking) return;
  appUpdateChecking = true;
  syncUpdateSearchButtons();
  const done = manual ? beginLoading() : undefined;
  try {
    const previous = appUpdateInfo?.version;
    const wasPrepared = appUpdateInfo?.prepared;
    appUpdateInfo = await api.invoke('appUpdate:check');
    if (appUpdateInfo.version && !appUpdateInfo.prepared && S.autoAppUpdate !== false) {
      appUpdateInfo = await api.invoke('appUpdate:prepare');
    }
    if (startup && appUpdateInfo.prepared && S.autoAppUpdate !== false && startupIdle()) {
      const active = await api.invoke('playtime:active').catch(() => null);
      if (active && !active.length && startupIdle()) {
        await api.invoke('appUpdate:install');
        return;
      }
    }
    if (appUpdateInfo.prepared && (manual || !wasPrepared)) {
      toast('Modstack ' + appUpdateInfo.version + ' wird beim Beenden installiert.');
    } else if (appUpdateInfo.version && (manual || appUpdateInfo.version !== previous)) {
      toast('Modstack ' + appUpdateInfo.version + ' ist verfügbar. Öffne Optionen → Updates.');
    } else if (manual) {
      toast(appUpdateInfo.supported ? 'Modstack ist aktuell.' : 'App-Updates sind im portablen Windows-Build verfügbar.');
    }
  } catch (err) {
    if (manual) toast(errText(err), true);
  } finally {
    done?.();
    appUpdateChecking = false;
    if ($('#setDlg').open && setSec === 'updates') renderSettingsBody();
  }
}

async function installAppUpdate() {
  if (!appUpdateInfo?.version || busy) return;
  const confirmed = await ask({
    title: 'Modstack aktualisieren?',
    text: appUpdateInfo.prepared ? `Modstack startet mit Version ${appUpdateInfo.version} neu.` : `Version ${appUpdateInfo.version} wird heruntergeladen. Danach startet Modstack neu.`,
    okText: appUpdateInfo.prepared ? 'Neu starten' : 'Herunterladen und neu starten',
  });
  if (!confirmed || busy) return;
  try { await work('Lade App-Update …', () => call('appUpdate:install')); }
  catch {}
}
function scheduleChecks() {
  if (checkTimer) clearInterval(checkTimer);
  const h = S.checkEvery ?? 6;
  if (S.autoCheck !== false && h > 0) checkTimer = setInterval(() => autoCheck(false), h * 3600000);
}
function fillHomeUpd(el) {
  const n = updTotal();
  if (!n) { el.innerHTML = ''; return; }
  const ids = Object.keys(upd).filter((k) => upd[k].length);
  el.innerHTML = `<div class="homeupd"><span class="hu-dot"></span><b>${n} Update${n > 1 ? 's' : ''} verfügbar</b><span>in ${ids.map((id) => (insts.find((i) => i.id === id) || { name: id }).name).slice(0, 2).join(', ')}${ids.length > 2 ? ' …' : ''}</span><button class="ghost sm" id="huGo">Anzeigen</button></div>`;
  $('#huGo').onclick = () => { const i = insts.find((x) => x.id === ids[0]); if (i) { kindFilter = 'upd'; tab = 'mods'; select(i); } };
}

async function checkUpdates() {
  if (!cur || busy) return;
  const id = cur.id;
  let res;
  checkingInstance = id;
  syncUpdateSearchButtons();
  try { res = await work('Prüfe Updates ...', () => call('mr:checkUpdates', id)); }
  catch { return; }
  finally { checkingInstance = undefined; syncUpdateSearchButtons(); }
  upd[id] = res;
  await load().catch(() => {}); // neu mit Modrinth verknuepfte Mods anzeigen
  const inst = insts.find((i) => i.id === id);
  const cfOnly = inst ? inst.mods.filter((m) => m.cf && !m.projectId).length : 0;
  const note = cfOnly ? ` · ${cfOnly} CurseForge-Mod${cfOnly > 1 ? 's' : ''} ohne Update-Prüfung` : '';
  setBar(res.length + ' Update(s) verfügbar' + note); toast((res.length ? res.length + ' Update(s) verfügbar' : 'Alles aktuell') + note);
  refreshUpdBadges();
}
async function updateAll() {
  if (!cur || busy) return;
  try { await work('Aktualisiere ...', async () => { cur = await call('mr:updateAll', cur.id); }); upd[cur.id] = []; await load(); refreshUpdBadges(); toast('Aktualisiert'); } catch {}
}
async function checkConflicts() {
  if (!cur || busy) return;
  let res;
  try { res = await work('Prüfe Konflikte ...', () => call('mr:checkConflicts', cur.id)); } catch { return; }
  setBar('Bereit');
  if (!res.length) { toast('Keine bekannten Konflikte gefunden'); return; }
  ask({ title: res.length + ' Hinweis(e) gefunden', text: res.join('\n'), okText: 'OK' });
}
async function duplicateInst(i) {
  if (!i || busy) return;
  try { const c = await work('Kopiere Instanz ...', () => call('instances:duplicate', i.id)); setBar('Bereit'); await load(c.id); toast('Kopie „' + c.name + '“ erstellt'); } catch {}
}
async function play(i) {
  if (!i || busy) return;
  if (!(await readyToStart())) return;
  if (i.sync && !(await packReadyToPlay(i))) return;
  i = insts.find((x) => x.id === i.id) || i;
  const b = $('#playBtn'); b.innerHTML = '<span class="spin"></span> Bereite vor ...';
  const started = Date.now();
  try {
    let how;
    await work('Bereite ' + i.name + ' vor ...', async () => { how = await api.invoke('play', i.id); });
    playStarts.set(i.id, started); watchForCrash(i.id, started);
    S = await call('settings:set', { last: i.id, recent: [i.id, ...(S.recent || []).filter((x) => x !== i.id)].slice(0, 6) }); if (view === 'home') renderHome(); if (how === 'direct') toast('Minecraft startet …'); else showLauncherGuide(i);
  } catch (error) {
    const message = errText(error);
    setBar(explainError(message).title, true);
    // Sofort abgestürzt: lieber die Ursache zeigen als eine allgemeine Fehlermeldung
    playStarts.set(i.id, started);
    if (!/sofort beendet/.test(message) || !(await checkCrashAfterPlay(i.id))) toast(message, true, 'play');
  } finally { b.textContent = '▶ Spielen'; b.disabled = false; }
}
async function renameInst(i) {
  const n = await ask({ title: 'Instanz umbenennen', input: i.name, okText: 'Umbenennen' });
  if (!n || !n.trim() || n.trim() === i.name) return;
  await call('instances:rename', { id: i.id, name: n }); await load(i.id);
}
async function deleteInst(i) {
  if (!(await ask({ title: 'Instanz löschen', text: `„${i.name}“ mit allen Mods, Welten und Einstellungen endgültig löschen?`, okText: 'Löschen', danger: true }))) return;
  await call('instances:delete', i.id); if (cur && cur.id === i.id) cur = null; await load(); toast('Instanz gelöscht');
}
function about() {
  call('app:version').then((v) => ask({ title: 'Über Modstack', text: `Version ${v}. Minecraft-Mods von Modrinth installieren, CurseForge-Profile importieren und über den offiziellen Launcher spielen.`, okText: 'Schließen' }));
}
window.addEventListener('focus', () => { if (view === 'inst' && cur) checkInstanceCrash(cur); });
window.addEventListener('focus', () => { if (view === 'inst' && cur) refreshFolderMods(cur); });
setInterval(() => { if (view === 'inst' && tab === 'mods' && !document.hidden) refreshFolderMods(cur); }, 6000);

// ---------- Neue Instanz ----------
const recommendedMinecraftVersions = {
  fabric: ['1.21.1', '1.21.11', '1.20.1', '26.3'],
  forge: ['1.20.1', '1.19.2', '1.21.1', '26.3'],
  neoforge: ['1.21.1', '1.21.11', '26.3'],
  quilt: ['1.20.1', '1.21.1', '1.21.11', '26.3'],
};
const newMinecraftSelect = $('#nMc');
let pickedMinecraftVersion = false;
let loaderSupport = null; // aus den offiziellen Loader-Listen, null = unbekannt (dann nichts sperren)
newMinecraftSelect.onchange = () => { pickedMinecraftVersion = true; updateLoaderChoice(); };
const loaderButtons = [...document.querySelectorAll('#nLoader div')];
function selectLoader(d) { loaderButtons.forEach((x) => x.classList.toggle('on', x === d)); }

// Loader ausgrauen, die es für die gewählte Minecraft-Version nicht gibt
function markLoaders() {
  const mc = newMinecraftSelect.value;
  const missing = [];
  for (const d of loaderButtons) {
    const no = loaderSupports(loaderSupport, d.dataset.v, mc) === false;
    d.classList.toggle('off', no);
    d.title = no ? LNAME[d.dataset.v] + ' ist für Minecraft ' + mc + ' nicht verfügbar' : '';
    if (no) missing.push(LNAME[d.dataset.v]);
  }
  const none = missing.length === loaderButtons.length;
  $('#nOk').disabled = none;
  $('#nLoaderHint').textContent = none ? 'Für Minecraft ' + mc + ' gibt es keinen dieser Loader. Bitte eine andere Version wählen.'
    : missing.length ? 'Für Minecraft ' + mc + ' nicht verfügbar: ' + missing.join(', ') : '';
  return !none;
}
function updateLoaderChoice() {
  if (!markLoaders() || !$('#nLoader .on').classList.contains('off')) return;
  selectLoader(loaderButtons.find((d) => !d.classList.contains('off')));
  fillVersions();
  markLoaders();
}

async function newInstance() {
  if (document.querySelector('dialog[open]')) return;
  try {
    await work('Lade Versionen ...', async () => {
      const [versions, support] = await Promise.all([allVersions || call('mc:versions'), call('mc:loaders', undefined, true).catch(() => null)]);
      allVersions = versions; loaderSupport = support;
    });
    setBar('Bereit');
  } catch { return; }
  pickedMinecraftVersion = false;
  fillVersions(); updateLoaderChoice(); $('#dlg').showModal(); $('#nName').focus();
}
function versionGroups(vs) {
  const g = new Map();
  for (const v of vs) { const p = v.split('.'); const k = p[0] === '1' ? '1.' + p[1] : p[0] + '.x'; if (!g.has(k)) g.set(k, []); g.get(k).push(v); }
  return [...g].map(([k, l]) => `<optgroup label="Minecraft ${k}">${l.map((v) => `<option>${v}</option>`).join('')}</optgroup>`).join('');
}
function fillVersions() {
  const loader = $('#nLoader .on').dataset.v;
  const previous = newMinecraftSelect.value;
  const available = new Set(allVersions);
  const pinned = recommendedMinecraftVersions[loader].filter((version) => available.has(version));
  newMinecraftSelect.__fs?.close();
  newMinecraftSelect.innerHTML = versionGroups(allVersions.filter((version) => !pinned.includes(version)));
  if (pinned.length) {
    const group = document.createElement('optgroup');
    group.label = 'Empfohlen für ' + LNAME[loader];
    group.dataset.pinned = '';
    group.append(...pinned.map((version) => new Option(version, version)));
    newMinecraftSelect.prepend(group);
  }
  newMinecraftSelect.value = pickedMinecraftVersion && available.has(previous) ? previous : (pinned[0] || allVersions[0] || '');
  fancySelect(newMinecraftSelect);
}
loaderButtons.forEach((d) => d.onclick = () => {
  if (d.classList.contains('on') || d.classList.contains('off')) return;
  selectLoader(d);
  fillVersions();
  updateLoaderChoice();
});
$('#nCancel').onclick = () => $('#dlg').close();
$('#nName').onkeydown = (e) => { if (e.key === 'Enter') $('#nOk').click(); };
$('#nOk').onclick = async () => {
  const name = $('#nName').value.trim();
  if (!name) { $('#nName').focus(); return; }
  const on = $('#nLoader .on');
  if (on.classList.contains('off') || $('#nOk').disabled) return;
  const loader = on.dataset.v;
  const inst = await call('instances:create', { name, mc: $('#nMc').value, loader });
  $('#dlg').close(); $('#nName').value = '';
  tab = 'search-mod'; await load(inst.id); toast('Instanz „' + name + '“ erstellt');
};
$('#newBtn').onclick = newInstance;

// ---------- CurseForge ----------
function openCf() { if (busy || document.querySelector('dialog[open]')) return; $('#cfDlg').showModal(); $('#cfCode').focus(); }
$('#cfBtn').onclick = () => openCf();
$('#cfCancel').onclick = () => $('#cfDlg').close();
async function cfRun(ch, data) {
  $('#cfDlg').close();
  const b = $('#cfBtn'); b.disabled = true; b.innerHTML = '<span class="spin"></span> Importiere ...';
  try {
    const inst = await work('Importiere Profil ...', () => call(ch, data));
    if (inst) { tab = 'mods'; await load(inst.id); toast('„' + inst.name + '“ importiert'); }
  } catch {} finally { b.disabled = false; b.textContent = 'Importieren (Code, Datei, Freunde)'; }
}
$('#cfOk').onclick = () => { const c = $('#cfCode').value.trim().replace(/\s+/g, ''); if (!c) { $('#cfCode').focus(); return; } $('#cfCode').value = ''; cfRun(/^MS1-/i.test(c) ? 'share:importCode' : 'cf:importCode', c.replace(/^ms1-/i, 'MS1-')); };
$('#cfCode').onkeydown = (e) => { if (e.key === 'Enter') $('#cfOk').click(); };
// Sofort zeigen, welcher Code erkannt wurde
$('#cfCode').oninput = () => {
  const c = $('#cfCode').value.trim(), hint = $('#cfHint');
  hint.className = '';
  if (!c) hint.textContent = '';
  else if (/^ms1-[A-Za-z0-9_-]{10,}/i.test(c.replace(/\s+/g, ''))) { hint.textContent = '✓ Modstack-Code erkannt'; hint.className = 'ok'; }
  else if (/^[A-Za-z0-9_-]{4,32}$/.test(c.replace(/\s+/g, ''))) { hint.textContent = '✓ Sieht aus wie ein CurseForge-Code'; hint.className = 'ok'; }
  else { hint.textContent = 'Das sieht nicht wie ein Code aus. Ein Modstack-Code beginnt mit MS1-.'; hint.className = 'warn'; }
};
$('#cfFriends').onclick = () => { $('#cfDlg').close(); setView('friends'); };
$('#cfZip').onclick = () => cfRun('cf:importZip');

$('#folderBtn').onclick = () => call('instances:openFolder', cur.id);
$('#shareBtn').onclick = () => openShare(cur);
$('#playBtn').onclick = () => play(cur);
document.addEventListener('contextmenu', (e) => { if (!/INPUT|TEXTAREA/.test(e.target.tagName)) e.preventDefault(); });
// Drag & Drop überall im Fenster: Mod-Dateien in die offene Instanz, Modpacks als neue Instanz
const hasFiles = (e) => [...(e.dataTransfer?.types || [])].includes('Files');
const dropBlocked = () => !!document.querySelector('dialog[open]');
let dragDepth = 0;
function setFileDrag(on) {
  document.body.dataset.drop = cur && view === 'inst' ? 'Loslassen: zu „' + cur.name + '“ hinzufügen oder Modpack importieren' : 'Loslassen: Modpack importieren';
  document.body.classList.toggle('file-drag', on);
  $('#drop')?.classList.toggle('over', on);
}
document.addEventListener('dragenter', (e) => { if (hasFiles(e) && !dropBlocked() && ++dragDepth === 1) setFileDrag(true); });
document.addEventListener('dragleave', () => { if (dragDepth && --dragDepth === 0) setFileDrag(false); });
document.addEventListener('dragover', (e) => e.preventDefault());
document.addEventListener('drop', (e) => {
  e.preventDefault();
  dragDepth = 0; setFileDrag(false);
  if (hasFiles(e) && !dropBlocked()) dropFiles(e.dataTransfer.files);
});
async function dropFiles(fileList) {
  const paths = [...fileList].map((f) => api.pathForFile(f)).filter(Boolean);
  if (!paths.length) return;
  const pngs = paths.filter((p) => /\.png$/i.test(p));
  if (pngs.length) { await dropSkins(pngs); if (pngs.length === paths.length) return; }
  let items;
  try { items = await call('files:classify', paths, true); } catch { return; }
  const packs = items.filter((i) => i.kind === 'pack'), files = items.filter((i) => i.kind === 'file');
  if (!packs.length && !files.length) { toast('Nur .jar-, .zip-, .mrpack- und Skin-.png-Dateien werden unterstützt', 'hint'); return; }
  if (files.length && (!cur || view !== 'inst')) toast('Öffne zuerst eine Instanz, um Mods hinzuzufügen', 'hint');
  else if (files.length) {
    try {
      let res;
      await work('Füge Dateien hinzu ...', async () => { res = await call('mods:addFiles', { id: cur.id, paths: files.map((i) => i.path) }); cur = res.inst; });
      await load();
      if (res.warnings.length) toast('Achtung: ' + res.warnings.join(' · '), true);
      else toast(withAdded(res.count + ' Datei(en) hinzugefügt', res.added));
    } catch {}
  }
  for (const p of packs) await cfRun('files:importPack', p.path);
}

(async () => {
  // Einstellungen, Minecraft-Konto und Instanzliste gleichzeitig laden, dann sofort zeichnen
  const [settings, acc] = await Promise.all([
    call('settings:get', undefined, true).catch(() => ({})),
    call('mc:account', undefined, true).catch(() => null),
    prefetchInstances(),
  ]);
  S = settings || {}; account = acc;
  // Erster Start (noch keine Einstellungen): Ozean als Start-Thema
  if (!Object.keys(S).length) S = await call('settings:set', { ...THEMES[DEFAULT_THEME][1], glassStyle: 'classic', bgVer: Date.now() }, true).catch(() => S);
  applySettings();
  setupWindowLook();
  if (S.uiScale) call('win:zoomSet', S.uiScale, true).catch(() => {});
  markView(S.startView || 'home');
  await load();
  // Alles Weitere erst nach dem ersten Bild
  call('app:version', undefined, true).then((v) => { window.__ver = v; }).catch(() => {});
  await showPatchNotes(true);
  checkAppUpdate(false, true);
  startFriendNotifications();
  api.invoke('appUpdate:ready').then((error) => { if (error) toast('App-Update fehlgeschlagen. ' + error, true); }).catch(() => {});
  setInterval(() => checkAppUpdate(false), 2 * 3600000);
  if (S.autoCheck !== false) autoCheck(false);
  scheduleChecks();
})();
