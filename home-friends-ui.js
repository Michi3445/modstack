let homeFriendsLayer;
let homeFriendsLoading;
const homeFriendModels = new Map();

function disposeHomeFriendSkins() {
  homeFriendsLayer = undefined;
  for (const model of homeFriendModels.values()) { model.viewer?.dispose(); model.tile.remove(); }
  homeFriendModels.clear();
  document.querySelectorAll('.home-friends-more').forEach((more) => more.remove());
}

function mountHomeFriendSkins(layer) {
  disposeHomeFriendSkins();
  if (S.showFriendsSkins === false || !layer || !window.skinview3d) return;
  homeFriendsLayer = layer;
  refreshHomeFriendSkins();
}

// Bildrate der 3D-Figuren begrenzen: im Vordergrund flüssig, sonst sparsam.
// Versteckte Fenster zeichnen ohnehin nicht (requestAnimationFrame pausiert).
function limitViewerFps(viewer, focusedFps, backgroundFps = 8) {
  const draw = viewer.draw.bind(viewer);
  let last = 0;
  viewer.draw = function () {
    const now = performance.now();
    const fps = document.hasFocus() ? focusedFps : backgroundFps;
    if (now - last >= 1000 / fps - 4) { last = now; draw(); return; }
    this.animationID = requestAnimationFrame(() => this.draw());
  };
}

const HOME_FRIEND_SLOTS = 6;
// Plätze: gerade = links, ungerade = rechts; 0/1 innen, 2/3 außen, 4/5 ganz außen.
// Online-Freunde füllen zuerst die Plätze in Gesprächsgruppen (links zwei, rechts zwei, dann außen).
const HOME_FRIEND_ORDER = [0, 2, 1, 3, 4, 5];
const isLeftSlot = (slot) => slot % 2 === 0;

// Online/Offline und "spielt gerade" an einer Figur aktualisieren
function setHomeFriendState(model, entry) {
  const online = !!entry.status;
  const pack = online && typeof entry.status.pack === 'string' ? entry.status.pack.trim() : '';
  model.online = online;
  model.packName = pack;
  model.tile.classList.toggle('offline', !online);
  model.tile.title = entry.name + (online ? ' · Online' + (pack ? ' · spielt ' + pack + ' · Klicken zum Mitspielen' : '') : ' · Offline');
  model.pack.textContent = pack ? 'spielt ' + pack : (online ? '' : 'offline');
  model.pack.hidden = !model.pack.textContent;
}

// Blickrichtung: Online-Freunde einer Seite drehen sich zueinander, ein einzelner schaut zur Mitte
function updateHomeFriendFacing() {
  const models = [...homeFriendModels.values()];
  for (const model of models) {
    if (!model.online) { model.facing = 0; continue; }
    const left = isLeftSlot(model.slot);
    const side = models.filter((other) => other.online && isLeftSlot(other.slot) === left);
    const inner = model.slot < 2;
    // Figur schaut nach +x (rechts) bei positivem Winkel
    if (side.length === 1) model.facing = left ? 0.5 : -0.5;
    else model.facing = (left ? 1 : -1) * (inner ? -0.65 : 0.6);
  }
}

// "+N" für Freunde, die keinen Platz mehr haben; öffnet die Freundesliste
function drawHomeFriendsMore(layer, count) {
  let more = layer.querySelector('.home-friends-more');
  if (count <= 0) { more?.remove(); return; }
  if (!more) {
    more = document.createElement('button');
    more.type = 'button'; more.className = 'home-friends-more';
    more.onclick = () => setView('friends');
    layer.append(more);
  }
  more.textContent = '+' + count + (count === 1 ? ' weiterer Freund' : ' weitere Freunde');
}

