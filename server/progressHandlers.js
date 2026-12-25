import { AppError } from './errors.js';
import * as progress from './progress.js';
import { progressView } from '../shared/progress.js';

// Socket events of Progress (see the README, "Progress"). Only player characters have it; only the GM changes it.
//  - progress:get { characterId }                                    the GM: every bar; the player: the ones with points
//  - progress:grant { characterId, gains: [{ key, points }] }        points to several values at once
//  - progress:edit { characterId, key, points?, size?, step? }       a bar by hand (points that fill it raise the number)
//  - progress:custom_save { characterId, id?, name?, description?, size?, points? } / progress:custom_delete { characterId, id }
//  Sent: progress:updated { characterId, bars, custom } and, after points or a raised number, progress:notice { characterId, character, given, raised, filled }.
export function registerProgressHandlers({ io, db, on, isGm, requireControl, emitSheet, shared, rooms }) {
  const { GM_ROOM, charRoom } = rooms;

  async function requirePc(characterId) {
    const c = await requireControl(characterId);
    if (c.type !== 'pc') throw new AppError('pc_only', 'Only player characters have Progress.');
    return c;
  }
  function changed(characterId, data) {
    io.to(GM_ROOM).emit('progress:updated', { characterId, ...progressView(data, { gm: true }) });
    io.to(charRoom(characterId)).except(GM_ROOM).emit('progress:updated', { characterId, ...progressView(data, { gm: false }) });
  }

  // What a change of points did: the bars, the raised numbers (on the sheet too) and the notice to the player and the GM.
  async function applied(c, out) {
    progress.raiseInRewind(shared, c.id, out.raised);
    changed(c.id, out.progress);
    if (out.raised.length) await emitSheet(c.id, out.sheet);
    if (!out.given.length && !out.raised.length && !out.filled.length) return;
    io.to(GM_ROOM).to(charRoom(c.id)).emit('progress:notice', { characterId: c.id, character: c.name, given: out.given, raised: out.raised.map(({ name, value }) => ({ name, value })), filled: out.filled });
  }

  on('progress:get', { needsIdentity: true }, async ({ characterId }) => {
    const c = await requirePc(characterId);
    return progressView(await progress.getProgress(db, c.id), { gm: isGm() });
  });
  on('progress:grant', { gmOnly: true }, async ({ characterId, gains }) => {
    const c = await requirePc(characterId);
    await applied(c, await progress.grant(db, c.id, gains));
  });
  on('progress:edit', { gmOnly: true }, async (p) => {
    const c = await requirePc(p.characterId);
    await applied(c, await progress.editBar(db, c.id, p));
  });
  on('progress:custom_save', { gmOnly: true }, async (p) => {
    const c = await requirePc(p.characterId);
    await applied(c, await progress.saveCustom(db, c.id, p));
  });
  on('progress:custom_delete', { gmOnly: true }, async (p) => {
    const c = await requirePc(p.characterId);
    changed(c.id, (await progress.deleteCustom(db, c.id, p.id)).progress);
  });
}
