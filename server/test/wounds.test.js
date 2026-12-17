import { describe, it, expect, beforeAll, afterAll, beforeEach, afterEach } from 'vitest';
import { io as connect } from 'socket.io-client';
import { createDb, initSchema } from '../db.js';
import { createServer } from '../app.js';
import { normalizeSheet } from '../sheet.js';
import { sheetDelta, revertDelta } from '../journal.js';
import { startOfTurn } from '../combat.js';
import { woundIndex, woundSlot, WOUND_DEFAULTS, WOUND_SLOTS } from '../../shared/wounds.js';
import { bodyDice, openWound, recordUnplaced, partDamage, handWoundMods, settleHealing, placeHeal, healTarget } from '../../shared/body.js';
import { effectiveMaxHp, rollMods } from '../../shared/effects.js';
import { totalDamage as PARTS_TOTAL } from '../../shared/body.js';

const seq = (...xs) => {
  let i = 0;
  return () => xs[i++ % xs.length];
};

describe('wound rolls and slots', () => {
  it('Heavy rolls a d10, Brutal 2d10 keeping the worse, a Critical 7 + d3; a plain hit opens nothing', () => {
    expect(woundIndex({ severity: 'hit' }, () => 0.5)).toBeNull();
    expect(woundIndex({ severity: 'heavy' }, () => 0.35)).toMatchObject({ index: 4, rule: 'heavy' });
    expect(woundIndex({ severity: 'brutal' }, seq(0.1, 0.75))).toMatchObject({ index: 8, dice: [2, 8], rule: 'brutal' });
    expect(woundIndex({ severity: 'hit', critical: true }, () => 0.99)).toMatchObject({ index: 10, rule: 'crit' });
    expect(woundIndex({ severity: 'heavy', critical: true }, () => 0)).toMatchObject({ index: 8 });
  });

  it('1-5 come from the part (hands and legs share a list), 6-10 from the damage type; True damage uses Bludgeoning', () => {
    expect(woundSlot('left_hand', 'fire', 3)).toBe('hand:3');
    expect(woundSlot('right_leg', 'fire', 5)).toBe('leg:5');
    expect(woundSlot('head', 'fire', 7)).toBe('fire:7');
    expect(woundSlot('chest', 'true', 9)).toBe('bludgeoning:9');
    expect(WOUND_SLOTS).toHaveLength(80);
    expect(WOUND_DEFAULTS['hand:5'].hand).toMatchObject({ disable: true });
    expect(WOUND_DEFAULTS['decay:8'].healFactor).toBe(2);
  });
});

