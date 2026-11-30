const packSyncState = new Map();
const pendingSyncChanges = new Set();
let syncingStatus = false;
let publishingSync = false;

function autoSharePackChanges() {
  return S.packSyncAuto !== false;
}
function autoApplyPackUpdates() {
  return S.packSyncAutoApply !== false;
}
// Änderungstext lesbar machen (auch alte Form „Pack aktualisiert: +3 Dateien, 1 geändert, −0 Dateien“)
function niceSummary(text) {
  const m = /^Pack aktualisiert: \+(\d+) Dateien, (\d+) geändert, −(\d+) Dateien$/.exec(String(text || ''));
  if (!m) return String(text || '');
  const parts = [+m[1] && '+' + m[1] + ' neu', +m[2] && m[2] + ' aktualisiert', +m[3] && '−' + m[3] + ' entfernt'].filter(Boolean);
  return parts.length ? 'Geändert: ' + parts.join(', ') : 'Pack-Angaben geändert';
}
// Kurze Zeitangabe: „vor 5 Min.“
function agoText(at) {
  const s = Math.max(0, (Date.now() - at) / 1000);
  if (s < 60) return 'gerade eben';
  if (s < 3600) return 'vor ' + Math.floor(s / 60) + ' Min.';
  if (s < 86400) return 'vor ' + Math.floor(s / 3600) + ' Std.';
  if (s < 86400 * 30) return 'vor ' + Math.floor(s / 86400) + (s < 86400 * 2 ? ' Tag' : ' Tagen');
  return new Date(at).toLocaleDateString('de-DE');
}
// Auswahl mit mehreren Knöpfen (ask() kann nur Ja/Nein)
function chooseDialog({ title, text, choices }) {
  return new Promise((resolve) => {
    const dialog = document.createElement('dialog'); dialog.className = 'sync-dialog';
    const head = document.createElement('div'); head.className = 'dh'; head.textContent = title;
    const body = document.createElement('div'); body.className = 'db';
    const p = document.createElement('p'); p.className = 'sync-intro'; p.style.whiteSpace = 'pre-line'; p.textContent = text; body.append(p);
    const actions = document.createElement('div'); actions.className = 'df';
    let result = null;
    for (const choice of choices) {
      const b = document.createElement('button'); b.className = choice.cls || 'ghost'; b.textContent = choice.label;
      b.onclick = () => { result = choice.value; dialog.close(); };
      actions.append(b);
    }
    dialog.append(head, body, actions);
    dialog.onclose = () => { dialog.remove(); resolve(result); };
    document.body.append(dialog); dialog.showModal();
  });
}

function syncButton(label, action, primary = false) {
  const button = document.createElement('button');
  Object.assign(button, { type: 'button', className: primary ? 'primary sm' : 'ghost sm', textContent: label });
  button.onclick = async () => {
    button.disabled = true;
    try { await action(); } catch (error) { toast(errText(error), true); }
    finally { button.disabled = false; }
  };
  return button;
}

function syncDialog(title, picker, options, selected, confirmLabel, { intro = '', pickerLabel = 'Chat oder Mitglied', optionalLabel = 'Optionale Dateien', optionalHint = '' } = {}) {
  return new Promise((resolve) => {
    const dialog = document.createElement('dialog');
    dialog.className = 'sync-dialog';
    const head = document.createElement('div'); head.className = 'dh'; head.textContent = title;
    const body = document.createElement('div'); body.className = 'db';
    if (intro) { const p = document.createElement('p'); p.className = 'sync-intro'; p.textContent = intro; body.append(p); }
    let select;
    if (picker?.length) {
      const label = document.createElement('label'); label.textContent = pickerLabel;
      select = document.createElement('select');
      for (const item of picker) select.add(new Option(item.name, item.id));
      label.append(select); body.append(label);
    }
    if (options.length) {
      const legend = document.createElement('strong'); legend.textContent = optionalLabel; body.append(legend);
      if (optionalHint) { const h = document.createElement('small'); h.className = 'sync-hint'; h.textContent = optionalHint; body.append(h); }
      const list = document.createElement('div'); list.className = 'sync-choices';
      for (const item of options) {
        const label = document.createElement('label');
        const check = document.createElement('input');
        Object.assign(check, { type: 'checkbox', value: item.id, checked: selected.includes(item.id) });
        label.append(check, document.createTextNode(item.title));
        list.append(label);
      }
      body.append(list);
    }
    const actions = document.createElement('div'); actions.className = 'df';
    let choice;
    actions.append(syncButton('Abbrechen', () => dialog.close()), syncButton(confirmLabel, () => {
      choice = { pick: select?.value, optional: [...body.querySelectorAll('input:checked')].map((item) => item.value) };
      dialog.close();
    }, true));
    dialog.append(head, body, actions);
    dialog.onclose = () => { dialog.remove(); resolve(choice); };
    document.body.append(dialog);
    dialog.showModal();
    if (select) fancySelect(select);
  });
}

