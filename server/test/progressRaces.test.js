import { describe, it, expect, beforeAll, afterAll, beforeEach } from 'vitest';
import { attackMenu } from './attackKit.js';
import { io as connect } from 'socket.io-client';
import { createDb, initSchema } from '../db.js';
import { createServer } from '../app.js';
import { normalizeSheet } from '../sheet.js';
import { BARS, fillBar, normalizeProgress, progressView } from '../../shared/progress.js';
import { canUseStance, fixedStanceTotal } from '../../shared/races.js';
import { defaultBase } from '../../shared/stances.js';
import { makeTr } from '../../shared/localization.js';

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
    ['DELETE FROM battle_tokens', 'DELETE FROM battle_marks', 'DELETE FROM stage_summons', 'DELETE FROM pictures', 'DELETE FROM scenes', 'DELETE FROM temp_npcs', 'DELETE FROM images', 'DELETE FROM characters', 'DELETE FROM arcane_enhancements', 'DELETE FROM stances', 'DELETE FROM progress', "UPDATE scene_state SET active_scene_id = NULL, mode = 'scene'"],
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

describe('races of NPCs', () => {
  it('only an NPC has one; an unknown one is refused', async () => {
    const { g, a, o } = await setup();
    expect((await sheetOf(g, o.id)).race).toBe('human');
    expect(await g.call('sheet:set', { characterId: a.id, path: 'race', value: 'elf' })).toMatchObject({ ok: false, code: 'npc_only' });
    expect(await g.call('sheet:set', { characterId: o.id, path: 'race', value: 'orc' })).toMatchObject({ ok: false });
    expect((await g.call('sheet:set', { characterId: o.id, path: 'race', value: 'elf' })).sheet.race).toBe('elf');
    expect(makeTr('en')('Other [race]')).toBe('Other');
  });

  it('an Elf lets blood with a Rest Point, without AP, also in combat; the old way still works', async () => {
    const { g, o } = await setup();
    const set = (path, value) => g.call('sheet:set', { characterId: o.id, path, value });
    await set('stats.strength', 3);
    await set('statuses.blood_oxidization', 3);
    await set('rest.current', 1);
    expect(await g.call('ox:bleed', { characterId: o.id, rest: true })).toMatchObject({ ok: false, code: 'forbidden' });
    await set('race', 'elf');
    await g.call('combat:start');
    const before = await sheetOf(g, o.id);
    const after = (await g.call('ox:bleed', { characterId: o.id, rest: true })).sheet;
    expect(after.statuses.blood_oxidization).toBe(2);
    expect(after.rest.current).toBe(0);
    expect(after.hp.current).toBe(before.hp.current);
    expect(after.ap.current).toBe(before.ap.current);
    expect(await g.call('ox:bleed', { characterId: o.id, rest: true })).toMatchObject({ ok: false, code: 'no_rest' });
    expect((await g.call('ox:bleed', { characterId: o.id })).sheet.hp.current).toBe(before.hp.current - 3);
  });

  it('an Iarch uses every Stance of its Zodiac and no other, at the last band, without a roll', async () => {
    const leo = { ...defaultBase('leo'), learned: [5] };
    expect(canUseStance(leo, 5, { race: 'human' })).toBe(true);
    expect(canUseStance(leo, 5, { race: 'iarch', zodiac: 'aries' })).toBe(false);
    expect(canUseStance(leo, 9, { race: 'iarch', zodiac: 'leo' })).toBe(true);
    expect(canUseStance(leo, 5, { race: 'iarch', zodiac: null })).toBe(false);
    expect(fixedStanceTotal({ race: 'iarch' })).toBe(30);
    expect(fixedStanceTotal({ race: 'elf' })).toBeNull();

    const { g, a, o } = await setup();
    await g.call('sheet:set', { characterId: o.id, path: 'race', value: 'iarch' });
    await g.call('sheet:set', { characterId: o.id, path: 'zodiac', value: 'leo' });
    // A variation made later, learned by nobody.
    const made = (await g.call('stance:save', { sign: 'leo', parentId: 'base:leo', stance: { name: 'Roar' } })).stance;
    await g.call('battle:target', { characterId: o.id, tokenId: a.token });
    const attack = (stance) => g.call('attack:roll', { characterId: o.id, weapon: { kind: 'unarmed' }, enhancements: [], stance, confirmRange: true });
    const waiting = nextPending(g);
    expect((await attack(made.id)).ok).toBe(true);
    expect((await waiting).stance).toEqual({ name: 'Roar', band: '30 or more', total: null });
    const history = server.shared.chat.history();
    expect(history.filter((m) => m.type === 'roll' && m.roll.title === 'Stance roll')).toHaveLength(0);
    expect(texts().join('\n')).toContain('Ogre uses the Roar Stance: always band 30 or more, no roll.');
    expect(await attack('base:aries')).toMatchObject({ ok: false, code: 'forbidden' });
  });

  it('every character can have a Zodiac sign of its own, picked by its player or the GM; an Iarch from before keeps its sign', async () => {
    const { g, p, a, o } = await setup();
    const set = (s, id, value) => s.call('sheet:set', { characterId: id, path: 'zodiac', value });
    expect((await set(p, a.id, 'leo')).sheet.zodiac).toBe('leo');
    expect((await set(p, a.id, null)).sheet.zodiac).toBeNull();
    expect((await set(g, o.id, 'pisces')).sheet.zodiac).toBe('pisces');
    expect((await set(p, a.id, 'ophiuchus')).ok).toBe(false);
    expect((await set(p, o.id, 'leo')).ok).toBe(false);
    expect(normalizeSheet({ race: 'iarch', iarchSign: 'virgo' }).zodiac).toBe('virgo');
    expect(normalizeSheet({ race: 'iarch', iarchSign: 'virgo', zodiac: null }).zodiac).toBeNull();
  });

  it('an action Stance of an Iarch has no roll either', async () => {
    const { g, o } = await setup();
    await g.call('sheet:set', { characterId: o.id, path: 'race', value: 'iarch' });
    await g.call('sheet:set', { characterId: o.id, path: 'zodiac', value: 'leo' });
    const made = (await g.call('stance:save', { sign: 'leo', parentId: 'base:leo', stance: { name: 'Mane', kind: 'action' } })).stance;
    expect(await g.call('stance:act', { characterId: o.id, stanceId: made.id })).toMatchObject({ ok: true, band: 5, total: null });
    expect(server.shared.chat.history().some((m) => m.type === 'roll')).toBe(false);
  });
});

