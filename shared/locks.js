import { SIGNS } from './spells.js';
import { etherRows, hasEther, withoutEther } from './ether.js';

// What the GM can lock in the Arcane tab (see the README). A lock is one setting for everyone and applies to
// player characters only: the GM (and every NPC, which the GM controls) sees everything.
export const TAB_LOCKS = ['tab:magic', 'tab:stances', 'tab:manifest'];
export const PART_LOCKS = ['tarot', 'manifestations', 'stones', 'combinations', 'ether', 'fine_tuning', ...SIGNS.map((s) => `stances:${s}`)];
// Hides that leave the sheets alone: `hide:<kind>` blurs what a Spell, Stance or Manifestation did on the chat cards (only the roll,
// what it rolled against and hit or miss stay), `fine_tuning_values` hides the values under the runes and the Imbalance.
export const SECRET_KINDS = ['spells', 'stances', 'manifestations'];
export const HIDE_LOCKS = [...SECRET_KINDS.map((k) => `hide:${k}`), 'fine_tuning_values'];
export const LOCK_KEYS = [...TAB_LOCKS, ...PART_LOCKS, ...HIDE_LOCKS];
export const isLockKey = (k) => LOCK_KEYS.includes(k);

const has = (locks, key) => locks.includes(key);

// The parts of the Arcane tab a player cannot use, given the list of lock keys.
export const magicLocked = (locks) => has(locks, 'tab:magic');
export const stonesLocked = (locks) => magicLocked(locks) || has(locks, 'stones');
export const combinationsLocked = (locks) => magicLocked(locks) || has(locks, 'combinations');
// Stone Balancing: the orb, the liquid in the stones and the need for 100% before crafting.
export const etherLocked = (locks) => combinationsLocked(locks) || has(locks, 'ether');
export const fineTuningLocked = (locks) => combinationsLocked(locks) || has(locks, 'fine_tuning');
export const stancesLocked = (locks, sign) => has(locks, 'tab:stances') || (sign != null && has(locks, `stances:${sign}`));
export const tarotLocked = (locks) => has(locks, 'tab:manifest') || has(locks, 'tarot');
export const manifestationsLocked = (locks) => has(locks, 'tab:manifest') || has(locks, 'manifestations');

// The sheet as a player may see it: what is locked is emptied (the client shows a blurred picture instead).
// `holderId`: the character whose sheet it is. A spell signature the GM hid is emptied (the player still learns whether they made it
// themselves, `authorSelf`, which decides whether they may learn it).
export function redactSheet(sheet, locks, holderId = null) {
  const hidden = (sheet.spells ?? []).some((sp) => sp.authorHidden);
  if (!locks.length && !hidden) return sheet;
  const out = { ...sheet };
  if (hidden) {
    out.spells = sheet.spells.map((sp) => (sp.authorHidden ? { ...sp, authorId: null, authorName: '', authorSelf: holderId != null && sp.authorId === holderId } : sp));
  }
  if (stonesLocked(locks)) out.stones = Object.fromEntries(Object.keys(sheet.stones).map((k) => [k, 0]));
  if (combinationsLocked(locks)) out.spellDrafts = [];
  if (etherLocked(locks)) {
    // The Ether in the stones goes; what it adds to the balance still counts, so it is told apart (`etherKept`, a spell's `ether`).
    out.spellDrafts = out.spellDrafts.map((d) => (hasEther(d.scheme) ? { ...d, scheme: withoutEther(d.scheme), etherKept: etherRows(d.scheme) } : d));
    out.spells = out.spells.map((sp) => (hasEther(sp.scheme) ? { ...sp, scheme: withoutEther(sp.scheme) } : sp));
  }
  if (fineTuningLocked(locks)) {
    const noRows = (circles) => Array.from({ length: circles ?? 1 }, () => []);
    if (!combinationsLocked(locks)) out.spellDrafts = out.spellDrafts.map((d) => ({ ...d, runes: noRows(d.scheme?.circles) }));
    out.spells = out.spells.map((sp) => ({ ...sp, runes: noRows(sp.circles) }));
  }
  if (magicLocked(locks)) out.spells = [];
  if (tarotLocked(locks)) out.tarot = { cards: [], active: null };
  if (manifestationsLocked(locks)) out.manifestations = [];
  return out;
}

export const fineTuningValuesHidden = (locks) => has(locks, 'fine_tuning_values');

// A chat message as a player gets it. `message.secret` lists the kinds it is about (['spells', 'stances', ...]); when the GM hides
// one of them the message keeps only the roll, what it rolled against and hit or miss (rows marked `keep`), and says `redacted`.
// With the Fine Tuning values hidden, rows marked `secret: 'imbalance'` go (or become their `plain` form).
export function redactMessage(m, locks) {
  let out = m;
  if (fineTuningValuesHidden(locks) && m.type === 'effects' && m.blocks.some((b) => b.rows.some((r) => r.secret === 'imbalance'))) {
    out = { ...out, text: '', blocks: out.blocks.map((b) => ({ ...b, rows: b.rows.flatMap((r) => (r.secret !== 'imbalance' ? [r] : r.plain ? [r.plain] : [])) })) };
  }
  if (!(m.secret ?? []).some((k) => has(locks, `hide:${k}`))) return out;
  if (m.type === 'roll') {
    const r = m.roll;
    return {
      ...out,
      redacted: true,
      roll: { title: '', total: r.total, against: r.against ? { label: r.against.label, targets: r.against.targets.map((x) => ({ name: r.against.secretNames ? '' : x.name, value: x.value })) } : null, flags: r.flags ?? [], natural: r.natural, dice: [r.natural], terms: [], advantage: { net: 0, sources: [] } },
    };
  }
  if (m.type === 'text') return { ...out, redacted: true, key: null, params: null, text: '' };
  if (m.type === 'effects') {
    return {
      ...out,
      redacted: true,
      text: '',
      title: m.secretTitle ?? null,
      blocks: out.blocks.map((b) => {
        const rows = b.rows.filter((r) => r.keep);
        return rows.length === b.rows.length ? b : { ...b, rows, redacted: true };
      }),
    };
  }
  return out;
}
