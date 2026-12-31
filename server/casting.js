import * as sheets from './sheet.js';
import * as roster from './roster.js';
import * as rewind from './rewind.js';
import { AppError } from './errors.js';
import { line as chatLine } from './i18n.js';
import { T } from '../shared/localization.js';
import { listLocks, lockedError } from './locks.js';
import { manifestationsLocked } from '../shared/locks.js';
import { requireCanAct } from './statusGate.js';
import { fighting, oneAtATime } from './fights.js';
import { isOffTurn } from './reactions.js';
import { castBrokenBy, castCheck } from '../shared/manifest.js';
import { STATUS_NAMES } from '../shared/status-rules.js';

// Manifestations are cast over whole Turns (0.2.63, decided with the user; see the README, "Casting a Manifestation"):
//  - `manifest:cast` starts one on the character's own turn and takes all its AP; `sheet.cast` = { id, name, turns, done, short, ready }
//    remembers how far it is (shared/manifest.js);
//  - each later turn it needs takes the AP again at its start, and the turn after the last one finds it ready (startOfTurn in combat.js);
//  - it is released with `attack:roll` and `release: true` (attackHandlers.js), or lost at the end of that turn (endOfTurn);
//  - Dazed, Unconscious and whatever keeps a character from acting break it (normalizeSheet takes it off, `castBroken` tells the table);
//  - HP lost on the Head asks a Spirit Save as against Dazed (`focus` in saves.js).
// Outside a running fight there are no Turns: it is used at once, like an attack.

// Players see that a non-player character casts and for how many Turns, not what (the GM reads the name until it is released). A hidden
// creature's cast is only told to the GM.
export function createCastTalk({ db, shared }) {
  const post = (m, extra = {}) => shared.chat.send(shared.chat.add({ type: 'text', author: { role: 'gm', name: T('Manifestation') }, ...chatLine(m), ...extra }));
  const about = async (characterId) => {
    const c = await roster.getCharacter(db, characterId);
    return c && { ...c, unseen: c.type === 'npc' && !shared.visibleChars?.has(characterId) };
  };
  return {
    async starts(characterId, cast) {
      const c = await about(characterId);
      const named = { key: T('{name} begins to cast {manifestation} ({n} Turn(s)).'), params: { name: c.name, manifestation: cast.name, n: cast.turns } };
      if (c.type === 'pc') return post(named, { secret: ['manifestations'] });
      if (!c.unseen) post({ key: T('{name} begins to cast a Manifestation ({n} Turn(s)).'), params: { name: c.name, n: cast.turns } });
      return post(named, { gmOnly: true });
    },
    async stops(characterId) {
      const c = await about(characterId);
      post({ key: T('{name} stops casting the Manifestation.'), params: { name: c.name } }, c.unseen ? { gmOnly: true } : {});
    },
    // The cast is gone from the sheet: said when a status broke it.
    async broken(characterId, sheet) {
      const by = castBrokenBy(sheet.statuses);
      const c = by && (await about(characterId));
      if (c) post({ key: T('{name} is {status}: the Manifestation is broken.'), params: { name: c.name, status: { t: STATUS_NAMES[by] ?? 'Dazed', c: 'status' } } }, c.unseen ? { gmOnly: true } : {});
    },
  };
}

export function registerCastHandlers({ db, on, requireControl, emitSheet, shared, isGm, talk }) {
  const acting = oneAtATime(shared);

  // p: { characterId, manifestationId } -> { sheet }, or { now: true } when no fight is running (it is used at once, with `attack:roll`)
  on('manifest:cast', { needsIdentity: true }, acting(async (p) => {
    const c = await requireControl(p.characterId);
    const sheet = await sheets.getSheet(db, c.id);
    requireCanAct(c.name, sheet);
    const m = sheet.manifestations.find((x) => x.id === p.manifestationId);
    if (!m) throw new AppError('not_found', 'That Manifestation no longer exists.');
    if (!isGm() && manifestationsLocked(await listLocks(db))) throw lockedError();
    if (!fighting(shared, c.id)) return { now: true };
    if (isOffTurn(shared, c.id)) throw new AppError('not_your_turn', 'A Manifestation is started on your own turn.');
    const check = castCheck(sheet);
    if (!check.ok) throw new AppError('no_cast', check.error, check.params);
    return rewind.around(db, shared, { key: 'Manifestation of {name}', params: { name: c.name } }, async () => {
      const saved = await sheets.updateSheet(db, c.id, (s) => sheets.normalizeSheet({ ...s, ap: { ...s.ap, current: 0 }, cast: { id: m.id, name: m.name, turns: m.turns, done: 1, short: check.short, ready: false } }));
      emitSheet(c.id, saved);
      await talk.starts(c.id, saved.cast);
      return { sheet: saved };
    });
  }));

  // The caster gives it up; its AP stays spent.
  on('manifest:stop', { needsIdentity: true }, acting(async (p) => {
    const c = await requireControl(p.characterId);
    if (!(await sheets.getSheet(db, c.id)).cast) throw new AppError('bad_value', 'No Manifestation is being cast.');
    const saved = await sheets.updateSheet(db, c.id, (s) => sheets.normalizeSheet({ ...s, cast: null }));
    emitSheet(c.id, saved);
    await talk.stops(c.id);
    return { sheet: saved };
  }));
}

// A character's cast is over because its fight is (or it left it).
export async function dropCast(db, characterId, emitSheet) {
  if (!(await sheets.getSheet(db, characterId)).cast) return;
  emitSheet(characterId, await sheets.updateSheet(db, characterId, (s) => sheets.normalizeSheet({ ...s, cast: null })));
}

// How much of a change's HP loss landed on the Head.
export const headLoss = (before, after) => Math.max(0, Math.min(before.hp.current - after.hp.current, (after.body.damage?.head ?? 0) - (before.body.damage?.head ?? 0)));
