import { describe, it, expect, beforeAll, afterAll, beforeEach } from 'vitest';
import { attackMenu, change, fixNatural, beginFight } from './attackKit.js';
import { io as connect } from 'socket.io-client';
import { createDb, initSchema } from '../db.js';
import { createServer } from '../app.js';
import { hitResult, computeTarget } from '../../shared/damage.js';
import { tokenInTemplate, tokensInTemplate } from '../../shared/templates.js';
import { planAttack, enhancementCatalog, tokenDistance, normalizeEnhancement } from '../../shared/arcane.js';
import { normalizeSheet, updateSheet } from '../sheet.js';

describe('hit severity', () => {
  const at = (total, defence, natural = 10, critThreshold) => hitResult({ total, defence, natural, critThreshold });

  it('misses below the Defence and steps up every 5 points', () => {
    expect(at(11, 12)).toMatchObject({ severity: 'miss', hit: false, bonus: 0 });
    expect(at(12, 12)).toMatchObject({ severity: 'hit', bonus: 0 });
    expect(at(16, 12)).toMatchObject({ severity: 'hit', bonus: 0 });
    expect(at(17, 12)).toMatchObject({ severity: 'heavy', bonus: 1 });
    expect(at(21, 12)).toMatchObject({ severity: 'heavy', bonus: 1 });
    expect(at(22, 12)).toMatchObject({ severity: 'brutal', bonus: 2 });
  });

  it('a critical always hits and adds 2 on top of the severity', () => {
    expect(at(5, 12, 20)).toMatchObject({ hit: true, critical: true, bonus: 2, label: 'Critical Hit (Hit)' });
    expect(at(22, 12, 20)).toMatchObject({ severity: 'brutal', bonus: 4 });
    expect(at(30, 12, 19, 19)).toMatchObject({ critical: true });
    expect(at(30, 12, 19)).toMatchObject({ critical: false });
  });

  it('a natural 1 always misses, unless the GM set the total', () => {
    expect(at(25, 12, 1).hit).toBe(false);
    expect(hitResult({ total: 25, natural: 1, defence: 12, fumble: false }).severity).toBe('brutal');
  });
});

describe('damage per target', () => {
  const base = { total: 17, natural: 10, defence: 12, base: 4, kind: 'fire' };

  it('is base + severity, then the resistance table', () => {
    expect(computeTarget(base)).toMatchObject({ raw: 5, damage: 5 });
    expect(computeTarget({ ...base, resistance: { flat: 2, half: true } })).toMatchObject({ raw: 5, damage: 2 }); // 5 - 2 = 3, half rounds up
    expect(computeTarget({ ...base, resistance: { immunity: true } }).damage).toBe(0);
    expect(computeTarget({ ...base, resistance: { consumption: true } })).toMatchObject({ damage: 0, heal: 3 });
  });

  it('true damage ignores resistances; an override replaces the number', () => {
    expect(computeTarget({ ...base, kind: 'true', resistance: { immunity: true } }).damage).toBe(5);
    expect(computeTarget({ ...base, override: 9 })).toMatchObject({ damage: 9, overridden: true, raw: 5 });
  });

  it('a miss does nothing', () => {
    expect(computeTarget({ ...base, total: 3 })).toMatchObject({ hit: false, damage: 0, raw: 0 });
  });
});

describe('areas', () => {
  const grid = { cell: 0.1, ox: 0, oy: 0 };
  const aspect = 2; // 10 x 5 squares
  const tok = (col, row, size = 1) => ({ col, row, size });
  const centre = (col, row) => ({ x: col + 0.5, y: row + 0.5 }); // a template placed on a square's middle

  it('a circle takes the tokens within its radius', () => {
    const t = { shape: 'circle', ...centre(4, 2), size: 2, angle: 0 };
    expect(tokenInTemplate(t, tok(4, 2), grid, aspect, 0)).toBe(true);
    expect(tokenInTemplate(t, tok(6, 2), grid, aspect, 0)).toBe(true); // exactly 2 squares away
    expect(tokenInTemplate(t, tok(7, 2), grid, aspect, 0)).toBe(false);
    expect(tokenInTemplate(t, tok(4, 0), grid, aspect, 0)).toBe(true);
  });

  it('a square is centred on its point', () => {
    const t = { shape: 'square', ...centre(4, 2), size: 2, angle: 0 };
    expect(tokenInTemplate(t, tok(5, 3), grid, aspect, 0)).toBe(true);
    expect(tokenInTemplate(t, tok(6, 2), grid, aspect, 0)).toBe(false);
  });

  it('an arc is a 180 degree half circle', () => {
    const t = { shape: 'arc', ...centre(4, 2), size: 3, angle: 0 };
    expect(tokenInTemplate(t, tok(6, 2), grid, aspect, 0)).toBe(true);
    expect(tokenInTemplate(t, tok(5, 4), grid, aspect, 0)).toBe(true); // 45 degrees down
    expect(tokenInTemplate(t, tok(4, 4), grid, aspect, 0)).toBe(true); // straight down: the edge of the half circle
    expect(tokenInTemplate(t, tok(3, 2), grid, aspect, 0)).toBe(false); // behind
    expect(tokenInTemplate(t, tok(8, 2), grid, aspect, 0)).toBe(false); // too far
  });

  it('a line runs one square wide in its direction', () => {
    const t = { shape: 'line', ...centre(1, 2), size: 4, angle: 0 };
    expect(tokensInTemplate(t, [tok(2, 2), tok(5, 2), tok(6, 2), tok(3, 3)], grid, aspect, 0).map((x) => x.col)).toEqual([2, 5]);
  });

  it('a cone is a 90 degree wedge', () => {
    const t = { shape: 'cone', ...centre(1, 2), size: 4, angle: 0 };
    expect(tokenInTemplate(t, tok(4, 2), grid, aspect, 0)).toBe(true);
    expect(tokenInTemplate(t, tok(3, 4), grid, aspect, 0)).toBe(true); // 45 degrees down
    expect(tokenInTemplate(t, tok(2, 4), grid, aspect, 0)).toBe(false); // steeper than 45
    expect(tokenInTemplate(t, tok(0, 2), grid, aspect, 0)).toBe(false); // behind
    expect(tokenInTemplate({ ...t, angle: 90 }, tok(1, 4), grid, aspect, 0)).toBe(true);
  });

  it('is slightly biased towards counting more tokens: a centre up to a quarter square outside still counts', () => {
    const circle = { shape: 'circle', ...centre(4, 2), size: 2, angle: 0 };
    // A token centred 2.2 squares away: out with no margin, in with the default.
    const near = { col: 6.2, row: 2, size: 1 };
    expect(tokenInTemplate(circle, near, grid, aspect, 0)).toBe(false);
    expect(tokenInTemplate(circle, near, grid, aspect)).toBe(true);
    expect(tokenInTemplate(circle, { col: 6.6, row: 2, size: 1 }, grid, aspect)).toBe(false); // 2.6: too far
    const cone = { shape: 'cone', ...centre(2, 2), size: 4, angle: 0 };
    expect(tokenInTemplate(cone, { col: 4, row: 4.2, size: 1 }, grid, aspect)).toBe(true); // just outside the wedge edge
    expect(tokenInTemplate(cone, { col: 3, row: 4, size: 1 }, grid, aspect)).toBe(false); // clearly outside
    const line = { shape: 'line', ...centre(1, 2), size: 4, angle: 0 };
    expect(tokenInTemplate(line, { col: 3, row: 2.7, size: 1 }, grid, aspect)).toBe(true); // 0.7 square beside a 1 wide line
    expect(tokenInTemplate(line, { col: 3, row: 3.2, size: 1 }, grid, aspect)).toBe(false);
  });
});

