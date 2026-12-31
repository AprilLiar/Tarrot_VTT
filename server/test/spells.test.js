import { describe, it, expect, beforeAll, afterAll, beforeEach } from 'vitest';
import { attackMenu, change, beginFight } from './attackKit.js';
import { io as connect } from 'socket.io-client';
import { createDb, initSchema } from '../db.js';
import { createServer } from '../app.js';
import { lockEtherOnce, listLocks } from '../locks.js';
import { etherLeft, etherRows } from '../../shared/ether.js';
import { circleBalance, castImbalance } from '../../shared/fineTuning.js';
import { validateScheme, stonesNeeded, usesFor, layoutScheme, normalizeScheme, normalizeRows, MAX_CIRCLES, STONES, KINDS, KIND_LABELS } from '../../shared/spells.js';
import { runeSentence } from '../../shared/runes.js';

const st = (id, sign) => ({ id, sign, note: '' });
const ar = (from, to) => ({ from, to });
// Two Virgo Bases meet in a Libra Link, a Taurus Modifier changes it, an Aries Release lets it go.
const good = () => ({
  stones: [st('b1', 'virgo'), st('b2', 'virgo'), st('l', 'libra'), st('m', 'taurus'), st('r', 'aries')],
  arrows: [ar('b1', 'l'), ar('b2', 'l'), ar('l', 'm'), ar('m', 'r')],
});
const reasons = (scheme) => validateScheme(scheme).errors.map((e) => e.key);

describe('spell schemes', () => {
  it('accepts a legal scheme and counts the stones it needs', () => {
    expect(validateScheme(good())).toEqual({ ok: true, errors: [] });
    expect(stonesNeeded(good())).toEqual({ virgo: 2, libra: 1, taurus: 1, aries: 1 });
    expect(usesFor(good())).toBe(5); // Taurus grants extra uses
    expect(usesFor({ stones: [st('a', 'virgo')] })).toBe(1);
  });

  it('a Base can go straight into a Release', () => {
    expect(validateScheme({ stones: [st('b', 'cancer'), st('r', 'gemini')], arrows: [ar('b', 'r')] }).ok).toBe(true);
  });

  it('needs a Base and exactly one Release', () => {
    expect(reasons({ stones: [], arrows: [] })).toEqual(['Add at least one Base stone.', 'Add exactly one Release stone.']);
    const two = { stones: [st('b', 'virgo'), st('r1', 'aries'), st('r2', 'gemini')], arrows: [ar('b', 'r1'), ar('b', 'r2')] };
    expect(reasons(two)).toContain('Add exactly one Release stone.');
  });

  it('a Link needs two or more arrows in, a Modifier exactly one', () => {
    const lone = { stones: [st('b', 'virgo'), st('l', 'libra'), st('r', 'aries')], arrows: [ar('b', 'l'), ar('l', 'r')] };
    expect(reasons(lone)).toContain('{stone} is a Link and needs two or more arrows into it.');
    const two = { stones: [st('a', 'virgo'), st('b', 'cancer'), st('m', 'leo'), st('r', 'aries')], arrows: [ar('a', 'm'), ar('b', 'm'), ar('m', 'r')] };
    expect(reasons(two)).toContain('{stone} is a Modifier and needs exactly one arrow into it.');
  });

  it('every stone needs exactly one arrow out, and arrows only go down', () => {
    const stray = { stones: [st('a', 'virgo'), st('b', 'cancer'), st('r', 'aries')], arrows: [ar('a', 'r')] };
    expect(reasons(stray)).toContain('{stone} needs exactly one arrow leaving it.');
    const up = { stones: [st('b', 'virgo'), st('m', 'leo'), st('r', 'aries')], arrows: [ar('b', 'r'), ar('r', 'm')] };
    expect(reasons(up)).toContain('An arrow from {from} to {to} must go down toward the Release, not up or sideways.');
  });

  it('lays Bases side by side, one Modifier or Link to a row, and the Release last', () => {
    const { pos, lanes } = layoutScheme(good());
    expect(pos.get('b1').y).toBe(pos.get('b2').y);
    expect(pos.get('b1').x).toBeLessThan(pos.get('b2').x);
    expect(pos.get('l').y).toBeLessThan(pos.get('m').y);
    expect(pos.get('m').y).toBeLessThan(pos.get('r').y);
    expect(lanes.map((l) => l.kind)).toEqual(['base', 'mid', 'release']);
    expect(lanes[1].height).toBe(3); // two stones and one empty row under them
  });
});

// ---- Spell Circles -----------------------------------------------------------------------------------------------------

const c2 = (id, sign) => ({ id, sign, note: '', circle: 2 });
// good() is Circle 1 (its Aries Release is the special Base of Circle 2); Circle 2 is a Leo Modifier and a Gemini Release.
const twoCircles = () => {
  const g1 = good();
  return { circles: 2, stones: [...g1.stones, c2('m2', 'leo'), c2('r2', 'gemini')], arrows: [...g1.arrows, ar('r', 'm2'), ar('m2', 'r2')] };
};

