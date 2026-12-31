import { planAttack } from '../../../../shared/arcane.js';
import { blankEffect } from '../../../../shared/stances.js';
import { planRoll, MAX_MANUAL_LEVELS } from '../../../../shared/roll-plan.js';
import { castCheck, isCasting } from '../../../../shared/manifest.js';
import { isWholeNumber } from '../sheet/fields.jsx';
import { attackRequest } from './attackDraft.js';

// What a drafted attack comes to (shared by the Arcane footer and the Action Builder): the request for the server, the plan (costs,
// damage, AP), the roll it makes and why it cannot be made yet. `ctx` is usePresetContext(s); `info` is useTargets(characterId).
// `release`: the cast (sheet.cast) this draft releases. `casting` in the result: this draft would start to cast its Manifestation.
export function draftPlan({ sheet, draft, ctx, info, t, release = null }) {
  const { catalog, stances } = ctx;
  const stance = draft.stance ? stances.find((x) => x.id === draft.stance) : null;
  const request = { ...attackRequest(draft), ...(release ? { release: true } : {}) };
  // What an action Stance left for the next attack this turn joins this one (shared/stances.js).
  const carry = sheet.nextAttack ? [{ name: sheet.nextAttack.name, effect: { ...blankEffect(), ...sheet.nextAttack.effect } }] : [];
  const plan = planAttack(sheet, catalog, request, [...(stance ? [{ name: stance.name, effect: blankEffect(), cost: stance.cost }] : []), ...carry]);
  const modifierOk = isWholeNumber(draft.modifier) && Math.abs(Number(draft.modifier)) <= 99;
  const manual = plan.ok ? Math.max(-MAX_MANUAL_LEVELS, Math.min(MAX_MANUAL_LEVELS, draft.advantage + plan.advantage)) : draft.advantage;
  // Basic weapons roll the Prime stat; a spell rolls the Magic Mastery.
  const rollKind = plan.ok && plan.weapon.mastery ? { kind: 'mastery', key: plan.weapon.mastery, attack: plan.weapon.mastery } : { kind: 'weapon', key: 'prime', attack: 'weapon' };
  // The roll bonuses and Disadvantage the plan brings (a Stance band, a cost on the attack) are in the preview too.
  const rp = planRoll(sheet, { ...rollKind, advantage: manual, modifier: modifierOk ? Number(draft.modifier) : 0, dice: plan.ok ? plan.dice : [], bonuses: plan.ok ? plan.bonuses : [], levels: [...(plan.ok ? plan.levels : []), ...(release?.short ? [{ label: 'Cast with less AP', levels: -release.short }] : [])], auto: plan.ok ? plan.autoCrit : null });
  const totalMod = rp.ok ? rp.terms.reduce((n, x) => n + x.value, 0) : 0;
  const targets = info?.targets ?? [];

  const manifestation = !release && info?.fighting && request.weapon.kind === 'manifestation' ? sheet.manifestations.find((m) => m.id === request.weapon.manifestationId) : null;
  const check = manifestation ? castCheck(sheet) : null;
  const casting = manifestation ? { turns: manifestation.turns, short: check.ok ? check.short : 0 } : null;

  let blocked = null;
  if (info?.fighting && isCasting(sheet)) blocked = t('Casting a Manifestation: nothing else can be done until it is ready.');
  else if (casting) blocked = check.ok ? null : t(check.error, check.params);
  else if (!plan.ok) blocked = t(plan.error, plan.params);
  else if (!info) blocked = t('Attacks need a Battle map.');
  else if (targets.length === 0) blocked = t('Select a target first (Targets, above Done).');
  else if (info.fighting && sheet.ap.current < plan.ap) blocked = t('Not enough AP: this attack costs {cost} and you have {have}.', { cost: plan.ap, have: sheet.ap.current });
  else if (!modifierOk) blocked = t('The custom modifier must be a whole number from -99 to 99.');
  // What is said under the footer: every reason but "no Battle map" (Done is greyed then, and the line told nothing new).
  const note = blocked && !(plan.ok && !info) ? blocked : null;
  return { stance, request, plan, modifierOk, manual, rp, totalMod, targets, blocked, note, casting, short: release?.short ?? 0 };
}

const signed = (n) => (n > 0 ? `+${n}` : String(n));

// The roll as one short line: "d20 +5 +d4, Advantage 1, 2 AP".
export function rollLine({ plan, rp, totalMod, manual: chosen, casting, short }, t) {
  if (casting) return [t('{n} Turn(s) to cast', { n: casting.turns }), t('all AP'), ...(casting.short ? [t('Disadvantage {n}', { n: casting.short })] : [])].join(', ');
  // The levels chosen by hand plus those paid as a cost.
  const manual = rp.auto ? 0 : chosen + (plan.ok ? (plan.levels ?? []).reduce((n, l) => n + l.levels, 0) : 0) - short;
  return [
    rp.auto ? `${t('Automatic Critical Hit')}: ` : '',
    rp.ok ? `${rp.auto ? '20' : 'd20'} ${signed(totalMod)}` : '',
    plan.ok && plan.dice.length > 0 ? ` ${plan.dice.map((d) => `${d.sign < 0 ? '-' : '+'}d${d.sides}`).join(' ')}` : '',
    manual !== 0 ? `, ${manual > 0 ? t('Advantage {n}', { n: manual }) : t('Disadvantage {n}', { n: -manual })}` : '',
    plan.ok ? `, ${t('{n} AP', { n: plan.ap })}` : '',
  ].join('');
}
