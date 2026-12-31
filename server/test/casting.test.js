import { describe, it, expect, beforeAll, afterAll, beforeEach, vi } from 'vitest';
import { io as connect } from 'socket.io-client';

// 0.2.63 over the sockets: Manifestations cast in Turns, the Automatic Critical Hit and the Immunity to a status. `dice.d20`: what every d20 shows.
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

// The names of the players' chat lines, as the server sent them to `s`.
const heard = (s) => s.got.filter(([e]) => e === 'chat:message').map(([, m]) => m);
const manifest = async (g, who, turns = 1, weapon = {}) =>
  (await g.ok('manifestation:add', { characterId: who.id, manifestation: { name: 'Sunbrand', turns, effect: { kind: 'weapon', weapon: { base: 5, kind: 'fire', defence: 'physical', ...weapon } } } })).sheet.manifestations.at(-1);
const cast = (s, who, m) => s.call('manifest:cast', { characterId: who.id, manifestationId: m.id });
const use = (s, who, m, extra = {}) => s.call('attack:roll', { characterId: who.id, weapon: { kind: 'manifestation', manifestationId: m.id }, enhancements: [], ...extra });
const set = (g, who, path, value) => g.ok('sheet:set', { characterId: who.id, path, value });
const round = async (g) => {
  await g.ok('combat:next');
  await g.ok('combat:next');
};
const table = (effect) => Array.from({ length: 6 }, () => ({ effect }));

