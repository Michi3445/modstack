// ---------- Skins: Bibliothek mit 3D-Vorschau ----------
// Echte Skin-Änderung geht nur über das Microsoft-Konto. Modstack sammelt die Skins, zeigt sie in 3D
// und bereitet das Übernehmen auf minecraft.net vor (Datei im Explorer + Skin-Seite öffnen).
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

async function mountSkinPreview(host, skin) {
  disposeSkinPreview();
  host.innerHTML = '';
  if (!window.skinview3d) { host.innerHTML = '<div class="noskin">3D-Vorschau nicht verfügbar.</div>'; return; }
  const canvas = document.createElement('canvas'); host.appendChild(canvas);
  const v = new skinview3d.SkinViewer({ canvas, width: 280, height: 320 });
  limitViewerFps(v, 60, 10);
  skinPreview = v;
  try { await v.loadSkin(skin.data, { model: skin.slim ? 'slim' : 'default' }); } catch {}
  if (skin.cape && S.showCape !== false) { try { await v.loadCape(skin.cape); } catch {} }
  v.fov = 50; v.zoom = 0.78;
  const d = v.camera.position.length() || 60, a = -0.5;
  v.camera.position.set(Math.sin(a) * d, 6, Math.cos(a) * d); v.camera.lookAt(0, 0, 0); if (v.controls.update) v.controls.update();
  v.controls.enableZoom = false; v.controls.enablePan = false;
  v.autoRotate = S.animations !== false; v.autoRotateSpeed = 0.6;
  if (S.animations !== false && skinview3d.IdleAnimation) v.animation = new skinview3d.IdleAnimation();
}

async function loadCurrentSkin() {
  const useUuid = !S.playerName && account && account.uuid;
  const name = S.playerName || (account && account.name);
  if (!useUuid && !name) return null;
  try {
    const r = await call('mc:skin', useUuid ? { uuid: account.uuid } : { name }, true);
    return r && r.skin ? { id: 'current', name: r.name || name, slim: r.slim, data: r.skin, cape: r.cape, current: true } : null;
  } catch { return null; }
}

async function renderSkins() {
  const c = $('#content');
  c.innerHTML = `<div class="skins">
    <div class="skins-head"><div><h2>Skins</h2><p class="muted">Sammle Skins, sieh sie dir in 3D an und übernimm sie mit zwei Klicks auf minecraft.net. PNG-Dateien kannst du einfach hier hineinziehen.</p></div>
      <div class="skins-add"><button class="primary" id="skAddFile">+ Skin-Datei</button><button class="ghost" id="skAddPlayer">Skin eines Spielers holen …</button></div></div>
    <div class="skins-body">
      <div class="skins-stage card"><div id="skView" class="skins-view"><span class="spin"></span></div><div id="skInfo"></div></div>
      <div class="skins-grid" id="skGrid"></div>
    </div></div>`;
  $('#skAddFile').onclick = async () => { const added = await call('skins:addFile').catch(() => []); await afterSkinsAdded(added); };
  $('#skAddPlayer').onclick = addPlayerSkin;
  const [list, current] = await Promise.all([call('skins:list', undefined, true).catch(() => []), skinCurrent ? Promise.resolve(skinCurrent) : loadCurrentSkin(), S.msLogin === true && !msState ? refreshMsState() : null]);
  if (view !== 'skins') return;
  skinList = list; skinCurrent = current;
  const all = allSkins();
  if (!all.some((s) => s.id === skinSel)) skinSel = (S.homeSkinId && all.some((s) => s.id === S.homeSkinId)) ? S.homeSkinId : (all[0] && all[0].id);
  drawSkinGrid(); drawSkinStage();
}

const allSkins = () => (skinCurrent ? [skinCurrent] : []).concat(skinList);

function drawSkinGrid() {
  const grid = $('#skGrid'); if (!grid) return;
  grid.innerHTML = '';
  const all = allSkins();
  if (!all.length) { grid.innerHTML = '<div class="noskin">Noch keine Skins. Füge eine PNG-Datei hinzu oder hol dir den Skin eines Spielers.</div>'; return; }
  for (const skin of all) {
    const card = document.createElement('button'); card.type = 'button';
    card.className = 'skin-card' + (skin.id === skinSel ? ' on' : '');
    const cv = document.createElement('canvas'); cv.width = 64; cv.height = 128; card.appendChild(cv);
    const nm = document.createElement('b'); nm.textContent = skin.name; card.appendChild(nm);
    const tag = document.createElement('small');
    tag.textContent = skin.current ? 'Dein aktueller Skin' : (S.homeSkinId === skin.id ? 'Auf der Startseite' : (skin.slim ? 'Slim' : 'Classic'));
    card.appendChild(tag);
    drawSkinFront(cv, skin.data, skin.slim).catch(() => {});
    card.onclick = () => { if (skinSel === skin.id) return; skinSel = skin.id; drawSkinGrid(); drawSkinStage(); };
    grid.appendChild(card);
  }
}

