import { createJournal } from './journal.js';
import { onTape } from './tape.js';
import { AppError } from './errors.js';
import * as sheets from './sheet.js';
import { MAX_HELP } from '../shared/help.js';
import { apTurn } from './fights.js';

// Cards that can be made again (see the README, "Help Dice afterwards" and "Revert and Change"). A chain is one action and its card:
//  - make(work, opts) runs `work(journal)` on a tape (server/tape.js) and posts the card it returns;
//  - redo(chain, key, term) takes that card back (Replaced) and runs `work` again on the same tape, with a Help Die added to the roll `key`;
//  - change(messageId) does the same after the GM changed something, also for a card that was reverted;
//  - revert(messageId) takes the card back for good, and remembers its dice: the same action made next by the same character rolls them again.
// The Saves and contests a card asked players for belong to it (chain.prompts): they are taken back with it, and when it is made again and
// still asks for one, the answer already given counts again with the same dice.
// Links: a roll message -> what to do when its total goes up (`onHelp(term)`). Everything lives in memory, like the chat.
const MAX_CHAINS = 400;

export function createRetro({ shared, cards, db = null, emitSheet = () => {} }) {
  const links = (shared.retroLinks ??= new Map()); // roll message id -> { onHelp(term) }
  // chain id -> { id, messageId, tape, work, postRoll, posted, gm, prompts, key, who, spent, rollTape, seed, check, turns }
  const chains = (shared.retroChains ??= new Map());
  const replays = (shared.replays ??= new Map()); // character id -> { key, saved }: the dice of its last reverted action

  // `work(journal)` -> { card: { kind, title, blocks, secret?, secretTitle? } | null, rolls: [{ roll, ... }] }.
  // opts: `postRoll(r)` posts one roll card and returns its message; `gm` ({ menu, set, preview }: what the GM can change, see tune.js);
  // `who` and `key`: the character and the action, for the dice remembered after a revert; `seed`: dice to start with (such a memory);
  // `rollTape`: another tape of the action (the attack roll's), remembered too; `spent`: what the roll used up (see giveBack);
  // `check()`: throws when the card could not be made again. -> { chain, message, result }
  async function make(work, { postRoll, gm = null, who = null, key = null, seed = null, rollTape = null, spent = null, check = null } = {}) {
    const id = `c${(shared.nextChain = (shared.nextChain ?? 0) + 1)}`;
    const c = { id, messageId: null, tape: seed ? { saved: seed, extra: {} } : null, work, postRoll, posted: {}, gm, prompts: new Map(), who, key, seed, rollTape, spent, check, turns: new Map(shared.apTurns ?? []) };
    const out = await run(c);
    chains.set(id, c);
    while (chains.size > MAX_CHAINS) chains.delete(chains.keys().next().value);
    return { chain: id, ...out };
  }

  async function run(c) {
    // Made again after somebody's AP was filled: it takes none of theirs (server/fights.js).
    const journal = createJournal({ apOver: (id) => (c.turns.get(id) ?? 0) !== apTurn(shared, id) });
    const { result, tape } = await onTape(c.tape, () => c.work(journal), { chain: c });
    c.tape = tape;
    for (const r of result.rolls ?? []) {
      const key = r.roll.tapeKey;
      // A roll posted the first time keeps its card, which shows it as it is now (with the Help Dice added to it).
      if (key && c.posted[key]) {
        const m = shared.chat.update(c.posted[key], { roll: { ...r.roll, title: r.roll.title } });
        if (m) shared.chat.send(m, 'chat:updated');
        continue;
      }
      const m = c.postRoll?.(r);
      if (m && key) {
        c.posted[key] = m.id;
        links.set(m.id, { onHelp: (term) => redo(c.id, key, term) });
      }
    }
    shared.actions = (shared.actions ?? 0) + 1;
    const message = result.card ? cards.post({ ...result.card, journal, editable: !!c.gm }) : null;
    c.messageId = message?.id ?? null;
    return { message, result };
  }

  const messageOf = (c) => (c?.messageId ? shared.chat.history().find((x) => x.id === c.messageId) : null);
  // The card of a chain is still standing (not reverted by the GM, not trimmed from the chat).
  function standing(id) {
    const c = chains.get(id);
    if (!c) return false;
    return !c.messageId || messageOf(c)?.status === 'applied';
  }
  const chainOf = (messageId) => [...chains.values()].find((c) => c.messageId === messageId) ?? null;

  // Takes a card back, the answered Saves and contests it asked for first. Prompts still waiting stay (a redo may ask for them again).
  async function takeBack(c, status) {
    for (const p of [...c.prompts.values()].reverse()) {
      if (p.state !== 'answered' || !p.child || !standing(p.child)) continue;
      await takeBack(chains.get(p.child), status);
      p.back = true;
    }
    if (c.messageId) await cards.takeBack(c.messageId, status);
  }
  const drop = (p) => {
    p.cancel();
    p.state = 'off';
  };
  // Makes a chain's card again, and the answers of the players it still asks. The ones it no longer needs are gone.
  async function again(c) {
    for (const p of c.prompts.values()) p.touched = false;
    await run(c);
    for (const p of c.prompts.values()) {
      if (p.state === 'waiting' && !p.touched) drop(p);
      if (p.state !== 'answered' || !p.back) continue;
      const child = chains.get(p.child);
      if (p.touched) {
        p.back = false;
        await again(child);
      } else if (child?.messageId) cards.mark(child.messageId, 'reverted');
    }
  }
  // One change of a card at a time.
  async function alone(c, fn) {
    if (c.busy) throw new AppError('busy', 'That card is being changed right now.');
    c.busy = true;
    try {
      return await fn();
    } finally {
      c.busy = false;
    }
  }

  // Redoes a chain's card with `term` added to the roll `key` (none: the work itself reads what changed). -> whether it was redone
  async function redo(id, key, term) {
    const c = chains.get(id);
    if (!c || !standing(id)) return false;
    return alone(c, async () => {
      await c.check?.();
      if (key && term) c.tape.extra[key] = [...(c.tape.extra[key] ?? []), term];
      await takeBack(c, 'replaced');
      await again(c);
      return true;
    });
  }

  // ---- The GM's Revert and Change ------------------------------------------------------------------------------------------------

  const get = (messageId) => {
    const c = chainOf(messageId);
    const m = messageOf(c);
    if (!c?.gm || !m) throw new AppError('not_found', 'That card cannot be changed.');
    return { c, m };
  };
  const edit = (messageId) => {
    const { c, m } = get(messageId);
    return { ...c.gm.menu(), applied: m.status === 'applied' };
  };
  const preview = (messageId, levels) => get(messageId).c.gm.preview(levels);
  async function change(messageId, p) {
    const { c, m } = get(messageId);
    return alone(c, async () => {
      await c.check?.();
      await c.gm.set(p);
      if (m.status === 'applied') await takeBack(c, 'replaced');
      else {
        cards.mark(messageId, 'replaced');
        await spendAgain(c.spent);
      }
      await again(c);
      return { messageId: c.messageId };
    });
  }
  async function revert(messageId) {
    const c = chainOf(messageId);
    if (!c) return cards.revert(messageId);
    if (messageOf(c)?.status !== 'applied') throw new AppError('already_reverted', 'That card has already been reverted.');
    return alone(c, async () => {
      await takeBack(c, 'reverted');
      for (const p of c.prompts.values()) if (p.state === 'waiting') drop(p);
      await giveBack(c.spent);
      if (c.who != null && c.key) {
        const kids = [...c.prompts.values()].map((p) => chains.get(p.child)?.tape?.saved ?? {});
        replays.set(c.who, { key: c.key, saved: Object.assign({}, ...kids, c.rollTape?.saved ?? {}, c.tape?.saved ?? {}) });
      }
    });
  }

  // The dice of the character's last reverted action when it makes the same one (`key`) again; used once, and any other action forgets them.
  const peekReplay = (who, key) => (replays.get(who)?.key === key ? replays.get(who).saved : null);
  function useReplay(who, key) {
    const saved = peekReplay(who, key);
    replays.delete(who);
    return saved;
  }

  // What making the roll used up, beside what the card's journal follows: `spent` = { characterId, help: [sides], nextAttack, stored, cast }.
  const spentAny = (x) => !!(x && (x.help?.length || x.nextAttack || x.stored || x.cast));
  async function giveBack(spent) {
    if (!spentAny(spent)) return;
    const sheet = await sheets.updateSheet(db, spent.characterId, (s) =>
      sheets.normalizeSheet({ ...s, helpDice: [...s.helpDice, ...(spent.help ?? [])].slice(0, MAX_HELP), nextAttack: s.nextAttack ?? spent.nextAttack ?? null, stored: s.stored ?? spent.stored ?? null, cast: s.cast ?? spent.cast ?? null }),
    );
    emitSheet(spent.characterId, sheet);
  }
  async function spendAgain(spent) {
    if (!spentAny(spent)) return;
    const sheet = await sheets.updateSheet(db, spent.characterId, (s) => {
      const helpDice = [...s.helpDice];
      for (const d of spent.help ?? []) if (helpDice.includes(d)) helpDice.splice(helpDice.lastIndexOf(d), 1);
      return sheets.normalizeSheet({ ...s, helpDice, nextAttack: spent.nextAttack ? null : s.nextAttack, stored: spent.stored ? null : s.stored, cast: spent.cast ? null : s.cast });
    });
    emitSheet(spent.characterId, sheet);
  }

  const link = (messageId, onHelp) => links.set(messageId, { onHelp });

  return { make, redo, change, revert, edit, preview, link, links, chains, standing, peekReplay, useReplay };
}

export const notHelpable = () => new AppError('not_found', 'Help Dice can only be added to one of the last 5 rolls.');

// A player is asked for something (a Save, a contest) while a card is being made. `where` = here() of server/tape.js under the request's own
// label; `fresh` are the numbers of this run. -> 'waiting' (asked now, or its prompt still open and brought up to date) or 'answered' (the
// answer given before counts again). `ask(req)` sends the prompt, `cancel(req)` takes it away.
export async function askFor(where, req, fresh, { ask, cancel }) {
  const chain = where?.chain ?? null;
  const p = chain?.prompts.get(where.label);
  if (p && p.state !== 'off') {
    Object.assign(p.req, fresh);
    p.touched = true;
    if (p.state === 'waiting') await ask(p.req);
    return p.state;
  }
  if (chain) {
    req.prompt = { state: 'waiting', req, touched: true, child: null, back: false, cancel: () => cancel(req) };
    req.seed = chain.seed;
    chain.prompts.set(where.label, req.prompt);
  }
  await ask(req);
  return 'waiting';
}
