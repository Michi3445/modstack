// ---------- Startseite ----------
let account, news, playtimes = {};
function playerName() { return (S.playerName || '').trim() || (account && account.name) || ''; }
const fmtPlay = (ticks) => {
  const s = Math.floor((ticks || 0) / 20);
  if (s < 60) return s ? '< 1 Min.' : '–';
  const h = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60);
  return h ? `${h} Std. ${m} Min.` : `${m} Min.`;
};

async function renderHome() {
  const c = $('#content');
  const last = insts.find((i) => i.id === S.last) || insts[0] || null;
  const name = playerName();
  const hour = new Date().getHours();
  const hi = hour < 11 ? 'Guten Morgen' : hour < 18 ? 'Hallo' : 'Guten Abend';
  const showDet = S.showDetails !== false && !!last;
  c.innerHTML = `<div class="home"${showDet ? '' : ' style="grid-template-columns:1fr"'}>
    <div class="home-l">
      ${roomHTML()}
      <div class="hero">
        <div class="home-hi">${hi}${name ? ',' : ''}</div>
        <div class="home-name" id="hName"></div>
        <div class="home-skins"><div class="friends-skins"></div><div class="skin" id="hSkin"></div></div>
        <div class="skinhint" id="hHint"></div>
        <div class="launch">
          <button class="go" id="hGo"><b>▶ SPIELEN</b><small id="hInst"></small></button>
          <button class="pick" id="hPick" title="Instanz wählen">▾</button>
        </div>
        <div id="hUpd"></div>
      </div>
      ${S.showCards === false || !insts.length ? '' : '<div class="icards-wrap"><div class="icards-h"><b>Deine Instanzen</b><span>Klicken zum Auswählen, Doppelklick zum Spielen</span></div><div class="icards" id="hCards"></div></div>'}
    </div>
    ${showDet ? '<div class="home-r" id="hDet"></div>' : ''}
  </div>`;
  document.querySelectorAll('.room canvas.rp').forEach((cv) => roomParticles(cv, cv.dataset.p));
  $('#hName').textContent = name || 'Willkommen';
  if (name && S.nameTag !== false && S.showSkin !== false) { $('#hName').style.display = 'none'; document.querySelector('.home-hi').textContent = hi + ', ' + name; }
  const sk = $('#hSkin');
  if (S.showSkin === false) { sk.style.display = 'none'; $('#hHint').style.display = 'none'; }
  else if (name) mountSkin(sk, name);
  else noSkinHint(sk, 'Melde dich mit deinem Microsoft-Konto an, dann erscheint hier dein Skin.', 'Anmelden');
  mountHomeFriendSkins(name && S.showSkin !== false ? c.querySelector('.friends-skins') : null);
  $('#hInst').textContent = last ? `${last.name} · ${last.mc} ${LNAME[last.loader] || ''}` : 'Noch keine Instanz';
  $('#hGo').onclick = () => last ? play(last) : newInstance();
  const pickItems = () => insts.length ? insts.map((i) => ({ l: `${i.name}  (${i.mc})`, a: () => pickHome(i) })) : [{ l: 'Neue Instanz ...', a: newInstance }];
  $('#hPick').onclick = (e) => { e.stopPropagation(); const r = e.currentTarget.getBoundingClientRect(); showAt(pickItems(), r.right - 230, r.bottom + 4); };
  $('#hPick').onmousedown = (e) => e.stopPropagation();
  fillHomeUpd($('#hUpd'));
  watchRoom();
  try { playtimes = await call('instances:playtimes', undefined, true); } catch {}
  placeRoom();
  if (view !== 'home') return;
  drawCards(last); placeRoom();
  if (showDet) drawDetails(last);
}

async function pickHome(i) {
  S = await call('settings:set', { last: i.id });
  $('#hInst').textContent = `${i.name} · ${i.mc} ${LNAME[i.loader] || ''}`;
  $('#hGo').onclick = () => play(i);
  drawCards(i);
  if (S.showDetails !== false) { if (!$('#hDet')) renderHome(); else drawDetails(i); }
}

