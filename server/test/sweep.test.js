import { describe, it, expect, beforeAll, afterAll, beforeEach, vi } from 'vitest';
import { io as connect } from 'socket.io-client';

// The fixes and rules of 0.2.61 (the sweep), over the sockets. `dice.d20`: what every d20 shows.
const dice = vi.hoisted(() => ({ d20: null }));
vi.mock('node:crypto', async (original) => {
  const real = await original();
  return { ...real, randomInt: (a, b, ...rest) => (b === 21 && dice.d20 != null ? dice.d20 : real.randomInt(a, b, ...rest)) };
});
const { createDb, initSchema } = await import('../db.js');
const { createServer } = await import('../app.js');
const { bodyDice } = await import('../../shared/body.js');

let db, server, base;
let sockets = [];
const png = () => Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 0]), Buffer.alloc(4)]);
const listen = async () => {
  server = createServer({ db });
  await new Promise((r) => server.httpServer.listen(0, r));
  base = `http://localhost:${server.httpServer.address().port}`;
};
const close = async () => {
  sockets.forEach((s) => s.close());
  sockets = [];
  await server.shared.saving;
  server.io.close();
  await new Promise((r) => server.httpServer.close(r));
};
beforeAll(async () => {
  db = createDb({ url: 'file::memory:' });
  await initSchema(db);
  await listen();
});
afterAll(async () => {
  await close();
  db.close();
});
beforeEach(async () => {
  dice.d20 = 3; // a miss unless a test says otherwise
  await db.batch(['battle_tokens', 'battle_marks', 'stage_summons', 'pictures', 'scenes', 'temp_npcs', 'images', 'characters', 'arcane_locks', 'battle_state'].map((t) => `DELETE FROM ${t}`).concat("UPDATE scene_state SET active_scene_id = NULL, mode = 'scene'"), 'write');
  Object.assign(server.shared, { combat: null, openScene: null, rewind: [], unseen: null, locks: [] });
  for (const k of ['targets', 'fights', 'savedState', 'saves', 'contests', 'retroChains', 'replays', 'reactions', 'offers']) server.shared[k]?.clear();
  server.shared.chat.clear();
});

async function client(identity) {
  const s = connect(base, { transports: ['websocket'], forceNew: true });
  sockets.push(s);
  s.got = [];
  s.onAny((event, data) => s.got.push([event, data]));
  await new Promise((r) => s.on('connect', r));
  s.call = (event, payload = {}) => new Promise((r) => s.emit(event, payload, r));
  s.ok = async (event, payload) => {
    const r = await s.call(event, payload);
    expect({ event, ok: r.ok, error: r.error }).toEqual({ event, ok: true, error: undefined });
    return r;
  };
  await s.ok('identity:set', identity);
  return s;
}
const later = (ms = 40) => new Promise((r) => setTimeout(r, ms));
const chat = () => server.shared.chat.history();
const cards = (kind) => chat().filter((m) => m.type === 'effects' && (!kind || m.kind === kind));
const sheetOf = async (g, id) => (await g.ok('sheet:get', { characterId: id })).sheet;
const names = (list) => list.map((x) => x.name);

async function scene(g, name = 'Arena') {
  const { id } = await g.ok('scene:create', { name, data: png() });
  await g.ok('scene:set_battle_image', { id, data: png(), aspect: 2 });
  await g.ok('scene:set_grid', { id, cell: 0.05, ox: 0, oy: 0 });
  await g.ok('scene:activate', { id });
  await g.ok('battle:mode', { mode: 'battle' });
  return id;
}
async function fighter(g, name, type, [col, row], set = {}) {
  const { id } = await g.ok('character:create', { name, type });
  for (const [path, value] of Object.entries({ 'hp.max': 20, 'hp.current': 20, 'defence.physical': 10, 'defence.mental': 10, ...set })) await g.ok('sheet:set', { characterId: id, path, value });
  await g.ok('picture:add', { characterId: id, data: png() });
  const token = (await g.ok('battle:add', { characterId: id })).id;
  await g.ok('battle:place', { id: token, col, row });
  return { id, token };
}
// Ada (a PC, her Unarmed Attack 2 slashing) next to an Orc.
async function setup() {
  const g = await client({ role: 'gm' });
  const sceneId = await scene(g);
  const ada = await fighter(g, 'Ada', 'pc', [2, 2], { unarmed: { base: 2, kind: 'slashing' } });
  const orc = await fighter(g, 'Orc', 'npc', [3, 2]);
  const p = await client({ role: 'player', characterId: ada.id });
  await p.ok('battle:target', { tokenId: orc.token, only: true });
  return { g, p, ada, orc, sceneId };
}
const punch = (s, who, extra = {}) => s.call('attack:roll', { characterId: who.id, weapon: { kind: 'unarmed' }, enhancements: [], ...extra });
// Turns run: Ada first, then the others.
async function fight(g, first) {
  await g.ok('combat:start');
  for (const e of server.shared.combat.order) await g.ok('combat:set_initiative', { tokenId: e.tokenId, value: e.tokenId === first.token ? 20 : 5 });
  await g.ok('combat:begin');
}

