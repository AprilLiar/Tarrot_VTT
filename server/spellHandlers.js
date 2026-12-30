import { randomUUID } from 'node:crypto';
import { spellBalance } from '../shared/fineTuning.js';
import * as sheets from './sheet.js';
import { buildRoll } from './rolls.js';
import { AppError } from './errors.js';
import { listLocks, lockedError } from './locks.js';
import { magicLocked, stonesLocked, combinationsLocked, etherLocked } from '../shared/locks.js';
import { etherMissing, etherRows } from '../shared/ether.js';
import { createJournal } from './journal.js';
import { T } from '../shared/localization.js';
import { normalizeRows, validateScheme, stonesNeeded, usesFor, stoneInfo, normalizeSpell, normalizeEffect, MAX_SPELLS, STABILIZATION_START, learnProblem, coverageFor, totalCoverage, COVERAGE_MAX } from '../shared/spells.js';

// The roll card of each Circle of a spell with several Circles (the titles are texts to translate, so they are spelled out).
const CIRCLE_TITLES = [
  null,
  T('Spell crafting, Circle 1 (Magic Roll)'),
  T('Spell crafting, Circle 2 (Magic Roll)'),
  T('Spell crafting, Circle 3 (Magic Roll)'),
  T('Spell crafting, Circle 4 (Magic Roll)'),
  T('Spell crafting, Circle 5 (Magic Roll)'),
  T('Spell crafting, Circle 6 (Magic Roll)'),
  T('Spell crafting, Circle 7 (Magic Roll)'),
  T('Spell crafting, Circle 8 (Magic Roll)'),
  T('Spell crafting, Circle 9 (Magic Roll)'),
];