async function setupPackSync(instance) {
  const [friends, groups] = await Promise.all([api.invoke('friends:list'), api.invoke('friends:groups:list')]);
  const chats = [...friends.filter((friend) => friend.accepted), ...groups.filter((group) => group.state === 'member')];
  if (!chats.length) { toast('Füge zuerst Freunde hinzu oder tritt einer Gruppe bei.'); return; }
  const options = instance.mods.filter((m) => m.projectId && m.versionId && !m.disabled)
    .map((m) => ({ id: m.projectId, title: m.title || m.file }));
  const choice = await syncDialog('Zusammen spielen: „' + instance.name + '“', chats, options, [], 'Pack teilen', {
    intro: 'Alle in diesem Chat bekommen dieselben Mods. Jeder kann später Mods hinzufügen oder ändern, die anderen übernehmen es mit einem Klick.',
    pickerLabel: 'Mit wem willst du spielen?',
    optionalLabel: 'Freiwillige Mods (nicht Pflicht)',
    optionalHint: 'Hake Mods an, die jeder selbst an- oder abwählen darf, zum Beispiel Shader oder eine Minimap. Alles andere bekommen alle.',
  });
  if (!choice) return;
  await work('Teile das Pack …', () => api.invoke('friends:sync:create', { id: instance.id, chat: choice.pick, optional: choice.optional }));
  await load(instance.id);
  toast('Fertig! Dein Pack ist jetzt im Chat. Deine Freunde klicken dort auf „Beitreten“.');
}

// ---------- Übersicht: Name des Chats, Zustand, Unterschiede ----------
let chatNameCache = { at: 0, map: new Map() };
async function chatNames() {
  if (Date.now() - chatNameCache.at < 60000) return chatNameCache.map;
  const [friends, groups] = await Promise.allSettled([api.invoke('friends:list'), api.invoke('friends:groups:list')]);
  const map = new Map();
  for (const row of friends.value || []) map.set(row.id, row.name);
  for (const row of groups.value || []) map.set(row.id, row.name);
  chatNameCache = { at: Date.now(), map };
  return map;
}
const chatLabel = (id) => { const n = chatNameCache.map.get(id); return n ? '„' + n + '“' : (String(id).startsWith('g-') ? 'deiner Gruppe' : 'deinem Freund'); };

// Zustand eines verknüpften Packs in einfachen Worten
function syncPackState(data) {
  if (!data) return { kind: 'unknown' };
  const changes = data.added.length + data.updated.length + data.removed.length + (data.platform ? 1 : 0);
  if (data.revision > data.current) return { kind: 'behind', changes };
  const mine = data.extra.length + data.added.length + data.updated.length;
  if (mine) return { kind: 'mine', changes: mine };
  return { kind: 'same' };
}

