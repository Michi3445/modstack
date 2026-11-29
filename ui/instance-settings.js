// ---------- Instanz-Einstellungen ----------
let sysInfo = null;
const RES = [['', 'Standard'], ['1280x720', '1280 × 720'], ['1600x900', '1600 × 900'], ['1920x1080', '1920 × 1080'], ['2560x1440', '2560 × 1440'], ['custom', 'Eigene']];
const fmtDate = (d) => d ? new Date(d).toLocaleDateString('de-DE', { day: '2-digit', month: '2-digit', year: 'numeric' }) : '–';
const fmtAgo = (d) => {
  if (!d) return 'noch nie';
  const s = (Date.now() - new Date(d)) / 1000;
  if (s < 3600) return 'vor ' + Math.max(1, Math.round(s / 60)) + ' Min.';
  if (s < 86400) return 'vor ' + Math.round(s / 3600) + ' Std.';
  if (s < 86400 * 30) return 'vor ' + Math.round(s / 86400) + ' Tagen';
  return fmtDate(d);
};
async function saveInstSet(id, patch, msg) {
  try {
    const saved = await call('instances:settings', { id, ...patch });
    insts = insts.map((instance) => instance.id === id ? saved : instance);
    if (cur?.id === id) { cur = saved; renderHead(); }
    toast(msg || 'Gespeichert. Gilt ab dem nächsten Spielen.');
    return saved;
  } catch {}
}

