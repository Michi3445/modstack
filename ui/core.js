const $ = (s, r = document) => r.querySelector(s);
// window.api kommt aus preload.js und ist schon als globales "api" da
let insts = [], cur = null, tab = 'mods', busy = 0, allVersions = null, modFilter = '';
const LCOL = { fabric: 'var(--fabric)', forge: 'var(--forge)', neoforge: 'var(--neoforge)', quilt: 'var(--quilt)' };
const LNAME = { fabric: 'Fabric', forge: 'Forge', neoforge: 'NeoForge', quilt: 'Quilt' };

// ---------- Status / Toasts ----------
const loadingTasks = new Set();
const loadingBar = $('#prog');
let loadingTimer, stopSearchLoading;

function drawLoadingProgress(percent) {
  loadingBar.classList.toggle('ind', percent == null);
  loadingBar.firstElementChild.style.width = percent == null ? '' : percent + '%';
  if (percent == null) loadingBar.removeAttribute('aria-valuenow');
  else loadingBar.setAttribute('aria-valuenow', Math.round(percent));
}

function beginLoading() {
  const task = {};
  if (!loadingTasks.size) {
    drawLoadingProgress();
    loadingTimer = setTimeout(() => { loadingBar.hidden = false; }, 150);
  }
  loadingTasks.add(task);
  return () => {
    if (!loadingTasks.delete(task) || loadingTasks.size) return;
    clearTimeout(loadingTimer);
    loadingBar.hidden = true;
  };
}

async function withLoading(fn) {
  const done = beginLoading();
  try { return await fn(); } finally { done(); }
}

function cancelSearchLoading() {
  stopSearchLoading?.();
  stopSearchLoading = undefined;
}

async function searchModrinth(query) {
  const done = beginLoading();
  stopSearchLoading?.();
  stopSearchLoading = done;
  try { return await api.invoke('mr:search', query); }
  finally {
    if (stopSearchLoading === done) stopSearchLoading = undefined;
    done();
  }
}

function setBar(msg, err) {
  $('#barMsg').textContent = msg; $('#bar').className = err ? 'err' : '';
  if (!busy) return;
  const count = /(\d+)\s*(?:\/|von)\s*(\d+)/.exec(msg || '');
  drawLoadingProgress(!err && count && Number(count[2]) > 0 ? Math.min(100, 100 * count[1] / count[2]) : undefined);
}
// Meldungen liegen immer ganz oben und bleiben anklickbar, auch wenn ein Dialog offen ist:
// dafür wandert die Liste in den obersten offenen Dialog und danach zurück.
const toastBox = $('#toasts');
const openDialogs = [];
function placeToasts() {
  const host = openDialogs.filter((d) => d.open && d.isConnected).pop() || document.body;
  if (toastBox.parentElement !== host || !toastBox.isConnected) host.append(toastBox);
  const shown = toastBox.matches(':popover-open');
  if (toastBox.childElementCount && !shown) toastBox.showPopover();
  else if (!toastBox.childElementCount && shown) toastBox.hidePopover();
}
for (const type of ['toggle', 'close']) document.addEventListener(type, (e) => {
  if (e.target.nodeName !== 'DIALOG') return;
  const at = openDialogs.indexOf(e.target);
  if (at >= 0) openDialogs.splice(at, 1);
  if (e.target.open) openDialogs.push(e.target);
  placeToasts();
}, true);
function dropToast(t) { t.remove(); placeToasts(); }

// err: true = Fehler (bleibt stehen), 'hint' = kurzer Hinweis, der von selbst verschwindet
function toast(msg, err, action) {
  if (err === true) { showError(msg, action); return; }
  const t = document.createElement('div'); t.className = 'toast' + (err ? ' err' : ''); t.textContent = msg;
  toastBox.append(t); placeToasts(); setTimeout(() => dropToast(t), err ? 7000 : 3500);
}