function drawCards(sel) {
  const box = $('#hCards'); if (!box) return; box.innerHTML = '';
  const order = [...insts].sort((a, b) => new Date(b.lastPlayed || 0) - new Date(a.lastPlayed || 0) || a.name.localeCompare(b.name, 'de'));
  for (const i of order) {
    const d = document.createElement('div'); d.className = 'icard' + (sel && sel.id === i.id ? ' sel' : '');
    const nm = i.mods.filter((m) => kindOf(m) === 'mod').length, nu = updOf(i.id).length;
    d.innerHTML = `<div class="ava"></div><div class="ic-t"><b></b><span>${i.mc} · ${LNAME[i.loader] || i.loader}</span><span class="ic-m">${nm} Mods · ${fmtPlay(playtimes[i.id])}</span></div>${nu ? `<i class="upill">↑ ${nu}</i>` : ''}<button class="ic-play" title="Spielen">▶</button>`;
    ava(d.firstChild, i); d.querySelector('b').textContent = i.name;
    d.onclick = () => pickHome(i);
    d.ondblclick = () => play(i);
    d.querySelector('.ic-play').onclick = (e) => { e.stopPropagation(); play(i); };
    d.oncontextmenu = (e) => { e.preventDefault(); showAt(instItems(i), e.clientX, e.clientY); };
    box.appendChild(d);
  }
}

