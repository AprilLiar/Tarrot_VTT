import { UNSEEN } from '../../../shared/names.js';

// What came of a card in a few words, for the pop-ups while the chat is closed (0.2.61, decided): "Orc: Heavy Hit, 5 damage", "Orc holds",
// "Resisted". It reads the card's rows as this person got them, so what the GM hides is not in it either.
const MAX_SHOWN = 2; // the rest is counted

const CONTEST = {
  '{user} {a} vs {name} ({roll}) {b}: {user} wins.': (p, t) => t('{name} wins', { name: p.user }),
  '{user} {a} vs {name} ({roll}) {b}: {name} holds.': (p, t) => t('{name} holds', { name: p.name }),
  '{name} is {status}: {user} wins with no roll.': (p, t) => t('{name} wins', { name: p.user }),
  '{total} vs DC {dc}: success.': (p, t) => t('success'),
  '{total} vs DC {dc}: failure.': (p, t) => t('failure'),
  '{save} against {status}: fails on its own ({by}).': (p, t) => t('Failed'),
};

export const personName = (name, t) => (name === UNSEEN ? t(UNSEEN) : name);

// A parameter of a line as text: a term, a value or a message of its own.
const plain = (v, t) => (typeof v !== 'object' ? String(v) : 't' in v ? t(v.t) : 'v' in v ? String(v.v) : t(v.key, v.params));

function ofBlock(block, t) {
  const said = [];
  for (const r of block.rows) {
    if (r.params?.result) said.push(plain(r.params.result, t));
    else if (r.key === '{n} damage.') said.push(t('{n} damage', { n: r.params.n }));
    else if (r.key === '{label} {n}.' && r.params.label?.t === 'Heals') said.push(t('heals {n}', { n: r.params.n }));
    else if (CONTEST[r.key]) said.push(CONTEST[r.key](r.params, t));
  }
  return said;
}

// `named`: with the name of each one (an attack on several); a card about one character says its name in the title already.
export function outcomeOf(m, t) {
  const found = m.blocks.map((b) => ({ name: personName(b.name, t), said: ofBlock(b, t) })).filter((b) => b.said.length);
  if (!found.length) return '';
  const named = m.kind === 'attack' || found.length > 1;
  const parts = found.slice(0, MAX_SHOWN).map((b) => `${named ? `${b.name}: ` : ''}${b.said.join(', ')}`);
  if (found.length > MAX_SHOWN) parts.push(t('{n} more', { n: found.length - MAX_SHOWN }));
  return parts.join('; ');
}
