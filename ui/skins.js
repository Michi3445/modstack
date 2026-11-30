// ---------- Skins: Bibliothek mit 3D-Vorschau ----------
// Angemeldet (Einstellungen › Minecraft-Konto) zieht „Anziehen“ den Skin direkt an,
// sonst wird er über die offizielle Seite minecraft.net übernommen.
let skinList = [], skinSel = null, skinPreview = null, skinCurrent = null;

function disposeSkinPreview() { if (skinPreview) { try { skinPreview.dispose(); } catch {} skinPreview = null; } }

function loadImage(src) { return new Promise((ok, fail) => { const im = new Image(); im.onload = () => ok(im); im.onerror = fail; im.src = src; }); }

// Slim-Skins haben 3 Pixel breite Arme: die Spalten x 54/55 (y 20..31) sind dann durchsichtig
async function detectSlim(data) {
  try {
    const im = await loadImage(data);
    if (im.height !== 64) return false;
    const c = document.createElement('canvas'); c.width = 64; c.height = 64;
    const g = c.getContext('2d'); g.drawImage(im, 0, 0);
    const px = g.getImageData(54, 20, 2, 12).data;
    for (let i = 3; i < px.length; i += 4) if (px[i]) return false;
    return true;
  } catch { return false; }
}

function hatOpaque(im) {
  const c = document.createElement('canvas'); c.width = 32; c.height = 16;
  const g = c.getContext('2d'); g.drawImage(im, 32, 0, 32, 16, 0, 0, 32, 16);
  const px = g.getImageData(0, 0, 32, 16).data;
  for (let i = 3; i < px.length; i += 4) if (px[i] < 255) return false;
  return true;
}

// Flache Vorderansicht (16×32 Pixel, scharf vergrößert) für die Karten
async function drawSkinFront(canvas, data, slim) {
  const im = await loadImage(data);
  const g = canvas.getContext('2d'), s = canvas.width / 16, aw = slim ? 3 : 4, wide = im.height === 64;
  g.imageSmoothingEnabled = false; g.clearRect(0, 0, canvas.width, canvas.height);
  const part = (sx, sy, w, h, dx, dy, flip) => {
    if (!flip) { g.drawImage(im, sx, sy, w, h, dx * s, dy * s, w * s, h * s); return; }
    g.save(); g.translate((dx + w) * s, dy * s); g.scale(-1, 1); g.drawImage(im, sx, sy, w, h, 0, 0, w * s, h * s); g.restore();
  };
  const ax = 4 - aw;
  part(8, 8, 8, 8, 4, 0); part(20, 20, 8, 12, 4, 8);                              // Kopf, Körper
  part(44, 20, aw, 12, ax, 8);                                                     // rechter Arm
  if (wide) part(36, 52, aw, 12, 12, 8); else part(44, 20, aw, 12, 12, 8, true);   // linker Arm
  part(4, 20, 4, 12, 4, 20);                                                       // rechtes Bein
  if (wide) part(20, 52, 4, 12, 8, 20); else part(4, 20, 4, 12, 8, 20, true);      // linkes Bein
  if (wide || !hatOpaque(im)) part(40, 8, 8, 8, 4, 0);                             // Hut-Schicht (alte Skins: deckende Hut-Fläche wie im Spiel ignorieren)
  if (wide) { part(20, 36, 8, 12, 4, 8); part(44, 36, aw, 12, ax, 8); part(52, 52, aw, 12, 12, 8); part(4, 36, 4, 12, 4, 20); part(4, 52, 4, 12, 8, 20); }
}

// Bewegungen für die große Vorschau
const SKIN_POSES = [['idle', 'Stehen', 'IdleAnimation'], ['walk', 'Gehen', 'WalkingAnimation'], ['run', 'Rennen', 'RunningAnimation'], ['wave', 'Winken', 'WaveAnimation'], ['fly', 'Fliegen', 'FlyingAnimation']];
let skinPose = 'idle';
function applySkinPose() {
  if (!skinPreview) return;
  const pose = SKIN_POSES.find(([k]) => k === skinPose) || SKIN_POSES[0];
  const Anim = S.animations === false ? null : skinview3d[pose[2]];
  try { skinPreview.animation = Anim ? new Anim() : null; } catch { skinPreview.animation = null; }
}

