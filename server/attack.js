import * as D from '../shared/rules-data.js';
import { under } from './tape.js';
import { takeDamage, gainTemp } from '../shared/hp.js';
import { addHelpDie } from '../shared/help.js';
import { computeTarget, applyResistance, hitParam, DAMAGE_KINDS, DEFAULT_CRIT } from '../shared/damage.js';
import { joinMsgs } from '../shared/localization.js';
import { normalizeApply, autoDc } from '../shared/statuses.js';
import { effectiveDefence, effectiveResistances, againstMods, combatMods, hpOf, onAttack, grantDuration } from '../shared/effects.js';
import { HANDS, PARTS, PART_LABELS, bodyDice, partArmor, recordDamage } from '../shared/body.js';
import { canWound } from './wounds.js';
import { meleeCritsOn } from '../shared/status-effects.js';
import { usedUp } from './effectRuntime.js';
import { healAfterDoom, healEndsBleeding } from '../shared/status-rules.js';
import { tokenDistance } from '../shared/arcane.js';
import { castImbalance, backlashDamage, extraOxidization, spellBalance } from '../shared/fineTuning.js';
import { immuneRow, putStatus, statusMsg } from './saves.js';
import { randomUUID } from 'node:crypto';
import * as effectRuntime from './effectRuntime.js';
import * as battle from './battle.js';
import * as sheets from './sheet.js';
import { buildRoll } from './rolls.js';
import { giveRestores } from './restore.js';
import { AppError } from './errors.js';
import { STABILIZATION_START, STABILIZATION_STEP, TATTOO_STATUS, usable } from '../shared/spells.js';

// Attacks. A player (or the GM, for an NPC) drafts a weapon and Enhancements in the Arcane tab and rolls; the attack is applied at once
// (0.2.60; before, the GM confirmed each one). Its chat card can be taken back, or its numbers (roll, base damage, damage type, AP,
// statuses, where it hits) changed by the GM afterwards (server/retro.js).
// Applying works the damage out per target through that target's resistances and updates the sheets.

export const MAX_TARGETS = 30;
// A temporary NPC has no sheet, so no Defence: it gets a fixed one.
export const TEMP_NPC_DEFENCE = 10;
const int = (v, min, max, what) => {
  if (!Number.isInteger(v) || v < min || v > max) throw new AppError('bad_value', '{what} must be a whole number from {min} to {max}.', { what: { t: what }, min, max });
  return v;
};

// The numbers the card needs about a target token: its name, Defences, resistances and HP. `part` is the body part the attack lands on:
// that part's armor joins the Defence of each kind, and the Effects of equipped items that count on attacks (to it) join the rest.
// `melee` (true, false or null): what the attack is, for the target's Prone (shared/status-effects.js). `sheetOf(characterId, sheet)`: the
// sheet to look at instead of the stored one (without what a card did to it).
export async function targetInfo(db, tokenId, part = null, { melee = null, sheetOf = null } = {}) {
  const token = await battle.getToken(db, tokenId);
  const base = { tokenId: token.id, name: token.name, ownerKind: token.ownerKind, ownerId: token.ownerId, hidden: token.hidden };
  if (token.ownerKind !== 'character') return { ...base, sheet: false, part: null, armor: null, defence: { physical: TEMP_NPC_DEFENCE, mental: TEMP_NPC_DEFENCE } };
  const stored = await sheets.getSheet(db, token.ownerId);
  const sheet = sheetOf ? sheetOf(token.ownerId, stored) : stored;
  const hit = PARTS.includes(part) ? part : null;
  const view = onAttack(sheet, hit);
  const own = effectiveDefence(view);
  const armor = hit ? { physical: partArmor(sheet, hit, 'physical'), mental: partArmor(sheet, hit, 'mental') } : { physical: 0, mental: 0 };
  // Defences and resistances as the target's running Effects make them; `against` is what its Effects add to attacks against it.
  return {
    ...base,
    sheet: true,
    part: hit,
    armor,
    baseDefence: own,
    defence: { physical: Math.max(0, own.physical + armor.physical), mental: Math.max(0, own.mental + armor.mental) },
    resistances: effectiveResistances(view),
    hp: sheet.hp,
    against: againstMods(view, { melee }),
    statuses: sheet.statuses,
    statusGroups: sheet.statusGroups,
  };
}

