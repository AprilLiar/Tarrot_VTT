import { activeStatuses, healAfterDoom, healEndsBleeding } from '../shared/status-rules.js';
import * as D from '../shared/rules-data.js';
import { apMax, normalizeSheet, refillAp } from './sheet.js';
import { applyResistance } from '../shared/damage.js';
import { takeDamage } from '../shared/hp.js';
import { effectiveResistances, hpOf, tickEnd, tickStart } from '../shared/effects.js';
import { joinMsgs } from '../shared/localization.js';
import { recordDamage, randomPart } from '../shared/body.js';
import { AppError } from './errors.js';
import { castTurn } from '../shared/manifest.js';

// The combat tracker. The fight of the open scene is `shared.combat`; each scene keeps its own, also over a
// restart (server/fights.js). Pure functions only, so the rules can be tested without a database; the socket
// handlers do the saving and the chat lines.
//
//   combat = { sceneId, phase: 'rolling' | 'active', round, activeIndex,
//              order: [{ tokenId, ownerKind, ownerId, initiative: number | null }] }
//
// 'rolling': initiative is being rolled (players roll their own, the GM the rest).
// 'active':  the order is fixed (the GM can still reorder) and turns are running.

// Props and tokens left out of combat (scenery) never fight.
const isCombatant = (t) => t.kind !== 'prop' && !t.excluded;

export function newCombat(sceneId, tokens) {
  const order = tokens
    .filter(isCombatant)
    .map((t) => ({ tokenId: t.id, ownerKind: t.ownerKind, ownerId: t.ownerId, initiative: null }));
  if (!order.length) throw new AppError('no_combatants', 'There are no characters on the map to fight.');
  return { sceneId, phase: 'rolling', round: 0, activeIndex: -1, order };
}

export const findEntry = (combat, tokenId) => combat.order.find((e) => e.tokenId === tokenId);

export const activeEntry = (combat) => (combat?.phase === 'active' ? combat.order[combat.activeIndex] ?? null : null);

// Highest first; nobody rolled yet goes last; ties keep their current order.
function sortOrder(order) {
  return order
    .map((e, i) => ({ e, i }))
    .sort((a, b) => (b.e.initiative ?? -Infinity) - (a.e.initiative ?? -Infinity) || a.i - b.i)
    .map((x) => x.e);
}

export function setInitiative(combat, tokenId, value) {
  const entry = findEntry(combat, tokenId);
  if (!entry) throw new AppError('not_found', 'That character is not in the combat.');
  if (!Number.isInteger(value) || value < -99 || value > 999) throw new AppError('bad_value', 'Initiative must be a whole number.');
  entry.initiative = value;
  // Once turns are running the order changes only when the GM says so (reorder), never by itself.
}

// Starts the turns: sorts by initiative, round 1, first in the list is up.
export function begin(combat) {
  if (combat.phase !== 'rolling') throw new AppError('bad_phase', 'Combat has already begun.');
  combat.order = sortOrder(combat.order);
  combat.phase = 'active';
  combat.round = 1;
  combat.activeIndex = 0;
}

export function advance(combat) {
  if (combat.phase !== 'active') throw new AppError('bad_phase', 'Combat has not begun.');
  combat.activeIndex += 1;
  if (combat.activeIndex >= combat.order.length) {
    combat.activeIndex = 0;
    combat.round += 1;
  }
}

// The GM's new order: `ids` must be exactly the tokens in the combat. The active one stays active.
export function reorder(combat, ids) {
  if (!Array.isArray(ids) || ids.length !== combat.order.length || new Set(ids).size !== ids.length || !ids.every((id) => findEntry(combat, id))) {
    throw new AppError('bad_order', 'The order must list everyone in the combat exactly once.');
  }
  const active = activeEntry(combat);
  combat.order = ids.map((id) => findEntry(combat, id));
  if (active) combat.activeIndex = combat.order.indexOf(active);
}

