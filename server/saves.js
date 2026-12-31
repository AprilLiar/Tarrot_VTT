import * as sheets from './sheet.js';
import * as roster from './roster.js';
import { AppError } from './errors.js';
import { buildRoll } from './rolls.js';
import { planRoll } from '../shared/roll-plan.js';
import { createJournal } from './journal.js';
import { addToGroups, DURATION_LABELS, statusInfo, statusSave, totalsOf } from '../shared/statuses.js';
import * as D from '../shared/rules-data.js';
import { randomUUID } from 'node:crypto';
import { listWounds, openHitWound, woundRows, woundSave, woundDc } from './wounds.js';
import { bodyDice, PART_LABELS } from '../shared/body.js';
import { here, under } from './tape.js';
import { askFor } from './retro.js';
import { blankTune, rollGm, tuned } from './tune.js';
import { fighting } from './fights.js';
import { textFor } from './unseen.js';
import { statusImmunity } from '../shared/effects.js';
import { STATUS_NAMES, autoFailPhysicalBy, isPetrified, isPhysicalSave } from '../shared/status-rules.js';

// Statuses and their Saves. A status that has a Save (shared/statuses.js) only lands when the character it is put on fails
// that Save against a DC. A non-player character rolls at once, without AP; a player is asked (the prompt shows the Save, the DC
// and the modifiers the character already has, and offers AP for Advantage); the GM can roll for a player who is not there.
// A Repeated status is rolled again at the end of its character's turn (see statusTick in sceneHandlers.js).

const MAX_AP_LEVELS = 10;

// A sheet with a status put on it, lasting as `apply.duration` says (the totals follow the groups). `force`: by the GM's hand, over an Immunity.
export function putStatus(sheet, apply, dc, { force = false } = {}) {
  // Petrified takes no new statuses (shared/status-rules.js).
  if (isPetrified(sheet.statuses) && apply.key !== 'petrified') return sheet;
  const immune = statusImmunity(sheet, apply.key);
  if (immune && !force) return sheet; // see immuneRow
  const next = structuredClone(sheet);
  if (immune) next.forced = [...(next.forced ?? []), apply.key];
  const { groups } = addToGroups(next.statusGroups ?? [], apply, typeof dc === 'number' ? dc : 10, randomUUID);
  next.statusGroups = groups;
  next.statuses = totalsOf(groups);
  return next;
}

// A sheet without the Repeated stacks of a status.
export function dropRepeated(sheet, key) {
  const next = structuredClone(sheet);
  next.statusGroups = (next.statusGroups ?? []).filter((g) => !(g.key === key && g.duration === 'repeated'));
  next.statuses = totalsOf(next.statusGroups);
  return next;
}

// The status as text for a chat row: "Bleeding 2 (Repeated)".
export function statusMsg(apply) {
  const info = statusInfo(apply.key);
  return {
    key: '{status} ({duration})',
    params: { status: { t: info.stackable ? `${info.name} ${apply.stacks}` : info.name, c: 'status' }, duration: { t: DURATION_LABELS[apply.duration] } },
    c: 'status',
  };
}

// The chat row of a status that does not land because an Effect makes the character immune to it, or null when it can land.
export function immuneRow(sheet, key) {
  const by = statusImmunity(sheet, key);
  return by ? { key: 'Immune to {status} ({effect}).', params: { status: { t: statusInfo(key).name, c: 'status' }, effect: { t: by, c: 'effect' } } } : null;
}

const saveLabel = (save) => `${D.GROUP_SAVES[save]?.label ?? D.STAT_LABELS[save]} Save`;