// Where each target is hit, from the GM's card (`input`) or as rolled: [{ tokenId, part, called }]. A called shot has no bonus; a
// called shot has -2, so a target switched between the two moves its total by 2 against the roll as it was made (`generic`).
export function cleanHits(pending, input) {
  const sent = Array.isArray(input) ? input : [];
  return (pending.targets ?? []).map((tokenId) => {
    const was = (pending.hits ?? []).find((h) => h.tokenId === tokenId) ?? { tokenId, part: null, called: false };
    const h = sent.find((x) => x?.tokenId === tokenId);
    if (!h) return was;
    return { tokenId, part: was.part == null ? null : PARTS.includes(h.part) ? h.part : was.part, called: was.part != null && h.called === true };
  });
}

// Checks and cleans what the GM sends from the card: only the total, the base damage, the damage type,
// the AP cost and the statuses. Everything else comes from the roll itself and from the targets the
// player selected (`targets` here are worked out by the caller, with each target's Defence).
export function cleanApply(pending, input, targets, hits = []) {
  const i = input ?? {};
  if (!DAMAGE_KINDS.includes(i.kind)) throw new AppError('bad_value', 'Choose a damage type.');
  if (!targets.length) throw new AppError('no_target', 'None of the targets is on the map any more.');
  const statuses = (Array.isArray(i.statuses) ? i.statuses : []).map((s) => {
    const apply = normalizeApply(s);
    if (!apply) throw new AppError('bad_value', 'Unknown status.');
    return { ...apply, name: D.STATUSES.find((x) => x.key === apply.key).name, stackable: D.STATUSES.find((x) => x.key === apply.key).stackable };
  });
  const natural = pending.roll.natural;
  return {
    total: int(i.total ?? pending.roll.total, -999, 999, 'Attack total'),
    natural,
    // An Automatic Critical Hit is one whatever the attacker's Effects make of the threshold.
    critThreshold: Math.min(pending.critThreshold ?? DEFAULT_CRIT, pending.roll.auto ? DEFAULT_CRIT : Infinity),
    base: int(i.base, 0, 999, 'Base damage'),
    kind: i.kind,
    ap: int(i.ap ?? pending.ap, 0, 20, 'AP cost'),
    exposed: natural === 1, // a natural 1 exposes the attacker
    // and always misses, unless the GM set another total on the card
    fumble: natural === 1 && !pending.roll.shifted,
    statuses,
    targets: targets.map((t) => {
      const hit = hits.find((h) => h.tokenId === t.tokenId) ?? { part: t.part ?? null, called: false };
      const shift = (hit.called ? -2 : 0) - (pending.generic ? 0 : -2);
      return { tokenId: t.tokenId, defenceKind: pending.defenceKind, defence: t.defence[pending.defenceKind], armor: t.armor?.[pending.defenceKind] ?? 0, override: null, part: t.part ?? null, called: !!hit.called, shift };
    }),
  };
}

const capitalise = (t) => t.charAt(0).toUpperCase() + t.slice(1);

// Keywords of the chat cards: a parameter carries its category so the card can colour it (see renderParts).
const kw = (text, c) => ({ t: text, c });
const num = (v, c) => ({ v, c });

// Gives a character what an Improvised Action grants: a Help Die and/or Temp HP (`benefits` = { help: { sides },
// temp: { value } }). Temp HP does not stack and a full Help Die track keeps only the better dice (shared/help.js).
// The change is noted in the journal. -> rows (chat messages { key, params })
export async function grantBenefits(db, journal, characterId, name, benefits, emitSheet) {
  const rows = [];
  const sheet = await journal.update(db, characterId, (s) => {
    const next = structuredClone(s);
    if (benefits.help) {
      const r = addHelpDie(next.helpDice, benefits.help.sides);
      next.helpDice = r.dice;
      const sides = num(benefits.help.sides, 'help');
      if (r.outcome === 'added') rows.push({ key: '{label}: a d{sides} joins the track.', params: { label: { t: 'Help Die', c: 'help' }, sides } });
      else if (r.outcome === 'replaced') rows.push({ key: '{label}: a d{sides} in place of a d{old}.', params: { label: { t: 'Help Die', c: 'help' }, sides, old: num(r.replaced, 'help') } });
      else rows.push({ key: '{label}: the track is full, the new d{sides} is lost.', params: { label: { t: 'Help Die', c: 'help' }, sides } });
    }
    if (benefits.temp) {
      const had = next.hp.temp ?? 0;
      next.hp.temp = gainTemp(had, benefits.temp.value);
      if (next.hp.temp > had) rows.push({ key: '{label}: {n}.', params: { label: { t: 'Temp HP', c: 'temp' }, n: num(next.hp.temp, 'temp') } });
      else rows.push({ key: '{label}: already {have}, the new {n} does not stack.', params: { label: { t: 'Temp HP', c: 'temp' }, have: num(had, 'temp'), n: benefits.temp.value } });
    }
    return sheets.normalizeSheet(next);
  });
  emitSheet(characterId, sheet);
  return rows;
}

