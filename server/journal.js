import * as sheets from './sheet.js';
import { AppError } from './errors.js';
import { HELP_SIDES, MAX_HELP } from '../shared/help.js';
import { STABILIZATION_START } from '../shared/spells.js';
import { totalsOf } from '../shared/statuses.js';
import { normalizeBody, planEquip } from '../shared/body.js';

// A journal records what one chat card did to the sheets, as deltas (how much each number moved), so that
// Revert can take exactly that away again while keeping everything that happened afterwards:
//   delta = { hp, temp, ap, groups: { id: { key, duration, rounds?, dc?, stacks: n } }, stones: { sign: n }, items: { id: n },
//             dropped: { id: equipped }, (what a disabled hand let go of)
//             spells: { id: { stab, uses, destroyed } }, spellsAdded: [id], helpAdded: [sides], helpRemoved: [sides],
//             cast: { was }, nextAttack: { was },   (as they were before)
//             fxAdded: [instance], fxRemoved: [instance], fxUses: { id: n },   (running Effects, see shared/effects.js)
//             body: { damage: { part: n }, woundsAdded: [wound], woundsRemoved: [wound], healed: { id: n }, heldHp: n, heal: n } }
//                                                                                  (part damage and wounds, see shared/body.js)
// Only the fields a card can change are tracked.

const diffMap = (a = {}, b = {}) => {
  const out = {};
  for (const k of new Set([...Object.keys(a), ...Object.keys(b)])) {
    const d = (b[k] ?? 0) - (a[k] ?? 0);
    if (d) out[k] = d;
  }
  return out;
};

const sumMap = (a = {}, b = {}) => {
  const out = {};
  for (const k of new Set([...Object.keys(a), ...Object.keys(b)])) {
    const n = (a[k] ?? 0) + (b[k] ?? 0);
    if (n) out[k] = n;
  }
  return out;
};

// The dice in `after` that `before` does not have, and the other way round (as multisets).
function diceDiff(before, after) {
  const left = [...before];
  const added = [];
  for (const d of after) {
    const i = left.indexOf(d);
    if (i >= 0) left.splice(i, 1);
    else added.push(d);
  }
  return { added, removed: left };
}

export function sheetDelta(before, after) {
  const delta = {};
  const num = (key, d) => d && (delta[key] = d);
  num('hp', after.hp.current - before.hp.current);
  num('temp', (after.hp.temp ?? 0) - (before.hp.temp ?? 0));
  // AP spent or refilled: what Stunned or Surprised keep (apHeld) comes back with the status itself.
  num('ap', after.ap.current + (after.apHeld?.n ?? 0) - before.ap.current - (before.apHeld?.n ?? 0));
  // An action Stance's numbers kept for the next attack: a revert puts back what was there before.
  if (JSON.stringify(after.nextAttack ?? null) !== JSON.stringify(before.nextAttack ?? null)) delta.nextAttack = { was: before.nextAttack ?? null };
  // A Manifestation being cast that the card broke (or moved on).
  if (JSON.stringify(after.cast ?? null) !== JSON.stringify(before.cast ?? null)) delta.cast = { was: before.cast ?? null };
  // Statuses are followed as the groups they are kept in (shared/statuses.js), so a revert takes back exactly the stacks of
  // the Duration the card gave, whatever happened to the others.
  const groups = {};
  for (const g of after.statusGroups ?? []) {
    const was = (before.statusGroups ?? []).find((x) => x.id === g.id);
    if (g.stacks !== (was?.stacks ?? 0)) groups[g.id] = { ...g, stacks: g.stacks - (was?.stacks ?? 0) };
  }
  for (const g of before.statusGroups ?? []) if (!(after.statusGroups ?? []).some((x) => x.id === g.id)) groups[g.id] = { ...g, stacks: -g.stacks };
  if (Object.keys(groups).length) delta.groups = groups;
  const stones = diffMap(before.stones, after.stones);
  if (Object.keys(stones).length) delta.stones = stones;
  const items = {};
  for (const it of after.items) {
    const was = before.items.find((x) => x.id === it.id);
    if (was && it.uses && was.uses && it.uses.current !== was.uses.current) items[it.id] = it.uses.current - was.uses.current;
  }
  if (Object.keys(items).length) delta.items = items;
  // An item a wound knocked out of the hand (its Effects while equipped are among the ones that went).
  const dropped = Object.fromEntries(before.items.filter((x) => x.equipped && after.items.some((it) => it.id === x.id && !it.equipped)).map((x) => [x.id, x.equipped]));
  if (Object.keys(dropped).length) delta.dropped = dropped;
  const spells = {};
  for (const sp of after.spells) {
    const was = before.spells.find((x) => x.id === sp.id);
    if (!was) continue;
    const d = { stab: sp.stabilization - was.stabilization, uses: sp.uses.current - was.uses.current, destroyed: !was.destroyed && !!sp.destroyed };
    if (d.stab || d.uses || d.destroyed) spells[sp.id] = d;
  }
  if (Object.keys(spells).length) delta.spells = spells;
  const added = after.spells.filter((sp) => !before.spells.some((x) => x.id === sp.id)).map((sp) => sp.id);
  if (added.length) delta.spellsAdded = added;
  // Effects: the instances that came, the ones that went (kept whole, so they can come back) and the uses spent.
  const fxBefore = before.effects ?? [];
  const fxAfter = after.effects ?? [];
  const fxAdded = fxAfter.filter((e) => !fxBefore.some((x) => x.id === e.id));
  const fxRemoved = fxBefore.filter((e) => !fxAfter.some((x) => x.id === e.id));
  const fxUses = {};
  for (const e of fxAfter) {
    const was = fxBefore.find((x) => x.id === e.id);
    if (was?.uses && e.uses && e.uses.current !== was.uses.current) fxUses[e.id] = e.uses.current - was.uses.current;
  }
  if (fxAdded.length) delta.fxAdded = fxAdded;
  if (fxRemoved.length) delta.fxRemoved = fxRemoved;
  if (Object.keys(fxUses).length) delta.fxUses = fxUses;
  const help = diceDiff(before.helpDice ?? [], after.helpDice ?? []);
  if (help.added.length) delta.helpAdded = help.added;
  if (help.removed.length) delta.helpRemoved = help.removed;
  const body = bodyDelta(before.body, after.body);
  if (body) delta.body = body;
  return delta;
}

