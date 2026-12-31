import * as sheets from './sheet.js';
import * as roster from './roster.js';
import * as library from './effectRuntime.js';
import { AppError } from './errors.js';
import { buildRoll } from './rolls.js';
import { planRoll } from '../shared/roll-plan.js';
import { createJournal } from './journal.js';
import { immuneRow, putStatus, statusMsg } from './saves.js';
import { fivesOver } from '../shared/basicActions.js';
import { totalsOf } from '../shared/statuses.js';
import { gainTemp } from '../shared/hp.js';
import { here, under } from './tape.js';
import { askFor } from './retro.js';
import { blankTune, rollGm, tuned } from './tune.js';
import * as D from '../shared/rules-data.js';
import { STATUS_NAMES, autoFailPhysicalBy, isPhysicalRoll } from '../shared/status-rules.js';
import { nameFor } from './unseen.js';

// Contested Basic Actions (0.2.47, decided with the user): the user has rolled; each selected target defends with one of the rolls the
// action allows (shared/basicActions.js `contest.against`). A player is asked which (a prompt like a Save's; the GM can roll for them),
// the GM's characters (NPCs) take the one with the best modifier at once. The user must BEAT the defender (a tie goes to the defender).
// Somebody whose Physical Saves fail on their own (Unconscious, Paralyzed...) cannot defend with a roll of the body: when the action allows
// nothing else it loses at once, with no roll and no prompt (0.2.61, decided).
// On a win the action's statuses land with no Save (the contest took its place), its Effects go on, and so on (see applyOutcome).
//   events: contest:ask (to the defender's player), contest:pending (to the GM), contest:resolved, contest:list, contest:answer

// The name of a roll a defender can make, as a message param.
export function choiceLabel(c) {
  if (c.kind === 'save') return c.key === 'physical' || c.key === 'mental' ? `${D.GROUP_SAVES[c.key].label} Save` : `${D.STAT_LABELS[c.key]} Save`;
  if (c.kind === 'attribute') return D.STAT_LABELS[c.key];
  return D.SKILLS.find((s) => s.key === c.key)?.label ?? c.key;
}
const modOf = (sheet, c) => {
  const p = planRoll(sheet, { kind: c.kind, key: c.key });
  return p.ok ? p.terms.reduce((n, x) => n + x.value, 0) + p.net * 3 : -99;
};

// What a success brings (a contest won, or a DC met), `over` being by how much: the statuses (no Save), the Effects, a status taken
// off, Temp HP per 5 over, a pushed target, a number of steps, and the user freed of a status somebody put on it (`frees`: { status, by }). `who`: { id, name } of the one it is aimed at (a target, or the user
// for an action with none). Every change goes in `journal`. -> rows for that one's block, and rows for the user's own block.
export async function applyOutcome(db, journal, emitSheet, { user, who, outcome, over, won, sourceName }) {
  const rows = [];
  const own = [];
  const fives = fivesOver(over);
  const { statuses = [], effects = [], success = null, push = false, frees = null } = outcome;
  if (success?.steps) {
    const n = won ? success.steps.success + fives * success.steps.perFive : success.steps.fail;
    own.push({ key: success.steps.text, params: { n: { v: n, c: 'num' } } });
  }
  if (!won) return { rows, own };
  if (frees) {
    const out = await journal.update(db, user.id, (s) => {
      const statusGroups = (s.statusGroups ?? []).filter((g) => !(g.key === frees.status && g.by === frees.by));
      return sheets.normalizeSheet({ ...s, statusGroups, statuses: totalsOf(statusGroups) });
    });
    emitSheet(user.id, out);
    own.push({ key: '{label} {list}.', params: { label: { t: 'Ends', c: 'status' }, list: { t: STATUS_NAMES[frees.status], c: 'status' } } });
  }
  if (push) rows.push({ key: 'Pushed {n} Spaces: move the token.', params: { n: { v: 1 + fives, c: 'num' } } });
  for (const st of statuses) {
    const { to, ...apply } = st;
    const id = to === 'self' ? user.id : who.id;
    const immune = immuneRow(await sheets.getSheet(db, id), apply.key);
    if (immune) {
      (to === 'self' ? own : rows).push(immune);
      continue;
    }
    const out = await journal.update(db, id, (s) => sheets.normalizeSheet(putStatus(s, { ...apply, by: user.id }, apply.dc === 'auto' ? 10 : apply.dc)));
    emitSheet(id, out);
    (to === 'self' ? own : rows).push({ key: '{label} {list}.', params: { label: { t: 'Adds', c: 'status' }, list: statusMsg(apply) } });
  }
  for (const { def, to } of effects) {
    const id = to === 'self' ? user.id : who.id;
    (to === 'self' ? own : rows).push(...(await library.giveEffect(db, journal, id, def, sourceName, emitSheet, user.id)).rows);
  }
  if (success && (success.removes.length || success.tempPerFive)) {
    const temp = success.tempPerFive * fives;
    const gone = [];
    const out = await journal.update(db, who.id, (s) => {
      const next = structuredClone(s);
      for (const key of success.removes) {
        if (!next.statuses?.[key]) continue;
        gone.push(key);
        next.statusGroups = (next.statusGroups ?? []).filter((g) => g.key !== key);
      }
      next.statuses = totalsOf(next.statusGroups ?? []);
      if (temp > 0) next.hp.temp = gainTemp(next.hp.temp ?? 0, temp);
      return sheets.normalizeSheet(next);
    });
    emitSheet(who.id, out);
    for (const key of gone) rows.push({ key: '{label} {list}.', params: { label: { t: 'Ends', c: 'status' }, list: { t: D.STATUSES.find((x) => x.key === key).name, c: 'status' } } });
    if (temp > 0) rows.push({ key: '{label}: {n}.', params: { label: { t: 'Temp HP', c: 'temp' }, n: { v: out.hp.temp, c: 'temp' } } });
  }
  return { rows, own };
}