// ---- sockets --------------------------------------------------------------------------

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
const gm = async () => {
  const s = await client();
  await s.call('identity:set', { role: 'gm' });
  return s;
};
const player = async (characterId) => {
  const s = await client();
  await s.call('identity:set', { role: 'player', characterId });
  return s;
};

async function battleScene(g) {
  const id = (await g.call('scene:create', { name: 'Arena', data: png() })).id;
  await g.call('scene:set_battle_image', { id, data: png(), aspect: 2 });
  await g.call('scene:set_grid', { id, cell: 0.1, ox: 0, oy: 0 });
  await g.call('scene:activate', { id });
  await g.call('battle:mode', { mode: 'battle' });
}
async function fighter(g, name, type = 'pc') {
  const id = (await g.call('character:create', { name, type })).id;
  await g.call('picture:add', { characterId: id, data: png() });
  const token = (await g.call('battle:add', { characterId: id })).id;
  return { id, token };
}
const sheetOf = async (g, id) => (await g.call('sheet:get', { characterId: id })).sheet;
const texts = () => server.shared.chat.history().filter((m) => m.type === 'text' || m.type === 'effects').map((m) => m.text);
const nextPending = (g) => attackMenu(server, g);

async function setup() {
  const g = await gm();
  await battleScene(g);
  const a = await fighter(g, 'Aria');
  const o = await fighter(g, 'Ogre', 'npc');
  await g.call('sheet:set', { characterId: o.id, path: 'hp.max', value: 30 });
  await g.call('sheet:set', { characterId: o.id, path: 'hp.current', value: 30 });
  await g.call('sheet:set', { characterId: o.id, path: 'defence.physical', value: 12 });
  const p = await player(a.id);
  return { g, a, o, p };
}
const roll = (ctx, extra = {}) => ctx.p.call('attack:roll', { characterId: ctx.a.id, weapon: { kind: 'unarmed' }, enhancements: [], ...extra });

describe('rolling an attack', () => {
  it('rolls the weapon, shows the number to beat, posts it in the chat and applies it at once', async () => {
    const ctx = await setup();
    await beginFight(ctx.g);
    const { g, a, o, p } = ctx;
    await p.call('battle:target', { characterId: a.id, tokenId: o.token });
    const seen = nextPending(g);
    const r = await roll(ctx);
    expect(r.ok).toBe(true);
    const pending = await seen;
    expect(pending).toMatchObject({ characterId: a.id, weaponName: 'Unarmed Attack', ap: 1, base: 0, kind: 'bludgeoning', defenceKind: 'physical', attackerTokenId: a.token, targets: [o.token] });
    expect(pending.roll.title).toBe('Weapon Attack Roll');
    expect(pending.roll.against).toEqual({ label: 'Physical Defence', targets: [{ name: 'Ogre', value: 12 }] });
    const card = server.shared.chat.history().find((m) => m.type === 'roll');
    expect(card.roll.against.targets[0]).toEqual({ name: 'Ogre', value: 12 });
    expect(server.shared.chat.history().filter((m) => m.type === 'effects')).toMatchObject([{ kind: 'attack', status: 'applied', editable: true }]);
    expect((await sheetOf(g, a.id)).ap.current).toBe(3);
  });

  it('needs a target, a real weapon, enough AP, and only the owner rolls', async () => {
    const ctx = await setup();
    await beginFight(ctx.g);
    const { g, a, o, p } = ctx;
    expect(await roll(ctx)).toMatchObject({ ok: false, code: 'no_target' });
    await p.call('battle:target', { characterId: a.id, tokenId: o.token });
    expect(await p.call('attack:roll', { characterId: o.id, weapon: { kind: 'unarmed' }, enhancements: [] })).toMatchObject({ ok: false, code: 'forbidden' });
    expect(await roll(ctx, { weapon: { kind: 'item', itemId: 'nope' } })).toMatchObject({ ok: false, code: 'bad_value' });
    expect(await roll(ctx, { enhancements: [{ id: 'nope', count: 1 }] })).toMatchObject({ ok: false, code: 'bad_value' });
    expect(await roll(ctx, { enhancements: [{ id: 'default:power', count: 11 }] })).toMatchObject({ ok: false, code: 'bad_value' });
    await g.call('sheet:set', { characterId: a.id, path: 'ap.current', value: 1 });
    expect(await roll(ctx, { enhancements: [{ id: 'default:power', count: 1 }] })).toMatchObject({ ok: false, code: 'no_ap' });
    expect((await roll(ctx)).ok).toBe(true);
  });

  it('every selected target goes on the attack', async () => {
    const ctx = await setup();
    const { a, o, p } = ctx;
    const b = await fighter(ctx.g, 'Bandit', 'npc');
    await p.call('battle:target', { characterId: a.id, tokenId: o.token });
    await p.call('battle:target', { characterId: a.id, tokenId: b.token });
    const seen = nextPending(ctx.g);
    await ctx.g.call('sheet:set', { characterId: a.id, path: 'unarmed', value: { defence: 'mental' } });
    await roll(ctx);
    const pending = await seen;
    expect(pending.targets).toEqual([o.token, b.token]);
    expect(pending.roll.against.label).toBe('Mental Defence');
    expect(pending.roll.against.targets.map((t) => t.name)).toEqual(['Ogre', 'Bandit']);
  });
});