describe('spell Circles', () => {
  it('everything made before Circles existed is Circle 1', () => {
    const n = normalizeScheme(good());
    expect(n.circles).toBe(1);
    expect(n.stones.every((x) => x.circle === 1)).toBe(true);
    expect(validateScheme(good()).ok).toBe(true);
  });

  it('keeps 1 to 9 Circles, each stone in a Circle that exists, and at most 24 stones in one Circle', () => {
    expect(normalizeScheme({ circles: 99, stones: [] }).circles).toBe(MAX_CIRCLES);
    expect(normalizeScheme({ circles: 0, stones: [] }).circles).toBe(1);
    expect(normalizeScheme({ circles: 2, stones: [{ id: 'a', sign: 'virgo', circle: 7 }, { id: 'b', sign: 'virgo', circle: 'x' }] }).stones.map((x) => x.circle)).toEqual([2, 1]);
    const many = Array.from({ length: 30 }, (_, i) => ({ id: `s${i}`, sign: 'virgo', circle: 1 }));
    expect(normalizeScheme({ circles: 2, stones: [...many, c2('z', 'leo')] }).stones).toHaveLength(25); // 24 in Circle 1, 1 in Circle 2
  });

  it('lays the Circles one under the other; the Release of a Circle stands in the Bases row of the next one', () => {
    const { pos, parts, lanes, height } = layoutScheme(twoCircles());
    expect(parts.map((x) => x.circle)).toEqual([1, 2]);
    // Only the last Circle has a Release row: the Release of the one above is the special Base in its Bases row.
    expect(lanes.map((l) => `${l.circle}${l.kind}`)).toEqual(['1base', '1mid', '2base', '2mid', '2release']);
    const basesOf2 = lanes.find((l) => l.circle === 2 && l.kind === 'base');
    expect(pos.get('r').y).toBe(basesOf2.y + 0.5);
    expect(pos.get('m').y).toBeLessThan(pos.get('r').y); // the stones of Circle 1 are above its Release
    expect(pos.get('m2').y).toBeGreaterThan(pos.get('r').y); // and Circle 2's own stones are below it
    expect(pos.get('r2').y).toBeGreaterThan(pos.get('m2').y);
    expect(height).toBe(parts[0].height + parts[1].height);
    // Circle 2's own Bases stand beside the special Base, which comes first.
    const g1 = good();
    const wide = layoutScheme({ circles: 2, stones: [...g1.stones, c2('b3', 'cancer'), c2('r2', 'gemini')], arrows: g1.arrows });
    expect(wide.pos.get('r').y).toBe(wide.pos.get('b3').y);
    expect(wide.pos.get('r').x).toBeLessThan(wide.pos.get('b3').x);
  });

  it('is legal when the Release of a Circle leads into the next one, which needs no Base of its own', () => {
    expect(validateScheme(twoCircles())).toEqual({ ok: true, errors: [] });
    // Circle 2 may also have Bases of its own, met with the special Base in a Link.
    const g1 = good();
    const withBase = { circles: 2, stones: [...g1.stones, c2('b3', 'cancer'), c2('l2', 'libra'), c2('r2', 'gemini')], arrows: [...g1.arrows, ar('r', 'l2'), ar('b3', 'l2'), ar('l2', 'r2')] };
    expect(validateScheme(withBase).ok).toBe(true);
    // The Release of Circle 2 can lead straight from the special Base.
    expect(validateScheme({ circles: 2, stones: [...g1.stones, c2('r2', 'gemini')], arrows: [...g1.arrows, ar('r', 'r2')] }).ok).toBe(true);
  });

  it('says what is wrong with a Circle', () => {
    const g1 = good();
    // The Release of Circle 1 leads nowhere: it has to be the Base of Circle 2.
    expect(reasons({ circles: 2, stones: [...g1.stones, c2('r2', 'gemini')], arrows: g1.arrows })).toContain('The Release of Circle {n} is the Base of the next Circle and needs exactly one arrow leaving it.');
    // A Circle needs its own Release.
    expect(reasons({ circles: 2, stones: [...g1.stones, c2('m2', 'leo')], arrows: [...g1.arrows, ar('r', 'm2')] })).toContain('Circle {n} needs exactly one Release stone.');
    // Only the Release of a Circle leads on: a Modifier of Circle 1 cannot reach into Circle 2.
    const reach = { circles: 2, stones: [...g1.stones, c2('r2', 'gemini')], arrows: [...g1.arrows.filter((a) => a.from !== 'm'), ar('m', 'r2'), ar('r', 'r2')] };
    expect(reasons(reach)).toContain('An arrow from {from} to {to} reaches into another Circle: only the Release of a Circle leads on, into the next one.');
    // A single Circle keeps the messages it always had.
    expect(reasons({ stones: [st('b', 'virgo')], arrows: [] })).toContain('Add exactly one Release stone.');
    // The Release of the top Circle still cannot lead on.
    const back = twoCircles();
    back.arrows.push(ar('r2', 'm2'));
    expect(reasons(back)).toContain('The Release cannot have an arrow leaving it.');
  });

  it('needs the stones of every Circle, and Taurus anywhere gives the extra uses', () => {
    expect(stonesNeeded(twoCircles())).toEqual({ virgo: 2, libra: 1, taurus: 1, aries: 1, leo: 1, gemini: 1 });
    const g = { circles: 2, stones: [st('b', 'virgo'), st('r', 'aries'), c2('t', 'taurus'), c2('r2', 'gemini')], arrows: [] };
    expect(usesFor(g)).toBe(5);
  });

  it('Spell Fine Tuning is one row per Circle; a flat chain is the row of Circle 1', () => {
    expect(normalizeRows(['fire', 'if'], 1)).toEqual([['fire', 'if']]);
    expect(normalizeRows(['fire'], 3)).toEqual([['fire'], [], []]);
    expect(normalizeRows([['fire'], ['if', 'nope']], 2)).toEqual([['fire'], ['if']]);
    expect(normalizeRows([['fire'], ['if'], ['or']], 2)).toEqual([['fire'], ['if']]);
    expect(normalizeRows(undefined, 2)).toEqual([[], []]);
    expect(normalizeRows([], 1)).toEqual([[]]);
  });
});

// ---- sockets --------------------------------------------------------------------------------

let db, server, base;
const sockets = [];
const png = () => Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 0]), Buffer.alloc(4)]);

beforeAll(async () => {
  db = createDb({ url: 'file::memory:' });
  await initSchema(db);
  server = createServer({ db });
  await new Promise((resolve) => server.httpServer.listen(0, resolve));
  base = `http://localhost:${server.httpServer.address().port}`;
});
afterAll(async () => {
  sockets.forEach((s) => s.close());
  server.io.close();
  await new Promise((resolve) => server.httpServer.close(resolve));
  db.close();
});
beforeEach(async () => {
  await db.batch(
    ['DELETE FROM battle_tokens', 'DELETE FROM battle_marks', 'DELETE FROM stage_summons', 'DELETE FROM pictures', 'DELETE FROM scenes', 'DELETE FROM temp_npcs', 'DELETE FROM images', 'DELETE FROM characters', 'DELETE FROM arcane_enhancements', "UPDATE scene_state SET active_scene_id = NULL, mode = 'scene'"],
    'write',
  );
  await db.execute("INSERT OR IGNORE INTO arcane_locks (key) VALUES ('ether')"); // Stone Balancing starts locked
  server.shared.targets.clear();
  server.shared.combat = null;
  server.shared.chat.clear();
});