export function createContests({ io, db, shared, emitSheet, retro, rooms }) {
  const { GM_ROOM, charRoom } = rooms;
  const pending = (shared.contests ??= new Map());

  async function describe(req) {
    const sheet = await sheets.getSheet(db, req.characterId);
    return {
      id: req.id,
      characterId: req.characterId,
      name: req.name,
      actionName: req.actionName,
      userName: nameFor(shared, req.user.name, req.user.id),
      userRealName: req.user.name, // for the GM only (see `send`)
      userTotal: req.userTotal,
      choices: req.against.map((c) => {
        const p = planRoll(sheet, { kind: c.kind, key: c.key });
        return { kind: c.kind, key: c.key, label: choiceLabel(c), expression: p.ok ? p.expression : '' };
      }),
    };
  }

  const tapeLabel = (req) => `contest:${req.actionId}:${req.user.id}:${req.characterId}`;
  const settle = (req, choice, journal, state = null) => under(tapeLabel(req), () => settleNow(req, choice, journal, state));
  async function settleNow(req, choice, journal, state) {
    const sheet = await sheets.getSheet(db, req.characterId);
    const c = req.against[choice] ?? req.against[0];
    const made = buildRoll(sheet, { kind: c.kind, key: c.key });
    made.title = `${req.actionName}: ${made.title}`;
    if (state) state.roll = made;
    await library.spendRollUses(db, req.characterId, made, emitSheet, journal);
    const r = tuned(state, made);
    const won = req.userTotal > r.total;
    const params = { user: req.user.name, a: { v: req.userTotal, c: 'num' }, name: req.name, roll: { t: choiceLabel(c) }, b: { v: r.total, c: 'num' } };
    // A tie goes to the defender.
    const rows = [won ? { key: '{user} {a} vs {name} ({roll}) {b}: {user} wins.', params } : { key: '{user} {a} vs {name} ({roll}) {b}: {name} holds.', params }];
    const out = await applyOutcome(db, journal, emitSheet, { user: req.user, who: { id: req.characterId, name: req.name }, outcome: req.outcome, over: req.userTotal - r.total, won, sourceName: req.actionName });
    return { rows: [...rows, ...out.rows], own: out.own, roll: r };
  }

  // Lost with no roll: the defender cannot use its body, and the action allows nothing else.
  async function loseNow(req, by, journal) {
    const row = { key: '{name} is {status}: {user} wins with no roll.', params: { name: req.name, status: { t: STATUS_NAMES[by], c: 'status' }, user: req.user.name } };
    const out = await applyOutcome(db, journal, emitSheet, { user: req.user, who: { id: req.characterId, name: req.name }, outcome: req.outcome, over: 0, won: true, sourceName: req.actionName });
    return { rows: [row, ...out.rows], own: out.own, rolls: [] };
  }

  // What the GM and the player get of a prompt: only the GM reads the name of an unseen user.
  const forGm = ({ userRealName, ...info }) => ({ ...info, userName: userRealName });
  const forPlayer = ({ userRealName, ...info }) => info;
  // The prompt goes to the defender's player and shows the GM what is waiting.
  async function ask(req) {
    pending.set(req.id, req);
    const info = await describe(req);
    io.to(charRoom(req.characterId)).emit('contest:ask', forPlayer(info));
    io.to(GM_ROOM).emit('contest:pending', forGm(info));
  }
  // The card asking for it was reverted, or does not need it any more.
  function cancel(req) {
    if (!pending.delete(req.id)) return;
    io.to(charRoom(req.characterId)).emit('contest:resolved', { id: req.id });
    io.to(GM_ROOM).emit('contest:resolved', { id: req.id });
  }

  return {
    pending,
    describe: async (req, gm) => (gm ? forGm : forPlayer)(await describe(req)),
    ask,
    cancel,

    // A target contests. `req`: { characterId, name, actionId, actionName, user: { id, name }, userTotal, against, outcome }.
    // -> { rows, own, rolls } (rows for the target's block, own for the user's)
    async begin(journal, req) {
      const helpless = autoFailPhysicalBy((await sheets.getSheet(db, req.characterId)).statuses);
      const against = helpless ? req.against.filter((c) => !isPhysicalRoll(c)) : req.against;
      if (!against.length) return loseNow(req, helpless, journal);
      const full = { ...req, against, id: (shared.nextContestId = (shared.nextContestId ?? 0) + 1) };
      const character = await roster.getCharacter(db, req.characterId);
      if (character?.type !== 'pc') {
        // The GM's characters defend with their best roll at once.
        const sheet = await sheets.getSheet(db, req.characterId);
        let best = 0;
        against.forEach((c, i) => {
          if (modOf(sheet, c) > modOf(sheet, against[best])) best = i;
        });
        const out = await settle(full, best, journal);
        return { rows: out.rows, own: out.own, rolls: [{ roll: out.roll, name: req.name, characterId: req.characterId }] };
      }
      // A card made again (a Help Die added afterwards, a Change) does not ask a player who has answered.
      const how = await askFor(under(tapeLabel(full), here), full, { userTotal: req.userTotal, outcome: req.outcome }, { ask, cancel });
      if (how === 'answered') return { rows: [{ key: '{user} {a}: the answer of {name} counts again.', params: { user: req.user.name, a: { v: req.userTotal, c: 'num' }, name: req.name } }], own: [], rolls: [] };
      return { rows: [{ key: '{user} {a}: waiting for {name} to contest.', params: { user: req.user.name, a: { v: req.userTotal, c: 'num' }, name: req.name } }], own: [], rolls: [] };
    },

    // The defender's answer: which of the allowed rolls. Posts that roll and a card of what came of it (with Revert).
    async answer(id, choice, author) {
      const req = pending.get(id);
      if (!req) throw new AppError('not_found', 'That contest is no longer waiting.');
      if (!Number.isInteger(choice) || choice < 0 || choice >= req.against.length) throw new AppError('bad_value', 'Pick one of the rolls.');
      pending.delete(id);
      try {
        const state = { ...blankTune(), roll: null, ap: null };
        const work = async (journal) => {
          const out = await settle(req, choice, journal, state);
          const blocks = [{ name: req.name, rows: out.rows }];
          if (out.own.length) blocks.unshift({ name: req.user.name, rows: out.own });
          return {
            rolls: [{ roll: out.roll, name: req.name, characterId: req.characterId }],
            card: { kind: 'action', title: { key: '{name} uses {action}.', params: { name: req.user.name, action: { t: req.actionName, c: 'effect' } } }, blocks },
          };
        };
        const post = (r) => {
          if (!r?.roll) return;
          const message = shared.chat.add({ type: 'roll', author, characterId: r.characterId, characterName: r.name, roll: r.roll });
          shared.chat.send(message);
          return message;
        };
        if (retro) {
          const made = await retro.make(work, { postRoll: post, gm: rollGm(state, { title: { t: req.actionName }, name: req.name }), seed: req.seed ?? null });
          if (req.prompt) Object.assign(req.prompt, { state: 'answered', child: made.chain });
        } else {
          const journal = createJournal();
          const out = await work(journal);
          post(out.rolls[0]);
        }
      } catch (err) {
        pending.set(id, req);
        throw err;
      }
      io.to(charRoom(req.characterId)).emit('contest:resolved', { id });
      io.to(GM_ROOM).emit('contest:resolved', { id });
    },

    list(characterId, isGm) {
      return [...pending.values()].filter((r) => isGm || r.characterId === characterId);
    },
  };
}