describe('damage on the body', () => {
  const fresh = (hp = 20) => normalizeSheet({ hp: { current: hp, max: hp } });

  it('a wound holds its damage, runs its penalties, and a max-HP wound takes its HP off with the maximum', () => {
    const s = fresh();
    s.hp.current = 19; // a hit for 1
    openWound(s, WOUND_DEFAULTS['fire:10'], { id: 'w1', part: 'chest', kind: 'fire', index: 10, damage: 1 });
    const n = normalizeSheet(s);
    expect(effectiveMaxHp(n)).toBe(15);
    expect(n.hp.current).toBe(14);
    expect(n.body.heldHp).toBe(0);
    expect(partDamage(n.body, 'chest').total).toBe(1);
    expect(n.effects.some((e) => e.wound?.id === 'w1')).toBe(true);
    // Nothing of that was a further loss to record.
    expect(partDamage(recordUnplaced(fresh(), n).body, 'head').total).toBe(0);
  });

  it('an HP loss nothing recorded lands on a random part; the journal takes a wound back exactly', () => {
    const before = fresh();
    const after = structuredClone(before);
    after.hp.current = 17;
    recordUnplaced(before, after, () => 0.99);
    expect(after.body.damage).toEqual({ right_leg: 3 });

    const hit = structuredClone(before);
    hit.hp.current = 14;
    openWound(hit, WOUND_DEFAULTS['head:3'], { id: 'w2', part: 'head', kind: 'slashing', index: 3, damage: 6 });
    const saved = normalizeSheet(hit);
    const delta = sheetDelta(before, saved);
    expect(delta.body.woundsAdded.map((w) => w.id)).toEqual(['w2']);
    const back = revertDelta(saved, delta);
    expect(back.body.wounds).toEqual([]);
    expect(back.hp.current).toBe(20);
    expect(back.effects.some((e) => e.wound)).toBe(false);
  });

  it('a hand wound weighs only on attacks with what that hand holds; Shattered Arm drops it', () => {
    let s = normalizeSheet({ items: [{ id: 'sw', name: 'Sword', weapon: { base: 2 }, equipped: { parts: ['right_hand'] } }] });
    openWound(s, WOUND_DEFAULTS['hand:2'], { id: 'w3', part: 'right_hand', kind: 'slashing', index: 2, damage: 2 });
    s = normalizeSheet(s);
    expect(handWoundMods(s, 'sw').terms).toEqual([{ label: 'Sprained Wrist', value: -2 }]);
    expect(rollMods(s, { kind: 'weapon', key: 'prime', attack: 'weapon' }).terms).toEqual([]);
    openWound(s, WOUND_DEFAULTS['hand:5'], { id: 'w4', part: 'right_hand', kind: 'slashing', index: 5, damage: 2 });
    s = normalizeSheet(s);
    expect(s.items[0].equipped).toBeNull();
    expect(s.body.disabledHands).toEqual(['right_hand']);
  });

  it('Bleeding hurts the part of the hit that gave it', () => {
    const s = normalizeSheet({ hp: { current: 20, max: 20 }, statuses: { bleeding: 2 }, statusGroups: [{ id: 'g', key: 'bleeding', stacks: 2, duration: 'long', part: 'left_leg' }] });
    const { sheet } = startOfTurn(s, 'X');
    expect(sheet.hp.current).toBe(18);
    expect(sheet.body.damage).toEqual({ left_leg: 2 });
  });
});

