import { takeRest, restSpendMax } from '../shared/rest.js';
import { placeAllHeal, placeHeal, PARTS } from '../shared/body.js';
import { SOURCED_STATUSES } from '../shared/status-effects.js';
import { EXHAUSTION_DEATH, healEndsBleeding } from '../shared/status-rules.js';
import * as colors from './colors.js';
import { oxState, oxOf, bleedProblem, BLEED_HP, BLEED_AP, OX_STATUS } from '../shared/oxidization.js';
import { cleanCrop } from '../shared/crop.js';
import { randomUUID, randomInt } from 'node:crypto';
import * as roster from './roster.js';
import * as counters from './counters.js';
import { deleteProgress } from './progress.js';
import { registerProgressHandlers } from './progressHandlers.js';
import { search } from './search.js';
import * as sheets from './sheet.js';
import { buildRoll } from './rolls.js';
import { cleanChatText, cleanTray } from './chat.js';
import { AppError } from './errors.js';
import { t, isLang, line as chatLine } from './i18n.js';
import { T } from '../shared/localization.js';
import * as scenes from './scenes.js';
import { registerSceneHandlers } from './sceneHandlers.js';
import { registerAttackHandlers } from './attackHandlers.js';
import { registerSpellHandlers } from './spellHandlers.js';
import { helpDiceFor, spendHelp } from './help.js';
import { registerStanceHandlers } from './stanceHandlers.js';
import { createReactions } from './reactions.js';
import { registerEffectHandlers } from './effectHandlers.js';
import { registerBasicHandlers } from './basicHandlers.js';
import { registerStoredHandlers } from './stored.js';
import { createCastTalk, headLoss, registerCastHandlers } from './casting.js';
import { createJournal } from './journal.js';
import { spendRollUses } from './effectRuntime.js';
import * as fxRuntime from './effectRuntime.js';
import { registerLockHandlers } from './lockHandlers.js';
import { registerEventsHandlers } from './eventsHandlers.js';
import { registerRelationshipHandlers } from './relationshipHandlers.js';
import { deleteBoardOf } from './relationships.js';
import { registerManifestHandlers } from './manifestHandlers.js';
import * as lockStore from './locks.js';
import { lockedError } from './locks.js';
import { tokenStatuses, tokenEffects, tokenForCharacter } from './battle.js';
import { storeImage, deleteImageIfUnused, storeChatImage } from './images.js';
import { createFx, dollFx, fxSnapshot, sheetFx } from './fx.js';
import { hasSelectedCard } from '../shared/manifest.js';
import { normalizeRows, normalizeScheme } from '../shared/spells.js';
import { keepEther, withoutEther } from '../shared/ether.js';
import { redactSheet, stonesLocked, combinationsLocked, fineTuningLocked, etherLocked } from '../shared/locks.js';
import { createEffects } from './effects.js';
import { createSaves, putStatus } from './saves.js';
import { createContests } from './contests.js';
import { createRetro } from './retro.js';
import { createUndo } from './undo.js';
import { fighting } from './fights.js';
import { passItem, usedItem } from './itemUse.js';
import { normalizeApply, statusInfo } from '../shared/statuses.js';
import { statusImmunity } from '../shared/effects.js';
import { cleanSetting } from '../shared/settings.js';
import { registerAudioHandlers, AUDIO_ROOM } from './audioHandlers.js';

// Identity model (no login): a socket declares itself GM or a specific PC.
// The server validates that the PC exists and is a PC, and derives every
// permission from that identity, never from what a payload claims.
//
// Rooms: 'gm' (GM sockets), 'view' (players and Display Screens: they see the
// stage without hidden tokens), 'chat' (GMs and players), `char:<id>` (sockets
// playing that PC). Sheets are visible to the GM and the PC's owner.

export const GM_ROOM = 'gm';
export const CHAT_ROOM = 'chat';
const VIEW_ROOM = 'view';
const charRoom = (id) => `char:${id}`;

function dropIdentity(socket) {
  socket.leave(GM_ROOM);
  socket.leave(CHAT_ROOM);
  socket.leave(VIEW_ROOM);
  socket.leave(AUDIO_ROOM);
  if (socket.data.identity?.characterId != null) socket.leave(charRoom(socket.data.identity.characterId));
  socket.data.identity = null;
}