async function client() {
  const s = connect(base, { transports: ['websocket'], forceNew: true });
  sockets.push(s);
  await new Promise((resolve) => s.on('connect', resolve));
  s.call = (event, payload) => new Promise((resolve) => s.emit(event, payload, resolve));
  return s;
}
async function gm() {
  const s = await client();
  await s.call('identity:set', { role: 'gm' });
  return s;
}
async function player(characterId) {
  const s = await client();
  await s.call('identity:set', { role: 'player', characterId });
  return s;
}
const sheetOf = async (g, id) => (await g.call('sheet:get', { characterId: id })).sheet;
const texts = () => server.shared.chat.history().filter((m) => m.type === 'text' || m.type === 'effects').map((m) => m.text);

async function setup() {
  const g = await gm();
  const id = (await g.call('character:create', { name: 'Mira', type: 'pc' })).id;
  const p = await player(id);
  return { g, p, id };
}
// Every Circle's Fine Tuning must name a Spell Stone to be crafted (shared/fineTuning.js).
const addDraft = (s, id, scheme = good(), name = 'Fire Bolt') => s.call('sheet:list', { characterId: id, list: 'spellDrafts', action: 'add', draft: { name, description: 'A bolt', scheme, runes: ['stone_aries'] } });

describe('crafting', () => {
  it('spends the stones, makes a Magic roll and adds a spell with 5 uses because of Taurus', async () => {
    const { g, p, id } = await setup();
    const draft = (await addDraft(p, id)).sheet.spellDrafts[0];
    expect(await p.call('spell:craft', { characterId: id, draftId: draft.id })).toMatchObject({ ok: false, code: 'not_enough_stones' });
    for (const [sign, n] of Object.entries({ virgo: 3, libra: 1, taurus: 1, aries: 1 })) await g.call('sheet:set', { characterId: id, path: `stones.${sign}`, value: n });
    const r = await p.call('spell:craft', { characterId: id, draftId: draft.id });
    expect(r.ok).toBe(true);
    const sheet = await sheetOf(g, id);
    expect(sheet.stones).toMatchObject({ virgo: 1, libra: 0, taurus: 0, aries: 0 });
    expect(sheet.spells[0]).toMatchObject({ name: 'Fire Bolt', uses: { current: 5, max: 5 }, stabilization: 10, learned: false, destroyed: false, authorId: id });
    // A Created Spell is also an Inventory item that mirrors it.
    expect(sheet.items.find((i) => i.spellId === sheet.spells[0].id)).toMatchObject({ name: 'Fire Bolt', uses: { current: 5, max: 5 } });
    expect(sheet.spellDrafts).toHaveLength(1); // the draft stays
    const card = server.shared.chat.history().find((m) => m.type === 'roll');
    expect(card.roll.title).toBe('Spell crafting (Magic Roll)');
    expect(texts().some((t) => /Mira: Crafts Fire Bolt/.test(t))).toBe(true);
  });

  it('reverting the crafting card refunds the stones and removes the spell, unless it was used', async () => {
    const { g, p, id } = await setup();
    const draft = (await addDraft(p, id)).sheet.spellDrafts[0];
    for (const [sign, n] of Object.entries({ virgo: 3, libra: 1, taurus: 1, aries: 1 })) await g.call('sheet:set', { characterId: id, path: `stones.${sign}`, value: n });
    await p.call('spell:craft', { characterId: id, draftId: draft.id });
    const card = server.shared.chat.history().find((m) => m.type === 'effects' && m.kind === 'craft');
    expect(card).toMatchObject({ reversible: true, editable: false });
    expect((await g.call('effects:revert', { messageId: card.id })).ok).toBe(true);
    const sheet = await sheetOf(g, id);
    expect(sheet.spells).toHaveLength(0);
    expect(sheet.stones).toMatchObject({ virgo: 3, libra: 1, taurus: 1, aries: 1 });

    // A spell that has been used cannot be un-crafted.
    await p.call('spell:craft', { characterId: id, draftId: draft.id });
    const second = server.shared.chat.history().filter((m) => m.kind === 'craft').at(-1);
    const spell = (await sheetOf(g, id)).spells[0];
    await g.call('spell:update', { characterId: id, id: spell.id, patch: { uses: { current: 4 } } });
    expect(await g.call('effects:revert', { messageId: second.id })).toMatchObject({ ok: false, code: 'cannot_revert' });
    expect((await sheetOf(g, id)).spells).toHaveLength(1);
  });

  it('refuses an illegal scheme, but an illegal draft can still be saved', async () => {
    const { p, id } = await setup();
    const draft = (await addDraft(p, id, { stones: [st('a', 'virgo')], arrows: [] })).sheet.spellDrafts[0];
    expect(await p.call('spell:craft', { characterId: id, draftId: draft.id })).toMatchObject({ ok: false, code: 'illegal' });
  });

  it('keeps the rune order and cleans up a scheme', async () => {
    const { p, id } = await setup();
    const scheme = { stones: [st('a', 'virgo'), st('a', 'leo'), { id: 'x', sign: 'nope' }], arrows: [ar('a', 'ghost')] };
    const d = (await p.call('sheet:list', { characterId: id, list: 'spellDrafts', action: 'add', draft: { name: 'X', scheme, runes: ['fire', 'if', 'stone_aries'] } })).sheet.spellDrafts[0];
    expect(d.scheme).toEqual({ circles: 1, stones: [{ id: 'a', sign: 'virgo', note: '', circle: 1 }], arrows: [] });
    expect(d.runes).toEqual([['fire', 'if', 'stone_aries']]); // one row per Circle (a flat chain is the row of Circle 1)
    expect((await p.call('sheet:list', { characterId: id, list: 'spellDrafts', action: 'add', draft: { name: ' ' } })).ok).toBe(false);
  });
});