describe('healing', () => {
  const fresh = (hp = 20) => normalizeSheet({ hp: { current: hp, max: hp } });
  // A change the way the server makes it: healing is settled, an unplaced loss recorded.
  const change = (prev, fn) => {
    const next = structuredClone(prev);
    fn(next);
    return normalizeSheet(recordUnplaced(prev, settleHealing(prev, normalizeSheet(next))));
  };
  const maxHpWound = (r) => ({ ...WOUND_DEFAULTS['fire:10'], parts: [{ type: 'stats', movement: 0, maxAp: 0, maxHp: -r }], starts: [] });

  it('a max-HP wound lowers the maximum first, then the hit: 10/10 hit for 3 with max HP -2 is 5/8; healing the 3 closes it at 8/10', () => {
    let s = fresh(10);
    s = change(s, (n) => {
      n.hp.current = 7; // the hit for 3
      n.body.damage = {};
      openWound(n, maxHpWound(2), { id: 'w', part: 'chest', kind: 'fire', index: 10, damage: 3 });
    });
    expect([s.hp.current, effectiveMaxHp(s), s.body.heldHp, s.body.heal]).toEqual([5, 8, 0, 0]);
    // Nothing more was recorded as damage: only the wound's 3 wait to be healed.
    expect(totalOf(s)).toBe(3);
    expect(s.body.damage).toEqual({});
    s = change(s, (n) => (n.hp.current = 8)); // healed 3
    expect([s.hp.current, s.body.heldHp, s.body.heal]).toEqual([8, 0, 3]);
    for (let i = 0; i < 3; i++) s = change(s, (n) => placeHeal(n, 'chest'));
    expect([s.hp.current, effectiveMaxHp(s), s.body.heldHp, s.body.heal, s.body.wounds.length]).toEqual([8, 10, 0, 0, 0]);
  });

  it('healing past the lowered maximum is held while the wound is open, and comes back when it closes (none is lost)', () => {
    let s = fresh();
    s = change(s, (n) => {
      n.hp.current = 19;
      openWound(n, maxHpWound(5), { id: 'w', part: 'chest', kind: 'fire', index: 10, damage: 1 });
    });
    expect([s.hp.current, effectiveMaxHp(s)]).toEqual([14, 15]);
    s = change(s, (n) => (n.hp.current = 17)); // healed 3: 1 to the maximum, 2 held
    expect([s.hp.current, s.body.heldHp, s.body.heal]).toEqual([15, 2, 1]);
    s = change(s, (n) => expect(placeHeal(n, 'chest').closed.id).toBe('w'));
    expect([s.hp.current, effectiveMaxHp(s), s.body.heldHp]).toEqual([17, 20, 0]);
  });

  it('held HP from healing: HP 12 / 18 (Charred Flesh -2, wound damage 6), healed 8: 18 and 2 held; placing all 8 gives 20', () => {
    let s = fresh();
    s.hp.current = 14;
    openWound(s, maxHpWound(2), { id: 'w', part: 'chest', kind: 'fire', index: 8, damage: 6 });
    s = normalizeSheet(s);
    s.body.damage = { head: 2 };
    s.hp.current = 12;
    s = normalizeSheet(s);
    s = change(s, (n) => (n.hp.current = 20)); // healed 8
    expect([s.hp.current, s.body.heldHp, s.body.heal]).toEqual([18, 2, 8]);
    for (let i = 0; i < 6; i++) s = change(s, (n) => placeHeal(n, 'chest'));
    for (let i = 0; i < 2; i++) s = change(s, (n) => placeHeal(n, 'head'));
    expect([s.hp.current, effectiveMaxHp(s), s.body.heldHp, s.body.heal, totalOf(s)]).toEqual([20, 20, 0, 0, 0]);
  });

  it('where a point goes: plain only or one wound at once, plain and one wound the wound first, two wounds ask', () => {
    const s = fresh();
    s.body.damage = { head: 3 };
    expect(healTarget(s.body, 'head')).toEqual({ plain: true });
    openWound(s, WOUND_DEFAULTS['head:1'], { id: 'a', part: 'head', kind: 'fire', index: 1, damage: 2 });
    expect(healTarget(s.body, 'head')).toEqual({ woundId: 'a' });
    openWound(s, WOUND_DEFAULTS['head:2'], { id: 'b', part: 'head', kind: 'fire', index: 2, damage: 2 });
    expect(healTarget(s.body, 'head')).toEqual({ problem: 'choose' });
    expect(healTarget(s.body, 'head', 'b')).toEqual({ woundId: 'b' });
    expect(healTarget(s.body, 'head', 'plain')).toEqual({ plain: true });
    expect(healTarget(s.body, 'chest')).toEqual({ problem: 'nothing' });
  });

  it('healing that undoes recorded damage (a Revert) adds nothing to place; a wound needing twice its damage takes twice the points', () => {
    const before = fresh();
    const hurt = change(before, (n) => {
      n.hp.current = 15;
      n.body.damage = { head: 5 };
    });
    const back = change(hurt, (n) => {
      n.hp.current = 20;
      n.body.damage = {};
    });
    expect(back.body.heal).toBe(0);
    let s = change(fresh(), (n) => {
      n.hp.current = 17;
      openWound(n, WOUND_DEFAULTS['decay:8'], { id: 'd', part: 'chest', kind: 'decay', index: 8, damage: 3 });
    });
    expect(s.body.wounds[0].need).toBe(6);
    s = change(s, (n) => (n.hp.current += 10));
    expect([s.hp.current, s.body.heldHp, s.body.heal]).toEqual([18, 2, 5]); // up to the maximum (15 -> 18), 2 held; past that it is lost
  });
});

const totalOf = (s) => PARTS_TOTAL(s.body);

// ---- sockets ------------------------------------------------------------------------------------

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
    ['DELETE FROM battle_tokens', 'DELETE FROM battle_marks', 'DELETE FROM stage_summons', 'DELETE FROM pictures', 'DELETE FROM scenes', 'DELETE FROM temp_npcs', 'DELETE FROM images', 'DELETE FROM characters', 'DELETE FROM wound_defs', "UPDATE scene_state SET active_scene_id = NULL, mode = 'scene'"],
    'write',
  );
  server.shared.targets.clear();
  server.shared.attacks.clear();
  server.shared.chat.clear();
});
afterEach(() => {
  bodyDice.rng = () => 0;
  bodyDice.d20 = () => 1;
});

