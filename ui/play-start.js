// ---------- Spielstart für alle verständlich: Startart wählen, Launcher-Anleitung, Hilfe nach Abstürzen ----------
let startDialogOpen = false;

// Dialog mit austauschbarem Inhalt. show(title, body, buttons) zeichnet neu, close(value) beendet.
function stepDialog(className = '') {
  const dialog = document.createElement('dialog'); dialog.className = 'step-dialog ' + className;
  const head = document.createElement('div'); head.className = 'dh';
  const body = document.createElement('div'); body.className = 'db';
  const foot = document.createElement('div'); foot.className = 'df';
  dialog.append(head, body, foot);
  let result = null;
  const closed = new Promise((resolve) => { dialog.onclose = () => { dialog.remove(); resolve(result); }; });
  const close = (value = null) => { result = value; if (dialog.open) dialog.close(); };
  return {
    closed, close, isOpen: () => dialog.open,
    show(title, content, buttons) {
      head.textContent = title;
      body.replaceChildren(...content);
      foot.replaceChildren(...buttons.map(([label, fn, cls]) => {
        const b = document.createElement('button'); b.type = 'button'; b.className = cls || 'ghost'; b.textContent = label;
        b.onclick = () => fn(b);
        return b;
      }));
      if (!dialog.open) { document.body.append(dialog); dialog.showModal(); }
      dialog.querySelector('.primary')?.focus();
    },
  };
}
const textLine = (text, cls = '') => Object.assign(document.createElement('p'), { className: cls, textContent: text });
function spinLine(text) {
  const p = textLine('', 'muted');
  p.append(Object.assign(document.createElement('span'), { className: 'spin' }), ' ' + text);
  return p;
}
function stepList(steps) {
  const ol = document.createElement('ol'); ol.className = 'step-list';
  for (const step of steps) { const li = document.createElement('li'); li.append(...[].concat(step)); ol.append(li); }
  return ol;
}

// Ist eine Anmeldung nötig? Ohne Internet nicht danach fragen, dann meldet der Start den echten Fehler.
async function needsMsLogin() {
  const state = await refreshMsState();
  if (!state || state.profile) return false;
  return !state.saved || /abgelaufen|Melde dich/i.test(state.error || '');
}

// Vor dem Spielen: Startart festlegen und bei Bedarf anmelden. true = weiter mit dem Start.
async function readyToStart() {
  if (startDialogOpen) return false;
  if (S.directLaunch === false) return true;
  startDialogOpen = true;
  try {
    const asked = S.directLaunch === true;
    if (asked && !(await withLoading(needsMsLogin))) return true;
    return await startDialog(asked);
  } finally { startDialogOpen = false; }
}