describe('an attack and the Effects that end with it', () => {
  it('counts Feinted and an Applies Once Defence for that attack, then ends them; Revert brings them back and Change uses them up again', async () => {
    const { g, p, ada, orc } = await setup();
    await g.ok('effect:give', { characterId: orc.id, effectId: 'default:feinted' });
    dice.d20 = 12;
    const r = await punch(p, ada);
    expect((await sheetOf(g, orc.id)).hp.current).toBe(17); // 2 + 1
    expect(names((await sheetOf(g, orc.id)).effects)).toEqual([]);
    await g.ok('effects:revert', { messageId: r.card });
    expect(names((await sheetOf(g, orc.id)).effects)).toEqual(['Feinted']);
    const again = await g.ok('effects:change', { messageId: r.card, base: 4 });
    expect((await sheetOf(g, orc.id)).hp.current).toBe(15);
    expect(names((await sheetOf(g, orc.id)).effects)).toEqual([]);
    await g.ok('effects:revert', { messageId: again.messageId });

    await g.ok('effect:remove', { characterId: orc.id, id: (await sheetOf(g, orc.id)).effects[0].id });
    const { effect } = await g.ok('effect:save', { effect: { name: 'Parry', once: true, parts: [{ type: 'defence', physical: 5, mental: 0 }] } });
    await g.ok('effect:give', { characterId: orc.id, effectId: effect.id });
    await punch(p, ada);
    const row = cards('attack').at(-1).blocks[0].rows[0];
    expect(row.params.value.v).toBe(15);
    expect(row.params.result.t).toBe('Miss');
    expect(names((await sheetOf(g, orc.id)).effects)).toEqual([]);
  });

  it('a use-once Dodge is used up also when Exposed cancels it out', async () => {
    const { g, p, ada, orc } = await setup();
    await g.ok('effect:give', { characterId: orc.id, effectId: 'default:dodge' });
    await g.ok('status:add', { characterId: orc.id, key: 'exposed' });
    const r = await punch(p, ada);
    expect(r.message.roll.advantage.net).toBe(0);
    expect(names((await sheetOf(g, orc.id)).effects)).toEqual([]);
    await g.ok('effects:revert', { messageId: r.card });
    expect(names((await sheetOf(g, orc.id)).effects)).toEqual(['Dodge']);
  });

  it('a natural 1 misses whatever the total, until the GM sets another one; a hit never raises HP below 0', async () => {
    const { g, p, ada, orc } = await setup();
    await g.ok('sheet:set', { characterId: orc.id, path: 'defence.physical', value: 0 });
    dice.d20 = 1;
    const r = await punch(p, ada);
    expect((await sheetOf(g, orc.id)).hp.current).toBe(20);
    expect((await g.ok('effects:edit', { messageId: r.card })).menu.roll.natural).toBe(1);
    await g.ok('effects:change', { messageId: r.card, total: 3 });
    expect((await sheetOf(g, orc.id)).hp.current).toBe(18);
    await g.ok('sheet:set', { characterId: orc.id, path: 'hp.current', value: -5 });
    dice.d20 = 12;
    await punch(p, ada);
    expect((await sheetOf(g, orc.id)).hp.current).toBeLessThanOrEqual(-5);
  });

  it('only the rolls of spells are hidden with the spell details; the Save of an ordinary hit is not', async () => {
    const { g, p, ada, orc } = await setup();
    await g.ok('sheet:set', { characterId: ada.id, path: 'unarmed', value: { base: 2, kind: 'slashing', statuses: [{ key: 'bleeding', stacks: 1, duration: 'long', dc: 99 }] } });
    await g.ok('lock:toggle', { key: 'hide:spells' });
    dice.d20 = 12;
    await punch(p, ada);
    const save = (await p.ok('chat:get')).messages.filter((m) => m.type === 'roll' && m.characterName === 'Orc').at(-1);
    expect(save.redacted).toBeUndefined();
    expect((await sheetOf(g, orc.id)).statuses.bleeding).toBe(1);
  });
});

