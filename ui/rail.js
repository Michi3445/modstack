// ---------- Linke Leiste: läuft gerade, Freunde online, eigenes Profil ----------
const railLive = $('#railLive'), railFriends = $('#railFriends'), railMe = $('#railMe');
let railPlaying = [], railStarted = new Map(), railFriendTimer;

// Läuft gerade: leuchtendes Pack-Bild mit Spielzeit dieser Runde
function drawRailLive() {
  railLive.replaceChildren();
  for (const id of railPlaying) {
    const inst = insts.find((i) => i.id === id);
    if (!inst) continue;
    if (!railStarted.has(id)) railStarted.set(id, Date.now());
    const item = document.createElement('button');
    item.type = 'button'; item.className = 'rail-live';
    const pic = document.createElement('div'); pic.className = 'ava'; ava(pic, inst);
    const time = document.createElement('small');
    const mins = Math.floor((Date.now() - railStarted.get(id)) / 60000);
    time.textContent = mins < 1 ? 'läuft' : mins < 60 ? mins + ' Min.' : Math.floor(mins / 60) + ':' + String(mins % 60).padStart(2, '0') + ' h';
    item.title = inst.name + ' läuft gerade · ' + time.textContent;
    item.append(pic, time);
    item.onclick = () => select(inst);
    railLive.append(item);
  }
  for (const id of [...railStarted.keys()]) if (!railPlaying.includes(id)) railStarted.delete(id);
  railLive.hidden = !railLive.children.length;
}
api.onPlaying?.((active) => { railPlaying = Array.isArray(active) ? active : []; drawRailLive(); });
call('playtime:active', undefined, true).then((active) => { railPlaying = active || []; drawRailLive(); }).catch(() => {});
setInterval(() => { if (railPlaying.length) drawRailLive(); }, 30000);

// Fortschrittsring, solange etwas lädt (folgt dem Ladebalken oben)
const railProgress = document.createElement('div');
railProgress.className = 'rail-progress'; railProgress.hidden = true; railProgress.title = 'Modstack lädt …';
railProgress.innerHTML = '<i></i>';
railLive.after(railProgress);
new MutationObserver(() => {
  const bar = $('#prog');
  railProgress.hidden = bar.hidden;
  const pct = bar.getAttribute('aria-valuenow');
  railProgress.classList.toggle('ind', pct == null);
  railProgress.style.setProperty('--p', pct == null ? 25 : pct);
  railProgress.title = ($('#barMsg')?.textContent || 'Modstack lädt …').trim();
}).observe($('#prog'), { attributes: true, attributeFilter: ['hidden', 'aria-valuenow', 'class'] });