describe('changing an attack on its card', () => {
  async function pendingAttack(ctx, tokenIds = [ctx.o.token]) {
    for (const t of tokenIds) await ctx.p.call('battle:target', { characterId: ctx.a.id, tokenId: t });
    const seen = nextPending(ctx.g);
    await roll(ctx);
    return seen;
  }
  const card = (pending, extra = {}) => ({ id: pending.id, total: 20, base: 4, kind: 'fire', ap: 1, ...extra });

  it('shows what the card needs about a target', async () => {
    const ctx = await setup();
    await ctx.g.call('sheet:set', { characterId: ctx.o.id, path: 'resistances.fire', value: { flat: 2 } });
    const { targets } = await ctx.g.call('attack:targets', { tokenIds: [ctx.o.token, 99999] });
    expect(targets).toHaveLength(1);
    expect(targets[0]).toMatchObject({ name: 'Ogre', sheet: true, defence: { physical: 12 }, hp: { current: 30, max: 30 }, resistances: { fire: { flat: 2 } } });
  });

  it('applies damage through resistances, statuses, AP and a chat line', async () => {
    const ctx = await setup();
    await ctx.g.call('sheet:set', { characterId: ctx.o.id, path: 'resistances.fire', value: { flat: 2 } });
    const pending = await pendingAttack(ctx);
    await fixNatural(server, ctx.g, pending, 10); // the die is random; keep out of the crit and natural 1 rules
    const r = await change(ctx.g, pending, card(pending, { statuses: [{ key: 'burning', stacks: 2, dc: 99 }] }));
    expect(r.ok).toBe(true);
    // 20 vs 12: difference 8, a Heavy Hit: 4 + 1 = 5, fire resistance 2 leaves 3.
    const ogre = await sheetOf(ctx.g, ctx.o.id);
    expect(ogre.hp.current).toBe(27);
    expect(ogre.statuses.burning).toBe(2);
    expect((await sheetOf(ctx.g, ctx.a.id)).ap.current).toBe(3);
    const line = texts().filter((t) => /Aria attacks with/.test(t)).at(-1);
    expect(line).toMatch(/Ogre: 20 vs Physical Defence 12: Heavy Hit/);
    expect(line).toMatch(/HP 30 to 27/);
    expect(ctx.g && server.shared.chat.history().filter((m) => m.type === 'effects' && m.status === 'applied')).toHaveLength(1);
  });

  it('a miss changes nothing but still costs AP; nothing is applied twice', async () => {
    const ctx = await setup();
    const pending = await pendingAttack(ctx);
    await fixNatural(server, ctx.g, pending, 10);
    const miss = card(pending, { total: 3, statuses: [{ key: 'burning', stacks: 1 }] });
    expect((await change(ctx.g, pending, miss)).ok).toBe(true);
    const ogre = await sheetOf(ctx.g, ctx.o.id);
    expect(ogre.hp.current).toBe(30);
    expect(ogre.statuses.burning).toBeUndefined();
    expect((await sheetOf(ctx.g, ctx.a.id)).ap.current).toBe(3);
    expect(texts().some((t) => /Miss/.test(t))).toBe(true);
    // The card it came from was replaced: only the new one can be changed.
    expect(await change(ctx.g, pending, miss)).toMatchObject({ ok: false, code: 'not_found' });
  });

  it('hits every selected target, a temp NPC uses a fixed Defence, and a natural 1 exposes the attacker', async () => {
    const ctx = await setup();
    const d = (await ctx.g.call('temp_npc:create', { name: 'Dummy' })).id;
    await ctx.g.call('picture:add', { tempNpcId: d, data: png() });
    const dummy = (await ctx.g.call('battle:add', { tempNpcId: d })).id;
    const pending = await pendingAttack(ctx, [ctx.o.token, dummy]);
    await fixNatural(server, ctx.g, pending, 1);
    const r = await change(ctx.g, pending, card(pending, { total: 25 }));
    expect(r.ok).toBe(true);
    expect((await sheetOf(ctx.g, ctx.o.id)).hp.current).toBe(24); // Brutal Hit: 4 + 2 = 6
    expect(texts().some((t) => /Dummy: .*Physical Defence 10.*temporary NPC/.test(t))).toBe(true);
    expect((await sheetOf(ctx.g, ctx.a.id)).statuses.exposed).toBe(1);
  });

  it('is GM only, cannot change targets, and rejects bad numbers', async () => {
    const ctx = await setup();
    const pending = await pendingAttack(ctx);
    const before = (await sheetOf(ctx.g, ctx.o.id)).hp.current;
    expect(await change(ctx.p, pending, card(pending))).toMatchObject({ ok: false, code: 'forbidden' });
    expect(await change(ctx.g, pending, card(pending, { kind: 'love' }))).toMatchObject({ ok: false, code: 'bad_value' });
    expect(await change(ctx.g, pending, card(pending, { base: -1 }))).toMatchObject({ ok: false, code: 'bad_value' });
    expect(await change(ctx.g, pending, card(pending, { statuses: [{ key: 'nope', stacks: 1 }] }))).toMatchObject({ ok: false, code: 'bad_value' });
    // Nothing was consumed by the failures, and a target list in the payload is ignored.
    expect(server.shared.chat.history().find((m) => m.id === pending.card).status).toBe('applied');
    expect((await sheetOf(ctx.g, ctx.o.id)).hp.current).toBe(before);
    const other = await fighter(ctx.g, 'Bystander', 'npc');
    await ctx.g.call('sheet:set', { characterId: other.id, path: 'hp.max', value: 10 });
    await ctx.g.call('sheet:set', { characterId: other.id, path: 'hp.current', value: 10 });
    await change(ctx.g, pending, card(pending, { targets: [{ tokenId: other.token, defenceKind: 'physical', defence: 0 }] }));
    expect((await sheetOf(ctx.g, other.id)).hp.current).toBe(10);
    expect((await sheetOf(ctx.g, ctx.o.id)).hp.current).toBeLessThan(30);
  });

  it('a reverted attack can be applied again from its card, with the same dice', async () => {
    const ctx = await setup();
    await beginFight(ctx.g);
    const pending = await pendingAttack(ctx);
    const natural = pending.roll.natural;
    expect((await ctx.g.call('effects:revert', { messageId: pending.card })).ok).toBe(true);
    expect((await sheetOf(ctx.g, ctx.a.id)).ap.current).toBe(4);
    expect(await ctx.g.call('effects:edit', { messageId: pending.card })).toMatchObject({ ok: true, menu: { applied: false } });
    const r = await change(ctx.g, pending, { base: 3 });
    expect(r.ok).toBe(true);
    const again = await nextPending(ctx.g);
    expect(again).toMatchObject({ card: r.messageId, applied: true, base: 3 });
    expect(again.roll.natural).toBe(natural);
    expect((await sheetOf(ctx.g, ctx.a.id)).ap.current).toBe(3);
  });

  it('the same action made after a Revert rolls the same dice, once; another action in between forgets them', async () => {
    const ctx = await setup();
    await ctx.p.call('battle:target', { characterId: ctx.a.id, tokenId: ctx.o.token });
    await ctx.g.call('sheet:list', { characterId: ctx.a.id, list: 'helpDice', action: 'add', sides: 8 });
    const rolls = () => server.shared.chat.history().filter((m) => m.type === 'roll' && m.roll.title === 'Weapon Attack Roll').map((m) => m.roll);
    // Two d20s (Advantage) and a Help Die, so a lucky match by chance is rare.
    const go = (extra) => roll(ctx, { advantage: 1, ...extra });
    const first = await go({ help: [0] });
    await ctx.g.call('effects:revert', { messageId: first.card });
    expect((await sheetOf(ctx.g, ctx.a.id)).helpDice).toEqual([8]); // the Help Die came back
    const part = (m) => m.blocks[0].rows.find((r) => /lands on the/.test(r.key)).params.part.t;
    const second = await go({ help: [0] });
    expect(rolls()[1].dice).toEqual(rolls()[0].dice);
    expect(rolls()[1].total).toBe(rolls()[0].total);
    const msg = (id) => server.shared.chat.history().find((m) => m.id === id);
    expect(part(msg(second.card))).toBe(part(msg(first.card)));
    // Reverted again, but a Basic Action comes first: the next attack rolls fresh dice. Four d20s agree by chance once in 160000.
    await ctx.g.call('effects:revert', { messageId: second.card });
    await ctx.g.call('basic:use', { characterId: ctx.a.id, actionId: 'default:dodge' });
    const third = await go({ advantage: 3 });
    const before = rolls().at(-1).dice;
    await ctx.g.call('effects:revert', { messageId: third.card });
    await ctx.g.call('basic:use', { characterId: ctx.a.id, actionId: 'default:dodge' });
    await go({ advantage: 3 });
    expect(rolls().at(-1).dice).not.toEqual(before);
  });
});

// ---- weapons and Enhancements ------------------------------------------------------------

