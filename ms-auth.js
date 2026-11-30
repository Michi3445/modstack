// Experimentell: Microsoft-Anmeldung, um den Minecraft-Skin direkt aus Modstack zu ändern.
// Anmeldung per Gerätecode: Man bestätigt im Browser auf microsoft.com, Modstack sieht nie das Passwort.
// Microsoft lässt nur Apps zu, die Mojang freigegeben hat. Modstack nutzt seine eigene Azure-App
// (DEFAULT_CLIENT_ID); unter Experimentell kann man eine andere ID eintragen (msClientId). Gespeichert wird nur das Refresh-Token, verschlüsselt mit Windows (safeStorage).
const fs = require('node:fs');
const path = require('node:path');

const MS = 'https://login.microsoftonline.com/consumers/oauth2/v2.0';
const MC = 'https://api.minecraftservices.com';
const SCOPE = 'XboxLive.signin offline_access';
// Die App-ID der Modstack-App steht nicht im öffentlichen Quellcode, sondern nur in der fertigen App (app-secrets.js).
// Ganz geheim halten kann man sie nicht (sie wird bei der Anmeldung an Microsoft geschickt), aber so liegt sie nicht offen herum.
const DEFAULT_CLIENT_ID = (() => {
  try {
    const [key, data] = require('./app-secrets').ms;
    return Buffer.from(data, 'base64').map((b, i) => b ^ key.charCodeAt(i % key.length)).toString();
  } catch { return ''; }
})();