async function mountSkinPreview(host, skin) {
  disposeSkinPreview();
  host.innerHTML = '';
  if (!window.skinview3d) { host.innerHTML = '<div class="noskin">3D-Vorschau nicht verfügbar.</div>'; return; }
  const canvas = document.createElement('canvas'); host.appendChild(canvas);
  const v = new skinview3d.SkinViewer({ canvas, width: 300, height: 300 });
  limitViewerFps(v, 60, 10);
  skinPreview = v;
  try { await v.loadSkin(skin.data, { model: skin.slim ? 'slim' : 'default' }); } catch {}
  if (skin.cape && S.showCape !== false) { try { await v.loadCape(skin.cape); } catch {} }
  v.fov = 50; v.zoom = 0.8;
  const d = v.camera.position.length() || 60, a = -0.5;
  v.camera.position.set(Math.sin(a) * d, 6, Math.cos(a) * d); v.camera.lookAt(0, 0, 0); if (v.controls.update) v.controls.update();
  v.controls.enableZoom = false; v.controls.enablePan = false;
  v.autoRotate = S.animations !== false; v.autoRotateSpeed = 0.5;
  applySkinPose();
}

async function loadCurrentSkin() {
  // Angemeldet: Skin direkt vom Microsoft-Konto, sonst Konto aus dem Launcher oder eingetragener Name
  const signed = msState?.profile;
  const useUuid = signed ? signed.id : (!S.playerName && account && account.uuid);
  const name = signed ? signed.name : (S.playerName || (account && account.name));
  if (!useUuid && !name) return null;
  try {
    const r = await call('mc:skin', useUuid ? { uuid: useUuid } : { name }, true);
    return r && r.skin ? { id: 'current', name: r.name || name, slim: r.slim, data: r.skin, cape: r.cape, current: true } : null;
  } catch { return null; }
}

async function renderSkins() {
  const c = $('#content');
  c.innerHTML = `<div class="sk2">
    <header class="sk2-head">
      <div><h2>Skins</h2><p>Deine Skins in 3D. Zieh PNG-Dateien einfach ins Fenster.</p></div>
      <div class="sk2-account" id="skAccount"></div>
    </header>
    <div class="sk2-body">
      <section class="sk2-stage">
        <div class="sk2-view" id="skView"><span class="spin"></span></div>
        <div class="sk2-poses" id="skPoses"></div>
        <div class="sk2-info" id="skInfo"></div>
      </section>
      <section class="sk2-side">
        <div id="skCurrentBox"></div>
        <div class="sk2-libhead"><h3>Sammlung <span id="skCount"></span></h3><input id="skFind" placeholder="Suchen …" hidden><button class="ghost sm" id="skAddPlayer">Skin eines Spielers holen</button></div>
        <div class="sk2-grid" id="skGrid"></div>
      </section>
    </div></div>`;
  $('#skAddPlayer').onclick = addPlayerSkin;
  $('#skFind').oninput = () => drawSkinGrid();
  drawSkinPoses();
  const [list] = await Promise.all([call('skins:list', undefined, true).catch(() => []), msState ? null : refreshMsState()]);
  const current = skinCurrent || await loadCurrentSkin();
  if (view !== 'skins') return;
  skinList = list; skinCurrent = current;
  drawSkinAccount();
  const all = allSkins();
  if (!all.some((s) => s.id === skinSel)) skinSel = (S.homeSkinId && all.some((s) => s.id === S.homeSkinId)) ? S.homeSkinId : (all[0] && all[0].id);
  drawSkinGrid(); drawSkinStage();
}

