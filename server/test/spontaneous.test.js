import { describe, it, expect, beforeAll, afterAll, beforeEach } from 'vitest';
import { attackMenu, change, fixNatural, beginFight } from './attackKit.js';
import { io as connect } from 'socket.io-client';
import { createDb, initSchema } from '../db.js';
import { createServer } from '../app.js';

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
    ['DELETE FROM battle_tokens', 'DELETE FROM battle_marks', 'DELETE FROM stage_summons', 'DELETE FROM pictures', 'DELETE FROM scenes', 'DELETE FROM temp_npcs', 'DELETE FROM images', 'DELETE FROM characters', "UPDATE scene_state SET active_scene_id = NULL, mode = 'scene'"],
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
const sheetOf = async (s, id) => (await s.call('sheet:get', { characterId: id })).sheet;
const texts = () => server.shared.chat.history().filter((m) => m.type === 'text' || m.type === 'effects').map((m) => m.text);
const seenPending = (g) => attackMenu(server, g);

async function fight() {
  const g = await gm();
  const a = (await g.call('character:create', { name: 'Mira', type: 'pc' })).id;
  const p = await player(a);
  const scene = (await g.call('scene:create', { name: 'Arena', data: png() })).id;
  await g.call('scene:set_battle_image', { id: scene, data: png(), aspect: 2 });
  await g.call('scene:set_grid', { id: scene, cell: 0.1, ox: 0, oy: 0 });
  await g.call('scene:activate', { id: scene });
  await g.call('battle:mode', { mode: 'battle' });
  await g.call('picture:add', { characterId: a, data: png() });
  const aToken = (await g.call('battle:add', { characterId: a })).id;
  const foe = (await g.call('character:create', { name: 'Ogre', type: 'npc' })).id;
  await g.call('picture:add', { characterId: foe, data: png() });
  const foeToken = (await g.call('battle:add', { characterId: foe })).id;
  const ally = (await g.call('character:create', { name: 'Bram', type: 'pc' })).id;
  await g.call('picture:add', { characterId: ally, data: png() });
  const allyToken = (await g.call('battle:add', { characterId: ally })).id;
  for (const id of [foe, ally]) {
    await g.call('sheet:set', { characterId: id, path: 'hp.max', value: 20 });
    await g.call('sheet:set', { characterId: id, path: 'hp.current', value: 20 });
  }
  await g.call('sheet:set', { characterId: foe, path: 'defence.physical', value: 5 });
  return { g, p, a, aToken, foe, foeToken, ally, allyToken };
}
const act = (g, ctx, extra = {}) => g.call('spontaneous:do', { characterId: ctx.a, ap: 1, roll: 'magic', defence: 'physical', effects: { help: { sides: 6 } }, ...extra });