async function drawDetails(i) {
  const el = $('#hDet'); if (!el || !i) return;
  const nm = i.mods.filter((m) => kindOf(m) === 'mod').length;
  const ups = updOf(i.id);
  el.innerHTML = `<div class="det">
    <div class="det-h"><div class="ava big"></div><div style="min-width:0"><div class="det-name"></div>
      <div class="badges"><span class="badge">${i.mc}</span><span class="badge">${LNAME[i.loader] || i.loader}${i.loaderVersion ? ' ' + i.loaderVersion : ''}</span>${i.pack ? '<span class="badge">Modpack</span>' : ''}</div></div></div>
    <div class="det-play"><span>Spielzeit</span><b id="dPlay"><span class="spin"></span></b><small id="dPlaySub"></small></div>
    <div class="det-grid">
      <div><b>${nm}</b><span>Mods</span></div>
      <div><b>${i.mods.length - nm}</b><span>Pakete</span></div>
      <div><b id="dWorlds">…</b><span>Welten</span></div>
      <div><b id="dSize">…</b><span>Größe</span></div>
      <div><b id="dShots">…</b><span>Screenshots</span></div>
      <div><b>${i.ram ? (i.ram / 1024).toFixed(i.ram % 1024 ? 1 : 0) + ' GB' : 'Standard'}</b><span>RAM</span></div>
    </div>
    ${ups.length ? `<div class="det-upd" id="dUpd"><b>${ups.length} Update${ups.length > 1 ? 's' : ''} verfügbar</b><span>Anzeigen ›</span></div>` : ''}
    <div class="det-sec"><h4>Welten</h4><div id="dWorldList"><div class="det-empty"><span class="spin"></span></div></div></div>
    <div class="det-sec"><h4>Mods</h4><div class="det-mods" id="dMods"></div></div>
    <div class="home-screenshots"></div>
    ${i.notes ? '<div class="det-sec"><h4>Notizen</h4><div class="det-notes" id="dNotes"></div></div>' : ''}
    <div class="det-btns"><button class="ghost" id="dMan">Mods verwalten</button><button class="ghost" id="dSet">RAM &amp; Tasten</button><button class="ghost" id="dShare">Teilen</button></div>
  </div>`;
  ava(el.querySelector('.ava'), i);
  { const a = el.querySelector('.ava'); a.classList.add('editable'); a.title = 'Bild ändern'; a.onclick = () => openIconPicker(i); }
  el.querySelector('.det-name').textContent = i.name;
  drawRecentScreenshots(el.querySelector('.home-screenshots'), i);
  if (i.notes) $('#dNotes').textContent = i.notes;
  if ($('#dUpd')) $('#dUpd').onclick = () => { kindFilter = 'upd'; tab = 'mods'; select(i); };
  $('#dMan').onclick = () => { tab = 'mods'; select(i); };
  $('#dSet').onclick = () => openPackSettings(i);
  $('#dShare').onclick = () => openShare(i);
  // Mod-Icons
  const mb = $('#dMods'); const withIcon = i.mods.filter((m) => kindOf(m) === 'mod');
  if (!withIcon.length) mb.innerHTML = '<div class="det-empty">Noch keine Mods</div>';
  for (const m of withIcon.slice(0, 14)) {
    const t = document.createElement('div'); t.className = 'mic'; t.title = m.title + (m.version ? ' ' + m.version : '');
    if (m.icon) { const im = document.createElement('img'); im.src = m.icon; im.alt = ''; im.onerror = () => { im.remove(); t.textContent = m.title[0]; }; t.appendChild(im); } else t.textContent = (m.title[0] || '?').toUpperCase();
    mb.appendChild(t);
  }
  if (withIcon.length > 14) mb.insertAdjacentHTML('beforeend', `<div class="mic more">+${withIcon.length - 14}</div>`);
  // Details (Spielzeit, Welten)
  let d; try { d = await call('instances:details', i.id, true); } catch { return; }
  if (!$('#dPlay')) return;
  $('#dPlay').textContent = d.ticks ? fmtPlay(d.ticks) : 'Noch nicht gespielt';
  $('#dPlaySub').textContent = i.lastPlayed ? 'Zuletzt ' + fmtAgo(i.lastPlayed) : (d.ticks ? '' : 'Starte die Instanz über „Spielen“');
  $('#dWorlds').textContent = d.worlds.length; $('#dSize').textContent = fmtBytes(d.bytes); $('#dShots').textContent = d.screenshots;
  const wl = $('#dWorldList'); wl.innerHTML = '';
  if (!d.worlds.length) wl.innerHTML = '<div class="det-empty">Noch keine Welten</div>';
  for (const w of d.worlds.slice(0, 5)) {
    const r = document.createElement('div'); r.className = 'wrow';
    r.innerHTML = '<i>◍</i><div><b></b><span></span></div><em></em>';
    r.querySelector('b').textContent = w.name;
    r.querySelector('span').textContent = w.lastPlayed ? fmtAgo(w.lastPlayed) : '';
    r.querySelector('em').textContent = fmtPlay(w.ticks);
    r.onclick = () => call('instances:openSub', { id: i.id, sub: 'saves' });
    wl.appendChild(r);
  }
  if (d.worlds.length > 5) wl.insertAdjacentHTML('beforeend', `<div class="det-empty">und ${d.worlds.length - 5} weitere</div>`);
}

// ---------- 3D-Skin ----------
let skinViewer = null;
const mouse = { x: null, y: null };
window.addEventListener('mousemove', (e) => { mouse.x = e.clientX; mouse.y = e.clientY; });

// Zufaellige Aktionen: Dauer in Sekunden und Funktion (p = 0..1 Fortschritt, t = Sekunden seit Start, s = Skin-Teile)
const ACTIONS = {
  scratch: [2.6, (p, t, s, o) => { s.rightArm.rotation.x = -2.75 + Math.sin(t * 20) * 0.1; s.rightArm.rotation.z = -0.42; o.headX = 0.22; o.headZ = -0.2; }],
  wave: [2.2, (p, t, s) => { s.rightArm.rotation.x = 0; s.rightArm.rotation.z = -2.7 + Math.sin(t * 11) * 0.35; }],
  look: [3.2, (p, t, s, o) => { o.yaw = Math.sin(p * Math.PI * 2) * 1.0; o.headX = -0.1; }],
  nod: [1.2, (p, t, s, o) => { o.headX = Math.sin(t * 11) * 0.28; }],
  stretch: [2.2, (p, t, s, o) => { s.rightArm.rotation.z = -2.75; s.leftArm.rotation.z = 2.75; s.rightArm.rotation.x = 0.2; s.leftArm.rotation.x = 0.2; o.headX = -0.35; }],
  jump: [0.8, (p, t, s, o) => { o.y = Math.sin(p * Math.PI) * 3.2; s.rightArm.rotation.z = -0.5 * Math.sin(p * Math.PI); s.leftArm.rotation.z = 0.5 * Math.sin(p * Math.PI); }],
  shrug: [1.4, (p, t, s, o) => { s.rightArm.rotation.z = -0.55; s.leftArm.rotation.z = 0.55; s.rightArm.rotation.x = -0.35; s.leftArm.rotation.x = -0.35; o.headZ = 0.12; }],
};