// Fehler: was ist passiert, was kann man tun. Bleibt, bis man es schließt.
let appVersion = '';
api.invoke('app:version').then((v) => { appVersion = v; }).catch(() => {});
function showError(message, action) {
  const raw = String(message || '');
  for (const old of toastBox.querySelectorAll('.error-card')) if (old.dataset.raw === raw) old.remove();
  const cards = toastBox.querySelectorAll('.error-card');
  if (cards.length >= 3) cards[0].remove();
  const help = explainError(raw);
  const report = errorReport({ message: raw, action, version: appVersion, instance: view === 'inst' ? cur : null });
  const card = document.createElement('div'); card.className = 'toast err error-card'; card.dataset.raw = raw; card.setAttribute('role', 'alert');
  const button = (label, fn) => Object.assign(document.createElement('button'), { type: 'button', className: 'ghost sm', textContent: label, onclick: fn });
  const copy = button('Fehler kopieren', () => navigator.clipboard.writeText(report).then(() => {
    copy.textContent = 'Kopiert'; setTimeout(() => { copy.textContent = 'Fehler kopieren'; }, 2000);
  }).catch(() => {}));
  const row = document.createElement('div'); row.className = 'error-acts';
  row.append(copy, button('Schließen', () => dropToast(card)));
  card.append(Object.assign(document.createElement('b'), { textContent: help.title }), Object.assign(document.createElement('p'), { textContent: help.text }), row);
  toastBox.append(card); placeToasts();
}
api.onStatus((m) => setBar(m));