// ---------- Bewegungen der Freundesfiguren ----------
// Jede Geste liefert eine Zielhaltung (Winkel in Bogenmaß). Sie wird weich ein- und ausgeblendet.
// Arme: x negativ = nach vorne/oben, rechter Arm z negativ = nach außen, linker Arm z positiv = nach außen.
const FRIEND_PARTS = ['head', 'body', 'rightArm', 'leftArm', 'rightLeg', 'leftLeg'];
const wave = (t, f, a = 1) => Math.sin(t * f) * a;
const FRIEND_GESTURES = {
  // Reden
  erklaeren: [2.6, (p, t, o) => { o.rightArm = [-0.7 + wave(t, 6, 0.22), 0, -0.15]; o.head = [wave(t, 7, 0.05), wave(t, 2.2, 0.12), 0]; }],
  beideHaende: [2.8, (p, t, o) => { o.rightArm = [-0.6 + wave(t, 5, 0.2), 0, -0.25]; o.leftArm = [-0.6 - wave(t, 5, 0.2), 0, 0.25]; o.head = [wave(t, 6, 0.04), 0, wave(t, 2, 0.06)]; }],
  zeigen: [2.2, (p, t, o) => { o.rightArm = [-1.45, 0, -0.05 + wave(t, 9, 0.03)]; o.head = [-0.08, 0, 0]; o.body = [0.04, 0, 0]; }],
  schulterzucken: [1.8, (p, t, o) => { const k = Math.sin(Math.min(1, p * 2.2) * Math.PI); o.rightArm = [-0.3, 0, -0.55 * k - 0.1]; o.leftArm = [-0.3, 0, 0.55 * k + 0.1]; o.head = [0, 0, 0.22 * k]; }],
  lachen: [2.2, (p, t, o) => { o.head = [-0.35 + wave(t, 18, 0.05), 0, 0]; o.body = [-0.05 + wave(t, 18, 0.03), 0, 0]; o.rightArm = [-0.35, 0, -0.1]; o.leftArm = [-0.35, 0, 0.1]; }],
  aufgeregt: [2.0, (p, t, o) => { o.y = Math.abs(wave(t, 9, 1.6)); o.rightArm = [-2.6, 0, -0.2]; o.leftArm = [-2.6, 0, 0.2]; }],
  winken: [2.4, (p, t, o) => { o.rightArm = [-0.25, 0, -2.5 + wave(t, 10, 0.35)]; o.head = [0, 0, -0.1]; }],
  // Zuhören
  nicken: [1.8, (p, t, o) => { o.head = [0.12 + wave(t, 9, 0.16), 0, 0]; }],
  kopfNeigen: [2.2, (p, t, o) => { o.head = [0.05, 0.15, 0.3]; }],
  kopfKratzen: [2.4, (p, t, o) => { o.rightArm = [-2.4, 0, 0.45 + wave(t, 14, 0.08)]; o.head = [0.12, 0, -0.15]; }],
  armeVerschraenkt: [3.2, (p, t, o) => { o.rightArm = [-0.85, 0, 0.55]; o.leftArm = [-0.85, 0, -0.55]; o.head = [-0.05, 0, 0]; }],
  umschauen: [3.0, (p, t, o) => { o.head = [0, Math.sin(p * Math.PI * 2) * 0.75, 0]; }],
  gewichtVerlagern: [2.6, (p, t, o) => { o.body = [0, 0, 0.06]; o.rightLeg = [0, 0, 0.08]; o.leftLeg = [0, 0, 0.08]; o.head = [0, 0, -0.06]; }],
  strecken: [2.6, (p, t, o) => { o.rightArm = [-3.0, 0, -0.25]; o.leftArm = [-3.0, 0, 0.25]; o.head = [-0.3, 0, 0]; o.body = [-0.06, 0, 0]; }],
  facepalm: [2.2, (p, t, o) => { o.rightArm = [-2.1, 0, 0.75]; o.head = [0.35, 0, 0]; }],
};
const FRIEND_TALK = ['erklaeren', 'erklaeren', 'beideHaende', 'zeigen', 'schulterzucken', 'lachen', 'aufgeregt', 'winken'];
const FRIEND_LISTEN = ['nicken', 'nicken', 'kopfNeigen', 'kopfKratzen', 'armeVerschraenkt', 'umschauen', 'gewichtVerlagern', 'lachen', 'facepalm'];
const FRIEND_SOLO = ['winken', 'umschauen', 'strecken', 'kopfKratzen', 'gewichtVerlagern', 'nicken', 'aufgeregt'];
const pick = (list, not) => { const options = list.filter((item) => item !== not); return options[Math.floor(Math.random() * options.length)]; };

function playFriendGesture(model, name) {
  if (!FRIEND_GESTURES[name]) return;
  model.gesture = { name, start: model.clock ?? 0, dur: FRIEND_GESTURES[name][0] * (0.85 + Math.random() * 0.3) };
  model.lastGesture = name;
}

