function detailDialog(title, className) {
  const dialog = document.createElement('dialog');
  dialog.className = className;
  const heading = document.createElement('div');
  heading.className = 'dh';
  heading.textContent = title;
  const body = document.createElement('div');
  body.className = 'db library-dialog-body';
  const footer = document.createElement('div'); footer.className = 'df';
  const close = document.createElement('button');
  close.type = 'button'; close.className = 'ghost'; close.textContent = 'Schließen';
  close.onclick = () => dialog.close();
  footer.append(close);
  dialog.append(heading, body, footer);
  dialog.onclose = () => dialog.remove();
  document.body.append(dialog);
  dialog.showModal();
  return { dialog, heading, body, footer };
}

async function openModPage(instance, item) {
  if (!instance || document.querySelector('dialog[open]')) return;
  const kind = kindOf(item);
  const { dialog, heading, body, footer } = detailDialog(item.title || item.file, 'mod-detail-dialog');
  if (item.file) footer.append(syncButton('Im Ordner zeigen', () => call('app:showMod', { id: instance.id, file: item.file })));
  if (item.projectId) footer.append(syncButton('Auf Modrinth öffnen', () =>
    call('app:openUrl', 'https://modrinth.com/project/' + encodeURIComponent(item.projectId))));
  body.textContent = item.projectId ? 'Modrinth-Projekt wird geladen …' : 'Suche die Datei auf Modrinth …';
  try {
    const project = await withLoading(() => api.invoke('mr:project', { id: instance.id, projectId: item.projectId, kind, file: item.file }));
    if (!dialog.open) return;
    if (!project) {
      body.textContent = 'Für „' + item.file + '“ wurde keine passende Projektseite auf Modrinth gefunden.';
      return;
    }
    heading.textContent = project.title;
    body.replaceChildren();
    const summary = document.createElement('p'); summary.textContent = project.summary;
    if (Number.isFinite(project.downloads)) summary.append(document.createTextNode(' · ' + project.downloads.toLocaleString('de-DE') + ' Downloads'));
    if (project.icon) {
      const icon = new Image();
      icon.className = 'library-icon'; icon.alt = ''; icon.src = project.icon;
      body.append(icon);
    }
    body.append(summary);
    if (project.gallery.length) {
      const gallery = document.createElement('div'); gallery.className = 'library-gallery';
      for (const src of project.gallery) {
        const img = new Image(); img.src = src; img.loading = 'lazy'; img.alt = project.title;
        gallery.append(img);
      }
      enableImageZoom(gallery);
      body.append(gallery);
    }
    body.append(modVersionList(instance, item, kind, project, dialog));
    if (project.description) {
      const description = document.createElement('div');
      description.className = 'library-description';
      showModDescription(description, project.description);
      body.append(description);
    }
    if (!item.projectId) footer.append(syncButton('Auf Modrinth öffnen', () => call('app:openUrl', project.url)));
    const selected = cur?.id === instance.id ? cur : insts.find((i) => i.id === instance.id);
    const installed = item.file || selected?.mods.some((m) => m.projectId === item.projectId);
    if (!installed && project.versions?.length) {
      footer.append(syncButton('Installieren', async () => {
        if (!(await confirmInstall(instance.id, item.projectId, kind, project.title))) return;
        const result = await work('Installiere ' + project.title + ' …', () => api.invoke('mr:install', {
          id: instance.id, projectId: item.projectId, kind,
        }));
        dialog.close();
        await load();
        toast(result.warnings.length ? result.warnings.join(' · ') : withAdded(project.title + ' installiert', result.added), !!result.warnings.length);
      }, true));
    }
  } catch (error) { body.textContent = errText(error); }
}