// `shared` holds per-instance state: the in-memory chat log and pending trade offers.
export function registerHandlers(io, socket, db, shared) {
  const { chat, offers } = shared;
  socket.data.identity = null;

  const identity = () => socket.data.identity;
  const isGm = () => identity()?.role === 'gm';
  const isPlayer = () => identity()?.role === 'player';
  const isDisplay = () => identity()?.role === 'display';
  const requireChatSeat = () => {
    if (!isGm() && !isPlayer()) throw new AppError('forbidden', 'The Display Screen has no chat.');
  };

  async function broadcastRoster() {
    const [full, pcs] = await Promise.all([roster.listRoster(db), roster.listPcs(db)]);
    io.to(GM_ROOM).emit('roster:updated', full);
    io.emit('pcs:updated', pcs);
  }

  // The GM sees the whole sheet; the player's devices get it with the locked parts of the Arcane tab emptied.
  const fx = createFx(io, { GM_ROOM, VIEW_ROOM });
  // A sheet not sent since the server started is remembered as it was just before its first change, so that change is animated too.
  sheets.watchSheetChanges((id, prev) => {
    const seenSheets = (shared.fxSheets ??= new Map());
    if (!seenSheets.has(id)) seenSheets.set(id, fxSnapshot(prev));
    const ox = (shared.oxStates ??= new Map());
    if (!ox.has(id)) ox.set(id, oxState(prev));
    const ex = (shared.exhaustDead ??= new Map());
    if (!ex.has(id)) ex.set(id, (prev.statuses?.exhaustion ?? 0) >= EXHAUSTION_DEATH);
  });
  // Blood Oxidization over the limit (a coma) or over double it (death) is told in the chat when it happens, and so is waking up.
  const OX_LINES = {
    coma: T('{name} falls into a deep coma: Blood Oxidization is over the limit.'),
    dead: T('{name} dissolves in acid: Blood Oxidization is over double the limit.'),
    ok: T('{name} wakes from the coma.'),
  };
  async function oxChanged(characterId, sheet) {
    const states = (shared.oxStates ??= new Map());
    const was = states.get(characterId) ?? 'ok';
    const now = oxState(sheet);
    states.set(characterId, now);
    if (was === now || (now === 'coma' && was === 'dead')) return;
    const c = await roster.getCharacter(db, characterId);
    if (!c) return;
    const message = chat.add({ type: 'text', author: { role: 'gm', name: T('Blood Oxidization') }, ...chatLine({ key: OX_LINES[now], params: { name: c.name } }) });
    shared.chat.send(message);
  }
  // Exhaustion 6 is death (0.2.37, decided): told in the chat once, when it is reached.
  async function exhaustionChanged(characterId, sheet) {
    const dead = (shared.exhaustDead ??= new Map());
    const now = (sheet.statuses?.exhaustion ?? 0) >= EXHAUSTION_DEATH;
    const was = dead.get(characterId) ?? now;
    dead.set(characterId, now);
    if (!now || was) return;
    const c = await roster.getCharacter(db, characterId);
    if (!c) return;
    const message = chat.add({ type: 'text', author: { role: 'gm', name: T('Exhaustion') }, ...chatLine({ key: T('{name} dies of Exhaustion ({n} stacks).'), params: { name: c.name, n: sheet.statuses.exhaustion } }) });
    shared.chat.send(message);
  }
  const castTalk = createCastTalk({ db, shared });
  // `how`: what a loss of HP was (its body parts, damage types and severity; see dollFx in fx.js).
  const emitSheet = async (characterId, sheet, how) => {
    // Board animations: what changed on the sheet since it was last sent (HP lost or healed, statuses gained or lost).
    const seenSheets = (shared.fxSheets ??= new Map());
    const before = seenSheets.get(characterId);
    const now = fxSnapshot(sheet);
    seenSheets.set(characterId, now);
    const doll = dollFx(characterId, before, now, how);
    for (const f of sheetFx(characterId, before, now, doll?.hits.reduce((n, h) => n + h.amount, 0))) fx.send(f);
    // The figure tells how hurt the body is, so it only goes to the players' screens when the character is there to be seen.
    if (doll) (shared.visibleChars?.has(characterId) ? fx.send : fx.sendGm)(doll);
    await oxChanged(characterId, sheet);
    await exhaustionChanged(characterId, sheet);
    if (before?.casting && !sheet.cast) await castTalk.broken(characterId, sheet);
    io.to(GM_ROOM).emit('sheet:updated', { characterId, sheet });
    io.to(charRoom(characterId)).emit('sheet:updated', { characterId, sheet: redactSheet(sheet, await lockStore.listLocks(db), characterId) });
    // The statuses are shown on the character's token (and a character at 0 HP is drawn down), so the stage is sent again when they change.
    const seen = (shared.statusSeen ??= new Map());
    const json = JSON.stringify(sheet);
    const down = (sheet.hp?.max ?? 0) > 0 && (sheet.hp?.current ?? 0) <= 0;
    const sig = JSON.stringify([tokenStatuses(json), tokenEffects(json), hasSelectedCard(json), down, sheet.cast]);
    const was = seen.get(characterId) ?? '[[],[],false,false,null]';
    seen.set(characterId, sig);
    if (sig !== was) await stage.broadcast();
    // New healing to place on the body: the healing popup opens on the player's devices (a PC) or the GM's screen (an NPC).
    const heals = (shared.healSeen ??= new Map());
    const pool = sheet.body?.heal ?? 0;
    if (pool > (heals.get(characterId) ?? 0)) {
      const c = await roster.getCharacter(db, characterId);
      if (c) io.to(c.type === 'pc' ? charRoom(characterId) : GM_ROOM).emit('body:heal_pending', { characterId, name: c.name, heal: pool });
    }
    heals.set(characterId, pool);
  };

  const effects = createEffects({ io, db, shared, emitSheet, chatRoom: CHAT_ROOM });
  // Cards that can be redone when a Help Die is added to one of their rolls afterwards (server/retro.js).
  const retro = createRetro({ shared, cards: effects, db, emitSheet });
  const saves = createSaves({ io, db, shared, emitSheet, effects, retro, fx, rooms: { GM_ROOM, CHAT_ROOM, charRoom } });
  const contests = createContests({ io, db, shared, emitSheet, retro, rooms: { GM_ROOM, charRoom } });
  const reactions = createReactions({ io, db, shared, rooms: { GM_ROOM, charRoom } });
  // What a Rewind does to the cards and prompts (server/undo.js).
  shared.undo = createUndo({ shared, effects, retro, saves, contests, reactions });

  // The GM controls every character; a player controls only their own PC.
  async function requireControl(characterId) {
    if (!identity()) throw new AppError('forbidden', 'Choose who you are first.');
    const c = await roster.getCharacter(db, characterId);
    if (!c) throw new AppError('not_found', 'That character no longer exists.');
    const allowed = isGm() || (c.type === 'pc' && identity().characterId === c.id);
    if (!allowed) throw new AppError('forbidden', 'You cannot change that character.');
    return c;
  }

  // Who wrote a chat message; `user` ('gm' or 'pc:<id>') picks the colour of their name (server/colors.js).
  async function authorName() {
    if (isGm()) return { role: 'gm', name: 'GM', user: 'gm' };
    const c = await roster.getCharacter(db, identity().characterId);
    return { role: 'player', name: c?.name ?? 'Player', user: c ? `pc:${c.id}` : null };
  }

  // Error texts are shown in this socket's language (set by the client with lang:set).
  const say = (text, params) => t(socket.data.lang, text, params);

  // Wraps a handler: the ack is always { ok, ... } and errors never crash.
  const on = (event, { gmOnly = false, needsIdentity = false, broadcast = false } = {}, fn) => {
    socket.on(event, async (payload, ack) => {
      const reply = typeof ack === 'function' ? ack : () => {};
      try {
        if (gmOnly && !isGm()) return reply({ ok: false, code: 'forbidden', error: say('GM only.') });
        if (needsIdentity && !identity()) {
          return reply({ ok: false, code: 'forbidden', error: say('Choose who you are first.') });
        }
        await shared.ready;
        const result = (await fn(payload ?? {})) ?? {};
        if (result.sheet && isPlayer()) result.sheet = redactSheet(result.sheet, await lockStore.listLocks(db), identity().characterId);
        if (broadcast) await broadcastRoster();
        reply({ ok: true, ...result });
      } catch (err) {
        if (err instanceof AppError) return reply({ ok: false, code: err.code, error: say(err.message, err.params) });
        console.error(`${event} failed`, err);
        reply({ ok: false, code: 'server_error', error: say('Something went wrong.') });
      }
    });
  };

  // The language this device shows the interface in; server messages follow it.
  socket.on('lang:set', (payload, ack) => {
    if (isLang(payload?.lang)) socket.data.lang = payload.lang;
    if (typeof ack === 'function') ack({ ok: true, lang: socket.data.lang });
  });

  // Round-trip check used by the connection banner and by tests.
  socket.on('ping:check', (payload, ack) => {
    if (typeof ack === 'function') ack({ ok: true, echo: payload ?? null });
  });

  // ---- Identity -----------------------------------------------------------

  on('identity:set', {}, async ({ role, characterId }) => {
    if (role === 'gm') {
      dropIdentity(socket);
      socket.data.identity = { role: 'gm' };
      socket.join(GM_ROOM);
      socket.join(CHAT_ROOM);
      return { identity: identity() };
    }
    if (role === 'display') {
      // A read-mostly screen for the table: it sees the stage (hidden tokens are never sent).
      dropIdentity(socket);
      socket.data.identity = { role: 'display' };
      socket.join(VIEW_ROOM);
      return { identity: identity() };
    }
    const c = role === 'player' ? await roster.getCharacter(db, characterId) : null;
    if (!c || c.type !== 'pc') throw new AppError('gone', 'That character is not available.');
    dropIdentity(socket);
    socket.data.identity = { role: 'player', characterId: c.id };
    socket.join(CHAT_ROOM);
    socket.join(VIEW_ROOM);
    socket.join(charRoom(c.id));
    return { identity: identity() };
  });

  on('identity:clear', {}, () => dropIdentity(socket));

  // ---- Roster -------------------------------------------------------------

  // ---- Colours of the users (server/colors.js) ---------------------------------------------
  // colors:list -> { colors: { gm, 'pc:<id>': '#rrggbb' } } (everyone); colors:set { color } changes the caller's own (the GM's, or
  // the player's PC's) and tells everyone.
  on('colors:list', { needsIdentity: true }, async () => ({ colors: await colors.listColors(db) }));
  on('colors:set', { needsIdentity: true }, async ({ color }) => {
    const key = isGm() ? 'gm' : identity()?.role === 'player' ? `pc:${identity().characterId}` : null;
    if (!key) throw new AppError('forbidden', 'Only a player or the GM has a colour.');
    await colors.setColor(db, key, color);
    io.emit('colors:updated', { colors: await colors.listColors(db) });
  });

  on('roster:get', { gmOnly: true }, async () => ({ roster: await roster.listRoster(db) }));

  on('character:create', { gmOnly: true, broadcast: true }, async (p) => ({
    id: await roster.createCharacter(db, p),
  }));
  on('character:rename', { gmOnly: true, broadcast: true }, (p) =>
    roster.renameCharacter(db, p.id, p.name),
  );
  on('character:move', { gmOnly: true, broadcast: true }, (p) =>
    roster.moveCharacter(db, p.id, p.folderId ?? null),
  );
  on('character:delete', { gmOnly: true, broadcast: true }, async (p) => {
    const gone = await roster.deleteCharacter(db, p.id, p.confirmName);
    await scenes.removeOwnerArt(db, { kind: 'character', id: gone.id });
    await deleteImageIfUnused(db, gone.portraitImageId);
    await deleteImageIfUnused(db, gone.tokenImageId);
    await counters.deleteCharacterCounters(db, gone.id);
    await deleteProgress(db, gone.id);
    await deleteBoardOf(db, gone.id);
    await stage.broadcast();
    // Anyone playing the deleted character is sent back to the picker.
    for (const s of io.sockets.sockets.values()) {
      if (s.data.identity?.characterId === gone.id) {
        dropIdentity(s);
        s.emit('identity:revoked', { characterId: gone.id, name: gone.name });
      }
    }
  });

  on('folder:create', { gmOnly: true, broadcast: true }, async (p) => ({
    id: await roster.createFolder(db, p),
  }));
  on('folder:rename', { gmOnly: true, broadcast: true }, (p) =>
    roster.renameFolder(db, p.id, p.name),
  );
  on('folder:move', { gmOnly: true, broadcast: true }, (p) =>
    roster.moveFolder(db, p.id, p.parentId ?? null),
  );
  on('folder:delete', { gmOnly: true, broadcast: true }, (p) => roster.deleteFolder(db, p.id));

  // ---- Character sheet ----------------------------------------------------

  on('sheet:get', { needsIdentity: true }, async ({ characterId }) => {
    const c = await requireControl(characterId);
    return { character: c, sheet: await sheets.getSheet(db, c.id) };
  });

  // A status an Effect makes the character immune to: only the GM sets it by hand.
  const refuseImmune = (name, sheet, key) => {
    const by = statusImmunity(sheet, key);
    if (by) throw new AppError('immune', '{name} is immune to {status} ({effect}).', { name, status: { t: statusInfo(key).name }, effect: { t: by } });
  };

  on('sheet:set', { needsIdentity: true }, async ({ characterId, path, value }) => {
    const c = await requireControl(characterId);
    if (isPlayer() && String(path).startsWith('stones.') && stonesLocked(await lockStore.listLocks(db))) throw lockedError();
    if (!isGm() && String(path).startsWith('body.')) throw new AppError('forbidden', 'Only the GM can change that.');
    if (!isGm() && value !== 0 && String(path).startsWith('statuses.')) refuseImmune(c.name, await sheets.getSheet(db, c.id), String(path).slice('statuses.'.length));
    let was = null;
    const sheet = await sheets.updateSheet(db, c.id, (s) => sheets.applySet((was = s), path, value, c));
    emitSheet(c.id, sheet);
    // HP taken by hand that landed on the Head of somebody who casts a Manifestation: the Save against Dazed (server/casting.js).
    const lost = sheet.cast ? headLoss(was, sheet) : 0;
    if (lost > 0) {
      const journal = createJournal();
      const { rows, rolls } = await saves.focus(journal, { characterId: c.id, name: c.name, lost, source: '' });
      for (const r of rolls) shared.chat.send(chat.add({ type: 'roll', author: { role: 'player', name: r.name }, characterId: c.id, characterName: r.name, roll: r.roll }));
      effects.post({ kind: 'save', title: { key: '{name}: {status}', params: { name: c.name, status: { t: 'Dazed', c: 'status' } } }, blocks: [{ name: c.name, rows }], journal });
    }
    // A token's footprint follows the sheet's Size.
    if (path === 'size') await stage.broadcast();
    return { sheet };
  });

  on('sheet:list', { needsIdentity: true }, async ({ characterId, list, action, ...rest }) => {
    const c = await requireControl(characterId);
    // Locked parts of the Arcane tab cannot be used by a player (the GM is never held back).
    const locked = isPlayer() && list === 'spellDrafts' ? await lockStore.listLocks(db) : [];
    if (list === 'spellDrafts' && combinationsLocked(locked)) throw lockedError();
    const keepRunes = list === 'spellDrafts' && fineTuningLocked(locked);
    if (keepRunes && action === 'add' && rest.draft) delete rest.draft.runes;
    // With Stone Balancing locked a player pours no Ether; what a draft already holds stays where it was.
    const keepsEther = list === 'spellDrafts' && etherLocked(locked);
    if (keepsEther && action === 'add' && rest.draft?.scheme) rest.draft.scheme = withoutEther(normalizeScheme(rest.draft.scheme));
    // Using an item is one card with Revert (server/itemUse.js).
    if (list === 'items' && action === 'use') {
      const sheet = await usedItem({ db, effects, emitSheet }, c, rest.id);
      return { sheet };
    }
    // Equipping (or changing an equipped item's Effects) puts on its Effects while equipped.
    const equipping = list === 'items' && (action === 'equip' || (action === 'update' && rest.equipEffects !== undefined));
    const globals = equipping ? await fxRuntime.listGlobal(db) : null;
    const sheet = await sheets.updateSheet(db, c.id, (s) => {
      let next = sheets.applyList(s, list, action, rest);
      if (equipping) next = fxRuntime.addItemEffects(next, fxRuntime.catalog(globals, next), [rest.id]);
      if (keepRunes && action === 'update') {
        const before = s.spellDrafts.find((d) => d.id === rest.id);
        const after = next.spellDrafts.find((d) => d.id === rest.id);
        if (before && after) {
          after.runes = normalizeRows(before.runes, after.scheme.circles);
          // (The player's copy came without the runes: its spells keep theirs too.)
          for (const sp of next.spells) if (sp.draftId === after.id) sp.runes = s.spells.find((x) => x.id === sp.id).runes;
        }
      }
      if (keepsEther && action === 'update') {
        const before = s.spellDrafts.find((d) => d.id === rest.id);
        const after = next.spellDrafts.find((d) => d.id === rest.id);
        if (before && after) {
          after.scheme = normalizeScheme(keepEther(before.scheme, after.scheme));
          for (const sp of next.spells) if (sp.draftId === after.id) Object.assign(sp, { ether: s.spells.find((x) => x.id === sp.id).ether, scheme: s.spells.find((x) => x.id === sp.id).scheme });
        }
      }
      return next;
    });
    emitSheet(c.id, sheet);
    return { sheet };
  });

  // Moves an item between two sheets. Both are locked in id order so two
  // transfers in opposite directions cannot deadlock.
  async function moveItem(fromId, toId, itemId) {
    if (fromId === toId) throw new AppError('bad_transfer', 'Choose a different character.');
    const [first, second] = fromId < toId ? [fromId, toId] : [toId, fromId];
    return sheets.withLock(first, () =>
      sheets.withLock(second, async () => {
        const [fromSheet, toSheet] = await Promise.all([sheets.getSheet(db, fromId), sheets.getSheet(db, toId)]);
        const passed = passItem(fromSheet, toSheet, itemId);
        await sheets.saveSheet(db, toId, passed.to);
        await sheets.saveSheet(db, fromId, passed.from);
        emitSheet(fromId, passed.from);
        emitSheet(toId, passed.to);
        return passed.item;
      }),
    );
  }

  // GM: immediate transfer between any two characters, PC or NPC.
  on('item:transfer', { gmOnly: true }, async ({ fromId, toId, itemId }) => {
    const [from, to] = await Promise.all([roster.getCharacter(db, fromId), roster.getCharacter(db, toId)]);
    if (!from || !to) throw new AppError('not_found', 'That character no longer exists.');
    const item = await moveItem(from.id, to.id, itemId);
    return { itemName: item.name };
  });

  // Player: offer an item to another PC, who must accept.
  on('trade:offer', { needsIdentity: true }, async ({ fromId, toId, itemId }) => {
    if (isGm()) throw new AppError('forbidden', 'The GM transfers items directly.');
    const from = await requireControl(fromId);
    const to = await roster.getCharacter(db, toId);
    if (!to || to.type !== 'pc') throw new AppError('not_found', 'You can only trade with another PC.');
    if (to.id === from.id) throw new AppError('bad_transfer', 'Choose a different character.');
    const item = (await sheets.getSheet(db, from.id)).items.find((i) => i.id === itemId);
    if (!item) throw new AppError('not_found', 'That item no longer exists.');
    const offer = { id: randomUUID(), fromId: from.id, toId: to.id, itemId, itemName: item.name, fromName: from.name };
    offers.set(offer.id, offer);
    io.to(charRoom(to.id)).emit('trade:offered', {
      offerId: offer.id,
      fromName: from.name,
      itemName: item.name,
      toId: to.id,
    });
    return { offerId: offer.id };
  });

  // The offers waiting for this player, for a page that (re)loads.
  on('trade:list', { needsIdentity: true }, () => ({
    offers: isPlayer() ? [...offers.values()].filter((o) => o.toId === identity().characterId).map((o) => ({ offerId: o.id, fromName: o.fromName, itemName: o.itemName, toId: o.toId })) : [],
  }));

  on('trade:respond', { needsIdentity: true }, async ({ offerId, accept }) => {
    const offer = offers.get(offerId);
    if (!offer) throw new AppError('not_found', 'That offer is no longer available.');
    if (isGm() || identity().characterId !== offer.toId) {
      throw new AppError('forbidden', 'Only the receiving player can answer.');
    }
    offers.delete(offerId);
    const to = await roster.getCharacter(db, offer.toId);
    let accepted = false;
    if (accept === true) {
      await moveItem(offer.fromId, offer.toId, offer.itemId);
      accepted = true;
    }
    const outcome = { offerId, accepted, itemName: offer.itemName, fromName: offer.fromName, toName: to?.name };
    io.to(charRoom(offer.fromId)).to(charRoom(offer.toId)).emit('trade:resolved', outcome);
    return outcome;
  });

  // ---- Rolls and chat -----------------------------------------------------

  on('roll:make', { needsIdentity: true }, async ({ characterId, kind, key, advantage, modifier, help }) => {
    const c = await requireControl(characterId);
    const sheet = await sheets.getSheet(db, c.id);
    // Luck is always a pure roll: no Help Dice, Advantage, modifier or Effect (shared/roll-plan.js).
    const pure = kind === 'attribute' && key === 'luck';
    const roll = buildRoll(sheet, { kind, key, advantage, modifier, dice: pure ? [] : helpDiceFor(sheet, help) });
    if (!pure) {
      await spendHelp(db, c.id, help, emitSheet);
      await spendRollUses(db, c.id, roll, emitSheet);
    }
    const message = chat.add({
      type: 'roll',
      author: await authorName(),
      characterId: c.id,
      characterName: c.name,
      roll,
    });
    shared.chat.send(message);
    return { message };
  });

  on('chat:get', { needsIdentity: true }, () => {
    requireChatSeat();
    return { messages: isGm() ? chat.history() : chat.history().map(chat.forPlayers).filter(Boolean) };
  });

  // ---- Help Dice added afterwards (see the README, "Help Dice afterwards") --------------------------------------------------------
  // The rolls a Help Die can still go on: the last 5 d20 rolls in the chat.
  const RETRO_ROLLS = 5;
  const recentRolls = () => chat.history().filter((m) => m.type === 'roll' && (isGm() || !m.gmOnly)).slice(-RETRO_ROLLS);
  // Who can give one: a player their own character; the GM any character that holds Help Dice. -> { holders: [{ characterId, name, dice }] }
  on('help:holders', { needsIdentity: true }, async () => {
    requireChatSeat();
    const ids = isGm() ? (await roster.listRoster(db)).characters.map((c) => c.id) : [identity().characterId];
    const holders = [];
    for (const id of ids) {
      const c = await roster.getCharacter(db, id);
      if (!c) continue;
      const sheet = await sheets.getSheet(db, id);
      if (sheet.helpDice.length) holders.push({ characterId: id, name: c.name, dice: sheet.helpDice });
    }
    return { holders };
  });
  // p: { messageId, characterId, place }: `characterId` spends the Help Die at `place` of its track on that roll. The die is rolled and
  // added to the roll's total, and what the roll decided follows as if the roll had been that from the start (server/retro.js).
  on('roll:help', { needsIdentity: true }, async (p) => {
    requireChatSeat();
    const helper = await requireControl(p.characterId);
    const message = recentRolls().find((m) => m.id === p.messageId);
    if (!message) throw new AppError('not_found', 'Help Dice can only be added to one of the last 5 rolls.');
    let sides = null;
    const spent = await sheets.updateSheet(db, helper.id, (s) => {
      if (!Number.isInteger(p.place) || p.place < 0 || p.place >= s.helpDice.length) throw new AppError('bad_value', 'Those Help Dice are not available.');
      sides = s.helpDice[p.place];
      return sheets.normalizeSheet({ ...s, helpDice: s.helpDice.filter((_, i) => i !== p.place) });
    });
    emitSheet(helper.id, spent);
    const term = { label: `Help Die (d${sides})`, value: randomInt(1, sides + 1), help: { sides, from: helper.name } };
    let handled = false;
    const link = shared.retroLinks?.get(message.id);
    try {
      if (link) handled = (await link.onHelp(term)) !== false;
    } catch (err) {
      console.error('Help Die afterwards:', err);
    }
    // A roll nothing else follows (or that could not be redone) shows the die and its new total.
    if (!handled) {
      const roll = { ...message.roll, terms: [...message.roll.terms, term], total: message.roll.total + term.value };
      const m = chat.update(message.id, { roll });
      if (m) shared.chat.send(m, 'chat:updated');
    }
    const now = chat.history().find((m) => m.id === message.id);
    const line = chat.add({
      type: 'text',
      author: await authorName(),
      ...chatLine({ key: '{helper} adds a Help Die (d{sides}: {n}) to the roll of {name}: now {total}.', params: { helper: helper.name, sides, n: term.value, name: message.characterName, total: now?.roll.total ?? message.roll.total + term.value } }),
      ...(message.secret ? { secret: message.secret } : {}),
    });
    shared.chat.send(line);
    return { total: now?.roll.total };
  });

  on('chat:send', { needsIdentity: true }, async ({ text }) => {
    requireChatSeat();
    const message = chat.add({ type: 'text', author: await authorName(), text: cleanChatText(text) });
    shared.chat.send(message);
  });

  // A picture or a GIF in the chat, with an optional line of text.
  on('chat:picture', { needsIdentity: true }, async ({ data, text }) => {
    requireChatSeat();
    const caption = typeof text === 'string' && text.trim() ? cleanChatText(text) : '';
    const imageId = await storeChatImage(db, data);
    const message = chat.add({ type: 'picture', author: await authorName(), imageId, text: caption });
    shared.chat.send(message);
  });

  // The Dice Tray: the dice and modifier chosen, rolled on the server and posted.
  on('dice:roll', { needsIdentity: true }, async ({ dice, modifier }) => {
    requireChatSeat();
    const tray = cleanTray(dice, modifier);
    const rolled = tray.dice.map((sides) => ({ sides, value: randomInt(1, sides + 1) }));
    const total = rolled.reduce((sum, d) => sum + d.value, 0) + tray.modifier;
    const message = chat.add({ type: 'dice', author: await authorName(), dice: rolled, modifier: tray.modifier, total });
    shared.chat.send(message);
  });

  on('chat:clear', { gmOnly: true }, () => {
    chat.clear();
    effects.store.clear();
    retro.chains.clear();
    retro.links.clear();
    io.to(CHAT_ROOM).emit('chat:cleared');
  });

  // The GM sends one of his settings to every device (a one-time push; each person can change it again afterwards).
  on('settings:force', { gmOnly: true }, ({ key, value }) => {
    const clean = cleanSetting(key, value);
    if (clean == null) throw new AppError('bad_value', 'That is not a valid value for this setting.');
    io.emit('setting:forced', { key, value: clean });
  });

  // A status added by hand on a sheet (no Save, whoever the source): it lasts as `duration` says. Repeated needs a Save to roll, so it
  // is only for statuses that have one, and comes with the DC of that Save (`dc`, a number).
  // `by`: for a status that counts against its source (Taunted, Frightened, Intimidated, Charmed), the character who put it on, or
  // null for nobody.
  // `tether` (Tethered only): { tokenId } (a character's token in the scene) or { here: true } (the square it stands on now), with
  // `distance` in Spaces.
  on('status:add', { needsIdentity: true }, async ({ characterId, key, stacks, duration, dc, by = null, tether = null }) => {
    const c = await requireControl(characterId);
    const apply = normalizeApply({ key, stacks, duration, dc });
    if (!apply) throw new AppError('bad_value', 'Unknown status.');
    if (apply.key !== 'petrified' && (await sheets.getSheet(db, c.id)).statuses?.petrified) throw new AppError('petrified', '{name} is Petrified and takes no new statuses.', { name: c.name });
    if (!isGm()) refuseImmune(c.name, await sheets.getSheet(db, c.id), apply.key);
    if (by != null) {
      if (!SOURCED_STATUSES.includes(apply.key) || !Number.isInteger(by) || by === c.id) throw new AppError('bad_value', 'Pick who put this status on.');
      if (!(await roster.getCharacter(db, by))) throw new AppError('not_found', 'That character no longer exists.');
      apply.by = by;
    }
    if (apply.key === 'tethered') {
      const distance = tether?.distance;
      if (!Number.isInteger(distance) || distance < 0 || distance > 999) throw new AppError('bad_value', 'Set how many Spaces the tether allows.');
      const sceneId = await scenes.getActiveSceneId(db);
      if (tether.here) {
        const own = sceneId == null ? null : await tokenForCharacter(db, sceneId, c.id);
        if (!own) throw new AppError('no_token', 'This character has no token on the map to tether.');
        apply.tether = { col: Math.round(own.col), row: Math.round(own.row), distance };
      } else if (Number.isInteger(tether.tokenId)) {
        apply.tether = { tokenId: tether.tokenId, distance };
      } else throw new AppError('bad_value', 'Pick what it is tethered to.');
    }
    if (duration === 'repeated' && apply.duration !== 'repeated') throw new AppError('bad_value', 'This status has no Save, so it cannot be Repeated.');
    if (apply.duration === 'repeated' && apply.dc === 'auto') throw new AppError('bad_value', 'A Repeated status needs a DC for its Save.');
    const sheet = await sheets.updateSheet(db, c.id, (s) => sheets.normalizeSheet(putStatus(s, apply, apply.dc, { force: isGm() })));
    emitSheet(c.id, sheet);
    return { sheet };
  });

  // Blinded with a guide (the GM's switch): its Movement is not slowed by difficult terrain (shared/status-rules.js).
  on('status:guided', { gmOnly: true }, async ({ characterId, on: guided }) => {
    const sheet = await sheets.updateSheet(db, characterId, (s) => sheets.normalizeSheet({ ...s, statusGroups: (s.statusGroups ?? []).map((g) => (g.key === 'blinded' ? { ...g, guided: guided === true } : g)) }));
    emitSheet(characterId, sheet);
    return { sheet };
  });

  // Reactions (server/reactions.js): an Opportunity Attack offer answered with Pass (an attack answers it by itself), and what is waiting.
  on('reaction:answer', { needsIdentity: true }, async ({ id, characterId }) => {
    await requireControl(characterId);
    reactions.answer(id, characterId);
  });
  on('reaction:list', { needsIdentity: true }, () => ({ reactions: reactions.list(identity().characterId, isGm()) }));

  // A Save a status asks for (server/saves.js): the player of the character it is put on answers, with the AP they spend for
  // Advantage; the GM can answer for a player who is not there (no AP is spent then). `save:list` is what is waiting for me.
  on('save:answer', { needsIdentity: true }, async ({ id, ap }) => {
    const req = shared.saves?.get(id);
    if (!req) throw new AppError('not_found', 'That Save is no longer waiting.');
    await requireControl(req.characterId);
    const spend = isGm() ? 0 : Number.isInteger(ap) && ap >= 0 ? ap : 0;
    await saves.answer(id, spend, await authorName());
  });
  // A contested Basic Action (server/contests.js): the defender's player picks the roll they defend with; the GM can answer for them.
  on('contest:answer', { needsIdentity: true }, async ({ id, choice }) => {
    const req = shared.contests?.get(id);
    if (!req) throw new AppError('not_found', 'That contest is no longer waiting.');
    await requireControl(req.characterId);
    await contests.answer(id, choice, await authorName());
  });
  on('contest:list', { needsIdentity: true }, async () => {
    const mine = contests.list(identity().characterId, isGm());
    const described = await Promise.all(mine.map((r) => contests.describe(r, isGm()).catch(() => null)));
    return { contests: described.filter(Boolean) };
  });
  on('save:list', { needsIdentity: true }, async () => {
    const mine = saves.list(identity().characterId, isGm());
    // A Save whose character has gone since is left out.
    const described = await Promise.all(mine.map((r) => saves.describe(r, isGm()).catch(() => null)));
    return { saves: described.filter(Boolean) };
  });

  // Takes back what an effect card did (an applied attack, the start of a turn, a crafted spell).
  // The GM's buttons on a card (server/retro.js): Revert takes back what it did; Change opens its numbers (`effects:edit`, which changes
  // nothing by itself), shows what Advantage would roll (`effects:preview`) and makes the card again (`effects:change`).
  on('effects:revert', { gmOnly: true }, async ({ messageId }) => {
    await retro.revert(messageId);
  });
  on('effects:edit', { gmOnly: true }, ({ messageId }) => ({ menu: retro.edit(messageId) }));
  on('effects:preview', { gmOnly: true }, ({ messageId, levels }) => retro.preview(messageId, levels));
  on('effects:change', { gmOnly: true }, async ({ messageId, ...p }) => retro.change(messageId, p));

  // ---- Scenes, stage, pictures ---------------------------------------------

  const stage = registerSceneHandlers({
    io,
    socket,
    db,
    reactions,
    on,
    identity,
    isGm,
    isPlayer,
    isDisplay,
    requireControl,
    emitSheet,
    effects,
    saves,
    retro,
    shared,
    fx,
    rooms: { GM_ROOM, VIEW_ROOM, CHAT_ROOM, charRoom },
  });

  // ---- Blood Oxidization: letting blood (shared/oxidization.js) ----------------------
  // 1 Ox off for 3 HP, never down to 0 HP; in combat (the character is in the order) it costs 1 AP.
  on('ox:bleed', { needsIdentity: true }, async ({ characterId, rest = false }) => {
    const byRest = rest === true; // an Elf pays with a Rest Point (shared/races.js)
    const c = await requireControl(characterId);
    const inCombat = fighting(shared, c.id);
    const sheet = await sheets.updateSheet(db, c.id, (s) => {
      const problem = bleedProblem(s, { inCombat, rest: byRest });
      if (problem === 'not_elf') throw new AppError('forbidden', 'Only an Elf can pay with Rest Points.');
      if (problem === 'no_rest') throw new AppError('no_rest', 'No Rest Points left.');
      if (problem === 'no_ox') throw new AppError('no_ox', 'There is no Blood Oxidization to let out.');
      if (problem === 'low_hp') throw new AppError('low_hp', 'Letting blood would take HP to 0 or below.');
      if (problem === 'no_ap') throw new AppError('no_ap', 'Letting blood in combat costs {n} AP.', { n: BLEED_AP });
      const next = structuredClone(s);
      if (byRest) next.rest.current -= 1;
      else next.hp.current -= BLEED_HP;
      next.statuses[OX_STATUS] -= 1;
      if (!next.statuses[OX_STATUS]) delete next.statuses[OX_STATUS];
      if (inCombat && !byRest) next.ap.current -= BLEED_AP;
      return sheets.normalizeSheet(next);
    });
    await emitSheet(c.id, sheet);
    const message = chat.add({
      type: 'text',
      author: { role: 'gm', name: T('Blood Oxidization') },
      ...chatLine({ key: byRest ? T('{name} lets blood: 1 Rest Point for 1 Blood Oxidization ({ox} left).') : T('{name} lets blood: {hp} HP for 1 Blood Oxidization ({ox} left).'), params: { name: c.name, hp: BLEED_HP, ox: oxOf(sheet) } }),
    });
    shared.chat.send(message);
    return { sheet };
  });

  // ---- Healing placed on the body (shared/body.js) -------------------------------------------
  // p: { characterId, part, wound?: wound id | 'plain' }: 1 point of the healing to place goes to that part (with two or more wounds
  // there, the client asks which). The owner or the GM.
  // Placing healing (shared/body.js): one point (`body:heal`), every point by the usual rule (`body:heal_all`), and taking the last
  // placing back (`body:heal_undo`). Each placing remembers the HP and body before and after it (in memory); an undo is refused once
  // something else has changed them.
  const healUndo = (shared.healUndo ??= new Map()); // characterId -> [{ before, after }]
  const healSnap = (s) => ({ hp: structuredClone(s.hp), body: structuredClone(s.body) });
  const sameSnap = (a, b) => JSON.stringify(a) === JSON.stringify(b);
  async function placing(c, fn) {
    let closed = [];
    let before = null;
    const sheet = await sheets.updateSheet(db, c.id, (s) => {
      before = healSnap(s);
      const next = structuredClone(s);
      closed = fn(next);
      return sheets.normalizeSheet(next);
    });
    const stack = healUndo.get(c.id) ?? [];
    stack.push({ before, after: healSnap(sheet) });
    healUndo.set(c.id, stack.slice(-20));
    await emitSheet(c.id, sheet);
    for (const w of closed) {
      const message = chat.add({ type: 'text', author: { role: 'gm', name: T('Healing') }, ...chatLine({ key: T('{name}: the wound {wound} is healed.'), params: { name: c.name, wound: { t: w.name, c: 'status' } } }) });
      shared.chat.send(message);
    }
    return { sheet };
  }
  on('body:heal', { needsIdentity: true }, async ({ characterId, part, wound = null }) => {
    const c = await requireControl(characterId);
    if (!PARTS.includes(part)) throw new AppError('bad_value', 'Unknown body part.');
    return placing(c, (next) => {
      const r = placeHeal(next, part, typeof wound === 'string' ? wound : null);
      if (r.problem === 'no_heal') throw new AppError('no_heal', 'There is no healing to place.');
      if (r.problem === 'choose') throw new AppError('choose_wound', 'Choose which wound to heal.');
      if (r.problem) throw new AppError('nothing_to_heal', 'Nothing to heal there.');
      return r.closed ? [r.closed] : [];
    });
  });
  on('body:heal_all', { needsIdentity: true }, async ({ characterId }) => {
    const c = await requireControl(characterId);
    return placing(c, (next) => {
      if (!(next.body?.heal > 0)) throw new AppError('no_heal', 'There is no healing to place.');
      return placeAllHeal(next);
    });
  });
  on('body:heal_undo', { needsIdentity: true }, async ({ characterId }) => {
    const c = await requireControl(characterId);
    const stack = healUndo.get(c.id) ?? [];
    const last = stack.at(-1);
    if (!last) throw new AppError('nothing_to_undo', 'Nothing to take back.');
    const sheet = await sheets.updateSheet(db, c.id, (s) => {
      if (!sameSnap(healSnap(s), last.after)) throw new AppError('changed', 'Something else changed since then; it cannot be taken back.');
      return sheets.normalizeSheet({ ...structuredClone(s), hp: structuredClone(last.before.hp), body: structuredClone(last.before.body) });
    });
    stack.pop();
    await emitSheet(c.id, sheet);
    return { sheet };
  });
  on('body:heal_can_undo', { needsIdentity: true }, async ({ characterId }) => {
    const c = await requireControl(characterId);
    const last = (healUndo.get(c.id) ?? []).at(-1);
    return { canUndo: !!last && sameSnap(healSnap(await sheets.getSheet(db, c.id)), last.after) };
  });

  // ---- Rests (shared/rest.js) ---------------------------------------------------------
  on('rest:take', { needsIdentity: true }, async ({ characterId, kind, spend }) => {
    const c = await requireControl(characterId);
    if (shared.combat?.order.some((e) => e.ownerKind === 'character' && e.ownerId === c.id)) throw new AppError('in_combat', 'No resting in combat.');
    let done;
    let restHpBefore = 0;
    const sheet = await sheets.updateSheet(db, c.id, (s) => {
      restHpBefore = s.hp.current;
      const r = takeRest(s, kind, spend);
      if (r.problem === 'bad_kind') throw new AppError('bad_value', 'Choose a Short Rest or a Long Rest.');
      if (r.problem === 'bad_spend') throw new AppError('bad_value', 'You can spend from 0 to {n} Rest Points now.', { n: restSpendMax(s) });
      done = r;
      const next = structuredClone(s);
      next.hp.current = r.hp;
      next.rest.current = r.rp;
      healEndsBleeding(next, r.hp - s.hp.current);
      return sheets.normalizeSheet(next);
    });
    await emitSheet(c.id, sheet);
    const key =
      kind === 'long'
        ? T('{name} takes a Long Rest: {n} Rest Points spent for {hp} HP, and 1 Rest Point back at the end ({rp} left).')
        : T('{name} takes a Short Rest: {n} Rest Points spent for {hp} HP ({rp} left).');
    const message = chat.add({ type: 'text', author: { role: 'gm', name: T('Rest') }, ...chatLine({ key, params: { name: c.name, n: spend, hp: done.hp - restHpBefore, rp: done.rp } }) });
    shared.chat.send(message);
    return { sheet };
  });

  // ---- Search (see server/search.js) ----------------------------------------------
  on('search', { needsIdentity: true }, async ({ q }) => {
    if (!isGm() && !isPlayer()) return { results: [] };
    return { results: await search(db, { q, gm: isGm(), characterId: identity().characterId }) };
  });

  // ---- Counters (see server/counters.js) ----------------------------------------
  // Everyone who can see the sheet gets the list: the GM whole, the player without the secret Gates.

  async function countersChanged(characterId) {
    const list = await counters.listCounters(db, characterId);
    io.to(GM_ROOM).emit('counters:updated', { characterId, counters: list });
    io.to(charRoom(characterId)).except(GM_ROOM).emit('counters:updated', { characterId, counters: counters.forPlayer(list) });
    return list;
  }

  on('counter:list', { needsIdentity: true }, async ({ characterId }) => {
    const c = await requireControl(characterId);
    const list = await counters.listCounters(db, c.id);
    return { counters: isGm() ? list : counters.forPlayer(list) };
  });

  on('counter:create', { gmOnly: true }, async ({ characterId, name, pips }) => {
    const c = await requireControl(characterId);
    const id = await counters.createCounter(db, c.id, { name, pips });
    await countersChanged(c.id);
    return { id };
  });

  on('counter:update', { gmOnly: true }, async ({ id, name, pips, gates }) => {
    const counter = await counters.updateCounter(db, id, { name, pips, gates });
    await countersChanged(counter.characterId);
  });

  on('counter:delete', { gmOnly: true }, async ({ id }) => {
    const counter = await counters.getCounter(db, id);
    await counters.deleteCounter(db, id);
    await countersChanged(counter.characterId);
  });

  on('counter:step', { needsIdentity: true }, async ({ id, by }) => {
    const before = await counters.getCounter(db, id);
    const c = await requireControl(before.characterId);
    const { reached } = await counters.stepCounter(db, id, by);
    await countersChanged(c.id);
    for (const gate of reached) {
      if (gate.secret) {
        // Only the GM hears of a secret Gate.
        io.to(GM_ROOM).emit('counter:secret_gate', { character: c.name, counter: before.name, gate: gate.name });
        continue;
      }
      const message = chat.add({
        type: 'text',
        author: { role: 'gm', name: T('Counters') },
        ...chatLine(
          gate.text
            ? { key: T('{name} reached {gate} on {counter}: {text}'), params: { name: c.name, gate: gate.name, counter: before.name, text: gate.text } }
            : { key: T('{name} reached {gate} on {counter}.'), params: { name: c.name, gate: gate.name, counter: before.name } },
        ),
      });
      shared.chat.send(message);
    }
  });

  // ---- Portraits ---------------------------------------------------------------
  // A Portrait is one image for each character (PC or NPC), set by the GM or the owner of a PC. It is shown on the sheet, in the roster,
  // on the picker's cards and in the combat order. Everyone's roster and the picker follow through `broadcast`; the sheet is told here.

  async function portraitChanged(characterId) {
    const c = await roster.getCharacter(db, characterId);
    io.to(GM_ROOM).to(charRoom(characterId)).emit('character:updated', { character: c });
    await stage.broadcast();
  }

  on('portrait:set', { needsIdentity: true, broadcast: true }, async ({ characterId, data }) => {
    const c = await requireControl(characterId);
    const imageId = await storeImage(db, data);
    let before;
    try {
      before = await roster.setPortrait(db, c.id, imageId);
    } catch (err) {
      await deleteImageIfUnused(db, imageId);
      throw err;
    }
    await deleteImageIfUnused(db, before);
    await portraitChanged(c.id);
    return { imageId };
  });

  // The crop of the Portrait's round thumbnail or of the default token (the Crop editor on the sheet); null: the automatic cut.
  on('crop:set', { needsIdentity: true, broadcast: true }, async ({ characterId, which, crop }) => {
    const c = await requireControl(characterId);
    if (which !== 'portrait' && which !== 'token') throw new AppError('bad_value', 'Choose a picture to crop.');
    await roster.setCrop(db, c.id, which, cleanCrop(crop));
    await portraitChanged(c.id);
  });

  on('portrait:clear', { needsIdentity: true, broadcast: true }, async ({ characterId }) => {
    const c = await requireControl(characterId);
    const before = await roster.setPortrait(db, c.id, null);
    await deleteImageIfUnused(db, before);
    await portraitChanged(c.id);
  });

  // A custom Battle token (PCs and NPCs; a temp NPC always has the default one): set by the GM or the owner of a PC, on the sheet. Clearing
  // it brings back the default token, cut from the character's picture.
  on('token:set', { needsIdentity: true, broadcast: true }, async ({ characterId, data }) => {
    const c = await requireControl(characterId);
    const imageId = await storeImage(db, data);
    let before;
    try {
      before = await roster.setToken(db, c.id, imageId);
    } catch (err) {
      await deleteImageIfUnused(db, imageId);
      throw err;
    }
    await deleteImageIfUnused(db, before);
    await portraitChanged(c.id);
    return { imageId };
  });

  on('token:clear', { needsIdentity: true, broadcast: true }, async ({ characterId }) => {
    const c = await requireControl(characterId);
    const before = await roster.setToken(db, c.id, null);
    await deleteImageIfUnused(db, before);
    await portraitChanged(c.id);
  });

  // ---- Attacks ---------------------------------------------------------------

  registerAttackHandlers({ io, db, on, reactions, requireControl, emitSheet, effects, saves, retro, authorName, shared, isGm, fx, rooms: { GM_ROOM, CHAT_ROOM } });

  registerSpellHandlers({ io, db, on, requireControl, emitSheet, effects, authorName, shared, isGm, rooms: { GM_ROOM, CHAT_ROOM } });
  registerManifestHandlers({ io, db, on, requireControl, emitSheet, isGm, identity });
  registerLockHandlers({ io, db, on, emitSheet, shared, rooms: { GM_ROOM, CHAT_ROOM } });
  registerEventsHandlers({ io, db, on, isGm, isPlayer, identity, authorName });
  registerRelationshipHandlers({ io, db, on, isGm, requireControl, rooms: { GM_ROOM, charRoom } });

  registerStanceHandlers({ io, db, on, isGm, identity, requireControl, emitSheet, effects, saves, retro, authorName, shared, rooms: { GM_ROOM, CHAT_ROOM } });
  registerEffectHandlers({ io, db, on, requireControl, emitSheet, effects });
  registerProgressHandlers({ io, db, on, isGm, requireControl, emitSheet, shared, rooms: { GM_ROOM, charRoom } });
  registerBasicHandlers({ io, db, on, isGm, requireControl, emitSheet, effects, saves, contests, retro, authorName, shared, rooms: { GM_ROOM, CHAT_ROOM } });
  registerStoredHandlers({ db, on, requireControl, emitSheet, shared });
  registerCastHandlers({ db, on, requireControl, emitSheet, shared, isGm, talk: castTalk });

  // ---- Music -----------------------------------------------------------------

  registerAudioHandlers({ io, socket, db, on, isGm, isDisplay, rooms: { GM_ROOM }, shared });
}