describe('AP', () => {
  it('is free outside a fight, full at Begin combat, and two attacks at once cannot spend the same AP', async () => {
    const { g, p, ada } = await setup();
    await g.ok('sheet:set', { characterId: ada.id, path: 'ap.current', value: 0 });
    expect((await punch(p, ada)).ok).toBe(true);
    expect((await sheetOf(g, ada.id)).ap.current).toBe(0);
    await fight(g, ada);
    expect((await sheetOf(g, ada.id)).ap.current).toBe(4);
    await g.ok('sheet:set', { characterId: ada.id, path: 'ap.current', value: 1 });
    const both = await Promise.all([punch(p, ada), punch(p, ada)]);
    expect(both.map((r) => r.ok)).toEqual([true, false]);
    expect(both[1].code).toBe('no_ap');
  });

  it('comes back with a Revert only within the same turn', async () => {
    const { g, p, ada } = await setup();
    await fight(g, ada);
    const now = await punch(p, ada);
    await g.ok('effects:revert', { messageId: now.card });
    expect((await sheetOf(g, ada.id)).ap.current).toBe(4);
    const old = await punch(p, ada);
    await g.ok('combat:next');
    await g.ok('combat:next'); // her turn again, with 4 AP
    await punch(p, ada);
    expect((await sheetOf(g, ada.id)).ap.current).toBe(3);
    await g.ok('effects:revert', { messageId: old.card });
    expect((await sheetOf(g, ada.id)).ap.current).toBe(3);
    await g.ok('effects:change', { messageId: old.card, base: 1 }); // made again: it takes none either
    expect((await sheetOf(g, ada.id)).ap.current).toBe(3);
  });

  it('Stunned and Surprised take theirs at once and give it back; Doomed takes HP for good', async () => {
    const { g, ada } = await setup();
    const set = (path, value) => g.ok('sheet:set', { characterId: ada.id, path, value });
    await set('statuses.stunned', 1);
    await set('statuses.surprised', 1);
    let s = await sheetOf(g, ada.id);
    expect(s.ap.current).toBe(1);
    expect((await g.call('sheet:set', { characterId: ada.id, path: 'ap.current', value: 2 })).ok).toBe(false); // over the maximum
    await set('statuses.stunned', 0);
    expect((await sheetOf(g, ada.id)).ap.current).toBe(2);
    await set('ap.current', 1);
    await set('statuses.surprised', 0);
    expect((await sheetOf(g, ada.id)).ap.current).toBe(3);
    await set('statuses.doomed', 3);
    s = await sheetOf(g, ada.id);
    expect(s.hp.current).toBe(17);
    expect(Object.values(s.body.damage).reduce((a, b) => a + b, 0)).toBe(0);
    await set('statuses.doomed', 0);
    expect((await sheetOf(g, ada.id)).hp.current).toBe(17);
  });

  it('a higher Strength brings its Rest Points', async () => {
    const { g, ada } = await setup();
    await g.ok('sheet:set', { characterId: ada.id, path: 'stats.strength', value: 4 });
    expect((await sheetOf(g, ada.id)).rest.current).toBe(4);
  });
});