describe('casting a Manifestation', () => {
  it('takes all AP on the own turn, then is ready at the start of the next one and released for no AP', async () => {
    const { g, p, ada, orc } = await setup();
    const m = await manifest(g, ada);
    await fight(g, ada);
    expect(await use(p, ada, m)).toMatchObject({ ok: false }); // cast first
    expect((await cast(p, ada, m)).sheet).toMatchObject({ ap: { current: 0 }, cast: { name: 'Sunbrand', turns: 1, done: 1, short: 0, ready: false } });
    expect(await cast(p, ada, m)).toMatchObject({ ok: false });
    expect(await use(p, ada, m, { release: true })).toMatchObject({ ok: false });
    const shown = async (s) => (await s.ok('stage:get')).stage.battle;
    expect((await shown(p)).tokens.find((x) => x.id === ada.token).cast).toEqual({ turns: 1, done: 1, ready: false, name: 'Sunbrand' });
    expect((await shown(p)).combat.order.find((x) => x.tokenId === ada.token).cast.done).toBe(1);
    await g.ok('combat:next'); // the Orc's turn: she has AP again, and still does nothing
    expect((await sheetOf(g, ada.id)).ap.current).toBe(4);
    expect(await punch(p, ada)).toMatchObject({ ok: false, code: 'casting' });
    await g.ok('combat:next');
    expect((await sheetOf(g, ada.id)).cast.ready).toBe(true);
    dice.d20 = 15;
    const r = await use(p, ada, m, { release: true, enhancements: [{ id: 'default:power', count: 1 }] });
    expect(r.ok).toBe(true);
    const after = await sheetOf(g, ada.id);
    expect(after).toMatchObject({ cast: null, ap: { current: 3 } }); // only the Enhancement was paid
    expect((await sheetOf(g, orc.id)).hp.current).toBeLessThan(15);
    // Reverted, it is ready again.
    await g.ok('effects:revert', { messageId: r.card });
    expect((await sheetOf(g, ada.id)).cast).toMatchObject({ ready: true });
  });

  it('is only started on the own turn, not while Dazed, and with up to 2 AP missing at Disadvantage', async () => {
    const { g, p, ada, orc } = await setup();
    const m = await manifest(g, ada);
    const theirs = await manifest(g, orc);
    await fight(g, ada);
    expect(await cast(g, orc, theirs)).toMatchObject({ ok: false, code: 'not_your_turn' });
    await set(g, ada, 'statuses.dazed', 1);
    expect(await cast(p, ada, m)).toMatchObject({ ok: false, code: 'no_cast' });
    await set(g, ada, 'statuses.dazed', 0);
    await set(g, ada, 'ap.current', 1);
    expect(await cast(p, ada, m)).toMatchObject({ ok: false, code: 'no_cast' });
    await set(g, ada, 'ap.current', 2);
    expect((await cast(p, ada, m)).sheet.cast.short).toBe(2);
    await round(g);
    const r = await use(p, ada, m, { release: true });
    expect(r.message.roll.advantage.sources).toContainEqual(expect.objectContaining({ label: 'Cast with less AP', levels: -2 }));
  });

  it('a Minion needs 2 AP, or 1 at Disadvantage', async () => {
    const { castTurn } = await import('../../shared/manifest.js');
    const { normalizeSheet } = await import('../sheet.js');
    const minion = (current) => castTurn(normalizeSheet({ ap: { minion: true, current } }));
    expect(minion(2)).toEqual({ ok: true, short: 0 });
    expect(minion(1)).toEqual({ ok: true, short: 1 });
    expect(minion(0).ok).toBe(false);
  });

  it('of several Turns takes the AP again at each start, adds the shortages up, and breaks when there is too little', async () => {
    const { g, p, ada } = await setup();
    const m = await manifest(g, ada, 3);
    await fight(g, ada);
    await cast(p, ada, m);
    await g.ok('combat:next');
    await set(g, ada, 'ap.current', 3); // spent one on somebody else's turn
    await g.ok('combat:next');
    expect(await sheetOf(g, ada.id)).toMatchObject({ ap: { current: 0 }, cast: { done: 2, short: 1, ready: false } });
    await g.ok('combat:next');
    await set(g, ada, 'ap.current', 2);
    await g.ok('combat:next');
    expect((await sheetOf(g, ada.id)).cast).toMatchObject({ done: 3, short: 3 });
    await p.ok('manifest:stop', { characterId: ada.id });
    expect((await sheetOf(g, ada.id)).cast).toBeNull();
    await round(g);
    await cast(p, ada, m);
    await g.ok('combat:next');
    await set(g, ada, 'ap.current', 1);
    await g.ok('combat:next');
    expect((await sheetOf(g, ada.id)).cast).toBeNull();
  });

  it('is lost when its turn ends without the release, which is asked first', async () => {
    const { g, p, ada } = await setup();
    const m = await manifest(g, ada);
    await fight(g, ada);
    await cast(p, ada, m);
    await round(g);
    expect(await p.ok('combat:next')).toMatchObject({ needsConfirm: { manifestation: 'Sunbrand' } });
    expect((await sheetOf(g, ada.id)).cast.ready).toBe(true);
    await p.ok('combat:next', { confirmLost: true });
    expect((await sheetOf(g, ada.id)).cast).toBeNull();
  });

  it('is broken by Dazed and by what keeps from acting, and a Revert of what broke it brings it back', async () => {
    const { g, p, ada, orc } = await setup();
    const m = await manifest(g, ada);
    await fight(g, ada);
    await cast(p, ada, m);
    await g.ok('status:add', { characterId: ada.id, key: 'unconscious' });
    expect((await sheetOf(g, ada.id)).cast).toBeNull();
    expect(chat().some((x) => x.key === '{name} is {status}: the Manifestation is broken.')).toBe(true);
    await set(g, ada, 'statuses.unconscious', 0);
    await round(g);
    await cast(p, ada, m);
    // The Orc's hit lands on the Head: a Spirit Save, which her player rolls.
    await g.ok('combat:next');
    await set(g, orc, 'unarmed', { base: 3, kind: 'bludgeoning' });
    await g.ok('battle:target', { tokenId: ada.token, only: true });
    dice.d20 = 11;
    const hit = await g.ok('attack:roll', { characterId: orc.id, weapon: { kind: 'unarmed' }, enhancements: [], calledShot: { part: 'head' }, modifier: 5 });
    await later();
    const asked = p.got.filter(([e]) => e === 'save:ask').map(([, a]) => a).find((a) => a.focus);
    expect(asked).toMatchObject({ save: 'spirit', dc: 10 + 2 * (20 - (await sheetOf(g, ada.id)).hp.current), apply: { key: 'dazed', duration: 'round' } });
    await p.ok('save:answer', { id: asked.id, ap: 0 });
    expect(await sheetOf(g, ada.id)).toMatchObject({ cast: null, statuses: { dazed: 1 } });
    await g.ok('effects:revert', { messageId: hit.card });
    expect((await sheetOf(g, ada.id)).cast).toMatchObject({ done: 1 });
  });

  it('holds when the Save is made, and cannot be released while it waits', async () => {
    const { g, p, ada } = await setup();
    const m = await manifest(g, ada);
    await fight(g, ada);
    await cast(p, ada, m);
    await g.ok('combat:next');
    await g.ok('status:add', { characterId: ada.id, key: 'bleeding', stacks: 1 });
    const { rng } = bodyDice;
    bodyDice.rng = () => 0; // the Head
    await g.ok('combat:next');
    bodyDice.rng = rng;
    await later();
    const asked = p.got.filter(([e]) => e === 'save:ask').map(([, a]) => a).at(-1);
    expect(asked).toMatchObject({ focus: true, dc: 12 });
    expect(await use(p, ada, m, { release: true })).toMatchObject({ ok: false, code: 'save_waits' });
    dice.d20 = 19;
    await p.ok('save:answer', { id: asked.id, ap: 0 });
    expect((await sheetOf(g, ada.id)).cast.ready).toBe(true);
    expect((await use(p, ada, m, { release: true })).ok).toBe(true);
  });

  it('an Immunity to Dazed means no Save on the Head', async () => {
    const { g, p, ada } = await setup();
    const m = await manifest(g, ada);
    const { effect } = await g.ok('effect:save', { effect: { name: 'Clear Mind', parts: [{ type: 'saves', status: 'dazed', immune: true }] } });
    await g.ok('effect:give', { characterId: ada.id, effectId: effect.id });
    await fight(g, ada);
    await cast(p, ada, m);
    const { rng } = bodyDice;
    bodyDice.rng = () => 0;
    await set(g, ada, 'hp.current', 12);
    bodyDice.rng = rng;
    expect(p.got.some(([e]) => e === 'save:ask')).toBe(false);
    expect((await sheetOf(g, ada.id)).cast).not.toBeNull();
  });

  it('players see that a creature casts, not what; a hidden one shows nothing', async () => {
    const { g, p, ada, orc } = await setup();
    const m = await manifest(g, orc, 2);
    await fight(g, orc);
    await cast(g, orc, m);
    await later();
    const about = heard(p).filter((x) => JSON.stringify(x).includes('Manifestation'));
    expect(about.length).toBeGreaterThan(0);
    expect(JSON.stringify(about)).not.toContain('Sunbrand');
    expect(JSON.stringify(heard(g))).toContain('Sunbrand');
    const of = async (s) => (await s.ok('stage:get')).stage.battle.tokens.find((x) => x.id === orc.token).cast;
    expect(await of(p)).toEqual({ turns: 2, done: 1, ready: false, name: null });
    expect((await of(g)).name).toBe('Sunbrand');
    await g.ok('combat:end');
    expect((await sheetOf(g, orc.id)).cast).toBeNull();
    expect(ada.id).toBeTruthy();
  });

  it('asks nobody who casts for an Opportunity Attack, and cannot be stored', async () => {
    const { g, p, ada, orc } = await setup();
    const m = await manifest(g, ada, 2);
    await fight(g, ada);
    const request = { weapon: { kind: 'manifestation', manifestationId: m.id }, enhancements: [] };
    expect(await p.call('stored:set', { characterId: ada.id, kind: 'attack', name: 'x', trigger: '', request })).toMatchObject({ ok: false });
    await cast(p, ada, m);
    await g.ok('combat:next');
    const moved = await g.ok('battle:move', { tokenId: orc.token, dc: 1, dr: 0, confirmAp: true });
    expect(moved.waiting).toBeUndefined();
  });

  it('outside a fight is used at once', async () => {
    const { p, g, ada } = await setup();
    const m = await manifest(g, ada, 3);
    expect(await cast(p, ada, m)).toMatchObject({ ok: true, now: true });
    expect((await use(p, ada, m)).ok).toBe(true);
    expect((await sheetOf(g, ada.id)).cast).toBeNull();
  });

  it('the ones that were Enhancements are gone, the others take 1 Turn', async () => {
    const { normalizeSheet } = await import('../sheet.js');
    const s = normalizeSheet({ manifestations: [{ id: 'a', name: 'Boon', effect: { kind: 'enhancement', enhancement: {} } }, { id: 'b', name: 'Brand', effect: { kind: 'weapon', weapon: { base: 4, ap: 3 } } }] });
    expect(s.manifestations).toHaveLength(1);
    expect(s.manifestations[0]).toMatchObject({ name: 'Brand', turns: 1, effect: { weapon: { base: 4, ap: 0 } } });
  });
});