describe('Improvised Action', () => {
  it('a player makes one for their own character only, and what it is given is checked', async () => {
    const ctx = await fight();
    await beginFight(ctx.g);
    expect(await act(ctx.p, { a: ctx.ally })).toMatchObject({ ok: false, code: 'forbidden' });
    expect((await act(ctx.p, ctx)).ok).toBe(true);
    // Like the GM's: a Help Die alone is given at once.
    expect((await ctx.g.call('sheet:get', { characterId: ctx.a })).sheet.helpDice).toHaveLength(1);
    await ctx.g.call('sheet:set', { characterId: ctx.a, path: 'ap.current', value: 4 });
    expect(await act(ctx.g, ctx, { ap: 3 })).toMatchObject({ ok: false, code: 'bad_value' });
    expect(await act(ctx.g, ctx, { effects: {} })).toMatchObject({ ok: false, code: 'bad_value' });
    expect(await act(ctx.g, ctx, { effects: { help: { sides: 20 } } })).toMatchObject({ ok: false, code: 'bad_value' });
    expect(await act(ctx.g, ctx, { effects: { damage: { amount: 3, kind: 'love' } } })).toMatchObject({ ok: false, code: 'bad_value' });
    expect(await act(ctx.g, ctx, { effects: { status: { key: 'nope', stacks: 1 } } })).toMatchObject({ ok: false, code: 'bad_value' });
    await ctx.g.call('sheet:set', { characterId: ctx.a, path: 'ap.current', value: 1 });
    expect(await act(ctx.g, ctx, { ap: 2 })).toMatchObject({ ok: false, code: 'no_ap' });
  });

  it('a Help Die and Temp HP alone are given at once, to the actor when there are no targets', async () => {
    const ctx = await fight();
    await beginFight(ctx.g);
    const r = await act(ctx.g, ctx, { ap: 2, effects: { help: { sides: 8 }, temp: { value: 6 } } });
    expect(r).toMatchObject({ ok: true, instant: true });
    const sheet = await sheetOf(ctx.g, ctx.a);
    expect(sheet.helpDice).toEqual([8]);
    expect(sheet.hp.temp).toBe(6);
    expect(sheet.ap.current).toBe(2);
    expect(texts().some((t) => /Mira uses an Improvised Action \(2 AP\)/.test(t))).toBe(true);
    expect(texts().some((t) => /Help Die: a d8 joins the track/.test(t))).toBe(true);
    expect(server.shared.chat.history().some((m) => m.type === 'roll')).toBe(false); // nothing was rolled
    // Temp HP does not stack: a smaller shield changes nothing.
    await act(ctx.g, ctx, { effects: { temp: { value: 2 } } });
    expect((await sheetOf(ctx.g, ctx.a)).hp.temp).toBe(6);
    await act(ctx.g, ctx, { effects: { temp: { value: 9 } } });
    expect((await sheetOf(ctx.g, ctx.a)).hp.temp).toBe(9);
  });

  it('goes to every selected target, and to the actor when nobody is selected', async () => {
    const ctx = await fight();
    await ctx.g.call('battle:target', { characterId: ctx.a, tokenId: ctx.allyToken });
    await ctx.g.call('battle:target', { characterId: ctx.a, tokenId: ctx.foeToken });
    expect((await act(ctx.g, ctx, { effects: { temp: { value: 4 } } })).ok).toBe(true);
    expect((await sheetOf(ctx.g, ctx.ally)).hp.temp).toBe(4);
    expect((await sheetOf(ctx.g, ctx.foe)).hp.temp).toBe(4);
    expect((await sheetOf(ctx.g, ctx.a)).hp.temp).toBe(0); // the actor is not a target
    await ctx.g.call('battle:target', { characterId: ctx.a, tokenId: null });
    expect((await act(ctx.g, ctx, { effects: { temp: { value: 3 } } })).ok).toBe(true);
    expect((await sheetOf(ctx.g, ctx.a)).hp.temp).toBe(3);
  });

  it('a combination with Damage or Status is rolled and confirmed on the card, then everything is applied', async () => {
    const ctx = await fight();
    await beginFight(ctx.g);
    await ctx.g.call('sheet:set', { characterId: ctx.foe, path: 'hp.temp', value: 3 });
    await ctx.g.call('battle:target', { characterId: ctx.a, tokenId: ctx.foeToken });
    const seen = seenPending(ctx.g);
    const r = await act(ctx.g, ctx, { ap: 2, roll: 'stances', defence: 'physical', effects: { damage: { amount: 5, kind: 'fire' }, status: { key: 'burning', stacks: 2, dc: 99 }, help: { sides: 6 }, temp: { value: 9 } } });
    expect(r.ok).toBe(true);
    const pending = await seen;
    expect(pending).toMatchObject({ weaponName: 'Improvised Action', ap: 2, base: 5, kind: 'fire', defenceKind: 'physical', statuses: [{ key: 'burning', stacks: 2 }] });
    expect(pending.spontaneous).toEqual({ help: { sides: 6 }, temp: null });
    expect(pending.restores).toEqual([{ kind: 'temp', to: 'target', roll: null, dc: 10, fail: 0, pass: 9, per5: 0 }]);
    expect(pending.roll.title).toBe('Stances attack');
    expect(pending.roll.against.targets).toEqual([{ name: 'Ogre', value: 5 }]);
    await fixNatural(server, ctx.g, pending, 10);
    expect((await change(ctx.g, pending, { total: 20, base: 5, kind: 'fire', ap: 2, statuses: [{ key: 'burning', stacks: 2, dc: 99 }] })).ok).toBe(true);
    const foe = await sheetOf(ctx.g, ctx.foe);
    // 5 + 2 (a Heavy Hit, 15 over) = 7 damage: 3 Temp HP absorb 3, 4 reach HP; then the new Temp HP and Help Die arrive.
    expect(foe.hp.current).toBe(16);
    expect(foe.hp.temp).toBe(9);
    expect(foe.helpDice).toEqual([6]);
    expect(foe.statuses.burning).toBe(2);
    expect((await sheetOf(ctx.g, ctx.a)).ap.current).toBe(2);
    expect(texts().some((t) => /Temp HP absorbs 3/.test(t))).toBe(true);
  });

  it('Damage or a Status needs a target; the own token can be one', async () => {
    const ctx = await fight();
    expect(await act(ctx.g, ctx, { effects: { status: { key: 'dazed', stacks: 1 } } })).toMatchObject({ ok: false, code: 'no_target', error: 'Select a target first.' });
    await ctx.g.call('battle:target', { tokenId: ctx.aToken });
    const seen = seenPending(ctx.g);
    await act(ctx.g, ctx, { effects: { status: { key: 'dazed', stacks: 1 } } });
    const pending = await seen;
    expect(pending).toMatchObject({ targets: [ctx.aToken], base: 0, kind: 'true' });
  });
});