// Applies an attack. `emitSheet(characterId, sheet, how)` tells the sheets' viewers (`how`: see dollFx in fx.js); `journal` notes every change so the
// card can be reverted. -> { blocks, rolls }: what happened to each character as blocks of rows (the card shows them
// in the chat), and the durability rolls to post as roll cards.
// `gridOff`: the scene has no squares (distances are straight lines). `pending.spends` = { own: [effect ids], targets: { tokenId: [ids] } }:
// the Effects with Uses the roll took one from. They, and the targets' Applies Once Effects, count for this attack and are used up with it.
export async function applyAttack(db, pending, clean, { emitSheet, journal, saves, outcome = null, gridOff = false }) {
  const blocks = [];
  const rolls = []; // [{ roll, name, characterId }]: the rolls to post as roll cards
  const attackerName = pending.characterName;
  const attackerSheet = pending.characterId != null ? await sheets.getSheet(db, pending.characterId) : null;
  const sourceName = `${attackerName} (${pending.weaponName})`;
  let attackerToken = null;
  try {
    attackerToken = pending.attackerTokenId != null ? await battle.getToken(db, pending.attackerTokenId) : null;
  } catch {
    // The attacker's token has left the map.
  }

  for (const t of clean.targets) {
    const token = await battle.getToken(db, t.tokenId);
    let hp = null;
    let result;
    let wound = null;
    let lost = 0;
    const granted = [];
    const isChar = token.ownerKind === 'character';
    const total = clean.total + (t.shift ?? 0);
    // A melee hit from within 1 Space on a Paralyzed or Unconscious character is a Critical Hit (shared/status-effects.js).
    let autoCrit = false;
    if (isChar && pending.melee && attackerToken) {
      const targetSheet = await sheets.getSheet(db, token.ownerId);
      autoCrit = meleeCritsOn(targetSheet.statuses) && tokenDistance(attackerToken, token, gridOff) <= 1;
    }
    const work = (resistance, taken = 0) =>
      computeTarget({ total, natural: clean.natural, critThreshold: clean.critThreshold, fumble: clean.fumble, defence: t.defence, base: clean.base, kind: clean.kind, resistance, taken, override: t.override, autoCrit });

    if (isChar) {
      const sheet = await journal.update(db, token.ownerId, (s) => {
        const view = onAttack(s, t.part);
        result = work(effectiveResistances(view)[clean.kind], combatMods(view).damageTaken);
        let next = structuredClone(s);
        if (result.hit) {
          const before = next.hp.current;
          const out = takeDamage(hpOf(next), result.damage, healAfterDoom(next.statuses, result.heal));
          next.hp.current = out.current;
          next.hp.temp = out.temp;
          healEndsBleeding(next, next.hp.current - before); // a Consumption heal ends Bleeding
          // The HP it took lands on the hit part as plain damage; a Heavy Hit or better then asks for a Save against a wound (below).
          lost = Math.max(0, before - next.hp.current);
          if (lost > 0) recordDamage(next, t.part, lost);
          if (lost > 0 && t.part && canWound(result)) wound = { damage: lost };
          hp = { before, after: next.hp.current, absorbed: out.absorbed };
          // The equipped items' Effects that count on this attack give what they start with (statuses, Temp HP), on every hit.
          for (const e of view.effects.filter((x) => x.item && s.effects.some((y) => y.id === x.id && y.item?.trigger !== 'constant'))) {
            for (const p of e.parts.filter((x) => x.type === 'grant')) {
              for (const g of p.statuses) {
                const apply = { key: g.key, stacks: g.stacks, duration: grantDuration(e) };
                if (immuneRow(next, g.key)) continue;
                next = putStatus(next, apply, 10);
                granted.push(statusMsg(apply));
              }
              if (p.temp > (next.hp.temp ?? 0)) next.hp.temp = p.temp;
            }
          }
        }
        // Its Effects have counted for this attack: uses go, Applies Once ones (and the Exposed of a natural 1) end.
        return sheets.normalizeSheet(usedUp(next, { uses: pending.spends?.targets?.[t.tokenId], attackerId: pending.characterId ?? null, before: s }));
      });
      emitSheet(token.ownerId, sheet, { kind: clean.kind, hits: [{ part: t.part, kind: clean.kind, severity: result.critical ? 'critical' : result.severity === 'hit' ? 'regular' : result.severity, amount: lost }] });
    } else {
      result = work(null);
    }
    outcome?.(t.tokenId, result);

    // One row per fact, so each reader gets them in their own language.
    const rows = [
      {
        // `keep`: the one row a player still sees when the GM hides what made the attack (shared/locks.js redactMessage).
        key: '{total} vs {defence} {value}: {result}.',
        keep: true,
        params: {
          total: num(total, 'num'),
          defence: { t: `${capitalise(t.defenceKind)} Defence` },
          value: num(t.defence, 'num'),
          result: { ...hitParam(result), c: result.critical ? 'crit' : result.hit ? 'hit' : 'miss' },
        },
      },
    ];
    if (autoCrit && result.hit) rows.push({ key: 'A melee hit on a helpless target: a Critical Hit.' });
    if (t.part) {
      rows.push({ key: t.called ? 'Called shot to the {part}.' : 'Generic attack: lands on the {part}.', params: { part: { t: PART_LABELS[t.part], c: 'num' } } });
      if (t.armor) rows.push({ key: 'Armor on the {part}: {n} (in the Defence).', params: { part: { t: PART_LABELS[t.part] }, n: num(t.armor > 0 ? `+${t.armor}` : t.armor, 'num') } });
    }
    if (result.hit) {
      const formula = result.bonus ? `${clean.base} + ${result.bonus} = ${result.raw}` : `${clean.base} = ${result.raw}`;
      const kind = clean.kind === 'true' ? { t: 'True', c: 'damage' } : kw(capitalise(clean.kind), 'damage');
      rows.push({ key: '{label}: {formula} {kind}.', params: { label: { t: 'Damage', c: 'damage' }, formula: num(formula, 'damage'), kind } });
      if (result.steps.length) rows.push({ key: 'After resistances: {steps}.', params: { steps: { ...joinMsgs(result.steps), c: 'resist' } } });
      if (result.overridden) rows.push({ key: 'Set by the GM to {n}.', params: { n: num(result.damage, 'num') } });
      rows.push(
        result.heal
          ? { key: '{label} {n}.', params: { label: { t: 'Heals', c: 'heal' }, n: num(result.heal, 'heal') } }
          : { key: '{n} damage.', params: { n: num(result.damage, 'damage') } },
      );
      if (hp?.absorbed) rows.push({ key: '{label} absorbs {n}.', params: { label: { t: 'Temp HP', c: 'temp' }, n: num(hp.absorbed, 'temp') } });
      if (hp) rows.push({ key: '{label} {from} to {to}.', params: { label: { t: 'HP', c: 'hp' }, from: num(hp.before, 'hp'), to: num(hp.after, 'hp') } });
      // The Save against a wound: a non-player character rolls now, a player is asked (see server/saves.js).
      if (wound) {
        const out = await under(`hit:${t.tokenId}`, () => saves.beginWound(journal, { characterId: token.ownerId, name: token.name, part: t.part, kind: clean.kind, damage: wound.damage, result: { severity: result.severity, critical: result.critical, hit: true }, source: sourceName }));
        rows.push(...out.rows);
        for (const r of out.rolls) rolls.push({ ...r, characterId: token.ownerId });
      }
      if (isChar && t.part === 'head' && lost > 0) {
        const out = await under(`hit:${t.tokenId}`, () => saves.focus(journal, { characterId: token.ownerId, name: token.name, lost, source: sourceName }));
        rows.push(...out.rows);
        for (const r of out.rolls) rolls.push({ ...r, characterId: token.ownerId });
      }
      if (granted.length) rows.push({ key: '{label} {list}.', params: { label: { t: 'Adds', c: 'status' }, list: joinMsgs(granted) } });
      else if (!isChar) rows.push({ key: '(temporary NPC: no sheet, apply by hand)' });
      // The statuses: each lands at once, or after the Save its status asks for (see server/saves.js).
      if (isChar) {
        for (const st of clean.statuses) {
          const dc = st.dc === 'auto' ? (attackerSheet ? autoDc(attackerSheet) : 10) : st.dc;
          const out = await under(`hit:${t.tokenId}`, () => saves.begin(journal, { characterId: token.ownerId, name: token.name, apply: { ...st, ...(t.part ? { part: t.part } : {}), by: pending.characterId ?? null }, dc, source: sourceName }));
          rows.push(...out.rows);
          for (const r of out.rolls) rolls.push({ ...r, characterId: token.ownerId });
        }
      }
    }
    blocks.push({ name: token.name, rows, tokenId: t.tokenId });
  }

  // The Effects the attack puts on somebody (a weapon's, an Enhancement's, a Stance band's, an Improvised Action's): on the targets or
  // on the attacker, whether or not the attack hit.
  const selfRows = [];
  for (const g of pending.effectGrants ?? []) {
    if (g.to === 'self') {
      if (pending.characterId == null) continue;
      const out = await effectRuntime.giveEffect(db, journal, pending.characterId, g.def, attackerName, emitSheet);
      selfRows.push(...out.rows);
      continue;
    }
    for (const t of clean.targets) {
      const token = await battle.getToken(db, t.tokenId);
      if (token.ownerKind !== 'character') continue;
      const out = await effectRuntime.giveEffect(db, journal, token.ownerId, g.def, attackerName, emitSheet, pending.characterId);
      blocks.find((b) => b.tokenId === t.tokenId).rows.push(...out.rows);
    }
  }

  // Heal and Temp HP from the weapon, the Enhancements or a Stance band (shared/restore.js): on the targets or the attacker, hit or not.
  if ((pending.restores ?? []).length && pending.characterId != null) {
    const chars = [];
    for (const t of clean.targets) {
      const token = await battle.getToken(db, t.tokenId);
      if (token.ownerKind === 'character') chars.push({ id: token.ownerId, name: token.name, tokenId: t.tokenId });
    }
    const out = await giveRestores(db, journal, { list: pending.restores, user: { id: pending.characterId, name: attackerName }, targets: chars, emitSheet });
    for (const r of out.rolls) rolls.push(r);
    for (const [id, list] of out.rows) {
      const c = chars.find((x) => x.id === id);
      if (c) blocks.find((b) => b.tokenId === c.tokenId)?.rows.push(...list);
      else selfRows.push(...list);
    }
  }

  // What an Improvised Action also grants (a Help Die, Temp HP): to every target, hit or not.
  const gains = pending.spontaneous;
  if (gains && (gains.help || gains.temp)) {
    for (const t of clean.targets) {
      const token = await battle.getToken(db, t.tokenId);
      if (token.ownerKind !== 'character') continue;
      const block = blocks.find((b) => b.tokenId === t.tokenId);
      block.rows.push(...(await grantBenefits(db, journal, token.ownerId, token.name, gains, emitSheet)));
    }
  }

  // The attacker pays: AP, the Enhancements' costs (damage, statuses, item uses), and on a natural 1 gains Exposed.
  const own = { name: attackerName, rows: [], tokenId: attackerToken?.id ?? null };
  const costs = pending.costs ?? { damage: [], statuses: [], items: [] };
  const pays = clean.ap > 0 || clean.exposed || pending.spends?.own?.length || costs.damage.length || costs.statuses.length || costs.items.length;
  if (pending.characterId != null && pays) {
    const sheet = await journal.update(db, pending.characterId, (s) => {
      const next = structuredClone(s);
      next.ap.current = Math.max(0, next.ap.current - clean.ap);
      // A natural 1 exposes the attacker: one stack of Exposed that ends after the first attack roll against them (`once`).
      if (clean.exposed && !immuneRow(next, 'exposed')) {
        next.statuses = { ...next.statuses, exposed: (next.statuses?.exposed ?? 0) + 1 };
        next.statusGroups = [...(next.statusGroups ?? []), { id: randomUUID(), key: 'exposed', stacks: 1, duration: 'long', once: true }];
      }
      for (const d of costs.damage) {
        const res = d.kind === 'true' ? { damage: d.amount, heal: 0 } : applyResistance(effectiveResistances(next)[d.kind], d.amount);
        const before = next.hp.current;
        const out = takeDamage(hpOf(next), res.damage, healAfterDoom(next.statuses, res.heal));
        next.hp.current = out.current;
        next.hp.temp = out.temp;
        own.rows.push({ key: '{label} {n} {kind} damage as a cost (HP {from} to {to}).', params: { label: { t: 'Takes', c: 'damage' }, n: num(res.damage, 'damage'), kind: kw(d.kind === 'true' ? 'True' : capitalise(d.kind), 'damage'), from: before, to: next.hp.current } });
      }
      for (const st of costs.statuses) {
        const info = D.STATUSES.find((x) => x.key === st.key);
        if (!info) continue;
        const immune = immuneRow(next, st.key);
        if (immune) {
          own.rows.push(immune);
          continue;
        }
        const have = next.statuses?.[st.key] ?? 0;
        next.statuses = { ...next.statuses, [st.key]: info.stackable ? have + st.stacks : 1 };
        own.rows.push({ key: '{label} {status} as a cost.', params: { label: { t: 'Gains', c: 'status' }, status: kw(info.stackable ? `${info.name} ${st.stacks}` : info.name, 'status') } });
      }
      for (const c of costs.items) {
        const item = next.items.find((i) => i.id === c.itemId);
        if (!item?.uses) continue;
        item.uses.current = Math.max(0, item.uses.current - c.uses);
        own.rows.push({ key: '{label} {n} uses of {item}.', params: { label: { t: 'Spends', c: 'item' }, n: num(c.uses, 'item'), item: item.name } });
      }
      return sheets.normalizeSheet(usedUp(next, { uses: pending.spends?.own }));
    });
    emitSheet(pending.characterId, sheet, { kind: costs.damage.at(-1)?.kind });
    if (clean.ap > 0) own.rows.unshift({ key: '{label} {n}.', params: { label: { t: 'AP spent', c: 'ap' }, n: num(clean.ap, 'ap') } });
    if (clean.exposed) own.rows.push(immuneRow(sheet, 'exposed') ?? { key: '{label} 1 (natural 1).', params: { label: { t: 'Gains Exposed', c: 'status' } } });
  }
  // Every Created Spell used loses a little durability: a Magic roll against its Stabilization, raised by the spell's Fine Tuning
  // Imbalance (shared/fineTuning.js). The spell itself worked either way.
  // A Learned Spell has no durability: casting it adds Blood Oxidization equal to its Circles (shared/oxidization.js), plus 1 per 4
  // Imbalance. An Imbalance of 8 or more lashes back at the caster on every cast (below).
  const lashes = []; // [{ spell, damage, kind }]
  if (pending.characterId != null && (pending.spells ?? []).length) {
    const sheet = await journal.update(db, pending.characterId, (s) => {
      const next = structuredClone(s);
      for (const id of pending.spells) {
        const sp = next.spells.find((x) => x.id === id);
        if (!sp || !usable(sp)) continue;
        const imbalance = castImbalance(sp);
        if (backlashDamage(imbalance)) lashes.push({ spell: sp.name, damage: backlashDamage(imbalance), kind: spellBalance(sp.runes, sp.ether).kind });
        if (sp.learned) {
          const add = sp.circles + extraOxidization(imbalance);
          next.statuses = { ...next.statuses, [TATTOO_STATUS]: (next.statuses?.[TATTOO_STATUS] ?? 0) + add };
          own.rows.push({ key: '{spell} burns in the blood of {name}: Blood Oxidization +{add} ({n}).', params: { spell: kw(sp.name, 'spell'), name: attackerName, add: num(add, 'status'), n: num(next.statuses[TATTOO_STATUS], 'status') } });
          if (extraOxidization(imbalance)) own.rows.push({ key: 'Imbalance {n}: +{add} of it.', params: { n: num(imbalance, 'num'), add: num(extraOxidization(imbalance), 'status') }, secret: 'imbalance' });
          continue;
        }
        const dc = sp.stabilization + imbalance;
        const roll = under(`stab:${sp.id}`, () => buildRoll(next, { kind: 'mastery', key: 'magic' }));
        roll.against = { label: 'Stabilization', targets: [{ name: sp.name, value: dc }], secretNames: true };
        rolls.push({ roll, name: attackerName, characterId: pending.characterId, secret: ['spells'] });
        if (imbalance) {
          own.rows.push({
            key: 'Imbalance {n}: {spell} rolls against {dc}.',
            params: { n: num(imbalance, 'num'), spell: kw(sp.name, 'spell'), dc: num(dc, 'num') },
            secret: 'imbalance',
            plain: { key: '{spell} rolls against {dc}.', params: { spell: kw(sp.name, 'spell'), dc: num(dc, 'num') } },
          });
        }
        if (roll.total >= dc) {
          sp.stabilization += STABILIZATION_STEP;
          own.rows.push({ key: '{spell} holds: Stabilization rises to {n}.', params: { spell: kw(sp.name, 'spell'), n: num(sp.stabilization, 'num') } });
        } else {
          sp.stabilization = STABILIZATION_START;
          sp.uses.current = Math.max(0, sp.uses.current - 1);
          if (sp.uses.current === 0) sp.destroyed = true;
          own.rows.push(
            sp.destroyed
              ? { key: '{spell} falters and is destroyed.', params: { spell: kw(sp.name, 'spell') } }
              : { key: '{spell} falters: Stabilization resets to {n} and it loses a use ({left} left).', params: { spell: kw(sp.name, 'spell'), n: sp.stabilization, left: sp.uses.current } },
          );
        }
      }
      return sheets.normalizeSheet(next);
    });
    emitSheet(pending.characterId, sheet);
  }
  // The backlash: half the Imbalance as damage of the spell's element to a random hand of the caster, counting as a Heavy Hit (so it asks
  // for a Save against a wound, server/saves.js).
  for (const l of lashes) {
    const part = HANDS[Math.floor(under(`lash:${l.spell}`, () => bodyDice.rng()) * HANDS.length) % HANDS.length];
    let lost = 0;
    let hp = null;
    let res = null;
    const sheet = await journal.update(db, pending.characterId, (s) => {
      const next = structuredClone(s);
      const before = next.hp.current;
      // The caster's resistances to the spell's element apply, as to any damage of that type.
      res = applyResistance(effectiveResistances(next)[l.kind], l.damage);
      const out = takeDamage(hpOf(next), res.damage, healAfterDoom(next.statuses, res.heal));
      next.hp.current = out.current;
      next.hp.temp = out.temp;
      lost = Math.max(0, before - next.hp.current);
      if (lost > 0) recordDamage(next, part, lost);
      hp = { before, after: next.hp.current };
      return sheets.normalizeSheet(next);
    });
    emitSheet(pending.characterId, sheet, { hits: [{ part, kind: l.kind, severity: 'heavy', amount: lost }] });
    own.rows.push({ key: '{spell} lashes back: {n} {kind} damage to the {part}.', params: { spell: kw(l.spell, 'spell'), n: num(l.damage, 'damage'), kind: kw(capitalise(l.kind), 'damage'), part: { t: PART_LABELS[part] } } });
    if (res.steps.length) own.rows.push({ key: 'After resistances: {steps}.', params: { steps: { ...joinMsgs(res.steps), c: 'resist' } } });
    own.rows.push({ key: '{label} {from} to {to}.', params: { label: { t: 'HP', c: 'hp' }, from: num(hp.before, 'hp'), to: num(hp.after, 'hp') } });
    if (lost > 0) {
      const out = await under(`lash:${l.spell}`, () => saves.beginWound(journal, { characterId: pending.characterId, name: attackerName, part, kind: l.kind, damage: lost, result: { severity: 'heavy', critical: false, hit: true }, source: l.spell }));
      own.rows.push(...out.rows);
      for (const r of out.rolls) rolls.push({ ...r, characterId: pending.characterId, secret: ['spells'] });
    }
  }
  // Unique Effects have no automation: they are only told to the table.
  for (const u of pending.unique ?? []) {
    own.rows.push({ key: '{source}: {name}. {text}', params: { source: u.source, name: u.name, text: u.text } });
  }
  own.rows.push(...selfRows);
  if (own.rows.length) blocks.push(own);
  return { blocks, rolls };
}
