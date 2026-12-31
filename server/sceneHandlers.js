import { SCRIPTS } from '../shared/scripts.js';
import * as scenes from './scenes.js';
import * as battle from './battle.js';
import * as sheets from './sheet.js';
import * as combat from './combat.js';
import * as audio from './audio.js';
import * as sceneNotes from './sceneNotes.js';
import * as rewind from './rewind.js';
import { buildRoll, rollD20 } from './rolls.js';
import { helpDiceFor, spendHelp } from './help.js';
import { createJournal } from './journal.js';
import { dropRepeated, statusMsg } from './saves.js';
import { statusInfo, tickGroups, totalsOf } from '../shared/statuses.js';
import { endShort, tickEnd, tickMaker } from '../shared/effects.js';
import { fighting, followScene, nextApTurn, saveFights } from './fights.js';
import { lookAround, nameFor } from './unseen.js';
import { dropCast } from './casting.js';
import { spendRollUses } from './effectRuntime.js';
import { storeImage, deleteImageIfUnused } from './images.js';
import { AppError } from './errors.js';
import { line as chatLine, t as translate } from './i18n.js';
import { T } from '../shared/localization.js';

// Socket events for scenes, the stage, temp NPCs and pictures.
//
// Who may do what (all checked here, from the socket's server-side identity):
//  - GM: everything. Library changes (scenes, temp NPCs, folders) are GM only.
//  - A player: manage the pictures of their own PC, and summon or dismiss their
//    own PC on the stage.
//  - The Display Screen: watch the stage and reorder it by dragging.
//  - Hidden summons are filtered out on the server for everyone but the GM.

