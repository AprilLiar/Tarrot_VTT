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
  const s = statuses ?? {};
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

// Doomed X: current and maximum HP -X, and each healing received is X less.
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
