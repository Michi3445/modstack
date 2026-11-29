const { randomBytes } = require('node:crypto');
const { GROUP_ID } = require('./friends-groups');

const PACK_ID = /^s-[a-f0-9]{32}$/;
const MOD_ID = /^[A-Za-z0-9]{4,32}$/;
const UID = /^[A-Za-z0-9_-]{1,128}$/;
const VERSION = /^[A-Za-z0-9][A-Za-z0-9_+.\-]{0,47}$/;
const KINDS = new Set(['mod', 'resourcepack', 'shader']);
const LOADERS = new Set(['fabric', 'quilt', 'forge', 'neoforge']);
const STAMP = { '.sv': 'timestamp' };

function checkedPack(pack) {
  if (!pack || typeof pack.owner !== 'string' || !UID.test(pack.owner) ||
      ![pack.mc, pack.loaderVersion].every((value) => typeof value === 'string' && VERSION.test(value)) ||
      !LOADERS.has(pack.loader) || typeof pack.name !== 'string' || !pack.name.trim() || pack.name.length > 80 ||
      !Number.isSafeInteger(pack.revision) || pack.revision < 1 || pack.revision > 1000000) {
    throw new Error('Das gemeinsame Pack enthält ungültige Angaben.');
  }
  const entries = Object.entries(pack.entries || {});
  const manual = Object.values(pack.manual || {});
  if (entries.length > 500 || manual.length > 100 ||
      entries.some(([id, entry]) => !MOD_ID.test(id) || !entry || typeof entry.versionId !== 'string' || !MOD_ID.test(entry.versionId) ||
        !KINDS.has(entry.kind) || typeof entry.optional !== 'boolean' ||
        typeof entry.title !== 'string' || !entry.title.length || entry.title.length > 100 ||
        typeof entry.version !== 'string' || entry.version.length > 80) ||
      manual.some((name) => typeof name !== 'string' || !name.length || name.length > 200 || /[\\/:]/.test(name))) {
    throw new Error('Das gemeinsame Pack enthält ungültige oder zu viele Dateien.');
  }
  const out = { ...pack, entries: Object.fromEntries(entries.sort(([a], [b]) => a.localeCompare(b, 'en'))), manual };
  // Pack-Bild: Modrinth-Link, kleines JPEG oder gezeichnetes Motiv; alles andere wird verworfen
  if (!(typeof out.icon === 'string' && out.icon.length <= 20000 &&
      (/^https:\/\/cdn\.modrinth\.com\/[^"'\s]{1,280}$/.test(out.icon) || /^data:image\/jpeg;base64,[A-Za-z0-9+/]+={0,2}$/.test(out.icon)))) delete out.icon;
  if (!(out.iconGen && typeof out.iconGen.i === 'string' && /^[\w-]{1,20}$/.test(out.iconGen.i) && /^[\w#-]{0,20}$/.test(String(out.iconGen.p || '')))) delete out.iconGen;
  else out.iconGen = { i: out.iconGen.i, p: String(out.iconGen.p || '') };
  if (out.icon) delete out.iconGen;
  return out;
}

// Änderungen eines Mitglieds: Name und optionale Einstellungen bleiben wie beim Besitzer,
// optionale Mods, die das Mitglied nicht installiert hat, bleiben im Pack.
function memberDraft(draft, previous, ref) {
  const entries = {};
  for (const [id, entry] of Object.entries(draft.entries)) entries[id] = { ...entry, optional: !!previous.entries[id]?.optional };
  for (const [id, entry] of Object.entries(previous.entries)) {
    if (entry.optional && !entries[id] && !(ref.optional || []).includes(id)) entries[id] = entry;
  }
  const picture = previous.icon ? { icon: previous.icon } : previous.iconGen ? { iconGen: previous.iconGen } : {};
  const { icon, iconGen, ...rest } = draft;
  return { ...rest, ...picture, name: previous.name, entries };
}

function releaseNote(before, after) {
  if (!before) return 'Gemeinsames Pack erstellt';
  const plus = Object.keys(after.entries).filter((id) => !before.entries[id]).length;
  const minus = Object.keys(before.entries).filter((id) => !after.entries[id]).length;
  const update = Object.keys(after.entries).filter((id) => before.entries[id] &&
    (after.entries[id].versionId !== before.entries[id].versionId || after.entries[id].optional !== before.entries[id].optional)).length;
  const parts = [plus && `+${plus} neu`, update && `${update} aktualisiert`, minus && `−${minus} entfernt`].filter(Boolean);
  return parts.length ? 'Geändert: ' + parts.join(', ') : 'Pack-Angaben geändert';
}

module.exports = function registerSync({ handle, handleFree = handle, enqueue = (fn) => fn(), db, uid, chatId, readLinks, send, groupSend, enabled, local }) {
  const packPath = (key) => {
    if (typeof key !== 'string' || !PACK_ID.test(key)) throw new Error('Ungültige Pack-ID.');
    return '/syncPacks/' + key;
  };
  const read = async (key, headers) => {
    const result = await db(packPath(key), { headers });
    const wire = result.value;
    const entries = Object.fromEntries(Object.values(wire?.entries || {}).map(({ projectId, ...data }) => [projectId, data]));
    return { ...result, value: checkedPack({ ...wire, entries }) };
  };
  const wirePack = (pack) => ({
    ...pack, at: STAMP,
    entries: Object.fromEntries(Object.entries(pack.entries).map(([projectId, entry], i) => ['e' + i, { projectId, ...entry }])),
  });
  // Ältere Firebase-Regeln kennen das Pack-Bild noch nicht: dann ohne Bild speichern statt ganz zu scheitern
  async function putPack(key, pack, headers) {
    try { await db(packPath(key), { method: 'PUT', headers, value: wirePack(pack) }); return pack; }
    catch (error) {
      if (!pack.icon && !pack.iconGen) throw error;
      const { icon, iconGen, ...plain } = pack;
      await db(packPath(key), { method: 'PUT', headers, value: wirePack(plain) });
      return plain;
    }
  }
  const auth = () => {
    if (!enabled()) throw new Error('Pack-Synchronisierung ist in den Optionen ausgeschaltet.');
    const account = uid();
    if (!account) throw new Error('Melde dich zuerst unter Freunde an.');
    return account;
  };
  async function membership(chat, account) {
    if (GROUP_ID.test(chat)) {
      const { value } = await db('/groupIndex/' + account + '/' + chat);
      return value === 'member';
    }
    return (await readLinks(account))[chatId(chat)]?.state === 'friends';
  }
  function sendCard(key, pack) {
    return (GROUP_ID.test(pack.chat) ? groupSend : send)(pack.chat, {
      kind: 'sync', content: key, title: pack.name, revision: pack.revision, summary: pack.summary,
    });
  }
  function localSync(id, account) {
    const ref = local.read(id).sync;
    if (!ref || ref.account !== account || !PACK_ID.test(ref.packId)) throw new Error('Diese Instanz ist nicht mit deinem Konto verknüpft.');
    return ref;
  }
  // Namen von Profilen (zwischengespeichert)
  const names = new Map();
  const nameOf = (account) => {
    if (!names.has(account)) names.set(account, db('/profiles/' + account).then((r) => r.value?.name || 'Unbekannt').catch(() => 'Unbekannt'));
    return names.get(account);
  };
  // Welche Pack-Version jemand zuletzt übernommen hat (für „Wer ist aktuell?“)
  const seen = new Map();
  async function markSeen(key, revision) {
    const account = uid();
    if (!account || seen.get(key) === revision) return;
    seen.set(key, revision);
    await db('/syncSeen/' + key + '/' + account, { method: 'PUT', value: { revision, at: STAMP } }).catch(() => { seen.delete(key); });
  }
  // Nachrichten eines Chats (bis zu 200, neueste zuerst geladen)
  async function chatRows(chat) {
    const location = GROUP_ID.test(chat) ? '/groupChats/' + chat : '/chat/' + chatId(chat);
    const out = [];
    let before;
    for (let page = 0; page < 4; page++) {
      const query = before ? { orderBy: 'at', limitToLast: 50, endAt: before } : { orderBy: 'at', limitToLast: 50 };
      const rows = Object.values((await db(location, { query })).value || {});
      out.push(...rows);
      if (rows.length < 50) break;
      before = Math.min(...rows.map((row) => row.at)) - 1;
    }
    return out;
  }
  async function memberIds(chat) {
    if (GROUP_ID.test(chat)) return Object.entries((await db('/groupMembers/' + chat)).value || {}).filter(([, state]) => state === 'member').map(([id]) => id);
    return chat.split('~').filter((id) => UID.test(id));
  }

  function summaryFor(key, pack) {
    return { key, name: pack.name, revision: pack.revision, owner: pack.owner === uid(), manual: pack.manual,
      summary: pack.summary, chat: pack.chat, mc: pack.mc, loader: pack.loader, loaderVersion: pack.loaderVersion, count: Object.keys(pack.entries).length,
      optional: Object.entries(pack.entries).filter(([, item]) => item.optional).map(([id, item]) => ({ id, title: item.title })) };
  }

  handle('sync:create', async ({ id, chat, optional } = {}) => {
    const account = auth();
    if (local.read(id).sync) throw new Error('Diese Instanz ist bereits verknüpft.');
    if (typeof chat !== 'string' || !await membership(chat, account)) throw new Error('Wähle einen bestätigten Chat.');
    const key = 's-' + randomBytes(16).toString('hex');
    const draft = await local.manifest(id, optional);
    const pack = checkedPack({ ...draft, owner: account, chat, revision: 1, summary: 'Gemeinsames Pack erstellt' });
    await putPack(key, pack);
    local.bind(id, { packId: key, chat, revision: 1, account, role: 'owner', optional: optional || [], managed: Object.keys(pack.entries) }, pack.loaderVersion);
    markSeen(key, 1);
    await sendCard(key, pack);
    return summaryFor(key, pack);
  });

  handle('sync:card', async ({ key, chat } = {}) => {
    auth();
    const { value } = await read(key);
    if (value.chat !== chat) throw new Error('Diese Karte gehört zu einem anderen Chat.');
    return summaryFor(key, value);
  });

  handleFree('sync:join', async ({ key, chat, optional } = {}) => {
    const { account, value } = await enqueue(async () => {
      const account = auth();
      const { value } = await read(key);
      if (value.chat !== chat) throw new Error('Diese Karte gehört zu einem anderen Chat.');
      return { account, value };
    });
    const inst = await local.join(key, value, account, optional);
    markSeen(key, value.revision);
    return inst;
  });

  handle('sync:status', async ({ id, optional } = {}) => {
    const account = auth();
    const ref = localSync(id, account);
    if (!await membership(ref.chat, account)) {
      local.bind(id, null);
      return { detached: true };
    }
    const { value } = await read(ref.packId);
    if (value.chat !== ref.chat) throw new Error('Die Verknüpfung stimmt nicht mit dem Chat überein.');
    const role = value.owner === account ? 'owner' : 'member';
    if (ref.role !== role) local.bind(id, { ...ref, role });
    local.fillIcons(id).catch(() => {});
    if (ref.revision === value.revision) markSeen(ref.packId, value.revision);
    return { ...summaryFor(ref.packId, value), ...local.diff(id, value, optional ?? ref.optional), current: ref.revision };
  });

  handle('sync:publish', async ({ id, optional, announce, transfer } = {}) => {
    const account = auth();
    const ref = localSync(id, account);
    const { value: previous, etag } = await read(ref.packId, { 'X-Firebase-ETag': 'true' });
    const isOwner = previous.owner === account;
    if (transfer && !isOwner) throw new Error('Nur der Pack-Besitzer kann den Besitz übertragen.');
    if (!etag) throw new Error('Die Pack-Version konnte nicht geprüft werden.');
    // Alle im Chat dürfen Änderungen teilen, aber nur auf Basis der neuesten Pack-Version
    if (!transfer && ref.revision !== previous.revision) {
      throw new Error('Es gibt eine neuere Pack-Version. Übernimm sie zuerst, dann werden deine Änderungen geteilt.');
    }
    if (transfer && (!UID.test(transfer) || transfer === account ||
        (GROUP_ID.test(previous.chat)
          ? (await db('/groupMembers/' + previous.chat + '/' + transfer)).value !== 'member'
          : !previous.chat.split('~').includes(transfer)))) throw new Error('Wähle ein Mitglied des Chats.');
    const draft = transfer ? previous : isOwner ? await local.manifest(id, optional ?? ref.optional) : memberDraft(await local.manifest(id, []), previous, ref);
    const next = checkedPack({ ...draft, owner: transfer || previous.owner, chat: previous.chat, revision: previous.revision + 1 });
    const changed = transfer || JSON.stringify(previous.entries) !== JSON.stringify(next.entries) ||
      JSON.stringify(previous.manual) !== JSON.stringify(next.manual) ||
      ['name', 'mc', 'loader', 'loaderVersion', 'icon'].some((field) => previous[field] !== next[field]) ||
      JSON.stringify(previous.iconGen || null) !== JSON.stringify(next.iconGen || null);
    if (!changed) {
      if (announce) await sendCard(ref.packId, previous);
      return summaryFor(ref.packId, previous);
    }
    next.summary = transfer ? 'Pack-Besitz wurde übertragen' : releaseNote(previous, next);
    await putPack(ref.packId, next, { 'If-Match': etag });
    local.bind(id, { ...ref, revision: next.revision, role: transfer || !isOwner ? 'member' : 'owner',
      optional: optional ?? ref.optional, managed: Object.keys(next.entries) }, next.loaderVersion);
    await sendCard(ref.packId, next);
    markSeen(ref.packId, next.revision);
    return summaryFor(ref.packId, next);
  });

  handleFree('sync:apply', async ({ id, revision, optional } = {}) => {
    const { account, ref, value } = await enqueue(async () => {
      const account = auth();
      const ref = localSync(id, account);
      const { value } = await read(ref.packId);
      if (value.revision !== revision) throw new Error('Es gibt eine neuere Pack-Version. Prüfe die Änderungen erneut.');
      return { account, ref, value };
    });
    const inst = await local.apply(id, ref.packId, value, account, optional ?? ref.optional);
    markSeen(ref.packId, value.revision);
    return inst;
  });

  // Verlauf: jede geteilte Version mit Datum, Person und Änderung
  handle('sync:history', async ({ id } = {}) => {
    const account = auth();
    const ref = localSync(id, account);
    const rows = (await chatRows(ref.chat)).filter((row) => row.kind === 'sync' && row.content === ref.packId && Number.isSafeInteger(row.revision));
    const first = new Map();
    for (const row of rows.sort((a, b) => a.at - b.at)) if (!first.has(row.revision)) first.set(row.revision, row);
    const list = [...first.values()].sort((a, b) => b.revision - a.revision).slice(0, 30);
    return Promise.all(list.map(async (row) => ({
      revision: row.revision, summary: String(row.summary || '').slice(0, 120), at: row.at,
      by: row.from === account ? 'Du' : await nameOf(row.from),
    })));
  });

  // Wer ist aktuell? Stand jedes Mitglieds
  handle('sync:members', async ({ id } = {}) => {
    const account = auth();
    const ref = localSync(id, account);
    const { value: pack } = await read(ref.packId);
    let states = null;
    try { states = (await db('/syncSeen/' + ref.packId)).value || {}; } catch { /* alte Datenbankregeln: Stand unbekannt */ }
    const ids = await memberIds(ref.chat);
    const rows = await Promise.all(ids.map(async (member) => ({
      name: member === account ? 'Du' : await nameOf(member), self: member === account, owner: member === pack.owner,
      revision: member === account ? ref.revision : (Number.isSafeInteger(states?.[member]?.revision) ? states[member].revision : null),
      at: states?.[member]?.at || null,
    })));
    return { latest: pack.revision, available: states !== null,
      members: rows.sort((a, b) => Number(b.self) - Number(a.self) || Number(b.owner) - Number(a.owner) || a.name.localeCompare(b.name, 'de')) };
  });

  handle('sync:disconnect', (id) => {
    return local.bind(id, null);
  });
};
module.exports.memberDraft = memberDraft;
module.exports.checkedPack = checkedPack;