export function addCombatant(combat, token) {
  if (!isCombatant(token)) throw new AppError('bad_value', token.excluded ? 'That token is left out of combat.' : 'Props cannot fight.');
  if (findEntry(combat, token.id)) throw new AppError('already_in_combat', 'That character is already in the combat.');
  combat.order.push({ tokenId: token.id, ownerKind: token.ownerKind, ownerId: token.ownerId, initiative: null });
}

// Removes a combatant. Returns true when it was the active one (the next in line is now up).
export function removeCombatant(combat, tokenId) {
  const i = combat.order.findIndex((e) => e.tokenId === tokenId);
  if (i < 0) return false;
  combat.order.splice(i, 1);
  if (combat.phase !== 'active') return false;
  if (i < combat.activeIndex) combat.activeIndex -= 1;
  else if (i === combat.activeIndex) {
    if (combat.activeIndex >= combat.order.length) {
      combat.activeIndex = 0;
      combat.round += 1;
    }
    return true;
  }
  return false;
}

// Keeps the combat in step with the map: anyone whose token is gone (or became a prop) drops out.
export function reconcile(combat, tokens) {
  const alive = new Set(tokens.filter(isCombatant).map((t) => t.id));
  const gone = combat.order.filter((e) => !alive.has(e.tokenId)).map((e) => e.tokenId);
  let activeRemoved = false;
  for (const id of gone) activeRemoved = removeCombatant(combat, id) || activeRemoved;
  return { gone, activeRemoved };
}

// ---- Damage through the resistance table (shared/damage.js) -------------------------

export { applyResistance };

// ---- Turn start and turn end on a sheet ----------------------------------------------

// Start of a character's turn: Bleeding (true damage) and Burning (fire, through the resistance
// table) hurt; a line tells what Stunned X and Surprised keep of its AP.
// -> { sheet, lines, hits }  (`lines` are chat messages { key, params }, with the numbers and where they came from; `hits` the body
// parts it hurt, for the damage figure, see fx.js)
// `makers`: the characters in the fight (an Effect one of them put on lasts until the start of that one's turn, shared/effects.js).
export function startOfTurn(sheet, name, makers = []) {
  const next = structuredClone(sheet);
  const lines = [];
  const hits = [];
  // Effects that last "until the start of the next turn" end now.
  const started = tickStart(next.effects ?? [], makers);
  next.effects = started.effects;
  for (const e of started.ended) lines.push({ key: '{effect} ends.', params: { effect: { t: e.name, c: 'effect' } } });
  // Bleeding and Burning hurt the part of the latest hit that gave them (a weighted random part when none did).
  const partOf = (key) => (next.statusGroups ?? []).filter((g) => g.key === key && g.part).at(-1)?.part ?? randomPart();
  const hurt = (amount, source, detail, key) => {
    const before = next.hp.current;
    const out = takeDamage(hpOf(next), amount);
    next.hp.current = out.current;
    next.hp.temp = out.temp;
    const lost = Math.max(0, before - next.hp.current);
    const part = partOf(key);
    recordDamage(next, part, lost);
    hits.push({ part, kind: key === 'burning' ? 'fire' : 'true', amount: lost });
    lines.push({
      key: '{name} takes {amount} damage from {source} ({detail}). HP {from} to {to}.',
      params: { name, amount: { v: amount, c: 'damage' }, source, detail, from: { v: before, c: 'hp' }, to: { v: next.hp.current, c: 'hp' } },
    });
  };
  // Under Petrified the other statuses do nothing (shared/status-rules.js).
  const live = activeStatuses(next.statuses);
  const bleeding = live.bleeding ?? 0;
  if (bleeding > 0) hurt(bleeding, { t: `Bleeding ${bleeding}`, c: 'status' }, { key: 'true damage' }, 'bleeding');
  const burning = live.burning ?? 0;
  if (burning > 0) {
    const out = applyResistance(effectiveResistances(next).fire, burning);
    const source = { t: `Burning ${burning}`, c: 'status' };
    const detail = joinMsgs([{ t: 'Fire' }, ...out.steps]);
    if (out.heal > 0) {
      const before = next.hp.current;
      next.hp.current = Math.min(hpOf(next).max, before + healAfterDoom(next.statuses, out.heal));
      healEndsBleeding(next, next.hp.current - before);
      lines.push({
        key: '{name} is healed {n} by {source} ({detail}). HP {from} to {to}.',
        params: { name, n: { v: out.heal, c: 'heal' }, source, detail, from: { v: before, c: 'hp' }, to: { v: next.hp.current, c: 'hp' } },
      });
    } else if (out.damage > 0) {
      hurt(out.damage, source, detail, 'burning');
    } else {
      lines.push({ key: '{name} takes no damage from {source} ({detail}).', params: { name, source, detail } });
    }
  }
  // A stored action not released by now goes unused (server/stored.js); its AP is not given back.
  if (next.stored) {
    lines.push({ key: "{name}'s stored action ({action}) goes unused.", params: { name, action: next.stored.name } });
    next.stored = null;
  }
  const stunned = live.stunned ?? 0;
  const surprised = live.surprised ? 2 : 0;
  if (stunned + surprised > 0) {
    // They took their AP when they came, and lower the maximum (server/sheet.js).
    const max = apMax(next) + stunned + surprised;
    const reasons = [];
    if (stunned) reasons.push({ t: `Stunned ${stunned}`, c: 'status' });
    if (surprised) reasons.push({ t: 'Surprised 2', c: 'status' });
    lines.push({
      key: '{name} starts with {ap} AP instead of {max} ({reasons}).',
      params: { name, ap: { v: next.ap.current, c: 'ap' }, max, reasons: joinMsgs(reasons) },
    });
  }
  // A Manifestation being cast (server/casting.js): this turn is one more Turn of it, or it is ready to be released.
  if (next.cast) {
    if (next.cast.done >= next.cast.turns) {
      next.cast.ready = true;
      lines.push({ key: "{name}'s Manifestation is ready to be released this turn.", params: { name } });
    } else {
      const turn = castTurn(next);
      if (turn.ok) {
        next.cast.done += 1;
        next.cast.short += turn.short;
        next.ap.current = 0;
        lines.push({ key: '{name} keeps casting the Manifestation: Turn {n} of {turns}.', params: { name, n: next.cast.done, turns: next.cast.turns } });
      } else {
        next.cast = null;
        lines.push({ key: "{name}'s Manifestation is broken: not enough AP to keep casting.", params: { name } });
      }
    }
  }
  return { sheet: normalizeSheet(next), lines, hits };
}