describe('distance, contests and Grappled', () => {
  it('is measured from the nearest squares: a 3x3 troll beside her is in reach, flanked and asked to react', async () => {
    const { g, p, ada, orc } = await setup();
    await g.ok('battle:remove', { id: orc.token });
    const troll = await fighter(g, 'Troll', 'npc', [3, 1], { size: 3 });
    const bob = await fighter(g, 'Bob', 'pc', [6, 2]);
    await g.ok('status:add', { characterId: troll.id, key: 'deafened' });
    await p.ok('battle:target', { tokenId: troll.token, only: true });
    const { sheet } = await g.ok('sheet:list', { characterId: ada.id, list: 'items', action: 'add', name: 'Sword', weapon: { base: 3, kind: 'slashing', range: 1 } });
    await g.ok('sheet:list', { characterId: ada.id, list: 'items', action: 'equip', id: sheet.items[0].id });
    const r = await p.ok('attack:roll', { characterId: ada.id, weapon: { kind: 'item', itemId: sheet.items[0].id }, enhancements: [] });
    expect(r.needsConfirm).toBeUndefined();
    expect(r.message.roll.advantage.sources.map((x) => x.label)).toContain('Flanked and Deafened');
    expect(bob.id).toBeTruthy();
    await fight(g, ada);
    const move = await p.ok('battle:move', { tokenId: ada.token, dc: -1, dr: 0 });
    expect(move.waiting.names).toEqual(['Troll']);
  });

  it('the helpless lose a contest of the body with no roll and no prompt', async () => {
    const { g, p, ada, orc } = await setup();
    await g.ok('status:add', { characterId: orc.id, key: 'unconscious' });
    await p.ok('basic:use', { characterId: ada.id, actionId: 'default:grapple' });
    expect(chat().filter((m) => m.type === 'roll' && m.characterName === 'Orc')).toHaveLength(0);
    const s = await sheetOf(g, orc.id);
    expect(s.statuses.grappled).toBe(1);
    expect(s.statusGroups.find((x) => x.key === 'grappled').by).toBe(ada.id);
    expect(cards('action').at(-1).text).toMatch(/Orc is Unconscious: Ada wins with no roll/);
  });

  it('Escape: Body Movement against the grappler, 1 AP in a fight; a win ends Grappled, and Revert puts it back', async () => {
    const { g, p, ada, orc } = await setup();
    await g.ok('status:add', { characterId: ada.id, key: 'grappled' });
    expect(await p.call('status:escape', { characterId: ada.id })).toMatchObject({ ok: false, code: 'no_grappler' });
    await g.ok('sheet:set', { characterId: ada.id, path: 'statuses.grappled', value: 0 });
    await g.ok('status:add', { characterId: ada.id, key: 'grappled', by: orc.id });
    await fight(g, ada);
    dice.d20 = 10; // a tie holds
    await p.ok('status:escape', { characterId: ada.id });
    expect(await sheetOf(g, ada.id)).toMatchObject({ ap: { current: 3 }, statuses: { grappled: 1 } });
    await g.ok('sheet:set', { characterId: ada.id, path: 'stats.dexterity', value: 3 });
    await p.ok('status:escape', { characterId: ada.id });
    expect((await sheetOf(g, ada.id)).statuses.grappled).toBeUndefined();
    await g.ok('effects:revert', { messageId: cards('action').at(-1).id });
    expect(await sheetOf(g, ada.id)).toMatchObject({ ap: { current: 3 }, statuses: { grappled: 1 } });
  });

  it('a contested action on a temporary NPC says that there is no sheet', async () => {
    const { g, p, ada } = await setup();
    const { id } = await g.ok('temp_npc:create', { name: 'Dummy' });
    await g.ok('picture:add', { tempNpcId: id, data: png() });
    const token = (await g.ok('battle:add', { tempNpcId: id })).id;
    await p.ok('battle:target', { tokenId: token, only: true });
    await p.ok('basic:use', { characterId: ada.id, actionId: 'default:grapple' });
    expect(cards('action').at(-1).text).toMatch(/Dummy: \(temporary NPC: no sheet, judge by hand\)/);
  });

  it("an Effect on one stat's Saves counts on a Physical Save made with it", async () => {
    const { g, ada } = await setup();
    await g.ok('sheet:set', { characterId: ada.id, path: 'stats.dexterity', value: 2 });
    const { effect } = await g.ok('effect:save', { effect: { name: 'Hurt leg', parts: [{ type: 'roll', scope: 'save:dexterity', adv: -1 }] } });
    await g.ok('effect:give', { characterId: ada.id, effectId: effect.id });
    const save = async () => (await g.ok('roll:make', { characterId: ada.id, kind: 'save', key: 'physical' })).message.roll.advantage.net;
    expect(await save()).toBe(-1);
    await g.ok('sheet:set', { characterId: ada.id, path: 'stats.strength', value: 3 });
    expect(await save()).toBe(0);
  });
});