// Alle passenden Versionen eines Mods: bestimmte Version installieren oder zu ihr wechseln
function modVersionList(instance, item, kind, project, dialog) {
  const box = document.createElement('details'); box.className = 'mv-box';
  const selected = () => (cur?.id === instance.id ? cur : insts.find((i) => i.id === instance.id));
  const installedMod = () => selected()?.mods.find((m) => m.projectId === (item.projectId || project.id) || (item.file && m.file === item.file));
  const sum = document.createElement('summary');
  box.append(sum);
  if (!project.versions) { sum.textContent = 'Versionen konnten gerade nicht geladen werden'; return box; }
  if (!project.versions.length) { sum.textContent = 'Keine passende Version für diese Instanz'; return box; }
  const typeName = { release: 'Stabil', beta: 'Beta', alpha: 'Alpha' };
  const draw = () => {
    for (const row of box.querySelectorAll('.mv-row, .mv-more')) row.remove();
    const mine = installedMod();
    sum.textContent = 'Versionen (' + project.versions.length + ')' + (mine?.version ? ' · installiert: ' + mine.version : '');
    for (const v of project.versions) {
      const row = document.createElement('div'); row.className = 'mv-row' + (mine?.versionId === v.id ? ' on' : '');
      const txt = document.createElement('div');
      const name = document.createElement('b'); name.textContent = v.version + (v === project.versions[0] ? ' · neueste' : '');
      const sub = document.createElement('small');
      sub.textContent = [typeName[v.channel] || v.channel, v.mc?.length ? 'Minecraft ' + v.mc.at(-1) : '', v.date ? new Date(v.date).toLocaleDateString('de-DE') : ''].filter(Boolean).join(' · ');
      txt.append(name, sub);
      const btn = document.createElement('button'); btn.type = 'button'; btn.className = 'ghost sm';
      if (mine?.versionId === v.id) { btn.textContent = '✓ Installiert'; btn.disabled = true; }
      else if (mine) {
        btn.textContent = 'Zu dieser wechseln';
        btn.onclick = async () => {
          if (!mine.projectId) { toast('Diese Datei ist nicht mit Modrinth verknüpft.', 'hint'); return; }
          btn.disabled = true; btn.innerHTML = '<span class="spin"></span>';
          try {
            const inst = await work('Wechsle ' + project.title + ' auf ' + v.version + ' …', () => call('mr:setVersion', { id: instance.id, projectId: mine.projectId, versionId: v.id }));
            if (cur?.id === inst.id) cur = inst;
            await load(); toast(project.title + ' ist jetzt Version ' + v.version);
            draw();
          } catch { btn.disabled = false; btn.textContent = 'Zu dieser wechseln'; }
        };
      } else {
        btn.textContent = 'Installieren'; btn.className = v === project.versions[0] ? 'primary sm' : 'ghost sm';
        btn.onclick = async () => {
          if (!(await confirmInstall(instance.id, item.projectId || project.id, kind, project.title))) return;
          btn.disabled = true; btn.innerHTML = '<span class="spin"></span>';
          try {
            const result = await work('Installiere ' + project.title + ' ' + v.version + ' …', () => call('mr:install', { id: instance.id, projectId: item.projectId || project.id, kind, versionId: v.id }));
            await load();
            toast(result.warnings.length ? result.warnings.join(' · ') : withAdded(project.title + ' ' + v.version + ' installiert', result.added), !!result.warnings.length);
            draw();
          } catch { btn.disabled = false; btn.textContent = 'Installieren'; }
        };
      }
      row.append(txt, btn); box.append(row);
    }
  };
  draw();
  return box;
}

// Bilder gross ansehen: Klick auf ein Bild oeffnet es im Vordergrund. Schliessen per Klick oder Esc, Pfeiltasten wechseln das Bild.
function openLightbox(sources, start = 0) {
  const list = sources.filter(Boolean);
  if (!list.length || document.querySelector('dialog.lightbox')) return;
  let index = Math.max(0, Math.min(start, list.length - 1));
  const dialog = document.createElement('dialog');
  dialog.className = 'lightbox';
  dialog.setAttribute('aria-label', 'Bildansicht');
  const img = new Image();
  img.alt = ''; img.referrerPolicy = 'no-referrer';
  const count = document.createElement('div'); count.className = 'lightbox-count';
  const prev = document.createElement('button'); prev.type = 'button'; prev.className = 'lightbox-nav prev'; prev.textContent = '\u2039'; prev.setAttribute('aria-label', 'Vorheriges Bild');
  const next = document.createElement('button'); next.type = 'button'; next.className = 'lightbox-nav next'; next.textContent = '\u203A'; next.setAttribute('aria-label', 'N\u00e4chstes Bild');
  const show = (step) => {
    index = (index + step + list.length) % list.length;
    img.src = list[index];
    count.textContent = list.length > 1 ? (index + 1) + ' / ' + list.length : '';
  };
  prev.hidden = next.hidden = list.length < 2;
  prev.onclick = (event) => { event.stopPropagation(); show(-1); };
  next.onclick = (event) => { event.stopPropagation(); show(1); };
  img.onclick = (event) => event.stopPropagation();
  dialog.onclick = () => dialog.close();
  dialog.onkeydown = (event) => {
    if (list.length < 2) return;
    if (event.key === 'ArrowLeft') { event.preventDefault(); show(-1); }
    else if (event.key === 'ArrowRight') { event.preventDefault(); show(1); }
  };
  dialog.onclose = () => dialog.remove();
  dialog.append(img, prev, next, count);
  document.body.append(dialog);
  show(0);
  dialog.showModal();
}