describe('Progress', () => {
  it('has 25 bars; a full one raises the number, keeps the rest and grows by its step; it stops at the maximum', () => {
    expect(BARS).toHaveLength(25);
    const bar = { points: 4, size: 5, step: 0 };
    expect(fillBar(bar, 1, 7, 3)).toEqual({ bar: { points: 2, size: 5, step: 0 }, raised: 1 });
    expect(fillBar({ points: 0, size: 10, step: 5 }, 0, 10, 27)).toEqual({ bar: { points: 2, size: 20, step: 5 }, raised: 2 }); // 10, then 15
    expect(fillBar(bar, 6, 7, 30)).toEqual({ bar: { points: 0, size: 5, step: 0 }, raised: 1 });
  });

  it('the player sees only bars with points, without the growth', () => {
    const p = normalizeProgress({ bars: { 'stats.luck': { points: 3, size: 10, step: 5 }, 'stats.spirit': { points: 0, size: 20 } }, custom: [{ id: 'a', name: 'Oath', size: 4, points: 0 }, { id: 'b', name: 'Bond', size: 4, points: 4 }] });
    expect(progressView(p, { gm: false })).toMatchObject({ bars: [{ key: 'stats.luck', points: 3, size: 10 }], custom: [{ id: 'b' }] });
    expect(progressView(p, { gm: false }).bars[0].step).toBeUndefined();
    expect(progressView(p, { gm: true }).bars).toHaveLength(25);
  });

  it('a grant fills several bars at once, raises the sheet and tells the player and the GM; the player cannot grant', async () => {
    const { g, a, o, p } = await setup();
    const id = a.id;
    expect(await p.call('progress:grant', { characterId: id, gains: [{ key: 'stats.luck', points: 1 }] })).toMatchObject({ ok: false });
    expect(await g.call('progress:grant', { characterId: o.id, gains: [{ key: 'stats.luck', points: 1 }] })).toMatchObject({ ok: false, code: 'pc_only' });
    await g.call('progress:edit', { characterId: id, key: 'skills.awareness', size: 5, points: 4 });
    await g.call('progress:custom_save', { characterId: id, name: 'Oath', size: 3 });
    const custom = (await g.call('progress:get', { characterId: id })).custom[0];
    expect((await p.call('progress:get', { characterId: id })).bars.map((b) => b.key)).toEqual(['skills.awareness']);
    const other = await player((await g.call('character:create', { name: 'Bo', type: 'pc' })).id);
    let leaked = false;
    other.on('progress:notice', () => (leaked = true));
    const told = new Promise((resolve) => p.once('progress:notice', resolve));
    const r = await g.call('progress:grant', { characterId: id, gains: [{ key: 'skills.awareness', points: 3 }, { key: 'stats.luck', points: 2 }, { key: custom.id, points: 9 }] });
    expect(r.ok).toBe(true);
    expect(await told).toEqual({
      characterId: id,
      character: 'Aria',
      given: [{ name: { t: 'Awareness' }, points: 3 }, { name: { t: 'Luck' }, points: 2 }, { name: 'Oath', points: 9 }],
      raised: [{ name: { t: 'Awareness' }, value: 1 }],
      filled: ['Oath'],
    });
    expect((await sheetOf(p, id)).skills.awareness).toBe(1);
    expect(await p.call('progress:get', { characterId: id })).toMatchObject({ bars: [{ key: 'stats.luck', points: 2 }, { key: 'skills.awareness', points: 2, size: 5 }], custom: [{ points: 3, size: 3 }] });
    // A full custom bar takes no more until it is reset; a number at its maximum takes none. Nothing of such a grant is given.
    expect(await g.call('progress:grant', { characterId: id, gains: [{ key: 'stats.luck', points: 1 }, { key: custom.id, points: 1 }] })).toMatchObject({ ok: false, code: 'full' });
    expect((await g.call('progress:get', { characterId: id })).bars.find((b) => b.key === 'stats.luck').points).toBe(2);
    await g.call('sheet:set', { characterId: id, path: 'stats.luck', value: 7 });
    expect(await g.call('progress:grant', { characterId: id, gains: [{ key: 'stats.luck', points: 1 }] })).toMatchObject({ ok: false, code: 'at_max' });
    expect(await g.call('progress:edit', { characterId: id, key: 'stats.luck', points: 5 })).toMatchObject({ ok: false, code: 'at_max' });
    expect(await g.call('progress:edit', { characterId: id, key: 'skills.awareness', size: 2 })).toMatchObject({ ok: false });
    expect((await g.call('progress:custom_delete', { characterId: id, id: custom.id })).ok).toBe(true);
    expect(leaked).toBe(false);
  });

  it('points typed by hand replace those there; too many raise the number and scale into the next level; Stat Defences have bars', async () => {
    const { g, a, p } = await setup();
    const id = a.id;
    const bar = async (key) => (await g.call('progress:get', { characterId: id })).bars.find((b) => b.key === key);
    let notices = 0;
    p.on('progress:notice', () => (notices += 1));
    await g.call('progress:edit', { characterId: id, key: 'xDefence.strength', step: 5 });
    await g.call('progress:edit', { characterId: id, key: 'xDefence.strength', points: 8 });
    expect(await bar('xDefence.strength')).toMatchObject({ points: 8, size: 10 });
    expect(notices).toBe(0);
    // 27 on a bar of 10 that grows by 5: 10, then 15, and 2 left on a bar of 20 (the 8 that were there are replaced).
    const told = new Promise((resolve) => p.once('progress:notice', resolve));
    expect((await g.call('progress:edit', { characterId: id, key: 'xDefence.strength', points: 27 })).ok).toBe(true);
    expect(await told).toMatchObject({ given: [], raised: [{ name: { t: 'Strength Defence' }, value: 2 }] });
    expect(await bar('xDefence.strength')).toMatchObject({ points: 2, size: 20 });
    expect((await sheetOf(p, id)).xDefence.strength).toBe(2);
    // A custom bar has no next level: it is filled.
    await g.call('progress:custom_save', { characterId: id, name: 'Oath', size: 3 });
    const custom = (await g.call('progress:get', { characterId: id })).custom[0];
    const filled = new Promise((resolve) => p.once('progress:notice', resolve));
    expect((await g.call('progress:custom_save', { characterId: id, id: custom.id, points: 50 })).ok).toBe(true);
    expect(await filled).toMatchObject({ filled: ['Oath'] });
    expect((await g.call('progress:get', { characterId: id })).custom[0].points).toBe(3);
  });

  it('a Rewind does not take a raised number back', async () => {
    const { g, a } = await setup();
    await g.call('battle:place', { id: a.token, col: 3, row: 3 });
    await g.call('sheet:set', { characterId: a.id, path: 'hp.max', value: 9 });
    server.shared.rewind = [{ label: 'x', sceneId: null, tokens: [], marks: [], sheets: { [a.id]: JSON.stringify(await sheetOf(g, a.id)) }, combat: null }];
    await g.call('progress:grant', { characterId: a.id, gains: [{ key: 'stats.spirit', points: 10 }] });
    expect(JSON.parse(server.shared.rewind[0].sheets[a.id]).stats.spirit).toBe(1);
    server.shared.rewind = [];
  });
});