describe('turns and the end of a fight', () => {
  it('what one puts on another until the next turn ends at the start of the turn of the one who did it', async () => {
    const { g, p, ada, orc } = await setup();
    const { effect } = await g.ok('effect:save', { effect: { name: 'Marked', duration: 'next_turn', parts: [{ type: 'against', adv: 1 }] } });
    await g.ok('sheet:set', { characterId: ada.id, path: 'unarmed', value: { base: 2, kind: 'slashing', effects: [{ id: effect.id, to: 'target' }] } });
    await fight(g, ada);
    await punch(p, ada);
    await g.ok('combat:next'); // the Orc's turn
    expect(names((await sheetOf(g, orc.id)).effects)).toEqual(['Marked']);
    await g.ok('combat:next'); // Ada's again
    expect(names((await sheetOf(g, orc.id)).effects)).toEqual([]);
    expect(cards('turn').at(-1).text).toMatch(/Orc: Marked ends/);
  });

  it('End combat ends what counts turns, on one card that can be reverted; Long stays', async () => {
    const { g, ada, orc } = await setup();
    await g.ok('effect:give', { characterId: ada.id, effectId: 'default:dodge' });
    await g.ok('status:add', { characterId: orc.id, key: 'dazed', stacks: 1, duration: 'minute' });
    await g.ok('status:add', { characterId: orc.id, key: 'slowed', stacks: 1, duration: 'long' });
    await fight(g, orc);
    await g.ok('combat:end');
    expect((await sheetOf(g, orc.id)).statuses).toEqual({ slowed: 1 });
    expect(names((await sheetOf(g, ada.id)).effects)).toEqual([]);
    await g.ok('effects:revert', { messageId: cards('turn').at(-1).id });
    expect((await sheetOf(g, orc.id)).statuses).toEqual({ slowed: 1, dazed: 1 });
    expect(names((await sheetOf(g, ada.id)).effects)).toEqual(['Dodge']);
  });

  it('a fight waits with its scene, frozen, is marked in the list, and can be ended from there', async () => {
    const { g, p, ada, sceneId } = await setup();
    await fight(g, ada);
    await g.ok('combat:next');
    const other = await scene(g, 'Tavern');
    expect(server.shared.combat).toBe(null);
    const fightOf = async (id) => (await g.ok('library:get')).library.scenes.find((s) => s.id === id).fight;
    expect(await fightOf(sceneId)).toMatchObject({ round: 1, phase: 'active' });
    expect(await fightOf(other)).toBe(null);
    await p.ok('rest:take', { characterId: ada.id, kind: 'short', spend: 0 }); // not fighting here
    await g.ok('scene:activate', { id: sceneId });
    expect(server.shared.combat).toMatchObject({ round: 1, activeIndex: 1 });
    await g.ok('scene:activate', { id: other });
    await g.ok('combat:end', { sceneId });
    expect(await fightOf(sceneId)).toBe(null);
    await g.ok('scene:activate', { id: sceneId });
    expect(server.shared.combat).toBe(null);
  });

  it('a restart keeps the fight and the targets', async () => {
    const { g, ada, orc } = await setup();
    await fight(g, ada);
    await g.ok('combat:next');
    const order = structuredClone(server.shared.combat.order);
    await close();
    await listen();
    const g2 = await client({ role: 'gm' });
    const { stage } = await g2.ok('stage:get');
    expect(stage.battle.combat).toMatchObject({ round: 1, activeTokenId: orc.token });
    expect(server.shared.combat.order).toEqual(order);
    expect(stage.battle.tokens.find((t) => t.id === orc.token).targetedBy).toEqual([`pc:${ada.id}`]);
    await g2.ok('combat:next');
    expect(server.shared.combat.round).toBe(2);
  });

  it('the offers of an Opportunity Attack go when the combat ends', async () => {
    const { g, p, ada, orc } = await setup();
    await fight(g, ada);
    const r = await p.ok('battle:move', { tokenId: ada.token, dc: -1, dr: 0 });
    expect(r.waiting.names).toEqual(['Orc']);
    await g.ok('combat:end');
    expect((await g.ok('reaction:list')).reactions).toEqual([]);
    await later();
    expect(p.got.find(([e]) => e === 'reaction:done')[1]).toMatchObject({ cancelled: true });
    expect(orc.id).toBeTruthy();
  });
});

