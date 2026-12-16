import { describe, it, expect, beforeAll, afterAll, beforeEach } from 'vitest';
import { io as connect } from 'socket.io-client';
import { createDb, initSchema } from '../db.js';
import { createServer } from '../app.js';
import { BANDS, defaultTable, groupTable, normalizeTable, resolveBand, visibleStances, defaultBase, normalizeStance, blankEffect } from '../../shared/stances.js';
import { planAttack, enhancementCatalog, normalizeEnhancement } from '../../shared/arcane.js';
import { defaultSheet } from '../sheet.js';

describe('a Stance\'s Cost', () => {
  it('is set per Stance, defaults to nothing and is cleaned like an Enhancement cost', () => {
    const base = defaultBase('aries');
    expect(base.cost).toEqual({ ap: 0, damage: null, statuses: [], item: null, roll: 0, disadvantage: 0, lessDamage: 0, lessRange: 0, effects: [] });
    const next = normalizeStance({ cost: { ap: 2, damage: { amount: 3, kind: 'fire' }, statuses: [{ key: 'bleeding', stacks: 1 }] } }, base);
    expect(next.cost).toMatchObject({ ap: 2, damage: { amount: 3, kind: 'fire' }, statuses: [{ key: 'bleeding', stacks: 1 }] });
    expect(normalizeStance({ name: 'X' }, next).cost.ap).toBe(2); // untouched when not sent
  });

  it('joins the attack like an Enhancement cost: AP, damage and statuses', () => {
    const sheet = defaultSheet();
    const catalog = enhancementCatalog([], sheet);
    const cost = normalizeStance({ cost: { ap: 2, damage: { amount: 1, kind: 'true' }, statuses: [{ key: 'bleeding', stacks: 1 }] } }, defaultBase('aries')).cost;
    const plan = planAttack(sheet, catalog, { weapon: { kind: 'unarmed' }, enhancements: [] }, [{ name: 'Aries', effect: blankEffect(), cost }]);
    expect(plan.ok).toBe(true);
    expect(plan.ap).toBe(3); // the Unarmed Attack's 1 AP and the Stance's 2
    expect(plan.costs.damage).toEqual([{ amount: 1, kind: 'true' }]);
    expect(plan.costs.statuses).toEqual([{ key: 'bleeding', stacks: 1 }]);
  });

  it('can cost the attack itself: a roll penalty, Disadvantage, less damage and range, and Effects on the user', () => {
    const sheet = defaultSheet();
    sheet.unarmed = { ...sheet.unarmed, base: 4, range: 3 };
    const catalog = enhancementCatalog([normalizeEnhancement({ name: 'Reckless', repeatable: true, cost: { roll: 1, lessDamage: 1 } }, 'reckless')], sheet);
    const cost = normalizeStance({ cost: { roll: 2, disadvantage: 1, lessDamage: 1, lessRange: 5, effects: [{ id: 'fx1', to: 'target' }] } }, defaultBase('aries')).cost;
    expect(cost.effects).toEqual([{ id: 'fx1', to: 'self' }]);
    const plan = planAttack(sheet, catalog, { weapon: { kind: 'unarmed' }, enhancements: [{ id: 'reckless', count: 2 }] }, [{ name: 'Aries', effect: blankEffect(), cost }]);
    expect(plan.ok).toBe(true);
    expect(plan.bonuses).toEqual([{ label: 'Reckless', value: -2 }, { label: 'Aries', value: -2 }]);
    expect(plan.levels).toEqual([{ label: 'Aries', levels: -1 }]);
    expect(plan.base).toBe(1); // 4, less 1 twice and 1 more
    expect(plan.range).toBe(0); // never below 0
    expect(plan.effectRefs).toContainEqual({ id: 'fx1', to: 'self' });
  });
});