function diffSections(data, behind) {
  // behind: Unterschiede kommen von den anderen. Sonst: es sind deine eigenen, noch nicht geteilten Änderungen.
  return behind ? [
    ['Neu im Pack', 'add', data.added],
    ['Neue Version', 'upd', data.updated],
    ['Wird entfernt', 'del', data.removed],
    ['Nur bei dir (bleibt)', 'own', data.extra],
    ['Selbst installieren', 'man', data.manualMissing],
  ] : [
    ['Von dir hinzugefügt', 'add', data.extra],
    ['Von dir geändert', 'upd', data.updated],
    ['Bei dir entfernt', 'del', data.added],
    ['Selbst installieren', 'man', data.manualMissing],
  ];
}

function diffList(data, behind) {
  const box = document.createElement('div'); box.className = 'ps-diff';
  if (data.platform) {
    const row = document.createElement('div'); row.className = 'ps-sec upd';
    row.innerHTML = '<b>Minecraft / Loader</b><span></span>'; row.lastChild.textContent = data.platform;
    box.append(row);
  }
  for (const [title, cls, items] of diffSections(data, behind)) {
    if (!items.length) continue;
    const sec = document.createElement('div'); sec.className = 'ps-sec ' + cls;
    const head = document.createElement('b'); head.textContent = title + ' · ' + items.length;
    const list = document.createElement('ul');
    for (const item of items.slice(0, 40)) { const li = document.createElement('li'); li.textContent = item; list.append(li); }
    if (items.length > 40) { const li = document.createElement('li'); li.textContent = '… und ' + (items.length - 40) + ' weitere'; list.append(li); }
    sec.append(head, list); box.append(sec);
  }
  return box;
}

// Dialog mit den Änderungen, gegliedert statt als langer Text
function packDiffDialog(data, { title, okText, danger, behind = true }) {
  return new Promise((resolve) => {
    const dialog = document.createElement('dialog'); dialog.className = 'sync-dialog wide';
    const head = document.createElement('div'); head.className = 'dh'; head.textContent = title;
    const body = document.createElement('div'); body.className = 'db';
    if (data.summary && behind) { const p = document.createElement('p'); p.className = 'muted'; p.textContent = 'Letzte Änderung: ' + niceSummary(data.summary); body.append(p); }
    const list = diffList(data, behind);
    body.append(list.children.length ? list : Object.assign(document.createElement('p'), { textContent: 'Die Mod-Versionen stimmen überein.' }));
    const actions = document.createElement('div'); actions.className = 'df';
    let ok = false;
    const close = document.createElement('button'); close.className = 'ghost'; close.textContent = okText ? 'Abbrechen' : 'Schließen'; close.onclick = () => dialog.close();
    actions.append(close);
    if (okText) {
      const yes = document.createElement('button'); yes.className = danger ? 'danger' : 'primary'; yes.textContent = okText;
      yes.onclick = () => { ok = true; dialog.close(); };
      actions.append(yes);
    }
    dialog.append(head, body, actions);
    dialog.onclose = () => { dialog.remove(); resolve(ok); };
    document.body.append(dialog); dialog.showModal();
  });
}

async function checkPackBeforeJoin(instance, optional = instance.sync.optional, apply = false) {
  const data = await withLoading(() => api.invoke('friends:sync:status', { id: instance.id, optional }));
  if (data.detached) { await load(instance.id); toast('Das Pack ist jetzt eine normale Instanz.'); return; }
  packSyncState.set(instance.id, data);
  const behind = data.revision > data.current;
  const state = syncPackState(data);
  if (!apply && state.kind === 'same' && !data.manualMissing.length) { toast('Alles gleich · Pack-Version ' + data.revision); return; }
  const ok = await packDiffDialog(data, apply
    ? { title: 'Version ' + data.revision + ' übernehmen?', okText: 'Übernehmen', danger: !!data.removed.length }
    : { title: behind ? 'Was ist neu in Version ' + data.revision + '?' : 'Deine Änderungen', behind });
  if (!ok) return;
  await work('Übernehme gemeinsames Pack …', () => api.invoke('friends:sync:apply', { id: instance.id, revision: data.revision, optional }));
  await load(instance.id);
  toast('Pack auf Version ' + data.revision + ' gebracht');
  updatePackSyncStatus();
}