describe('an Automatic Critical Hit', () => {
  it('on a weapon rolls no d20 and counts as a 20, whatever the Disadvantage', async () => {
    const { g, p, ada, orc } = await setup();
    await set(g, ada, 'unarmed', { base: 2, kind: 'slashing', autoCrit: true });
    const r = await punch(p, ada, { advantage: -3 });
    expect(r.message.roll).toMatchObject({ natural: 20, dice: [20], auto: 'Unarmed Attack', advantage: { net: 0 }, flags: ['critical'] });
    expect((await sheetOf(g, orc.id)).hp.current).toBeLessThan(18);
    // Advantage paid with AP would be wasted, so it is refused.
    const wasted = await punch(p, ada, { enhancements: [{ id: 'default:precise', count: 1 }] });
    expect(wasted.ok).toBe(false);
    expect(wasted.error).toContain('Automatic Critical Hit');
  });

  it('in an Enhancement, an Improvised Action and an Effect works the same', async () => {
    const { g, p, ada } = await setup();
    const { enhancement } = await g.ok('arcane:enhancement:save', { enhancement: { name: 'Sure Strike', cost: { ap: 1 }, effect: { autoCrit: true } } });
    expect((await punch(p, ada, { enhancements: [{ id: enhancement.id, count: 1 }] })).message.roll).toMatchObject({ natural: 20, auto: 'Sure Strike' });
    const { effect } = await g.ok('effect:save', { effect: { name: 'True Eye', uses: 1, parts: [{ type: 'roll', scope: 'attacks', autoCrit: true }] } });
    await g.ok('effect:give', { characterId: ada.id, effectId: effect.id });
    expect((await punch(p, ada)).message.roll).toMatchObject({ natural: 20, auto: 'True Eye' });
    expect((await punch(p, ada)).message.roll.natural).toBe(3); // its one use is gone
    const spont = await p.ok('spontaneous:do', { characterId: ada.id, ap: 1, roll: 'weapon', defence: 'physical', title: 'Trick', autoCrit: true, effects: { damage: { amount: 1, kind: 'slashing' } }, help: [] });
    expect(spont.ok).toBe(true);
    expect(chat().filter((m) => m.type === 'roll' && m.roll.against?.label === 'Physical Defence').at(-1).roll).toMatchObject({ natural: 20, flags: ['critical'] });
  });

  it('in a Stance band: the attack counts as a 20, the Stance roll does not, and a 20 there picks its band by the total', async () => {
    const { g, p, ada } = await setup();
    await g.ok('stance:save', { id: 'base:aries', stance: { learned: [ada.id], table: table({ autoCrit: true }) } });
    await punch(p, ada, { stance: 'base:aries' });
    const rolls = () => {
      const all = chat().filter((m) => m.type === 'roll').map((m) => m.roll);
      return [all.filter((r) => r.stance).at(-1), all.filter((r) => r.against?.label === 'Physical Defence').at(-1)];
    };
    let [st, at] = rolls();
    expect([st.natural, at.natural]).toEqual([3, 20]);
    dice.d20 = 20;
    await g.ok('stance:save', { id: 'base:aries', stance: { learned: [ada.id], table: table({}) } });
    await set(g, ada, 'statuses.hindered', 1);
    await punch(p, ada, { stance: 'base:aries' });
    [st, at] = rolls();
    expect(st).toMatchObject({ natural: 20, stance: true, flags: [] });
    expect(at.flags).toEqual(['critical']);
    const { resolveBand, BANDS } = await import('../../shared/stances.js');
    expect(BANDS.length).toBeGreaterThan(1);
    expect(resolveBand(table({}), 20).band).toBeLessThan(resolveBand(table({}), 60).band);
  });
});