describe('crafting a spell of several Circles', () => {
  const addCircles = (s, id, scheme, runes, name = 'Twin') => s.call('sheet:list', { characterId: id, list: 'spellDrafts', action: 'add', draft: { name, scheme, runes } });

  it('spends the stones of every Circle at once, rolls Magic once per Circle in order, and gives one Circle 2 spell', async () => {
    const { g, p, id } = await setup();
    const draft = (await addCircles(p, id, twoCircles(), [['stone_leo', 'fire'], ['stone_gemini']])).sheet.spellDrafts[0];
    expect(draft).toMatchObject({ runes: [['stone_leo', 'fire'], ['stone_gemini']], scheme: { circles: 2 } });
    // Without the stones of Circle 2 nothing is spent.
    for (const [sign, n] of Object.entries({ virgo: 2, libra: 1, taurus: 1, aries: 1 })) await g.call('sheet:set', { characterId: id, path: `stones.${sign}`, value: n });
    expect(await p.call('spell:craft', { characterId: id, draftId: draft.id })).toMatchObject({ ok: false, code: 'not_enough_stones' });
    expect((await sheetOf(g, id)).stones).toMatchObject({ virgo: 2, libra: 1, taurus: 1, aries: 1 });
    for (const [sign, n] of Object.entries({ leo: 1, gemini: 1 })) await g.call('sheet:set', { characterId: id, path: `stones.${sign}`, value: n });
    expect((await p.call('spell:craft', { characterId: id, draftId: draft.id })).ok).toBe(true);
    const sheet = await sheetOf(g, id);
    expect(sheet.stones).toMatchObject({ virgo: 0, libra: 0, taurus: 0, aries: 0, leo: 0, gemini: 0 });
    expect(sheet.spells[0]).toMatchObject({ name: 'Twin', circles: 2, uses: { current: 5, max: 5 }, runes: [['stone_leo', 'fire'], ['stone_gemini']] });
    const titles = server.shared.chat.history().filter((m) => m.type === 'roll').map((m) => m.roll.title);
    expect(titles).toEqual(['Spell crafting, Circle 1 (Magic Roll)', 'Spell crafting, Circle 2 (Magic Roll)']);
  });

  it('refuses a draft whose higher Circle is illegal', async () => {
    const { p, id } = await setup();
    const bad = { circles: 2, stones: [...good().stones, c2('r2', 'gemini')], arrows: good().arrows }; // the Release of Circle 1 leads nowhere
    const draft = (await addCircles(p, id, bad, [])).sheet.spellDrafts[0];
    expect(await p.call('spell:craft', { characterId: id, draftId: draft.id })).toMatchObject({ ok: false, code: 'illegal' });
  });

  it('a spell crafted from a draft that later gets another Circle stays what it was and follows only the rows it has', async () => {
    const { g, p, id } = await setup();
    const draft = (await addCircles(p, id, good(), [['stone_aries', 'fire']], 'Bolt')).sheet.spellDrafts[0];
    for (const [sign, n] of Object.entries({ virgo: 2, libra: 1, taurus: 1, aries: 1 })) await g.call('sheet:set', { characterId: id, path: `stones.${sign}`, value: n });
    await p.call('spell:craft', { characterId: id, draftId: draft.id });
    expect((await sheetOf(g, id)).spells[0]).toMatchObject({ circles: 1, runes: [['stone_aries', 'fire']] });
    // The draft is upgraded in place to two Circles, with a rune row for each.
    await p.call('sheet:list', { characterId: id, list: 'spellDrafts', action: 'update', id: draft.id, draft: { name: 'Bolt', scheme: twoCircles(), runes: [['stone_pisces', 'water'], ['if']] } });
    const sheet = await sheetOf(g, id);
    expect(sheet.spellDrafts[0]).toMatchObject({ scheme: { circles: 2 }, runes: [['stone_pisces', 'water'], ['if']] });
    expect(sheet.spells[0]).toMatchObject({ circles: 1, runes: [['stone_pisces', 'water']] });
  });

  it('a locked Fine Tuning leaves the rows of every Circle where they were', async () => {
    const { g, p, id } = await setup();
    const draft = (await addCircles(p, id, twoCircles(), [['fire'], ['if']])).sheet.spellDrafts[0];
    await g.call('lock:toggle', { key: 'fine_tuning' });
    await p.call('sheet:list', { characterId: id, list: 'spellDrafts', action: 'update', id: draft.id, draft: { name: 'Twin', scheme: twoCircles(), runes: [['x'], ['y']] } });
    expect((await sheetOf(g, id)).spellDrafts[0].runes).toEqual([['fire'], ['if']]);
    await g.call('lock:toggle', { key: 'fine_tuning' });
  });
});

describe('what a Spell Stone says on hover', () => {
  it('every one of the twelve stones has a description and a known kind', () => {
    expect(STONES).toHaveLength(12);
    for (const x of STONES) {
      expect(x.text.trim().length, x.sign).toBeGreaterThan(10);
      expect(KINDS).toContain(x.kind);
      expect(KIND_LABELS[x.kind]).toBeTruthy();
    }
  });
});

describe('the rune chain read as a sentence', () => {
  it('joins the names, a capital letter first and a full stop last', () => {
    expect(runeSentence(['If', 'Fire', 'Then', 'Increase', 'Greater than'])).toBe('If fire then increase greater than.');
    expect(runeSentence(['Если', 'Огонь'])).toBe('Если огонь.');
  });

  it('reads a rune with two names by the first, and says nothing for an empty chain', () => {
    expect(runeSentence(['Force / Strength', 'Increase'])).toBe('Force increase.');
    expect(runeSentence(['Сила / Мощь', 'Огонь'])).toBe('Сила огонь.');
    expect(runeSentence([])).toBe('');
    expect(runeSentence(['', ' '])).toBe('');
  });
});

describe('rune chains', () => {
  it('keeps only known runes, in the order typed, at most 99, and the same rune can repeat', async () => {
    const { p, id } = await setup();
    const many = Array.from({ length: 120 }, (_, i) => (i % 2 ? 'fire' : 'stone_taurus'));
    const d = (await addDraft(p, id, good(), 'Long')).sheet.spellDrafts[0];
    const r = await p.call('sheet:list', { characterId: id, list: 'spellDrafts', action: 'update', id: d.id, draft: { name: 'Long', scheme: good(), runes: ['if', 'nope', 'if', 7, 'stone_leo', ...many] } });
    const runes = r.sheet.spellDrafts[0].runes[0];
    expect(runes).toHaveLength(99);
    expect(runes.slice(0, 3)).toEqual(['if', 'if', 'stone_leo']);
    expect(runes.every((x) => typeof x === 'string' && x !== 'nope')).toBe(true);
    expect(runes).not.toContain('1');
  });

  it('a crafted spell shows the chain of its draft and follows later edits of the draft', async () => {
    const { g, p, id } = await setup();
    const draft = (await p.call('sheet:list', { characterId: id, list: 'spellDrafts', action: 'add', draft: { name: 'Fire Bolt', description: '', scheme: good(), runes: ['fire', 'and', 'stone_aries'] } })).sheet.spellDrafts[0];
    for (const [sign, n] of Object.entries({ virgo: 3, libra: 1, taurus: 1, aries: 1 })) await g.call('sheet:set', { characterId: id, path: `stones.${sign}`, value: n });
    await p.call('spell:craft', { characterId: id, draftId: draft.id });
    expect((await sheetOf(g, id)).spells[0]).toMatchObject({ draftId: draft.id, circles: 1, runes: [['fire', 'and', 'stone_aries']] });
    await p.call('sheet:list', { characterId: id, list: 'spellDrafts', action: 'update', id: draft.id, draft: { name: 'Fire Bolt', scheme: good(), runes: ['stone_pisces', 'water'] } });
    expect((await sheetOf(g, id)).spells[0].runes).toEqual([['stone_pisces', 'water']]);
    // A draft edited into a row that cannot be crafted (no Spell Stone here) leaves its spells as they were.
    await p.call('sheet:list', { characterId: id, list: 'spellDrafts', action: 'update', id: draft.id, draft: { name: 'Fire Bolt', scheme: good(), runes: ['water'] } });
    expect((await sheetOf(g, id)).spells[0].runes).toEqual([['stone_pisces', 'water']]);
    // The spell keeps the last chain when its draft is deleted.
    await p.call('sheet:list', { characterId: id, list: 'spellDrafts', action: 'remove', id: draft.id });
    expect((await sheetOf(g, id)).spells[0].runes).toEqual([['stone_pisces', 'water']]);
  });
});

