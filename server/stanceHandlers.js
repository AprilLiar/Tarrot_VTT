import * as stances from './stances.js';
import * as sheets from './sheet.js';
import * as battle from './battle.js';
import * as attack from './attack.js';
import * as library from './effectRuntime.js';
import * as roster from './roster.js';
import * as D from '../shared/rules-data.js';
import { visibleStances, resolveBand, BANDS, attackPart } from '../shared/stances.js';
import { canUseStance, fixedStanceTotal } from '../shared/races.js';
import { listLocks, lockedError } from './locks.js';
import { stancesLocked } from '../shared/locks.js';
import { buildRoll } from './rolls.js';
import { blankTune, rollGm, tuned } from './tune.js';
import { under } from './tape.js';
import { giveRestores } from './restore.js';
import { AppError } from './errors.js';
import { immuneRow } from './saves.js';
import { requireCanAct } from './statusGate.js';
import { isOffTurn } from './reactions.js';
import { releasing } from './stored.js';
import { healAfterDoom } from '../shared/status-rules.js';
import { T } from '../shared/localization.js';
import { autoDc } from '../shared/statuses.js';
import { applyResistance } from '../shared/damage.js';
import { takeDamage } from '../shared/hp.js';
import { effectiveResistances, hpOf } from '../shared/effects.js';
import { apCost, oneAtATime } from './fights.js';