// Bilder in einem Container (Galerie oder Beschreibung) anklickbar machen
function enableImageZoom(container, selector = 'img[src]') {
  const images = [...container.querySelectorAll(selector)];
  for (const img of images) {
    if (img.closest('a[href]')) continue; // Bilder in Links (z. B. Abzeichen) bleiben Links
    img.classList.add('zoomable');
    img.onclick = () => {
      if (img.naturalWidth && img.naturalWidth < 100) return; // winzige Symbole nicht vergroessern
      const zoomable = images.filter((item) => item.classList.contains('zoomable'));
      openLightbox(zoomable.map((item) => item.src), zoomable.indexOf(img));
    };
  }
}

function showModDescription(container, markdown) {
  const html = window.markdownit({ html: true }).render(markdown);
  const content = window.DOMPurify.sanitize(html, {
    RETURN_DOM_FRAGMENT: true,
    ALLOWED_TAGS: ['p', 'div', 'span', 'h1', 'h2', 'h3', 'h4', 'h5', 'h6', 'a', 'img', 'br', 'hr',
      'strong', 'b', 'em', 'i', 's', 'del', 'ul', 'ol', 'li', 'blockquote', 'pre', 'code',
      'details', 'summary', 'table', 'thead', 'tbody', 'tr', 'th', 'td'],
    ALLOWED_ATTR: ['href', 'src', 'alt', 'title', 'width', 'height', 'align', 'colspan', 'rowspan', 'start'],
    ALLOWED_URI_REGEXP: /^https:\/\//i,
    ALLOW_DATA_ATTR: false,
    ALLOW_ARIA_ATTR: false,
  });
  for (const link of content.querySelectorAll('a[href]')) {
    const url = URL.parse(link.href);
    if (url?.protocol !== 'https:' || url.username || url.password) {
      link.removeAttribute('href');
      continue;
    }
    link.addEventListener('click', (event) => {
      event.preventDefault();
      call('app:openUrl', url.href);
    });
    link.addEventListener('auxclick', (event) => event.preventDefault());
    link.addEventListener('contextmenu', (event) => event.preventDefault());
  }
  for (const img of content.querySelectorAll('img[src]')) {
    img.loading = 'lazy'; img.referrerPolicy = 'no-referrer';
  }
  container.replaceChildren(content);
  enableImageZoom(container);
}

api.onPlaytimeClose(() => {
  const { dialog, body, footer } = detailDialog('Minecraft läuft noch', 'friend-library-dialog');
  body.textContent = 'Modstack kann im Windows-Infobereich weiter die Spielzeit erfassen. Sobald du Minecraft beendest, schließt sich auch Modstack.';
  let decided = false;
  function respond(choice) {
    decided = true;
    dialog.close();
    return api.invoke('win:closeDecision', choice);
  }
  footer.replaceChildren(
    syncButton('Abbrechen', () => respond('cancel')),
    syncButton('Ganz beenden', () => respond('quit')),
    syncButton('Im Hintergrund weiter', () => respond('background'), true),
  );
  dialog.onclose = () => {
    dialog.remove();
    if (!decided) api.invoke('win:closeDecision', 'cancel').catch(() => {});
  };
});

let scanningMods = false;
async function refreshFolderMods(instance, explicit = false) {
  if (!instance || scanningMods || (busy && !explicit)) return;
  scanningMods = true;
  try {
    const scan = () => api.invoke('instances:rescanMods', instance.id);
    const next = await (explicit ? withLoading(scan) : scan());
    if (JSON.stringify(next.mods) === JSON.stringify(instance.mods)) {
      if (explicit) toast('Instanzordner ist abgeglichen');
      return;
    }
    const index = insts.findIndex((i) => i.id === instance.id);
    if (index < 0) return;
    insts[index] = next;
    if (cur?.id === instance.id && view === 'inst') {
      cur = next;
      if (tab === 'mods') drawMods();
      renderHead();
    }
    renderList();
    if (explicit) toast('Instanzordner abgeglichen');
  } catch (error) {
    if (explicit) toast(errText(error), true);
  } finally { scanningMods = false; }
}

