// ---------- Einstellungen › Minecraft-Konto: Microsoft-Anmeldung, Start ohne Launcher, Spielername ----------
// Anmeldung per Gerätecode im Browser: Modstack sieht das Passwort nie.
let msState = null, msLogin = null;   // msLogin: laufende Anmeldung { userCode, uri }

async function refreshMsState() {
  msState = await call('ms:status', undefined, true).catch(() => null);
  return msState;
}
const msReady = () => !!msState?.profile;

async function startMsLogin(after) {
  try { msLogin = await call('ms:login'); } catch { return; }
  after?.();
  try { const p = await call('ms:loginWait', undefined, true); toast('Angemeldet als ' + p.name); }
  catch (e) { toast(errText(e), true); }
  msLogin = null; await refreshMsState();
  skinCurrent = null;
  if ($('#setDlg').open) renderSettingsBody();
  if (view === 'skins') renderSkins();
}

SET_BUILD.general = (c, search) => {
  // Konto-Karte
  const box = document.createElement('div'); box.className = 'acc-card';
  c.appendChild(sec('Microsoft-Konto', '', box));
  const draw = () => {
    box.replaceChildren();
    if (msLogin) {
      box.innerHTML = '<div class="acc-code"><small>Gib im Browser diesen Code ein (schon kopiert):</small><b></b><small></small></div>';
      box.querySelector('b').textContent = msLogin.userCode;
      box.querySelectorAll('small')[1].textContent = 'Seite: ' + msLogin.uri.replace(/^https?:\/\//, '');
      box.appendChild(btns([['Browser erneut öffnen', () => call('app:openUrl', msLogin.uri)], ['Abbrechen', () => call('ms:cancel', undefined, true)]]));
      return;
    }
    if (!msState) { box.innerHTML = '<p class="muted"><span class="spin"></span> Prüfe Anmeldung …</p>'; return; }
    if (msState.profile) {
      const row = document.createElement('div'); row.className = 'acc-row';
      row.append(friendAvatar({ name: msState.profile.name }));
      const t = document.createElement('div'); t.innerHTML = '<b></b><small>Angemeldet · Skins wechseln und Minecraft ohne Launcher starten ist möglich</small>';
      t.querySelector('b').textContent = msState.profile.name;
      row.append(t);
      row.append(btns([['Abmelden', async () => { await call('ms:logout'); await refreshMsState(); skinCurrent = null; renderSettingsBody(); toast('Abgemeldet'); }]]));
      box.append(row);
      return;
    }
    const p = document.createElement('p'); p.className = 'acc-intro';
    p.textContent = 'Melde dich mit deinem Microsoft-Konto an. Dann kannst du Skins mit einem Klick wechseln und Minecraft direkt aus Modstack starten. Die Anmeldung läuft im Browser, Modstack sieht dein Passwort nie.';
    box.append(p);
    if (msState.error && msState.saved) { const e = document.createElement('small'); e.className = 'acc-err'; e.textContent = msState.error; box.append(e); }
    box.appendChild(btns([['Mit Microsoft anmelden', (b) => { b.disabled = true; return startMsLogin(draw); }, 'primary']]));
  };
  draw();
  if (!search && !msLogin) refreshMsState().then(() => { if (box.isConnected) draw(); });

  c.appendChild(sec('Spielen', '', toggles([
    ['Minecraft ohne Launcher starten', 'Spielen startet Minecraft direkt aus Modstack mit deinem angemeldeten Konto, so wie Prism oder CurseForge. Fehlende Spieldateien und Java lädt Modstack selbst. Aus: Es öffnet sich wie bisher der Minecraft-Launcher.', S.directLaunch === true,
      (v) => { if (v && !msState?.profile) toast('Melde dich oben zuerst mit Microsoft an.', 'hint'); return setS({ directLaunch: v }); }],
  ])));

  // Spielername (Anzeige auf der Startseite, wenn nicht angemeldet)
  const inp = document.createElement('input'); inp.style.width = '320px';
  inp.placeholder = msState?.profile ? msState.profile.name + ' (angemeldet)' : account ? account.name + ' (aus dem Launcher)' : 'Spielername';
  inp.value = S.playerName || ''; inp.spellcheck = false;
  inp.onchange = () => setS({ playerName: inp.value.trim() });
  c.appendChild(sec('Spielername', account ? 'Wird automatisch erkannt. Nur ausfüllen, wenn ein anderer Name angezeigt werden soll.' : 'Trag deinen Namen ein, um deinen Skin zu sehen.', inp));

  // Erweitert: eigene App-ID
  const adv = document.createElement('details'); adv.className = 'acc-adv';
  adv.innerHTML = '<summary>Erweitert</summary>';
  const id = document.createElement('input'); id.style.width = '340px'; id.spellcheck = false;
  id.placeholder = 'Modstack-App (Standard)'; id.value = S.msClientId || '';
  id.onchange = async () => { await call('ms:logout', undefined, true).catch(() => {}); msState = null; await setS({ msClientId: id.value.trim() }); };
  adv.append(sec('Eigene App-ID', 'Nur für Entwickler: eine eigene, von Mojang freigegebene Azure-App verwenden. Leer lassen für die Modstack-App.', id));
  c.appendChild(adv);
};