describe('an Immunity to a status', () => {
  it('keeps it off from every source but the hand of the GM, and takes it away when it starts', async () => {
    const { g, p, ada, orc } = await setup();
    await g.ok('status:add', { characterId: orc.id, key: 'bleeding', stacks: 2 });
    const { effect } = await g.ok('effect:save', { effect: { name: 'Stoneblood', parts: [{ type: 'saves', status: 'bleeding', immune: true }] } });
    await g.ok('effect:give', { characterId: orc.id, effectId: effect.id });
    expect((await sheetOf(g, orc.id)).statuses.bleeding).toBeUndefined();
    await set(g, ada, 'unarmed', { base: 2, kind: 'slashing', statuses: [{ key: 'bleeding', stacks: 1, duration: 'long', dc: 99 }] });
    dice.d20 = 12;
    await punch(p, ada);
    expect((await sheetOf(g, orc.id)).statuses.bleeding).toBeUndefined();
    expect(JSON.stringify(cards('attack').at(-1).blocks)).toContain('Immune to {status} ({effect}).');
    await g.ok('status:add', { characterId: orc.id, key: 'bleeding', stacks: 1 });
    expect((await sheetOf(g, orc.id)).statuses.bleeding).toBe(1);
    await set(g, orc, 'hp.temp', 1); // it stays with the next changes
    expect((await sheetOf(g, orc.id)).statuses.bleeding).toBe(1);
    await g.ok('effect:give', { characterId: ada.id, effectId: effect.id });
    expect(await p.call('status:add', { characterId: ada.id, key: 'bleeding', stacks: 1 })).toMatchObject({ ok: false, code: 'immune' });
  });

  it('a bonus and Advantage only count on the Saves against that status', async () => {
    const { planRoll } = await import('../../shared/roll-plan.js');
    const { normalizeSheet } = await import('../sheet.js');
    const s = normalizeSheet({ effects: [{ id: 'e', defId: 'd', name: 'Calm', duration: 'long', parts: [{ type: 'saves', status: 'dazed', adv: 2, bonus: 3 }] }] });
    const against = (status) => planRoll(s, { kind: 'save', key: 'mental', status });
    expect(against('dazed')).toMatchObject({ net: 2 });
    expect(against('dazed').terms).toContainEqual(expect.objectContaining({ label: 'Calm', value: 3 }));
    expect(against('charmed')).toMatchObject({ net: 0 });
  });
});