describe('finished spells', () => {
  // A granted spell's Fine Tuning must name a Spell Stone in every Circle too: Libra (0) keeps it balanced.
  const stoneRows = (extra) => Array.from({ length: extra.circles ?? 1 }, () => ['stone_libra']);
  const grant = (g, id, extra = {}) => g.call('spell:grant', { characterId: id, spell: { name: 'Ember', description: 'Hot', icon: 'fire', effect: { kind: 'weapon', weapon: { base: 4, kind: 'fire', ap: 1 } }, uses: { max: 2 }, runes: stoneRows(extra), ...extra } });

  it('the GM grants spells; the owner edits the effect but not the GM-only fields', async () => {
    const { g, p, id } = await setup();
    const spell = (await grant(g, id)).sheet.spells[0];
    expect(spell).toMatchObject({ name: 'Ember', icon: 'fire', uses: { current: 2, max: 2 } });
    expect(await p.call('spell:grant', { characterId: id, spell: { name: 'X' } })).toMatchObject({ ok: false, code: 'forbidden' });
    expect(await p.call('spell:update', { characterId: id, id: spell.id, patch: { authorHidden: true } })).toMatchObject({ ok: false, code: 'forbidden' });
    expect(await p.call('spell:update', { characterId: id, id: spell.id, patch: { stabilization: 99 } })).toMatchObject({ ok: false, code: 'forbidden' });
    const r = await p.call('spell:update', { characterId: id, id: spell.id, patch: { name: 'Cinder', icon: 'cold', effect: { kind: 'enhancement', enhancement: { name: 'x', effect: { damage: 3 } } } } });
    expect(r.sheet.spells[0]).toMatchObject({ name: 'Cinder', icon: 'cold', effect: { kind: 'enhancement' } });
    const t = await g.call('spell:update', { characterId: id, id: spell.id, patch: { authorHidden: true, learned: true } });
    expect(t.sheet.spells[0]).toMatchObject({ authorHidden: true, learned: false });
    expect((await p.call('spell:remove', { characterId: id, id: spell.id })).sheet.spells).toHaveLength(0);
  });

  async function fight() {
    const ctx = await setup();
    const { g, p, id } = ctx;
    const scene = (await g.call('scene:create', { name: 'Arena', data: png() })).id;
    await g.call('scene:set_battle_image', { id: scene, data: png(), aspect: 2 });
    await g.call('scene:set_grid', { id: scene, cell: 0.1, ox: 0, oy: 0 });
    await g.call('scene:activate', { id: scene });
    await g.call('battle:mode', { mode: 'battle' });
    await g.call('picture:add', { characterId: id, data: png() });
    await g.call('battle:add', { characterId: id });
    const foe = (await g.call('character:create', { name: 'Ogre', type: 'npc' })).id;
    await g.call('picture:add', { characterId: foe, data: png() });
    const foeToken = (await g.call('battle:add', { characterId: foe })).id;
    await p.call('battle:target', { characterId: id, tokenId: foeToken });
    return { ...ctx, foeToken };
  }
  const seenPending = (g) => attackMenu(server, g);
  const apply = (g, pending) => change(g, pending, { total: 20, base: pending.base, kind: pending.kind, ap: pending.ap, statuses: [] });

  it('a spell weapon rolls Magic; when it holds, Stabilization rises by 3', async () => {
    const { g, p, id } = await fight();
    const spell = (await grant(g, id, { stabilization: 0 })).sheet.spells[0];
    const seen = seenPending(g);
    expect((await p.call('attack:roll', { characterId: id, weapon: { kind: 'spell', spellId: spell.id }, enhancements: [] })).ok).toBe(true);
    const pending = await seen;
    expect(pending).toMatchObject({ weaponName: 'Ember', base: 4, kind: 'fire', spells: [spell.id] });
    expect(pending.roll.title).toBe('Magic attack');
    expect(pending.roll.terms.some((t) => t.label === 'Mastery: Magic')).toBe(true);
    await apply(g, pending);
    expect((await sheetOf(g, id)).spells[0]).toMatchObject({ stabilization: 3, uses: { current: 2 } });
    expect(server.shared.chat.history().filter((m) => m.type === 'roll').some((m) => m.roll.against?.label === 'Stabilization')).toBe(true);
  });

  it('when it fails the spell loses a use and resets; at 0 uses it is destroyed and cannot be used', async () => {
    const { g, p, id } = await fight();
    const spell = (await grant(g, id, { stabilization: 999, uses: { max: 2 } })).sheet.spells[0];
    const attack = async () => {
      const seen = seenPending(g);
      const r = await p.call('attack:roll', { characterId: id, weapon: { kind: 'spell', spellId: spell.id }, enhancements: [] });
      if (!r.ok) return r;
      const pending = await seen;
      await apply(g, pending);
      await g.call('sheet:set', { characterId: id, path: 'ap.current', value: 4 });
      return r;
    };
    await attack();
    expect((await sheetOf(g, id)).spells[0]).toMatchObject({ stabilization: 10, uses: { current: 1 }, destroyed: false });
    await g.call('spell:update', { characterId: id, id: spell.id, patch: { stabilization: 999 } });
    await attack();
    expect((await sheetOf(g, id)).spells[0]).toMatchObject({ uses: { current: 0 }, destroyed: true });
    expect(texts().some((t) => /Ember falters and is destroyed/.test(t))).toBe(true);
    expect(await attack()).toMatchObject({ ok: false, code: 'bad_value' }); // no longer a weapon
    expect(await p.call('spell:update', { characterId: id, id: spell.id, patch: { name: 'Again' } })).toMatchObject({ ok: false, code: 'destroyed' });
    expect((await p.call('spell:remove', { characterId: id, id: spell.id })).ok).toBe(true);
  });

  it('a Learned Spell has no uses and no Stabilization roll: each cast adds Blood Oxidization equal to its Circles', async () => {
    const { g, p, id } = await fight();
    await g.call('sheet:set', { characterId: id, path: 'stats.strength', value: 7 });
    const spell = (await grant(g, id, { learned: true, circles: 2 })).sheet.spells[0];
    expect(spell).toMatchObject({ learned: true, coverage: 20 });
    for (let i = 0; i < 2; i++) {
      const seen = seenPending(g);
      await p.call('attack:roll', { characterId: id, weapon: { kind: 'spell', spellId: spell.id }, enhancements: [] });
      await apply(g, await seen);
      await g.call('sheet:set', { characterId: id, path: 'ap.current', value: 4 });
    }
    const sheet = await sheetOf(g, id);
    expect(sheet.statuses.blood_oxidization).toBe(4);
    expect(sheet.spells[0]).toMatchObject({ learned: true, destroyed: false });
    // A Learned Spell is not an object any more: no Inventory item.
    expect(sheet.items.some((i) => i.spellId)).toBe(false);
    expect(server.shared.chat.history().filter((m) => m.type === 'roll').some((m) => m.roll.against?.label === 'Stabilization')).toBe(false);
  });

  // Fine Tuning balance (shared/fineTuning.js): Aries +2 and four Fire +2 each = 10 off zero.
  it('an Imbalance raises the Stabilization roll and at 8+ lashes back at a random hand as a Heavy Hit', async () => {
    const { g, p, id } = await fight();
    await g.call('sheet:set', { characterId: id, path: 'hp.max', value: 30 });
    await g.call('sheet:set', { characterId: id, path: 'hp.current', value: 30 });
    const spell = (await grant(g, id, { stabilization: 0, runes: [['stone_aries', 'fire', 'fire', 'fire', 'fire']] })).sheet.spells[0];
    const seen = seenPending(g);
    await p.call('attack:roll', { characterId: id, weapon: { kind: 'spell', spellId: spell.id }, enhancements: [] });
    await apply(g, await seen);
    const card = server.shared.chat.history().filter((m) => m.type === 'roll').find((m) => m.roll.against?.label === 'Stabilization');
    expect(card.roll.against.targets[0].value).toBe(10); // Stabilization 0 + Imbalance 10
    expect(texts().some((t) => /Imbalance 10: Ember rolls against 10/.test(t))).toBe(true);
    expect(texts().some((t) => /Ember lashes back: 5 Fire damage to the Left Hand/.test(t))).toBe(true);
    const sheet = await sheetOf(g, id);
    expect(sheet.hp.current).toBe(25);
    expect(sheet.body.damage.left_hand).toBe(5);
    // A Heavy Hit asks the player for a Save against a wound.
    expect(texts().some((t) => /Physical Save against DC 20/.test(t))).toBe(true);
  });

  it("the backlash goes through the caster's resistance to its element", async () => {
    const { g, p, id } = await fight();
    await g.call('sheet:set', { characterId: id, path: 'hp.max', value: 30 });
    await g.call('sheet:set', { characterId: id, path: 'hp.current', value: 30 });
    await g.call('sheet:set', { characterId: id, path: 'resistances.fire', value: { half: true } });
    const spell = (await grant(g, id, { stabilization: 0, runes: [['stone_aries', 'fire', 'fire', 'fire', 'fire']] })).sheet.spells[0]; // Imbalance 10: 5 Fire
    const seen = seenPending(g);
    await p.call('attack:roll', { characterId: id, weapon: { kind: 'spell', spellId: spell.id }, enhancements: [] });
    await apply(g, await seen);
    expect((await sheetOf(g, id)).hp.current).toBe(27); // 5 halved, rounded: 3
    expect(texts().some((t) => /After resistances: Half: 3/.test(t))).toBe(true);
  });

  it('a Learned Spell with Imbalance adds 1 Blood Oxidization per 4 of it; a balanced one costs nothing more', async () => {
    const { g, p, id } = await fight();
    await g.call('sheet:set', { characterId: id, path: 'stats.strength', value: 7 });
    const spell = (await grant(g, id, { learned: true, circles: 1, runes: [['stone_aries', 'fire']] })).sheet.spells[0]; // 2 + 2 = 4
    const seen = seenPending(g);
    await p.call('attack:roll', { characterId: id, weapon: { kind: 'spell', spellId: spell.id }, enhancements: [] });
    await apply(g, await seen);
    expect((await sheetOf(g, id)).statuses.blood_oxidization).toBe(2); // 1 Circle + 1 for Imbalance 4
    expect(texts().some((t) => /lashes back/.test(t))).toBe(false);
  });

  it('a draft whose Fine Tuning does not read or names no Spell Stone cannot be crafted', async () => {
    const { g, p, id } = await setup();
    for (const [sign, n] of Object.entries({ virgo: 3, libra: 1, taurus: 1, aries: 1 })) await g.call('sheet:set', { characterId: id, path: `stones.${sign}`, value: n });
    const add = async (runes) => (await p.call('sheet:list', { characterId: id, list: 'spellDrafts', action: 'add', draft: { name: `D${runes.length}`, scheme: good(), runes } })).sheet.spellDrafts.at(-1);
    for (const runes of [['fire'], ['stone_aries', 'open_bracket', 'fire'], ['stone_aries', 'then', 'fire']]) {
      const d = await add(runes);
      expect(await p.call('spell:craft', { characterId: id, draftId: d.id })).toMatchObject({ ok: false, code: 'unbalanced' });
    }
    expect((await sheetOf(g, id)).stones.virgo).toBe(3); // nothing spent
    const ok = await add(['stone_aries', 'open_bracket', 'fire', 'close_bracket']);
    expect((await p.call('spell:craft', { characterId: id, draftId: ok.id })).ok).toBe(true);
  });

  it('Fine Tuning is optional: a draft without runes is crafted, and a locked broken row does not stop it', async () => {
    const { g, p, id } = await setup();
    for (const [sign, n] of Object.entries({ virgo: 6, libra: 2, taurus: 2, aries: 2 })) await g.call('sheet:set', { characterId: id, path: `stones.${sign}`, value: n });
    const add = async (runes) => (await p.call('sheet:list', { characterId: id, list: 'spellDrafts', action: 'add', draft: { name: 'D', scheme: good(), runes } })).sheet.spellDrafts.at(-1);
    const bare = await add([]);
    const broken = await add(['fire', 'and']);
    expect((await p.call('spell:craft', { characterId: id, draftId: bare.id })).ok).toBe(true);
    expect(castImbalance((await sheetOf(g, id)).spells[0])).toBe(0);
    expect(await p.call('spell:craft', { characterId: id, draftId: broken.id })).toMatchObject({ ok: false, code: 'unbalanced' });
    await g.call('lock:toggle', { key: 'fine_tuning' });
    expect((await p.call('spell:craft', { characterId: id, draftId: broken.id })).ok).toBe(true);
    expect((await sheetOf(g, id)).spells[1].runes).toEqual([['fire', 'and']]);
    // The player's screen has no runes to send: the spell keeps its own.
    await p.call('sheet:list', { characterId: id, list: 'spellDrafts', action: 'update', id: broken.id, draft: { ...broken, runes: [[]] } });
    expect((await sheetOf(g, id)).spells[1].runes).toEqual([['fire', 'and']]);
    await g.call('lock:toggle', { key: 'fine_tuning' });
  });

  it('an Enhancement spell adds its effect to a weapon attack', async () => {
    const { g, p, id } = await fight();
    await beginFight(g);
    const spell = (await grant(g, id, { effect: { kind: 'enhancement', enhancement: { name: 'ignored', cost: { ap: 1 }, effect: { damage: 3 } } } })).sheet.spells[0];
    const seen = seenPending(g);
    await p.call('attack:roll', { characterId: id, weapon: { kind: 'unarmed' }, enhancements: [{ id: `spell:${spell.id}`, count: 1 }] });
    const pending = await seen;
    expect(pending).toMatchObject({ weaponName: 'Unarmed Attack', ap: 2, base: 3, spells: [spell.id] });
    expect(pending.enhancements).toEqual([{ name: 'Ember', count: 1 }]);
  });
});