async function updatePackSyncStatus() {
  if (syncingStatus || S.packSync === false) return;
  const linked = insts.filter((instance) => instance.sync);
  if (!linked.length) return;
  syncingStatus = true;
  try {
    let detached = false;
    await chatNames().catch(() => {});
    for (const instance of linked) {
      try {
        const data = await api.invoke('friends:sync:status', { id: instance.id });
        if (data.detached) { packSyncState.delete(instance.id); detached = true; }
        else packSyncState.set(instance.id, data);
      } catch { packSyncState.delete(instance.id); }
    }
    if (detached) await load();
    else { renderList(); drawPackSyncBanner(); if (view === 'inst' && tab === 'mods') drawMods(); }
  } finally { syncingStatus = false; }
  runPackAutoApply().catch(() => {});
}

function bannerButton(label, action, primary) {
  const b = syncButton(label, action, primary); return b;
}

// Leiste über den Mods: immer sichtbar bei gemeinsamen Packs
function drawPackSyncBanner() {
  const banner = $('#packSyncBanner');
  const data = cur && packSyncState.get(cur.id);
  const show = view === 'inst' && S.packSync !== false && cur?.sync && data;
  banner.hidden = !show;
  if (!show) return;
  const instance = cur, state = syncPackState(data), who = chatLabel(data.chat);
  const title = banner.querySelector('strong'), text = banner.querySelector('.ps-txt span'), acts = banner.querySelector('.ps-acts');
  acts.replaceChildren();
  banner.className = 'ps-' + state.kind;
  if (state.kind === 'behind') {
    title.textContent = 'Neue Pack-Version ' + data.revision + ' von ' + who;
    text.textContent = [data.added.length && '+' + data.added.length + ' neu', data.updated.length && data.updated.length + ' aktualisiert', data.removed.length && '−' + data.removed.length + ' entfernt', data.platform && 'neue Minecraft-/Loader-Version']
      .filter(Boolean).join(' · ') || niceSummary(data.summary) || 'Kleine Änderungen';
    acts.append(bannerButton('Ansehen', () => checkPackBeforeJoin(instance)), bannerButton('Übernehmen', () => checkPackBeforeJoin(instance, instance.sync.optional, true), true));
  } else if (state.kind === 'mine') {
    title.textContent = 'Deine Änderungen sind noch nicht geteilt';
    text.textContent = state.changes + ' Änderung' + (state.changes === 1 ? '' : 'en') + ' gegenüber Version ' + data.revision + ' · die anderen sehen sie erst nach dem Teilen';
    acts.append(bannerButton('Ansehen', () => checkPackBeforeJoin(instance)), bannerButton('Jetzt teilen', () => publishSync(instance.id), true));
  } else {
    title.textContent = 'Gemeinsames Pack mit ' + who;
    text.textContent = 'Aktuell · Version ' + data.revision + ' · ' + data.count + ' Dateien' + (data.owner ? ' · du bist Besitzer' : '');
    acts.append(bannerButton('Details', () => openPackSettings(instance)));
  }
}