export function registerSceneHandlers(ctx) {
  const { io, socket, db, on, identity, isGm, isPlayer, isDisplay, requireControl, emitSheet, effects, saves, retro, shared, rooms, fx, reactions } = ctx;
  const targets = shared.targets;
  const areaPicks = shared.areaPicks; // per character: the characters each area added to their targets last time it was picked
  const { GM_ROOM, VIEW_ROOM, CHAT_ROOM, charRoom } = rooms;

  // --- helpers --------------------------------------------------------------

  // The stage plus, for Battle mode, the map with its tokens (hidden ones only for the GM).
  async function stageFor(forGm) {
    const [stage, mode, battleState] = await Promise.all([
      scenes.buildStage(db, { forGm }),
      scenes.getMode(db),
      battle.buildBattle(db, { forGm, targets, combat: shared.combat ?? null }),
    ]);
    // Who is on the players' screens now, hidden ones left out (for the damage figure, server/handlers.js emitSheet).
    if (!forGm) shared.visibleChars = new Set([...(stage.summons ?? []), ...(battleState?.tokens ?? [])].filter((x) => x.ownerKind === 'character').map((x) => x.ownerId));
    // The GM's Rewind button names what each step would undo (newest first).
    return { ...stage, mode, battle: battleState && { ...battleState, rewind: forGm ? rewind.labels(shared) : [] } };
  }

  async function broadcastStage() {
    await syncCombat();
    await lookAround(db, shared);
    saveFights(db, shared);
    const [full, filtered] = await Promise.all([stageFor(true), stageFor(false)]);
    io.to(GM_ROOM).emit('stage:updated', full);
    io.to(VIEW_ROOM).emit('stage:updated', filtered);
  }

  async function library() {
    const [sceneFolders, sceneList, tempFolders, tempNpcs] = await Promise.all([
      scenes.sceneFolders.list(db),
      scenes.listScenes(db),
      scenes.tempNpcFolders.list(db),
      scenes.listTempNpcs(db),
    ]);
    // `fight`: a combat is going on there, open or waiting (the red C, so it is not forgotten).
    const fightOf = (id) => (shared.fights.has(id) ? { round: shared.fights.get(id).round, phase: shared.fights.get(id).phase } : null);
    return { sceneFolders, scenes: sceneList.map((s) => ({ ...s, fight: fightOf(s.id) })), tempNpcFolders: tempFolders, tempNpcs };
  }

  async function broadcastLibrary() {
    io.to(GM_ROOM).emit('library:updated', await library());
  }

  async function broadcastPictures(owner) {
    const pictures = await scenes.listPictures(db, owner);
    const payload = { ownerKind: owner.kind, ownerId: owner.id, pictures };
    // BroadcastOperators are immutable: `.to()` returns a new one.
    const target = owner.kind === 'character' ? io.to(GM_ROOM).to(charRoom(owner.id)) : io.to(GM_ROOM);
    target.emit('pictures:updated', payload);
  }

  // The owner of a picture (or the target of a new one) must be one the caller controls.
  async function requireOwnerControl(owner) {
    if (owner.kind === 'character') return requireControl(owner.id);
    if (!isGm()) throw new AppError('forbidden', 'GM only.');
    return scenes.requireOwner(db, owner);
  }

  const ownerFrom = (p) => scenes.ownerOf(p);

  // Wraps a mutation that changes the library.
  const gmLibrary = (event, fn) =>
    on(event, { gmOnly: true }, async (p) => {
      const result = await fn(p);
      await broadcastLibrary();
      return result;
    });

  // --- reading --------------------------------------------------------------

  on('library:get', { gmOnly: true }, async () => ({ library: await library() }));

  // The stage as this socket is allowed to see it.
  // What is on a token, to be read by anyone who sees it (0.2.60, decided: also an enemy's): its statuses with how long each part lasts, its
  // running Effects, those of equipped items and its open wounds. -> { info: { statuses: [{ key, stacks, groups }], effects: [instance] } }
  on('token:info', { needsIdentity: true }, async ({ tokenId }) => {
    const token = await battle.getToken(db, tokenId);
    if (token.hidden && !isGm()) throw new AppError('not_found', 'That token is not on the map.');
    if (token.ownerKind !== 'character') return { info: { statuses: [], effects: [] } };
    const sheet = await sheets.getSheet(db, token.ownerId);
    const groups = sheet.statusGroups ?? [];
    return {
      info: {
        statuses: Object.entries(sheet.statuses ?? {}).filter(([, n]) => n > 0).map(([key, stacks]) => ({
          key,
          stacks,
          groups: groups.filter((g) => g.key === key).map((g) => ({ stacks: g.stacks, duration: g.duration, rounds: g.rounds ?? null, dc: g.dc ?? null })),
        })),
        effects: (sheet.effects ?? []).map((e) => ({ id: e.id, name: e.name, description: e.description, icon: e.icon, duration: e.duration, rounds: e.rounds ?? null, uses: e.uses ?? null, once: !!e.once, parts: e.parts, wound: !!e.wound, item: !!e.item })),
      },
    };
  });
  on('stage:get', { needsIdentity: true }, async () => ({ stage: await stageFor(isGm()) }));

  on('picture:list', { needsIdentity: true }, async (p) => {
    const owner = ownerFrom(p);
    // Anyone who may summon a character can see its pictures; players see their own PC's.
    // The Display picks pictures too (its token menu has Token Settings).
    if (isDisplay()) return { pictures: await scenes.listPictures(db, owner) };
    if (owner.kind === 'character') await requireControl(owner.id);
    else if (!isGm()) throw new AppError('forbidden', 'GM only.');
    return { pictures: await scenes.listPictures(db, owner) };
  });

  // --- scene folders and scenes (GM) ------------------------------------------

  gmLibrary('scene_folder:create', async (p) => ({ id: await scenes.sceneFolders.create(db, p) }));
  gmLibrary('scene_folder:rename', (p) => scenes.sceneFolders.rename(db, p.id, p.name));
  gmLibrary('scene_folder:move', (p) => scenes.sceneFolders.move(db, p.id, p.parentId ?? null));
  gmLibrary('scene_folder:delete', (p) => scenes.sceneFolders.remove(db, p.id));

  gmLibrary('scene:create', async (p) => {
    const imageId = p.data ? await storeImage(db, p.data) : null;
    try {
      return { id: await scenes.createScene(db, { name: p.name, folderId: p.folderId ?? null, imageId, fit: p.fit }) };
    } catch (err) {
      await deleteImageIfUnused(db, imageId);
      throw err;
    }
  });
  gmLibrary('scene:rename', (p) => scenes.renameScene(db, p.id, p.name));
  gmLibrary('scene:copy', async (p) => {
    const scene = await scenes.getScene(db, p.id);
    return { id: await scenes.copyScene(db, p.id, translate(socket.data.lang, T('{name} (copy)'), { name: scene.name }).slice(0, 60)) };
  });
  gmLibrary('scene:move', (p) => scenes.moveScene(db, p.id, p.folderId ?? null));
  gmLibrary('scene:set_image', async (p) => {
    await scenes.getScene(db, p.id);
    if (p.fit !== undefined) await scenes.setFit(db, p.id, 'scene', p.fit);
    const imageId = await storeImage(db, p.data);
    await scenes.setSceneImage(db, p.id, imageId);
    await broadcastStage();
  });
  // How the Scene picture ('scene') or the Battle map ('battle') fits the screen; changed at any time from the Scenes list.
  gmLibrary('scene:set_fit', async (p) => {
    await scenes.setFit(db, p.id, p.which, p.fit);
    await broadcastStage();
  });
  gmLibrary('scene:delete', async (p) => {
    await scenes.deleteScene(db, p.id);
    shared.fights.delete(p.id);
    await broadcastStage();
  });

  on('scene:activate', { gmOnly: true }, async (p) => {
    await scenes.setActiveScene(db, p.id ?? null);
    rewind.clear(shared);
    await broadcastStage();
    await shared.sceneMusic.apply();
  });

  // The track a scene plays in Scene mode ('scene') or Battle mode ('battle'), or none (null).
  gmLibrary('scene:set_music', async (p) => {
    const trackId = p.trackId ?? null;
    if (trackId !== null) await audio.getTrack(db, trackId);
    await scenes.setMusic(db, p.id, p.which, trackId);
    if ((await scenes.getActiveSceneId(db)) === p.id) await shared.sceneMusic.apply();
  });

  // --- scene notes and Cards (GM) -------------------------------------------------------
  // The notes go to the GM only. Playing a Card sends it to every screen (`card:played`), which shows it full-screen for a few seconds.

  async function broadcastNotes(sceneId) {
    io.to(GM_ROOM).emit('scene_notes:updated', { sceneId, notes: await sceneNotes.listNotes(db, sceneId) });
  }
  on('scene_note:list', { gmOnly: true }, async (p) => {
    await scenes.getScene(db, p.sceneId);
    return { notes: await sceneNotes.listNotes(db, p.sceneId) };
  });
  on('scene_note:create', { gmOnly: true }, async (p) => {
    await scenes.getScene(db, p.sceneId);
    const id = await sceneNotes.createNote(db, p.sceneId, p);
    await broadcastNotes(p.sceneId);
    return { id };
  });
  on('scene_note:update', { gmOnly: true }, async (p) => {
    await sceneNotes.updateNote(db, p.id, p);
    await broadcastNotes((await sceneNotes.getNote(db, p.id)).sceneId);
  });
  on('scene_note:delete', { gmOnly: true }, async (p) => {
    const note = await sceneNotes.deleteNote(db, p.id);
    await broadcastNotes(note.sceneId);
  });
  on('scene_note:play', { gmOnly: true }, async (p) => {
    const note = await sceneNotes.getNote(db, p.id);
    if (note.kind !== 'card') throw new AppError('bad_value', 'Only a Card can be shown to everyone.');
    io.to(GM_ROOM).to(VIEW_ROOM).emit('card:played', { title: note.title, body: note.body });
  });

  // --- temp NPCs (GM) -----------------------------------------------------------

  gmLibrary('temp_npc_folder:create', async (p) => ({ id: await scenes.tempNpcFolders.create(db, p) }));
  gmLibrary('temp_npc_folder:rename', (p) => scenes.tempNpcFolders.rename(db, p.id, p.name));
  gmLibrary('temp_npc_folder:move', (p) => scenes.tempNpcFolders.move(db, p.id, p.parentId ?? null));
  gmLibrary('temp_npc_folder:delete', (p) => scenes.tempNpcFolders.remove(db, p.id));

  gmLibrary('temp_npc:create', async (p) => ({ id: await scenes.createTempNpc(db, p) }));
  on('temp_npc:set_size', { needsIdentity: true }, async (p) => {
    if (!isGm() && !isDisplay()) throw new AppError('forbidden', 'Only the GM or the Display can change a size.');
    await scenes.setTempNpcSize(db, p.id, p.size);
    await broadcastStage();
    await broadcastLibrary();
  });
  gmLibrary('temp_npc:rename', async (p) => {
    await scenes.renameTempNpc(db, p.id, p.name);
    await broadcastStage();
  });
  gmLibrary('temp_npc:move', (p) => scenes.moveTempNpc(db, p.id, p.folderId ?? null));
  gmLibrary('temp_npc:delete', async (p) => {
    await scenes.deleteTempNpc(db, p.id);
    await broadcastStage();
  });

  // --- pictures -------------------------------------------------------------------

  on('picture:add', { needsIdentity: true }, async (p) => {
    const owner = ownerFrom(p);
    await requireOwnerControl(owner);
    const imageId = await storeImage(db, p.data);
    let id;
    try {
      id = await scenes.addPicture(db, owner, imageId, p.name);
    } catch (err) {
      await deleteImageIfUnused(db, imageId);
      throw err;
    }
    await broadcastPictures(owner);
    return { id };
  });

  // The Portrait becomes one of the Pictures (it is the same image, not a second copy of it); once only.
  on('picture:copy_portrait', { needsIdentity: true }, async (p) => {
    const c = await requireControl(p.characterId);
    if (!c.portraitImageId) throw new AppError('no_portrait', 'This character has no Portrait yet.');
    const owner = { kind: 'character', id: c.id };
    if ((await scenes.listPictures(db, owner)).some((x) => x.imageId === c.portraitImageId)) {
      throw new AppError('already_there', 'The Portrait is already one of the Pictures.');
    }
    const id = await scenes.addPicture(db, owner, c.portraitImageId, translate(socket.data.lang, 'Portrait'));
    await broadcastPictures(owner);
    return { id };
  });

  async function pictureOwner(id) {
    const pic = await scenes.getPicture(db, id);
    const owner = { kind: pic.ownerKind, id: pic.ownerId };
    await requireOwnerControl(owner);
    return owner;
  }

  on('picture:rename', { needsIdentity: true }, async (p) => {
    const owner = await pictureOwner(p.id);
    await scenes.renamePicture(db, p.id, p.name);
    await broadcastPictures(owner);
  });

  on('picture:delete', { needsIdentity: true }, async (p) => {
    const owner = await pictureOwner(p.id);
    await scenes.deletePicture(db, p.id);
    await broadcastPictures(owner);
    await broadcastStage();
  });

  // --- the stage ---------------------------------------------------------------------

  // The GM can summon anyone; a player only their own PC.
  on('stage:summon', { needsIdentity: true }, async (p) => {
    const owner = ownerFrom(p);
    if (isDisplay()) throw new AppError('forbidden', 'The Display Screen cannot summon.');
    if (!isGm()) {
      if (owner.kind !== 'character' || owner.id !== identity().characterId) {
        throw new AppError('forbidden', 'You can only summon your own character.');
      }
    }
    if (p.silhouette !== undefined && typeof p.silhouette !== 'boolean') throw new AppError('bad_value', 'Silhouette must be true or false.');
    if (p.silhouette === true && !isGm()) throw new AppError('forbidden', 'Only the GM can make a silhouette.');
    // The script the name is shown in (shared/scripts.js), the GM's choice.
    if (p.script !== undefined && p.script !== 'regular' && !isGm()) throw new AppError('forbidden', 'Only the GM can choose the script of a name.');
    if (p.script !== undefined && !SCRIPTS.includes(p.script)) throw new AppError('bad_value', 'Unknown script.');
    const id = await scenes.summon(db, owner, Number.isInteger(p.pictureId) ? p.pictureId : undefined, { silhouette: p.silhouette === true, script: p.script ?? 'regular' });
    await broadcastStage();
    return { id };
  });

  on('stage:dismiss', { needsIdentity: true }, async (p) => {
    if (!isGm() && !isDisplay()) {
      const owner = await scenes.summonOwner(db, p.id);
      if (owner.kind !== 'character' || owner.id !== identity().characterId) {
        throw new AppError('forbidden', 'You can only dismiss your own character.');
      }
    }
    await scenes.dismiss(db, p.id);
    await broadcastStage();
  });

  // The token menu's Token Settings and Hide: the GM and the Display.
  on('stage:update', { needsIdentity: true }, async (p) => {
    if (!isGm() && !isDisplay()) throw new AppError('forbidden', 'Only the GM or the Display can change a figure.');
    if (p.silhouette !== undefined && !isGm()) throw new AppError('forbidden', 'Only the GM can make a silhouette.');
    if (p.script !== undefined && !isGm()) throw new AppError('forbidden', 'Only the GM can choose the script of a name.');
    await scenes.updateSummon(db, p.id, { pictureId: p.pictureId, scale: p.scale, hidden: p.hidden, silhouette: p.silhouette, script: p.script });
    await broadcastStage();
  });

  // Dragging a figure anywhere on the scene: the GM, the Display, or a player for their own PC.
  on('stage:move', { needsIdentity: true }, async (p) => {
    if (!isGm() && !isDisplay()) {
      const owner = await scenes.summonOwner(db, p.id);
      if (!isPlayer() || owner.kind !== 'character' || owner.id !== identity().characterId) {
        throw new AppError('forbidden', 'You can only move your own character.');
      }
    }
    await scenes.moveSummon(db, p.id, { x: p.x, y: p.y, reset: p.reset });
    await broadcastStage();
  });

  // --- Battle mode ---------------------------------------------------------------------

  // The GM switches between Scene and Battle; everyone watching follows.
  on('battle:mode', { gmOnly: true }, async (p) => {
    await scenes.setMode(db, p.mode);
    await broadcastStage();
    await shared.sceneMusic.apply();
  });

  gmLibrary('scene:set_battle_image', async (p) => {
    await scenes.getScene(db, p.id);
    if (p.fit !== undefined) await scenes.setFit(db, p.id, 'battle', p.fit);
    const imageId = await storeImage(db, p.data);
    try {
      await scenes.setBattleImage(db, p.id, imageId, p.aspect);
    } catch (err) {
      await deleteImageIfUnused(db, imageId);
      throw err;
    }
    await battle.clampTokens(db, p.id);
    await broadcastStage();
  });

  gmLibrary('scene:set_grid', async (p) => {
    const size = await scenes.setGrid(db, p.id, p);
    await battle.clampTokens(db, p.id);
    await broadcastStage();
    return size;
  });

  // The grid's visibility is a setting of the scene for everybody. The GM and the Display change it.
  on('scene:show_grid', { needsIdentity: true }, async (p) => {
    if (!isGm() && !isDisplay()) throw new AppError('forbidden', 'Only the GM or the Display can change that.');
    await scenes.setShowGrid(db, p.id, p.show === true);
    await broadcastStage();
  });

  // Tokens are placed by the GM. Their picture comes from the character's collection.
  on('battle:add', { gmOnly: true }, async (p) => {
    const at = p.u !== undefined || p.v !== undefined ? { u: p.u, v: p.v } : null; // where the GM tapped the map
    const id = await battle.addToken(db, scenes.ownerOf(p), Number.isInteger(p.pictureId) ? p.pictureId : undefined, at);
    await broadcastStage();
    return { id };
  });
  // Token menu: the GM and the Display can do everything; a player can only set the height of their own PC.
  on('battle:remove', { needsIdentity: true }, async (p) => {
    if (!isGm() && !isDisplay()) throw new AppError('forbidden', 'Only the GM or the Display can remove a token.');
    await battle.removeToken(db, p.id);
    for (const set of targets.values()) set.delete(p.id);
    await broadcastStage();
  });
  // A player's own PC: true when the token is that character's.
  async function ownsToken(tokenId) {
    if (!isPlayer()) return false;
    const t = await battle.getToken(db, tokenId);
    return t.ownerKind === 'character' && t.ownerId === identity().characterId;
  }
  on('battle:update', { needsIdentity: true }, async (p) => {
    if (!isGm() && !isDisplay()) {
      const heightOnly = p.pictureId === undefined && p.hidden === undefined && p.excluded === undefined && (p.height !== undefined || p.heightBy !== undefined);
      if (!heightOnly || !(await ownsToken(p.id))) throw new AppError('forbidden', 'You can only change the height of your own character.');
    }
    await battle.updateToken(db, p.id, { pictureId: p.pictureId, hidden: p.hidden, height: p.height, heightBy: p.heightBy, excluded: p.excluded });
    if (p.hidden === true) for (const set of targets.values()) set.delete(p.id);
    await broadcastStage();
  });
  on('battle:clear_bank', { gmOnly: true }, async (p) => {
    await battle.clearBank(db, p.id);
    await broadcastStage();
  });

  // A move waiting for Opportunity Attacks: a player reads who is asked, without the names of the unseen.
  const heldFor = ({ waiting: { id, names, who } }) => ({ waiting: { id, names: isGm() ? names : names.map((n, i) => nameFor(shared, n, who[i])) } });

  // Dragging is free: it never changes AP or Movement. The GM and the Display can do it.
  on('battle:place', { needsIdentity: true }, async (p) => {
    if (!isGm() && !isDisplay() && !(await ownsToken(p.id))) {
      throw new AppError('forbidden', 'You can only move your own character by dragging.');
    }
    const token = await battle.getToken(db, p.id);
    // A player dragging their own character on its own turn is bound by its statuses like a step (the GM's drag is free).
    const turn = combat.activeEntry(shared.combat);
    if (!isGm() && !isDisplay() && turn && turn.tokenId === token.id && token.ownerKind === 'character' && Number.isFinite(p.col) && Number.isFinite(p.row)) {
      const scene = await scenes.getScene(db, token.sceneId);
      await battle.checkStepRules(db, token, await sheets.getSheet(db, token.ownerId), { col: p.col, row: p.row }, !scene.showGrid);
      // Leaving an enemy's reach: they may make an Opportunity Attack first; the move waits (server/reactions.js).
      const held = await reactions?.check(token, { col: p.col, row: p.row }, p.reactionId ?? null);
      if (held) return heldFor(held);
    }
    await rewind.around(db, shared, { key: 'Move of {name}', params: { name: token.name } }, () => battle.placeToken(db, p.id, p.col, p.row), { move: token.id });
    await broadcastStage();
  });

  // Stand up from Prone (`characterId`; `confirmAp` after the AP question): costs 2 Movement on its own turn (shared/status-rules.js).
  on('status:stand', { needsIdentity: true }, async (p) => {
    const c = await requireControl(p.characterId);
    const sceneId = await scenes.getActiveSceneId(db);
    const token = sceneId == null ? null : await battle.tokenForCharacter(db, sceneId, c.id);
    const turn = combat.activeEntry(shared.combat);
    const isOwnTurn = !!turn && !!token && turn.tokenId === token.id;
    const r = await battle.standUp(db, { characterId: c.id, token: token ? { ...token, name: c.name } : null, isOwnTurn, confirmAp: p.confirmAp === true });
    if (r.needsConfirm) return { needsConfirm: r.needsConfirm };
    emitSheet(c.id, r.sheet);
    await broadcastStage();
    return { stood: true };
  });

  // One D-pad step. A player moves only their own PC's token; the GM moves any character's.
  on('battle:move', { needsIdentity: true }, async (p) => {
    const sceneId = await scenes.getActiveSceneId(db);
    if (sceneId == null) throw new AppError('no_scene', 'There is no active scene.');
    const token = await battle.getToken(db, p.tokenId);
    if (token.sceneId !== sceneId) throw new AppError('not_found', 'That token is not on the active map.');
    if (token.ownerKind === 'character') await requireControl(token.ownerId);
    else if (!isGm()) throw new AppError('forbidden', 'GM only.');
    if (token.hidden && !isGm()) throw new AppError('forbidden', 'You cannot move that.');
    // Movement is only paid on the character's own turn; outside combat every move is free.
    const turn = combat.activeEntry(shared.combat);
    const isOwnTurn = !!turn && turn.tokenId === token.id && token.ownerKind === 'character';
    // Leaving an enemy's reach on its own turn: they may make an Opportunity Attack first; the step waits (server/reactions.js).
    if (isOwnTurn && reactions && [-1, 0, 1].includes(p.dc) && [-1, 0, 1].includes(p.dr)) {
      const scene = await scenes.getScene(db, token.sceneId);
      const sheet = await sheets.getSheet(db, token.ownerId);
      // A step its statuses refuse anyway asks nobody.
      await battle.checkStepRules(db, token, sheet, battle.stepDestination(scene, token, p.dc, p.dr), !scene.showGrid);
      const held = await reactions.check(token, battle.stepDestination(scene, token, p.dc, p.dr), p.reactionId ?? null);
      if (held) return { moved: false, ...heldFor(held) };
    }
    // Saved for Rewind first; forgotten again when the step does not happen (refused, or waiting for the AP to be confirmed).
    const result = await rewind.around(
      db,
      shared,
      { key: 'Move of {name}', params: { name: token.name } },
      async (step) => {
        const r = await battle.moveStep(db, { token, dc: p.dc, dr: p.dr, freeChecked: p.free === true, confirmAp: p.confirmAp === true, isOwnTurn });
        if (!r.moved) rewind.drop(shared, step);
        return r;
      },
      { move: token.id },
    );
    if (result.moved) {
      if (result.sheetChanged) emitSheet(token.ownerId, await sheets.getSheet(db, token.ownerId));
      await broadcastStage();
    }
    return result;
  });

  // Targeting: the tokens a user has picked (any number). In memory only; used by attacks. A list belongs to a user: each PC's player
  // ('pc:<id>') and the GM ('gm', shared by every NPC). `characterId` names the list through its character (a PC's own, an NPC's: the
  // GM's); with none, the caller's own (the GM's, or the player's PC). `only: true` makes the token the only target (the T key);
  // otherwise one tap selects and the next deselects (right click, the lists). `tokenId: null` clears the list.
  // targets.order remembers when each token joined each list, so the markers on a token show who targeted it first.
  targets.order ??= new Map();
  async function listKey(p) {
    if (p.characterId != null) {
      await requireControl(p.characterId);
      // The GM targets with the GM's own list, whichever character's picker it is (targets follow who acts, 0.2.49).
      return isGm() ? 'gm' : battle.targetKey(db, p.characterId);
    }
    if (isGm()) return 'gm';
    if (isPlayer()) return `pc:${identity().characterId}`;
    throw new AppError('forbidden', 'Only a player or the GM can target.');
  }
  const forget = (key, tokenIds) => tokenIds.forEach((id) => targets.order.delete(`${key}|${id}`));
  on('battle:target', { needsIdentity: true }, async (p) => {
    const key = await listKey(p);
    if (p.tokenId == null) {
      forget(key, targets.get(key) ?? []);
      targets.delete(key);
      areaPicks.delete(key);
    } else {
      const token = await battle.getToken(db, p.tokenId);
      if (token.hidden && !isGm()) throw new AppError('not_found', 'That token is not on the map.');
      const sceneId = await scenes.getActiveSceneId(db);
      if (token.sceneId !== sceneId) throw new AppError('not_found', 'That token is not on the active map.');
      let set = targets.get(key) ?? new Set();
      if (p.only === true) {
        forget(key, [...set].filter((id) => id !== token.id));
        const had = set.has(token.id);
        set = new Set([token.id]);
        if (!had) targets.order.set(`${key}|${token.id}`, (targets.seq = (targets.seq ?? 0) + 1));
      } else if (set.delete(token.id)) forget(key, [token.id]);
      else {
        set.add(token.id);
        targets.order.set(`${key}|${token.id}`, (targets.seq = (targets.seq ?? 0) + 1));
      }
      if (set.size) targets.set(key, set);
      else targets.delete(key);
    }
    await broadcastStage();
  });

  on('battle:target_area', { needsIdentity: true }, async (p) => {
    const characterId = await listKey(p);
    if (p.markId == null) {
      areaPicks.delete(characterId);
    } else {
      const sceneId = await scenes.getActiveSceneId(db);
      const scene = sceneId == null ? null : await scenes.getScene(db, sceneId).catch(() => null);
      const mark = scene ? (await battle.listMarks(db, sceneId)).find((m) => m.id === p.markId && m.kind === 'template') : null;
      if (!mark) throw new AppError('not_found', 'That area is not on the map.');
      const tokens = await battle.listTokens(db, sceneId, { forGm: true });
      const set = targets.get(characterId) ?? new Set();
      const picks = areaPicks.get(characterId) ?? new Map();
      for (const id of picks.get(mark.id) ?? []) if (set.delete(id)) forget(characterId, [id]);
      const now = new Set(battle.tokensInArea(mark, tokens, scene.grid, scene.battleAspect).map((tk) => tk.id));
      for (const id of now) if (!set.has(id)) (set.add(id), targets.order.set(`${characterId}|${id}`, (targets.seq = (targets.seq ?? 0) + 1)));
      picks.set(mark.id, now);
      areaPicks.set(characterId, picks);
      if (set.size) targets.set(characterId, set);
      else targets.delete(characterId);
    }
    await broadcastStage();
  });

  // ---- Combat tracker (state in shared.combat, see server/combat.js) -----------------

  // Actions run one at a time, so a double tap on "Next turn" cannot skip a turn.
  const locked = (fn) => {
    const run = (shared.combatChain ?? Promise.resolve()).then(fn, fn);
    shared.combatChain = run.catch(() => {});
    return run;
  };

  // A chat line from the tracker. Lines about the turns of hidden tokens only go to the GM (they would give them away).
  function say(m, token) {
    const message = shared.chat.add({ type: 'text', author: { role: 'gm', name: T('Combat') }, ...chatLine(m), ...(token?.hidden ? { gmOnly: true } : {}) });
    shared.chat.send(message);
  }

  const requireCombat = () => {
    if (!shared.combat) throw new AppError('no_combat', 'There is no combat.');
    return shared.combat;
  };

  // The active combatant starts a turn: announce it, then apply Bleeding, Burning and AP changes.
  async function beginTurn(c) {
    const entry = combat.activeEntry(c);
    if (!entry) return;
    const token = await battle.getToken(db, entry.tokenId);
    say({ key: "Round {round}: {name}'s turn.", params: { round: c.round, name: token.name } }, token);
    if (!token.hidden) {
      const banner = { kind: 'turn', tokenId: token.id, name: token.name, script: token.script };
      if (token.silhouette) fx?.sendEach(banner, { ...banner, name: scenes.SILHOUETTE_NAME });
      else fx?.send(banner);
    }
    if (entry.ownerKind !== 'character') return;
    let lines = [];
    let hits = [];
    const journal = createJournal();
    const makers = c.order.filter((e) => e.ownerKind === 'character').map((e) => e.ownerId);
    const sheet = await journal.update(db, entry.ownerId, (s) => {
      const out = combat.startOfTurn(s, token.name, makers);
      ({ lines, hits } = out);
      return out.sheet;
    });
    emitSheet(entry.ownerId, sheet, { hits });
    // Burning or Bleeding on the Head of somebody who casts: the Save against Dazed (server/casting.js).
    const onHead = hits.reduce((n, h) => n + (h.part === 'head' ? h.amount : 0), 0);
    const held = await saves.focus(journal, { characterId: entry.ownerId, name: token.name, lost: onHead, source: '' });
    lines.push(...held.rows);
    for (const r of held.rolls) shared.chat.send(shared.chat.add({ type: 'roll', author: { role: 'player', name: r.name }, characterId: entry.ownerId, characterName: r.name, roll: r.roll, ...(token.hidden ? { gmOnly: true } : {}) }));
    const blocks = [{ name: token.name, rows: lines, tokenId: token.id, gmOnly: token.hidden }];
    // What this one put on others until the start of its next turn ends now (shared/effects.js).
    for (const tk of await battle.listTokens(db, c.sceneId, { forGm: true })) {
      if (tk.ownerKind !== 'character' || tk.ownerId === entry.ownerId) continue;
      if (!tickMaker((await sheets.getSheet(db, tk.ownerId)).effects, entry.ownerId).ended.length) continue;
      const rows = [];
      const out = await journal.update(db, tk.ownerId, (s) => {
        const { effects: kept, ended } = tickMaker(s.effects, entry.ownerId);
        rows.push(...ended.map(effectEnds));
        return sheets.normalizeSheet({ ...s, effects: kept });
      });
      emitSheet(tk.ownerId, out);
      blocks.push({ name: tk.name, rows, tokenId: tk.id, gmOnly: tk.hidden });
    }
    // Bleeding, Burning and AP changes of the turn: one card, with Revert.
    effects.post({ kind: 'turn', blocks, journal });
  }
  const effectEnds = (e) => ({ key: '{effect} ends.', params: { effect: { t: e.name, c: 'effect' } } });
  const statusEnds = (g) => ({ key: '{status} ends.', params: { status: statusMsg({ key: g.key, stacks: g.stacks, duration: g.duration }) } });

  // The active combatant ends a turn: unspent Movement is lost, AP is refilled.
  // The statuses of the character follow: 1 Round ones end, 1 Minute ones lose a round, and each status that is Repeated gets its
  // Save (one Save for all its stacks): a non-player character rolls now, a player is asked while the next turn goes on.
  async function finishTurn(entry) {
    await battle.clearBank(db, entry.tokenId);
    if (entry.ownerKind !== 'character') return;
    const token = await battle.getToken(db, entry.tokenId);
    const journal = createJournal();
    const rows = [];
    const out = await journal.update(db, entry.ownerId, (s) => {
      const next = structuredClone(combat.endOfTurn(s));
      if (s.cast?.ready) rows.push({ key: 'The Manifestation was not released in time and is lost.' });
      const { groups, ended } = tickGroups(next.statusGroups ?? []);
      rows.push(...ended.map(statusEnds));
      next.statusGroups = groups;
      next.statuses = totalsOf(groups);
      // Effects: "until end of turn" ones end, 1 Minute ones lose a round.
      const fx = tickEnd(next.effects ?? []);
      next.effects = fx.effects;
      rows.push(...fx.ended.map(effectEnds));
      return sheets.normalizeSheet(next);
    });
    emitSheet(entry.ownerId, out);
    const rolls = [];
    for (const key of [...new Set(out.statusGroups.filter((g) => g.duration === 'repeated').map((g) => g.key))]) {
      const dc = Math.max(...out.statusGroups.filter((g) => g.key === key && g.duration === 'repeated').map((g) => g.dc ?? 10));
      const done = await saves.repeat(journal, { characterId: entry.ownerId, name: token.name, key, dc });
      if (done) {
        rows.push(...done.rows);
        rolls.push(...done.rolls.map((x) => ({ ...x, key })));
      }
    }
    for (const r of rolls) {
      const message = shared.chat.add({ type: 'roll', author: { role: 'player', name: r.name }, characterId: entry.ownerId, characterName: r.name, roll: r.roll });
      shared.chat.send(message);
      // A Help Die added afterwards that makes a failed Repeated Save pass ends the status then (its own small card).
      const dc = r.roll.against?.targets?.[0]?.value;
      const key = r.key;
      let total = r.roll.total;
      retro?.link(message.id, async (term) => {
        const was = total;
        total += term.value;
        if (dc == null || !key || was >= dc || total < dc) return false;
        const fix = createJournal();
        const out = await fix.update(db, entry.ownerId, (s) => sheets.normalizeSheet(dropRepeated(s, key)));
        emitSheet(entry.ownerId, out);
        effects.post({ kind: 'turn', title: { key: '{name}: {status}', params: { name: token.name, status: { t: statusInfo(key).name, c: 'status' } } }, blocks: [{ name: token.name, tokenId: token.id, rows: [{ key: 'With the Help Die the Save is made: {status} ends.', params: { status: { t: statusInfo(key).name, c: 'status' } } }] }], journal: fix });
        return false;
      });
    }
    // A hidden creature's Saves are shown (without its name); a card that only says what ran out would give it away.
    if (rows.length) effects.post({ kind: 'turn', title: { key: 'End of turn', params: {} }, blocks: [{ name: token.name, rows, tokenId: token.id, gmOnly: token.hidden && !rolls.length }], journal });
    // Its AP is full again: the cards of before (this one too) give none back.
    nextApTurn(shared, entry.ownerId);
  }

  // Everybody's AP is filled (Begin combat, or joining a fight that runs; 0.2.61, decided).
  async function fillAp(entry) {
    if (entry.ownerKind !== 'character') return;
    const out = await sheets.updateSheet(db, entry.ownerId, (s) => {
      const next = structuredClone(s);
      next.cast = null; // left from another fight
      sheets.refillAp(next);
      return sheets.normalizeSheet(next);
    });
    emitSheet(entry.ownerId, out);
    nextApTurn(shared, entry.ownerId);
  }

  // Ends a fight (the open scene's or a waiting one's): everything on its characters that counts turns or rounds ends with it, on one card
  // with Revert (0.2.61, decided); Long and Repeated ones stay.
  async function endFight(c) {
    const journal = createJournal();
    const blocks = [];
    for (const entry of c.order) {
      const token = await battle.getToken(db, entry.tokenId).catch(() => null);
      if (!token) continue;
      await battle.clearBank(db, entry.tokenId);
      // Somebody of a waiting fight who is fighting in the open scene now keeps what it has there.
      if (c.phase !== 'active' || entry.ownerKind !== 'character' || (c !== shared.combat && fighting(shared, entry.ownerId))) continue;
      const rows = [];
      const out = await journal.update(db, entry.ownerId, (s) => {
        const short = (g) => g.duration === 'round' || g.duration === 'minute';
        const groups = (s.statusGroups ?? []).filter((g) => !short(g));
        const fxs = endShort(s.effects ?? []);
        rows.push(...(s.statusGroups ?? []).filter(short).map(statusEnds), ...fxs.ended.map(effectEnds), ...(s.cast ? [{ key: 'The Manifestation is no longer cast: the fight is over.' }] : []));
        return rows.length ? sheets.normalizeSheet({ ...s, statusGroups: groups, statuses: totalsOf(groups), effects: fxs.effects, cast: null }) : s;
      });
      if (!rows.length) continue;
      emitSheet(entry.ownerId, out);
      blocks.push({ name: token.name, rows, tokenId: token.id, gmOnly: token.hidden });
    }
    const line = c.phase === 'active' ? { key: 'Combat ends after {n} round(s).', params: { n: c.round } } : { key: 'Combat cancelled.' };
    if (blocks.length) effects.post({ kind: 'turn', title: line, blocks, journal });
    else say(line);
    shared.fights.delete(c.sceneId);
    if (c !== shared.combat) return;
    shared.combat = null;
    rewind.clear(shared);
    reactions?.clear();
  }

  // Keeps the combat in step with the map before every stage broadcast.
  async function syncCombat() {
    // Another scene was opened: its own fight goes on, the other one waits (server/fights.js).
    if (await followScene(db, shared)) reactions?.clear();
    const c = shared.combat;
    if (c) {
      const tokens = await battle.listTokens(db, c.sceneId, { forGm: true });
      const before = [...c.order];
      const { activeRemoved } = combat.reconcile(c, tokens);
      for (const e of before) if (e.ownerKind === 'character' && !c.order.includes(e)) await dropCast(db, e.ownerId, emitSheet).catch(() => {});
      if (!c.order.length) {
        shared.combat = null;
        shared.fights.delete(c.sceneId);
      } else if (activeRemoved && c.phase === 'active') await beginTurn(c);
    }
    // The GM's list of scenes marks the ones with a fight.
    const marks = JSON.stringify([...shared.fights].map(([id, f]) => [id, f.round, f.phase]));
    if (marks !== (shared.fightMarks ?? '[]')) {
      shared.fightMarks = marks;
      await broadcastLibrary();
    }
  }

  // Rolls one combatant's initiative: a character rolls its Speed skill (shown in the chat like any
  // roll); a temporary NPC has no sheet and rolls a plain d20.
  async function rollInitiative(c, entry, help) {
    const token = await battle.getToken(db, entry.tokenId);
    if (entry.ownerKind === 'character') {
      const sheet = await sheets.getSheet(db, entry.ownerId);
      const roll = buildRoll(sheet, { ...combat.SPEED_ROLL, initiative: true, dice: helpDiceFor(sheet, help) });
      await spendHelp(db, entry.ownerId, help, emitSheet);
      await spendRollUses(db, entry.ownerId, roll, emitSheet);
      combat.setInitiative(c, entry.tokenId, roll.total);
      const message = shared.chat.add({
        type: 'roll',
        author: isGm() ? { role: 'gm', name: 'GM' } : { role: 'player', name: token.name },
        characterId: entry.ownerId,
        characterName: token.name,
        roll: { ...roll, title: 'Initiative (Speed)' },
        ...(token.hidden ? { gmOnly: true } : {}),
      });
      shared.chat.send(message);
      // A Help Die added afterwards raises the Initiative too (the order follows as when the GM sets it).
      retro?.link(message.id, async (term) => {
        const now = shared.combat;
        const mine = now ? (now.order ?? []).find((x) => x.tokenId === entry.tokenId) : null;
        if (mine && mine.initiative != null) {
          combat.setInitiative(now, entry.tokenId, Math.min(999, mine.initiative + term.value));
          await broadcastStage();
        }
        return false; // the roll card itself is updated as any roll
      });
    } else {
      const n = rollD20();
      combat.setInitiative(c, entry.tokenId, n);
      say({ key: '{name} rolls Initiative: {n}.', params: { name: token.name, n } }, token);
    }
  }

  const gmCombat = (event, fn) =>
    on(event, { gmOnly: true }, (p) =>
      locked(async () => {
        const out = await fn(p ?? {});
        await broadcastStage();
        return out;
      }),
    );

  gmCombat('combat:start', async () => {
    if (shared.combat) throw new AppError('combat_running', 'A combat is already running.');
    const sceneId = await scenes.getActiveSceneId(db);
    if (sceneId == null) throw new AppError('no_scene', 'There is no active scene.');
    const tokens = await battle.listTokens(db, sceneId, { forGm: true });
    shared.combat = combat.newCombat(sceneId, tokens);
    say({ key: 'Combat begins. Roll for Initiative.' });
  });

  // A player rolls their own PC; the GM can roll anyone (and re-roll).
  on('combat:roll', { needsIdentity: true }, (p) =>
    locked(async () => {
      const c = requireCombat();
      const entry = combat.findEntry(c, p.tokenId);
      if (!entry) throw new AppError('not_found', 'That character is not in the combat.');
      if (!isGm()) {
        if (entry.ownerKind !== 'character') throw new AppError('forbidden', 'You cannot roll for that.');
        await requireControl(entry.ownerId);
        if (entry.initiative != null) throw new AppError('already_rolled', 'Initiative is already rolled. Ask the GM to change it.');
      }
      await rollInitiative(c, entry, p.help);
      await broadcastStage();
    }),
  );

  gmCombat('combat:roll_npcs', async () => {
    const c = requireCombat();
    for (const entry of [...c.order]) {
      if (entry.initiative != null) continue;
      const token = await battle.getToken(db, entry.tokenId);
      if (token.kind === 'pc') continue;
      await rollInitiative(c, entry);
    }
  });

  gmCombat('combat:set_initiative', async (p) => combat.setInitiative(requireCombat(), p.tokenId, p.value));

  gmCombat('combat:begin', async () => {
    const c = requireCombat();
    combat.begin(c);
    for (const entry of c.order) await fillAp(entry);
    say({ key: 'Combat begins. Round 1.' });
    await beginTurn(c);
  });

  // Ends the active turn and starts the next one. The GM, or the player whose turn it is.
  on('combat:next', { needsIdentity: true }, (p) =>
    locked(async () => {
      const c = requireCombat();
      const entry = combat.activeEntry(c);
      if (!entry) throw new AppError('bad_phase', 'Combat has not begun.');
      if (!isGm() && !(isPlayer() && entry.ownerKind === 'character' && entry.ownerId === identity().characterId)) {
        throw new AppError('forbidden', 'Only the GM or the player whose turn it is can end it.');
      }
      if (p?.tokenId != null && p.tokenId !== entry.tokenId) throw new AppError('stale', 'That turn is already over.');
      // A Manifestation ready and not released is lost with the turn: asked first.
      if (p?.confirmLost !== true && entry.ownerKind === 'character') {
        const { cast } = await sheets.getSheet(db, entry.ownerId);
        if (cast?.ready) return { needsConfirm: { manifestation: cast.name } };
      }
      await rewind.record(db, shared, { key: 'Next turn' });
      await finishTurn(entry);
      combat.advance(c);
      await beginTurn(c);
      await broadcastStage();
    }),
  );

  // GM Rewind: puts the battle back as it was before its newest saved step (attack, move or Next turn).
  on('battle:rewind', { gmOnly: true }, () =>
    locked(async () => {
      const changed = await rewind.rewind(db, shared);
      for (const id of changed) {
        const sheet = await sheets.getSheet(db, id);
        shared.fxSheets?.delete(id); // a rewind is not animated as damage or healing
        emitSheet(id, sheet);
      }
      await broadcastStage();
    }),
  );

  gmCombat('combat:reorder', async (p) => combat.reorder(requireCombat(), p.ids));

  gmCombat('combat:add', async (p) => {
    const c = requireCombat();
    combat.addCombatant(c, await battle.getToken(db, p.tokenId));
    if (c.phase === 'active') await fillAp(combat.findEntry(c, p.tokenId));
  });

  gmCombat('combat:remove', async (p) => {
    const c = requireCombat();
    const wasActive = combat.activeEntry(c)?.tokenId === p.tokenId;
    if (!combat.findEntry(c, p.tokenId)) throw new AppError('not_found', 'That character is not in the combat.');
    await battle.clearBank(db, p.tokenId).catch(() => {});
    const leaves = combat.findEntry(c, p.tokenId);
    combat.removeCombatant(c, p.tokenId);
    if (leaves.ownerKind === 'character') await dropCast(db, leaves.ownerId, emitSheet);
    if (!c.order.length) shared.combat = null;
    else if (wasActive) await beginTurn(c);
  });

  // `sceneId`: a fight that waits in another scene (its row in the list of scenes); the open one's by default.
  gmCombat('combat:end', async ({ sceneId = null }) => {
    const c = sceneId == null ? requireCombat() : shared.fights.get(sceneId);
    if (!c) throw new AppError('no_combat', 'There is no combat.');
    await endFight(c);
  });

  // Drawings, areas, the eraser, Clean and pings: the GM, the Display and the players (who watch the map on a desktop) share these
  // tools. Pings are never stored.
  const mapTools = () => isGm() || isDisplay() || isPlayer();
  on('mark:add', { needsIdentity: true }, async (p) => {
    if (!mapTools()) throw new AppError('forbidden', 'Only the GM or the Display can draw.');
    const id = await battle.addMark(db, p.kind, p.data);
    await broadcastStage();
    return { id };
  });
  // "Move" in the Area tool: an area is dragged to another place and/or turned (x, y in squares, angle in degrees).
  on('mark:update', { needsIdentity: true }, async (p) => {
    if (!mapTools()) throw new AppError('forbidden', 'Only the GM or the Display can move areas.');
    const patch = {};
    for (const key of ['x', 'y', 'angle']) if (p[key] !== undefined) patch[key] = p[key];
    await battle.updateTemplate(db, p.id, patch);
    await broadcastStage();
  });
  on('mark:remove', { needsIdentity: true }, async (p) => {
    if (!mapTools()) throw new AppError('forbidden', 'Only the GM or the Display can erase.');
    await battle.removeMark(db, p.id);
    for (const picks of areaPicks.values()) picks.delete(p.id);
    await broadcastStage();
  });
  // "Clean" in the Draw and Area tools: the GM and the Display can wipe every drawing or area.
  on('mark:clear', { needsIdentity: true }, async (p) => {
    if (!mapTools()) throw new AppError('forbidden', 'Only the GM or the Display can clean the map.');
    await battle.clearMarks(db, p.kind);
    if (p.kind !== 'draw') areaPicks.clear();
    await broadcastStage();
  });
  // The eraser: rubs out the parts of drawings within a small circle (x, y in picture fractions).
  on('mark:erase', { needsIdentity: true }, async (p) => {
    if (!mapTools()) throw new AppError('forbidden', 'Only the GM or the Display can erase.');
    const changed = await battle.eraseMarksAt(db, p);
    if (changed) await broadcastStage();
  });
  on('battle:ping', { needsIdentity: true }, async (p) => {
    if (!mapTools()) throw new AppError('forbidden', 'Only the GM or the Display can ping.');
    if (!battle.onBoard(battle.boardBounds(await battle.activeBattleScene(db)), p.x, p.y)) throw new AppError('bad_value', 'Ping the map.');
    const payload = { x: p.x, y: p.y, by: isGm() ? 'gm' : isDisplay() ? 'display' : 'player' };
    io.to(GM_ROOM).to(VIEW_ROOM).emit('battle:pinged', payload);
  });

  return { broadcast: broadcastStage, isPlayer };
}
