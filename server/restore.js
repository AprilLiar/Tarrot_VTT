import * as sheets from './sheet.js';
import { spendRollUses } from './effectRuntime.js';
import { buildRoll } from './rolls.js';
import { under } from './tape.js';
import { tuned } from './tune.js';
import { gainTemp } from '../shared/hp.js';
import { healRoom } from '../shared/body.js';
import { healAfterDoom, healEndsBleeding } from '../shared/status-rules.js';
import { autoDc } from '../shared/statuses.js';
import { restoreAmount } from '../shared/restore.js';

// Gives Heal and Temp HP (shared/restore.js) as part of a card. `user` = { id, name } (who rolls a restore's roll, and who gets it
// "on the user"); `targets` = [{ id, name }] (characters; with none, a restore "on the targets" goes to the user). Every change goes in
// `journal`. Each roll is made on the tape (server/tape.js), so a redone card rolls it the same way.
// `state`: what the GM changed about the first roll (server/tune.js); it is told that roll.
// -> { rows: Map(characterId -> [row]), rolls: [{ roll, name, characterId }] }
export async function giveRestores(db, journal, { list, user, targets, emitSheet, state = null }) {
  const rows = new Map();
  const rolls = [];
  const push = (id, row) => rows.set(id, [...(rows.get(id) ?? []), row]);
  if (!list?.length) return { rows, rolls };
  const userSheet = await sheets.getSheet(db, user.id);
  for (const [i, r] of list.entries()) {
    let total = null;
    let dc = null;
    if (r.roll) {
      dc = r.dc === 'auto' ? autoDc(userSheet) : r.dc;
      let roll = under(`restore:${i}`, () => buildRoll(userSheet, { kind: r.roll.kind, key: r.roll.key, ...(r.roll.kind === 'weapon' ? { attack: 'weapon' } : {}) }));
      if (state && !rolls.length) {
        state.roll = roll;
        roll = tuned(state, roll);
      }
      roll.against = { label: 'DC', targets: [{ name: r.kind === 'heal' ? 'Heal' : 'Temp HP', value: dc }] };
      total = roll.total;
      rolls.push({ roll, name: user.name, characterId: user.id });
      await spendRollUses(db, user.id, roll, emitSheet, journal);
    }
    const amount = restoreAmount(r, total, dc);
    const who = r.to === 'self' || !targets.length ? [user] : targets;
    for (const w of who) {
      let row = null;
      const out = await journal.update(db, w.id, (s) => {
        const next = structuredClone(s);
        if (r.kind === 'heal') {
          // Up to the maximum (and into the HP max-HP wounds hold); the healed points then go to the healing popup.
          // Doomed X heals X less; any healing ends Bleeding (shared/status-rules.js).
          const gain = Math.max(0, Math.min(healAfterDoom(next.statuses, amount), healRoom(next)));
          next.hp.current += gain;
          healEndsBleeding(next, gain);
          row = { key: '{label} {n}.', params: { label: { t: 'Heals', c: 'heal' }, n: { v: gain, c: 'heal' } } };
        } else {
          const had = next.hp.temp ?? 0;
          next.hp.temp = gainTemp(had, amount);
          row = next.hp.temp > had
            ? { key: '{label}: {n}.', params: { label: { t: 'Temp HP', c: 'temp' }, n: { v: next.hp.temp, c: 'temp' } } }
            : { key: '{label}: already {have}, the new {n} does not stack.', params: { label: { t: 'Temp HP', c: 'temp' }, have: { v: had, c: 'temp' }, n: amount } };
        }
        return sheets.normalizeSheet(next);
      });
      emitSheet(w.id, out);
      if (r.roll) {
        push(w.id, { key: '{label}: {total} vs DC {dc}.', params: { label: { t: r.kind === 'heal' ? 'Heal' : 'Temp HP', c: r.kind === 'heal' ? 'heal' : 'temp' }, total: { v: total, c: 'num' }, dc: { v: dc, c: 'num' } } });
      }
      push(w.id, row);
    }
  }
  return { rows, rolls };
}