async function client() {
  const s = connect(base, { transports: ['websocket'], forceNew: true });
  sockets.push(s);
  await new Promise((resolve) => s.on('connect', resolve));
  s.call = (event, payload) => new Promise((resolve) => s.emit(event, payload, resolve));
  return s;
}
async function setup() {
  const g = await client();
  await g.call('identity:set', { role: 'gm' });
  const id = (await g.call('scene:create', { name: 'Arena', data: png() })).id;
  await g.call('scene:set_battle_image', { id, data: png(), aspect: 2 });
  await g.call('scene:set_grid', { id, cell: 0.1, ox: 0, oy: 0 });
  await g.call('scene:activate', { id });
  await g.call('battle:mode', { mode: 'battle' });
  const fighter = async (name, type) => {
    const cid = (await g.call('character:create', { name, type })).id;
    await g.call('picture:add', { characterId: cid, data: png() });
    return { id: cid, token: (await g.call('battle:add', { characterId: cid })).id };
  };
  const a = await fighter('Aria', 'pc');
  const o = await fighter('Ogre', 'npc');
  for (const [path, value] of [['hp.max', 30], ['hp.current', 30], ['defence.physical', 12]]) await g.call('sheet:set', { characterId: o.id, path, value });
  // A helm on the Ogre's head: Physical armor 3.
  await g.call('sheet:list', { characterId: o.id, list: 'items', action: 'add', name: 'Helm', equip: { mode: 'worn', parts: ['head'] }, armor: { physical: 3, mental: 0 } });
  const helm = (await g.call('sheet:get', { characterId: o.id })).sheet.items[0];
  await g.call('sheet:list', { characterId: o.id, list: 'items', action: 'equip', id: helm.id });
  const p = await client();
  await p.call('identity:set', { role: 'player', characterId: a.id });
  await p.call('battle:target', { characterId: a.id, tokenId: o.token });
  await g.call('battle:target', { tokenId: o.token }); // the GM's own list, for when the GM acts
  return { g, p, a, o };
}
const sheetOf = async (g, id) => (await g.call('sheet:get', { characterId: id })).sheet;
const rollAt = (ctx, extra = {}) => {
  const seen = new Promise((resolve) => ctx.g.once('attack:pending', resolve));
  return ctx.p.call('attack:roll', { characterId: ctx.a.id, weapon: { kind: 'unarmed' }, enhancements: [], ...extra }).then(() => seen);
};