// Klick auf den Ring: Fenster mit allem, was gerade lädt, und wie weit es ist
const taskPop = document.createElement('div');
taskPop.id = 'taskPop'; taskPop.hidden = true;
document.body.append(taskPop);
let taskPopTimer;
function drawTaskPop() {
  if (taskPop.hidden) return;
  const bar = $('#prog');
  const pct = bar.hidden ? null : bar.getAttribute('aria-valuenow');
  const status = ($('#barMsg')?.textContent || '').trim();
  taskPop.replaceChildren();
  const head = document.createElement('b'); head.textContent = bar.hidden ? 'Alles fertig' : 'Wird gerade geladen';
  taskPop.append(head);
  const jobs = activeWork.length ? activeWork : (bar.hidden ? [] : [{ label: 'Modstack lädt Daten', at: null }]);
  if (!jobs.length) { const p = document.createElement('p'); p.textContent = status || 'Gerade läuft nichts.'; taskPop.append(p); return; }
  jobs.forEach((job, i) => {
    const row = document.createElement('div'); row.className = 'tp-row';
    const title = document.createElement('span'); title.textContent = job.label;
    const detail = document.createElement('small');
    const secs = job.at ? Math.floor((Date.now() - job.at) / 1000) : null;
    const last = i === jobs.length - 1;
    detail.textContent = [last && status && status !== job.label + ' ...' && status !== job.label ? status : '', secs != null ? (secs < 60 ? secs + ' s' : Math.floor(secs / 60) + ' Min. ' + (secs % 60) + ' s') : ''].filter(Boolean).join(' · ');
    const meter = document.createElement('div'); meter.className = 'tp-bar' + (last && pct != null ? '' : ' ind');
    const fill = document.createElement('i'); if (last && pct != null) fill.style.width = Math.round(pct) + '%';
    meter.append(fill);
    row.append(title, detail, meter);
    if (last && pct != null) { const p = document.createElement('em'); p.textContent = Math.round(pct) + ' %'; row.append(p); }
    taskPop.append(row);
  });
}
function toggleTaskPop(force) {
  taskPop.hidden = force === undefined ? !taskPop.hidden : !force;
  clearInterval(taskPopTimer);
  if (taskPop.hidden) return;
  const r = railProgress.getBoundingClientRect();
  taskPop.style.left = (r.right + 12) + 'px';
  taskPop.style.top = Math.max(44, Math.min(window.innerHeight - 220, r.top - 10)) + 'px';
  drawTaskPop();
  taskPopTimer = setInterval(() => { drawTaskPop(); if ($('#prog').hidden && !activeWork.length) { clearInterval(taskPopTimer); setTimeout(() => toggleTaskPop(false), 1500); } }, 500);
}
railProgress.onclick = (e) => { e.stopPropagation(); toggleTaskPop(); };
railProgress.setAttribute('role', 'button'); railProgress.tabIndex = 0;
document.addEventListener('click', (e) => { if (!taskPop.hidden && !taskPop.contains(e.target)) toggleTaskPop(false); });

// Freunde online: Köpfe mit grünem Punkt, Klick öffnet den Chat
async function drawRailFriends() {
  clearTimeout(railFriendTimer);
  railFriendTimer = setTimeout(drawRailFriends, 45000);
  if (S.railFriends === false) { railFriends.hidden = true; return; }
  let rows;
  try { rows = await api.invoke('friends:list'); } catch { railFriends.hidden = true; return; }
  const online = rows.filter((row) => row.accepted && row.status).sort((a, b) => Number(!!b.status?.pack) - Number(!!a.status?.pack) || a.name.localeCompare(b.name, 'de'));
  railFriends.replaceChildren();
  if (!online.length) { railFriends.hidden = true; return; }
  for (const friend of online.slice(0, 4)) {
    const item = document.createElement('button');
    item.type = 'button'; item.className = 'rail-friend' + (friend.status?.pack ? ' playing' : '');
    item.append(friendAvatar(friend));
    const dot = document.createElement('i'); item.append(dot);
    item.title = friend.name + ' ist online' + (friend.status?.pack ? ' · spielt ' + friend.status.pack : '') + ' · Klicken zum Chatten';
    item.onclick = () => openFriendChatById(friend.id);
    railFriends.append(item);
  }
  if (online.length > 4) {
    const more = document.createElement('button');
    more.type = 'button'; more.className = 'rail-more'; more.textContent = '+' + (online.length - 4);
    more.title = (online.length - 4) + ' weitere Freunde online';
    more.onclick = () => setView('friends');
    railFriends.append(more);
  }
  railFriends.hidden = false;
}

// Eigenes Profil unten: Minecraft-Kopf, Klick öffnet Skins
function drawRailMe() {
  const name = S.playerName || account?.name;
  railMe.replaceChildren();
  if (!name) { railMe.hidden = true; return; }
  railMe.append(friendAvatar({ name }));
  railMe.title = name + ' · Skins und Profil';
  railMe.hidden = false;
}
railMe.onclick = () => setView('skins');

// Nach dem Start und wenn sich Freunde ändern
setTimeout(() => { drawRailMe(); drawRailFriends(); }, 1500);
api.onFriendChat?.((event) => { if (event.contactsChanged || event.presenceChanged) drawRailFriends(); });
window.addEventListener('focus', () => drawRailFriends());