const allSkins = () => (skinCurrent ? [skinCurrent] : []).concat(skinList);

function drawSkinAccount() {
  const box = $('#skAccount'); if (!box) return;
  box.replaceChildren();
  if (msState?.profile) {
    box.append(friendAvatar({ name: msState.profile.name }));
    const t = document.createElement('div'); t.innerHTML = '<b></b><small>Angemeldet · Skins werden direkt gewechselt</small>';
    t.querySelector('b').textContent = msState.profile.name; box.append(t);
    box.onclick = () => openSettings('general'); box.title = 'Konto-Einstellungen';
  } else {
    const t = document.createElement('div'); t.innerHTML = '<b>Nicht angemeldet</b><small>Melde dich an, um Skins mit einem Klick zu wechseln</small>';
    const b = document.createElement('button'); b.className = 'primary sm'; b.textContent = 'Mit Microsoft anmelden';
    b.onclick = (e) => { e.stopPropagation(); openSettings('general'); };
    box.append(t, b); box.onclick = null; box.title = '';
  }
}

function drawSkinPoses() {
  const box = $('#skPoses'); if (!box) return;
  box.replaceChildren();
  if (S.animations === false) return;
  for (const [k, label] of SKIN_POSES) {
    const b = document.createElement('button'); b.type = 'button'; b.textContent = label;
    b.className = k === skinPose ? 'on' : '';
    b.onclick = () => { skinPose = k; applySkinPose(); drawSkinPoses(); };
    box.append(b);
  }
}

function skinCard(skin) {
  const card = document.createElement('button'); card.type = 'button';
  card.className = 'skin-card' + (skin.id === skinSel ? ' on' : '') + (skin.current ? ' current' : '');
  const cv = document.createElement('canvas'); cv.width = 64; cv.height = 128; card.appendChild(cv);
  const nm = document.createElement('b'); nm.textContent = skin.name; card.appendChild(nm);
  const tags = document.createElement('small');
  tags.textContent = skin.current ? 'Trägst du gerade' : (skin.slim ? 'Slim' : 'Classic');
  card.appendChild(tags);
  if (!skin.current && S.homeSkinId === skin.id) { const h = document.createElement('i'); h.className = 'sk2-badge'; h.textContent = '🏠'; h.title = 'Auf der Startseite'; card.appendChild(h); }
  drawSkinFront(cv, skin.data, skin.slim).catch(() => {});
  card.onclick = () => { if (skinSel === skin.id) return; skinSel = skin.id; drawSkinGrid(); drawSkinStage(); };
  return card;
}

function drawSkinGrid() {
  const grid = $('#skGrid'), currentBox = $('#skCurrentBox'); if (!grid) return;
  currentBox.replaceChildren();
  if (skinCurrent) {
    const h = document.createElement('h3'); h.textContent = 'Getragen';
    const row = document.createElement('div'); row.className = 'sk2-current'; row.append(skinCard(skinCurrent));
    currentBox.append(h, row);
  }
  const find = $('#skFind'); find.hidden = skinList.length < 9;
  const q = find.hidden ? '' : find.value.trim().toLowerCase();
  $('#skCount').textContent = skinList.length ? '· ' + skinList.length : '';
  grid.replaceChildren();
  const add = document.createElement('button'); add.type = 'button'; add.className = 'skin-card sk2-add';
  add.innerHTML = '<span>+</span><b>Skin hinzufügen</b><small>PNG-Datei wählen oder hineinziehen</small>';
  add.onclick = async () => { const added = await call('skins:addFile').catch(() => []); await afterSkinsAdded(added); };
  grid.append(add);
  for (const skin of skinList.filter((s) => !q || s.name.toLowerCase().includes(q))) grid.append(skinCard(skin));
}