describe('planning an attack from a weapon and Enhancements', () => {
  // The bow is held (a weapon item is used only while held).
  const sheet = () => normalizeSheet({ ap: { current: 4 }, items: [{ id: 'bow', name: 'Bow', uses: { current: 3, max: 3 }, weapon: { base: 3, kind: 'piercing', range: 6, ap: 2 }, equipped: { parts: ['right_hand'] } }, { id: 'ammo', name: 'Arrows', uses: { current: 2, max: 5 } }] });
  const plan = (choice, s = sheet(), globals = []) => planAttack(s, enhancementCatalog(globals.map((e) => normalizeEnhancement(e, e.id)), s), choice);

  it('adds up damage, AP and Advantage of the chosen Enhancements', () => {
    const r = plan({ weapon: { kind: 'item', itemId: 'bow' }, enhancements: [{ id: 'default:power', count: 2 }, { id: 'default:precise', count: 1 }] });
    expect(r).toMatchObject({ ok: true, ap: 5, base: 5, kind: 'piercing', range: 6, defence: 'physical' });
    // Its Advantage is a named source on the roll (the chat card says "Precise Attack", not "Manual").
    expect(r.levels).toEqual([{ label: 'Precise Attack', levels: 1 }]);
    expect(r.chosen.map((e) => e.count)).toEqual([2, 1]);
  });

  it('a weapon item must be held to attack with it', () => {
    const s = sheet();
    s.items[0].equipped = null;
    expect(plan({ weapon: { kind: 'item', itemId: 'bow' } }, s)).toMatchObject({ ok: false, error: 'Hold {name} to attack with it.' });
  });

  it('Unarmed is always there: 0 Bludgeoning for 1 AP', () => {
    expect(plan({ weapon: { kind: 'unarmed' } })).toMatchObject({ ok: true, ap: 1, base: 0, kind: 'bludgeoning' });
    expect(defaultSheetHasUnarmed()).toBe(true);
  });

  it('a Singular Enhancement can be used once; costs must be payable', () => {
    const single = { id: 'g1', name: 'Snipe', repeatable: false, cost: { item: { itemId: 'ammo', uses: 2 } }, effect: { range: 4, statuses: [{ key: 'burning', stacks: 2 }] } };
    expect(plan({ weapon: { kind: 'unarmed' }, enhancements: [{ id: 'g1', count: 2 }] }, sheet(), [single]).ok).toBe(false);
    const r = plan({ weapon: { kind: 'item', itemId: 'bow' }, enhancements: [{ id: 'g1', count: 1 }] }, sheet(), [single]);
    expect(r).toMatchObject({ ok: true, range: 10, costs: { items: [{ itemId: 'ammo', uses: 2 }] }, statuses: [{ key: 'burning', stacks: 2 }] });
    const poor = normalizeSheet({ ...sheet(), items: [{ id: 'ammo', name: 'Arrows', uses: { current: 1, max: 5 } }] });
    expect(plan({ weapon: { kind: 'unarmed' }, enhancements: [{ id: 'g1', count: 1 }] }, poor, [single]).ok).toBe(false);
    const none = normalizeSheet({ ...sheet(), items: [{ id: 'ammo', name: 'Arrows', uses: null }] });
    expect(plan({ weapon: { kind: 'unarmed' }, enhancements: [{ id: 'g1', count: 1 }] }, none, [single])).toMatchObject({ ok: false, error: '{name} has no uses.' });
  });

  it('measures Spaces between tokens, in the air by Pythagoras', () => {
    const a = { col: 0, row: 0, size: 1, height: 0 };
    expect(tokenDistance(a, { col: 3, row: 0, size: 1, height: 0 })).toBe(3);
    expect(tokenDistance(a, { col: 2, row: 2, size: 1, height: 0 })).toBe(3); // one diagonal costs 2
    expect(tokenDistance(a, { col: 3, row: 0, size: 1, height: 4 })).toBe(5);
    expect(tokenDistance(a, { col: 1, row: 0, size: 1, height: 1 })).toBe(1); // 1.41 rounds to 1
    // A token left between squares counts as standing on its nearest square while the grid is on.
    expect(tokenDistance(a, { col: 2.6, row: 0.2, size: 1, height: 0 })).toBe(3);
    // With the grid off it is the straight line between the centres, rounded to a whole Space.
    expect(tokenDistance(a, { col: 3, row: 0, size: 1, height: 0 }, true)).toBe(3);
    expect(tokenDistance(a, { col: 2, row: 2, size: 1, height: 0 }, true)).toBe(3); // 2.83
    expect(tokenDistance(a, { col: 6, row: 6, size: 1, height: 0 }, true)).toBe(8); // 8.49, where the squares rule counts 9
    expect(tokenDistance(a, { col: 6, row: 6, size: 1, height: 0 })).toBe(9);
    expect(tokenDistance(a, { col: 0.5, row: 0, size: 2, height: 0 }, true)).toBe(1); // centre to centre: 1.12
    expect(tokenDistance(a, { col: 3, row: 0, size: 1, height: 4 }, true)).toBe(5);
  });
});

const defaultSheetHasUnarmed = () => normalizeSheet({}).unarmed.kind === 'bludgeoning';

describe('attacking with weapons and Enhancements', () => {
  // Added and held in the right hand.
  const addBow = async (g, id, weapon = {}) => {
    const r = await g.call('sheet:list', { characterId: id, list: 'items', action: 'add', name: 'Bow', usesMax: 3, weapon: { base: 3, kind: 'piercing', range: 6, ...weapon } });
    const bow = r.sheet.items[r.sheet.items.length - 1];
    return g.call('sheet:list', { characterId: id, list: 'items', action: 'equip', id: bow.id, hand: 'right_hand' });
  };

  it('rolls a weapon with its Dice Roll Bonus, and applies its Unique Effect and item cost', async () => {
    const ctx = await setup();
    await beginFight(ctx.g);
    const { g, a, o, p } = ctx;
    const item = (await addBow(g, a.id, { dice: [{ sides: 6, sign: 1 }], unique: [{ name: 'Pin', text: 'It cannot move.' }] })).sheet.items[0];
    const ammo = (await g.call('sheet:list', { characterId: a.id, list: 'items', action: 'add', name: 'Arrows', usesMax: 5 })).sheet.items[1];
    await g.call('arcane:enhancement:save', { enhancement: { name: 'Volley', repeatable: true, cost: { ap: 1, item: { itemId: ammo.id, uses: 2 } }, effect: { damage: 2 } } });
    const volley = (await g.call('arcane:enhancements')).enhancements[0];
    await p.call('battle:target', { characterId: a.id, tokenId: o.token });
    const seen = nextPending(g);
    expect((await roll(ctx, { weapon: { kind: 'item', itemId: item.id }, enhancements: [{ id: volley.id, count: 2 }] })).ok).toBe(true);
    const pending = await seen;
    expect(pending).toMatchObject({ weaponName: 'Bow', ap: 3, base: 7, kind: 'piercing' });
    expect(pending.roll.terms.some((t) => t.label === 'Bow (d6)' && Math.abs(t.value) >= 1 && Math.abs(t.value) <= 6)).toBe(true);
    await fixNatural(server, g, pending, 10);
    expect((await change(g, pending, { total: 20, base: 7, kind: 'piercing', ap: 3, statuses: [] })).ok).toBe(true);
    const after = await sheetOf(g, a.id);
    expect(after.ap.current).toBe(1);
    expect(after.items.find((i) => i.id === ammo.id).uses.current).toBe(1);
    expect(texts().some((t) => /Pin\. It cannot move\./.test(t))).toBe(true);
    expect(texts().some((t) => /Spends 4 uses of Arrows/.test(t))).toBe(true);
  });

  it('asks before shooting a target out of range, and shoots anyway when told', async () => {
    const ctx = await setup();
    const { g, a, o, p } = ctx;
    const item = (await addBow(g, a.id, { range: 0 })).sheet.items[0];
    await p.call('battle:target', { characterId: a.id, tokenId: o.token });
    const first = await roll(ctx, { weapon: { kind: 'item', itemId: item.id } });
    expect(first).toMatchObject({ ok: true, needsConfirm: { range: 0 } });
    expect(first.needsConfirm.targets[0]).toMatchObject({ name: 'Ogre', distance: 1 });
    const attacks = () => server.shared.chat.history().filter((m) => m.type === 'effects');
    expect(attacks()).toHaveLength(0);
    expect((await roll(ctx, { weapon: { kind: 'item', itemId: item.id }, confirmRange: true })).ok).toBe(true);
    expect(attacks()).toHaveLength(1);
  });

  it('only the GM makes global Enhancements; everyone can read them', async () => {
    const ctx = await setup();
    expect(await ctx.p.call('arcane:enhancement:save', { enhancement: { name: 'X' } })).toMatchObject({ ok: false, code: 'forbidden' });
    const saved = await ctx.g.call('arcane:enhancement:save', { enhancement: { name: 'Fury', effect: { advantage: 2, dice: [{ sides: 4, sign: -1 }] } } });
    expect(saved.enhancement).toMatchObject({ name: 'Fury', effect: { advantage: 2, dice: [{ sides: 4, sign: -1 }] } });
    expect((await ctx.p.call('arcane:enhancements')).enhancements).toHaveLength(1);
    await ctx.g.call('arcane:enhancement:save', { id: saved.enhancement.id, enhancement: { name: 'Fury 2' } });
    expect((await ctx.p.call('arcane:enhancements')).enhancements[0].name).toBe('Fury 2');
    await ctx.g.call('arcane:enhancement:delete', { id: saved.enhancement.id });
    expect((await ctx.p.call('arcane:enhancements')).enhancements).toHaveLength(0);
  });
});