describe('spell items, signatures and Learned Spells', () => {
  const grant = (g, id, extra = {}) => g.call('spell:grant', { characterId: id, spell: { name: 'Ember', icon: 'fire', effect: { kind: 'weapon', weapon: { base: 4, kind: 'fire', ap: 1 } }, uses: { max: 2 }, runes: Array.from({ length: extra.circles ?? 1 }, () => ['stone_libra']), ...extra } });

  it('the item mirrors the spell; deleting either deletes both; giving it moves the spell with its signature', async () => {
    const { g, p, id } = await setup();
    const other = (await g.call('character:create', { name: 'Tov', type: 'pc' })).id;
    const sheet = (await grant(g, id, { authorId: id, authorName: 'Mira' })).sheet;
    const spell = sheet.spells[0];
    const item = sheet.items.find((i) => i.spellId === spell.id);
    expect(item).toMatchObject({ name: 'Ember', uses: { current: 2, max: 2 } });
    // Renaming the item renames the spell; uses and Use belong to the spell.
    const renamed = await p.call('sheet:list', { characterId: id, list: 'items', action: 'update', id: item.id, name: 'Ember Bolt' });
    expect(renamed.sheet.spells[0].name).toBe('Ember Bolt');
    expect(await p.call('sheet:list', { characterId: id, list: 'items', action: 'update', id: item.id, usesCurrent: 0 })).toMatchObject({ ok: false, code: 'spell_item' });
    expect(await p.call('sheet:list', { characterId: id, list: 'items', action: 'use', id: item.id })).toMatchObject({ ok: false, code: 'spell_item' });
    expect(await p.call('sheet:list', { characterId: id, list: 'items', action: 'copy', id: item.id })).toMatchObject({ ok: false, code: 'spell_item' });
    await g.call('spell:update', { characterId: id, id: spell.id, patch: { uses: { current: 1 } } });
    expect((await sheetOf(g, id)).items.find((i) => i.spellId === spell.id).uses.current).toBe(1);
    // Given away: off this Arcane tab, onto the other one, signature kept.
    await g.call('item:transfer', { fromId: id, toId: other, itemId: item.id });
    expect((await sheetOf(g, id)).spells).toHaveLength(0);
    const theirs = await sheetOf(g, other);
    expect(theirs.spells[0]).toMatchObject({ name: 'Ember Bolt', authorId: id, authorName: 'Mira', uses: { current: 1 } });
    // Deleting the item deletes the spell.
    const theirItem = theirs.items.find((i) => i.spellId === theirs.spells[0].id);
    const gone = await g.call('sheet:list', { characterId: other, list: 'items', action: 'remove', id: theirItem.id });
    expect(gone.sheet.spells).toHaveLength(0);
  });

  it('the GM can hide a signature from players; only the author learns, at full uses, and the tattoo Coverage stays at 100% at most', async () => {
    const { g, p, id } = await setup();
    const other = (await g.call('character:create', { name: 'Tov', type: 'pc' })).id;
    const mine = (await grant(g, id, { authorId: id, authorName: 'Mira', circles: 3 })).sheet.spells[0];
    const theirs = (await grant(g, id, { authorId: other, authorName: 'Tov' })).sheet.spells[1];
    await g.call('spell:update', { characterId: id, id: mine.id, patch: { authorHidden: true } });
    const seen = (await p.call('sheet:get', { characterId: id })).sheet.spells[0];
    expect(seen).toMatchObject({ authorName: '', authorId: null, authorSelf: true });
    expect((await g.call('sheet:get', { characterId: id })).sheet.spells[0].authorName).toBe('Mira');

    expect(await p.call('spell:learn', { characterId: id, id: theirs.id })).toMatchObject({ ok: false, code: 'not_author' });
    await g.call('spell:update', { characterId: id, id: mine.id, patch: { uses: { current: 1 } } });
    expect(await p.call('spell:learn', { characterId: id, id: mine.id })).toMatchObject({ ok: false, code: 'not_full' });
    await g.call('spell:update', { characterId: id, id: mine.id, patch: { uses: { current: 2 } } });
    const r = await p.call('spell:learn', { characterId: id, id: mine.id });
    expect(r.ok).toBe(true);
    const learned = (await sheetOf(g, id)).spells.find((x) => x.id === mine.id);
    expect(learned.learned).toBe(true);
    expect(Math.abs(learned.coverage - 30)).toBeGreaterThanOrEqual(1);
    expect(Math.abs(learned.coverage - 30)).toBeLessThanOrEqual(5);
    expect((await sheetOf(g, id)).items.some((i) => i.spellId === mine.id)).toBe(false);
    expect(await p.call('spell:learn', { characterId: id, id: mine.id })).toMatchObject({ ok: false, code: 'learned' });

    // Over 100% in all is refused.
    await grant(g, id, { name: 'Big', learned: true, coverage: 80 });
    const last = (await grant(g, id, { name: 'Small', authorId: id, authorName: 'Mira' })).sheet.spells.find((x) => x.name === 'Small');
    expect(await p.call('spell:learn', { characterId: id, id: last.id })).toMatchObject({ ok: false, code: 'coverage' });
  });
});