function drawSkinStage() {
  const skin = allSkins().find((s) => s.id === skinSel), info = $('#skInfo');
  if (!skin) { disposeSkinPreview(); $('#skView').innerHTML = ''; info.innerHTML = ''; return; }
  mountSkinPreview($('#skView'), skin);
  const onHome = skin.current ? !S.homeSkinId : S.homeSkinId === skin.id;
  info.innerHTML = `<h3 id="skName"></h3>
    <div class="skins-model"><button type="button" data-m="classic">Classic</button><button type="button" data-m="slim">Slim</button></div>
    <div class="skins-acts">
      <button class="ghost" id="skHome">${onHome ? '✓ Auf der Startseite' : 'Auf Startseite zeigen'}</button>
      ${skin.current ? '<button class="ghost" id="skKeep">In Bibliothek speichern</button>' : (msReady() ? '<button class="primary" id="skWear">Jetzt anziehen</button><button class="ghost" id="skApply">Über minecraft.net übernehmen</button>' : '<button class="primary" id="skApply">Auf minecraft.net übernehmen</button>') + '<button class="ghost" id="skRename">Umbenennen</button><button class="danger" id="skDel">Löschen</button>'}
    </div>
    <p class="muted small" id="skNote"></p>`;
  $('#skName').textContent = skin.name;
  info.querySelectorAll('.skins-model button').forEach((b) => {
    b.classList.toggle('on', (b.dataset.m === 'slim') === !!skin.slim);
    b.disabled = !!skin.current;
    b.onclick = async () => {
      const slim = b.dataset.m === 'slim'; if (slim === !!skin.slim) return;
      const upd = await call('skins:update', { id: skin.id, slim }).catch(() => null); if (!upd) return;
      skinList = skinList.map((s) => s.id === upd.id ? upd : s); drawSkinGrid(); drawSkinStage();
    };
  });
  $('#skNote').textContent = skin.current
    ? 'Das ist der Skin, den dein Minecraft-Konto gerade trägt. Speichere ihn, damit du später zu ihm zurückwechseln kannst.'
    : msReady() ? '„Jetzt anziehen“ setzt den Skin sofort in deinem Minecraft-Konto (' + msState.profile.name + '). Im Spiel siehst du ihn nach dem nächsten Betreten einer Welt.'
    : 'Modstack darf deinen Skin nicht selbst ändern, dafür braucht es dein Microsoft-Konto. Beim Übernehmen öffnet sich die offizielle Skin-Seite und der Ordner mit der Datei: dort „Skin hochladen“ wählen, die Datei hineinziehen und speichern.';
  $('#skHome').onclick = async () => {
    S = await call('settings:set', { homeSkinId: skin.current ? null : skin.id });
    drawSkinGrid(); drawSkinStage();
    toast(skin.current ? 'Die Startseite zeigt wieder deinen aktuellen Skin' : '„' + skin.name + '“ wird auf der Startseite gezeigt');
  };
  if (skin.current) {
    $('#skKeep').onclick = async () => {
      const added = await call('skins:addData', { name: skin.name, data: skin.data, slim: skin.slim }).catch(() => null);
      if (added) { await afterSkinsAdded([added], true); toast('Aktueller Skin in der Bibliothek gespeichert'); }
    };
    return;
  }
  if ($('#skWear')) $('#skWear').onclick = async (e) => {
    const b = e.currentTarget; b.disabled = true; b.innerHTML = '<span class="spin"></span> Ziehe an ...';
    try {
      await call('ms:uploadSkin', { id: skin.id, slim: !!skin.slim });
      skinCurrent = null; toast('„' + skin.name + '“ ist jetzt dein Minecraft-Skin');
      if (S.homeSkinId === skin.id) S = await call('settings:set', { homeSkinId: null }, true).catch(() => S);
      skinSel = 'current'; renderSkins();
    } catch { b.disabled = false; b.textContent = 'Jetzt anziehen'; }
  };
  $('#skApply').onclick = async () => {
    if (await call('skins:apply', skin.id).catch(() => false)) toast('Skin-Seite geöffnet. Datei aus dem Explorer-Fenster hineinziehen' + (skin.slim ? ' und „Slim“ wählen.' : ' und „Classic“ wählen.'));
  };
  $('#skRename').onclick = async () => {
    const name = await ask({ title: 'Skin umbenennen', input: skin.name, okText: 'Speichern' });
    if (!name || !name.trim()) return;
    const upd = await call('skins:update', { id: skin.id, name }).catch(() => null);
    if (upd) { skinList = skinList.map((s) => s.id === upd.id ? upd : s); drawSkinGrid(); drawSkinStage(); }
  };
  $('#skDel').onclick = async () => {
    if (!await ask({ title: 'Skin löschen', text: '„' + skin.name + '“ aus der Bibliothek löschen?', okText: 'Löschen', danger: true })) return;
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

// ---------- Experimentell: Microsoft-Anmeldung für den direkten Skin-Wechsel ----------
let msState = null, msLogin = null;   // msLogin: laufende Anmeldung { userCode, uri }

async function refreshMsState() {
  msState = await call('ms:status', undefined, true).catch(() => null);
  return msState;
}
const msReady = () => S.msLogin === true && msState && msState.profile;

SET_BUILD.experimental = (c, search) => {
  c.appendChild(sec('Hinweis', 'Diese Funktionen sind neu und noch nicht fertig erprobt. Sie sind standardmäßig aus.'));
  c.appendChild(sec('Microsoft-Anmeldung für Skins', '', toggles([
    ['Skin direkt aus Modstack wechseln', 'Du meldest dich im Browser bei Microsoft an, Modstack sieht dein Passwort nie. Danach zieht „Jetzt anziehen“ einen Skin sofort im Spiel an.', S.msLogin === true,
      async (v) => { if (!v) await call('ms:logout', undefined, true).catch(() => {}); msState = null; msLogin = null; await setS({ msLogin: v }); }],
  ])));
  if (S.msLogin !== true) return;
  const id = document.createElement('input'); id.style.width = '340px'; id.spellcheck = false;
  id.placeholder = 'Modstack-App (Standard)'; id.value = S.msClientId || '';
  id.onchange = async () => { await call('ms:logout', undefined, true).catch(() => {}); msState = null; await setS({ msClientId: id.value.trim() }); };
  const idSec = sec('Eigene App-ID (optional)', 'Leer lassen: Modstack nutzt seine eigene Microsoft-App. Nur ausfüllen, wenn du eine eigene, von Mojang freigegebene Azure-App verwenden willst. Solange Mojang die Modstack-App noch nicht freigegeben hat, schlägt die Anmeldung mit einer Meldung fehl.', id);
  const links = idSec.appendChild(btns([['Azure-Portal öffnen', () => call('app:openUrl', 'https://portal.azure.com/#view/Microsoft_AAD_RegisteredApps/ApplicationsListBlade')], ['Freigabe bei Mojang beantragen', () => call('app:openUrl', 'https://aka.ms/mce-reviewappid')]]));
  links.style.marginTop = '8px';
  c.appendChild(idSec);
  const box = document.createElement('div');
  c.appendChild(sec('Konto', '', box));
  c.appendChild(sec('Minecraft direkt starten', '', toggles([
    ['Ohne Mojang-Launcher spielen', 'Spielen startet Minecraft direkt aus Modstack mit dem angemeldeten Microsoft-Konto, so wie Prism oder CurseForge. Fehlende Spieldateien und Java lädt Modstack selbst. Ist das aus, öffnet sich wie bisher der Launcher.', S.directLaunch === true, (v) => setS({ directLaunch: v })],
  ])));
  const draw = () => {
    box.replaceChildren();
    const line = document.createElement('p'); line.className = 'muted'; line.style.margin = '0 0 10px';
    box.appendChild(line);
    if (msLogin) {
      line.textContent = '';
      const strong = document.createElement('b'); strong.textContent = msLogin.userCode; strong.style.cssText = 'font-size:18px;letter-spacing:2px;color:var(--text)';
      line.append('Gib im Browser auf ' + msLogin.uri.replace(/^https?:\/\//, '') + ' diesen Code ein (schon kopiert): ', strong);
      box.appendChild(btns([['Browser erneut öffnen', () => call('app:openUrl', msLogin.uri)], ['Abbrechen', () => call('ms:cancel', undefined, true)]]));
      return;
    }
    if (!msState) { line.textContent = 'Prüfe Anmeldung …'; return; }
    if (msState.profile) {
      line.textContent = 'Angemeldet als ' + msState.profile.name + '.';
      box.appendChild(btns([['Abmelden', async () => { await call('ms:logout'); await refreshMsState(); draw(); toast('Von Microsoft abgemeldet'); }]]));
      return;
    }
    line.textContent = msState.error || 'Nicht angemeldet.';
    box.appendChild(btns([['Mit Microsoft anmelden', async (b) => {
      b.disabled = true;
      try { msLogin = await call('ms:login'); } catch { b.disabled = false; return; }
      draw();
      try { const p = await call('ms:loginWait', undefined, true); toast('Angemeldet als ' + p.name); }
      catch (e) { toast(errText(e), true); }
      msLogin = null; await refreshMsState();
      if ($('#setDlg').open) renderSettingsBody(); else draw();
      if (view === 'skins') drawSkinStage();
    }, 'primary']]));
  };
  draw();
  if (!search && !msLogin) refreshMsState().then(draw);
};
