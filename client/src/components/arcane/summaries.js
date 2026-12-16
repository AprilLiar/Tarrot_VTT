import { restoreText } from './RestoreFields.jsx';
import * as D from '../../../../shared/rules-data.js';

const cap = (s) => s.charAt(0).toUpperCase() + s.slice(1);
const signed = (n) => (n > 0 ? `+${n}` : String(n));

export function weaponSummary(cfg, t) {
  const parts = [
    t('{base} {kind}, {defence}, {ap} AP', { base: cfg.base, kind: { t: cap(cfg.kind) }, defence: { t: `${cap(cfg.defence)} Defence` }, ap: cfg.ap }),
  ];
  if (cfg.range != null) parts.push(t('Range {n}', { n: cfg.range }));
  for (const st of cfg.statuses) parts.push(t(D.STATUSES.find((x) => x.key === st.key)?.name));
  for (const d of cfg.dice) parts.push(`${d.sign < 0 ? '-' : '+'}d${d.sides}`);
  for (const u of cfg.unique) parts.push(u.name);
  for (const r of cfg.restores ?? []) parts.push(restoreText(r, t));
  return parts.join('; ');
}

function statusNames(list, t) {
  return list.map((st) => {
    const info = D.STATUSES.find((x) => x.key === st.key);
    return info?.stackable ? `${t(info.name)} ${st.stacks}` : t(info?.name);
  });
}

// A Cost (of an Enhancement or a Stance) as short pieces of text.
export function costParts(c, t, items = []) {
  const cost = [];
  if (!c) return cost;
  if (c.ap) cost.push(t('{n} AP', { n: c.ap }));
  if (c.damage) cost.push(t('{n} {kind} damage to you', { n: c.damage.amount, kind: { t: c.damage.kind === 'true' ? 'True' : cap(c.damage.kind) } }));
  cost.push(...statusNames(c.statuses, t));
  if (c.item) cost.push(t('{n} uses of {item}', { n: c.item.uses, item: items.find((i) => i.id === c.item.itemId)?.name ?? '?' }));
  if (c.effects?.length) cost.push(t('Effects on you: {n}', { n: c.effects.length }));
  if (c.roll) cost.push(t('Attack roll -{n}', { n: c.roll }));
  if (c.disadvantage) cost.push(t('Disadvantage {n}', { n: c.disadvantage }));
  if (c.lessDamage) cost.push(t('Damage -{n}', { n: c.lessDamage }));
  if (c.lessRange) cost.push(t('Range -{n}', { n: c.lessRange }));
  return cost;
}

// What an Enhancement does, without its cost: "Damage +1, Advantage +1".
export function enhancementEffect(e, t) {
  const fx = [];
  if (e.effect.damage) fx.push(t('Damage {n}', { n: signed(e.effect.damage) }));
  if (e.effect.range) fx.push(t('Range {n}', { n: signed(e.effect.range) }));
  if (e.effect.advantage) fx.push(t('Advantage {n}', { n: signed(e.effect.advantage) }));
  fx.push(...statusNames(e.effect.statuses, t));
  for (const d of e.effect.dice) fx.push(`${d.sign < 0 ? '-' : '+'}d${d.sides}`);
  for (const u of e.effect.unique) fx.push(u.name);
  for (const r of e.effect.restores ?? []) fx.push(restoreText(r, t));
  return fx.join(', ');
}

export function enhancementSummary(e, items, t) {
  const cost = costParts(e.cost, t, items);
  const fx = [];
  if (e.effect.damage) fx.push(t('Damage {n}', { n: signed(e.effect.damage) }));
  if (e.effect.range) fx.push(t('Range {n}', { n: signed(e.effect.range) }));
  if (e.effect.advantage) fx.push(t('Advantage {n}', { n: signed(e.effect.advantage) }));
  fx.push(...statusNames(e.effect.statuses, t));
  for (const d of e.effect.dice) fx.push(`${d.sign < 0 ? '-' : '+'}d${d.sides}`);
  for (const u of e.effect.unique) fx.push(u.name);
  for (const r of e.effect.restores ?? []) fx.push(restoreText(r, t));
  const out = [];
  if (cost.length) out.push(t('Cost: {list}', { list: cost.join(', ') }));
  if (fx.length) out.push(t('Effect: {list}', { list: fx.join(', ') }));
  return out.join('. ');
}


// The effect of a Stance band as short pieces of text, in the viewer's language.
export function bandParts(e, t, nameOf = () => '?', action = false) {
  const parts = [];
  // On an action Stance the attack numbers wait for the user's next attack this turn.
  const atk = [];
  if (e.bonus) atk.push(t('Roll {n}', { n: signed(e.bonus) }));
  if (e.advantage) atk.push(t('Advantage {n}', { n: signed(e.advantage) }));
  if (e.range) atk.push(t('Range {n}', { n: signed(e.range) }));
  if (e.damage) atk.push(t('Damage {n}', { n: signed(e.damage) }));
  if (action) for (const d of e.dice) atk.push(`${d.sign < 0 ? '-' : '+'}d${d.sides}`);
  if (atk.length) parts.push(action ? t('Next attack: {list}', { list: atk.join(', ') }) : atk.join('; '));
  // An action Stance says who gets each status; with an attack the statuses go on the targets hit.
  const status = (st, to) => {
    const info = D.STATUSES.find((x) => x.key === st.key);
    const text = info?.stackable ? `${t(info.name)} ${st.stacks}` : t(info?.name);
    return to ? t('{effect} ({to})', { effect: text, to: to === 'self' ? t('on the user') : t('on the targets') }) : text;
  };
  for (const st of e.statuses) parts.push(status(st, action ? 'target' : null));
  for (const st of e.selfStatuses ?? []) parts.push(status(st, 'self'));
  if (!action) for (const d of e.dice) parts.push(`${d.sign < 0 ? '-' : '+'}d${d.sides}`);
  for (const u of e.unique) parts.push(u.name);
  // The Effects the band puts on (their names come from the library).
  for (const r of e.effects ?? []) parts.push(t('{effect} ({to})', { effect: nameOf(r.id), to: r.to === 'self' ? t('on the user') : t('on the targets') }));
  for (const g of e.inline ?? []) parts.push(t('{effect} ({to})', { effect: g.def.name, to: g.to === 'self' ? t('on the user') : t('on the targets') }));
  for (const r of e.restores ?? []) parts.push(restoreText(r, t));
  return parts;
}
