// What statuses forbid or change outside the roll itself (0.2.37, decided with the user; see the README, "Statuses beyond the roll"):
// acting at all, moving, the cost of a Space, how far a character may go, Saves that fail on their own, Doomed's HP, Petrified.
// Pure functions of the sheet's `statuses` ({ key: stacks }) and `statusGroups`, shared by the server (which enforces them) and the page
// (which explains them).
import { T } from './localization.js';

const INCAPACITATING = ['incapacitated', 'paralyzed', 'unconscious', 'petrified', 'fully_stunned'];
// The status that keeps a character from acting at all (no attack, Improvised Action, Basic Action, Stance or move), or null.
export function incapacitatedBy(statuses) {
  const s = statuses ?? {};
  const key = INCAPACITATING.find((k) => s[k]);
  if (key) return key;
  return (s.stunned ?? 0) >= 4 ? 'stunned' : null;
}

// Physical Saves (Physical, Strength and Dexterity) fail with no roll under these (Stunned from 4 stacks).
const AUTO_FAIL = ['paralyzed', 'unconscious', 'petrified', 'fully_stunned'];
export function autoFailPhysicalBy(statuses) {
  const s = statuses ?? {};
  const key = AUTO_FAIL.find((k) => s[k]);
  if (key) return key;
  return (s.stunned ?? 0) >= 4 ? 'stunned' : null;
}
export const isPhysicalSave = (save) => save === 'physical' || save === 'strength' || save === 'dexterity';
// The rolls of a contest that are made with the body: Strength and Dexterity, their Saves and the skills that scale from them. Somebody whose
// Physical Saves fail on their own cannot defend with them (0.2.61, decided).
const PHYSICAL_SKILLS = ['weight_manipulation', 'stamina', 'body_movement', 'speed', 'fine_motor_skills', 'concealment'];
export const isPhysicalRoll = ({ kind, key }) => (kind === 'save' ? isPhysicalSave(key) : kind === 'attribute' ? ['strength', 'dexterity'].includes(key) : PHYSICAL_SKILLS.includes(key));

// The status that keeps a character in place (on its own turn), or null.
const ROOTED = ['immobilized', 'grappled', 'restrained'];
export function rootedBy(statuses) {
  const s = statuses ?? {};
  return incapacitatedBy(s) ?? ROOTED.find((k) => s[k]) ?? null;
}

// Terrified: on its turn only Move (to flee) or Dodge.
export const TERRIFIED_ACTIONS = ['move', 'dodge'];

// What each Space costs on top of its usual cost: Slowed X (+X), Prone (+1), Blinded (+1 unless the GM marked it Guided).
// -> { extra, reasons: [{ t, c }] }
export function extraPerSpace(statuses, groups = []) {
  const s = activeStatuses(statuses);
  const reasons = [];
  let extra = 0;
  if (s.slowed) {
    extra += s.slowed;
    reasons.push({ t: `Slowed ${s.slowed}`, c: 'status' });
  }
  if (s.prone) {
    extra += 1;
    reasons.push({ t: 'Prone', c: 'status' });
  }
  if (s.blinded && !(groups ?? []).some((g) => g.key === 'blinded' && g.guided)) {
    extra += 1;
    reasons.push({ t: 'Blinded', c: 'status' });
  }
  return { extra, reasons };
}

// Standing up from Prone costs this much Movement.
export const STAND_COST = 2;

// Exhaustion X: Movement -X and every Save DC the character sets -X; at 6 stacks the character dies.
export const exhaustionOf = (statuses) => statuses?.exhaustion ?? 0;
export const EXHAUSTION_DEATH = 6;

// Stunned X and Surprised (2) lower the AP a character has and its maximum while they last (0.2.61, decided; server/sheet.js updateSheet
// takes it off and gives it back).
export const apPenalty = (statuses) => {
  const s = activeStatuses(statuses);
  return (s.stunned ?? 0) + (s.surprised ? 2 : 0);
};

// Doomed X: current and maximum HP -X (the current HP is lost for good, 0.2.61), and each healing received is X less.
export const doomedOf = (statuses) => statuses?.doomed ?? 0;