async function renderSettings() {
  const id = cur?.id;
  if (!sysInfo) { try { sysInfo = await call('sys:info', undefined, true); } catch { sysInfo = { totalMb: 8192 }; } }
  if (!id || view !== 'inst' || tab !== 'settings' || cur?.id !== id) return;
  const i = cur;
  const maxGb = Math.min(64, Math.max(2, Math.floor(sysInfo.totalMb / 1024) - 2, Math.ceil((i.ram || 0) / 1024)));
  const nm = i.mods.filter((m) => kindOf(m) === 'mod').length;
  const c = $('#content');
  c.innerHTML = `<div class="isgrid">
    <div class="card iscard span2" id="packConfig">
      <h3>Arbeitsspeicher</h3>
      <div class="tline" style="border:0;padding:4px 0 10px"><div><span id="ramLabel">Eigenen RAM-Wert verwenden</span><small>${(sysInfo.totalMb / 1024).toFixed(0)} GB im PC · Aus = Launcher-Standard</small></div><button type="button" class="sw" id="ramSw" role="switch" aria-labelledby="ramLabel"></button></div>
      <div class="line" id="ramLine"><input type="range" id="ram" min="1" max="${maxGb}" step="0.5" aria-label="Arbeitsspeicher für dieses Modpack"><b id="ramV" style="width:60px;text-align:right"></b></div>
      <div class="ramscale"><span>1 GB</span><span>${maxGb} GB</span></div>
      <details class="pack-keys"><summary>Tastenbelegung</summary><div id="packKeybinds"></div></details>
    </div>

    <div class="card iscard span2">
      <div class="ishead"><div class="ava big" id="isAva"></div><div style="flex:1;min-width:0"><div class="isname" id="isName" title="Klicken zum Umbenennen"></div>
        <div class="badges" style="margin-top:6px"><span class="badge">Minecraft ${i.mc}</span><span class="badge">${LNAME[i.loader] || i.loader}${i.loaderVersion ? ' ' + i.loaderVersion : ''}</span>${i.pack ? `<span class="badge">Modpack ${i.pack.version || ''}</span>` : ''}${i.source === 'curseforge' ? '<span class="badge">aus CurseForge</span>' : ''}</div></div>
        <button class="primary" id="isPlay">▶ Spielen</button></div>
    </div>

    <div class="card iscard"><h3>Fenstergröße</h3><p>Auflösung, in der Minecraft startet.</p>
      <select id="resSel">${RES.map(([v, l]) => `<option value="${v}">${l}</option>`).join('')}</select>
      <div class="line" id="resCustom" style="margin-top:10px;display:none"><input id="resW" type="number" min="320" placeholder="Breite" style="width:110px"> × <input id="resH" type="number" min="240" placeholder="Höhe" style="width:110px"><button class="ghost sm" id="resOk">Übernehmen</button></div></div>

    <div class="card iscard"><h3>Java</h3><p id="javaInfo">Wird geprüft …</p>
      <label style="display:block;margin:10px 0 5px;font-size:12px;color:var(--muted)">Weitere Java-Argumente (nur für Fortgeschrittene)</label>
      <input id="jargs" style="width:100%" placeholder="z.B. -XX:+UseG1GC" spellcheck="false"></div>

    <div class="card iscard"><h3>Ordner</h3><p>Direkt in die Ordner dieser Instanz springen.</p>
      <div class="folders">${[['root', 'Instanz', '▤'], ['mods', 'Mods', '◆'], ['saves', 'Welten', '◍'], ['screenshots', 'Screenshots', '▣'], ['resourcepacks', 'Ressourcenpakete', '◧'], ['shaderpacks', 'Shader', '✦'], ['config', 'Konfiguration', '⚙'], ['logs', 'Logs', '≡']].map(([k, l, ico]) => `<div data-sub="${k}"><i>${ico}</i>${l}</div>`).join('')}</div></div>

    <div class="card iscard"><h3>Statistik</h3><div class="stats">
      <div><b>${nm}</b><span>Mods</span></div>
      <div><b>${i.mods.length - nm}</b><span>Pakete</span></div>
      <div><b id="stWorlds">…</b><span>Welten</span></div>
      <div><b id="stShots">…</b><span>Screenshots</span></div>
      <div><b id="stSize">…</b><span>Größe</span></div>
      <div><b>${fmtAgo(i.lastPlayed)}</b><span>Zuletzt gespielt</span></div>
    </div></div>

    <div class="card iscard span2"><h3>Notizen</h3><p>Eigene Notizen zu dieser Instanz, zum Beispiel Server-Adressen oder Seeds.</p>
      <textarea id="notes" rows="3" placeholder="Notizen ..." spellcheck="false"></textarea></div>

    <div class="card iscard pack-backups"><h3>Welt-Backups</h3></div>
    <div class="card iscard pack-history"><h3>Mod-Verlauf</h3></div>
    <div class="card iscard span2 pack-crashes" hidden><h3>Probleme</h3><div class="crash-list"></div></div>
    <div class="card iscard span2 pack-sync" hidden><h3>Gemeinsames Pack</h3></div>

    <div class="card iscard span2 danger-zone"><h3>Verwalten</h3><p>Erstellt am ${fmtDate(i.created)} · Ordner: ${i.id}</p>
      <div class="line"><button class="ghost" id="sRen">Umbenennen</button><button class="ghost" id="sDup">Duplizieren</button><button class="danger" id="sDel" style="margin-left:auto">Instanz löschen</button></div></div>
  </div>`;
  ava($('#isAva'), i); $('#isAva').classList.add('editable'); $('#isAva').title = 'Bild ändern'; $('#isAva').onclick = () => openIconPicker(i);
  $('#isName').textContent = i.name; $('#isName').onclick = () => renameInst(i);
  $('#isPlay').onclick = () => play(i);
  const keyPanel = c.querySelector('.pack-keys');
  keyPanel.ontoggle = () => {
    const keys = keyPanel.querySelector('#packKeybinds');
    if (keyPanel.open && keys.isConnected) renderKeybinds(keys, { instanceId: i.id });
    else keys.replaceChildren();
  };
  // RAM
  const sw = $('#ramSw'), ram = $('#ram'), ramV = $('#ramV');
  const ramLine = $('#ramLine');
  let savedRam = i.ram, savingRam = false, ramOn = !!savedRam;
  ram.value = savedRam ? savedRam / 1024 : Math.min(4, maxGb);
  const updRam = () => {
    sw.classList.toggle('on', ramOn); sw.setAttribute('aria-checked', String(ramOn));
    sw.disabled = savingRam; ram.disabled = savingRam || !ramOn; ramLine.style.opacity = ramOn ? 1 : 0.4;
    ramV.textContent = ramOn ? new Intl.NumberFormat('de', { maximumFractionDigits: 2 }).format(+ram.value) + ' GB' : 'Standard';
  };
  const saveRam = async () => {
    savingRam = true;
    updRam();
    const saved = await saveInstSet(i.id, { ram: ramOn ? Math.round(+ram.value * 1024) : 0 });
    if (saved) savedRam = saved.ram;
    else {
      ramOn = !!savedRam;
      ram.value = savedRam ? savedRam / 1024 : Math.min(4, maxGb);
    }
    savingRam = false;
    updRam();
  };
  updRam();
  sw.onclick = () => { ramOn = !ramOn; saveRam(); };
  ram.oninput = updRam;
  ram.onchange = saveRam;
  // Aufloesung
  const rs = $('#resSel'), rc = $('#resCustom');
  const curRes = i.resolution ? `${i.resolution.width}x${i.resolution.height}` : '';
  rs.value = RES.some(([v]) => v === curRes) ? curRes : 'custom';
  if (rs.value === 'custom') { rc.style.display = 'flex'; $('#resW').value = i.resolution.width; $('#resH').value = i.resolution.height; }
  rs.onchange = () => {
    if (rs.value === 'custom') { rc.style.display = 'flex'; return; }
    rc.style.display = 'none';
    const [w, h] = rs.value.split('x').map(Number);
    saveInstSet(i.id, { resolution: rs.value ? { width: w, height: h } : null });
  };
  $('#resOk').onclick = () => saveInstSet(i.id, { resolution: { width: +$('#resW').value, height: +$('#resH').value } });
  fancySelect(rs);
  // Java
  const ja = $('#jargs'); ja.value = i.javaArgs || '';
  ja.onchange = () => saveInstSet(i.id, { javaArgs: ja.value });
  const javaInfo = $('#javaInfo');
  call('java:status', i.mc, true).then((j) => {
    const el = javaInfo; if (!el.isConnected) return;
    el.textContent = `Für Minecraft ${i.mc} wird Java ${j.major} gebraucht. ` + (j.path ? (j.own ? 'Ist installiert (von Modstack geladen).' : 'Ist auf deinem PC vorhanden.') : 'Noch nicht vorhanden. Modstack lädt es beim ersten Start automatisch herunter (einmalig, etwa 50 MB).');
    if (!j.path) {
      const b = document.createElement('button'); b.className = 'ghost sm'; b.style.marginTop = '8px'; b.textContent = 'Java ' + j.major + ' jetzt herunterladen';
      b.onclick = async () => { b.disabled = true; b.innerHTML = '<span class="spin"></span> Lädt ...'; try { await work('Lade Java ...', () => call('java:ensure', i.mc)); toast('Java ' + j.major + ' installiert'); renderSettings(); } catch { b.disabled = false; b.textContent = 'Erneut versuchen'; } };
      el.after(b);
    }
  }).catch(() => {});
  // Ordner
  c.querySelectorAll('.folders div').forEach((d) => d.onclick = () => call('instances:openSub', { id: i.id, sub: d.dataset.sub }));
  // Notizen
  const nt = $('#notes'); nt.value = i.notes || '';
  nt.onchange = () => saveInstSet(i.id, { notes: nt.value }, 'Notizen gespeichert');
  // Verwalten
  $('#sRen').onclick = () => renameInst(i);
  $('#sDup').onclick = () => duplicateInst(i);
  $('#sDel').onclick = () => deleteInst(i);
  renderInstanceSafety(c, i);
  renderInstanceCrashes(c, i);
  renderPackSync(c, i);
  // Statistik
  const size = $('#stSize'), worlds = $('#stWorlds'), shots = $('#stShots');
  call('instances:info', i.id, true).then((inf) => {
    size.textContent = fmtBytes(inf.bytes); worlds.textContent = inf.worlds; shots.textContent = inf.screenshots;
  }).catch(() => {});
}