function drawSkinStage() {
  const skin = allSkins().find((s) => s.id === skinSel), info = $('#skInfo');
  if (!info) return;
  if (!skin) { disposeSkinPreview(); $('#skView').innerHTML = '<div class="noskin">Noch kein Skin. Füge rechts einen hinzu.</div>'; info.innerHTML = ''; return; }
  mountSkinPreview($('#skView'), skin);
  const onHome = skin.current ? !S.homeSkinId : S.homeSkinId === skin.id;
  const signed = !!msState?.profile;
  info.innerHTML = `<div class="sk2-title"><h3 id="skName"></h3>${skin.current ? '' : '<button class="ghost sm" id="skRename" title="Umbenennen">✎</button>'}</div>
    <div class="sk2-model"><button type="button" data-m="classic">Classic <small>breite Arme</small></button><button type="button" data-m="slim">Slim <small>schmale Arme</small></button></div>
    <div class="sk2-main" id="skMain"></div>
    <div class="sk2-more">
      <button class="ghost sm" id="skHome">${onHome ? '✓ Auf der Startseite' : '🏠 Auf Startseite zeigen'}</button>
      ${skin.current ? '<button class="ghost sm" id="skKeep">In Sammlung speichern</button>' : `${signed ? '<button class="ghost sm" id="skApply">Über minecraft.net</button>' : ''}<button class="ghost sm danger-text" id="skDel">Löschen</button>`}
    </div>
    <p class="sk2-note" id="skNote"></p>`;
  $('#skName').textContent = skin.name;
  info.querySelectorAll('.sk2-model button').forEach((b) => {
    b.classList.toggle('on', (b.dataset.m === 'slim') === !!skin.slim);
    b.disabled = !!skin.current;
    b.onclick = async () => {
      const slim = b.dataset.m === 'slim'; if (slim === !!skin.slim) return;
      const upd = await call('skins:update', { id: skin.id, slim }).catch(() => null); if (!upd) return;
      skinList = skinList.map((s) => s.id === upd.id ? upd : s); drawSkinGrid(); drawSkinStage();
    };
  });
  const main = $('#skMain'), note = $('#skNote');
  if (skin.current) {
    main.innerHTML = '<div class="sk2-worn">✓ Diesen Skin trägst du gerade</div>';
    note.textContent = 'Speichere ihn in der Sammlung, dann kannst du später jederzeit zu ihm zurück.';
  } else if (signed) {
    const wear = document.createElement('button'); wear.className = 'primary big'; wear.textContent = 'Anziehen';
    wear.onclick = async () => {
      wear.disabled = true; wear.innerHTML = '<span class="spin"></span> Ziehe an …';
      try {
        await call('ms:uploadSkin', { id: skin.id, slim: !!skin.slim });
        skinCurrent = null; toast('„' + skin.name + '“ ist jetzt dein Minecraft-Skin');
        if (S.homeSkinId === skin.id) S = await call('settings:set', { homeSkinId: null }, true).catch(() => S);
        skinSel = 'current'; renderSkins();
      } catch { wear.disabled = false; wear.textContent = 'Anziehen'; }
    };
    main.append(wear);
    note.textContent = 'Wird sofort in deinem Konto ' + msState.profile.name + ' gesetzt. Im Spiel siehst du ihn beim nächsten Betreten einer Welt.';
  } else {
    const web = document.createElement('button'); web.className = 'primary big'; web.textContent = 'Auf minecraft.net anziehen';
    web.onclick = async () => { if (await call('skins:apply', skin.id).catch(() => false)) toast('Skin-Seite geöffnet. Datei aus dem Explorer hineinziehen und „' + (skin.slim ? 'Slim' : 'Classic') + '“ wählen.'); };
    main.append(web);
    note.textContent = 'Tipp: Melde dich oben mit Microsoft an, dann reicht ein Klick auf „Anziehen“.';
  }
  $('#skHome').onclick = async () => {
    S = await call('settings:set', { homeSkinId: skin.current ? null : skin.id });
    drawSkinGrid(); drawSkinStage();
    toast(skin.current ? 'Die Startseite zeigt wieder deinen aktuellen Skin' : '„' + skin.name + '“ wird auf der Startseite gezeigt');
  };
  if (skin.current) {
    $('#skKeep').onclick = async () => {
      const added = await call('skins:addData', { name: skin.name, data: skin.data, slim: skin.slim }).catch(() => null);
      if (added) { await afterSkinsAdded([added], true); toast('Aktueller Skin in der Sammlung gespeichert'); }
    };
    return;
  }
  if ($('#skApply')) $('#skApply').onclick = async () => { if (await call('skins:apply', skin.id).catch(() => false)) toast('Skin-Seite geöffnet. Datei aus dem Explorer hineinziehen.'); };
  $('#skRename').onclick = async () => {
    const name = await ask({ title: 'Skin umbenennen', input: skin.name, okText: 'Speichern' });
    if (!name || !name.trim()) return;
    const upd = await call('skins:update', { id: skin.id, name }).catch(() => null);
    if (upd) { skinList = skinList.map((s) => s.id === upd.id ? upd : s); drawSkinGrid(); drawSkinStage(); }
  };
  $('#skDel').onclick = async () => {
    if (!await ask({ title: 'Skin löschen', text: '„' + skin.name + '“ aus der Sammlung löschen?', okText: 'Löschen', danger: true })) return;
    await call('skins:remove', skin.id).catch(() => {});
    if (S.homeSkinId === skin.id) S = await call('settings:set', { homeSkinId: null }, true).catch(() => S);
    skinList = skinList.filter((s) => s.id !== skin.id); skinSel = null;
    const all = allSkins(); skinSel = all[0] && all[0].id; drawSkinGrid(); drawSkinStage();
  };
}

