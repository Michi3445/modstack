// ---------- Teilen ----------
// Server-Ordner aus einer Instanz erstellen
async function makeServerPack(i) {
  if (!i || busy) return;
  const ok = await ask({
    title: 'Server-Paket erstellen',
    text: 'Modstack legt einen Ordner mit Server-Loader, den Mods, der Konfiguration und einer start.bat an.\nMods, die nur für den Client gedacht sind, werden weggelassen.\nDie Anleitung steht danach in „LIES MICH.txt“.',
    okText: 'Ordner wählen',
  });
  if (!ok) return;
  let result;
  try { result = await work('Erstelle Server-Paket …', () => call('instances:serverPack', i.id)); } catch { return; }
  if (!result) return;
  toast('Server-Ordner erstellt: ' + result.mods + ' Mods' + (result.clientOnly ? ', ' + result.clientOnly + ' Client-Mods weggelassen' : ''));
}

let shareInst = null, shareCode = null;
async function openShare(i) {
  if (!i || document.querySelector('dialog[open]')) return;
  shareInst = i; shareCode = null;
  ava($('#shAva'), i); $('#shName').textContent = i.name;
  $('#shInfo').textContent = `Minecraft ${i.mc} · ${LNAME[i.loader] || i.loader} · ${i.mods.length === 1 ? '1 Mod' : i.mods.length + ' Mods und Pakete'}`;
  $('#shSkip').textContent = ''; $('#shSkip').className = '';
  const copy = $('#shCopy'); copy.disabled = true; copy.innerHTML = '<span class="spin"></span> Wird erstellt';
  // Gemeinsames Pack: schon verbunden oder neu verbinden
  const syncState = $('#shSyncState'), syncBtn = $('#shSyncBtn');
  if (i.sync && S.packSync !== false) {
    const data = packSyncState.get(i.id);
    syncState.textContent = '✓ Schon verbunden' + (data ? ' mit ' + chatLabel(data.chat) + ' · Version ' + data.revision : '');
    syncState.className = 'ok';
    syncBtn.textContent = 'Pack-Status ansehen'; syncBtn.className = 'ghost';
  } else {
    syncState.textContent = S.packSync === false ? 'In den Optionen ausgeschaltet (Freunde → Gemeinsame Packs).' : '';
    syncState.className = '';
    syncBtn.textContent = 'Freund oder Gruppe wählen'; syncBtn.className = 'primary';
    syncBtn.disabled = S.packSync === false;
  }
  $('#shareDlg').showModal(); document.activeElement && document.activeElement.blur();
  try {
    const r = await call('share:code', i.id, true);
    if (shareInst !== i) return;
    shareCode = r.code; $('#shCode').value = r.code;
    copy.disabled = false; copy.textContent = 'Code kopieren';
    const notes = [];
    if (r.skipped.length) notes.push(`${r.skipped.length} nicht dabei, weil nicht auf Modrinth (${r.skipped.slice(0, 2).join(', ')}${r.skipped.length > 2 ? ' …' : ''}). Nimm dafür die Datei.`);
    if (!r.iconInCode) notes.push('Das eigene Bild passt nicht in den Code, in der Datei ist es dabei.');
    $('#shSkip').textContent = notes.length ? notes.join(' ') : (r.included === 1 ? '✓ Der Mod ist im Code.' : '✓ Alle ' + r.included + ' Mods und Pakete sind im Code.');
    $('#shSkip').className = notes.length ? 'warn' : 'ok';
  } catch (error) {
    copy.textContent = 'Nicht möglich';
    $('#shSkip').textContent = errText(error); $('#shSkip').className = 'warn';
  }
}
$('#shCopy').onclick = async () => {
  if (!shareCode) return;
  try { await navigator.clipboard.writeText(shareCode); } catch { const t = $('#shCode'); t.hidden = false; t.select(); document.execCommand('copy'); t.hidden = true; }
  $('#shCopy').textContent = '✓ Kopiert'; setTimeout(() => { $('#shCopy').textContent = 'Code kopieren'; }, 1800);
  toast('Code kopiert. Jetzt einfach bei Discord oder WhatsApp einfügen.');
};
$('#shFile').onclick = async () => {
  const b = $('#shFile'); b.disabled = true; b.innerHTML = '<span class="spin"></span> Erstelle';
  try {
    const r = await work('Speichere Modpack-Datei …', () => call('share:exportMrpack', { id: shareInst.id, includeConfig: $('#shCfg').checked }));
    if (r) toast(`Datei gespeichert: ${r.linked + r.embedded} Dateien`);
  } catch {}
  b.disabled = false; b.textContent = '.mrpack speichern';
};
$('#shCfZip').onclick = async () => {
  const b = $('#shCfZip'); b.disabled = true; b.innerHTML = '<span class="spin"></span> Erstelle';
  try {
    const r = await work('Speichere CurseForge-ZIP …', () => call('share:exportCurseForge', { id: shareInst.id, includeConfig: $('#shCfg').checked }));
    if (r) toast(`ZIP gespeichert: ${r.linked + r.embedded} Dateien` + (r.missing.length ? `. Nicht gefunden: ${r.missing.slice(0, 3).join(', ')}` : ''), r.missing.length ? 'hint' : undefined);
  } catch {}
  b.disabled = false; b.textContent = 'ZIP für CurseForge';
};
$('#shServer').onclick = () => {
  const i = shareInst;
  $('#shareDlg').close();
  makeServerPack(i);
};
$('#shClose').onclick = () => $('#shareDlg').close();
$('#shSyncBtn').onclick = async () => {
  const i = shareInst;
  $('#shareDlg').close();
  if (i.sync) { openPackSettings(i); return; }
  try { await setupPackSync(i); }
  catch (error) {
    if (/anmelden|Melde dich/i.test(errText(error))) { toast('Melde dich zuerst unter Freunde an, dann kannst du Packs gemeinsam spielen.', 'hint'); setView('friends'); }
    else toast(errText(error), true);
  }
};
$('#shFriend').onclick = () => {
  friendShareInstance = shareInst.id;
  activeFriendChat = undefined;
  $('#shareDlg').close();
  setView('friends');
};