describe('the band tables', () => {
  it('has six bands and starts as a cumulative +1 per band', () => {
    expect(BANDS.map((b) => b.label)).toEqual(['Less than 10', '10-14', '15-19', '20-24', '25-29', '30 or more']);
    expect(defaultTable().map((r) => r.effect.bonus)).toEqual([1, 2, 3, 4, 5, 6]);
  });

  it('finds the band of a Stance roll', () => {
    const table = defaultTable();
    const at = (total) => resolveBand(table, total).band;
    expect([at(-3), at(9), at(10), at(14), at(15), at(24), at(25), at(29), at(30), at(45)]).toEqual([0, 0, 1, 1, 2, 3, 4, 4, 5, 5]);
  });

  it('a "-" row continues the effect above it, and merges into one cell', () => {
    const table = normalizeTable([{ effect: { damage: 1 } }, { same: true }, { effect: { damage: 2 } }, { same: true }, { same: true }, { effect: { damage: 3 } }]);
    expect(resolveBand(table, 12)).toMatchObject({ band: 1, source: 0, effect: { damage: 1 } });
    expect(resolveBand(table, 27)).toMatchObject({ band: 4, source: 2, effect: { damage: 2 } });
    expect(groupTable(table).map((g) => [g.from, g.span])).toEqual([[0, 2], [2, 3], [5, 1]]);
    // The first row can never be "-".
    expect(normalizeTable([{ same: true }])[0].same).toBe(false);
  });

  it('players see only what their character knows or has learned', () => {
    const all = [{ id: 'a', known: true, learned: [] }, { id: 'b', known: false, learned: [7] }, { id: 'c', known: false, learned: [] }];
    expect(visibleStances(all, 7)).toEqual([{ id: 'a', known: true, usable: false }, { id: 'b', known: false, usable: true }]);
    expect(defaultBase('leo')).toMatchObject({ id: 'base:leo', name: 'Leo', color: '#ffffff', known: true, learned: [] });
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
    ['DELETE FROM battle_tokens', 'DELETE FROM battle_marks', 'DELETE FROM stage_summons', 'DELETE FROM pictures', 'DELETE FROM scenes', 'DELETE FROM temp_npcs', 'DELETE FROM images', 'DELETE FROM characters', 'DELETE FROM arcane_enhancements', 'DELETE FROM stances', 'DELETE FROM stance_vibes', "UPDATE scene_state SET active_scene_id = NULL, mode = 'scene'"],
    'write',
  );
  server.shared.targets.clear();
  server.shared.attacks.clear();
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
const texts = () => server.shared.chat.history().filter((m) => m.type === 'text' || m.type === 'effects').map((m) => m.text);
const flat = { same: false, effect: { damage: 2, advantage: 0 } };
// The same effect in every band, so the random Stance roll cannot change what a test sees.
const sameEverywhere = (effect) => [{ effect }, ...Array.from({ length: 5 }, () => ({ same: true }))];

describe('Stance handlers', () => {
  it('lists a base Stance for each of the twelve signs, with the default table', async () => {
    const g = await gm();
    const r = await g.call('stance:list');
    expect(r.stances).toHaveLength(12);
    expect(r.stances.find((s) => s.sign === 'virgo')).toMatchObject({ id: 'base:virgo', name: 'Virgo', color: '#ffffff', known: true, learned: [], parentId: null });
    expect(r.stances[0].table.map((x) => x.effect.bonus)).toEqual([1, 2, 3, 4, 5, 6]);
    expect(r.vibes).toEqual({});
  });

  it('only the GM configures Stances; a change is stored and reaches everyone', async () => {
    const g = await gm();
    const id = (await g.call('character:create', { name: 'Mira', type: 'pc' })).id;
    const p = await player(id);
    expect(await p.call('stance:save', { id: 'base:aries', stance: { name: 'X' } })).toMatchObject({ ok: false, code: 'forbidden' });
    expect(await p.call('stance:vibe', { sign: 'aries', vibe: 'x' })).toMatchObject({ ok: false, code: 'forbidden' });
    const changed = new Promise((resolve) => p.once('stances:changed', resolve));
    const r = await g.call('stance:save', { id: 'base:aries', stance: { name: 'Charge', description: 'Forward!', color: '#ff0000', table: sameEverywhere({ bonus: 3 }) } });
    await changed;
    expect(r.stance).toMatchObject({ id: 'base:aries', name: 'Charge', color: '#ff0000' });
    expect((await g.call('stance:list')).stances.find((s) => s.id === 'base:aries')).toMatchObject({ name: 'Charge', description: 'Forward!' });
    await g.call('stance:vibe', { sign: 'aries', vibe: 'Rush.' });
    expect((await g.call('stance:list')).vibes).toEqual({ aries: 'Rush.' });
    await g.call('stance:vibe', { sign: 'aries', vibe: '' });
    expect((await g.call('stance:list')).vibes).toEqual({});
  });

  it('a variation hangs from one parent, is hidden until known, and deleting takes its children', async () => {
    const g = await gm();
    const id = (await g.call('character:create', { name: 'Mira', type: 'pc' })).id;
    const p = await player(id);
    const a = (await g.call('stance:save', { sign: 'leo', parentId: 'base:leo', stance: { name: 'Roar', color: '#ffaa00' } })).stance;
    const b = (await g.call('stance:save', { sign: 'leo', parentId: a.id, stance: { name: 'Roar II' } })).stance;
    expect(a).toMatchObject({ parentId: 'base:leo', known: false, color: '#ffaa00' });
    expect(await g.call('stance:save', { sign: 'leo', parentId: 'base:aries', stance: { name: 'Bad' } })).toMatchObject({ ok: false, code: 'not_found' });
    expect(await g.call('stance:save', { sign: 'leo', parentId: a.id, stance: { name: ' ' } })).toMatchObject({ ok: false, code: 'bad_name' });
    // A player sees the bases, but not a variation nobody has seen.
    expect((await p.call('stance:list')).stances.map((s) => s.id)).not.toContain(a.id);
    await g.call('stance:save', { id: a.id, stance: { known: true } });
    const seen = (await p.call('stance:list')).stances.find((s) => s.id === a.id);
    expect(seen).toMatchObject({ name: 'Roar', usable: false });
    expect(seen.learned).toBeUndefined(); // who learned it is the GM's business
    await g.call('stance:save', { id: a.id, stance: { learned: [id] } });
    expect((await p.call('stance:list')).stances.find((s) => s.id === a.id).usable).toBe(true);
    expect((await g.call('stance:delete', { id: 'base:leo' })).ok).toBe(false);
    await g.call('stance:delete', { id: a.id });
    expect((await g.call('stance:list')).stances.some((s) => [a.id, b.id].includes(s.id))).toBe(false);
  });
});

describe('attacking with a Stance', () => {
  async function fight() {
    const g = await gm();
    const id = (await g.call('character:create', { name: 'Mira', type: 'pc' })).id;
    const p = await player(id);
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
    return { g, p, id };
  }
  const seenPending = (g) => new Promise((resolve) => g.once('attack:pending', resolve));
  const attack = (p, id, extra = {}) => p.call('attack:roll', { characterId: id, weapon: { kind: 'unarmed' }, enhancements: [], ...extra });

  it('needs the Stance to be learned by that character', async () => {
    const { g, p, id } = await fight();
    expect(await attack(p, id, { stance: 'base:aries' })).toMatchObject({ ok: false, code: 'forbidden' }); // even a base one
    expect(await attack(p, id, { stance: 'nope' })).toMatchObject({ ok: false, code: 'not_found' });
    await g.call('stance:save', { id: 'base:aries', stance: { learned: [id] } });
    expect((await attack(p, id, { stance: 'base:aries' })).ok).toBe(true);
  });

  it('rolls the Stance first, and the band effect joins the attack', async () => {
    const { g, p, id } = await fight();
    const effect = { bonus: 2, damage: 3, advantage: 1, range: 4, statuses: [{ key: 'burning', stacks: 2 }], unique: [{ name: 'Rush', text: 'Moves 2 Spaces.' }], dice: [{ sides: 4, sign: 1 }] };
    await g.call('stance:save', { id: 'base:aries', stance: { name: 'Charge', learned: [id], table: sameEverywhere(effect) } });
    const seen = seenPending(g);
    expect((await attack(p, id, { stance: 'base:aries' })).ok).toBe(true);
    const pending = await seen;
    expect(pending.stance).toMatchObject({ name: 'Charge' });
    expect(pending).toMatchObject({ base: 3, statuses: [{ key: 'burning', stacks: 2 }] });
    expect(pending.unique).toEqual([{ name: 'Rush', text: 'Moves 2 Spaces.', source: 'Charge' }]);
    expect(pending.roll.advantage.net).toBe(1);
    expect(pending.roll.terms.some((t) => t.label === 'Charge' && t.value === 2)).toBe(true);
    expect(pending.roll.terms.some((t) => t.label === 'Charge (d4)')).toBe(true);
    const cards = server.shared.chat.history().filter((m) => m.type === 'roll').map((m) => m.roll.title);
    expect(cards).toEqual(['Stance roll', 'Weapon Attack Roll']);
    expect(texts().some((t) => /Mira uses the Charge Stance: rolled -?\d+, band/.test(t))).toBe(true);
    // The Stance roll is d20 + Stances Mastery + Experience Modifier.
    const stanceCard = server.shared.chat.history().find((m) => m.roll?.title === 'Stance roll');
    expect(stanceCard.roll.terms.map((t) => t.label)).toEqual(['Mastery: Stances', 'Experience Modifier']);
  });

  it('the range check ignores the band, and no Stance is rolled while the player is still deciding', async () => {
    const { g, p, id } = await fight();
    await g.call('stance:save', { id: 'base:aries', stance: { learned: [id] } });
    const item = (await g.call('sheet:list', { characterId: id, list: 'items', action: 'add', name: 'Spear', weapon: { range: 0 } })).sheet.items[0];
    await g.call('sheet:list', { characterId: id, list: 'items', action: 'equip', id: item.id });
    const first = await attack(p, id, { stance: 'base:aries', weapon: { kind: 'item', itemId: item.id } });
    expect(first.needsConfirm).toBeTruthy();
    expect(server.shared.chat.history().filter((m) => m.type === 'roll')).toHaveLength(0);
  });
});

describe('an action Stance (used on its own)', () => {
  async function scene() {
    const g = await gm();
    const id = (await g.call('character:create', { name: 'Mira', type: 'pc' })).id;
    const p = await player(id);
    const sc = (await g.call('scene:create', { name: 'Arena', data: png() })).id;
    await g.call('scene:set_battle_image', { id: sc, data: png(), aspect: 2 });
    await g.call('scene:set_grid', { id: sc, cell: 0.1, ox: 0, oy: 0 });
    await g.call('scene:activate', { id: sc });
    await g.call('battle:mode', { mode: 'battle' });
    await g.call('picture:add', { characterId: id, data: png() });
    await g.call('battle:add', { characterId: id });
    const foe = (await g.call('character:create', { name: 'Ogre', type: 'npc' })).id;
    await g.call('picture:add', { characterId: foe, data: png() });
    const foeToken = (await g.call('battle:add', { characterId: foe })).id;
    return { g, p, id, foe, foeToken };
  }
  const sheetOf = async (g, id) => (await g.call('sheet:get', { characterId: id })).sheet;

  it('pays its Cost, rolls, and puts the band on the user and the targets; it cannot join an attack', async () => {
    const { g, p, id, foe, foeToken } = await scene();
    const band = { statuses: [{ key: 'burning', stacks: 1, dc: 99 }], selfStatuses: [{ key: 'hidden', stacks: 1 }], unique: [{ name: 'Glare', text: 'Everyone looks.' }] };
    await g.call('stance:save', { id: 'base:leo', stance: { name: 'Roar', kind: 'action', learned: [id], cost: { ap: 1 }, table: sameEverywhere(band) } });
    expect((await g.call('stance:list')).stances.find((s) => s.id === 'base:leo').kind).toBe('action');
    // A band that puts something on the targets needs a target first.
    expect(await p.call('stance:act', { characterId: id, stanceId: 'base:leo' })).toMatchObject({ ok: false, code: 'no_target' });
    await p.call('battle:target', { characterId: id, tokenId: foeToken });
    expect((await p.call('stance:act', { characterId: id, stanceId: 'base:leo' })).ok).toBe(true);
    const mine = await sheetOf(g, id);
    expect(mine.ap.current).toBe(3);
    expect(mine.statuses.hidden).toBe(1);
    expect((await sheetOf(g, foe)).statuses.burning).toBe(1);
    expect(server.shared.chat.history().some((m) => m.type === 'roll' && m.roll.title === 'Stance roll')).toBe(true);
    expect(texts().some((t) => /Roar: Glare\. Everyone looks\./.test(t))).toBe(true);
    expect(await p.call('attack:roll', { characterId: id, weapon: { kind: 'unarmed' }, enhancements: [], stance: 'base:leo' })).toMatchObject({ ok: false, code: 'bad_value' });
    // An attack Stance cannot be used on its own, and only who learned it can use it.
    await g.call('stance:save', { id: 'base:aries', stance: { learned: [id] } });
    expect(await p.call('stance:act', { characterId: id, stanceId: 'base:aries' })).toMatchObject({ ok: false, code: 'bad_value' });
    await g.call('stance:save', { id: 'base:leo', stance: { learned: [] } });
    expect(await p.call('stance:act', { characterId: id, stanceId: 'base:leo' })).toMatchObject({ ok: false, code: 'forbidden' });
  });

  it('a Help Die added afterwards to the Stance roll redoes its card: paid once, the roll raised', async () => {
    const { g, p, id } = await scene();
    const band = { selfStatuses: [{ key: 'hidden', stacks: 1 }] };
    await g.call('stance:save', { id: 'base:leo', stance: { name: 'Roar', kind: 'action', learned: [id], cost: { ap: 1 }, table: sameEverywhere(band) } });
    expect((await p.call('stance:act', { characterId: id, stanceId: 'base:leo' })).ok).toBe(true);
    const rollMsg = server.shared.chat.history().find((m) => m.type === 'roll' && m.roll.title === 'Stance roll');
    const before = structuredClone(rollMsg.roll);
    const first = server.shared.chat.history().find((m) => m.type === 'effects' && m.kind === 'action');
    await g.call('sheet:list', { characterId: id, list: 'helpDice', action: 'add', sides: 10 });
    expect((await p.call('roll:help', { messageId: rollMsg.id, characterId: id, place: 0 })).ok).toBe(true);
    const cards = server.shared.chat.history().filter((m) => m.type === 'effects' && m.kind === 'action');
    expect(cards).toHaveLength(2);
    expect(cards[0].status).toBe('replaced');
    expect(cards[1].status).toBe('applied');
    expect(cards[1].id).not.toBe(first.id);
    const now = server.shared.chat.history().find((m) => m.id === rollMsg.id).roll;
    expect(now.total).toBeGreaterThan(before.total); // raised by the die
    expect(now.dice).toEqual(before.dice); // the same d20
    expect(server.shared.chat.history().filter((m) => m.type === 'roll' && m.roll.title === 'Stance roll')).toHaveLength(1);
    const sheet = (await g.call('sheet:get', { characterId: id })).sheet;
    expect(sheet.ap.current).toBe(3);
    expect(sheet.statuses.hidden).toBe(1);
  });

  it('with Stance details hidden the players get blurred chat cards and the GM the whole ones; turning it off sends the chat again', async () => {
    const { g, p, id, foeToken } = await scene();
    const band = { selfStatuses: [{ key: 'hidden', stacks: 1 }], unique: [{ name: 'Glare', text: 'Everyone looks.' }] };
    await g.call('stance:save', { id: 'base:leo', stance: { name: 'Roar', kind: 'action', learned: [id], table: sameEverywhere(band) } });
    await p.call('battle:target', { characterId: id, tokenId: foeToken });
    expect((await g.call('lock:toggle', { key: 'hide:stances' })).locks).toContain('hide:stances');
    const seen = { gm: [], player: [] };
    g.on('chat:message', (m) => seen.gm.push(m));
    p.on('chat:message', (m) => seen.player.push(m));
    expect((await p.call('stance:act', { characterId: id, stanceId: 'base:leo' })).ok).toBe(true);
    await new Promise((r) => setTimeout(r, 50));
    const roll = (list) => list.find((m) => m.type === 'roll');
    const card = (list) => list.find((m) => m.type === 'effects');
    expect(roll(seen.gm).roll.title).toBe('Stance roll');
    expect(roll(seen.gm).redacted).toBeUndefined();
    expect(roll(seen.player)).toMatchObject({ redacted: true, roll: { title: '', terms: [], total: roll(seen.gm).roll.total } });
    expect(JSON.stringify(card(seen.gm))).toContain('Roar');
    expect(card(seen.player).redacted).toBe(true);
    expect(JSON.stringify(card(seen.player))).not.toContain('Roar');
    expect(JSON.stringify(card(seen.player))).not.toContain('Glare');
    // The history a player loads is blurred too, the GM's is not.
    expect(JSON.stringify((await p.call('chat:get')).messages)).not.toContain('Roar');
    expect(JSON.stringify((await g.call('chat:get')).messages)).toContain('Roar');
    // Turning the hide off sends the players their chat again, plain.
    const replaced = new Promise((resolve) => p.once('chat:replaced', resolve));
    await g.call('lock:toggle', { key: 'hide:stances' });
    expect(JSON.stringify((await replaced).messages)).toContain('Roar');
  });
});

describe('band Effects, the next attack, and Applies Once', () => {
  async function arena() {
    const g = await gm();
    const id = (await g.call('character:create', { name: 'Mira', type: 'pc' })).id;
    const p = await player(id);
    const sc = (await g.call('scene:create', { name: 'Arena', data: png() })).id;
    await g.call('scene:set_battle_image', { id: sc, data: png(), aspect: 2 });
    await g.call('scene:set_grid', { id: sc, cell: 0.1, ox: 0, oy: 0 });
    await g.call('scene:activate', { id: sc });
    await g.call('battle:mode', { mode: 'battle' });
    const add = async (cid) => {
      await g.call('picture:add', { characterId: cid, data: png() });
      return (await g.call('battle:add', { characterId: cid })).id;
    };
    const miraToken = await add(id);
    const ogre = (await g.call('character:create', { name: 'Ogre', type: 'npc' })).id;
    const ogreToken = await add(ogre);
    const bat = (await g.call('character:create', { name: 'Bat', type: 'npc' })).id;
    await add(bat);
    return { g, p, id, miraToken, ogre, ogreToken, bat };
  }
  const sheetOf = async (g, id) => (await g.call('sheet:get', { characterId: id })).sheet;
  const hitWith = async (s, attacker, tokenId) => {
    await s.call('battle:target', { characterId: attacker, tokenId, only: true });
    return s.call('attack:roll', { characterId: attacker, weapon: { kind: 'unarmed' }, enhancements: [] });
  };

  it('an Applies Once Effect on the user ends after the next attack against them', async () => {
    const { g, p, id, miraToken, ogre } = await arena();
    const guard = { name: 'Guard', once: true, parts: [{ type: 'defence', physical: 3 }] };
    await g.call('stance:save', { id: 'base:leo', stance: { kind: 'action', learned: [id], table: sameEverywhere({ inline: [{ to: 'self', def: guard }] }) } });
    expect((await p.call('stance:act', { characterId: id, stanceId: 'base:leo' })).ok).toBe(true);
    expect((await sheetOf(g, id)).effects.find((e) => e.name === 'Guard')).toMatchObject({ once: { by: null } });
    expect((await hitWith(g, ogre, miraToken)).ok).toBe(true);
    expect((await sheetOf(g, id)).effects.some((e) => e.name === 'Guard')).toBe(false);
  });

  it("one put on a target by the user ends only after the user's next attack on it; the band's attack numbers wait for that attack", async () => {
    const { g, p, id, ogre, ogreToken, bat } = await arena();
    const mark = { name: 'Marked', once: true, parts: [{ type: 'defence', physical: -2 }] };
    await g.call('stance:save', { id: 'base:leo', stance: { kind: 'action', name: 'Roar', learned: [id], table: sameEverywhere({ bonus: 2, inline: [{ to: 'target', def: mark }] }) } });
    await p.call('battle:target', { characterId: id, tokenId: ogreToken, only: true });
    expect((await p.call('stance:act', { characterId: id, stanceId: 'base:leo' })).ok).toBe(true);
    expect((await sheetOf(g, ogre)).effects.find((e) => e.name === 'Marked')).toMatchObject({ once: { by: id } });
    expect((await sheetOf(g, id)).nextAttack).toMatchObject({ name: 'Roar', effect: { bonus: 2 } });
    // Somebody else's attack does not use it up.
    await hitWith(g, bat, ogreToken);
    expect((await sheetOf(g, ogre)).effects.some((e) => e.name === 'Marked')).toBe(true);
    // The user's attack does, and takes the kept +2 with it.
    const seen = new Promise((resolve) => g.once('attack:pending', resolve));
    expect((await hitWith(p, id, ogreToken)).ok).toBe(true);
    const pending = await seen;
    expect(pending.roll.terms.some((t) => t.label === 'Roar' && t.value === 2)).toBe(true);
    expect((await sheetOf(g, ogre)).effects.some((e) => e.name === 'Marked')).toBe(false);
    expect((await sheetOf(g, id)).nextAttack).toBeNull();
  });

  it('an attack Stance puts the Effects made in its band on, like the library ones', async () => {
    const { g, p, id, ogre, ogreToken } = await arena();
    const daze = { name: 'Shaken', parts: [{ type: 'roll', scope: 'all', bonus: -1 }] };
    await g.call('stance:save', { id: 'base:aries', stance: { learned: [id], table: sameEverywhere({ inline: [{ to: 'target', def: daze }] }) } });
    const seen = new Promise((resolve) => g.once('attack:pending', resolve));
    await p.call('battle:target', { characterId: id, tokenId: ogreToken, only: true });
    expect((await p.call('attack:roll', { characterId: id, weapon: { kind: 'unarmed' }, enhancements: [], stance: 'base:aries' })).ok).toBe(true);
    const pending = await seen;
    expect(pending.effectGrants.map((x) => x.def.name)).toContain('Shaken');
    await g.call('attack:apply', { id: pending.id, total: 20, base: pending.base, kind: pending.kind, ap: pending.ap, statuses: [] });
    expect((await sheetOf(g, ogre)).effects.some((e) => e.name === 'Shaken')).toBe(true);
  });
});