function errText(e) { return String(e && e.message || e).replace(/^Error invoking remote method '[^']+': (Error: )?/, ''); }
async function call(ch, data, quiet) {
  try {
    const invoke = () => api.invoke(ch, data);
    return await (quiet || busy ? invoke() : withLoading(invoke));
  }
  catch (e) { const m = errText(e); setBar(explainError(m).title, true); if (!quiet) toast(m, true, ch); throw e; }
}
// Laufende Aufgaben (für die Anzeige beim Lade-Ring in der linken Leiste)
const activeWork = [];
async function work(label, fn) {
  const done = beginLoading();
  const job = { label: String(label || '').replace(/\s*(\.\.\.|…)\s*$/, ''), at: Date.now() };
  activeWork.push(job);
  busy++; setBar(label);
  try { return await fn(); } finally {
    activeWork.splice(activeWork.indexOf(job), 1);
    busy--;
    if (!busy) { drawLoadingProgress(); queueMicrotask(sendPendingSync); }
    done();
    refreshMenus();
  }
}

// ---------- Dialoge ----------
function ask({ title, text, input, okText = 'OK', danger }) {
  return new Promise((res) => {
    const d = $('#askDlg');
    $('#askTitle').textContent = title; $('#askText').textContent = text || '';
    const inp = $('#askInput'); inp.style.display = input !== undefined ? '' : 'none'; inp.value = input || '';
    const yes = $('#askYes'); yes.textContent = okText; yes.className = danger ? 'danger' : 'primary';
    const done = (v) => { d.close(); res(v); };
    yes.onclick = () => done(input !== undefined ? inp.value : true);
    $('#askNo').onclick = () => done(null);
    inp.onkeydown = (e) => { if (e.key === 'Enter') yes.click(); };
    d.oncancel = () => res(null);
    d.showModal(); if (input !== undefined) { inp.focus(); inp.select(); } else yes.focus();
  });
}

// ---------- Menues ----------
const MENUS = [
  ['Datei', () => [
    { l: 'Neue Instanz ...', k: 'Strg+N', a: newInstance },
    { l: 'Einstellungen ...', k: 'Strg+,', a: openSettings },
    { l: 'Code importieren (Modstack / CurseForge) ...', k: 'Strg+I', a: () => openCf() },
    { l: 'Datei importieren (.mrpack / .zip) ...', a: () => cfRun('cf:importZip') },
    '-',
    { l: 'Modpacks entdecken', k: 'Strg+M', a: showPacks },
    '-',
    { l: 'Instanzen-Ordner öffnen', a: () => call('app:openRoot') },
    '-',
    { l: 'Beenden', k: 'Alt+F4', a: () => call('app:quit') },
  ]],
  ['Instanz', () => instItems(cur)],
  ['Mods', () => [
    { l: 'Installiert', k: 'Strg+1', d: !cur, a: () => setTab('mods') },
    { l: 'Mods suchen', k: 'Strg+2', d: !cur, a: () => setTab('search-mod') },
    { l: 'Ressourcenpakete suchen', k: 'Strg+3', d: !cur, a: () => setTab('search-resourcepack') },
    { l: 'Shader suchen', k: 'Strg+4', d: !cur, a: () => setTab('search-shader') },
    '-',
    { l: 'Updates prüfen', k: 'Strg+U', d: !cur || busy, a: checkUpdates },
    { l: 'Alle aktualisieren', d: !cur || busy, a: updateAll },
    { l: 'Konflikte prüfen', d: !cur || busy, a: checkConflicts },
    '-',
    { l: 'Dateien hinzufügen: per Drag & Drop', d: true },
  ]],
  ['Ansicht', () => [
    { l: 'Start', k: 'Strg+H', a: () => setView('home') },
    { l: 'Instanzen', k: 'Strg+L', a: () => setView('inst') },
    { l: 'Modpacks', k: 'Strg+M', a: showPacks },
    '-',
    { l: 'Neu laden', k: 'F5', a: () => load() },
    '-',
    { l: 'Vergrößern', k: 'Strg++', a: () => call('win:zoom', 0.5) },
    { l: 'Verkleinern', k: 'Strg+-', a: () => call('win:zoom', -0.5) },
    { l: 'Originalgröße', k: 'Strg+0', a: () => call('win:zoom', 0) },
    '-',
    { l: 'Vollbild', k: 'F11', a: () => call('win:fullscreen') },
    { l: 'Entwicklertools', k: 'Strg+Umschalt+I', a: () => call('win:devtools') },
  ]],
  ['Hilfe', () => [
    { l: 'Patchnotes', a: () => showPatchNotes() },
    { l: 'Modrinth öffnen', a: () => call('app:openUrl', 'https://modrinth.com/mods') },
    { l: 'CurseForge öffnen', a: () => call('app:openUrl', 'https://www.curseforge.com/minecraft') },
    '-',
    { l: 'Über Modstack', a: about },
  ]],
];

// Menüeinträge, die lokale Erweiterungen hinzufügen (Funktionen, die ein Item für die Instanz liefern)
const extraInstItems = [];
function instItems(i) {
  const n = !i;
  return [
    { l: 'Spielen', k: 'Strg+Enter', d: n || busy, a: () => play(i) },
    '-',
    { l: 'Umbenennen ...', k: 'F2', d: n, a: () => renameInst(i) },
    { l: 'Ordner öffnen', k: 'Strg+O', d: n, a: () => call('instances:openFolder', i.id) },
    { l: 'Teilen ...', d: n, a: () => openShare(i) },
    { l: 'Server-Paket erstellen ...', d: n || busy, a: () => makeServerPack(i) },
    ...extraInstItems.map((f) => f(i)),
    { l: 'Bild ändern ...', d: n, a: () => openIconPicker(i) },
    { l: 'Duplizieren', d: n || busy, a: () => duplicateInst(i) },
    { l: 'Einstellungen', d: n, a: () => openPackSettings(i) },
    '-',
    { l: 'Löschen ...', k: 'Entf', d: n || busy, danger: true, a: () => deleteInst(i) },
  ];
}

const ctx = $('#ctx');
let openTop = null;
function fillMenu(el, items) {
  el.innerHTML = '';
  for (const it of items) {
    if (it === '-') { el.insertAdjacentHTML('beforeend', '<div class="msep"></div>'); continue; }
    const d = document.createElement('div');
    d.className = 'mi' + (it.d ? ' dis' : '') + (it.danger ? ' danger' : '');
    d.innerHTML = '<span></span><span class="k"></span>';
    d.firstChild.textContent = it.l; d.lastChild.textContent = it.k || '';
    d.onclick = (e) => { e.stopPropagation(); if (it.d) return; closeMenus(); it.a && it.a(); };
    el.appendChild(d);
  }
}
function showAt(items, x, y) {
  fillMenu(ctx, items); ctx.classList.add('show');
  const r = ctx.getBoundingClientRect();
  ctx.style.left = Math.min(x, innerWidth - r.width - 6) + 'px';
  ctx.style.top = Math.min(y, innerHeight - r.height - 6) + 'px';
}
function closeMenus() { ctx.classList.remove('show'); document.querySelectorAll('.mtop').forEach((m) => m.classList.remove('open')); openTop = null; }
function openTopMenu(el, idx) {
  closeMenus(); openTop = el; el.classList.add('open');
  const r = el.getBoundingClientRect(); showAt(MENUS[idx][1](), r.left, r.bottom + 2);
}
MENUS.forEach(([name], idx) => {
  const m = document.createElement('div'); m.className = 'mtop'; m.innerHTML = '<span></span>'; m.firstChild.textContent = name;
  m.onmousedown = (e) => { e.stopPropagation(); openTop === m ? closeMenus() : openTopMenu(m, idx); };
  m.onmouseenter = () => { if (openTop && openTop !== m) openTopMenu(m, idx); };
  $('#menubar').appendChild(m);
});
document.addEventListener('mousedown', (e) => { if (!ctx.contains(e.target)) closeMenus(); });
window.addEventListener('blur', closeMenus);
function refreshMenus() { /* Menues werden beim Oeffnen frisch gebaut */ }

// ---------- Tastenkuerzel ----------
document.addEventListener('keydown', (e) => {
  if (e.key === 'Escape') { closeMenus(); return; }
  if (document.querySelector('dialog[open]')) return;
  const typing = /INPUT|TEXTAREA|SELECT/.test(document.activeElement.tagName);
  const c = e.ctrlKey;
  const k = e.key.toLowerCase();
  let h = null;
  if (c && k === 'n') h = newInstance;
  else if (c && k === 'i' && !e.shiftKey) h = () => openCf();
  else if (c && e.shiftKey && k === 'i') h = () => call('win:devtools');
  else if (c && k === 'u' && cur) h = checkUpdates;
  else if (c && k === 'o' && cur) h = () => call('instances:openFolder', cur.id);
  else if (c && e.key === 'Enter' && cur) h = () => play(cur);
  else if (c && k === 'm') h = showPacks;
  else if (c && k === 'h') h = () => setView('home');
  else if (c && k === 'l') h = () => setView('inst');
  else if (c && e.key === ',') h = openSettings;
  else if (c && k === '1' && cur) h = () => setTab('mods');
  else if (c && k === '2' && cur) h = () => setTab('search-mod');
  else if (c && k === '3' && cur) h = () => setTab('search-resourcepack');
  else if (c && k === '4' && cur) h = () => setTab('search-shader');
  else if (c && (e.key === '+' || e.key === '=')) h = () => call('win:zoom', 0.5);
  else if (c && e.key === '-') h = () => call('win:zoom', -0.5);
  else if (c && k === '0') h = () => call('win:zoom', 0);
  else if (e.key === 'F5') h = () => load();
  else if (e.key === 'F11') h = () => call('win:fullscreen');
  else if (e.key === 'F2' && cur && !typing) h = () => renameInst(cur);
  else if (e.key === 'Delete' && cur && !typing && !busy) h = () => deleteInst(cur);
  else if (!typing && cur && (e.key === 'ArrowDown' || e.key === 'ArrowUp')) {
    const vis = filteredInsts(); const i = vis.findIndex((x) => x.id === cur.id);
    const n = vis[i + (e.key === 'ArrowDown' ? 1 : -1)]; if (n) h = () => select(n);
  }
  if (h) { e.preventDefault(); h(); }
});

// Hinweis für leere Listen: Überschrift, kurze Erklärung und Knöpfe, die direkt weiterhelfen.
// buttons: [[Beschriftung, Aktion, hervorgehoben?], ...]
function emptyState(title, text, buttons = []) {
  const box = document.createElement('div'); box.className = 'empty';
  if (title) { const h = document.createElement('h2'); h.textContent = title; box.append(h); }
  if (text) { const p = document.createElement('div'); p.textContent = text; box.append(p); }
  if (buttons.length) {
    const acts = document.createElement('div'); acts.className = 'acts';
    for (const [label, action, primary] of buttons) {
      const b = document.createElement('button');
      Object.assign(b, { type: 'button', className: primary ? 'primary' : 'ghost', textContent: label });
      b.onclick = action; acts.append(b);
    }
    box.append(acts);
  }
  return box;
}