// Petrified: Bludgeoning hurts double, every other type half; it takes no new statuses; its other statuses do nothing while it lasts.
export const isPetrified = (statuses) => !!statuses?.petrified;
// The statuses that still count: under Petrified only Petrified itself.
export const activeStatuses = (statuses) => (isPetrified(statuses) ? { petrified: 1 } : (statuses ?? {}));

// The groups that remember where a character may not go: Tethered (a token or a square, and a distance), Frightened (not closer to its
// source), Terrified (only farther from its source). -> [{ kind, tether?, by? }]
export function moveLimits(groups = []) {
  const out = [];
  for (const g of groups ?? []) {
    if (g.key === 'tethered' && g.tether) out.push({ kind: 'tethered', tether: g.tether });
    if ((g.key === 'frightened' || g.key === 'terrified') && Number.isInteger(g.by)) out.push({ kind: g.key, by: g.by });
  }
  return out;
}

// The reason a step is refused, as a text to translate, or null. `dist(a, b)` measures Spaces between two places
// ({ col, row, size }); `from` and `to` are where the token stands before and after; `places` finds a character's token
// (by id) or null; a tether point is { col, row } or { tokenId }.
export function refusedStep(limits, { from, to, dist, placeOf }) {
  for (const l of limits) {
    if (l.kind === 'tethered') {
      const anchor = l.tether.tokenId != null ? placeOf({ tokenId: l.tether.tokenId }) : { col: l.tether.col, row: l.tether.row, size: 1 };
      if (anchor && dist(anchor, to) > l.tether.distance && dist(anchor, to) > dist(anchor, from)) {
        return { key: T('Tethered: it cannot go farther than {n} Spaces from its tether.'), params: { n: l.tether.distance } };
      }
    }
    if (l.kind === 'frightened' || l.kind === 'terrified') {
      const source = placeOf({ characterId: l.by });
      if (!source) continue;
      const before = dist(source, from);
      const after = dist(source, to);
      if (l.kind === 'frightened' && after < before) return { key: T('Frightened: it cannot move closer to what frightens it.') };
      if (l.kind === 'terrified' && after <= before) return { key: T('Terrified: it can only move away from what terrifies it.') };
    }
  }
  return null;
}

// The names of the statuses, for messages.
export const STATUS_NAMES = {
  incapacitated: T('Incapacitated'), paralyzed: T('Paralyzed'), unconscious: T('Unconscious'), petrified: T('Petrified'),
  fully_stunned: T('Fully Stunned'), stunned: T('Stunned'), immobilized: T('Immobilized'), grappled: T('Grappled'), restrained: T('Restrained'),
};

// A healing of `amount` received by a character (0.2.37): Doomed X takes X off. -> the HP it really heals
export const healAfterDoom = (statuses, amount) => Math.max(0, amount - doomedOf(statuses));
// After any healing (more than 0 HP): Bleeding ends. Mutates the sheet copy `next` (its statuses and groups).
export function healEndsBleeding(next, gain) {
  if (!(gain > 0) || !next.statuses?.bleeding) return false;
  next.statusGroups = (next.statusGroups ?? []).filter((g) => g.key !== 'bleeding');
  next.statuses = { ...next.statuses };
  delete next.statuses.bleeding;
  return true;
}

// Flanking (0.2.37, decided: PCs against NPCs): a target is flanked by an attacker when the attacker and another character of its side,
// both within 1 Space of the target, stand on opposite sides of it (the angle between them, seen from the target, is at least 135
// degrees). `dist(a, b)` measures Spaces; tokens are { col, row, size }.
export function flanks(attacker, target, allies, dist) {
  if (dist(attacker, target) > 1) return false;
  const centre = (t) => ({ x: t.col + (t.size ?? 1) / 2, y: t.row + (t.size ?? 1) / 2 });
  const c = centre(target);
  const a = centre(attacker);
  const va = { x: a.x - c.x, y: a.y - c.y };
  for (const ally of allies) {
    if (dist(ally, target) > 1) continue;
    const b = centre(ally);
    const vb = { x: b.x - c.x, y: b.y - c.y };
    const len = Math.hypot(va.x, va.y) * Math.hypot(vb.x, vb.y);
    if (len > 0 && (va.x * vb.x + va.y * vb.y) / len <= -0.7) return true;
  }
  return false;
}