async function afterSkinsAdded(added, keepSel) {
  added = (added || []).filter(Boolean);
  if (!added.length) return;
  // Classic/Slim aus den Pixeln erkennen, wenn es noch nicht gesetzt ist
  for (let i = 0; i < added.length; i++) {
    if (!added[i].slim && !keepSel && await detectSlim(added[i].data)) added[i] = await call('skins:update', { id: added[i].id, slim: true }, true).catch(() => added[i]);
  }
  skinList = await call('skins:list', undefined, true).catch(() => skinList);
  if (!keepSel) skinSel = added[0].id;
  if (view === 'skins') { drawSkinGrid(); drawSkinStage(); }
  if (!keepSel) toast(added.length === 1 ? '„' + added[0].name + '“ hinzugefügt' : added.length + ' Skins hinzugefügt');
}

async function addPlayerSkin() {
  const name = await ask({ title: 'Skin eines Spielers holen', text: 'Gib den Minecraft-Namen ein. Der Skin wird in deine Bibliothek kopiert.', input: '', okText: 'Holen' });
  if (!name || !name.trim()) return;
  const r = await work('Lade Skin von ' + name.trim() + ' ...', () => call('mc:skin', { name: name.trim() }, true)).catch(() => null);
  if (!r || !r.skin) { toast('Spieler „' + name.trim() + '“ nicht gefunden', true); return; }
  const added = await call('skins:addData', { name: r.name || name.trim(), data: r.skin, slim: r.slim }).catch(() => null);
  if (added) await afterSkinsAdded([added]);
}

// Hineingezogene PNG-Dateien landen in der Skin-Bibliothek
async function dropSkins(paths) {
  let added = [];
  try { added = await call('skins:addPaths', paths); } catch { return; }
  if (view !== 'skins') setView('skins');
  await afterSkinsAdded(added);
}

// Skin für die Startseite: gewählter Bibliotheks-Skin, sonst null (dann der Konto-Skin)
async function homeLibrarySkin() {
  if (!S.homeSkinId) return null;
  const skin = await call('skins:get', S.homeSkinId, true).catch(() => null);
  return skin ? { name: S.playerName || (account && account.name) || skin.name, slim: skin.slim, skin: skin.data, cape: null } : null;
}