describe('Rewind', () => {
  it('marks the cards, takes the Saves away, and keeps what was typed since', async () => {
    const { g, p, ada, orc } = await setup();
    const bob = await fighter(g, 'Bob', 'pc', [2, 3]);
    await g.ok('sheet:set', { characterId: ada.id, path: 'unarmed', value: { base: 5, kind: 'slashing', statuses: [{ key: 'burning', stacks: 1, dc: 99 }] } });
    await fight(g, ada);
    await p.ok('battle:target', { tokenId: bob.token });
    dice.d20 = 15;
    const r = await punch(p, ada);
    expect((await sheetOf(g, orc.id)).hp.current).toBe(14);
    expect((await g.ok('save:list')).saves.length).toBeGreaterThan(0);
    await g.ok('sheet:list', { characterId: ada.id, list: 'features', action: 'add', name: 'Brave' });
    await g.ok('battle:rewind');
    expect(await sheetOf(g, orc.id)).toMatchObject({ hp: { current: 20 }, statuses: {} });
    const mine = await sheetOf(g, ada.id);
    expect(mine.ap.current).toBe(4);
    expect(names(mine.features)).toEqual(['Brave']);
    expect((await g.ok('save:list')).saves).toEqual([]);
    expect(chat().find((m) => m.id === r.card)).toMatchObject({ status: 'rewound', editable: false, reversible: false });
    expect((await g.call('effects:revert', { messageId: r.card })).ok).toBe(false);
    expect((await g.call('effects:change', { messageId: r.card, base: 3 })).ok).toBe(false);
    expect((await sheetOf(g, orc.id)).hp.current).toBe(20);
  });

  it('asks again for a Save answered since, and a card reverted since stands again', async () => {
    const { g, p, ada, orc } = await setup();
    const bob = await fighter(g, 'Bob', 'pc', [2, 3]);
    await g.ok('sheet:set', { characterId: ada.id, path: 'unarmed', value: { base: 2, kind: 'slashing', statuses: [{ key: 'burning', stacks: 1, dc: 99 }] } });
    await fight(g, ada);
    await p.ok('battle:target', { tokenId: bob.token, only: true });
    dice.d20 = 12;
    const r = await punch(p, ada);
    await g.ok('battle:place', { id: orc.token, col: 9, row: 2 }); // the step to go back to
    const { saves } = await g.ok('save:list');
    await g.ok('save:answer', { id: saves[0].id, ap: 0 });
    await g.ok('effects:revert', { messageId: r.card });
    expect(await sheetOf(g, bob.id)).toMatchObject({ hp: { current: 20 }, statuses: {} });
    await g.ok('battle:rewind');
    expect(await sheetOf(g, bob.id)).toMatchObject({ hp: { current: 18 }, statuses: {} });
    expect((await g.ok('save:list')).saves.map((x) => x.id)).toEqual(saves.map((x) => x.id));
    expect(chat().find((m) => m.id === r.card).status).toBe('applied');
    await g.ok('effects:revert', { messageId: r.card });
    expect((await sheetOf(g, bob.id)).hp.current).toBe(20);
  });
});