// Karte in den Instanz-Einstellungen
function renderPackSync(container, instance) {
  const panel = container.querySelector('.pack-sync');
  if (S.packSync === false) return;
  panel.hidden = false;
  panel.classList.add('ps-card');
  if (!instance.sync) {
    const zone = panel.parentElement.querySelector('.danger-zone');
    if (zone) panel.parentElement.insertBefore(panel, zone);   // ohne Verknüpfung weiter unten
    panel.innerHTML = '<h3>Gemeinsames Pack</h3><p>Spiele dieses Pack zusammen mit Freunden oder einer Gruppe. Alle bekommen dieselben Mods, und jede Änderung kann jeder mit einem Klick übernehmen.</p>';
    const row = document.createElement('div'); row.className = 'opts';
    row.append(syncButton('Mit Gruppe oder Freund teilen', () => setupPackSync(instance), true));
    panel.append(row);
    return;
  }
  panel.innerHTML = '<div class="ps-head"><i class="ps-ico"></i><div><h3></h3><small></small></div><span class="ps-role"></span></div><div class="ps-status"><span class="spin"></span> Prüfe Pack …</div><div class="ps-main"></div>'
    + '<div class="ps-cols"><div class="ps-col"><h4>Wer ist aktuell?</h4><div class="ps-members"><span class="spin"></span></div></div><div class="ps-col"><h4>Verlauf</h4><div class="ps-history"><span class="spin"></span></div></div></div>'
    + '<div class="ps-more opts"></div><label class="ps-auto"><input type="checkbox" data-k="share"> Meine Änderungen automatisch teilen</label><label class="ps-auto"><input type="checkbox" data-k="apply"> Neue Versionen der anderen automatisch übernehmen</label>';
  panel.querySelector('h3').textContent = 'Gemeinsames Pack';
  const auto = panel.querySelector('.ps-auto input[data-k="share"]');
  auto.checked = autoSharePackChanges();
  auto.onchange = async () => { S = await call('settings:set', { packSyncAuto: auto.checked }, true); if (auto.checked) sendPendingSync(); };
  const autoApply = panel.querySelector('.ps-auto input[data-k="apply"]');
  autoApply.checked = autoApplyPackUpdates();
  autoApply.onchange = async () => { S = await call('settings:set', { packSyncAutoApply: autoApply.checked }, true); if (autoApply.checked) updatePackSyncStatus(); };
  const more = panel.querySelector('.ps-more');
  more.append(syncButton('💬 Zum Chat', async () => openFriendChatById(instance.sync.chat)));
  more.append(syncButton('Im Chat zeigen', async () => {
    const options = instance.mods.filter((m) => m.projectId && m.versionId && !m.disabled).map((m) => ({ id: m.projectId, title: m.title || m.file }));
    const choice = await syncDialog('Pack im Chat teilen', [], options, instance.sync.optional, 'Teilen');
    if (choice) await publishSync(instance.id, { optional: choice.optional, announce: true });
  }));
  more.append(syncButton('Verknüpfung lösen', async () => {
    if (await ask({ title: 'Verknüpfung lösen?', text: 'Die Instanz bleibt bei dir erhalten, bekommt aber keine Änderungen mehr aus dem Chat.', okText: 'Lösen' })) {
      await api.invoke('friends:sync:disconnect', instance.id);
      await load(instance.id);
    }
  }));
  Promise.all([api.invoke('friends:sync:status', { id: instance.id }), chatNames().catch(() => null)]).then(([data]) => {
    if (!panel.isConnected) return;
    if (data.detached) { load(instance.id); return; }
    packSyncState.set(instance.id, data);
    const who = chatLabel(data.chat), state = syncPackState(data);
    panel.querySelector('h3').textContent = data.name;
    panel.querySelector('.ps-head small').textContent = 'mit ' + who + ' · Minecraft ' + data.mc + ' · ' + (LNAME[data.loader] || data.loader) + ' · ' + data.count + ' Dateien';
    const role = panel.querySelector('.ps-role'); role.textContent = data.owner ? 'Besitzer' : 'Mitglied';
    role.title = data.owner ? 'Du hast das Pack erstellt.' : 'Du kannst Mods hinzufügen und ändern, alle anderen bekommen sie dann auch.';
    const status = panel.querySelector('.ps-status'), main = panel.querySelector('.ps-main');
    status.className = 'ps-status ' + state.kind;
    const steps = { behind: '⬇ Neue Version ' + data.revision + ' ist da (du hast ' + data.current + ')', mine: '⬆ Deine Änderungen sind noch nicht geteilt', same: '✓ Alles aktuell · Version ' + data.revision };
    status.textContent = steps[state.kind];
    if (data.summary) { const s = document.createElement('small'); s.textContent = 'Letzte Änderung: ' + niceSummary(data.summary); status.append(s); }
    if (state.kind !== 'same') main.append(diffList(data, state.kind === 'behind'));
    const row = document.createElement('div'); row.className = 'opts';
    if (state.kind === 'behind') {
      row.append(syncButton('Version ' + data.revision + ' übernehmen', async () => {
        const choice = data.optional.length ? await syncDialog('Optionale Dateien', [], data.optional, instance.sync.optional, 'Weiter') : { optional: instance.sync.optional || [] };
        if (choice) await checkPackBeforeJoin(instance, choice.optional, true);
      }, true));
    } else if (state.kind === 'mine') row.append(syncButton('Jetzt teilen', () => publishSync(instance.id), true));
    if (row.children.length) main.append(row);
    if (data.owner) more.prepend(syncButton('Besitz übertragen', async () => {
      const chat = instance.sync.chat;
      const rows = chat.startsWith('g-') ? await api.invoke('friends:groups:members', chat) : await api.invoke('friends:list');
      const members = rows.filter((r) => chat.startsWith('g-') ? r.state === 'member' && !r.self : r.id === chat && r.accepted).map((r) => ({ id: r.uid, name: r.name }));
      if (!members.length) { toast('In diesem Chat gibt es kein weiteres Mitglied.'); return; }
      const choice = await syncDialog('Pack-Besitz übertragen', members, [], [], 'Übertragen');
      if (choice) await publishSync(instance.id, { transfer: choice.pick });
    }));
    drawPackSyncBanner();
    drawPackMembers(panel, instance);
    drawPackHistory(panel, instance);
  }).catch((error) => {
    const status = panel.querySelector('.ps-status'); status.className = 'ps-status err'; status.textContent = errText(error);
    panel.querySelector('.ps-cols').hidden = true;
  });
}