async function startDialog(loginOnly) {
  const dlg = stepDialog('start-dialog');
  let loginRun = 0;   // zählt hoch, sobald eine laufende Anmeldung nicht mehr gilt
  const stopLogin = () => { if (loginRun) { loginRun++; call('ms:cancel', undefined, true).catch(() => {}); } };
  const useLauncher = async () => { stopLogin(); await setS({ directLaunch: false }); dlg.close(true); };
  const useDirect = async () => { await setS({ directLaunch: true }); dlg.close(true); };
  const cancel = () => dlg.close(false);

  function option(title, text, recommended, label, fn) {
    const row = document.createElement('div'); row.className = 'share-opt start-opt' + (recommended ? ' rec' : '');
    const info = document.createElement('div'); info.className = 'so-txt';
    const name = document.createElement('b'); name.textContent = title;
    if (recommended) name.append(Object.assign(document.createElement('span'), { className: 'so-badge', textContent: 'Empfohlen' }));
    info.append(name, textLine(text));
    const button = Object.assign(document.createElement('button'), { type: 'button', className: recommended ? 'primary' : 'ghost', textContent: label });
    button.onclick = async () => { button.disabled = true; try { await fn(); } catch {} finally { button.disabled = false; } };
    row.append(info, button);
    return row;
  }

  function choose() {
    dlg.show('Wie soll Minecraft starten?', [
      option('Direkt starten', 'Du klickst auf „Spielen“ und Minecraft geht auf. Dafür meldest du dich einmal mit dem Microsoft-Konto an, mit dem du Minecraft gekauft hast.', true, 'Direkt starten',
        async () => { if (await needsMsLogin()) login(); else await useDirect(); }),
      option('Über den Minecraft-Launcher', 'Der Launcher geht auf und du wählst dort selbst das richtige Profil aus.', false, 'Launcher nehmen', useLauncher),
      textLine('Du kannst das später ändern: Einstellungen › Minecraft-Konto.', 'muted'),
    ], [['Abbrechen', cancel]]);
  }

  async function login() {
    const run = ++loginRun;
    const current = () => run === loginRun && dlg.isOpen();
    dlg.show('Mit Microsoft anmelden', [spinLine('Anmeldung wird vorbereitet …')], [['Abbrechen', cancel]]);
    try {
      const { userCode, uri } = await api.invoke('ms:login');
      if (!current()) { call('ms:cancel', undefined, true).catch(() => {}); return; }
      const code = document.createElement('div'); code.className = 'step-code'; code.textContent = userCode;
      dlg.show('Mit Microsoft anmelden', [
        stepList([
          'In deinem Browser ist eine Seite von Microsoft aufgegangen.',
          ['Füge dort diesen Code ein. Er ist schon kopiert, drücke einfach Strg+V:', code],
          'Melde dich mit dem Konto an, mit dem du Minecraft gekauft hast.',
          'Komm danach hierher zurück. Minecraft startet dann von selbst.',
        ]),
        spinLine('Warte auf deine Anmeldung … Modstack sieht dein Passwort nie.'),
      ], [
        ['Abbrechen', cancel, 'ghost left'],
        ['Code kopieren', () => navigator.clipboard.writeText(userCode).then(() => toast('Code kopiert')).catch(() => {})],
        ['Seite noch einmal öffnen', () => call('app:openUrl', uri)],
      ]);
      const profile = await api.invoke('ms:loginWait');
      if (!current()) return;
      loginRun = 0;
      await refreshMsState(); skinCurrent = null;
      toast('Angemeldet als ' + profile.name);
      await useDirect();
    } catch (error) {
      if (!current()) return;
      dlg.show('Die Anmeldung hat nicht geklappt', [textLine(explainError(errText(error)).text)], [
        ['Abbrechen', cancel, 'ghost left'], ['Lieber über den Launcher', useLauncher], ['Noch einmal versuchen', login, 'primary'],
      ]);
    }
  }

  if (loginOnly) {
    dlg.show('Bitte neu anmelden', [textLine('Damit Minecraft direkt starten kann, musst du dich mit deinem Microsoft-Konto anmelden.')], [
      ['Abbrechen', cancel, 'ghost left'], ['Über den Launcher starten', useLauncher], ['Anmelden', login, 'primary'],
    ]);
  } else choose();
  const ok = await dlg.closed;
  if (!ok) stopLogin();
  return ok === true;
}

// Launcher-Weg: bleibt stehen, bis man es schließt oder Minecraft läuft
let launcherGuide = null;
function showLauncherGuide(instance) {
  launcherGuide?.dlg.close();
  const dlg = stepDialog('start-dialog');
  const profile = Object.assign(document.createElement('div'), { className: 'step-profile', textContent: '[Modstack] ' + instance.name });
  dlg.show('Jetzt im Minecraft-Launcher', [
    stepList([
      'Warte, bis der Minecraft-Launcher offen ist.',
      ['Links neben dem grünen Knopf „Spielen“ steht ein Profil. Dort muss das hier stehen:', profile],
      'Steht dort etwas anderes? Klicke darauf und wähle dieses Profil aus.',
      'Klicke auf den grünen Knopf „Spielen“.',
    ]),
  ], [
    ['Nächstes Mal direkt starten', async () => { await setS({ directLaunch: true }); dlg.close(); toast('Gemerkt. Beim nächsten Mal startet Minecraft direkt.'); }, 'ghost left'],
    ['Verstanden', () => dlg.close(), 'primary'],
  ]);
  const guide = { id: instance.id, dlg };
  launcherGuide = guide;
  dlg.closed.then(() => { if (launcherGuide === guide) launcherGuide = null; });
}

