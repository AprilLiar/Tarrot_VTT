import * as sheets from './sheet.js';
import * as arcane from './arcane.js';
import * as stances from './stances.js';
import * as actions from './basicActions.js';
import { AppError } from './errors.js';
import { requireCanAct } from './statusGate.js';
import { line as chatLine } from './i18n.js';
import { T } from '../shared/localization.js';
import { planAttack, enhancementCatalog } from '../shared/arcane.js';
import { blankEffect } from '../shared/stances.js';
import { apCost, oneAtATime } from './fights.js';

// Stored (readied) actions (0.2.40, decided with the user; see the README, "Stored actions"): on its turn a character prepares an
// attack, an Improvised Action, a Basic Action or an action Stance with a trigger text, and its AP is paid at once. It is released
// later (at whoever is targeted then; its own event with `fromStore: true`, which pays no AP again) or cancelled; one at a time (a new
// one replaces the old); unused, it ends at the start of the character's next turn. The AP is never refunded.

// The AP an action costs, as it would be paid when done now.
async function costOf(db, sheet, kind, request) {
  if (kind === 'attack') {
    if (request.weapon?.kind === 'manifestation') throw new AppError('bad_value', 'A Manifestation is cast, not stored.');
    const stance = request.stance == null ? null : await stances.getStance(db, request.stance);
    const carry = sheet.nextAttack ? [{ name: sheet.nextAttack.name, effect: { ...blankEffect(), ...sheet.nextAttack.effect } }] : [];
    const plan = planAttack(sheet, enhancementCatalog(await arcane.listGlobal(db), sheet), { weapon: request.weapon, enhancements: request.enhancements }, [...(stance ? [{ name: stance.name, effect: blankEffect(), cost: stance.cost }] : []), ...carry]);
    if (!plan.ok) throw new AppError('bad_value', plan.error, plan.params);
    return plan.ap;
  }
  if (kind === 'improvised') {
    if (request.ap !== 1 && request.ap !== 2) throw new AppError('bad_value', 'An Improvised Action costs 1 or 2 AP.');
    return request.ap;
  }
  if (kind === 'basic') {
    const action = (await actions.listActions(db)).find((a) => a.id === request.actionId);
    if (!action) throw new AppError('not_found', 'That Basic Action no longer exists.');
    return action.ap;
  }
  const stance = await stances.getStance(db, request.stanceId);
  if (!stance || stance.kind !== 'action') throw new AppError('not_found', 'That Stance no longer exists.');
  return stance.cost.ap;
}

export function registerStoredHandlers({ db, on, requireControl, emitSheet, shared }) {
  const acting = oneAtATime(shared);
  const say = (key, params) => {
    const message = shared.chat.add({ type: 'text', author: { role: 'gm', name: T('Stored action') }, ...chatLine({ key, params }) });
    shared.chat.send(message);
  };

  // p: { characterId, kind, request, name, trigger }. Pays the AP now and keeps the action on the sheet.
  on('stored:set', { needsIdentity: true }, acting(async (p) => {
    const c = await requireControl(p.characterId);
    const sheet = await sheets.getSheet(db, c.id);
    requireCanAct(c.name, sheet, { basicId: p.kind === 'basic' ? String(p.request?.actionId ?? '').replace(/^default:/, '') : null });
    if (!p.request || typeof p.request !== 'object') throw new AppError('bad_value', 'Nothing to store.');
    const ap = apCost(shared, c.id, await costOf(db, sheet, p.kind, p.request));
    if (sheet.ap.current < ap) throw new AppError('no_ap', 'Not enough AP: this action costs {cost} and you have {have}.', { cost: ap, have: sheet.ap.current });
    const request = { ...p.request, characterId: c.id };
    delete request.fromStore;
    const saved = await sheets.updateSheet(db, c.id, (s) => {
      const next = structuredClone(s);
      next.ap.current = Math.max(0, next.ap.current - ap);
      next.stored = { kind: p.kind, request, name: String(p.name ?? '').slice(0, 200), trigger: String(p.trigger ?? '').slice(0, 300), ap };
      return sheets.normalizeSheet(next);
    });
    emitSheet(c.id, saved);
    say(T('{name} stores {action} ({ap} AP): {trigger}'), { name: c.name, action: saved.stored.name, ap, trigger: saved.stored.trigger || '-' });
    return { sheet: saved };
  }));

  on('stored:cancel', { needsIdentity: true }, async (p) => {
    const c = await requireControl(p.characterId);
    const saved = await sheets.updateSheet(db, c.id, (s) => sheets.normalizeSheet({ ...s, stored: null }));
    emitSheet(c.id, saved);
    return { sheet: saved };
  });
}

// For an action's own event: is this the release of the character's stored action of `kind`? Throws when `fromStore` is asked for
// and nothing of that kind is stored. -> true (then no AP is checked or paid) or false
export function releasing(sheet, kind, p) {
  if (p?.fromStore !== true) return false;
  if (sheet.stored?.kind !== kind) throw new AppError('bad_value', 'There is no stored action to release.');
  return true;
}
// The stored action is used up (after its release went through).
export async function clearStored(db, characterId, emitSheet) {
  const saved = await sheets.updateSheet(db, characterId, (s) => sheets.normalizeSheet({ ...s, stored: null }));
  emitSheet(characterId, saved);
}