async function drawPackMembers(panel, instance) {
  const box = panel.querySelector('.ps-members');
  try {
    const data = await api.invoke('friends:sync:members', { id: instance.id });
    if (!box.isConnected) return;
    box.replaceChildren();
    for (const m of data.members) {
      const row = document.createElement('div'); row.className = 'ps-mem';
      const name = document.createElement('span'); name.textContent = m.name + (m.owner ? ' 👑' : '');
      const state = document.createElement('small');
      if (m.revision === data.latest) { state.textContent = '✓ aktuell'; state.className = 'ok'; }
      else if (m.revision) { state.textContent = 'hat Version ' + m.revision + ' von ' + data.latest; state.className = 'warn'; }
      else { state.textContent = data.available ? 'noch nicht beigetreten' : 'unbekannt'; state.className = 'muted'; }
      if (m.at && !m.self) state.title = 'Zuletzt übernommen ' + agoText(m.at);
      row.append(name, state); box.append(row);
    }
    if (!data.available) {
      const hint = document.createElement('small'); hint.className = 'muted';
      hint.textContent = 'Den Stand der anderen sieht man erst, wenn die neuen Firebase-Regeln veröffentlicht sind.';
      box.append(hint);
    }
  } catch (error) { if (box.isConnected) box.textContent = errText(error); }
}

async function drawPackHistory(panel, instance) {
  const box = panel.querySelector('.ps-history');
  try {
    const rows = await api.invoke('friends:sync:history', { id: instance.id });
    if (!box.isConnected) return;
    box.replaceChildren();
    if (!rows.length) { box.textContent = 'Noch kein Verlauf im Chat.'; return; }
    for (const r of rows.slice(0, 8)) {
      const row = document.createElement('div'); row.className = 'ps-hist';
      const v = document.createElement('b'); v.textContent = 'V' + r.revision;
      const text = document.createElement('div');
      const what = document.createElement('span'); what.textContent = niceSummary(r.summary).replace(/^Geändert: /, '');
      const meta = document.createElement('small'); meta.textContent = r.by + ' · ' + agoText(r.at);
      text.append(what, meta);
      row.append(v, text); box.append(row);
    }
  } catch (error) { if (box.isConnected) box.textContent = errText(error); }
}