export function createSaves({ io, db, shared, emitSheet, effects, retro = null, rooms, fx = null }) {
  const { GM_ROOM, CHAT_ROOM, charRoom } = rooms;
  const pending = (shared.saves ??= new Map());

  // What the prompt shows: the Save, the DC and the Advantage or Disadvantage the character already has.
  // The Save a request asks for: a status's own, or a wound's (by its damage type).
  // The Spirit Save of a caster hit on the Head is one against Dazed (`req.focus`, see server/casting.js).
  const saveOf = (req) => (req.focus ? 'spirit' : req.kind === 'wound' ? woundSave(req.wound.kind) : statusSave(req.apply.key));
  // What a request is against, as a message: the status, or "a wound on the Head".
  const againstMsg = (req) => (req.kind === 'wound' ? { key: 'a wound on the {part}', params: { part: { t: PART_LABELS[req.wound.part] } }, c: 'status' } : statusMsg(req.apply));
  async function describe(req) {
    const sheet = await sheets.getSheet(db, req.characterId);
    const save = saveOf(req);
    const plan = planRoll(sheet, { kind: 'save', key: save, status: req.apply?.key });
    return {
      id: req.id,
      characterId: req.characterId,
      name: req.name,
      kind: req.kind,
      apply: req.apply,
      wound: req.wound ?? null,
      focus: !!req.focus,
      save,
      dc: req.dc,
      source: req.source,
      net: plan.net,
      sources: plan.sources,
      expression: plan.expression,
      // AP is only spent in a fight (0.2.61).
      // An Automatic Critical Hit gains nothing from Advantage.
      apMax: fighting(shared, req.characterId) && !plan.auto ? Math.min(sheet.ap.current, MAX_AP_LEVELS) : 0,
    };
  }

  const roll = async (sheet, req, ap, state = null) => {
    const save = saveOf(req);
    // A wound's Save can be fixed by the tests (bodyDice.d20); everything else rolls a real d20.
    const made = req.kind === 'wound' && bodyDice.d20 ? buildRoll(sheet, { kind: 'save', key: save, advantage: ap }, bodyDice.d20) : buildRoll(sheet, { kind: 'save', key: save, advantage: ap, status: req.apply?.key });
    if (state) state.roll = made;
    const r = tuned(state, made);
    r.against = { label: 'DC', targets: [{ name: req.kind === 'wound' ? 'Wound' : statusInfo(req.apply.key).name, value: req.dc }] };
    return { roll: r, pass: r.total >= req.dc, save };
  };

  // The label of a Save on the tape (server/tape.js): what it is about, so a redo finds the same dice for it.
  const tapeLabel = (req) => `save:${req.kind}:${req.characterId}:${req.apply?.key ?? req.wound?.part ?? ''}${req.focus ? ':focus' : ''}`;
  // Makes the Save of `req` and applies what follows; every change goes in `journal`. `state`: what the GM changed about it on its card
  // (server/tune.js). -> { rows, roll }
  const settle = (req, ap, journal, state = null) => under(tapeLabel(req), () => settleNow(req, ap, journal, state));
  async function settleNow(req, ap, journal, state) {
    const sheet = await sheets.getSheet(db, req.characterId);
    // Paralyzed, Unconscious, Petrified, Fully Stunned and Stunned 4 or more: a Physical Save fails with no roll (0.2.37, decided).
    const failsBy = isPhysicalSave(saveOf(req)) ? autoFailPhysicalBy(sheet.statuses) : null;
    // The levels the player bought stay the same when the card is made again (`state.bought`), whatever AP there is by then.
    const levels = failsBy ? 0 : (state?.bought ?? (fighting(shared, req.characterId) && !planRoll(sheet, { kind: 'save', key: saveOf(req), status: req.apply?.key }).auto ? Math.max(0, Math.min(ap, sheet.ap.current, MAX_AP_LEVELS)) : 0));
    if (state && !failsBy) state.bought = levels;
    const spend = failsBy ? 0 : Math.min(state?.ap ?? levels, sheet.ap.current);
    if (state) Object.assign(state, { ap: spend, roll: null });
    const { roll: r, pass, save } = failsBy ? { roll: null, pass: false, save: saveOf(req) } : await roll(sheet, req, levels, state);
    const defs = req.kind === 'wound' && !pass ? await listWounds(db) : null;
    let opened = null;
    const out = await journal.update(db, req.characterId, (s) => {
      let next = structuredClone(s);
      next.ap.current = Math.max(0, next.ap.current - spend);
      // The Save used up a use of each Effect with uses that touched it.
      for (const id of r?.effectsUsed ?? []) {
        const e = next.effects.find((x) => x.id === id);
        if (e?.uses && (e.uses.current -= 1) <= 0) next.effects = next.effects.filter((x) => x.id !== id);
      }
      if (req.kind === 'apply' && !pass) next = putStatus(next, req.apply, req.dc);
      if (req.kind === 'repeated' && pass) next = dropRepeated(next, req.apply.key);
      if (req.kind === 'wound' && !pass) opened = openHitWound(next, defs, req.wound);
      return sheets.normalizeSheet(next);
    });
    emitSheet(req.characterId, out);
    fx?.send({ kind: 'save', characterId: req.characterId, passed: pass });
    const rows = failsBy
      ? [{ key: '{save} against {status}: fails on its own ({by}).', params: { save: { t: saveLabel(save), c: 'num' }, status: againstMsg(req), by: { t: STATUS_NAMES[failsBy], c: 'status' } } }]
      : [
      {
        key: '{save} against {status}: {total} vs DC {dc}, {result}.',
        params: {
          save: { t: saveLabel(save), c: 'num' },
          status: againstMsg(req),
          total: { v: r.total, c: 'num' },
          dc: { v: req.dc, c: 'num' },
          result: pass ? { t: 'Resisted', c: 'hit' } : { t: 'Failed', c: 'miss' },
        },
      },
    ];
    if (spend > 0) rows.push({ key: '{label} {n}.', params: { label: { t: 'AP spent', c: 'ap' }, n: { v: spend, c: 'ap' } } });
    if (req.kind === 'apply' && !pass) rows.push(immuneRow(sheet, req.apply.key) ?? { key: '{label} {list}.', params: { label: { t: 'Adds', c: 'status' }, list: statusMsg(req.apply) } });
    if (req.kind === 'repeated' && pass) rows.push({ key: '{label} {list}.', params: { label: { t: 'Ends', c: 'status' }, list: statusMsg(req.apply) } });
    if (req.kind === 'wound' && pass) rows.push({ key: 'No wound: the damage stays plain damage on the {part}.', params: { part: { t: PART_LABELS[req.wound.part] } } });
    if (req.kind === 'wound' && opened) rows.push(...woundRows(opened, statusMsg));
    return { rows, roll: r };
  }

  // A Physical Save that fails with no roll is never asked for.
  async function failsOnItsOwn(req) {
    if (!isPhysicalSave(saveOf(req))) return false;
    return !!autoFailPhysicalBy((await sheets.getSheet(db, req.characterId)).statuses);
  }

  // The row of a Save on the card that asks a player for it: still waiting, or answered before the card was made again.
  const askedRow = (req, how) => {
    const save = saveOf(req);
    const params = { status: againstMsg(req), save: { t: saveLabel(save), c: 'num' }, dc: { v: req.dc, c: 'num' }, name: req.name };
    return how === 'answered' ? { key: '{status}: {save} against DC {dc}, the answer of {name} counts again.', params } : { key: '{status}: {save} against DC {dc}, waiting for {name}.', params };
  };
  // The card asking for it was reverted, or does not need it any more.
  const cancel = (req) => {
    if (!pending.delete(req.id)) return;
    io.to(charRoom(req.characterId)).emit('save:resolved', { id: req.id });
    io.to(GM_ROOM).emit('save:resolved', { id: req.id });
  };

  const postRoll = (req, r, author) => {
    const message = shared.chat.add({ type: 'roll', author, characterId: req.characterId, characterName: req.name, roll: { ...r, title: r.title } });
    shared.chat.send(message);
    return message;
  };

  return {
    pending,
    cancel,

    // A status is put on a character. `journal` is the card that does it (an attack card): no Save means it lands now, a
    // non-player character rolls now, and a player is asked. -> { rows, rolls: [{ roll, name }] }
    async begin(journal, { characterId, name, apply, dc, source, focus = false }) {
      if (apply.key !== 'petrified' && isPetrified((await sheets.getSheet(db, characterId)).statuses)) {
        return { rows: [{ key: '{name} is Petrified and takes no new statuses ({status}).', params: { name, status: statusMsg(apply) } }], rolls: [] };
      }
      const immune = immuneRow(await sheets.getSheet(db, characterId), apply.key);
      if (immune) return { rows: [immune], rolls: [] };
      if (!focus && !statusSave(apply.key)) {
        const out = await journal.update(db, characterId, (s) => sheets.normalizeSheet(putStatus(s, apply, dc)));
        emitSheet(characterId, out);
        return { rows: [{ key: '{label} {list}.', params: { label: { t: 'Adds', c: 'status' }, list: statusMsg(apply) } }], rolls: [] };
      }
      const character = await roster.getCharacter(db, characterId);
      const req = { id: (shared.nextSaveId = (shared.nextSaveId ?? 0) + 1), characterId, name, apply, dc, source, kind: 'apply', ...(focus ? { focus } : {}) };
      if (character?.type === 'npc' || (await failsOnItsOwn(req))) {
        const { rows, roll: r } = await settle(req, 0, journal);
        return { rows, rolls: r ? [{ roll: r, name }] : [] };
      }
      // A card made again (a Help Die added afterwards, a Change) does not ask a player who has answered.
      const how = await askFor(under(tapeLabel(req), here), req, { apply, dc, source }, { ask: (r) => this.ask(r), cancel });
      return { rows: [askedRow(req, how)], rolls: [] };
    },

    // HP lost on the Head of somebody casting a Manifestation (0.2.63, decided): a Spirit Save against DC 10 + twice the HP lost, made as one
    // against Dazed (its bonuses and Immunity count). Failed, the caster is Dazed for 1 Round, which breaks the cast. -> { rows, rolls }
    async focus(journal, { characterId, name, lost, source }) {
      if (!(lost > 0) || !(await sheets.getSheet(db, characterId)).cast) return { rows: [], rolls: [] };
      return this.begin(journal, { characterId, name, apply: { key: 'dazed', stacks: 1, duration: 'round' }, dc: 10 + 2 * lost, source, focus: true });
    },
    // Whether such a Save still waits: the Manifestation cannot be released before it.
    focusWaits: (characterId) => [...pending.values()].some((r) => r.focus && r.characterId === characterId),

    // A player (or the GM for a player who is away) is asked for a Save.
    async ask(req) {
      pending.set(req.id, req);
      const info = await describe(req);
      io.to(charRoom(req.characterId)).emit('save:ask', { ...info, source: textFor(shared, info.source) });
      io.to(GM_ROOM).emit('save:pending', info);
      return info;
    },

    // The answer: `ap` AP are spent for that many levels of Advantage. Posts the roll and a card of what came of it.
    async answer(id, ap, author) {
      const req = pending.get(id);
      if (!req) throw new AppError('not_found', 'That Save is no longer waiting.');
      pending.delete(id);
      try {
        // Made on a tape, so a Help Die added to the Save afterwards redoes it (server/retro.js), and the GM can change it.
        const state = { ...blankTune(), roll: null, ap: null };
        const work = async (journal) => {
          const { rows, roll: r } = await settle(req, ap, journal, state);
          return {
            rolls: r ? [{ roll: r }] : [],
            card: { kind: 'save', title: { key: '{name}: {status}', params: { name: req.name, status: againstMsg(req) } }, blocks: [{ name: req.name, rows }] },
          };
        };
        const post = (r) => r?.roll && postRoll(req, r.roll, author);
        if (retro) {
          const made = await retro.make(work, { postRoll: post, gm: rollGm(state, { title: againstMsg(req), name: req.name }), seed: req.seed ?? null });
          // The Save belongs to the card that asked for it, and is taken back or made again with it.
          if (req.prompt) Object.assign(req.prompt, { state: 'answered', child: made.chain });
        } else {
          const journal = createJournal();
          const out = await work(journal);
          post(out.rolls[0]);
          effects.post({ ...out.card, journal });
        }
      } catch (err) {
        pending.set(id, req);
        throw err;
      }
      io.to(charRoom(req.characterId)).emit('save:resolved', { id });
      io.to(GM_ROOM).emit('save:resolved', { id });
    },

    // A hit that could wound: the target makes a Save (see server/wounds.js) against DC 10 + twice the HP it took. A non-player
    // character rolls now, a player is asked. `wound`: { part, kind, damage, result }. -> { rows, rolls }
    async beginWound(journal, { characterId, name, part, kind, damage, result, source }) {
      const req = { id: (shared.nextSaveId = (shared.nextSaveId ?? 0) + 1), characterId, name, apply: null, wound: { part, kind, damage, result }, dc: woundDc(damage), source, kind: 'wound' };
      const character = await roster.getCharacter(db, characterId);
      if (character?.type === 'npc' || (await failsOnItsOwn(req))) {
        const { rows, roll: r } = await settle(req, 0, journal);
        return { rows, rolls: r ? [{ roll: r, name }] : [] };
      }
      const how = await askFor(under(tapeLabel(req), here), req, { wound: req.wound, dc: req.dc, source }, { ask: (r) => this.ask(r), cancel });
      return { rows: [askedRow(req, how)], rolls: [] };
    },

    // The Repeated Save of a status at the end of its character's turn: a non-player character rolls now, a player is asked.
    // -> { rows, rolls } for an immediate result, or null when a player was asked
    async repeat(journal, { characterId, name, key, dc }) {
      const info = statusInfo(key);
      const sheet = await sheets.getSheet(db, characterId);
      const group = sheet.statusGroups.find((g) => g.key === key && g.duration === 'repeated');
      if (!group) return null;
      const apply = { key, stacks: group.stacks, duration: 'repeated', dc };
      const req = { id: (shared.nextSaveId = (shared.nextSaveId ?? 0) + 1), characterId, name, apply: { ...apply, stacks: info.stackable ? group.stacks : 1 }, dc, source: '', kind: 'repeated' };
      const character = await roster.getCharacter(db, characterId);
      if (character?.type === 'npc' || (await failsOnItsOwn(req))) {
        const { rows, roll: r } = await settle(req, 0, journal);
        return { rows, rolls: r ? [{ roll: r, name }] : [] };
      }
      await this.ask(req);
      return null;
    },

    list(characterId, isGm) {
      return [...pending.values()].filter((r) => isGm || r.characterId === characterId);
    },
    describe: async (req, gm) => {
      const info = await describe(req);
      return gm ? info : { ...info, source: textFor(shared, info.source) };
    },
  };
}