async function showFriendLibrary(entry) {
  if (!entry?.accepted || entry.group || document.querySelector('dialog[open]')) return;
  const { dialog, body } = detailDialog(entry.name, 'friend-library-dialog');
  const profile = document.createElement('div'); profile.className = 'friend-library-head';
  profile.append(friendAvatar(entry), document.createTextNode(friendActivity(entry) || 'Freund'));
  body.append(profile);
  const join = entry.status?.pack ? document.createElement('div') : null;
  if (join) { join.className = 'friend-join'; body.append(join); }
  const title = document.createElement('h3'); title.textContent = 'Mit dir geteilte Modpacks';
  const packs = document.createElement('div');
  body.append(title, packs);
  let before, count = 0;
  const seen = new Set();
  const more = syncButton('Ältere Packs laden', loadPage);
  body.append(more);
  async function loadPage() {
    try {
      const page = await api.invoke('friends:shared', { id: entry.id, before });
      if (!dialog.open) return;
      before = page.before;
      more.hidden = !before;
      for (const row of page.packs) {
        if (row.mine || seen.has(row.content)) continue;
        seen.add(row.content); count++;
        const card = document.createElement('article'); card.className = 'friend-library-pack';
        if (row.kind === 'sync') renderSharedSyncCard(card, row, entry.id, () => dialog.close());
        else {
          const name = document.createElement('strong'); name.textContent = row.title;
          card.append(name, syncButton('Installieren', async () => {
            if (!await ask({ title: 'Modpack installieren?', text: row.title, okText: 'Installieren' })) return;
            dialog.close();
            await cfRun('share:importCode', row.content);
          }, true));
        }
        packs.append(card);
      }
      title.textContent = count ? 'Mit dir geteilte Modpacks' : 'Auf dieser Seite gibt es keine geteilten Modpacks';
    } catch (error) { packs.textContent = errText(error); }
  }
  more.hidden = true;
  await loadPage();
  if (join) await drawFriendJoin(join, entry, dialog);
}

// "Mitspielen": das Pack, das der Freund gerade spielt, starten, installieren oder anfragen
const samePack = (a, b) => String(a || '').trim().toLowerCase() === String(b || '').trim().toLowerCase();
async function drawFriendJoin(box, entry, dialog) {
  const pack = entry.status.pack;
  const text = document.createElement('div');
  const title = document.createElement('strong'); title.textContent = entry.name + ' spielt gerade ' + pack;
  const hint = document.createElement('small');
  text.append(title, hint);
  box.replaceChildren(text);
  const local = insts.find((instance) => samePack(instance.name, pack));
  if (local) {
    hint.textContent = 'Du hast dieses Pack schon installiert.';
    box.append(syncButton('Mitspielen', async () => { dialog.close(); await play(local); }, true));
    return;
  }
  // In den geteilten Packs des Chats nach dem gleichen Namen suchen (die neuesten Seiten)
  let shared, before;
  try {
    for (let page = 0; page < 3 && !shared; page++) {
      const result = await api.invoke('friends:shared', { id: entry.id, before });
      shared = result.packs.find((row) => !row.mine && samePack(row.title, pack));
      before = result.before;
      if (!before) break;
    }
  } catch {}
  if (!dialog.open) return;
  if (shared?.kind === 'pack') {
    hint.textContent = 'Das Pack wird installiert und direkt gestartet.' + (shared.invite?.address ? ' Die Serveradresse kommt in die Zwischenablage.' : '');
    box.append(syncButton('Installieren und mitspielen', async () => {
      dialog.close();
      const instance = await work('Installiere ' + pack + ' …', () => call('share:importCode', shared.content));
      if (!instance) return;
      await load(instance.id);
      if (shared.invite?.address) { await navigator.clipboard.writeText(shared.invite.address).catch(() => {}); toast('Serveradresse kopiert: ' + shared.invite.address); }
      await play(instance);
    }, true));
    return;
  }
  if (shared?.kind === 'sync') {
    hint.textContent = 'Es ist ein gemeinsames Pack. Tritt ihm unten bei, dann kannst du mitspielen.';
    return;
  }
  hint.textContent = entry.name + ' hat dir dieses Pack noch nicht geschickt.';
  const request = syncButton('Pack anfragen', async () => {
    await api.invoke('friends:sendText', { id: entry.id, text: 'Kannst du mir „' + pack + '“ schicken? Ich will mitspielen.' });
    request.replaceWith(Object.assign(document.createElement('small'), { textContent: 'Anfrage gesendet.' }));
  }, true);
  box.append(request);
}