// Vor dem Spielen: gibt es eine neuere Pack-Version? Dann erst übernehmen, damit alle dieselben Mods haben.
async function packReadyToPlay(instance) {
  if (!instance?.sync || S.packSync === false) return true;
  let data;
  try {
    data = await Promise.race([api.invoke('friends:sync:status', { id: instance.id }), new Promise((_, no) => setTimeout(() => no(new Error('timeout')), 6000))]);
  } catch { return true; }   // offline oder nicht angemeldet: trotzdem spielen lassen
  if (data.detached || data.revision <= data.current) return true;
  packSyncState.set(instance.id, data);
  const changes = [data.added.length && '+' + data.added.length + ' neu', data.updated.length && data.updated.length + ' aktualisiert', data.removed.length && '−' + data.removed.length + ' entfernt'].filter(Boolean).join(', ');
  const pick = await chooseDialog({
    title: 'Neue Pack-Version ' + data.revision,
    text: 'Die anderen haben „' + data.name + '“ geändert' + (changes ? ' (' + changes + ')' : '') + '.\nÜbernimm die Änderungen, damit ihr zusammen spielen könnt.',
    choices: [{ label: 'Abbrechen', value: null }, { label: 'Ohne Update spielen', value: 'play' }, { label: 'Übernehmen und spielen', value: 'apply', cls: 'primary' }],
  });
  if (pick === 'play') return true;
  if (pick !== 'apply') return false;
  try {
    await work('Übernehme Pack-Version ' + data.revision + ' …', () => api.invoke('friends:sync:apply', { id: instance.id, revision: data.revision, optional: instance.sync.optional }));
    await load(instance.id);
    toast('Auf Version ' + data.revision + ' gebracht');
    return true;
  } catch (error) { toast(errText(error), true); return false; }
}

// Neue Versionen der anderen automatisch übernehmen (Sicherung wird vorher angelegt)
const autoApplyTried = new Map();
const retryShareAfterApply = new Set();
const knownRevision = new Map();
async function runPackAutoApply() {
  for (const instance of insts.filter((item) => item.sync)) {
    const data = packSyncState.get(instance.id);
    if (!data) continue;
    const before = knownRevision.get(instance.id);
    knownRevision.set(instance.id, data.revision);
    if (data.revision <= data.current) continue;
    if (!autoApplyPackUpdates() || busy || document.querySelector('dialog[open]') || autoApplyTried.get(instance.id) === data.revision) {
      if (before && data.revision > before) toast('Neue Version von „' + data.name + '“: ' + (niceSummary(data.summary) || 'Version ' + data.revision));
      continue;
    }
    autoApplyTried.set(instance.id, data.revision);
    try {
      await work('Übernehme „' + data.name + '“ Version ' + data.revision + ' …', () => api.invoke('friends:sync:apply', { id: instance.id, revision: data.revision, optional: instance.sync.optional }));
      if (retryShareAfterApply.delete(instance.id) || autoSharePackChanges()) { pendingSyncChanges.add(instance.id); setTimeout(sendPendingSync, 300); }
      toast('„' + data.name + '“ automatisch auf Version ' + data.revision + ' gebracht' + (data.summary ? ' · ' + niceSummary(data.summary) : ''));
      if (!(view === 'inst' && typeof tab === 'string' && tab.startsWith('search-'))) await load(); else await refreshKeepingView();
    } catch { setBar('Bereit'); setTimeout(() => autoApplyTried.delete(instance.id), 180000); /* z. B. Minecraft läuft gerade: später noch einmal versuchen */ }
  }
}

// In der Suche nicht neu zeichnen, sonst springt die Liste nach oben und die Ergebnisse verschwinden
async function refreshKeepingView() {
  if (!(view === 'inst' && typeof tab === 'string' && tab.startsWith('search-'))) { await load(); return; }
  insts = (await call('instances:list', undefined, true)).sort((a, b) => a.name.localeCompare(b.name, 'de'));
  if (cur) cur = insts.find((i) => i.id === cur.id) || cur;
  renderList(); renderHead();
}

