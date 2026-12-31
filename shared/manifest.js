import { T } from './localization.js';
import { normalizeEffect } from './spells.js';
import * as D from './rules-data.js';
import { incapacitatedBy } from './status-rules.js';

// Tarot Cards and Manifestations of a character. Only the GM creates them; a player reads them and swaps the
// active card.
export const MAX_CARDS = 100;
export const MAX_MANIFESTATIONS = 100;

const text = (v, max) => (typeof v === 'string' ? v.slice(0, max) : '');

export function normalizeCard(raw, id) {
  const r = raw && typeof raw === 'object' ? raw : {};
  return {
    id: typeof r.id === 'string' && r.id ? r.id : id,
    name: text(r.name, D.NAME_MAX).trim() || 'Card',
    description: text(r.description, D.TEXT_MAX),
    // The GM can hide the card from every player but its owner: the others are told only that the character has an unknown card.
    hidden: r.hidden === true,
  };
}

// The card a character has selected, or null.
export const selectedCard = (tarot) => tarot?.cards?.find((c) => c.id === tarot.active) ?? null;

// Whether a stored sheet (JSON text) has a card selected: the gold star beside the character's name on the maps.
export function hasSelectedCard(sheetJson) {
  try {
    return selectedCard(JSON.parse(sheetJson ?? '{}').tarot) != null;
  } catch {
    return false;
  }
}

// { cards: [{ id, name, description }], active: cardId | null }
export function normalizeTarot(raw, newId) {
  const r = raw && typeof raw === 'object' ? raw : {};
  const cards = (Array.isArray(r.cards) ? r.cards : []).slice(0, MAX_CARDS).map((c) => normalizeCard(c, newId()));
  return { cards, active: cards.some((c) => c.id === r.active) ? r.active : null };
}

// A Manifestation is a gift of a god: text, the Turns it takes to cast, and what it does: a Weapon (with no AP cost of its own).
export const MAX_TURNS = 10;
const turnsOf = (v, min = 1) => (Number.isInteger(v) ? Math.max(min, Math.min(MAX_TURNS, v)) : min);
export function normalizeManifestation(raw, id) {
  const r = raw && typeof raw === 'object' ? raw : {};
  const mid = typeof r.id === 'string' && r.id ? r.id : id;
  return {
    id: mid,
    name: text(r.name, D.NAME_MAX).trim() || 'Manifestation',
    description: text(r.description, D.TEXT_MAX),
    turns: turnsOf(r.turns),
    effect: { kind: 'weapon', weapon: { ...normalizeEffect({ ...r.effect, kind: 'weapon' }, mid).weapon, ap: 0 } },
  };
}
// Manifestations that were Enhancements are gone since 0.2.63 (decided): only the ones that are Weapons are kept.
export const normalizeManifestations = (raw, newId) =>
  (Array.isArray(raw) ? raw : [])
    .filter((m) => m?.effect?.kind !== 'enhancement')
    .slice(0, MAX_MANIFESTATIONS)
    .map((m) => normalizeManifestation(m, newId()));

// ---- Casting (0.2.63; see the README, "Casting a Manifestation", and server/casting.js) ----------------------

// The AP one Turn of casting takes: all of it, 4 for a regular character and 2 for a Minion. Up to 2 less will do (never less than 1 AP
// left), and each AP missing is a level of Disadvantage on the roll at the release. -> { ok, short } or { ok: false, error, params }
export const CAST_SHORT_MAX = 2;
export const castNeed = (sheet) => (sheet.ap.minion ? 2 : 4);
export function castTurn(sheet) {
  const need = castNeed(sheet);
  const have = sheet.ap.current;
  const short = Math.max(0, need - have);
  if (have < 1 || short > CAST_SHORT_MAX) return { ok: false, error: T('Not enough AP: casting takes {need} AP, at least {least}, and you have {have}.'), params: { need, least: Math.max(1, need - CAST_SHORT_MAX), have } };
  return { ok: true, short };
}
// Whether a character could start to cast now.
export function castCheck(sheet) {
  if (sheet.cast) return { ok: false, error: sheet.cast.ready ? T('Release the Manifestation that is ready first.') : T('A Manifestation is already being cast.') };
  if (sheet.statuses?.dazed) return { ok: false, error: T('A Dazed character cannot cast a Manifestation.') };
  return castTurn(sheet);
}

// The status that breaks a cast: Dazed, and any that keeps its character from acting (Unconscious among them), or null.
export const castBrokenBy = (statuses) => (statuses?.dazed ? 'dazed' : incapacitatedBy(statuses));

// What a character is casting: { id, name, turns, done, short, ready }, or null. `done`: Turns paid for; `short`: the AP missing so far, all
// Turns together; `ready`: it can be released (only during the turn after its last one).
export function normalizeCast(raw, manifestations, statuses) {
  const m = raw && typeof raw === 'object' ? manifestations.find((x) => x.id === raw.id) : null;
  if (!m || castBrokenBy(statuses)) return null;
  const turns = turnsOf(raw.turns);
  return { id: m.id, name: m.name, turns, done: Math.min(turns, turnsOf(raw.done)), short: Math.max(0, Math.min(CAST_SHORT_MAX * MAX_TURNS, Number.isInteger(raw.short) ? raw.short : 0)), ready: raw.ready === true };
}
// Busy casting: no action and no Reaction (a ready one leaves its character free to act).
export const isCasting = (sheet) => !!sheet.cast && !sheet.cast.ready;