// The body: part damage, wounds that opened or closed, healing placed on wounds, held HP and healing still to place.
function bodyDelta(a = {}, b = {}) {
  const wa = a?.wounds ?? [];
  const wb = b?.wounds ?? [];
  const d = {};
  const damage = diffMap(a?.damage, b?.damage);
  if (Object.keys(damage).length) d.damage = damage;
  const added = wb.filter((w) => !wa.some((x) => x.id === w.id));
  const removed = wa.filter((w) => !wb.some((x) => x.id === w.id));
  if (added.length) d.woundsAdded = added;
  if (removed.length) d.woundsRemoved = removed;
  const healed = {};
  for (const w of wb) {
    const was = wa.find((x) => x.id === w.id);
    if (was && w.healed !== was.healed) healed[w.id] = w.healed - was.healed;
  }
  if (Object.keys(healed).length) d.healed = healed;
  const held = (b?.heldHp ?? 0) - (a?.heldHp ?? 0);
  if (held) d.heldHp = held;
  const heal = (b?.heal ?? 0) - (a?.heal ?? 0);
  if (heal) d.heal = heal;
  return Object.keys(d).length ? d : null;
}

function mergeBody(a, b) {
  if (!a) return b;
  if (!b) return a;
  const out = {};
  const damage = sumMap(a.damage, b.damage);
  if (Object.keys(damage).length) out.damage = damage;
  const added = [...(a.woundsAdded ?? []), ...(b.woundsAdded ?? [])];
  const removed = [...(a.woundsRemoved ?? []), ...(b.woundsRemoved ?? [])];
  const both = new Set(added.filter((w) => removed.some((x) => x.id === w.id)).map((w) => w.id));
  if (added.some((w) => !both.has(w.id))) out.woundsAdded = added.filter((w) => !both.has(w.id));
  if (removed.some((w) => !both.has(w.id))) out.woundsRemoved = removed.filter((w) => !both.has(w.id));
  const healed = sumMap(a.healed, b.healed);
  if (Object.keys(healed).length) out.healed = healed;
  for (const k of ['heldHp', 'heal']) if ((a[k] ?? 0) + (b[k] ?? 0)) out[k] = (a[k] ?? 0) + (b[k] ?? 0);
  return Object.keys(out).length ? out : null;
}