// ---------- Eigene Instanz-Bilder (selbst gezeichnet) ----------
// Jedes Motiv ist SVG in einem 64er-Raster, weiss auf Farbverlauf
const ICONS = {
  block: '<path d="M32 10 54 21 32 32 10 21Z" opacity=".95"/><path d="M10 21 32 32v22L10 43Z" opacity=".7"/><path d="M54 21 32 32v22l22-11Z" opacity=".45"/>',
  sword: '<g transform="rotate(45 32 32)"><path d="M29 6h6v34h-6z"/><path d="M32 3l3 3h-6z"/><rect x="21" y="40" width="22" height="5" rx="2"/><rect x="29.5" y="45" width="5" height="11" rx="1.5" opacity=".8"/><circle cx="32" cy="58" r="3" opacity=".8"/></g>',
  pickaxe: '<g transform="rotate(45 32 32)"><rect x="29.5" y="16" width="5" height="42" rx="2" opacity=".8"/><path d="M8 20c8-8 40-8 48 0l-4 4c-8-5-32-5-40 0z"/></g>',
  heart: '<path d="M32 54 12 34c-6-6-6-16 1-21s15-3 19 4c4-7 12-9 19-4s7 15 1 21z"/>',
  gem: '<path d="M20 12h24l10 12-22 30L10 24z"/><path d="M10 24h44L32 54z" opacity=".55"/><path d="M20 12l6 12h12l6-12" opacity=".35" fill="none" stroke="#000" stroke-width="1.5"/>',
  tree: '<path d="M32 6 46 26h-6l10 14h-7l9 12H12l9-12h-7l10-14h-6z"/><rect x="28" y="50" width="8" height="9" rx="1" opacity=".75"/>',
  house: '<path d="M32 8 56 28h-6v26H14V28H8z"/><rect x="27" y="38" width="10" height="16" rx="1" fill="#000" opacity=".35"/><rect x="17" y="32" width="7" height="7" fill="#000" opacity=".25"/><rect x="40" y="32" width="7" height="7" fill="#000" opacity=".25"/>',
  star: '<path d="m32 6 7.6 16.4L57 24.6 44 37l3.2 18L32 46.6 16.8 55 20 37 7 24.6l17.4-2.2z"/>',
  moon: '<path d="M40 8a24 24 0 1 0 16 38A20 20 0 1 1 40 8z"/><circle cx="48" cy="18" r="2" opacity=".7"/><circle cx="54" cy="30" r="1.5" opacity=".6"/>',
  flame: '<path d="M32 4c4 12 18 18 18 34a18 18 0 0 1-36 0c0-8 4-13 8-17 0 6 3 9 6 10-2-10 0-19 4-27z"/><path d="M32 34c2 5 8 7 8 13a8 8 0 0 1-16 0c0-4 2-6 4-8 0 3 1 4 3 5-1-4 0-7 1-10z" fill="#000" opacity=".22"/>',
  crown: '<path d="M8 20l12 10 12-18 12 18 12-10-5 30H13z"/><rect x="13" y="50" width="38" height="6" rx="2" opacity=".75"/><circle cx="32" cy="38" r="3.5" fill="#000" opacity=".25"/>',
  shield: '<path d="M32 6 52 13v15c0 13-8 23-20 29C20 51 12 41 12 28V13z"/><path d="M32 6v51C20 51 12 41 12 28V13z" opacity=".25" fill="#000"/>',
  potion: '<path d="M26 6h12v4h-2v12l14 18a10 10 0 0 1-8 16H22a10 10 0 0 1-8-16l14-18V10h-2z"/><path d="M19 42h26l2 3a6 6 0 0 1-5 9H22a6 6 0 0 1-5-9z" fill="#000" opacity=".22"/><circle cx="28" cy="46" r="2" fill="#000" opacity=".2"/><circle cx="36" cy="49" r="1.5" fill="#000" opacity=".2"/>',
  rocket: '<path d="M32 4c10 8 14 20 12 34H20c-2-14 2-26 12-34z"/><circle cx="32" cy="22" r="5" fill="#000" opacity=".3"/><path d="M20 30 10 42v8l10-4zM44 30l10 12v8l-10-4z" opacity=".75"/><path d="M26 42h12l-2 8h-8z" opacity=".6"/><path d="M28 52h8l-4 9z" opacity=".5"/>',
  bolt: '<path d="M36 4 14 36h14l-4 24 26-34H36z"/>',
  leaf: '<path d="M52 10C20 10 10 28 12 50c22 2 40-8 40-40z"/><path d="M14 50 44 20" stroke="#000" stroke-opacity=".25" stroke-width="2.5" fill="none"/>',
  mountain: '<path d="M4 54 24 20l10 16 8-10 18 28z"/><path d="M24 20l-6 10 6-3 4 4z" fill="#000" opacity=".2"/><circle cx="48" cy="14" r="5" opacity=".8"/>',
  snow: '<g stroke="#fff" stroke-width="4" stroke-linecap="round" fill="none"><path d="M32 6v52M9.5 19l45 26M9.5 45l45-26"/><path d="M26 10l6 6 6-6M26 54l6-6 6 6M10 27l8-1-3-7M54 37l-8 1 3 7M10 37l8 1-3 7M54 27l-8-1 3-7" stroke-width="3"/></g>',
  mushroom: '<path d="M8 32C8 18 19 8 32 8s24 10 24 24z"/><rect x="24" y="32" width="16" height="22" rx="5" opacity=".8"/><circle cx="22" cy="20" r="4" fill="#000" opacity=".25"/><circle cx="38" cy="16" r="3" fill="#000" opacity=".25"/><circle cx="44" cy="26" r="3.5" fill="#000" opacity=".25"/>',
  gamepad: '<path d="M18 18h28c8 0 12 8 14 20s-2 16-6 16-8-8-12-8H22c-4 0-8 8-12 8s-8-4-6-16 6-20 14-20z"/><path d="M18 28v10M13 33h10" stroke="#000" stroke-opacity=".3" stroke-width="3.5" stroke-linecap="round"/><circle cx="43" cy="30" r="2.6" fill="#000" opacity=".3"/><circle cx="49" cy="36" r="2.6" fill="#000" opacity=".3"/>',
  skull: '<path d="M32 6C18 6 10 15 10 28c0 7 3 12 8 15v9h28v-9c5-3 8-8 8-15C54 15 46 6 32 6z"/><circle cx="23" cy="29" r="6" fill="#000" opacity=".35"/><circle cx="41" cy="29" r="6" fill="#000" opacity=".35"/><path d="M29 40l3-5 3 5z" fill="#000" opacity=".3"/><path d="M24 52v6M32 52v6M40 52v6" stroke="#000" stroke-opacity=".3" stroke-width="2.5"/>',
  fish: '<path d="M6 32c8-12 22-16 34-10l14-10v40L40 42C28 48 14 44 6 32z"/><circle cx="18" cy="29" r="2.8" fill="#000" opacity=".35"/>',
  castle: '<path d="M8 22h8v-6h6v6h6v-6h8v6h6v-6h6v6h8v34H8z"/><path d="M26 56V44a6 6 0 0 1 12 0v12z" fill="#000" opacity=".3"/><rect x="15" y="30" width="5" height="8" fill="#000" opacity=".22"/><rect x="44" y="30" width="5" height="8" fill="#000" opacity=".22"/>',
  planet: '<circle cx="32" cy="32" r="16"/><ellipse cx="32" cy="34" rx="28" ry="8" fill="none" stroke="#fff" stroke-width="3.5" opacity=".75" transform="rotate(-18 32 32)"/><circle cx="26" cy="26" r="3" fill="#000" opacity=".18"/>',
};
const PALETTES = {
  smaragd: ['#3fb950', '#1a7f5a'], ozean: ['#2f80ff', '#22c3ee'], lila: ['#8b5cf6', '#c026d3'], sunset: ['#ff8a3d', '#ff3d81'],
  lava: ['#ef4444', '#f59e0b'], gold: ['#f5c542', '#d97706'], eis: ['#67e8f9', '#6366f1'], kirsche: ['#f43f5e', '#9d174d'],
  wald: ['#16a34a', '#365314'], nacht: ['#334155', '#0f172a'], candy: ['#f472b6', '#8b5cf6'], minze: ['#34d399', '#06b6d4'],
};
const iconSvg = (ik, pk, size = 128) => {
  const [a, b] = PALETTES[pk] || PALETTES.smaragd;
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="0 0 64 64"><defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="${a}"/><stop offset="1" stop-color="${b}"/></linearGradient><radialGradient id="s" cx=".3" cy=".2" r=".8"><stop offset="0" stop-color="#fff" stop-opacity=".35"/><stop offset="1" stop-color="#fff" stop-opacity="0"/></radialGradient></defs><rect width="64" height="64" fill="url(#g)"/><rect width="64" height="64" fill="url(#s)"/><g fill="#fff" transform="translate(9.6 9.6) scale(.7)" style="filter:drop-shadow(0 1.5px 1.5px rgba(0,0,0,.35))">${ICONS[ik] || ICONS.block}</g></svg>`;
};
const iconUrl = (ik, pk) => 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(iconSvg(ik, pk));
const hashStr = (s) => { let h = 2166136261; for (const ch of String(s)) { h ^= ch.charCodeAt(0); h = Math.imul(h, 16777619); } return h >>> 0; };
function autoIcon(i) { const h = hashStr(i.id || i.name), ik = Object.keys(ICONS), pk = Object.keys(PALETTES); return { i: ik[h % ik.length], p: pk[(h >>> 8) % pk.length] }; }
// Welches Bild bekommt eine Instanz? Eigenes/Modpack-Bild > gewaehltes Motiv > automatisches Motiv
function instIconUrl(i) {
  if (i.icon) return i.icon;
  if (i.iconGen && i.iconGen.i === 'none') return null;
  if (i.iconGen && ICONS[i.iconGen.i]) return iconUrl(i.iconGen.i, i.iconGen.p);
  if (S.autoIcons !== false) { const a = autoIcon(i); return iconUrl(a.i, a.p); }
  return null;
}

// Bild-Wähler
let iconPick = null;
function openIconPicker(inst) {
  if (!inst || document.querySelector('dialog[open]')) return;
  const start = inst.iconGen || (inst.icon ? null : autoIcon(inst));
  iconPick = { inst, mode: inst.icon ? 'upload' : 'gen', icon: inst.icon || null, i: (start && start.i) || 'block', p: (start && start.p) || 'smaragd' };
  drawIconPicker();
  $('#iconDlg').showModal(); document.activeElement && document.activeElement.blur();
}
function drawIconPicker() {
  const st = iconPick, d = $('#iconDlg');
  const cur = st.mode === 'upload' && st.icon ? st.icon : st.mode === 'letter' ? null : iconUrl(st.i, st.p);
  const pv = $('#icPrev');
  pv.innerHTML = cur ? `<img src="${cur}" alt="">` : `<span>${(st.inst.name.trim()[0] || '?').toUpperCase()}</span>`;
  pv.style.background = cur ? 'none' : `linear-gradient(135deg, ${LCOL[st.inst.loader] || '#555'}, #20242c 140%)`;
  $('#icName').textContent = st.inst.name;
  const g = $('#icGrid'); g.innerHTML = '';
  for (const k of Object.keys(ICONS)) {
    const b = document.createElement('div'); b.className = 'icopt' + (st.mode === 'gen' && st.i === k ? ' on' : '');
    b.innerHTML = `<img src="${iconUrl(k, st.p)}" alt="">`;
    b.onclick = () => { st.mode = 'gen'; st.i = k; drawIconPicker(); };
    g.appendChild(b);
  }
  const p = $('#icPal'); p.innerHTML = '';
  for (const [k, [a, b2]] of Object.entries(PALETTES)) {
    const s = document.createElement('div'); s.className = 'icpal' + (st.p === k ? ' on' : ''); s.style.background = `linear-gradient(135deg, ${a}, ${b2})`; s.title = k;
    s.onclick = () => { st.p = k; if (st.mode !== 'gen') st.mode = 'gen'; drawIconPicker(); };
    p.appendChild(s);
  }
}
async function cropImage(url, background = false, avatar = false) {
  const img = new Image();
  img.src = url;
  await img.decode();
  // Ein Canvas liefert eine stabile Vorschau und einen statischen Ausschnitt, auch bei animierten Bildern.
  const source = await createImageBitmap(img);
  const dlg = $('#cropDlg'), preview = $('#cropCanvas');
  const zoom = $('#cropZoom'), x = $('#cropX'), y = $('#cropY');
  const original = $('#cropOriginal');
  const aspect = background ? window.innerWidth / window.innerHeight : 1;
  const displayWidth = Math.min(480, window.innerWidth - 100, Math.min(280, window.innerHeight * .42) * aspect);
  preview.style.width = displayWidth + 'px';
  preview.style.height = displayWidth / aspect + 'px';
  preview.width = Math.round(displayWidth * devicePixelRatio);
  preview.height = Math.round(displayWidth / aspect * devicePixelRatio);
  zoom.value = 1;
  x.value = y.value = 500;
  original.hidden = !background;

  function cropSize() {
    const width = Math.min(source.width, source.height * aspect) / Number(zoom.value);
    return { width, height: width / aspect };
  }
  function paint(canvas) {
    const { width, height } = cropSize();
    const offsetX = Math.max(0, source.width - width) * Number(x.value) / 1000;
    const offsetY = Math.max(0, source.height - height) * Number(y.value) / 1000;
    const ctx = canvas.getContext('2d');
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(source, offsetX, offsetY, width, height, 0, 0, canvas.width, canvas.height);
  }
  function refresh() {
    const { width, height } = cropSize();
    x.disabled = source.width - width < 0.01;
    y.disabled = source.height - height < 0.01;
    paint(preview);
  }

  const events = new AbortController(), options = { signal: events.signal };
  let pointer = null;
  let result = null;
  try {
    return await new Promise((resolve, reject) => {
      dlg.addEventListener('close', () => resolve(result), { ...options, once: true });
      for (const range of [zoom, x, y]) range.addEventListener('input', refresh, options);
      preview.addEventListener('pointerdown', (e) => {
        if (!e.isPrimary || e.button !== 0) return;
        pointer = { id: e.pointerId, x: e.clientX, y: e.clientY, horizontal: Number(x.value), vertical: Number(y.value) };
        preview.setPointerCapture(e.pointerId);
      }, options);
      preview.addEventListener('lostpointercapture', () => { pointer = null; }, options);
      preview.addEventListener('pointermove', (e) => {
        if (pointer?.id !== e.pointerId) return;
        const { width, height } = cropSize();
        const movedX = (e.clientX - pointer.x) * width / displayWidth;
        const movedY = (e.clientY - pointer.y) * height / (displayWidth / aspect);
        if (!x.disabled) x.value = Math.max(0, Math.min(1000, pointer.horizontal - movedX / (source.width - width) * 1000));
        if (!y.disabled) y.value = Math.max(0, Math.min(1000, pointer.vertical - movedY / (source.height - height) * 1000));
        refresh();
      }, options);
      $('#cropCancel').addEventListener('click', () => dlg.close(), options);
      original.addEventListener('click', () => { result = url; dlg.close(); }, options);
      $('#cropApply').addEventListener('click', () => {
        try {
          const output = document.createElement('canvas');
          const { width, height } = cropSize();
          const scale = background ? Math.min(1, 1920 / Math.max(width, height)) : (avatar ? 96 : 128) / width;
          output.width = Math.max(1, Math.round(width * scale));
          output.height = Math.max(1, Math.round(height * scale));
          paint(output);
          result = background || avatar ? output.toDataURL('image/webp', avatar ? 0.78 : 0.92) : output.toDataURL('image/png');
          dlg.close();
        } catch (err) { dlg.close(); reject(err); }
      }, options);
      refresh();
      dlg.showModal();
    });
  } finally {
    events.abort();
    source.close();
    preview.width = preview.height = 1;
  }
}

let choosingBackground = false;
async function chooseBackground() {
  if (choosingBackground) return false;
  choosingBackground = true;
  try {
    const original = await call('bg:pick');
    if (!original) return false;
    let image;
    try { image = await cropImage(original, true); }
    catch { toast('Bild konnte nicht verarbeitet werden', true); return false; }
    return image ? await call('bg:save', image) : false;
  } catch { return false; }
  finally { choosingBackground = false; }
}

$('#icUpload').onclick = () => $('#icFile').click();
$('#icFile').onchange = async () => {
  const f = $('#icFile').files[0]; $('#icFile').value = '';
  if (!f) return;
  const selection = iconPick;
  const url = URL.createObjectURL(f);
  try {
    const image = await cropImage(url);
    if (!image || selection !== iconPick || !$('#iconDlg').open) return;
    selection.icon = image;
    selection.mode = 'upload';
    drawIconPicker();
  } catch { toast('Bild konnte nicht verarbeitet werden', true); }
  finally { URL.revokeObjectURL(url); }
};
$('#icLetter').onclick = () => { iconPick.mode = 'letter'; drawIconPicker(); };
$('#icRandom').onclick = () => { const ik = Object.keys(ICONS), pk = Object.keys(PALETTES); iconPick.mode = 'gen'; iconPick.i = ik[Math.floor(Math.random() * ik.length)]; iconPick.p = pk[Math.floor(Math.random() * pk.length)]; drawIconPicker(); };
$('#icCancel').onclick = () => $('#iconDlg').close();
$('#icSave').onclick = async () => {
  const st = iconPick;
  const patch = st.mode === 'upload' ? { icon: st.icon, iconGen: null } : st.mode === 'letter' ? { icon: null, iconGen: { i: 'none' } } : { icon: null, iconGen: { i: st.i, p: st.p } };
  try {
    const inst = await call('instances:setIcon', { id: st.inst.id, ...patch });
    $('#iconDlg').close(); await load(cur && cur.id); if (view === 'home') renderHome(); toast('Bild geändert');
  } catch {}
};

// ---------- Eigene Auswahlliste (ersetzt die graue Windows-Liste) ----------
function fancySelect(sel) {
  if (sel.__fs) { sel.__fs.refresh(); return sel.__fs; }
  const btn = document.createElement('button'); btn.type = 'button'; btn.className = 'fsel';
  btn.innerHTML = '<span class="fl"></span><svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"><path d="M6 9l6 6 6-6"/></svg>';
  if (sel.style.width) btn.style.width = sel.style.width;
  if (sel.style.flex) btn.style.flex = sel.style.flex;
  sel.style.display = 'none'; sel.after(btn);
  const refresh = () => { const o = sel.options[sel.selectedIndex]; btn.querySelector('.fl').textContent = o ? o.textContent : ''; };
  let pop = null;
  const close = () => { if (pop) { pop.remove(); pop = null; btn.classList.remove('open'); document.removeEventListener('mousedown', outside, true); } };
  const outside = (e) => { if (pop && !pop.contains(e.target) && e.target !== btn && !btn.contains(e.target)) close(); };
  const pick = (v) => { sel.value = v; refresh(); close(); sel.dispatchEvent(new Event('change')); btn.focus(); };
  const open = () => {
    if (pop) { close(); return; }
    pop = document.createElement('div'); pop.className = 'menu fpop show';
    const many = sel.options.length > 10;
    if (many) pop.innerHTML = '<input class="fsearch" placeholder="Suchen ...">';
    const list = document.createElement('div'); list.className = 'flist'; pop.appendChild(list);
    let active = -1, items = [];
    const draw = (q) => {
      list.innerHTML = ''; items = [];
      q = (q || '').toLowerCase();
      for (const node of sel.children) {
        const opts = node.tagName === 'OPTGROUP' ? [...node.children] : [node];
        const vis = opts.filter((o) => !q || o.textContent.toLowerCase().includes(q));
        if (!vis.length) continue;
        if (node.tagName === 'OPTGROUP') {
          const h = document.createElement('div');
          h.className = node.hasAttribute('data-pinned') ? 'fgrp pinned' : 'fgrp';
          h.textContent = node.label; list.appendChild(h);
        }
        for (const o of vis) {
          const d = document.createElement('div'); d.className = 'mi' + (o.value === sel.value ? ' sel' : '');
          d.innerHTML = '<span></span><span class="k">' + (o.value === sel.value ? '✓' : '') + '</span>';
          d.firstChild.textContent = o.textContent;
          d.onmousedown = (e) => { e.preventDefault(); pick(o.value); };
          list.appendChild(d); items.push({ d, v: o.value });
        }
      }
      if (!items.length) list.innerHTML = '<div class="fgrp" style="text-transform:none">Kein Treffer</div>';
      active = Math.max(0, items.findIndex((x) => x.v === sel.value));
      mark();
    };
    const mark = () => items.forEach((x, k) => x.d.classList.toggle('act', k === active));
    const dlg = btn.closest('dialog');
    (dlg || document.body).appendChild(pop);
    draw('');
    const r = btn.getBoundingClientRect();
    pop.style.minWidth = r.width + 'px';
    const h = Math.min(360, pop.scrollHeight);
    const below = innerHeight - r.bottom - 10;
    let left = Math.min(r.left, innerWidth - pop.offsetWidth - 8);
    let top = below >= Math.min(h, 220) ? r.bottom + 4 : Math.max(8, r.top - h - 4);
    pop.style.maxHeight = (below >= Math.min(h, 220) ? Math.min(360, below) : Math.min(360, r.top - 12)) + 'px';
    if (dlg) { // im Dialog relativ zum Dialog positionieren, sonst wird die Liste abgeschnitten
      const dr = dlg.getBoundingClientRect();
      pop.style.position = 'absolute'; left -= dr.left + dlg.clientLeft; top -= dr.top + dlg.clientTop;
    }
    pop.style.left = left + 'px'; pop.style.top = top + 'px';
    btn.classList.add('open');
    const sc = list.querySelector('.sel');
    if (sc && !sel.querySelector('optgroup[data-pinned]')) sc.scrollIntoView({ block: 'center' });
    const inp = pop.querySelector('.fsearch');
    const keys = (e) => {
      if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); close(); btn.focus(); }
      else if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { e.preventDefault(); active = Math.max(0, Math.min(items.length - 1, active + (e.key === 'ArrowDown' ? 1 : -1))); mark(); items[active] && items[active].d.scrollIntoView({ block: 'nearest' }); }
      else if (e.key === 'Enter') { e.preventDefault(); if (items[active]) pick(items[active].v); }
    };
    if (inp) { inp.oninput = () => draw(inp.value); inp.onkeydown = keys; setTimeout(() => inp.focus(), 0); }
    else { pop.tabIndex = -1; pop.onkeydown = keys; setTimeout(() => pop.focus(), 0); }
    setTimeout(() => document.addEventListener('mousedown', outside, true), 0);
  };
  btn.onclick = (e) => { e.preventDefault(); open(); };
  btn.onkeydown = (e) => { if (e.key === 'ArrowDown' || e.key === 'Enter' || e.key === ' ') { e.preventDefault(); if (!pop) open(); } };
  new MutationObserver(refresh).observe(sel, { childList: true, subtree: true });
  sel.addEventListener('change', refresh);
  refresh();
  return (sel.__fs = { refresh, close });
}