function homeFriendAnimation(model) {
  const seed = Math.random() * 10;
  let yaw = model.facing || 0;
  const ease = (p, d) => { const e = Math.min(1, Math.min(p * d, (1 - p) * d) / 0.4); return e * e * (3 - 2 * e); };
  return new skinview3d.FunctionAnimation((player, t, delta) => {
    model.clock = t;
    const s = player.skin;
    const time = t + seed;
    yaw += ((model.facing || 0) - yaw) * Math.min(1, delta * 2.5);
    player.rotation.y = yaw;
    // Grundhaltung
    const pose = { head: [0, 0, 0], body: [0, 0, 0], rightArm: [0, 0, 0], leftArm: [0, 0, 0], rightLeg: [0, 0, 0], leftLeg: [0, 0, 0], y: 0 };
    if (!model.online) {
      // Offline: dösen, Kopf sinkt langsam und hebt sich kurz
      const doze = (Math.sin(time * 0.45) + 1) / 2;
      pose.head = [0.25 + doze * 0.2, 0, wave(time, 0.3, 0.06)];
      pose.rightArm = [0.05, 0, -0.04]; pose.leftArm = [0.05, 0, 0.04];
      pose.body = [0.04 + doze * 0.03, 0, 0];
    } else {
      const br = (Math.sin(time * 1.9) + 1) / 2;
      pose.rightArm = [wave(time, 0.8, 0.05), 0, -(0.05 + br * 0.06)];
      pose.leftArm = [-wave(time, 0.8, 0.05), 0, 0.05 + br * 0.06];
      pose.head = [-br * 0.03, wave(time, 0.37, 0.08), wave(time, 0.23, 0.03)];
      const g = model.gesture;
      if (g) {
        const p = (t - g.start) / g.dur;
        if (p >= 1 || p < 0) model.gesture = null;
        else {
          const w = ease(p, g.dur);
          const target = {};
          FRIEND_GESTURES[g.name][1](p, t - g.start, target);
          for (const part of FRIEND_PARTS) if (target[part]) pose[part] = pose[part].map((v, i) => v + (target[part][i] - v) * w);
          if (target.y) pose.y = target.y * w;
        }
      }
    }
    for (const part of FRIEND_PARTS) s[part].rotation.set(...pose[part]);
    player.position.y = pose.y;
  });
}

// Gespräche: in jeder Gruppe gestikuliert abwechselnd einer, die anderen reagieren
const homeFriendLastSpeaker = {};
function animateHomeFriends() {
  if (!homeFriendsLayer?.isConnected || document.hidden || S.animations === false) return;
  const models = [...homeFriendModels.values()].filter((model) => model.online && model.viewer && model.tile.isConnected && model.tile.offsetParent);
  for (const left of [true, false]) {
    const group = models.filter((model) => isLeftSlot(model.slot) === left && !model.gesture);
    if (!group.length) continue;
    const all = models.filter((model) => isLeftSlot(model.slot) === left);
    if (all.length === 1) { if (Math.random() < 0.45) playFriendGesture(group[0], pick(FRIEND_SOLO, group[0].lastGesture)); continue; }
    if (Math.random() < 0.15) continue;
    const speakers = group.filter((model) => model !== homeFriendLastSpeaker[left]);
    const speaker = speakers[Math.floor(Math.random() * speakers.length)] || group[0];
    homeFriendLastSpeaker[left] = speaker;
    playFriendGesture(speaker, pick(FRIEND_TALK, speaker.lastGesture));
    for (const listener of group) if (listener !== speaker && Math.random() < 0.55) playFriendGesture(listener, pick(FRIEND_LISTEN, listener.lastGesture));
  }
}

