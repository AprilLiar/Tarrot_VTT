import * as roster from './roster.js';
import * as sheets from './sheet.js';
import * as battle from './battle.js';
import * as actions from './basicActions.js';
import * as attack from './attack.js';
import * as library from './effectRuntime.js';
import { buildRoll } from './rolls.js';
import { AppError } from './errors.js';
import { requireCanAct } from './statusGate.js';
import { isOffTurn } from './reactions.js';
import { releasing } from './stored.js';
import { resolveStat } from '../shared/status-effects.js';
import { T } from '../shared/localization.js';
import { autoDc } from '../shared/statuses.js';
import { applyOutcome } from './contests.js';
import { onTape, under } from './tape.js';
import { blankTune, rollGm, tuned } from './tune.js';

// Socket events for Basic Actions (shared/basicActions.js).
//  - basic:list                    the actions (everyone); `basic:actions` is sent again after every change
//  - basic:save / basic:delete     the GM edits the list
//  - basic:use { characterId, actionId }   spends the AP, makes the action's roll, puts its Effects on the user or the selected targets
//                                  and gives its Help Die: at once, as one chat card with Revert. The GM or the player of the character.
export function registerBasicHandlers({ io, db, on, isGm, requireControl, emitSheet, saves, contests, retro, authorName, shared, rooms }) {
  const send = async () => io.emit('basic:actions', { actions: await actions.listActions(db) });

  on('basic:list', { needsIdentity: true }, async () => ({ actions: await actions.listActions(db) }));
  on('basic:save', { gmOnly: true }, async (p) => {
    const saved = await actions.saveAction(db, p.id ?? null, p.action);
    await send();
    return { action: saved };
  });
  on('basic:delete', { gmOnly: true }, async (p) => {
    await actions.deleteAction(db, p.id);
    await send();
  });

  // The tokens a character aims at, as target infos (a token that has left the map is dropped).
  async function targetsOf(characterId) {
    const out = [];
    for (const id of await battle.effectiveTargets(db, shared, characterId, { asGm: isGm() })) {
      try {
        out.push(await attack.targetInfo(db, id));
      } catch {
        // gone
      }
    }
    return out;
  }
  // The Advantage levels of a check against its targets (see basic:use). Throws when a Charmed character aims at its charmer.
  function againstWhom(c, sheet, action, aimed) {
    const levels = [];
    const ids = aimed.filter((tg) => tg.ownerKind === 'character').map((tg) => tg.ownerId);
    const from = (key) => (sheet.statusGroups ?? []).filter((g) => g.key === key && Number.isInteger(g.by)).map((g) => g.by);
    if (from('charmed').some((id) => ids.includes(id))) throw new AppError('charmed', '{name} is Charmed and cannot attack the one who charmed them.', { name: c.name });
    const LABELS = { frightened: T('Frightened'), intimidated: T('Intimidated'), terrified: T('Terrified') };
    for (const key of ['frightened', 'intimidated', 'terrified']) if (from(key).some((id) => ids.includes(id))) levels.push({ label: LABELS[key], levels: -1 });
    const stat = resolveStat(sheet, action.roll.kind, action.roll.key);
    const charmedBy = (tg) => (tg.statusGroups ?? []).some((g) => g.key === 'charmed' && g.by === c.id);
    if (stat === 'spirit' && aimed.some(charmedBy)) levels.push({ label: T('Charmed'), levels: 1 });
    if (action.roll.kind === 'skill' && action.roll.key === 'awareness' && aimed.some((tg) => tg.statuses?.partially_concealed)) levels.push({ label: T('Partially Concealed'), levels: -1 });
    return levels;
  }

  on('basic:use', { needsIdentity: true }, async (p) => {
    const { characterId, actionId } = p;
    const c = await requireControl(characterId);
    const action = (await actions.listActions(db)).find((a) => a.id === actionId);
    if (!action) throw new AppError('not_found', 'That Basic Action no longer exists.');
    const sheet = await sheets.getSheet(db, c.id);
    requireCanAct(c.name, sheet, { basicId: action.id.replace(/^default:/, '') });
    // The release of a stored Basic Action (server/stored.js): its AP was paid when it was stored.
    const fromStore = releasing(sheet, 'basic', { ...p, fromStore: p.fromStore === true && sheet.stored?.request?.actionId === actionId });
    const apCost = fromStore ? 0 : action.ap;
    if (sheet.ap.current < apCost) throw new AppError('no_ap', 'Not enough AP: this action costs {cost} and you have {have}.', { cost: apCost, have: sheet.ap.current });

    // An action with options (Shove: push, or knock Prone) is used with one of them (`p.option`, its index).
    const option = action.options.length ? (action.options[p.option] ?? null) : null;
    if (action.options.length && !option) throw new AppError('bad_value', 'Choose how to use {action} first.', { action: action.name });
    // A contest or a DC judges the roll (0.2.47): its statuses and Effects then land only on a success (see server/contests.js).
    const contested = !!(action.roll && action.contest);
    const judged = !!(action.roll && (action.contest || action.dc != null));

    // Who it is aimed at (only needed when something goes to the targets, or for a contest).
    const toTargets = action.effects.filter((r) => r.to === 'target');
    const needsTargets = contested || !!action.help || toTargets.length > 0 || [...action.statuses, ...(option?.statuses ?? [])].some((s) => s.to === 'target');
    const targets = [];
    if (needsTargets) {
      for (const id of await battle.effectiveTargets(db, shared, c.id, { asGm: isGm() })) {
        try {
          targets.push(await attack.targetInfo(db, id));
        } catch {
          // A token that has left the map is dropped.
        }
      }
      if (!targets.length) throw new AppError('no_target', 'Select at least one target first.');
    } else if (judged) {
      // A DC action (Medicine) goes to whoever is selected, or to the user when nobody is.
      targets.push(...(await targetsOf(c.id)));
    }

    // The roll, shown in the chat like any roll; a contest or a DC judges it in the card below. After a Revert the same action rolls the same
    // dice again (server/retro.js). `state`: what the GM changes on the card (server/tune.js).
    const replayKey = `basic:${action.id}`;
    const seed = retro.useReplay(c.id, replayKey);
    const state = { ...blankTune(), roll: null, ap: fromStore ? null : apCost };
    let rollTape = null;
    let message = null;
    const showRoll = () => {
      const m = shared.chat.update(message.id, { roll: tuned(state, state.roll) });
      if (m) shared.chat.send(m, 'chat:updated');
    };
    if (action.roll) {
      // A check with targets selected counts against each of them (0.2.37, decided): Frightened, Intimidated and Terrified give
      // Disadvantage against their source; the one who charmed a target has Advantage on Spirit checks against it; an Awareness check
      // against a Partially Concealed target has Disadvantage; a Charmed character cannot use it on its charmer.
      const aimed = targets.length ? targets : await targetsOf(c.id);
      const levels = againstWhom(c, sheet, action, aimed);
      const made = await onTape({ saved: seed ?? {} }, async () => under('roll', () => buildRoll(sheet, { kind: action.roll.kind, key: action.roll.key, levels, ...(action.roll.kind === 'weapon' ? { attack: 'weapon' } : {}) })));
      rollTape = made.tape;
      const roll = (state.roll = made.result);
      roll.title = `${action.name}${option ? ` (${option.name})` : ''}: ${roll.title}`;
      if (fromStore) roll.reactionKind = 'stored';
      else if (isOffTurn(shared, c.id)) roll.reactionKind = 'reaction';
      await library.spendRollUses(db, c.id, roll, emitSheet);
      message = shared.chat.add({ type: 'roll', author: await authorName(), characterId: c.id, characterName: c.name, roll });
      shared.chat.send(message);
    }

    // The rest is made on a tape (server/retro.js): a Help Die added afterwards to a Save it asked for takes the card back and makes it
    // again with the same dice.
    const work = async (journal) => {
      const roll = tuned(state, state.roll);
      const cost = state.ap ?? 0;
      const own = { name: c.name, rows: [] };
      const blocks = [own];
      const spent = await journal.update(db, c.id, (s) => {
        const next = structuredClone(s);
        next.ap.current = Math.max(0, next.ap.current - cost);
        if (fromStore) next.stored = null;
        return sheets.normalizeSheet(next);
      });
      emitSheet(c.id, spent);
      if (cost > 0) own.rows.push({ key: '{label} {n}.', params: { label: { t: 'AP spent', c: 'ap' }, n: { v: cost, c: 'ap' } } });

      // The Effects: the library resolves them (global, and the character's own).
      const cat = library.catalog(await library.listGlobal(db), sheet);
      const rolls = [];
      const blockOf = (w) => {
        let block = w.tokenId == null ? own : blocks.find((b) => b.tokenId === w.tokenId);
        if (!block) blocks.push((block = { name: w.name, hidden: w.hidden, rows: [], tokenId: w.tokenId }));
        return block;
      };
      const characterTargets = async () => {
        const out = [];
        for (const t of targets) {
          const token = await battle.getToken(db, t.tokenId);
          if (token.ownerKind === 'character') out.push({ id: token.ownerId, name: token.name, hidden: token.hidden, tokenId: t.tokenId });
        }
        return out;
      };
      if (judged) {
        // What a success brings: the statuses (the option's too), the Effects, and the rest (shared/basicActions.js).
        const outcome = {
          statuses: [...action.statuses, ...(option?.statuses ?? [])],
          effects: action.effects.map((r) => ({ def: cat.find((e) => e.id === r.id), to: r.to })).filter((x) => x.def),
          push: !!option?.push,
          success: action.success ? { ...action.success, steps: null } : null,
        };
        const user = { id: c.id, name: c.name };
        if (contested) {
          for (const w of await characterTargets()) {
            const out = await contests.begin(journal, { characterId: w.id, name: w.name, hidden: w.hidden, actionId: action.id, actionName: action.name, user, userTotal: roll.total, against: action.contest.against, outcome });
            blockOf(w).rows.push(...out.rows);
            own.rows.push(...out.own);
            rolls.push(...out.rolls);
          }
        } else {
          // Against a DC: meeting it is a success; each full 5 over counts for the steps, Temp HP and so on.
          const won = roll.total >= action.dc;
          const over = roll.total - action.dc;
          own.rows.push({ key: won ? T('{total} vs DC {dc}: success.') : T('{total} vs DC {dc}: failure.'), params: { total: { v: roll.total, c: 'num' }, dc: { v: action.dc, c: 'num' } } });
          if (action.success?.steps) {
            const st = action.success.steps;
            own.rows.push({ key: st.text, params: { n: { v: won ? st.success + Math.max(0, Math.floor(over / 5)) * st.perFive : st.fail, c: 'num' } } });
          }
          const whos = targets.length ? await characterTargets() : [{ id: c.id, name: c.name, hidden: false, tokenId: null }];
          for (const w of whos) {
            const out = await applyOutcome(db, journal, emitSheet, { user, who: w, outcome, over, won, sourceName: action.name });
            blockOf(w).rows.push(...out.rows);
            own.rows.push(...out.own);
          }
        }
      }
      for (const r of judged ? [] : action.effects) {
        const def = cat.find((e) => e.id === r.id);
        if (!def) continue;
        if (r.to === 'self') {
          own.rows.push(...(await library.giveEffect(db, journal, c.id, def, action.name, emitSheet)).rows);
          continue;
        }
        for (const t of targets) {
          const token = await battle.getToken(db, t.tokenId);
          if (token.ownerKind !== 'character') continue;
          let block = blocks.find((b) => b.tokenId === t.tokenId);
          if (!block) blocks.push((block = { name: token.name, hidden: token.hidden, rows: [], tokenId: t.tokenId }));
          block.rows.push(...(await library.giveEffect(db, journal, token.ownerId, def, action.name, emitSheet, c.id)).rows);
        }
      }
      // The statuses (conditions): each lands at once, or after the Save its status asks for.
      for (const st of judged ? [] : action.statuses) {
        const { to: toWho, ...apply } = st;
        const who = toWho === 'self' ? [{ id: c.id, name: c.name, hidden: false, tokenId: null }] : [];
        if (toWho !== 'self') {
          for (const t of targets) {
            const token = await battle.getToken(db, t.tokenId);
            if (token.ownerKind === 'character') who.push({ id: token.ownerId, name: token.name, hidden: token.hidden, tokenId: t.tokenId });
          }
        }
        for (const w of who) {
          const dc = apply.dc === 'auto' ? autoDc(sheet) : apply.dc;
          const out = await saves.begin(journal, { characterId: w.id, name: w.name, hidden: w.hidden, apply: { ...apply, by: c.id }, dc, source: action.name });
          let block = w.tokenId == null ? own : blocks.find((b) => b.tokenId === w.tokenId);
          if (!block) blocks.push((block = { name: w.name, hidden: w.hidden, rows: [], tokenId: w.tokenId }));
          block.rows.push(...out.rows);
          for (const r of out.rolls) rolls.push({ ...r, characterId: w.id });
        }
      }
      if (action.help) {
        for (const t of targets) {
          const token = await battle.getToken(db, t.tokenId);
          if (token.ownerKind !== 'character') continue;
          let block = blocks.find((b) => b.tokenId === t.tokenId);
          if (!block) blocks.push((block = { name: token.name, hidden: token.hidden, rows: [], tokenId: t.tokenId }));
          block.rows.push(...(await attack.grantBenefits(db, journal, token.ownerId, token.name, { help: { sides: action.help.sides } }, emitSheet)));
        }
      }
      const name = (await roster.getCharacter(db, c.id)).name;
      return { rolls, card: { kind: 'action', title: { key: '{name} uses {action}.', params: { name, action: { t: action.name, c: 'effect' } } }, blocks } };
    };
    const postRoll = (r) => {
      const message = shared.chat.add({ type: 'roll', author: { role: 'player', name: r.name }, characterId: r.characterId, characterName: r.name, roll: r.roll });
      shared.chat.send(message);
      return message;
    };
    const made = await retro.make(work, {
      postRoll,
      gm: rollGm(state, { title: { t: action.name }, name: c.name, show: message ? showRoll : null }),
      who: c.id,
      key: replayKey,
      seed,
      rollTape,
      spent: { characterId: c.id, stored: fromStore ? sheet.stored : null },
    });
    // A Help Die added afterwards to the action's own roll: a contest or a DC is judged again with it.
    if (message) {
      retro.link(message.id, async (term) => {
        state.roll = { ...state.roll, terms: [...state.roll.terms, term], total: state.roll.total + term.value };
        showRoll();
        if (judged) await retro.redo(made.chain);
      });
    }
    return { ok: true };
  });
}