function lifeAnimation(v) {
  const st = { yaw: 0, pitch: 0, act: null, actT: 0, next: 3 + Math.random() * 4 };
  const ease = (p, d) => { const e = Math.min(1, Math.min(p * d, (1 - p) * d) / 0.35); return e * e * (3 - 2 * e); };
  return new skinview3d.FunctionAnimation((player, t, delta) => {
    const s = player.skin;
    // Grundhaltung mit Atmen
    for (const k of ['head', 'body', 'rightArm', 'leftArm', 'rightLeg', 'leftLeg']) s[k].rotation.set(0, 0, 0);
    // Atmen: Brustkorb hebt sich, Arme gehen leicht nach aussen, Kopf wippt mit
    const br = (Math.sin(t * 1.9) + 1) / 2; // 0..1, etwa ein Atemzug alle 3,3 Sekunden
    s.rightArm.rotation.z = -(0.05 + br * 0.07); s.leftArm.rotation.z = 0.05 + br * 0.07;
    s.rightArm.rotation.x = Math.sin(t * 0.8) * 0.05; s.leftArm.rotation.x = -Math.sin(t * 0.8) * 0.05;
    s.body.scale.set(1 + br * 0.025, 1, 1 + br * 0.04);
    const bob = br * 0.35;
    player.position.y = 0;
    s.head.position.y = (s.__hy ??= s.head.position.y) + bob;
    s.rightArm.position.y = (s.__ry ??= s.rightArm.position.y) + bob * 0.6;
    s.leftArm.position.y = (s.__ly ??= s.leftArm.position.y) + bob * 0.6;

    // Wohin schaut die Maus? (relativ zur Kamera und zur Drehung der Figur)
    let tyaw = 0, tpitch = 0;
    const rect = v.canvas.getBoundingClientRect();
    if (mouse.x !== null && rect.width) {
      const dx = Math.max(-1, Math.min(1, (mouse.x - (rect.left + rect.width / 2)) / (window.innerWidth * 0.45)));
      const dy = Math.max(-1, Math.min(1, (mouse.y - (rect.top + rect.height * 0.22)) / (window.innerHeight * 0.5)));
      const cam = v.camera.position;
      let yaw = Math.atan2(cam.x, cam.z) + dx * 0.9 - player.rotation.y;
      yaw = Math.atan2(Math.sin(yaw), Math.cos(yaw));
      tyaw = Math.max(-1.1, Math.min(1.1, yaw));
      tpitch = dy * 0.55;
    }

    // Zufaellige Aktion
    const o = {};
    if (window.__forceAct && ACTIONS[window.__forceAct]) { st.act = window.__forceAct; st.actT = t; window.__forceAct = null; }
    if (!st.act && t > st.next && S.skinActions !== false) { const keys = Object.keys(ACTIONS); st.act = keys[Math.floor(Math.random() * keys.length)]; st.actT = t; }
    let w = 0;
    if (st.act) {
      const [dur, fn] = ACTIONS[st.act];
      const p = (t - st.actT) / dur;
      if (p >= 1) { st.act = null; st.next = t + 5 + Math.random() * 7; }
      else {
        w = ease(p, dur);
        const base = { ra: s.rightArm.rotation.clone(), la: s.leftArm.rotation.clone() };
        fn(p, t - st.actT, s, o);
        // weich ueberblenden
        s.rightArm.rotation.set(base.ra.x + (s.rightArm.rotation.x - base.ra.x) * w, 0, base.ra.z + (s.rightArm.rotation.z - base.ra.z) * w);
        s.leftArm.rotation.set(base.la.x + (s.leftArm.rotation.x - base.la.x) * w, 0, base.la.z + (s.leftArm.rotation.z - base.la.z) * w);
        if (o.y) player.position.y = o.y;
        if (o.yaw !== undefined) tyaw = tyaw * (1 - w) + o.yaw * w;
        if (o.headX !== undefined) tpitch = tpitch * (1 - w) + o.headX * w;
      }
    }
    const k = Math.min(1, delta * 7);
    st.yaw += (tyaw - st.yaw) * k; st.pitch += (tpitch - st.pitch) * k;
    s.head.rotation.y = st.yaw; s.head.rotation.x = st.pitch - br * 0.04; s.head.rotation.z = (o.headZ || 0) * w;
    s.body.rotation.y = st.yaw * 0.15;
  });
}