// Socket events for Stances (see the Stances tab in the README).
//  - stance:list   { signs (the GM's vibe texts), stances }  the GM gets everything, a player only the Stances
//                  their character knows or has learned (and `usable` when learned).
//  - stance:save   (GM) { id } to change, or { sign, parentId } to add a variation, with `stance`
//  - stance:delete (GM) { id }     a variation and everything hanging from it
//  - stance:vibe   (GM) { sign, vibe }
//  - stance:act    { characterId, stanceId }  uses an action Stance (kind 'action'): pays its Cost, makes the Stance roll, and puts the
//                  band's statuses and Effects on the user and/or the selected targets; one chat card with Revert.
// After every change all clients get `stances:changed` and ask again.
export function registerStanceHandlers(ctx) {
  const { io, db, on, isGm, identity, requireControl, emitSheet, saves, retro, authorName, shared, rooms } = ctx;
  const acting = oneAtATime(shared);
  const changed = () => io.emit('stances:changed');

  on('stance:list', { needsIdentity: true }, async () => {
    const all = await stances.listAll(db);
    const vibes = await stances.listVibes(db);
    if (isGm()) return { vibes, stances: all };
    // What is locked is left out for players (the client draws a blurred picture in its place).
    const locks = await listLocks(db);
    return { vibes, stances: visibleStances(all, identity().characterId).filter((s) => !stancesLocked(locks, s.sign)) };
  });
  on('stance:save', { gmOnly: true }, async (p) => {
    const stance = await stances.saveStance(db, p);
    changed();
    return { stance };
  });
  on('stance:delete', { gmOnly: true }, async (p) => {
    await stances.deleteStance(db, p.id);
    changed();
  });
  on('stance:vibe', { gmOnly: true }, async (p) => {
    await stances.setVibe(db, p.sign, p.vibe);
    changed();
  });

  on('stance:act', { needsIdentity: true }, acting(async (p) => {
    const { characterId, stanceId } = p;
    const c = await requireControl(characterId);
    const stance = await stances.getStance(db, stanceId);
    if (!stance) throw new AppError('not_found', 'That Stance no longer exists.');
    if (stance.kind !== 'action') throw new AppError('bad_value', 'That Stance goes with an attack.');
    if (!isGm() && stancesLocked(await listLocks(db), stance.sign)) throw lockedError();
    const sheet = await sheets.getSheet(db, c.id);
    if (!canUseStance(stance, c.id, sheet)) throw new AppError('forbidden', 'That Stance is not learned by this character.');
    requireCanAct(c.name, sheet);
    const cost = stance.cost;
    // The release of a stored action Stance (server/stored.js): its AP was paid when it was stored (its other costs are paid now).
    const fromStore = releasing(sheet, 'stance', { ...p, fromStore: p.fromStore === true && sheet.stored?.request?.stanceId === stanceId });
    const price = fromStore ? 0 : apCost(shared, c.id, cost.ap);
    if (sheet.ap.current < price) throw new AppError('no_ap', 'Not enough AP: this action costs {cost} and you have {have}.', { cost: price, have: sheet.ap.current });

    // Targets are needed only when some band puts something on them.
    const rows = stance.table.filter((r) => !r.same).map((r) => r.effect);
    const needsTargets = rows.some((e) => e.statuses.length || e.effects.some((x) => x.to !== 'self') || e.inline.some((x) => x.to !== 'self'));
    // A Heal or Temp HP on the targets uses them when there are some (with none it goes to the user).
    const usesTargets = needsTargets || rows.some((e) => (e.restores ?? []).some((x) => x.to !== 'self'));
    const targets = [];
    if (usesTargets) {
      for (const id of await battle.effectiveTargets(db, shared, c.id, { asGm: isGm() })) {
        try {
          targets.push(await battle.getToken(db, id));
        } catch {
          // A token that has left the map is dropped.
        }
      }
      if (needsTargets && !targets.some((tk) => tk.ownerKind === 'character')) throw new AppError('no_target', 'Select at least one target first.');
    }

    const author = await authorName();
    // What the GM changes on the card (server/tune.js); after a Revert the same Stance rolls the same dice again.
    const state = { ...blankTune(), roll: null, ap: fromStore ? null : price };
    const replayKey = `stance:${stance.id}`;
    const seed = retro.useReplay(c.id, replayKey);
    // The whole use is made on a tape (server/retro.js): a Help Die added afterwards to its Stance roll (or to a Save it asked for)
    // takes it back and makes it again with the same dice, so the band and everything after it follow.
    const work = async (journal) => {
      const ap = state.ap ?? 0;
      const own = { name: c.name, rows: [] };
      const blocks = [own];
      const blockOf = (tk) => {
        let b = blocks.find((x) => x.tokenId === tk.id);
        if (!b) blocks.push((b = { name: tk.name, rows: [], tokenId: tk.id }));
        return b;
      };
      // Nothing can be done to a temporary NPC here: the table judges it.
      for (const tk of targets) if (tk.ownerKind !== 'character') blockOf(tk).rows.push({ key: '(temporary NPC: no sheet, judge by hand)' });
      // The Cost: AP, damage taken (through the user's resistances), statuses gained.
      const paid = await journal.update(db, c.id, (s) => {
        const next = structuredClone(s);
        next.ap.current = Math.max(0, next.ap.current - ap);
        if (fromStore) next.stored = null;
        if (ap) own.rows.push({ key: '{label} {n}.', params: { label: { t: 'AP spent', c: 'ap' }, n: { v: ap, c: 'ap' } } });
        if (cost.damage) {
          const res = cost.damage.kind === 'true' ? { damage: cost.damage.amount, heal: 0 } : applyResistance(effectiveResistances(next)[cost.damage.kind], cost.damage.amount);
          const before = next.hp.current;
          const out = takeDamage(hpOf(next), res.damage, healAfterDoom(next.statuses, res.heal));
          next.hp.current = out.current;
          next.hp.temp = out.temp;
          const kind = cost.damage.kind === 'true' ? 'True' : cost.damage.kind.charAt(0).toUpperCase() + cost.damage.kind.slice(1);
          own.rows.push({ key: '{label} {n} {kind} damage as a cost (HP {from} to {to}).', params: { label: { t: 'Takes', c: 'damage' }, n: { v: res.damage, c: 'damage' }, kind: { t: kind, c: 'damage' }, from: before, to: next.hp.current } });
        }
        for (const st of cost.statuses) {
          const info = D.STATUSES.find((x) => x.key === st.key);
          if (!info) continue;
          const immune = immuneRow(next, st.key);
          if (immune) {
            own.rows.push(immune);
            continue;
          }
          const have = next.statuses?.[st.key] ?? 0;
          next.statuses = { ...next.statuses, [st.key]: info.stackable ? have + st.stacks : 1 };
          own.rows.push({ key: '{label} {status} as a cost.', params: { label: { t: 'Gains', c: 'status' }, status: { t: info.name, c: 'status' } } });
        }
        return sheets.normalizeSheet(next);
      });
      emitSheet(c.id, paid, { kind: cost.damage?.kind });

      // The band and the Cost's Effects come from the same library.
      const cat = library.catalog(await library.listGlobal(db), sheet);
      // The Cost's Effects, put on the user.
      for (const r of cost.effects ?? []) {
        const def = cat.find((e) => e.id === r.id);
        if (def) own.rows.push(...(await library.giveEffect(db, journal, c.id, def, stance.name, emitSheet)).rows);
      }

      // The Stance roll picks the band; an Iarch reaches the last one without rolling (shared/races.js).
      const fixed = fixedStanceTotal(sheet);
      const posts = [];
      let total = fixed;
      if (fixed == null) {
        const rolled = under('stance', () => buildRoll(sheet, { kind: 'mastery', key: 'stances', stance: true }));
        rolled.title = T('Stance roll');
        state.roll = rolled;
        const roll = tuned(state, rolled);
        if (fromStore) roll.reactionKind = 'stored';
        else if (isOffTurn(shared, c.id)) roll.reactionKind = 'reaction';
        posts.push({ roll, post: () => shared.chat.add({ type: 'roll', author, characterId: c.id, characterName: c.name, roll, secret: ['stances'] }) });
        total = roll.total;
        await library.spendRollUses(db, c.id, rolled, emitSheet, journal);
      }
      const hit = resolveBand(stance.table, total);
      const band = hit.effect;
      const bandName = { t: BANDS[hit.band].label, c: 'num' };
      own.rows.push(fixed == null ? { key: 'Stance roll {total}: {band}.', params: { total: { v: total, c: 'num' }, band: bandName } } : { key: 'No Stance roll: always {band}.', params: { band: bandName } });

      // The band: Effects (each on the user or the targets), statuses on the targets and on the user, Unique Effects told.
      for (const r of band.effects) {
        const def = cat.find((e) => e.id === r.id);
        if (!def) continue;
        if (r.to === 'self') {
          own.rows.push(...(await library.giveEffect(db, journal, c.id, def, stance.name, emitSheet)).rows);
          continue;
        }
        for (const tk of targets) {
          if (tk.ownerKind !== 'character') continue;
          blockOf(tk).rows.push(...(await library.giveEffect(db, journal, tk.ownerId, def, stance.name, emitSheet, c.id)).rows);
        }
      }
      // Effects made in the band itself (the full Effect editor), each on the user or the targets.
      for (const g of band.inline) {
        if (g.to === 'self') {
          own.rows.push(...(await library.giveEffect(db, journal, c.id, g.def, stance.name, emitSheet)).rows);
          continue;
        }
        for (const tk of targets) {
          if (tk.ownerKind !== 'character') continue;
          blockOf(tk).rows.push(...(await library.giveEffect(db, journal, tk.ownerId, g.def, stance.name, emitSheet, c.id)).rows);
        }
      }
      // The band's attack numbers wait for the user's next attack this turn.
      const carry = attackPart(band);
      if (carry) {
        emitSheet(c.id, await journal.update(db, c.id, (s) => sheets.normalizeSheet({ ...s, nextAttack: { name: stance.name, effect: carry } })));
        own.rows.push({ key: 'Kept for the next attack this turn: {list}.', params: { list: { v: [carry.autoCrit && 'Automatic Critical Hit', carry.bonus && `Roll ${carry.bonus > 0 ? '+' : ''}${carry.bonus}`, carry.advantage && `Advantage ${carry.advantage}`, carry.range && `Range ${carry.range > 0 ? '+' : ''}${carry.range}`, carry.damage && `Damage ${carry.damage > 0 ? '+' : ''}${carry.damage}`, ...(carry.dice ?? []).map((d) => `${d.sign < 0 ? '-' : '+'}d${d.sides}`)].filter(Boolean).join(', '), c: 'effect' } } });
      }
      const rolls = [];
      const put = async (apply, who, block) => {
        const dc = apply.dc === 'auto' ? autoDc(sheet) : apply.dc;
        const out = await saves.begin(journal, { characterId: who.id, name: who.name, apply: { ...apply, by: c.id }, dc, source: stance.name });
        block.rows.push(...out.rows);
        for (const r of out.rolls) rolls.push({ ...r, characterId: who.id });
      };
      for (const st of band.selfStatuses) await put(st, { id: c.id, name: c.name }, own);
      for (const st of band.statuses) {
        for (const tk of targets) if (tk.ownerKind === 'character') await put(st, { id: tk.ownerId, name: tk.name }, blockOf(tk));
      }
      for (const r of rolls) posts.push({ roll: r.roll, post: () => shared.chat.add({ type: 'roll', author: { role: 'player', name: r.name }, characterId: r.characterId, characterName: r.name, roll: r.roll }) });
      // Heal and Temp HP (shared/restore.js): on the targets or the user.
      const chars = targets.filter((tk) => tk.ownerKind === 'character').map((tk) => ({ id: tk.ownerId, name: tk.name, tk }));
      const restored = await giveRestores(db, journal, { list: band.restores ?? [], user: { id: c.id, name: c.name }, targets: chars, emitSheet });
      for (const [rid, list] of restored.rows) {
        const w = chars.find((x) => x.id === rid);
        (w ? blockOf(w.tk) : own).rows.push(...list);
      }
      for (const r of restored.rolls) posts.push({ roll: r.roll, post: () => shared.chat.add({ type: 'roll', author, characterId: c.id, characterName: c.name, roll: r.roll, secret: ['stances'] }) });
      for (const u of band.unique) own.rows.push({ key: '{source}: {name}. {text}', params: { source: stance.name, name: u.name, text: u.text } });
      const name = (await roster.getCharacter(db, c.id)).name;
      return {
        band: hit.band,
        total: fixed == null ? total : null,
        rolls: posts,
        card: { kind: 'action', title: { key: '{name} uses {action}.', params: { name, action: { v: stance.name, c: 'effect' } } }, blocks, secret: ['stances'], secretTitle: { key: '{name} uses a Stance.', params: { name } } },
      };
    };
    const postRoll = (r) => {
      const m = r.post();
      shared.chat.send(m);
      return m;
    };
    const made = await retro.make(work, { postRoll, gm: rollGm(state, { title: { v: stance.name }, name: c.name }), who: c.id, key: replayKey, seed, spent: { characterId: c.id, stored: fromStore ? sheet.stored : null } });
    return { ok: true, band: made.result.band, total: made.result.total };
  }));
}
