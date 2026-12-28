import * as sheets from './sheet.js';
import { AppError } from './errors.js';
import { english } from './i18n.js';
import { isEmpty, revertDelta } from './journal.js';
import { T } from '../shared/localization.js';

// "Effect cards": the chat message of everything that changed sheets (an applied attack, an Improvised Action, the start of
// a turn, a crafted spell). It lists what happened to each character as blocks of rows, and the GM can Revert it.
//   message = { type: 'effects', kind, title?, blocks: [{ name, rows: [message] }], text, status, reversible, editable }
// `editable`: the GM can Change it (server/retro.js), also after a Revert.
// status: 'applied' | 'reverted' (taken back) | 'replaced' (taken back by a Change or a Help Die, a new card follows).
// The journal (what to take back) stays on the server, in `shared.effects`.
const MAX_STORED = 300;

export function createEffects({ io, db, shared, emitSheet, chatRoom }) {
  const store = (shared.effects ??= new Map());

  // `blocks`: [{ name, rows: [{ key, params }], hidden? }]; hidden ones are not shown (they would give a hidden token away).
  // `secret`: the kinds it is about (Spells, Stances, Manifestations) that the GM can hide from the players, with `secretTitle` shown then.
  function post({ kind, title = null, blocks, journal, editable = false, secret = null, secretTitle = null }) {
    const visible = blocks.filter((b) => !b.hidden && b.rows.length);
    if (!visible.length) return null;
    const reversible = !!journal && !journal.empty();
    const text = [title ? english(title) : null, ...visible.map((b) => `${b.name}: ${b.rows.map((r) => english(r)).join(' ')}`)].filter(Boolean).join('\n');
    const message = shared.chat.add({
      type: 'effects',
      author: { role: 'gm', name: T('Combat') },
      kind,
      title,
      blocks: visible.map((b) => ({ name: b.name, rows: b.rows })),
      text,
      status: 'applied',
      reversible,
      editable,
      ...(secret?.length ? { secret, secretTitle } : {}),
    });
    if (reversible) {
      store.set(message.id, { kind, journal: journal.toJSON() });
      while (store.size > MAX_STORED) store.delete(store.keys().next().value);
    }
    shared.chat.send(message);
    return message;
  }

  // Takes a card's changes away from the sheets. `status` is what the card shows afterwards.
  async function revert(messageId, status = 'reverted') {
    const message = shared.chat.history().find((m) => m.id === messageId);
    const fx = store.get(messageId);
    if (!message || message.type !== 'effects' || !fx) throw new AppError('not_found', 'That card can no longer be reverted.');
    if (message.status !== 'applied') throw new AppError('already_reverted', 'That card has already been reverted.');
    // Check first, so a refusal leaves everyone as they were.
    const next = new Map();
    for (const [id, delta] of Object.entries(fx.journal)) {
      if (isEmpty(delta)) continue;
      next.set(Number(id), revertDelta(await sheets.getSheet(db, Number(id)), delta));
    }
    for (const [id, delta] of Object.entries(fx.journal)) {
      if (isEmpty(delta)) continue;
      const sheet = await sheets.updateSheet(db, Number(id), (s) => revertDelta(s, delta));
      emitSheet(Number(id), sheet);
    }
    const updated = shared.chat.update(messageId, { status, reversedAt: Date.now() });
    shared.chat.send(updated, 'chat:updated');
    return fx;
  }

  // Only what the card shows (its changes were taken back before, or there were none).
  function mark(messageId, status) {
    const updated = shared.chat.update(messageId, { status, reversedAt: Date.now() });
    if (updated) shared.chat.send(updated, 'chat:updated');
  }
  // Takes a card back (server/retro.js): reverted when it changed sheets, otherwise only marked.
  async function takeBack(messageId, status) {
    if (store.has(messageId)) await revert(messageId, status);
    else mark(messageId, status);
  }

  // A sheet as it would be without what the card did to it (for the GM's Change, before anything is taken back).
  const without = (messageId, characterId, sheet) => {
    const delta = store.get(messageId)?.journal[characterId];
    const message = shared.chat.history().find((m) => m.id === messageId);
    return delta && message?.status === 'applied' ? revertDelta(sheet, delta) : sheet;
  };

  return { post, revert, takeBack, mark, without, store };
}