// End of a character's turn: AP refilled, Surprised wears off, and an action Stance's numbers kept for the next attack are gone unused.
export function endOfTurn(sheet) {
  const next = structuredClone(sheet);
  if (next.statuses) delete next.statuses.surprised;
  refillAp(next);
  next.nextAttack = null;
  if (next.cast?.ready) next.cast = null; // not released in time: lost
  return normalizeSheet(next);
}

export const SPEED_ROLL = { kind: 'skill', key: 'speed' };
export const INITIATIVE_LABEL = D.SKILLS.find((s) => s.key === 'speed')?.label ?? 'Speed';

// What clients see: the order joined with the tokens they may see (hidden ones are not in `tokens`).
export function combatView(combat, tokens) {
  if (!combat) return null;
  const byId = new Map(tokens.map((t) => [t.id, t]));
  const entries = combat.order
    .filter((e) => byId.has(e.tokenId))
    .map((e) => {
      const t = byId.get(e.tokenId);
      return { tokenId: e.tokenId, ownerKind: e.ownerKind, ownerId: e.ownerId, name: t.name, script: t.script, imageId: t.portraitImageId ?? t.imageId, crop: t.portraitImageId ? t.portraitCrop : null, portrait: !!t.portraitImageId, kind: t.kind, initiative: e.initiative, cast: t.cast ?? null };
    });
  const active = activeEntry(combat);
  return {
    phase: combat.phase,
    round: combat.round,
    activeTokenId: active && byId.has(active.tokenId) ? active.tokenId : null,
    order: entries,
  };
}