describe('Help Dice added afterwards (one of the last 5 rolls)', () => {
  const giveDie = (ctx, id, sides) => ctx.g.call('sheet:list', { characterId: id, list: 'helpDice', action: 'add', sides });
  const lastRoll = (name) => [...server.shared.chat.history()].reverse().find((m) => m.type === 'roll' && m.characterName === name);
  const sheetOf = async (ctx, id) => (await ctx.g.call('sheet:get', { characterId: id })).sheet;

  it('raises an attack: its card and its roll get the new total', async () => {
    const ctx = await setup();
    await ctx.p.call('battle:target', { characterId: ctx.a.id, tokenId: ctx.o.token });
    const seen = nextPending(ctx.g);
    await roll(ctx);
    const pending = await seen;
    await giveDie(ctx, ctx.a.id, 8);
    const again = nextPending(ctx.g);
    const r = await ctx.p.call('roll:help', { messageId: lastRoll('Aria').id, characterId: ctx.a.id, place: 0 });
    expect(r.ok).toBe(true);
    const now = await again;
    const added = now.roll.total - pending.roll.total;
    expect(added).toBeGreaterThanOrEqual(1);
    expect(added).toBeLessThanOrEqual(8);
    expect(now.roll.terms.at(-1)).toMatchObject({ label: 'Help Die (d8)', value: added });
    expect(lastRoll('Aria').roll.total).toBe(now.roll.total);
    expect((await sheetOf(ctx, ctx.a.id)).helpDice).toEqual([]);
    expect(server.shared.chat.history().some((m) => m.type === 'text' && /adds a Help Die \(d8/.test(m.text ?? ''))).toBe(true);
  });

  it('turns an applied miss into a hit: the card is redone as if the roll had been that from the start', async () => {
    const ctx = await setup();
    await ctx.p.call('battle:target', { characterId: ctx.a.id, tokenId: ctx.o.token });
    const seen = nextPending(ctx.g);
    await roll(ctx);
    const pending = await seen;
    await fixNatural(server, ctx.g, pending, 10); // keep out of the crit and natural 1 rules
    // The GM sets the total to 11 against a Defence of 12: a miss.
    expect((await change(ctx.g, pending, { total: 11, base: 4, kind: 'fire', ap: 1, statuses: [] })).ok).toBe(true);
    const missed = [...server.shared.chat.history()].reverse().find((m) => m.type === 'effects' && m.kind === 'attack');
    expect(missed.text).toMatch(/Miss/);
    expect((await sheetOf(ctx, ctx.o.id)).hp.current).toBe(30);
    const ap = (await sheetOf(ctx, ctx.a.id)).ap.current;

    await giveDie(ctx, ctx.a.id, 4);
    expect((await ctx.p.call('roll:help', { messageId: lastRoll('Aria').id, characterId: ctx.a.id, place: 0 })).ok).toBe(true);
    const cards = server.shared.chat.history().filter((m) => m.type === 'effects' && m.kind === 'attack');
    expect(cards.find((m) => m.id === missed.id).status).toBe('replaced');
    const redone = cards.at(-1);
    expect(redone.status).toBe('applied');
    expect(redone.text).not.toMatch(/Miss/);
    expect((await sheetOf(ctx, ctx.o.id)).hp.current).toBeLessThan(30);
    // The attacker paid once, not twice.
    expect((await sheetOf(ctx, ctx.a.id)).ap.current).toBe(ap);
    // Reverting the redone card takes the hit away again.
    expect((await ctx.g.call('effects:revert', { messageId: redone.id })).ok).toBe(true);
    expect((await sheetOf(ctx, ctx.o.id)).hp.current).toBe(30);
  });

  it('a redone card keeps every other die: the Save the target already rolled comes out the same and is not posted again', async () => {
    const ctx = await setup();
    await ctx.p.call('battle:target', { characterId: ctx.a.id, tokenId: ctx.o.token });
    const seen = nextPending(ctx.g);
    await roll(ctx);
    const pending = await seen;
    await fixNatural(server, ctx.g, pending, 10);
    await change(ctx.g, pending, { total: 12, base: 1, kind: 'fire', ap: 1, statuses: [{ key: 'burning', stacks: 1, dc: 15 }] }); // a plain hit even with a d4 added: no Save against a wound
    const saves = () => server.shared.chat.history().filter((m) => m.type === 'roll' && m.roll.against?.targets[0].name === 'Burning');
    expect(saves()).toHaveLength(1);
    const before = saves()[0].roll;
    await giveDie(ctx, ctx.a.id, 4);
    await ctx.p.call('roll:help', { messageId: lastRoll('Aria').id, characterId: ctx.a.id, place: 0 });
    expect(saves()).toHaveLength(1);
    expect(saves()[0].roll.total).toBe(before.total);
    expect(saves()[0].roll.dice).toEqual(before.dice);
    // A Help Die on that Save redoes the card with the Save raised (the Ogre is helped by the GM with its own die).
    await giveDie(ctx, ctx.o.id, 12);
    expect((await ctx.g.call('roll:help', { messageId: saves()[0].id, characterId: ctx.o.id, place: 0 })).ok).toBe(true);
    expect(saves()[0].roll.total).toBeGreaterThan(before.total);
    const card = server.shared.chat.history().filter((m) => m.type === 'effects' && m.kind === 'attack').at(-1);
    expect(card.status).toBe('applied');
    expect(card.text).toContain(`${saves()[0].roll.total} vs DC 15`);
  });

  it('goes on anyone\'s roll but only the last 5; a player spends only their own dice', async () => {
    const ctx = await setup();
    const first = (await ctx.g.call('roll:make', { characterId: ctx.o.id, kind: 'attribute', key: 'strength' })).message;
    await giveDie(ctx, ctx.a.id, 6);
    await giveDie(ctx, ctx.o.id, 6);
    // The player helps the Ogre's roll with Aria's die; not with the Ogre's own.
    expect(await ctx.p.call('roll:help', { messageId: first.id, characterId: ctx.o.id, place: 0 })).toMatchObject({ ok: false, code: 'forbidden' });
    expect((await ctx.p.call('roll:help', { messageId: first.id, characterId: ctx.a.id, place: 0 })).ok).toBe(true);
    const after = server.shared.chat.history().find((m) => m.id === first.id).roll.total;
    expect(after).toBeGreaterThan(first.roll.total);
    for (let i = 0; i < 5; i++) await ctx.g.call('roll:make', { characterId: ctx.o.id, kind: 'attribute', key: 'strength' });
    expect(await ctx.g.call('roll:help', { messageId: first.id, characterId: ctx.o.id, place: 0 })).toMatchObject({ ok: false, code: 'not_found' });
    expect(await ctx.g.call('roll:help', { messageId: lastRoll('Ogre').id, characterId: ctx.o.id, place: 3 })).toMatchObject({ ok: false, code: 'bad_value' });
    expect((await ctx.g.call('help:holders')).holders.map((h) => h.name)).toEqual(['Ogre']);
  });
});

describe('Exposed on the target', () => {
  it('gives attackers Advantage X; the stack a natural 1 gave ends after the first attack roll against them', async () => {
    const ctx = await setup();
    await ctx.g.call('sheet:set', { characterId: ctx.o.id, path: 'statuses.exposed', value: 2 });
    await ctx.p.call('battle:target', { characterId: ctx.a.id, tokenId: ctx.o.token });
    const seen = nextPending(ctx.g);
    await roll(ctx);
    const pending = await seen;
    expect(pending.roll.advantage.net).toBe(2);
    expect(pending.roll.advantage.sources.map((x) => x.label).join(' ')).toContain('Exposed 2');
    expect(pending.roll.dice).toHaveLength(3);
    // A natural 1: the attacker gains one Exposed that lasts for one attack against them.
    await ctx.g.call('sheet:set', { characterId: ctx.o.id, path: 'statuses.exposed', value: 0 });
    await fixNatural(server, ctx.g, pending, 1);
    await change(ctx.g, pending, { total: 5, base: 1, kind: 'fire', ap: 1, statuses: [] });
    let aria = (await ctx.g.call('sheet:get', { characterId: ctx.a.id })).sheet;
    expect(aria.statuses.exposed).toBe(1);
    expect(aria.statusGroups.find((g) => g.key === 'exposed').once).toBe(true);
    // The Ogre attacks Aria: Advantage 1 from it, then it is gone.
    await ctx.g.call('battle:target', { characterId: ctx.o.id, tokenId: ctx.a.token });
    const next = nextPending(ctx.g);
    await ctx.g.call('attack:roll', { characterId: ctx.o.id, weapon: { kind: 'unarmed' }, enhancements: [] });
    expect((await next).roll.advantage.net).toBe(1);
    aria = (await ctx.g.call('sheet:get', { characterId: ctx.a.id })).sheet;
    expect(aria.statuses.exposed ?? 0).toBe(0);
  });
});

describe('statuses on attacks', () => {
  const rollOnce = async (ctx, as = ctx.p, characterId = ctx.a.id) => {
    const seen = nextPending(ctx.g);
    const r = await as.call('attack:roll', { characterId, weapon: { kind: 'unarmed' }, enhancements: [] });
    return r.ok ? { r, pending: await seen } : { r };
  };
  // A status put on by `by` (as an attack or a Stance of theirs would), written straight to the sheet.
  const putOn = (ctx, id, key, by) => updateSheet(db, id, (s) => normalizeSheet({ ...s, statuses: { [key]: 1 }, statusGroups: [{ id: `g-${key}`, key, stacks: 1, duration: 'long', by }] }));

  it('a Prone target gives a melee attack (Unarmed) Advantage; a Blinded attacker has Disadvantage', async () => {
    const ctx = await setup();
    await ctx.p.call('battle:target', { characterId: ctx.a.id, tokenId: ctx.o.token });
    await ctx.g.call('sheet:set', { characterId: ctx.o.id, path: 'statuses.prone', value: 1 });
    expect((await rollOnce(ctx)).pending.roll.advantage.net).toBe(1);
    await ctx.g.call('sheet:set', { characterId: ctx.a.id, path: 'statuses.blinded', value: 1 });
    expect((await rollOnce(ctx)).pending.roll.advantage.net).toBe(0);
  });

  it('Taunted by someone else gives Disadvantage; Charmed by the target refuses the attack', async () => {
    const ctx = await setup();
    await ctx.p.call('battle:target', { characterId: ctx.a.id, tokenId: ctx.o.token });
    const other = await fighter(ctx.g, 'Bandit', 'npc');
    await putOn(ctx, ctx.a.id, 'taunted', other.id);
    expect((await rollOnce(ctx)).pending.roll.advantage.net).toBe(-1);
    await putOn(ctx, ctx.a.id, 'taunted', ctx.o.id); // taunted by the target itself: no penalty
    expect((await rollOnce(ctx)).pending.roll.advantage.net).toBe(0);
    await putOn(ctx, ctx.a.id, 'charmed', ctx.o.id);
    expect((await rollOnce(ctx)).r).toMatchObject({ ok: false, code: 'charmed' });
  });

  it('flanking: a Deafened Ogre between two PCs gives the melee attacker Advantage; an Unheard attacker gets one more', async () => {
    const ctx = await setup();
    const b = await fighter(ctx.g, 'Bram');
    await ctx.g.call('battle:place', { id: ctx.o.token, col: 5, row: 2 });
    await ctx.g.call('battle:place', { id: ctx.a.token, col: 4, row: 2 });
    await ctx.g.call('battle:place', { id: b.token, col: 6, row: 2 });
    await ctx.p.call('battle:target', { characterId: ctx.a.id, tokenId: ctx.o.token });
    await ctx.g.call('sheet:set', { characterId: ctx.o.id, path: 'statuses.deafened', value: 1 });
    expect((await rollOnce(ctx)).pending.roll.advantage.net).toBe(1);
    await ctx.g.call('sheet:set', { characterId: ctx.a.id, path: 'statuses.unheard', value: 1 });
    expect((await rollOnce(ctx)).pending.roll.advantage.net).toBe(2);
    // Bram steps away: no flank.
    await ctx.g.call('battle:place', { id: b.token, col: 5, row: 4 });
    expect((await rollOnce(ctx)).pending.roll.advantage.net).toBe(0);
  });

  it('Doomed lowers max HP and every healing; healing ends Bleeding; Petrified takes no new statuses and halves damage', async () => {
    const ctx = await setup();
    await ctx.g.call('sheet:set', { characterId: ctx.o.id, path: 'statuses.doomed', value: 2 });
    expect((await sheetOf(ctx.g, ctx.o.id)).hp.max).toBe(30); // the stored maximum stays; Doomed counts on top
    await ctx.g.call('sheet:set', { characterId: ctx.o.id, path: 'hp.current', value: 10 });
    await ctx.g.call('sheet:set', { characterId: ctx.o.id, path: 'statuses.bleeding', value: 2 });
    await ctx.p.call('battle:target', { characterId: ctx.a.id, tokenId: ctx.o.token });
    expect((await ctx.p.call('spontaneous:do', { characterId: ctx.a.id, ap: 1, effects: { heal: { value: 5 } } })).ok).toBe(true);
    const o = await sheetOf(ctx.g, ctx.o.id);
    expect(o.hp.current).toBe(13); // 5 - 2
    expect(o.statuses.bleeding ?? 0).toBe(0);
    await ctx.g.call('sheet:set', { characterId: ctx.o.id, path: 'statuses.petrified', value: 1 });
    expect(await ctx.g.call('status:add', { characterId: ctx.o.id, key: 'blinded', duration: 'long' })).toMatchObject({ ok: false, code: 'petrified' });
    const { effectiveResistances } = await import('../../shared/effects.js');
    const r = effectiveResistances(await sheetOf(ctx.g, ctx.o.id));
    expect(r.bludgeoning.double).toBe(true);
    expect(r.fire.half).toBe(true);
  });

  it('a check aimed at the source of Frightened has Disadvantage; a Charmed character cannot use one on its charmer', async () => {
    const ctx = await setup();
    await ctx.p.call('battle:target', { characterId: ctx.a.id, tokenId: ctx.o.token });
    await ctx.g.call('status:add', { characterId: ctx.a.id, key: 'frightened', duration: 'long', by: ctx.o.id });
    expect((await ctx.p.call('basic:use', { characterId: ctx.a.id, actionId: 'default:shove', option: 1 })).ok).toBe(true);
    const last = server.shared.chat.history().filter((m) => m.type === 'roll' && m.characterName === 'Aria').at(-1);
    expect(last.roll.advantage.net).toBe(-1);
    await ctx.g.call('status:add', { characterId: ctx.a.id, key: 'charmed', duration: 'long', by: ctx.o.id });
    expect(await ctx.p.call('basic:use', { characterId: ctx.a.id, actionId: 'default:shove', option: 1 })).toMatchObject({ ok: false, code: 'charmed' });
  });

  it('a stored attack pays its AP when stored and none when released (at whoever is targeted then); Cancel keeps the AP spent', async () => {
    const ctx = await setup();
    await beginFight(ctx.g);
    const before = (await sheetOf(ctx.g, ctx.a.id)).ap.current;
    const r = await ctx.p.call('stored:set', { characterId: ctx.a.id, kind: 'attack', request: { weapon: { kind: 'unarmed' }, enhancements: [] }, name: 'Unarmed Attack', trigger: 'When it opens the door' });
    expect(r.ok).toBe(true);
    expect(r.sheet.ap.current).toBe(before - 1);
    expect(r.sheet.stored).toMatchObject({ kind: 'attack', name: 'Unarmed Attack', trigger: 'When it opens the door', ap: 1 });
    await ctx.p.call('battle:target', { characterId: ctx.a.id, tokenId: ctx.o.token });
    const seen = nextPending(ctx.g);
    expect((await ctx.p.call('attack:roll', { characterId: ctx.a.id, ...r.sheet.stored.request, fromStore: true })).ok).toBe(true);
    const pending = await seen;
    expect(pending.ap).toBe(0);
    expect(pending.roll.reactionKind).toBe('stored');
    expect((await sheetOf(ctx.g, ctx.a.id)).stored).toBe(null);
    // Nothing stored any more: a second release is refused.
    expect(await ctx.p.call('attack:roll', { characterId: ctx.a.id, weapon: { kind: 'unarmed' }, enhancements: [], fromStore: true })).toMatchObject({ ok: false });
    // A Basic Action: stored, then cancelled (the AP stays spent).
    const ap = (await sheetOf(ctx.g, ctx.a.id)).ap.current;
    expect((await ctx.p.call('stored:set', { characterId: ctx.a.id, kind: 'basic', request: { actionId: 'default:dodge' }, name: 'Dodge', trigger: '' })).sheet.ap.current).toBe(ap - 1);
    expect((await ctx.p.call('stored:cancel', { characterId: ctx.a.id })).sheet).toMatchObject({ stored: null, ap: { current: ap - 1 } });
  });

  it('an Incapacitated (or Paralyzed, Stunned 4...) character cannot act; a Terrified one can only Move or Dodge', async () => {
    const ctx = await setup();
    await ctx.p.call('battle:target', { characterId: ctx.a.id, tokenId: ctx.o.token });
    await ctx.g.call('sheet:set', { characterId: ctx.a.id, path: 'statuses.stunned', value: 4 });
    expect((await rollOnce(ctx)).r).toMatchObject({ ok: false, code: 'incapacitated' });
    expect((await rollOnce(ctx, ctx.g)).r).toMatchObject({ ok: false, code: 'incapacitated' }); // the GM too
    await ctx.g.call('sheet:set', { characterId: ctx.a.id, path: 'statuses.stunned', value: 0 });
    await ctx.g.call('sheet:set', { characterId: ctx.a.id, path: 'statuses.terrified', value: 1 });
    expect((await rollOnce(ctx)).r).toMatchObject({ ok: false, code: 'terrified' });
    expect((await ctx.p.call('basic:use', { characterId: ctx.a.id, actionId: 'default:dodge' })).ok).toBe(true);
  });

  it('a weapon with no Range against a Prone target asks melee or ranged; the answer gives Advantage or Disadvantage', async () => {
    const ctx = await setup();
    await ctx.p.call('battle:target', { characterId: ctx.a.id, tokenId: ctx.o.token });
    const added = await ctx.g.call('sheet:list', { characterId: ctx.a.id, list: 'items', action: 'add', name: 'Stick', weapon: { base: 2, kind: 'bludgeoning', range: null } });
    const stick = added.sheet.items[added.sheet.items.length - 1];
    expect((await ctx.g.call('sheet:list', { characterId: ctx.a.id, list: 'items', action: 'equip', id: stick.id, hand: 'right_hand' })).ok).toBe(true);
    const roll = async (extra) => {
      const seen = nextPending(ctx.g);
      const r = await ctx.p.call('attack:roll', { characterId: ctx.a.id, weapon: { kind: 'item', itemId: stick.id }, enhancements: [], ...extra });
      return r.ok && !r.needsMelee ? { r, pending: await seen } : { r };
    };
    // Nobody Prone: no question.
    expect((await roll()).pending.melee).toBe(null);
    await ctx.g.call('sheet:set', { characterId: ctx.o.id, path: 'statuses.prone', value: 1 });
    expect((await roll()).r).toMatchObject({ ok: true, needsMelee: true });
    expect((await roll({ melee: true })).pending.roll.advantage.net).toBe(1);
    expect((await roll({ melee: false })).pending.roll.advantage.net).toBe(-1);
  });

  it('an Improvised Action against a Prone target asks melee or ranged', async () => {
    const ctx = await setup();
    await ctx.p.call('battle:target', { characterId: ctx.a.id, tokenId: ctx.o.token });
    await ctx.g.call('sheet:set', { characterId: ctx.o.id, path: 'statuses.prone', value: 1 });
    const body = { characterId: ctx.a.id, ap: 1, roll: 'weapon', defence: 'physical', effects: { damage: { amount: 2, kind: 'slashing' } } };
    expect(await ctx.p.call('spontaneous:do', body)).toMatchObject({ ok: true, needsMelee: true });
    const seen = nextPending(ctx.g);
    expect((await ctx.p.call('spontaneous:do', { ...body, melee: false })).ok).toBe(true);
    const pending = await seen;
    expect(pending.melee).toBe(false);
    expect(pending.roll.advantage.net).toBe(-1);
    // Frightened by the target weighs on an Improvised Action too.
    await ctx.g.call('status:add', { characterId: ctx.a.id, key: 'frightened', duration: 'long', by: ctx.o.id });
    const again = nextPending(ctx.g);
    await ctx.p.call('spontaneous:do', { ...body, melee: false });
    expect((await again).roll.advantage.net).toBe(-2);
  });

  it('a status added by hand can name who put it on (only the statuses that use it), and it then counts on attacks', async () => {
    const ctx = await setup();
    await ctx.p.call('battle:target', { characterId: ctx.a.id, tokenId: ctx.o.token });
    expect(await ctx.g.call('status:add', { characterId: ctx.a.id, key: 'blinded', duration: 'long', by: ctx.o.id })).toMatchObject({ ok: false, code: 'bad_value' });
    expect(await ctx.g.call('status:add', { characterId: ctx.a.id, key: 'frightened', duration: 'long', by: ctx.a.id })).toMatchObject({ ok: false, code: 'bad_value' });
    const r = await ctx.g.call('status:add', { characterId: ctx.a.id, key: 'frightened', duration: 'long', by: ctx.o.id });
    expect(r.ok).toBe(true);
    expect(r.sheet.statusGroups.find((g) => g.key === 'frightened').by).toBe(ctx.o.id);
    expect((await rollOnce(ctx)).pending.roll.advantage.net).toBe(-1);
  });
});

describe('contested and DC Basic Actions (0.2.47)', () => {
  const lastRoll = (name) => server.shared.chat.history().filter((m) => m.type === 'roll' && m.characterName === name).at(-1);
  const lastCard = () => server.shared.chat.history().filter((m) => m.type === 'effects').at(-1);

  it('Shove needs a choice; knocked Prone lands only when the user beats the defender (a tie goes to the defender), with no Save', async () => {
    const ctx = await setup();
    await ctx.p.call('battle:target', { characterId: ctx.a.id, tokenId: ctx.o.token });
    expect(await ctx.p.call('basic:use', { characterId: ctx.a.id, actionId: 'default:shove' })).toMatchObject({ ok: false, code: 'bad_value' });
    for (let i = 0; i < 6; i++) {
      await ctx.g.call('sheet:set', { characterId: ctx.o.id, path: 'statuses.prone', value: 0 });
      await ctx.g.call('sheet:set', { characterId: ctx.a.id, path: 'ap.current', value: 4 });
      expect((await ctx.p.call('basic:use', { characterId: ctx.a.id, actionId: 'default:shove', option: 1 })).ok).toBe(true);
      // The Ogre (an NPC) defends at once with its best roll.
      const mine = lastRoll('Aria').roll.total;
      const theirs = lastRoll('Ogre').roll.total;
      expect(lastRoll('Ogre').roll.title).toMatch(/^Shove: /);
      const prone = !!(await sheetOf(ctx.g, ctx.o.id)).statuses.prone;
      expect(prone).toBe(mine > theirs);
    }
  });

  it('a contest against a PC asks its player, who picks the roll; Taunt then lands as Taunted (1 Round) by the user', async () => {
    const ctx = await setup();
    await ctx.g.call('battle:target', { characterId: ctx.o.id, tokenId: ctx.a.token });
    const asked = new Promise((resolve) => ctx.p.once('contest:ask', resolve));
    expect((await ctx.g.call('basic:use', { characterId: ctx.o.id, actionId: 'default:taunt' })).ok).toBe(true);
    const ask = await asked;
    expect(ask).toMatchObject({ characterId: ctx.a.id, actionName: 'Taunt', userName: 'Ogre' });
    expect(ask.choices.map((c) => c.label)).toEqual(['Mental Save']);
    expect((await ctx.p.call('contest:list')).contests).toHaveLength(1);
    expect((await ctx.p.call('contest:answer', { id: ask.id, choice: 0 })).ok).toBe(true);
    const mine = lastRoll('Ogre').roll.total;
    const theirs = lastRoll('Aria').roll.total;
    const a = await sheetOf(ctx.g, ctx.a.id);
    expect(!!a.statuses.taunted).toBe(mine > theirs);
    if (mine > theirs) expect(a.statusGroups.find((g) => g.key === 'taunted')).toMatchObject({ duration: 'round', by: ctx.o.id });
    expect((await ctx.p.call('contest:list')).contests).toHaveLength(0);
    expect(await ctx.p.call('contest:answer', { id: ask.id, choice: 0 })).toMatchObject({ ok: false, code: 'not_found' });
  });

  it('targets follow who acts: the GM targets the Ogre on the map and uses the PC\'s Shove, which goes to the Ogre', async () => {
    const ctx = await setup();
    await ctx.g.call('battle:target', { tokenId: ctx.o.token }); // the GM's triangles (the player has none)
    const before = server.shared.chat.history().filter((m) => m.type === 'roll' && m.characterName === 'Ogre').length;
    expect((await ctx.g.call('basic:use', { characterId: ctx.a.id, actionId: 'default:shove', option: 1 })).ok).toBe(true);
    expect(server.shared.chat.history().filter((m) => m.type === 'roll' && m.characterName === 'Ogre').length).toBe(before + 1); // it defended
    // The player, with no targets of their own, cannot.
    expect(await ctx.p.call('basic:use', { characterId: ctx.a.id, actionId: 'default:shove', option: 1 })).toMatchObject({ ok: false, code: 'no_target' });
    // An attack too: the GM's list.
    const seen = nextPending(ctx.g);
    expect((await ctx.g.call('attack:roll', { characterId: ctx.a.id, weapon: { kind: 'unarmed' }, enhancements: [] })).ok).toBe(true);
    expect((await seen).targets).toEqual([ctx.o.token]);
  });

  it('every shipped Basic Action can be used on a target: none fails, and each costs its AP', async () => {
    const ctx = await setup();
    await beginFight(ctx.g);
    await ctx.p.call('battle:target', { characterId: ctx.a.id, tokenId: ctx.o.token });
    const list = (await ctx.p.call('basic:list')).actions.filter((x) => x.id.startsWith('default:'));
    expect(list).toHaveLength(27);
    for (const action of list) {
      await ctx.g.call('sheet:set', { characterId: ctx.a.id, path: 'ap.current', value: 4 });
      await ctx.g.call('sheet:set', { characterId: ctx.a.id, path: 'statuses.prone', value: 0 });
      const r = await ctx.p.call('basic:use', { characterId: ctx.a.id, actionId: action.id, ...(action.options.length ? { option: 0 } : {}) });
      expect({ id: action.id, ok: r.ok, error: r.error }).toEqual({ id: action.id, ok: true, error: undefined });
      expect((await sheetOf(ctx.g, ctx.a.id)).ap.current).toBe(4 - action.ap);
    }
  });

  it('Medicine is judged against DC 10: a success ends Bleeding and gives 1 Temp HP for every 5 over', async () => {
    const ctx = await setup();
    await ctx.p.call('battle:target', { characterId: ctx.a.id, tokenId: ctx.o.token });
    for (let i = 0; i < 5; i++) {
      await ctx.g.call('sheet:set', { characterId: ctx.o.id, path: 'statuses.bleeding', value: 2 });
      await ctx.g.call('sheet:set', { characterId: ctx.o.id, path: 'hp.temp', value: 0 });
      await ctx.g.call('sheet:set', { characterId: ctx.a.id, path: 'ap.current', value: 4 });
      expect((await ctx.p.call('basic:use', { characterId: ctx.a.id, actionId: 'default:medicine' })).ok).toBe(true);
      const total = lastRoll('Aria').roll.total;
      const o = await sheetOf(ctx.g, ctx.o.id);
      expect(!!o.statuses.bleeding).toBe(total < 10);
      expect(o.hp.temp ?? 0).toBe(total >= 10 ? Math.floor((total - 10) / 5) : 0);
      expect(lastCard()).toBeTruthy();
    }
  });
});