describe('Stone Balancing (Ether)', () => {
  const poured = (shares) => {
    const g = good();
    return { ...g, stones: g.stones.map((x) => ({ ...x, ether: shares[x.id] })) };
  };
  const FULL = { b1: 30, b2: 10, m: 40, r: 20 };
  const stock = async (g, id) => {
    for (const sign of ['virgo', 'libra', 'taurus', 'aries']) await g.call('sheet:set', { characterId: id, path: `stones.${sign}`, value: 9 });
  };

  it('a Circle never holds more than 100%, only whole percents, and each Circle has a pool of its own', () => {
    const over = normalizeScheme(poured({ b1: 80, b2: 50, l: 10, m: 1.5, r: -3 }));
    expect(over.stones.map((x) => x.ether)).toEqual([80, 20, undefined, undefined, undefined]);
    expect(etherLeft(over, 1)).toBe(0);
    const two = normalizeScheme({ circles: 2, stones: [{ ...st('a', 'virgo'), ether: 100 }, { ...st('b', 'leo'), circle: 2, ether: 70 }], arrows: [] });
    expect([etherLeft(two, 1), etherLeft(two, 2)]).toEqual([0, 30]);
  });

  it('every full 20% moves the rune of a stone 1 away from zero; twins add up, Libra stays 0', () => {
    expect(etherRows(normalizeScheme(poured(FULL)))).toEqual([{ virgo: 40, taurus: 40, aries: 20 }]);
    const value = (rune, ether) => circleBalance([rune], ether).value;
    expect(value('stone_aries', { aries: 40 })).toBe(4);
    expect(value('stone_aries', { aries: 39 })).toBe(3);
    expect(value('stone_taurus', { taurus: 40 })).toBe(-4);
    expect(value('stone_libra', { libra: 100 })).toBe(0);
    expect(value('stone_aries', { taurus: 100 })).toBe(2);
    expect(circleBalance(['stone_aries', 'fire'], { aries: 20 }).value).toBe(5); // only the stone's rune grows
  });

  it('starts locked once, and the GM\'s own choice stays afterwards', async () => {
    const own = createDb({ url: 'file::memory:' });
    await initSchema(own);
    expect(await lockEtherOnce(own)).toBe(true);
    expect(await listLocks(own)).toEqual(['ether']);
    await own.execute('DELETE FROM arcane_locks');
    expect(await lockEtherOnce(own)).toBe(false);
    expect(await listLocks(own)).toEqual([]);
    own.close();
  });

  it('is optional: a spell is crafted with any part of it, and keeps following its draft', async () => {
    const { g, p, id } = await setup();
    await stock(g, id);
    await g.call('lock:toggle', { key: 'ether' });
    const draft = (await addDraft(p, id, poured({ m: 40 }))).sheet.spellDrafts[0];
    expect(etherLeft(draft.scheme, 1)).toBe(60);
    const change = (shares) => p.call('sheet:list', { characterId: id, list: 'spellDrafts', action: 'update', id: draft.id, draft: { ...draft, scheme: poured(shares) } });
    expect((await p.call('spell:craft', { characterId: id, draftId: draft.id })).ok).toBe(true);
    expect((await sheetOf(g, id)).spells[0].ether).toEqual([{ taurus: 40 }]);
    await change(FULL);
    const spell = async () => (await sheetOf(g, id)).spells[0];
    expect(await spell()).toMatchObject({ ether: [{ virgo: 40, taurus: 40, aries: 20 }] });
    expect(castImbalance(await spell())).toBe(3); // Aries 2 + 1
    await change({ m: 40, r: 60 });
    expect(castImbalance(await spell())).toBe(5);
    expect((await spell()).scheme.stones.find((x) => x.id === 'r').ether).toBe(60);
    await change({ m: 40 }); // half empty again: the spell follows
    expect(castImbalance(await spell())).toBe(2);
    // Nobody types a spell's Ether in.
    await g.call('spell:update', { characterId: id, id: (await spell()).id, patch: { ether: [{ aries: 100 }] } });
    expect(castImbalance(await spell())).toBe(2);
  });

  it('locked, a player neither sees nor needs nor changes it, and what was poured still counts', async () => {
    const { g, p, id } = await setup();
    await stock(g, id);
    const draft = (await addDraft(p, id, poured(FULL))).sheet.spellDrafts[0];
    expect(etherLeft(draft.scheme, 1)).toBe(100); // a player pours nothing in
    const change = (s, scheme) => s.call('sheet:list', { characterId: id, list: 'spellDrafts', action: 'update', id: draft.id, draft: { ...draft, scheme } });
    await change(g, poured(FULL)); // the GM is not held back
    const seen = (await p.call('sheet:get', { characterId: id })).sheet.spellDrafts[0];
    expect(seen.scheme.stones.some((x) => x.ether)).toBe(false);
    expect(seen.etherKept).toEqual([{ virgo: 40, taurus: 40, aries: 20 }]);
    await change(p, poured({ r: 100 }));
    expect(etherRows((await sheetOf(g, id)).spellDrafts[0].scheme)).toEqual([{ virgo: 40, taurus: 40, aries: 20 }]);
    await change(g, good());
    expect((await p.call('spell:craft', { characterId: id, draftId: draft.id })).ok).toBe(true);
    expect((await sheetOf(g, id)).spells[0].ether).toEqual([{}]);
  });
});