// Socket events for finished spells (see the Magic tab in the README).
//  - spell:craft   { characterId, draftId }  turns a legal draft into a spell: spends the stones and posts a
//                  Magic roll (against nothing, for the GM to judge the crafter's skill).
//  - spell:update  { characterId, id, patch } the owner changes name, description, icon and effect; the GM also
//                  uses, Stabilization and whether the signature is hidden from players (`authorHidden`).
//  - spell:learn   { characterId, id }  its author learns a spell at full uses: it becomes a Learned Spell (tattoo Coverage rolled).
//  - spell:grant   (GM) { characterId, spell }   gives a character a finished spell.
//  - spell:remove  { characterId, id }
export function registerSpellHandlers(ctx) {
  const { io, db, on, requireControl, emitSheet, effects, authorName, shared, isGm, rooms } = ctx;
  const { CHAT_ROOM } = rooms;

  // Every Circle's Fine Tuning must read and name a Spell Stone (see shared/fineTuning.js).
  const checkRows = (rows, balance = spellBalance(rows)) => {
    const broken = balance.circles.findIndex((x) => !x.ok);
    if (broken >= 0) throw new AppError('unbalanced', 'Circle {n} cannot be crafted: {reason}', { n: broken + 1, reason: balance.circles[broken].error });
  };

  const find = (sheet, id) => {
    const sp = sheet.spells.find((x) => x.id === id);
    if (!sp) throw new AppError('not_found', 'That spell no longer exists.');
    return sp;
  };

  on('spell:craft', { needsIdentity: true }, async (p) => {
    const c = await requireControl(p.characterId);
    const locks = await listLocks(db);
    if (!isGm()) {
      if (magicLocked(locks) || stonesLocked(locks) || combinationsLocked(locks)) throw lockedError();
    }
    const before = await sheets.getSheet(db, c.id);
    const draft = before.spellDrafts.find((d) => d.id === p.draftId);
    if (!draft) throw new AppError('not_found', 'That draft no longer exists.');
    if (!validateScheme(draft.scheme).ok) throw new AppError('illegal', 'This scheme is illegal, so it cannot be crafted.');
    const balance = spellBalance(normalizeRows(draft.runes, draft.scheme.circles));
    checkRows(normalizeRows(draft.runes, draft.scheme.circles), balance);
    // Every Circle must hold all of its Ether, unless Stone Balancing is locked: then nobody needs it.
    const missing = etherLocked(locks) ? null : etherMissing(draft.scheme);
    if (missing) throw new AppError('unbalanced', 'Circle {n} cannot be crafted: {left}% of its Ether is still in the orb.', { n: missing.circle, left: missing.left });
    if (before.spells.length >= MAX_SPELLS) throw new AppError('limit', 'Too many spells.');

    let spell;
    const journal = createJournal();
    const sheet = await journal.update(db, c.id, (s) => {
      const next = structuredClone(s);
      for (const [sign, need] of Object.entries(stonesNeeded(draft.scheme))) {
        if (next.stones[sign] < need) {
          throw new AppError('not_enough_stones', 'You need {need} {stone} stones and have {have}.', { need, stone: { t: stoneInfo(sign).name }, have: next.stones[sign] });
        }
        next.stones[sign] -= need;
      }
      const uses = usesFor(draft.scheme);
      const id = randomUUID();
      // Crafted again, it looks and does what the newest one held from this draft does (0.2.61, decided).
      const last = next.spells.filter((sp) => sp.draftId === draft.id).at(-1);
      spell = { ...normalizeSpell({ ...(last ? { icon: last.icon, effect: structuredClone(last.effect) } : {}), name: draft.name, description: draft.description, uses: { current: uses, max: uses }, stabilization: STABILIZATION_START, circles: draft.scheme.circles, draftId: draft.id, scheme: draft.scheme, runes: draft.runes, ether: etherRows(draft.scheme), authorId: c.id, authorName: c.name }, id), id };
      next.spells.push(spell);
      return sheets.normalizeSheet(next);
    });
    emitSheet(c.id, sheet);

    // The crafting rolls are only for the GM to see how skilled the crafter was: one Magic roll, or with several Circles one for each, in order.
    const author = await authorName();
    for (let circle = 1; circle <= spell.circles; circle++) {
      const roll = buildRoll(sheet, { kind: 'mastery', key: 'magic' });
      roll.title = spell.circles > 1 ? CIRCLE_TITLES[circle] : T('Spell crafting (Magic Roll)');
      const card = shared.chat.add({ type: 'roll', author, characterId: c.id, characterName: c.name, roll, secret: ['spells'] });
      shared.chat.send(card);
    }
    effects.post({
      kind: 'craft',
      blocks: [{ name: c.name, rows: [{ key: '{label} {spell}.', params: { label: { t: 'Crafts', c: 'spell' }, spell: { v: spell.name, c: 'spell' } } }] }],
      journal,
      secret: ['spells'],
      secretTitle: { key: '{name} crafts a spell.', params: { name: c.name } },
    });
    return { spell };
  });

  on('spell:update', { needsIdentity: true }, async (p) => {
    const c = await requireControl(p.characterId);
    if (!isGm() && magicLocked(await listLocks(db))) throw lockedError();
    const patch = p.patch && typeof p.patch === 'object' ? p.patch : {};
    const gm = isGm();
    const gmOnly = ['uses', 'stabilization', 'authorHidden', 'runes'];
    if (!gm && gmOnly.some((k) => patch[k] !== undefined)) throw new AppError('forbidden', 'Only the GM can change that.');
    // The signature, learning and the tattoo are never typed in.
    for (const k of ['learned', 'tattoo', 'coverage', 'authorId', 'authorName', 'circles', 'draftId', 'scheme', 'ether']) delete patch[k];
    const sheet = await sheets.updateSheet(db, c.id, (s) => {
      const next = structuredClone(s);
      const sp = find(next, p.id);
      if (sp.destroyed && !gm) throw new AppError('destroyed', 'A destroyed spell cannot be changed.');
      // The runes of a granted spell are the GM's to retype; a crafted spell's always follow its draft.
      if (patch.runes !== undefined) {
        if (sp.draftId) throw new AppError('follows_draft', "This spell's runes follow its draft: change the draft instead.");
        patch.runes = normalizeRows(patch.runes, sp.circles);
        checkRows(patch.runes);
      }
      const merged = { ...sp, ...patch };
      if (patch.name !== undefined && (typeof patch.name !== 'string' || !patch.name.trim())) throw new AppError('bad_name', 'A name is required.');
      if (patch.effect !== undefined) merged.effect = normalizeEffect(patch.effect, sp.id);
      if (patch.uses !== undefined) merged.uses = { ...sp.uses, ...patch.uses };
      if (patch.uses !== undefined && merged.uses.current > 0) merged.destroyed = false;
      next.spells[next.spells.findIndex((x) => x.id === sp.id)] = { ...normalizeSpell(merged, sp.id), id: sp.id };
      return sheets.normalizeSheet(next);
    });
    emitSheet(c.id, sheet);
    return { sheet };
  });

  on('spell:learn', { needsIdentity: true }, async (p) => {
    const c = await requireControl(p.characterId);
    if (!isGm() && magicLocked(await listLocks(db))) throw lockedError();
    let learned;
    const journal = createJournal();
    const sheet = await journal.update(db, c.id, (s) => {
      const next = structuredClone(s);
      const sp = find(next, p.id);
      const problem = learnProblem(sp, c.id);
      if (problem === 'learned') throw new AppError('learned', 'That spell is already learned.');
      if (problem === 'not_author') throw new AppError('not_author', 'Only the one who made a spell can learn it.');
      if (problem === 'not_full') throw new AppError('not_full', 'A spell can only be learned at full uses.');
      const coverage = coverageFor(sp.circles);
      const total = totalCoverage(next.spells) + coverage;
      if (total > COVERAGE_MAX) throw new AppError('coverage', 'The tattoo would cover {n}% of the body, over 100%.', { n: total });
      Object.assign(sp, { learned: true, coverage, destroyed: false });
      learned = sp;
      return sheets.normalizeSheet(next);
    });
    emitSheet(c.id, sheet);
    effects.post({
      kind: 'craft',
      blocks: [{ name: c.name, rows: [{ key: '{label} {spell}: a tattoo covering {n}% of the body.', params: { label: { t: 'Learns', c: 'spell' }, spell: { v: learned.name, c: 'spell' }, n: learned.coverage } }] }],
      journal,
      secret: ['spells'],
      secretTitle: { key: '{name} learns a spell.', params: { name: c.name } },
    });
    return { sheet };
  });

  on('spell:grant', { gmOnly: true }, async (p) => {
    const c = await requireControl(p.characterId);
    const raw = p.spell && typeof p.spell === 'object' ? p.spell : {};
    if (typeof raw.name !== 'string' || !raw.name.trim()) throw new AppError('bad_name', 'A name is required.');
    // The GM types the Fine Tuning of a granted spell like a player's (one row per Circle); it must read and name a Spell Stone.
    const circles = normalizeSpell(raw, 'x').circles;
    checkRows(normalizeRows(raw.runes, circles));
    const sheet = await sheets.updateSheet(db, c.id, (s) => {
      if (s.spells.length >= MAX_SPELLS) throw new AppError('limit', 'Too many spells.');
      const next = structuredClone(s);
      const id = randomUUID();
      next.spells.push({ ...normalizeSpell({ ...raw, draftId: null }, id), id });
      return sheets.normalizeSheet(next);
    });
    emitSheet(c.id, sheet);
    return { sheet };
  });

  on('spell:remove', { needsIdentity: true }, async (p) => {
    const c = await requireControl(p.characterId);
    if (!isGm() && magicLocked(await listLocks(db))) throw lockedError();
    const sheet = await sheets.updateSheet(db, c.id, (s) => {
      const next = structuredClone(s);
      find(next, p.id);
      next.spells = next.spells.filter((x) => x.id !== p.id);
      return sheets.normalizeSheet(next);
    });
    emitSheet(c.id, sheet);
    return { sheet };
  });
}