async function refreshHomeFriendSkins() {
  const layer = homeFriendsLayer;
  if (!layer?.isConnected || homeFriendsLoading === layer || document.hidden) return;
  homeFriendsLoading = layer;
  try {
    const friends = await api.invoke('friends:list');
    if (homeFriendsLayer !== layer || !layer.isConnected) return;
    // Online-Freunde zuerst in Gesprächsgruppen, freie Plätze (falls eingeschaltet) mit Offline-Freunden
    const valid = friends.filter((entry) => entry.accepted && /^[A-Za-z0-9_]{3,16}$/.test(entry.name));
    const online = valid.filter((entry) => entry.status);
    const offline = S.showOfflineFriends === false ? [] : valid.filter((entry) => !entry.status);
    const shown = [];
    online.slice(0, HOME_FRIEND_SLOTS).forEach((entry, i) => shown.push([HOME_FRIEND_ORDER[i], entry]));
    const free = [0, 1, 2, 3, 4, 5].filter((slot) => !shown.some(([used]) => used === slot));
    offline.slice(0, free.length).forEach((entry, i) => shown.push([free[i], entry]));
    drawHomeFriendsMore(layer, online.length + offline.length - shown.length);
    const keep = new Set(shown.map(([, entry]) => entry.uid));
    for (const [uid, model] of homeFriendModels) {
      if (!keep.has(uid) || !shown.some(([, entry]) => entry.uid === uid && entry.name === model.name)) {
        model.viewer?.dispose(); model.tile.remove(); homeFriendModels.delete(uid);
      }
    }
    for (const [slot, entry] of shown) {
      const known = homeFriendModels.get(entry.uid);
      if (known?.layer === layer) { known.slot = slot; known.tile.dataset.position = slot; setHomeFriendState(known, entry); }
    }
    updateHomeFriendFacing();
    for (const [slot, entry] of shown) {
      if (homeFriendsLayer !== layer) return;
      const known = homeFriendModels.get(entry.uid);
      if (known?.layer === layer) continue;
      if (known) { known.viewer?.dispose(); known.tile.remove(); }
      const tile = document.createElement('button');
      tile.type = 'button'; tile.className = 'home-friend-skin'; tile.dataset.position = slot;
      tile.setAttribute('aria-label', 'Profil von ' + entry.name);
      tile.onclick = () => showFriendLibrary(entry);
      const label = document.createElement('span'); label.textContent = entry.name;
      const pack = document.createElement('small'); pack.className = 'home-friend-pack';
      const model = { tile, name: entry.name, pack, layer, slot };
      setHomeFriendState(model, entry);
      homeFriendModels.set(entry.uid, model);
      updateHomeFriendFacing();
      try {
        const skin = await api.invoke('mc:skin', { name: entry.name });
        if (homeFriendsLayer !== layer) { if (homeFriendModels.get(entry.uid) === model) homeFriendModels.delete(entry.uid); return; }
        if (!skin?.skin) { homeFriendModels.delete(entry.uid); continue; }
        const canvas = document.createElement('canvas');
        // Klickfläche genau über der Figur (wird laufend an die Bewegung angepasst)
        const hit = document.createElement('i'); hit.className = 'hf-hit';   // Klick landet über das Elternelement bei tile.onclick
        model.hit = hit;
        tile.append(canvas, hit, label, pack); layer.append(tile);
        const viewer = new skinview3d.SkinViewer({ canvas, width: 105, height: 162 });
        limitViewerFps(viewer, 30);
        model.viewer = viewer;
        viewer.fov = 45; viewer.zoom = 0.84;
        viewer.controls.enabled = false;
        viewer.camera.position.set(0, 5, 50);
        viewer.camera.lookAt(0, 0, 0);
        await viewer.loadSkin(skin.skin, { model: skin.slim ? 'slim' : 'default' });
        if (S.animations === false) viewer.playerObject.rotation.y = model.facing || 0;
        else viewer.animation = homeFriendAnimation(model);
      } catch {
        model.viewer?.dispose(); tile.remove(); homeFriendModels.delete(entry.uid);
      }
    }
  } catch {
    if (homeFriendsLayer === layer) {
      disposeHomeFriendSkins();
      homeFriendsLayer = layer;
    }
  }
  finally { if (homeFriendsLoading === layer) homeFriendsLoading = undefined; }
}

// Die Figur füllt ihr Bild nicht aus und bewegt sich: die Klickfläche folgt ihrem sichtbaren Umriss
function updateHomeFriendHitbox(model) {
  const { viewer, hit } = model;
  if (!viewer || !hit || !hit.isConnected) return;
  const canvas = viewer.canvas, V = viewer.camera.position.constructor;
  viewer.playerObject.updateMatrixWorld(true);
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  const w = canvas.clientWidth, h = canvas.clientHeight;
  viewer.playerObject.traverseVisible((obj) => {
    const g = obj.geometry;
    if (!obj.isMesh || !g) return;
    if (!g.boundingBox) g.computeBoundingBox();
    const b = g.boundingBox;
    for (const cx of [b.min.x, b.max.x]) for (const cy of [b.min.y, b.max.y]) for (const cz of [b.min.z, b.max.z]) {
      const v = new V(cx, cy, cz).applyMatrix4(obj.matrixWorld).project(viewer.camera);
      const px = (v.x + 1) / 2 * w, py = (1 - v.y) / 2 * h;
      x0 = Math.min(x0, px); x1 = Math.max(x1, px); y0 = Math.min(y0, py); y1 = Math.max(y1, py);
    }
  });
  if (!Number.isFinite(x0)) return;
  const pad = 4;
  x0 = Math.max(0, x0 - pad); y0 = Math.max(0, y0 - pad); x1 = Math.min(w, x1 + pad); y1 = Math.min(h, y1 + pad);
  hit.style.cssText = `left:${canvas.offsetLeft + x0}px;top:${canvas.offsetTop + y0}px;width:${x1 - x0}px;height:${y1 - y0}px`;
}
setInterval(() => { if (!document.hidden && view === 'home') for (const model of homeFriendModels.values()) updateHomeFriendHitbox(model); }, 250);

setInterval(refreshHomeFriendSkins, 25000);
setInterval(animateHomeFriends, 1600);
api.onFriendChat(() => refreshHomeFriendSkins());