describe('names the players must not read', () => {
  it('a hidden creature is "Someone unseen" in the chat and the prompts; the GM reads its name and gets the card', async () => {
    const { g, p, ada, orc } = await setup();
    await g.ok('sheet:set', { characterId: orc.id, path: 'unarmed', value: { base: 2, kind: 'slashing', statuses: [{ key: 'burning', stacks: 1, dc: 99 }] } });
    await g.ok('battle:update', { id: orc.token, hidden: true });
    await g.ok('battle:target', { tokenId: ada.token });
    p.got.length = 0;
    dice.d20 = 14;
    await punch(g, orc); // by it
    await g.ok('battle:target', { tokenId: orc.token, only: true });
    const r = await punch(g, ada); // on it
    await later();
    expect(JSON.stringify(p.got)).not.toMatch(/Orc/);
    const mine = p.got.filter(([e]) => e === 'chat:message').map(([, m]) => m);
    expect(mine.filter((m) => m.type === 'roll').map((m) => m.characterName)).toContain('Someone unseen');
    expect(mine.filter((m) => m.type === 'effects').at(-1).blocks[0]).toMatchObject({ name: 'Someone unseen' });
    expect(p.got.find(([e, d]) => e === 'save:ask' && d.kind === 'apply')[1].source).toBe('Someone unseen (Unarmed Attack)');
    expect(JSON.stringify((await p.ok('chat:get')).messages)).not.toMatch(/Orc/);
    expect(JSON.stringify((await g.ok('chat:get')).messages)).toMatch(/Orc/);
    await g.ok('effects:revert', { messageId: r.card });
    // Shown later, it stays unseen in what was said before.
    await g.ok('battle:update', { id: orc.token, hidden: false });
    expect(JSON.stringify((await p.ok('chat:get')).messages)).not.toMatch(/Orc/);
  });

  it('its turns are only told to the GM', async () => {
    const { g, p, ada, orc } = await setup();
    await g.ok('status:add', { characterId: orc.id, key: 'bleeding', stacks: 1 });
    await g.ok('battle:update', { id: orc.token, hidden: true });
    await fight(g, ada);
    await later();
    p.got.length = 0;
    await g.ok('combat:next');
    await later();
    expect(p.got.filter(([e]) => e === 'chat:message')).toEqual([]);
    expect(g.got.filter(([e]) => e === 'chat:message').map(([, m]) => m.text ?? '').join('\n')).toMatch(/Orc's turn[\s\S]*Bleeding 1/);
  });

  it('a silhouette and a race script hide the name on the map, in the turn order and in the chat', async () => {
    const { g, p, ada, orc } = await setup();
    await g.ok('stage:summon', { characterId: orc.id, silhouette: true });
    await punch(p, ada);
    await fight(g, ada);
    await g.ok('combat:next');
    await later();
    const { stage } = await p.ok('stage:get');
    expect(stage.battle.tokens.find((t) => t.id === orc.token).name).toBe('???');
    expect(stage.battle.combat.order.find((e) => e.tokenId === orc.token).name).toBe('???');
    expect((await g.ok('stage:get')).stage.battle.tokens.find((t) => t.id === orc.token).name).toBe('Orc');
    expect(p.got.filter(([e, f]) => e === 'battle:fx' && f.kind === 'turn').at(-1)[1].name).toBe('???');
    expect(JSON.stringify((await p.ok('chat:get')).messages)).not.toMatch(/Orc/);
    expect(JSON.stringify((await p.ok('chat:get')).messages)).toMatch(/\?\?\?/);
    expect(ada.id).toBeTruthy();
  });
});

describe('items, trades and spells', () => {
  it('using an item is a chat line with Revert, which gives the use back', async () => {
    const { g, p, ada } = await setup();
    const { sheet } = await g.ok('sheet:list', { characterId: ada.id, list: 'items', action: 'add', name: 'Potion', usesMax: 3 });
    const { id } = sheet.items[0];
    await p.ok('sheet:list', { characterId: ada.id, list: 'items', action: 'use', id });
    const card = cards('effect').at(-1);
    expect(card.text).toMatch(/Ada uses Potion\.[\s\S]*2 left/);
    await g.ok('effects:revert', { messageId: card.id });
    expect((await sheetOf(g, ada.id)).items[0].uses.current).toBe(3);
  });

  it("an item takes the Effects of its giver's library along", async () => {
    const { g, ada, orc } = await setup();
    let { sheet } = await g.ok('sheet:list', { characterId: ada.id, list: 'effectDefs', action: 'add', effect: { name: 'Glow', parts: [] } });
    ({ sheet } = await g.ok('sheet:list', { characterId: ada.id, list: 'items', action: 'add', name: 'Lamp', usesMax: 2, effects: [{ id: sheet.effectDefs[0].id }] }));
    await g.ok('item:transfer', { fromId: ada.id, toId: orc.id, itemId: sheet.items[0].id });
    const got = await sheetOf(g, orc.id);
    expect(names(got.effectDefs)).toEqual(['Glow']);
    await g.ok('sheet:list', { characterId: orc.id, list: 'items', action: 'use', id: got.items[0].id });
    expect(names((await sheetOf(g, orc.id)).effects)).toEqual(['Glow']);
  });

  it('a trade offer waits for a player who reloads', async () => {
    const { g, p, ada } = await setup();
    const bob = await fighter(g, 'Bob', 'pc', [2, 3]);
    const { sheet } = await g.ok('sheet:list', { characterId: ada.id, list: 'items', action: 'add', name: 'Ring' });
    await p.ok('trade:offer', { fromId: ada.id, toId: bob.id, itemId: sheet.items[0].id });
    const b = await client({ role: 'player', characterId: bob.id });
    const { offers } = await b.ok('trade:list');
    expect(offers).toMatchObject([{ fromName: 'Ada', itemName: 'Ring', toId: bob.id }]);
    expect((await p.ok('trade:list')).offers).toEqual([]);
    await b.ok('trade:respond', { offerId: offers[0].offerId, accept: true });
    expect(names((await sheetOf(g, bob.id)).items)).toEqual(['Ring']);
  });

  it('Revert puts back in the hand what a Shattered Arm dropped', async () => {
    const { g, p, ada, orc } = await setup();
    const { sheet } = await g.ok('sheet:list', { characterId: orc.id, list: 'items', action: 'add', name: 'Axe', weapon: { base: 3, kind: 'slashing' } });
    await g.ok('sheet:list', { characterId: orc.id, list: 'items', action: 'equip', id: sheet.items[0].id, hand: 'right_hand' });
    for (const path of ['hp.max', 'hp.current']) await g.ok('sheet:set', { characterId: orc.id, path, value: 60 });
    await g.ok('sheet:set', { characterId: orc.id, path: 'defence.physical', value: 5 });
    dice.d20 = 15; // a Heavy Hit (a called shot has -2) whose Save fails: DC 10 + twice the damage
    await g.ok('sheet:set', { characterId: ada.id, path: 'unarmed', value: { base: 6, kind: 'slashing' } });
    const { rng } = bodyDice;
    bodyDice.rng = () => 0.45; // the 5th wound of the hand
    const r = await p.ok('attack:roll', { characterId: ada.id, weapon: { kind: 'unarmed' }, enhancements: [], calledShot: { part: 'right_hand' } });
    bodyDice.rng = rng;
    let s = await sheetOf(g, orc.id);
    expect(names(s.body.wounds)).toEqual(['Shattered Arm']);
    expect(s.items[0].equipped).toBe(null);
    await g.ok('effects:revert', { messageId: r.card });
    s = await sheetOf(g, orc.id);
    expect(s.items[0].equipped).toEqual({ parts: ['right_hand'] });
  });
});

describe('areas, drawings and pings', () => {
  it('stay where they are put with the grid off, and may lie on the ring around the map', async () => {
    const { g, p, sceneId } = await setup();
    await g.ok('scene:show_grid', { id: sceneId, show: false });
    const area = { shape: 'circle', x: 3.27, y: 4.61, size: 2, angle: 0, color: '#ff0000' };
    await p.ok('mark:add', { kind: 'template', data: area });
    const marks = async () => (await g.ok('stage:get')).stage.battle.marks;
    expect((await marks())[0]).toMatchObject({ x: 3.27, y: 4.61 });
    await p.ok('mark:add', { kind: 'draw', data: { color: '#ff0000', width: 2, points: [[-0.05, 0.5], [0.1, 1.05]] } });
    await p.ok('battle:ping', { x: -0.08, y: 0.5 });
    expect((await p.call('battle:ping', { x: -0.2, y: 0.5 })).ok).toBe(false);
    await g.ok('scene:show_grid', { id: sceneId, show: true });
    await p.ok('mark:add', { kind: 'template', data: area });
    expect((await marks()).at(-1)).toMatchObject({ x: 3.5, y: 4.5 });
  });
});