// ---------- Nach einem Absturz ----------
const playStarts = new Map();   // Instanz -> wann zuletzt gestartet
const crashesShown = new Set((() => { try { return JSON.parse(localStorage.getItem('crashesShown')) || []; } catch { return []; } })());
let watchedPlaying = [];
let crashDialogOpen = false;

// Neuen Absturz seit dem Start suchen und anzeigen. true = Fenster gezeigt.
async function checkCrashAfterPlay(id) {
  const since = playStarts.get(id);
  if (!since || S.crashDiagnostics === false) return false;
  const [top] = await api.invoke('crashes:list', id).catch(() => []);
  const instance = insts.find((item) => item.id === id);
  if (!top || top.at < since - 2000 || !instance) return false;
  return announceCrash(instance, top);
}

function announceCrash(instance, crash) {
  const key = instance.id + '/' + crash.key;
  if (crash.clean || crashDialogOpen || crashesShown.has(key)) return false;
  crashesShown.add(key);
  try { localStorage.setItem('crashesShown', JSON.stringify([...crashesShown].slice(-50))); } catch {}
  launcherGuide?.dlg.close();
  showCrashDialog(instance, crash).catch(() => {});
  return true;
}

async function showCrashDialog(instance, crash) {
  crashDialogOpen = true;
  try {
    const dlg = stepDialog('crash-dialog');
    const help = crashHelp(crash);
    const part = (label, text) => {
      const box = document.createElement('div'); box.className = 'crash-part';
      box.append(Object.assign(document.createElement('small'), { textContent: label }), textLine(text));
      return box;
    };
    const actions = await crashActions(instance, crash);
    const fixes = actions.filter((item) => item.fix);
    const run = (item) => async (button) => {
      button.disabled = true;
      try { if (await item.run() && item.fix) dlg.close(); } catch {} finally { button.disabled = false; }
    };
    const fixRow = btns(fixes.map((item, index) => [item.label, run(item), index ? 'ghost' : 'primary']));
    fixRow.classList.add('crash-fixes');
    dlg.show('Minecraft ist abgestürzt', [
      textLine(instance.name, 'muted'),
      part('Was ist passiert?', help.cause),
      part('Was kannst du tun?', help.advice),
      ...(fixes.length ? [fixRow] : []),
    ], [
      ...actions.filter((item) => !item.fix).map((item) => [item.label, run(item)]),
      ['Schließen', () => dlg.close(), fixes.length ? 'ghost' : 'primary'],
    ]);
    await dlg.closed;
  } finally { crashDialogOpen = false; }
}

api.onPlaying?.((active) => {
  const now = Array.isArray(active) ? active : [];
  for (const id of now) if (!playStarts.has(id)) playStarts.set(id, Date.now());
  if (launcherGuide && now.includes(launcherGuide.id)) launcherGuide.dlg.close();
  for (const id of watchedPlaying) if (!now.includes(id)) for (const wait of [1500, 8000]) setTimeout(() => checkCrashAfterPlay(id), wait);
  watchedPlaying = now;
});

// Stürzt Minecraft schon beim Laden ab, sieht die Spielzeit-Messung es vielleicht nie: nach dem Start 10 Minuten lang nachsehen
function watchForCrash(id, started) {
  const timer = setInterval(() => {
    if (Date.now() - started > 10 * 60000 || playStarts.get(id) !== started) { clearInterval(timer); return; }
    if (!watchedPlaying.includes(id)) checkCrashAfterPlay(id).then((shown) => { if (shown) clearInterval(timer); });
  }, 10000);
}
window.addEventListener('focus', () => { for (const id of playStarts.keys()) if (!watchedPlaying.includes(id)) checkCrashAfterPlay(id); });