module.exports = function registerMsAuth({ ipc, userData, settings, safeStorage, shell, clipboard, onSkinChanged }) {
  const file = path.join(userData, 'ms-auth.bin');
  let mc = null;          // { token, expires, profile }
  let pending = null;     // laufende Anmeldung { cancel, done }

  const clientId = () => String(settings().msClientId || '').trim() || DEFAULT_CLIENT_ID;
  const enabled = () => settings().msLogin === true;
  const need = () => {
    if (!enabled()) throw new Error('Die Microsoft-Anmeldung ist in den Einstellungen unter „Experimentell“ ausgeschaltet.');
    if (!/^[0-9a-f-]{36}$/i.test(clientId())) throw new Error('Die eigene App-ID unter „Experimentell“ ist ungültig. Lass das Feld leer, um die Modstack-App zu nutzen.');
  };

  function readStore() {
    try {
      if (!safeStorage.isEncryptionAvailable()) return null;
      return JSON.parse(safeStorage.decryptString(fs.readFileSync(file)));
    } catch { return null; }
  }
  function writeStore(data) {
    if (!data) { fs.rmSync(file, { force: true }); return; }
    if (!safeStorage.isEncryptionAvailable()) return;
    fs.writeFileSync(file, safeStorage.encryptString(JSON.stringify(data)));
  }

  async function form(url, body) {
    const r = await fetch(url, { method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' }, body: new URLSearchParams(body) });
    return { ok: r.ok, data: await r.json().catch(() => ({})) };
  }
  async function json(url, body, token) {
    const headers = { 'Content-Type': 'application/json', Accept: 'application/json' };
    if (token) headers.Authorization = 'Bearer ' + token;
    const r = await fetch(url, { method: 'POST', headers, body: JSON.stringify(body) });
    return { ok: r.ok, status: r.status, data: await r.json().catch(() => ({})) };
  }

  // Microsoft-Token -> Xbox Live -> XSTS -> Minecraft-Token
  async function minecraftLogin(msToken) {
    const xbl = await json('https://user.auth.xboxlive.com/user/authenticate', {
      Properties: { AuthMethod: 'RPS', SiteName: 'user.auth.xboxlive.com', RpsTicket: 'd=' + msToken },
      RelyingParty: 'http://auth.xboxlive.com', TokenType: 'JWT',
    });
    if (!xbl.ok) throw new Error('Xbox-Live-Anmeldung fehlgeschlagen.');
    const uhs = xbl.data.DisplayClaims?.xui?.[0]?.uhs;
    const xsts = await json('https://xsts.auth.xboxlive.com/xsts/authorize', {
      Properties: { SandboxId: 'RETAIL', UserTokens: [xbl.data.Token] },
      RelyingParty: 'rp://api.minecraftservices.com/', TokenType: 'JWT',
    });
    if (!xsts.ok) {
      const code = xsts.data.XErr;
      if (code === 2148916233) throw new Error('Zu diesem Microsoft-Konto gibt es kein Xbox-Profil. Melde dich einmal auf xbox.com an.');
      if (code === 2148916238) throw new Error('Kinderkonten brauchen die Zustimmung eines Erwachsenen in der Microsoft-Familie.');
      throw new Error('Xbox-Anmeldung abgelehnt (' + (code || xsts.status) + ').');
    }
    const login = await json(MC + '/authentication/login_with_xbox', { identityToken: `XBL3.0 x=${uhs};${xsts.data.Token}` });
    if (login.status === 403) throw new Error('Mojang hat diese App-ID noch nicht freigegeben. Ohne Freigabe lässt Microsoft die Anmeldung für Minecraft nicht zu.');
    if (!login.ok) throw new Error('Minecraft-Anmeldung fehlgeschlagen (' + login.status + ').');
    const token = login.data.access_token;
    const prof = await fetch(MC + '/minecraft/profile', { headers: { Authorization: 'Bearer ' + token } });
    if (prof.status === 404) throw new Error('Dieses Microsoft-Konto besitzt Minecraft: Java Edition nicht.');
    if (!prof.ok) throw new Error('Minecraft-Profil konnte nicht geladen werden.');
    mc = { token, expires: Date.now() + (login.data.expires_in || 3600) * 1000 - 60000, profile: await prof.json() };
    return mc;
  }

  async function session() {
    need();
    if (mc && mc.expires > Date.now()) return mc;
    const store = readStore();
    if (!store || store.clientId !== clientId()) throw new Error('Bitte melde dich zuerst mit Microsoft an.');
    const res = await form(MS + '/token', { client_id: clientId(), grant_type: 'refresh_token', refresh_token: store.refresh, scope: SCOPE });
    if (!res.ok) { writeStore(null); throw new Error('Die Anmeldung ist abgelaufen. Bitte melde dich neu an.'); }
    writeStore({ clientId: clientId(), refresh: res.data.refresh_token || store.refresh });
    return minecraftLogin(res.data.access_token);
  }

  const publicProfile = () => mc && { name: mc.profile.name, id: mc.profile.id, skin: (mc.profile.skins || []).find((s) => s.state === 'ACTIVE') || null };

  ipc.handle('ms:status', async () => {
    const out = { enabled: enabled(), hasClientId: !!clientId(), saved: !!readStore(), pending: !!pending, profile: null, error: null };
    if (out.enabled && out.saved) { try { await session(); out.profile = publicProfile(); } catch (e) { out.error = e.message; } }
    return out;
  });

  // Schritt 1: Code holen, Browser öffnen. Schritt 2 (ms:loginWait) wartet auf die Bestätigung.
  ipc.handle('ms:login', async () => {
    need();
    if (pending) pending.cancel();
    const res = await form(MS + '/devicecode', { client_id: clientId(), scope: SCOPE });
    if (!res.ok) throw new Error(res.data.error === 'invalid_client' || res.data.error === 'unauthorized_client'
      ? 'Microsoft kennt diese App-ID nicht oder „Öffentliche Clientflows“ sind in Azure nicht erlaubt.'
      : 'Microsoft-Anmeldung konnte nicht starten: ' + (res.data.error_description || res.data.error || 'unbekannter Fehler'));
    const { device_code: deviceCode, user_code: userCode, verification_uri: uri, expires_in: expiresIn, interval = 5 } = res.data;
    let cancelled = false, wait = interval;
    const done = (async () => {
      const end = Date.now() + expiresIn * 1000;
      while (!cancelled && Date.now() < end) {
        await new Promise((r) => setTimeout(r, wait * 1000));
        if (cancelled) break;
        const t = await form(MS + '/token', { client_id: clientId(), grant_type: 'urn:ietf:params:oauth:grant-type:device_code', device_code: deviceCode });
        if (t.ok) {
          writeStore({ clientId: clientId(), refresh: t.data.refresh_token });
          await minecraftLogin(t.data.access_token);
          return publicProfile();
        }
        if (t.data.error === 'authorization_pending') continue;
        if (t.data.error === 'slow_down') { wait += 5; continue; }
        if (t.data.error === 'authorization_declined') throw new Error('Die Anmeldung wurde abgelehnt.');
        throw new Error('Die Anmeldung ist abgelaufen. Bitte versuche es noch einmal.');
      }
      throw new Error(cancelled ? 'Anmeldung abgebrochen.' : 'Die Anmeldung ist abgelaufen. Bitte versuche es noch einmal.');
    })();
    done.catch(() => {});
    pending = { cancel: () => { cancelled = true; }, done };
    done.finally(() => { if (pending && pending.done === done) pending = null; }).catch(() => {});
    try { clipboard.writeText(userCode); } catch {}
    shell.openExternal(uri);
    return { userCode, uri };
  });
  ipc.handle('ms:loginWait', () => { if (!pending) throw new Error('Keine Anmeldung aktiv.'); return pending.done; });
  ipc.handle('ms:cancel', () => { if (pending) pending.cancel(); return true; });
  ipc.handle('ms:logout', () => { if (pending) pending.cancel(); mc = null; writeStore(null); return true; });

  // Skin direkt im Minecraft-Konto setzen
  ipc.handle('ms:uploadSkin', async ({ id, slim } = {}) => {
    if (!/^[a-f0-9]{16}$/.test(String(id))) throw new Error('Unbekannter Skin.');
    const s = await session();
    const body = new FormData();
    body.append('variant', slim ? 'slim' : 'classic');
    body.append('file', new Blob([fs.readFileSync(path.join(userData, 'skins', id + '.png'))], { type: 'image/png' }), 'skin.png');
    const r = await fetch(MC + '/minecraft/profile/skins', { method: 'POST', headers: { Authorization: 'Bearer ' + s.token }, body });
    if (r.status === 401) { mc = null; throw new Error('Die Anmeldung ist abgelaufen. Bitte melde dich neu an.'); }
    if (r.status === 429) throw new Error('Zu viele Skin-Wechsel. Warte kurz und versuche es dann noch einmal.');
    if (!r.ok) throw new Error('Minecraft hat den Skin abgelehnt (' + r.status + ').');
    mc.profile = await r.json().catch(() => mc.profile);
    onSkinChanged(s.profile.id, s.profile.name);
    return publicProfile();
  });

  return {
    // Für den Direktstart: Name, UUID und Minecraft-Token des angemeldeten Kontos
    async minecraftSession() {
      const s = await session();
      return { name: s.profile.name, uuid: s.profile.id, token: s.token, clientId: clientId() };
    },
  };
};
