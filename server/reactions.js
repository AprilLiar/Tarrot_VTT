import * as battle from './battle.js';
import * as sheets from './sheet.js';
import * as roster from './roster.js';
import * as scenes from './scenes.js';
import { AppError } from './errors.js';
import { tokenDistance } from '../shared/arcane.js';
import { incapacitatedBy } from '../shared/status-rules.js';
import { activeEntry } from './combat.js';
import { fighting } from './fights.js';
import { nameFor } from './unseen.js';

// Reactions (0.2.39, decided with the user; see the README, "Reactions"):
//  - Opportunity Attack: when a character moves on its own turn out of the reach (1 Space) of a character of the other side (PCs
//    against NPCs), every such character that can act is asked "Opportunity Attack?". The move waits until all of them answered
//    (Attack or Pass; the GM can pass for a player who is away). Full Disengage on the mover: nobody is asked; Disengage: those
//    attacks have Disadvantage.
//  - Any action made in combat outside one's own turn is marked as a Reaction on its roll (`reactionKind`).
export const REACH = 1;
const DISENGAGE = 'default:disengage';
const FULL_DISENGAGE = 'default:full_disengage';
const hasEffect = (sheet, defId) => (sheet.effects ?? []).some((e) => e.defId === defId);

export function createReactions({ io, db, shared, rooms }) {
  const { GM_ROOM, charRoom } = rooms;
  const offers = (shared.reactions ??= new Map()); // id -> { id, tokenId, targetName, disengage, waiting: Map(characterId -> name), done }

  const view = (o, gm) => ({
    id: o.id,
    tokenId: o.tokenId,
    targetName: gm ? o.targetName : nameFor(shared, o.targetName, o.targetId),
    disengage: o.disengage,
    waiting: [...o.waiting].map(([characterId, name]) => ({ characterId, name: gm ? name : nameFor(shared, name, characterId) })),
  });
  function send(o) {
    for (const [characterId] of o.waiting) io.to(charRoom(characterId)).except(GM_ROOM).emit('reaction:offer', view(o, false));
    io.to(GM_ROOM).emit('reaction:offer', view(o, true));
  }
  function finish(o) {
    o.done = true;
    io.emit('reaction:done', { id: o.id, tokenId: o.tokenId });
  }

  return {
    // Who may make an Opportunity Attack when `token` goes from where it stands to `to` ({ col, row }) on its own turn. Asks them and
    // returns { waiting: { id, names } }, or null when nobody may (the move goes ahead). `reactionId`: a finished offer for this token
    // lets the same move through.
    async check(token, to, reactionId = null) {
      if (token.ownerKind !== 'character') return null;
      const prev = reactionId != null ? offers.get(reactionId) : null;
      if (prev && prev.tokenId === token.id && prev.done) {
        offers.delete(reactionId);
        return null;
      }
      const mover = await sheets.getSheet(db, token.ownerId);
      if (hasEffect(mover, FULL_DISENGAGE)) return null;
      const scene = await scenes.getScene(db, token.sceneId);
      const gridOff = !scene.showGrid;
      const side = (await roster.getCharacter(db, token.ownerId))?.type ?? 'pc';
      const dest = { ...token, col: to.col, row: to.row };
      const waiting = new Map();
      for (const tk of await battle.listTokens(db, token.sceneId, { forGm: true })) {
        if (tk.id === token.id || tk.ownerKind !== 'character') continue;
        const c = await roster.getCharacter(db, tk.ownerId);
        if (!c || c.type === side) continue;
        if (tokenDistance(tk, token, gridOff) > REACH || tokenDistance(tk, dest, gridOff) <= REACH) continue;
        const sheet = await sheets.getSheet(db, c.id);
        if (incapacitatedBy(sheet.statuses) || sheet.cast || (fighting(shared, c.id) && sheet.ap.current < 1)) continue;
        waiting.set(c.id, c.name);
      }
      if (!waiting.size) return null;
      const o = { id: (shared.nextReactionId = (shared.nextReactionId ?? 0) + 1), tokenId: token.id, targetId: token.ownerId, targetName: token.name, disengage: hasEffect(mover, DISENGAGE), waiting, done: false };
      offers.set(o.id, o);
      send(o);
      return { waiting: { id: o.id, names: [...waiting.values()], who: [...waiting.keys()] } };
    },

    // `characterId` answered offer `id` (an attack was sent, or Pass). The move goes on once everyone has.
    answer(id, characterId) {
      const o = offers.get(id);
      if (!o || o.done) throw new AppError('not_found', 'That reaction is no longer waiting.');
      if (!o.waiting.has(characterId)) throw new AppError('forbidden', 'That character was not asked.');
      o.waiting.delete(characterId);
      if (!o.waiting.size) finish(o);
      else send(o);
    },

    // The offer an attack answers, when `characterId` was asked: { disengage } (or null).
    forAttack(id, characterId) {
      const o = id != null ? offers.get(id) : null;
      return o && !o.done && o.waiting.has(characterId) ? o : null;
    },

    // Every offer is taken away (the combat ended or was rewound): nobody attacks, and the move waiting for them does not go on.
    clear() {
      for (const o of offers.values()) if (!o.done) io.emit('reaction:done', { id: o.id, tokenId: o.tokenId, cancelled: true });
      offers.clear();
    },

    // What is waiting, for a page that (re)connects: the GM sees every offer, a player those of its character.
    list(characterId, gm) {
      return [...offers.values()].filter((o) => !o.done && (gm || o.waiting.has(characterId))).map((o) => view(o, gm));
    },
  };
}

// Whether an action of `characterId` now is a Reaction: combat is on and it is somebody else's turn.
export function isOffTurn(shared, characterId) {
  const turn = activeEntry(shared.combat);
  const inFight = (shared.combat?.order ?? []).some((e) => e.ownerKind === 'character' && e.ownerId === characterId);
  return !!turn && inFight && !(turn.ownerKind === 'character' && turn.ownerId === characterId);
}
