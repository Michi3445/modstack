// Verständliche Texte für Fehler und Abstürze: was ist passiert, was kann man tun.
// Reine Textlogik ohne Oberfläche, läuft in der Oberfläche und in den Tests.
(function (root) {
  const SERVICES = [
    [/modrinth/i, 'Modrinth'], [/curseforge|forgecdn/i, 'CurseForge'], [/minecraftforge/i, 'Forge'], [/neoforged/i, 'NeoForge'],
    [/fabricmc/i, 'Fabric'], [/quiltmc/i, 'Quilt'], [/mojang|minecraft\.net|minecraftservices/i, 'Minecraft'],
    [/microsoft|xbox/i, 'Microsoft'], [/adoptium/i, 'der Java-Download'], [/firebase|googleapis/i, 'der Freunde-Dienst'], [/github/i, 'GitHub'],
  ];
  const serviceOf = (text) => {
    const host = /https?:\/\/([^/\s:]+)/i.exec(text)?.[1] || /Keine Antwort von ([\w.-]+)/i.exec(text)?.[1] || text;
    return SERVICES.find(([re]) => re.test(host))?.[1] || '';
  };
  const RETRY = 'Warte kurz und versuche es dann noch einmal.';
  const upper = (text) => text[0].toUpperCase() + text.slice(1);

  // Liefert { title, text }. Meldungen, die schon verständlich sind, bleiben unverändert.
  function explainError(message) {
    const raw = String(message || '').trim();
    const service = serviceOf(raw);
    const is = (re) => re.test(raw);

    if (is(/Mojang-Launcher (?:laeuft noch|wurde während)/i)) return { title: 'Der Minecraft-Launcher ist noch offen', text: 'Schließe den Minecraft-Launcher und klicke dann in Modstack noch einmal auf „Spielen“.' };
    if (is(/Minecraft hat sich sofort beendet/i)) return { title: 'Minecraft ist gleich wieder zugegangen', text: 'Meistens passt eine Mod nicht. Hast du zuletzt eine Mod hinzugefügt oder aktualisiert? Dann schalte sie aus und versuche es noch einmal.' };
    if (is(/Loader-Installer fehlgeschlagen|Version nach Installation nicht gefunden/i)) return { title: 'Forge oder NeoForge ließ sich nicht einrichten', text: 'Schließe Minecraft und den Minecraft-Launcher. Klicke dann noch einmal auf „Spielen“.' };
    if (is(/^Java konnte nicht gestartet werden/i)) return { title: 'Java startet nicht', text: 'Minecraft braucht Java. Starte den PC neu und versuche es noch einmal. Prüfe auch, ob dein Virenscanner etwas blockiert hat.' };
    const loader = /^Kein (\S+?)(?:-Loader)? fuer (\S+)/i.exec(raw);
    if (loader) return { title: 'Diese Kombination gibt es nicht', text: `${upper(loader[1])} ist für Minecraft ${loader[2]} nicht verfügbar. Erstelle eine neue Instanz mit einer anderen Minecraft-Version oder einem anderen Loader.` };
    const version = /^Keine passende Version fuer (\S+)/i.exec(raw);
    if (version) return { title: 'Passt nicht zu dieser Instanz', text: `Das gibt es nicht für deine Minecraft-Version (${version[1]}) oder deinen Loader. Such dir etwas anderes aus.` };

    if (is(/ENOSPC|no space left/i)) return { title: 'Die Festplatte ist voll', text: 'Lösche Dateien, die du nicht mehr brauchst, und versuche es dann noch einmal.' };
    if (is(/\b(?:EBUSY|EPERM|EACCES|ENOTEMPTY)\b/)) return { title: 'Eine Datei wird gerade benutzt', text: 'Schließe Minecraft und den Minecraft-Launcher und versuche es noch einmal. Hilft das nicht, starte den PC neu.' };
    if (is(/\bENOENT\b/)) return { title: 'Eine Datei fehlt', text: 'Sie wurde gelöscht oder verschoben. Starte Modstack neu und versuche es noch einmal.' };

    if (is(/Pr(?:ue|ü)fsumme|Dateigr(?:oe|ö)(?:ss|ß)e stimmt nicht/i)) return { title: 'Der Download ist beschädigt', text: 'Beim Herunterladen ist etwas schiefgegangen. Versuche es noch einmal.' };
    const status = /HTTP (\d{3})\b/i.exec(raw)?.[1] || /fehlgeschlagen \((?:HTTP )?(\d{3})\)/i.exec(raw)?.[1];
    if (status) {
      const who = upper(service || 'Der Server');
      if (status === '429') return { title: 'Zu viele Anfragen', text: `${who} braucht eine kurze Pause. Warte eine Minute und versuche es dann noch einmal.` };
      if (status >= '500') return { title: `${who} hat gerade ein Problem`, text: 'Das liegt nicht an dir. Warte ein paar Minuten und versuche es dann noch einmal.' };
      if (status === '404') return { title: 'Nicht gefunden', text: `${who} hat das nicht mehr. Vielleicht wurde es gelöscht.` };
      if (status === '401' || status === '403') return { title: 'Zugriff abgelehnt', text: `${who} hat die Anfrage abgelehnt. ${RETRY}` };
      return { title: 'Das Laden hat nicht geklappt', text: `${who} hat mit einem Fehler geantwortet. ${RETRY}` };
    }
    if (is(/fetch failed|Failed to fetch|Keine Antwort von|ENOTFOUND|ECONN\w+|ETIMEDOUT|EAI_AGAIN|UND_ERR|ERR_INTERNET|ERR_NETWORK|socket hang up|^terminated$|network error/i)) {
      return { title: 'Keine Verbindung', text: `Modstack erreicht ${service.replace(/^der /, 'den ') || 'den Server'} gerade nicht. Prüfe dein Internet oder WLAN und versuche es noch einmal.` };
    }
    if (is(/Melde dich|Anmeldung ist abgelaufen/i)) return { title: 'Anmeldung nötig', text: raw };

    // Programmfehler und englische Meldungen helfen niemandem weiter
    if (!raw || is(/\b(?:TypeError|ReferenceError|RangeError|SyntaxError)\b|is not (?:a function|defined|iterable|valid JSON)|Cannot (?:read|set|find)|Unexpected (?:token|end)|\bundefined\b|No handler registered|\bE[A-Z]{4,}:|\baborted\b/)) {
      return { title: 'Da ist etwas schiefgelaufen', text: 'Versuche es noch einmal. Passiert es wieder, starte Modstack neu. Hilft auch das nicht, klicke auf „Fehler kopieren“ und schick den Text jemandem, der dir helfen kann.' };
    }
    return { title: 'Das hat nicht geklappt', text: raw };
  }

  // Technischer Text zum Verschicken. Der Windows-Benutzername wird aus Pfaden entfernt.
  function errorReport({ message, action, version, instance, at = new Date() }) {
    return [
      'Modstack-Fehler',
      'Zeit: ' + at.toLocaleString('de-DE'),
      'Modstack: ' + (version || 'unbekannt'),
      instance ? `Instanz: ${instance.name} (Minecraft ${instance.mc}, ${instance.loader}${instance.loaderVersion ? ' ' + instance.loaderVersion : ''})` : '',
      action ? 'Aktion: ' + action : '',
      'Meldung: ' + String(message || ''),
    ].filter(Boolean).join('\n').replace(/([A-Z]:[\\/]+Users[\\/]+)[^\\/\r\n]+/gi, '$1...');
  }

  // Absturz erklären: { cause, advice }
  function crashHelp(crash) {
    const mod = crash.mod?.title || crash.modId || '';
    const subject = mod ? `„${mod}“` : 'Eine Mod';
    switch (crash.type) {
      case 'memory': return { cause: 'Minecraft hatte zu wenig Arbeitsspeicher (RAM).', advice: 'Gib diesem Modpack mehr RAM und starte es noch einmal.' };
      case 'dependency': return {
        cause: crash.dependency ? `${subject} braucht eine andere Mod: „${crash.dependency}“. Sie fehlt oder hat die falsche Version.` : 'Eine Mod braucht eine andere Mod, die fehlt oder die falsche Version hat.',
        advice: crash.dependency ? 'Installiere die fehlende Mod oder schalte die andere aus.' : 'Hast du zuletzt eine Mod hinzugefügt? Dann schalte sie aus.' };
      case 'minecraft': return { cause: `${subject} ist für eine andere Minecraft-Version gemacht.`, advice: mod ? 'Schalte die Mod aus oder installiere die passende Version.' : 'Hast du zuletzt eine Mod hinzugefügt? Dann schalte sie aus.' };
      case 'java': return { cause: `${subject} braucht eine andere Java-Version.`, advice: 'Schalte die Mod aus oder nimm eine andere Version davon.' };
      case 'duplicate': return { cause: 'Eine Mod ist doppelt installiert.', advice: 'Schau in die Mod-Liste und entferne eine der beiden Dateien.' };
      case 'graphics': return { cause: 'Minecraft kommt mit der Grafikkarte nicht zurecht.', advice: 'Starte den PC neu und aktualisiere den Grafiktreiber. Hast du einen Shader an, schalte ihn aus.' };
      case 'conflict': return { cause: mod ? `${subject} verträgt sich nicht mit einer anderen Mod oder mit dieser Minecraft-Version.` : 'Zwei Mods vertragen sich nicht.', advice: mod ? 'Schalte die Mod aus und starte noch einmal.' : 'Mach deine letzte Änderung rückgängig oder schalte die zuletzt hinzugefügte Mod aus.' };
      default: return { cause: 'Die Ursache ist nicht eindeutig.', advice: 'Hast du zuletzt etwas geändert? Dann mach das rückgängig. Sonst kopiere den Bericht und schick ihn jemandem, der dir helfen kann.' };
    }
  }

  // Nächste sinnvolle RAM-Stufe in MB, oder null, wenn der PC nicht mehr hergibt (2 GB bleiben für Windows frei)
  function nextRamMb(current, totalMb) {
    const max = Math.max(2, Math.floor(totalMb / 1024) - 2) * 1024;
    const now = current || 2048;
    const next = Math.min(max, Math.max(4096, now + 2048));
    return next > now ? next : null;
  }

  const api = { explainError, errorReport, crashHelp, nextRamMb };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else Object.assign(root, api);
})(typeof window !== 'undefined' ? window : globalThis);