describe('spending Help Dice', () => {
  async function withDice(dice) {
    const ctx = await fight();
    for (const sides of dice) await ctx.g.call('sheet:list', { characterId: ctx.a, list: 'helpDice', action: 'add', sides });
    return ctx;
  }

  it('the chosen dice are rolled as bonuses and used up; no choice uses none', async () => {
    const ctx = await withDice([6, 4, 10]);
    const r = await ctx.p.call('roll:make', { characterId: ctx.a, kind: 'attribute', key: 'strength', help: [0, 2] });
    expect(r.ok).toBe(true);
    const labels = r.message.roll.terms.map((t) => t.label);
    expect(labels).toContain('Help Die (d6)');
    expect(labels).toContain('Help Die (d10)');
    expect(labels).not.toContain('Help Die (d4)');
    expect((await sheetOf(ctx.p, ctx.a)).helpDice).toEqual([4]);
    expect((await ctx.p.call('roll:make', { characterId: ctx.a, kind: 'attribute', key: 'strength', help: [] })).ok).toBe(true);
    expect((await sheetOf(ctx.p, ctx.a)).helpDice).toEqual([4]);
  });

  it('refuses dice that are not there, or a die chosen twice, and uses nothing then', async () => {
    const ctx = await withDice([6]);
    expect(await ctx.p.call('roll:make', { characterId: ctx.a, kind: 'attribute', key: 'strength', help: [1] })).toMatchObject({ ok: false, code: 'bad_value' });
    expect(await ctx.p.call('roll:make', { characterId: ctx.a, kind: 'attribute', key: 'strength', help: [0, 0] })).toMatchObject({ ok: false, code: 'bad_value' });
    expect((await sheetOf(ctx.p, ctx.a)).helpDice).toEqual([6]);
  });

  it('works on the attack roll too, and a track of five takes no more by hand', async () => {
    const ctx = await withDice([4, 4, 4, 4, 4]);
    expect(await ctx.g.call('sheet:list', { characterId: ctx.a, list: 'helpDice', action: 'add', sides: 6 })).toMatchObject({ ok: false, code: 'limit' });
    await ctx.p.call('battle:target', { characterId: ctx.a, tokenId: ctx.foeToken }); // the player attacks: the player's list
    const seen = seenPending(ctx.g);
    expect((await ctx.p.call('attack:roll', { characterId: ctx.a, weapon: { kind: 'unarmed' }, enhancements: [], help: [4] })).ok).toBe(true);
    const pending = await seen;
    expect(pending.roll.terms.some((t) => t.label === 'Help Die (d4)')).toBe(true);
    expect((await sheetOf(ctx.p, ctx.a)).helpDice).toEqual([4, 4, 4, 4]);
  });

  it('initiative can spend them as well', async () => {
    const ctx = await withDice([8]);
    await ctx.g.call('combat:start');
    expect((await ctx.p.call('combat:roll', { tokenId: ctx.aToken, help: [0] })).ok).toBe(true);
    expect((await sheetOf(ctx.p, ctx.a)).helpDice).toEqual([]);
    expect(server.shared.chat.history().some((m) => m.roll?.terms?.some((t) => t.label === 'Help Die (d8)'))).toBe(true);
  });
});

describe('Heal and Temp HP (shared/restore.js)', () => {
  it('a fixed Heal on the targets heals them; Temp HP on the user goes to the user', async () => {
    const ctx = await fight();
    await ctx.g.call('sheet:set', { characterId: ctx.ally, path: 'hp.current', value: 10 });
    await ctx.g.call('battle:target', { characterId: ctx.a, tokenId: ctx.allyToken });
    const r = await act(ctx.g, ctx, { ap: 1, effects: { heal: { pass: 4, to: 'target' }, temp: { pass: 3, to: 'self' } } });
    expect(r).toMatchObject({ ok: true, instant: true });
    expect((await ctx.g.call('sheet:get', { characterId: ctx.ally })).sheet.hp.current).toBe(14);
    expect((await ctx.g.call('sheet:get', { characterId: ctx.a })).sheet.hp.temp).toBe(3);
  });

  it('with a roll, the amount follows the DC: fail, pass, and more per 5 over', async () => {
    const { restoreAmount } = await import('../../shared/restore.js');
    const r = { kind: 'heal', to: 'target', roll: { kind: 'skill', key: 'symbolism' }, dc: 12, fail: 1, pass: 4, per5: 2 };
    expect(restoreAmount(r, 11, 12)).toBe(1);
    expect(restoreAmount(r, 12, 12)).toBe(4);
    expect(restoreAmount(r, 16, 12)).toBe(4);
    expect(restoreAmount(r, 17, 12)).toBe(6);
    expect(restoreAmount(r, 27, 12)).toBe(10);
    expect(restoreAmount({ ...r, roll: null }, null, null)).toBe(4);
  });

  it('a Heal with a roll posts the roll, and asks for an amount', async () => {
    const ctx = await fight();
    expect(await act(ctx.g, ctx, { effects: { heal: { pass: 0 } } })).toMatchObject({ ok: false, code: 'bad_value' });
    await ctx.g.call('sheet:set', { characterId: ctx.a, path: 'hp.current', value: 1 });
    await ctx.g.call('sheet:set', { characterId: ctx.a, path: 'hp.max', value: 50 });
    expect((await act(ctx.g, ctx, { effects: { heal: { to: 'self', roll: { kind: 'skill', key: 'symbolism' }, dc: 1, fail: 0, pass: 5, per5: 0 } } })).ok).toBe(true);
    expect((await ctx.g.call('sheet:get', { characterId: ctx.a })).sheet.hp.current).toBeGreaterThan(1);
  });
});