export const isEmpty = (delta) => !delta || Object.keys(delta).length === 0;

// Two deltas of the same character, one after the other.
export function mergeDelta(a = {}, b = {}) {
  const out = { ...a };
  for (const k of ['hp', 'temp', 'ap']) if (b[k]) out[k] = (out[k] ?? 0) + b[k];
  if (b.nextAttack && !a.nextAttack) out.nextAttack = b.nextAttack; // the earliest state is the one to go back to
  if (b.cast && !a.cast) out.cast = b.cast;
  for (const k of ['stones', 'items']) if (b[k]) out[k] = sumMap(a[k], b[k]);
  if (b.groups) {
    out.groups = { ...a.groups };
    for (const [id, g] of Object.entries(b.groups)) out.groups[id] = { ...g, stacks: (out.groups[id]?.stacks ?? 0) + g.stacks };
    for (const id of Object.keys(out.groups)) if (!out.groups[id].stacks) delete out.groups[id];
  }
  if (b.spells) {
    out.spells = { ...a.spells };
    for (const [id, d] of Object.entries(b.spells)) {
      const o = out.spells[id] ?? { stab: 0, uses: 0, destroyed: false };
      out.spells[id] = { stab: o.stab + d.stab, uses: o.uses + d.uses, destroyed: o.destroyed || d.destroyed };
    }
  }
  if (b.dropped) out.dropped = { ...b.dropped, ...a.dropped };
  for (const k of ['spellsAdded', 'helpAdded', 'helpRemoved']) if (b[k]) out[k] = [...(a[k] ?? []), ...b[k]];
  // Effects: one that came and went inside the same card cancels out; uses add up.
  if (b.fxAdded || b.fxRemoved || a.fxAdded || a.fxRemoved) {
    const added = [...(a.fxAdded ?? []), ...(b.fxAdded ?? [])];
    const removed = [...(a.fxRemoved ?? []), ...(b.fxRemoved ?? [])];
    const both = new Set(added.filter((e) => removed.some((x) => x.id === e.id)).map((e) => e.id));
    const keep = (list) => list.filter((e) => !both.has(e.id));
    for (const [k, list] of [['fxAdded', keep(added)], ['fxRemoved', keep(removed)]]) {
      if (list.length) out[k] = list;
      else delete out[k];
    }
  }
  if (b.fxUses) out.fxUses = sumMap(a.fxUses, b.fxUses);
  if (a.body || b.body) {
    const body = mergeBody(a.body, b.body);
    if (body) out.body = body;
    else delete out.body;
  }
  for (const k of Object.keys(out)) if (out[k] && typeof out[k] === 'object' && !Array.isArray(out[k]) && Object.keys(out[k]).length === 0) delete out[k];
  return out;
}

