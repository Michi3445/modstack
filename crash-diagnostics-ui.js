let crashCheckRunning = false;

// Was man nach einem Absturz tun kann. fix = behebt das Problem wahrscheinlich; run liefert true, wenn es erledigt ist.
async function crashActions(instance, crash) {
  const args = { id: instance.id, key: crash.key };
  const list = [];
  const add = (label, run, fix = true) => list.push({ label, run, fix });
  const mod = crash.mod && instance.mods.find((m) => m.file === crash.mod.file && !m.disabled);
  if (crash.type === 'memory') {
    const total = await call('sys:info', undefined, true).then((info) => info.totalMb).catch(() => 8192);
    const ram = nextRamMb(instance.ram, total);
    if (ram) add('RAM auf ' + ram / 1024 + ' GB erhöhen', async () => {
      await call('instances:settings', { id: instance.id, ram });
      await load(cur?.id);
      toast('Erledigt. ' + instance.name + ' hat jetzt ' + ram / 1024 + ' GB RAM. Klicke noch einmal auf „Spielen“.');
      return true;
    });
    else add('RAM-Einstellungen öffnen', async () => { openPackSettings(instance); return true; });
  }
  if (crash.type === 'dependency' && crash.dependency) add('Fehlende Mod installieren', async () => {
    const installed = await work('Suche die fehlende Mod …', () => call('crashes:installDependency', args));
    if (installed) { await load(cur?.id); toast('Erledigt. Klicke noch einmal auf „Spielen“.'); return true; }
    searchState.mod = { q: crash.dependency, offset: 0 };
    tab = 'search-mod';
    select(insts.find((item) => item.id === instance.id));
    toast('Wähle hier die passende Mod aus und klicke auf „Installieren“.', 'hint');
    return true;
  });
  if (mod) {
    add('„' + mod.title + '“ ausschalten', async () => {
      await call('mods:toggle', { id: instance.id, file: mod.file });
      await load(cur?.id);
      toast('„' + mod.title + '“ ist jetzt aus. Klicke noch einmal auf „Spielen“.');
      return true;
    });
    if (instance.history?.some((change) => change.next?.file === mod.file)) {
      add('Vorherige Version der Mod', async () => { await undoModChange(instance, await call('history:previous', { id: instance.id, file: mod.file })); return true; });
    }
  }
  if (crash.type === 'duplicate') add('Mod-Liste öffnen', async () => { tab = 'mods'; select(insts.find((item) => item.id === instance.id)); return true; });
  if (!mod && ['unknown', 'conflict', 'minecraft', 'java', 'dependency'].includes(crash.type)) {
    // Ohne erkannte Mod ist die letzte Änderung der letzten sieben Tage der beste Verdacht
    const last = (await call('history:list', instance.id, true).catch(() => [])).at(-1);
    const title = last && !last.config && (last.next?.title || last.old?.title || last.next?.file || last.old?.file);
    if (title && Date.parse(new Date(last.at)) > Date.now() - 7 * 86400000) {
      add('Letzte Änderung rückgängig machen (' + title + ')', async () => { await undoModChange(instance, last.id); return true; });
    }
  }
  add('Bericht öffnen', () => call('crashes:open', args), false);
  add('Bericht kopieren', async () => { await call('crashes:copy', args); toast(crash.truncated ? 'Berichtsauszug kopiert' : 'Bericht kopiert'); }, false);
  return list;
}

async function checkInstanceCrash(instance) {
  const spot = $('#crashNotice');
  if (!spot || crashCheckRunning || S.crashDiagnostics === false) return;
  crashCheckRunning = true;
  try {
    const [top] = await call('crashes:list', instance.id, true);
    if (!top || cur?.id !== instance.id || !spot.isConnected) return;
    spot.hidden = false;
    if (top.clean) { spot.hidden = true; return; }
    spot.querySelector('span').textContent = crashHelp(top).cause;
    spot.querySelector('button').onclick = async () => {
      tab = 'settings';
      renderHead();
      await renderSettings();
      document.querySelector('.pack-crashes')?.scrollIntoView({ block: 'start' });
    };
    if (top.at >= Date.now() - 10 * 60 * 1000) announceCrash(instance, top);
  } catch {} finally {
    crashCheckRunning = false;
    if (view === 'inst' && cur && cur.id !== instance.id) checkInstanceCrash(cur);
  }
}

function renderInstanceCrashes(container, instance) {
  if (S.crashDiagnostics === false) return;
  const section = container.querySelector('.pack-crashes');
  section.hidden = false;
  const list = section.querySelector('.crash-list');
  const render = async () => {
    try {
      const entries = await call('crashes:list', instance.id, true);
      list.replaceChildren();
      if (!entries.length) { list.textContent = 'Keine Abstürze gefunden.'; return; }
      for (const crash of entries) {
        const row = document.createElement('section'); row.className = 'crash-card';
        const heading = document.createElement('b'); heading.textContent = 'Minecraft ist abgestürzt';
        const date = document.createElement('small'); date.textContent = new Date(crash.at).toLocaleString('de-DE');
        const help = crashHelp(crash);
        const desc = document.createElement('p'); desc.textContent = help.cause + ' ' + help.advice;
        row.append(heading, date, desc);
        if (crash.mod || crash.modId) {
          const source = document.createElement('small');
          source.textContent = 'Wahrscheinlich beteiligter Mod: ' + (crash.mod?.title || crash.modId);
          row.append(source);
        }
        row.append(btns((await crashActions(instance, crash)).map((item) => [item.label, async () => { try { await item.run(); } catch {} }, 'ghost sm'])));
        list.append(row);
      }
    } catch (error) { list.textContent = errText(error); }
  };
  render();
}