describe('called shots, armor and wounds', () => {
  it('a called shot has -2 and meets the part armor; a generic attack has no bonus and lands on a random part', async () => {
    const ctx = await setup();
    const called = await rollAt(ctx, { calledShot: { part: 'head' } });
    expect(called.hits).toEqual([{ tokenId: ctx.o.token, part: 'head', called: true }]);
    expect(called.roll.terms).toContainEqual({ label: 'Called shot', value: -2 });
    expect(called.roll.against.targets[0].value).toBe(15); // 12 + the helm's 3
    bodyDice.rng = () => 0.2; // the chest
    const generic = await rollAt(ctx);
    expect(generic.hits[0]).toMatchObject({ part: 'chest', called: false });
    expect(generic.roll.terms.some((t) => t.label === 'Called shot' || t.label === 'Generic attack')).toBe(false);
    expect(generic.roll.against.targets[0].value).toBe(12);
    const aim = (await ctx.p.call('body:aim', { characterId: ctx.a.id })).aim;
    expect(aim).toMatchObject({ tokenId: ctx.o.token, name: 'Ogre', armored: ['head'], armor: null });
    expect((await ctx.g.call('body:aim', { characterId: ctx.a.id })).aim.armor.head.physical).toBe(3);
  });

  it('a Heavy Hit opens a wound that holds its damage; Revert takes it back; the GM can move the hit to another part', async () => {
    const ctx = await setup();
    const pending = await rollAt(ctx, { calledShot: { part: 'chest' } });
    server.shared.attacks.get(pending.id).roll.natural = 10;
    // 20 vs 12 on the chest: a Heavy Hit, 4 + 1 = 5 slashing. The wound roll d10 = 2: Cracked Ribs.
    bodyDice.rng = () => 0.15;
    expect((await ctx.g.call('attack:apply', { id: pending.id, total: 20, base: 4, kind: 'slashing', ap: 1 })).ok).toBe(true);
    let ogre = await sheetOf(ctx.g, ctx.o.id);
    expect(ogre.hp.current).toBe(25);
    expect(ogre.body.wounds).toMatchObject([{ name: 'Cracked Ribs', part: 'chest', damage: 5, index: 2 }]);
    expect(ogre.effects.some((e) => e.wound)).toBe(true);
    const card = server.shared.chat.history().filter((m) => m.type === 'effects').at(-1);
    expect(card.text).toMatch(/Wound on the Chest: Cracked Ribs/);
    expect((await ctx.g.call('effects:revert', { messageId: card.id })).ok).toBe(true);
    ogre = await sheetOf(ctx.g, ctx.o.id);
    expect(ogre.hp.current).toBe(30);
    expect(ogre.body.wounds).toEqual([]);

    // On the card the GM moves the hit to the head (called): the helm's 3 joins the Defence: 19 vs 15, a plain Hit, damage on the head.
    const again = await rollAt(ctx, { calledShot: { part: 'chest' } });
    server.shared.attacks.get(again.id).roll.natural = 10;
    await ctx.g.call('attack:apply', { id: again.id, total: 19, base: 4, kind: 'slashing', ap: 1, hits: [{ tokenId: ctx.o.token, part: 'head', called: true }] });
    ogre = await sheetOf(ctx.g, ctx.o.id);
    expect(ogre.hp.current).toBe(26);
    expect(ogre.body.damage).toEqual({ head: 4 });
    expect(ogre.body.wounds).toEqual([]);
  });

  it('a Save against the wound, DC 10 + twice the HP taken: a pass leaves plain damage; Psychic asks for a Mental Save', async () => {
    const ctx = await setup();
    const pending = await rollAt(ctx, { calledShot: { part: 'chest' } });
    server.shared.attacks.get(pending.id).roll.natural = 10;
    bodyDice.d20 = () => 20; // 20 vs DC 10 + 2 x 5 = 20: resisted
    await ctx.g.call('attack:apply', { id: pending.id, total: 20, base: 4, kind: 'psychic', ap: 1 });
    const ogre = await sheetOf(ctx.g, ctx.o.id);
    expect(ogre.body.wounds).toEqual([]);
    expect(ogre.body.damage).toEqual({ chest: 5 });
    const card = server.shared.chat.history().filter((m) => m.type === 'effects').at(-1);
    expect(card.text).toMatch(/Mental Save against a wound on the Chest: 20 vs DC 20, Resisted/);
    expect(card.text).toMatch(/No wound: the damage stays plain damage on the Chest/);
  });

  it('a rest heals; the points wait to be placed (the GM is told for an NPC), and body:heal places them by the smart rule', async () => {
    const ctx = await setup();
    const g = ctx.g;
    await g.call('sheet:set', { characterId: ctx.o.id, path: 'stats.strength', value: 5 });
    await g.call('sheet:set', { characterId: ctx.o.id, path: 'hp.current', value: 24 }); // 6 damage on a random part: the Head
    let ogre = await sheetOf(g, ctx.o.id);
    expect(ogre.body.damage).toEqual({ head: 6 });
    const told = new Promise((resolve) => g.once('body:heal_pending', resolve));
    await g.call('sheet:set', { characterId: ctx.o.id, path: 'rest.current', value: 5 });
    expect((await g.call('rest:take', { characterId: ctx.o.id, kind: 'short', spend: 4 })).ok).toBe(true);
    expect(await told).toMatchObject({ characterId: ctx.o.id, heal: 4 });
    expect((await ctx.p.call('body:heal', { characterId: ctx.o.id, part: 'head' })).ok).toBe(false); // not the player's
    expect((await g.call('body:heal', { characterId: ctx.o.id, part: 'chest' })).code).toBe('nothing_to_heal');
    for (let i = 0; i < 4; i++) expect((await g.call('body:heal', { characterId: ctx.o.id, part: 'head' })).ok).toBe(true);
    ogre = await sheetOf(g, ctx.o.id);
    expect([ogre.hp.current, ogre.body.heal, ogre.body.damage.head]).toEqual([28, 0, 2]);
    expect((await g.call('body:heal', { characterId: ctx.o.id, part: 'head' })).code).toBe('no_heal');
  });

  it('Place all puts every point by the usual rule; Undo takes the last placing back until something else changes', async () => {
    const ctx = await setup();
    const g = ctx.g;
    await g.call('sheet:set', { characterId: ctx.o.id, path: 'stats.strength', value: 5 });
    await g.call('sheet:set', { characterId: ctx.o.id, path: 'hp.current', value: 24 }); // 6 on the Head
    await g.call('sheet:set', { characterId: ctx.o.id, path: 'rest.current', value: 5 });
    await g.call('rest:take', { characterId: ctx.o.id, kind: 'short', spend: 4 });
    expect((await g.call('body:heal_can_undo', { characterId: ctx.o.id })).canUndo).toBe(false);
    expect((await g.call('body:heal_all', { characterId: ctx.o.id })).ok).toBe(true);
    let ogre = await sheetOf(g, ctx.o.id);
    expect([ogre.body.heal, ogre.body.damage.head]).toEqual([0, 2]);
    expect((await g.call('body:heal_can_undo', { characterId: ctx.o.id })).canUndo).toBe(true);
    expect((await g.call('body:heal_undo', { characterId: ctx.o.id })).ok).toBe(true);
    ogre = await sheetOf(g, ctx.o.id);
    expect([ogre.hp.current, ogre.body.heal, ogre.body.damage.head]).toEqual([28, 4, 6]);
    expect((await g.call('body:heal_undo', { characterId: ctx.o.id })).code).toBe('nothing_to_undo');
    // A placing, then a change: it can no longer be taken back.
    await g.call('body:heal', { characterId: ctx.o.id, part: 'head' });
    await g.call('sheet:set', { characterId: ctx.o.id, path: 'hp.current', value: 20 });
    expect((await g.call('body:heal_undo', { characterId: ctx.o.id })).code).toBe('changed');
  });

  it('the GM edits a wound slot and can reset it; players cannot', async () => {
    const ctx = await setup();
    expect((await ctx.p.call('wound:save', { slot: 'head:1', wound: { name: 'X' } })).ok).toBe(false);
    await ctx.g.call('wound:save', { slot: 'head:1', wound: { name: 'Black Eye', text: 'Ow.', parts: [] } });
    expect((await ctx.p.call('wound:library')).wounds['head:1']).toMatchObject({ name: 'Black Eye', edited: true });
    await ctx.g.call('wound:reset', { slot: 'head:1' });
    expect((await ctx.p.call('wound:library')).wounds['head:1']).toMatchObject({ name: 'Ringing Ears', edited: false });
  });
});

describe('placing all healing, and taking it back', () => {
  it('places by the usual rule: the worst wound first, then plain damage', async () => {
    const { placeAllHeal, nextHealTarget } = await import('../../shared/body.js');
    let s = normalizeSheet({ hp: { current: 20, max: 20 } });
    s.hp.current = 12;
    s.body.damage = { head: 2 };
    openWound(s, WOUND_DEFAULTS['head:3'], { id: 'a', part: 'head', kind: 'slashing', index: 3, damage: 3 });
    openWound(s, WOUND_DEFAULTS['hand:2'], { id: 'b', part: 'left_hand', kind: 'slashing', index: 2, damage: 3 });
    s = normalizeSheet(s);
    expect(nextHealTarget(s.body)).toEqual({ part: 'head', choice: 'a' });
    s.body.heal = 7;
    const closed = placeAllHeal(s);
    expect(closed.map((w) => w.id)).toEqual(['a', 'b']);
    expect([s.body.heal, s.body.damage.head]).toEqual([0, 1]);
  });
});