// The sheet with a delta taken away. A crafted spell is only removed while it is untouched.
export function revertDelta(sheet, delta) {
  const next = structuredClone(sheet);
  // Below 0 only where it was typed below 0 already.
  if (delta.hp) next.hp.current = Math.max(Math.min(0, next.hp.current), Math.min(next.hp.max, next.hp.current - delta.hp));
  if (delta.temp) next.hp.temp = Math.max(0, (next.hp.temp ?? 0) - delta.temp);
  if (delta.ap) next.ap.current = Math.max(0, next.ap.current - delta.ap);
  if (delta.nextAttack) next.nextAttack = delta.nextAttack.was;
  if (delta.cast) next.cast = delta.cast.was;
  if (delta.groups) {
    let groups = (next.statusGroups ?? []).map((g) => ({ ...g }));
    for (const [id, d] of Object.entries(delta.groups)) {
      const g = groups.find((x) => x.id === id);
      if (g) g.stacks -= d.stacks;
      else if (d.stacks < 0) groups.push({ ...d, id, stacks: -d.stacks }); // a group the card removed comes back
    }
    groups = groups.filter((g) => g.stacks > 0);
    next.statusGroups = groups;
    next.statuses = totalsOf(groups);
  }
  for (const [sign, d] of Object.entries(delta.stones ?? {})) next.stones[sign] = Math.max(0, (next.stones[sign] ?? 0) - d);
  for (const [id, d] of Object.entries(delta.items ?? {})) {
    const it = next.items.find((x) => x.id === id);
    if (it?.uses) it.uses.current = Math.max(0, Math.min(it.uses.max, it.uses.current - d));
  }
  for (const [id, d] of Object.entries(delta.spells ?? {})) {
    const sp = next.spells.find((x) => x.id === id);
    if (!sp) continue;
    sp.stabilization -= d.stab;
    sp.uses.current = Math.max(0, Math.min(sp.uses.max, sp.uses.current - d.uses));
    if (d.destroyed && sp.uses.current > 0) sp.destroyed = false;
  }
  if (delta.fxAdded?.length) next.effects = (next.effects ?? []).filter((e) => !delta.fxAdded.some((x) => x.id === e.id));
  for (const e of delta.fxRemoved ?? []) if (!(next.effects ?? []).some((x) => x.id === e.id)) next.effects = [...(next.effects ?? []), e];
  for (const [id, d] of Object.entries(delta.fxUses ?? {})) {
    const e = (next.effects ?? []).find((x) => x.id === id);
    if (e?.uses) e.uses.current = Math.max(0, Math.min(e.uses.max, e.uses.current - d));
  }
  for (const id of delta.spellsAdded ?? []) {
    const sp = next.spells.find((x) => x.id === id);
    if (!sp) continue;
    if (sp.uses.current !== sp.uses.max || sp.stabilization !== STABILIZATION_START) throw new AppError('cannot_revert', 'The spell {name} has been used since it was crafted, so crafting cannot be reverted.', { name: sp.name });
    next.spells = next.spells.filter((x) => x.id !== id);
  }
  if (delta.body) {
    const d = delta.body;
    const body = next.body ?? { damage: {}, wounds: [], heldHp: 0, heal: 0 };
    for (const [part, n] of Object.entries(d.damage ?? {})) body.damage = { ...body.damage, [part]: Math.max(0, (body.damage?.[part] ?? 0) - n) };
    // A wound the card opened goes (whatever was healed on it since); one it closed comes back as it was.
    body.wounds = (body.wounds ?? []).filter((w) => !(d.woundsAdded ?? []).some((x) => x.id === w.id));
    for (const w of d.woundsRemoved ?? []) if (!body.wounds.some((x) => x.id === w.id)) body.wounds.push(w);
    for (const [id, n] of Object.entries(d.healed ?? {})) {
      const w = body.wounds.find((x) => x.id === id);
      if (w) w.healed = Math.max(0, w.healed - n);
    }
    body.heldHp = Math.max(0, (body.heldHp ?? 0) - (d.heldHp ?? 0));
    body.heal = Math.max(0, (body.heal ?? 0) - (d.heal ?? 0));
    next.body = body;
  }
  // What a wound knocked out of the hand is held again, when nothing else is there by now.
  for (const [id, was] of Object.entries(delta.dropped ?? {})) {
    const it = next.items.find((x) => x.id === id);
    if (!it?.equip || it.equipped) continue;
    next.body = normalizeBody(next.body);
    if (!planEquip(next, it, was.parts[0]).problem) it.equipped = was;
  }
  let dice = [...(next.helpDice ?? [])];
  for (const d of delta.helpAdded ?? []) {
    const i = dice.indexOf(d);
    if (i >= 0) dice.splice(i, 1);
  }
  for (const d of delta.helpRemoved ?? []) if (HELP_SIDES.includes(d) && dice.length < MAX_HELP) dice.push(d);
  next.helpDice = dice;
  return sheets.normalizeSheet(next);
}

// A journal for one card: `update(db, characterId, fn)` works like sheets.updateSheet and notes the change.
// `apOver(characterId)`: its AP has been filled since the card was first made, so making the card again takes none (server/fights.js).
export function createJournal({ apOver = () => false } = {}) {
  const deltas = new Map();
  return {
    deltas,
    async update(db, characterId, fn) {
      let before;
      const after = await sheets.updateSheet(db, characterId, async (s) => {
        before = s;
        const out = await fn(s);
        if (!apOver(characterId)) return out;
        const all = (x) => x.ap.current + (x.apHeld?.n ?? 0);
        return sheets.normalizeSheet({ ...out, ap: { ...out.ap, current: out.ap.current + all(before) - all(out) } });
      });
      const d = sheetDelta(before, after);
      if (!isEmpty(d)) deltas.set(characterId, mergeDelta(deltas.get(characterId), d));
      return after;
    },
    empty: () => [...deltas.values()].every(isEmpty),
    toJSON: () => Object.fromEntries(deltas),
  };
}