// Platzhalter statt Skin, optional mit Knopf zu Einstellungen > Minecraft-Konto
function noSkinHint(sk, text, buttonLabel) {
  const box = document.createElement('div'); box.className = 'noskin';
  const p = document.createElement('div'); p.textContent = text; box.append(p);
  if (buttonLabel) {
    const b = document.createElement('button');
    Object.assign(b, { type: 'button', className: 'primary sm', textContent: buttonLabel });
    b.onclick = () => openSettings('general'); box.append(b);
  }
  sk.replaceChildren(box);
}

async function mountSkin(sk, name) {
  if (skinViewer) { try { skinViewer.dispose(); } catch {} skinViewer = null; }
  sk.innerHTML = '<span class="spin"></span>';
  let data = null;
  const useUuid = !S.playerName && account && account.uuid;
  try { data = await homeLibrarySkin(); } catch {}
  if (!data) { try { data = await call('mc:skin', useUuid ? { uuid: account.uuid } : { name }, true); } catch {} }
  if (view !== 'home' || !document.body.contains(sk)) return;
  if (!window.skinview3d || !data || !data.skin) {
    if (data) noSkinHint(sk, 'Skin konnte nicht geladen werden.');
    else noSkinHint(sk, 'Skin konnte nicht geladen werden. Prüfe deine Internetverbindung und den Spielernamen im Minecraft-Konto.', 'Konto öffnen');
    return;
  }
  sk.innerHTML = '';
  const canvas = document.createElement('canvas'); sk.appendChild(canvas);
  const v = new skinview3d.SkinViewer({ canvas, width: 300, height: 360 });
  limitViewerFps(v, 60, 10);
  skinViewer = v;
  try { await v.loadSkin(data.skin, { model: data.slim ? 'slim' : 'default' }); } catch {}
  if (data.cape && S.showCape !== false) { try { await v.loadCape(data.cape); } catch {} }
  v.fov = 50; v.zoom = 0.72;
  if (S.nameTag !== false && skinview3d.NameTagObject) { try { v.nameTag = new skinview3d.NameTagObject(data.name || name, { textStyle: 'white', backgroundStyle: 'rgba(0,0,0,0.45)', font: '44px "Segoe UI", Arial, sans-serif' }); } catch {} }
  if (v.resetCameraPose) v.resetCameraPose();
  { // Kamera leicht seitlich und etwas von oben: Figur steht leicht schraeg
    const d = v.camera.position.length() || 60, a = -0.55;
    v.camera.position.set(Math.sin(a) * d, 7, Math.cos(a) * d); v.camera.lookAt(0, 0, 0); if (v.controls.update) v.controls.update();
  }
  v.controls.enableZoom = false; v.controls.enablePan = false;
  v.autoRotate = false;
  v.animation = S.animations === false ? null : lifeAnimation(v);
  $('#hHint').textContent = 'Mit der Maus ziehen zum Drehen';
}