async function publishSync(id, options = {}) {
  await work('Teile Pack-Änderungen …', () => api.invoke('friends:sync:publish', { id, ...options }));
  await refreshKeepingView();
  toast(options.transfer ? 'Besitz übertragen' : 'Änderungen mit allen geteilt');
  updatePackSyncStatus();
}
async function sendPendingSync() {
  if (publishingSync || busy || S.packSync === false) return;
  const [id] = pendingSyncChanges;
  if (!id) return;
  const automatic = autoSharePackChanges();
  if (!automatic && document.querySelector('dialog[open]')) return;
  publishingSync = true;
  pendingSyncChanges.delete(id);
  try {
    const instance = insts.find((item) => item.id === id);
    if (instance?.sync && (automatic || await ask({
      title: 'Pack-Änderungen im Chat teilen?', text: 'Teile die aktuelle Version von „' + instance.name + '“ im verknüpften Chat.',
      okText: 'Teilen',
    }))) await publishSync(id);
  } catch (error) {
    // Jemand anderes war schneller: neue Version übernehmen und danach die eigenen Änderungen noch einmal teilen
    const message = errText(error);
    if (/neuere Pack-Version|hat sich geändert/.test(message) && autoApplyPackUpdates()) {
      toast('Jemand anderes hat das Pack gerade auch geändert. Modstack übernimmt das zuerst und teilt deine Änderung danach.');
      retryShareAfterApply.add(id);
      setTimeout(updatePackSyncStatus, 500);
    } else toast(message, true);
  }
  finally {
    publishingSync = false;
    if (pendingSyncChanges.size) queueMicrotask(sendPendingSync);
  }
}

function renderSharedSyncCard(bubble, row, chat, closeProfile = () => {}) {
  bubble.classList.add('ps-chat');
  const tag = document.createElement('span'); tag.className = 'ps-chat-tag'; tag.textContent = '👥 Gemeinsames Pack';
  const title = document.createElement('strong'); title.textContent = row.title;
  const summary = document.createElement('small'); summary.textContent = 'Version ' + row.revision + ' · ' + niceSummary(row.summary);
  const explain = document.createElement('small'); explain.className = 'ps-explain';
  explain.textContent = 'Ihr habt immer dieselben Mods. Änderungen übernimmst du mit einem Klick.';
  bubble.append(tag, title, summary, explain);
  if (S.packSync === false) return;
  const linkedNow = insts.find((instance) => instance.sync?.packId === row.content);
  bubble.append(syncButton(linkedNow ? 'Öffnen' : 'Beitreten', async () => {
    closeProfile();
    const linked = insts.find((instance) => instance.sync?.packId === row.content);
    if (linked) { closeProfile(); openPackSettings(linked); return; }
    const card = await api.invoke('friends:sync:card', { key: row.content, chat });
    if (card.manual.length && !await ask({ title: 'Manuelle Dateien', text: card.manual.join('\n'), okText: 'Weiter' })) return;
    const choice = await syncDialog('„' + card.name + '“ beitreten', [], card.optional, [], 'Beitreten', {
      intro: 'Modstack legt das Pack als neue Instanz an und lädt alle Mods. Ändert jemand etwas, bekommst du oben einen Hinweis zum Übernehmen.',
      optionalLabel: 'Freiwillige Mods', optionalHint: 'Hake an, welche du haben möchtest.',
    });
    if (!choice) return;
    const instance = await work('Lade gemeinsames Pack …', () => api.invoke('friends:sync:join', { key: row.content, chat, optional: choice.optional }));
    await load(instance.id);
  }, true));
}

api.onPackSyncChanged((id) => { pendingSyncChanges.add(id); sendPendingSync(); });
api.onFriendChat((event) => { if (event.groupsChanged || event.contactsChanged || event.arrived?.some((item) => item.kind === 'sync')) updatePackSyncStatus(); });
window.addEventListener('focus', updatePackSyncStatus);
setInterval(() => { if (!document.hidden) updatePackSyncStatus(); }, 120000);
setInterval(() => { sendPendingSync(); }, 1000);
