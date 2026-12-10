import { createJournal } from './journal.js';
import { onTape } from './tape.js';
import { AppError } from './errors.js';

// Help Dice added afterwards (see the README, "Help Dice afterwards"). Two pieces:
//  - links: a roll message -> what to do when its total goes up (`onHelp(term)`), set where the roll is posted;
//  - chains: a card that can be redone. `make(work)` runs `work(journal)` on a tape (server/tape.js) and posts the card it returns;
//    `redo(chain, key, term)` takes that card back (Replaced) and runs `work` again on the same tape, with the Help Die added to the
//    roll `key`, so everything else comes out as it did. The redone card is the chain's card from then on.
// Both live in memory, like the chat.

export function createRetro({ shared, cards }) {
  const links = (shared.retroLinks ??= new Map()); // roll message id -> { onHelp(term) }
  const chains = (shared.retroChains ??= new Map()); // chain id -> { messageId, tape, work, postRoll, rollKeys }

  // `work(journal)` -> { card: { kind, title, blocks, entry?, clean?, secret?, secretTitle? } | null, rolls: [{ roll, ... }] }.
  // `postRoll(r)` posts one roll card and returns its message. -> { chain, message, result }
  async function make(work, { postRoll, chain = null } = {}) {
    const id = chain ?? `c${(shared.nextChain = (shared.nextChain ?? 0) + 1)}`;
    const prev = chains.get(id);
    const journal = createJournal();
    const { result, tape } = await onTape(prev?.tape, () => work(journal));
    const posted = { ...(prev?.posted ?? {}) }; // roll key -> the message showing it
    for (const r of result.rolls ?? []) {
      const key = r.roll.tapeKey;
      // A roll posted the first time keeps its card, which shows it as it is now (with the Help Dice added to it).
      if (key && posted[key]) {
        const m = shared.chat.update(posted[key], { roll: { ...r.roll, title: r.roll.title } });
        if (m) shared.chat.send(m, 'chat:updated');
        continue;
      }
      const m = postRoll?.(r);
      if (m && key) {
        posted[key] = m.id;
        links.set(m.id, { onHelp: (term) => redo(id, key, term) });
      }
    }
    const message = result.card ? cards.post({ ...result.card, journal }) : null;
    chains.set(id, { messageId: message?.id ?? null, tape, work, postRoll, posted });
    return { chain: id, message, result };
  }

  // The card of a chain is still standing (not reverted by the GM, not trimmed from the chat).
  function standing(id) {
    const c = chains.get(id);
    if (!c) return false;
    if (!c.messageId) return true;
    const m = shared.chat.history().find((x) => x.id === c.messageId);
    return !!m && m.status === 'applied';
  }

  // Redoes a chain's card with `term` added to the roll `key` (none: the work itself reads what changed). -> whether it was redone
  async function redo(id, key, term) {
    const c = chains.get(id);
    if (!c || !standing(id)) return false;
    if (key && term) c.tape.extra[key] = [...(c.tape.extra[key] ?? []), term];
    if (c.messageId) await cards.replace(c.messageId);
    await make(c.work, { postRoll: c.postRoll, chain: id });
    return true;
  }

  const link = (messageId, onHelp) => links.set(messageId, { onHelp });

  return { make, redo, link, links, chains, standing };
}

export const notHelpable = () => new AppError('not_found', 'Help Dice can only be added to one of the last 5 rolls.');
