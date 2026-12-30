import * as sheets from './sheet.js';
import { AppError } from './errors.js';
import { english } from './i18n.js';
import { isEmpty, revertDelta } from './journal.js';
import { T } from '../shared/localization.js';
import { apTurn } from './fights.js';

// "Effect cards": the chat message of everything that changed sheets (an applied attack, an Improvised Action, the start of
// a turn, a crafted spell). It lists what happened to each character as blocks of rows, and the GM can Revert it.
//   message = { type: 'effects', kind, title?, blocks: [{ name, rows: [message] }], text, status, reversible, editable }
// `editable`: the GM can Change it (server/retro.js), also after a Revert.
// status: 'applied' | 'reverted' (taken back) | 'replaced' (taken back by a Change or a Help Die, a new card follows) | 'rewound' (the GM's
// Rewind went back to before it, see undo.js).
// The journal (what to take back) stays on the server, in `shared.effects`.
const MAX_STORED = 300;

export function createEffects({ io, db, shared, emitSheet, chatRoom }) {
  const store = (shared.effects ??= new Map());

  // `blocks`: [{ name, rows: [{ key, params }], tokenId?, gmOnly? }]; `gmOnly` ones, or a whole card, only the GM gets. The names of hidden
  // creatures are changed for the players when the message is sent (server/unseen.js).
  // `secret`: the kinds it is about (Spells, Stances, Manifestations) that the GM can hide from the players, with `secretTitle` shown then.
  function post({ kind, title = null, blocks, journal, editable = false, secret = null, secretTitle = null, gmOnly = false, alone = false }) {
    const visible = blocks.filter((b) => b.rows.length);
    if (!visible.length && !alone) return null; // `alone`: the title says it all
    const reversible = !!journal && !journal.empty();
    const text = [title ? english(title) : null, ...visible.map((b) => `${b.name}: ${b.rows.map((r) => english(r)).join(' ')}`)].filter(Boolean).join('\n');
    const message = shared.chat.add({
      type: 'effects',
      author: { role: 'gm', name: T('Combat') },
      kind,
      title,
      blocks: visible.map((b) => ({ name: b.name, rows: b.rows, ...(b.tokenId != null ? { tokenId: b.tokenId } : {}), ...(b.gmOnly ? { gmOnly: true } : {}) })),
      text,
      status: 'applied',
      reversible,
      editable,
      ...(secret?.length ? { secret, secretTitle } : {}),
      ...(gmOnly || (visible.length && visible.every((b) => b.gmOnly)) ? { gmOnly: true } : {}),
    });
    shared.actions = (shared.actions ?? 0) + 1; // something happened: the next move is a Rewind step of its own
    if (reversible) {
      store.set(message.id, { kind, journal: journal.toJSON(), turns: Object.fromEntries([...journal.deltas.keys()].map((id) => [id, apTurn(shared, id)])) });
      while (store.size > MAX_STORED) store.delete(store.keys().next().value);
    }
    shared.chat.send(message);
    return message;
  }

  // A card reverted out of order: what it had put on and another card has taken off since (a Dodge used up by a later attack, Bleeding ended
  // by a later healing) is gone already, so that other card must not bring it back when it is reverted too.
  function forgetIn(id, delta, sheet, messageId) {
    const others = [...store].filter(([mid]) => mid !== messageId).map(([, fx]) => fx.journal[id]).filter(Boolean);
    const gone = (delta.fxAdded ?? []).filter((e) => !(sheet.effects ?? []).some((x) => x.id === e.id)).map((e) => e.id);
    if (gone.length) for (const d of others) if (d.fxRemoved) d.fxRemoved = d.fxRemoved.filter((e) => !gone.includes(e.id));
    for (const [gid, g] of Object.entries(delta.groups ?? {})) {
      let missing = g.stacks - ((sheet.statusGroups ?? []).find((x) => x.id === gid)?.stacks ?? 0);
      for (const d of others) {
        const took = d.groups?.[gid];
        if (missing <= 0 || !(took?.stacks < 0)) continue;
        const back = Math.min(missing, -took.stacks);
        missing -= back;
        d.groups[gid] = { ...took, stacks: took.stacks + back };
        if (!d.groups[gid].stacks) delete d.groups[gid];
      }
    }
  }

  // Takes a card's changes away from the sheets. `status` is what the card shows afterwards.
  async function revert(messageId, status = 'reverted') {
    const message = shared.chat.history().find((m) => m.id === messageId);
    const fx = store.get(messageId);
    if (!message || message.type !== 'effects' || !fx) throw new AppError('not_found', 'That card can no longer be reverted.');
    if (message.status !== 'applied') throw new AppError('already_reverted', 'That card has already been reverted.');
    // AP goes back only within the turn it was spent in: after its AP was filled again, it is left alone (server/fights.js).
    const deltas = Object.entries(fx.journal)
      .map(([id, delta]) => [id, delta.ap && fx.turns[id] !== apTurn(shared, Number(id)) ? { ...delta, ap: 0 } : delta])
      .filter(([, delta]) => !isEmpty(delta));
    // Check first, so a refusal leaves everyone as they were.
    for (const [id, delta] of deltas) revertDelta(await sheets.getSheet(db, Number(id)), delta);
    for (const [id, delta] of deltas) {
      const sheet = await sheets.updateSheet(db, Number(id), (s) => {
        forgetIn(id, delta, s, messageId);
        return revertDelta(s, delta);
      });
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
