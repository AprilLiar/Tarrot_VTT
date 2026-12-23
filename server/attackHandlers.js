import * as attack from './attack.js';
import * as battle from './battle.js';
import * as sheets from './sheet.js';
import * as scenes from './scenes.js';
import * as arcane from './arcane.js';
import { helpDiceFor, spendHelp } from './help.js';
import * as stances from './stances.js';
import { listLocks, lockedError } from './locks.js';
import { magicLocked, stancesLocked, manifestationsLocked } from '../shared/locks.js';
import * as D from '../shared/rules-data.js';
import { buildRoll, adjustLevels } from './rolls.js';
import { createJournal } from './journal.js';
import { onTape, under } from './tape.js';
import { normalizeApply } from '../shared/statuses.js';
import { planAttack, enhancementCatalog, tokenDistance } from '../shared/arcane.js';
import { HELP_SIDES } from '../shared/help.js';
import { RESTORE_KINDS, RESTORE_LABELS, normalizeRestore } from '../shared/restore.js';
import { giveRestores } from './restore.js';
import { DAMAGE_KINDS } from '../shared/damage.js';
import { MAX_MANUAL_LEVELS } from '../shared/roll-plan.js';
import { resolveBand, BANDS, blankEffect } from '../shared/stances.js';
import { canUseStance, fixedStanceTotal } from '../shared/races.js';
import { sharedAgainst, combatMods } from '../shared/effects.js';
import { meleeMatters } from '../shared/status-effects.js';
import { activeStatuses, flanks, incapacitatedBy } from '../shared/status-rules.js';
import * as roster from './roster.js';
import { isOffTurn } from './reactions.js';
import { clearStored, releasing } from './stored.js';
import * as effectRuntime from './effectRuntime.js';
import * as rewind from './rewind.js';
import { AppError } from './errors.js';
import { requireCanAct } from './statusGate.js';
import { line as chatLine } from './i18n.js';
import { T } from '../shared/localization.js';
import { PARTS, randomPart, armorOn, partArmor, handWoundMods } from '../shared/body.js';

// Socket events for attacks. See server/attack.js for the flow.
//  - attack:roll   (the GM, or a player for their own PC)  rolls the weapon and Enhancements drafted in
//                  the Arcane tab, posts it in the chat and sends a pending attack to the GM's confirm card.
//  - attack:list / attack:targets / attack:apply / attack:cancel   (GM only)
export function registerAttackHandlers(ctx) {
  const { io, db, on, requireControl, emitSheet, effects: cards, saves, retro, authorName, shared, isGm, rooms, fx, reactions } = ctx;
  const { GM_ROOM, CHAT_ROOM } = rooms;
  const pending = shared.attacks;

  // What an attack used that the GM can hide from the players' chat (shared/locks.js redactMessage).
  const secretOf = (entry) => [...(entry.spells?.length ? ['spells'] : []), ...(entry.stance ? ['stances'] : []), ...(entry.manifestations?.length ? ['manifestations'] : [])];
  const tag = (secret) => (secret?.length ? { secret } : {});
  const say = (m, secret = null) => {
    const message = shared.chat.add({ type: 'text', author: { role: 'gm', name: T('Combat') }, ...chatLine(m), ...tag(secret) });
    shared.chat.send(message);
    return message;
  };
  // Changes a chat message already posted (a roll a Help Die changed afterwards) and tells everyone.
  const update = (id, patch) => {
    const m = shared.chat.update(id, patch);
    if (m) shared.chat.send(m, 'chat:updated');
  };
  // A roll made for the attacker as part of applying (a spell's durability check), as a roll card.
  const postRoll = ({ roll, name, characterId }) => {
    const message = shared.chat.add({ type: 'roll', author: { role: 'player', name }, characterId, characterName: name, roll, secret: ['spells'] });
    shared.chat.send(message);
    return message;
  };

  // ---- Help Dice added afterwards (server/retro.js) ----------------------------------------------------------------------------
  // The applied attacks that can be redone, by the attack they come from: { entry, clean, chain }.
  const applied = (shared.appliedAttacks ??= new Map());
  const waitingFor = (origin) => [...pending.values()].find((e) => (e.origin ?? e.id) === origin) ?? null;
  // The attack `origin` is now `fields` (its roll, and with a new Stance band its parts): a waiting attack's confirm card shows it, an
  // applied one is redone as if it had been so from the start (keeping what the GM changed on the card).
  async function follow(origin, fields) {
    const waiting = waitingFor(origin);
    if (waiting) {
      const delta = fields.roll.total - waiting.roll.total;
      Object.assign(waiting, fields);
      if (waiting.total != null) waiting.total += delta;
      io.to(GM_ROOM).emit('attack:pending', waiting);
      return;
    }
    const st = applied.get(origin);
    if (!st || !retro.standing(st.chain)) return;
    const { entry, clean } = st;
    clean.total += fields.roll.total - entry.roll.total;
    if (fields.base != null) clean.base = Math.max(0, clean.base + fields.base - entry.base);
    // Statuses the new band added or took away; the GM's own changes to the list stay.
    if (fields.statuses) {
      const had = new Set(entry.statuses.map((x) => x.key));
      const has = new Set(fields.statuses.map((x) => x.key));
      clean.statuses = [
        ...clean.statuses.filter((x) => !had.has(x.key) || has.has(x.key)),
        ...fields.statuses.filter((x) => !had.has(x.key)).map((x) => ({ ...normalizeApply(x), name: D.STATUSES.find((d) => d.key === x.key).name, stackable: D.STATUSES.find((d) => d.key === x.key).stackable })),
      ];
    }
    Object.assign(entry, fields);
    await retro.redo(st.chain);
  }
  // A Help Die on a roll that is not rolled again (the GM's Advantage roll, an Improvised Action): only its total goes up.
  async function bump(origin, message, term) {
    const roll = { ...message.roll, terms: [...message.roll.terms, term], total: message.roll.total + term.value };
    update(message.id, { roll });
    await follow(origin, { roll });
  }
  // What the targets' Effects add to the one attack roll (only what every target shares), and the spending of Uses afterwards.
  const NONE = { levels: [], terms: [], used: [] };
  const againstOf = (infos) => sharedAgainst(infos.map((t) => ({ name: t.name, mods: t.against ?? NONE })));
  async function spendAfterRoll(attackerId, roll, infos, against) {
    await effectRuntime.spendRollUses(db, attackerId, roll, emitSheet);
    for (const [i, ids] of Object.entries(against.used)) {
      const t = infos[Number(i)];
      if (t?.ownerKind === 'character') await effectRuntime.spendUses(db, null, t.ownerId, ids, emitSheet);
    }
    // Applies Once: the targets' Effects that last for one attack end with this one.
    for (const t of infos) if (t?.ownerKind === 'character') await effectRuntime.endOnceEffects(db, t.ownerId, attackerId, emitSheet);
  }
  // The Effects an attack puts on somebody, resolved against the library (global and the attacker's own): [{ def, to }].
  async function grantsOf(sheet, refs) {
    const cat = effectRuntime.catalog(await effectRuntime.listGlobal(db), sheet);
    return refs.map((r) => ({ def: cat.find((e) => e.id === r.id), to: r.to })).filter((g) => g.def);
  }
  // The targets with the part each attack lands on: a called shot (only with one target that has a body) on the part picked, every other
  // target on a weighted random part. -> { infos, hits, generic }
  // `melee` (true, false or null): what the attack is, for a target's Prone.
  async function aimAt(ids, called, melee = null) {
    const infos = [];
    const hits = [];
    const oneBody = ids.length === 1;
    for (const id of ids) {
      try {
        const token = await battle.getToken(db, id);
        const body = token.ownerKind === 'character';
        const isCalled = body && oneBody && PARTS.includes(called?.part);
        const part = body ? (isCalled ? called.part : randomPart()) : null;
        infos.push(await attack.targetInfo(db, id, part, { melee }));
        hits.push({ tokenId: id, part, called: isCalled });
      } catch {
        // A token that has left the map is dropped.
      }
    }
    return { infos, hits, generic: !hits.some((h) => h.called) };
  }
  // Statuses that count against the one who put them on (shared/statuses.js `by`): Charmed refuses an attack on the charmer;
  // Taunted gives Disadvantage on attacks against anyone else; Frightened and Intimidated on attacks against their source.
  // -> the Disadvantage levels for buildRoll.
  function sourcedLevels(c, sheet, infos) {
    const levels = [];
    const groupsOf = (key) => (sheet.statusGroups ?? []).filter((g) => g.key === key && Number.isInteger(g.by));
    const targetIds = infos.map((t) => (t.ownerKind === 'character' ? t.ownerId : null));
    const charmer = groupsOf('charmed').find((g) => targetIds.includes(g.by));
    if (charmer) throw new AppError('charmed', '{name} is Charmed and cannot attack the one who charmed them.', { name: c.name });
    const taunts = groupsOf('taunted').map((g) => g.by);
    if (taunts.length && targetIds.some((id) => !taunts.includes(id))) levels.push({ label: T('Taunted'), levels: -1 });
    // Terrified counts like Frightened on attacks (0.2.37, decided).
    const LABELS = { frightened: T('Frightened'), intimidated: T('Intimidated'), terrified: T('Terrified') };
    for (const key of ['frightened', 'intimidated', 'terrified']) {
      if (groupsOf(key).some((g) => targetIds.includes(g.by))) levels.push({ label: LABELS[key], levels: -1 });
    }
    return levels;
  }
  // Flanking on a melee attack (0.2.37, decided: PCs against NPCs; shared/status-rules.js `flanks`): against a flanked Deafened
  // target the attacker has Advantage, and an Unheard (or Hidden) attacker has Advantage against a flanked target. With several targets
  // it counts only when it holds for every one of them.
  async function flankLevels(c, sheet, infos) {
    const sceneId = await scenes.getActiveSceneId(db);
    if (sceneId == null || !infos.length) return [];
    const tokens = await battle.listTokens(db, sceneId, { forGm: true });
    const me = tokens.find((tk) => tk.ownerKind === 'character' && tk.ownerId === c.id);
    if (!me) return [];
    const scene = await scenes.getScene(db, sceneId);
    const dist = (a, b) => tokenDistance(a, b, !scene.showGrid);
    const sideOf = async (tk) => (tk.ownerKind === 'character' ? ((await roster.getCharacter(db, tk.ownerId))?.type ?? 'npc') : 'npc');
    const mySide = c.type ?? (await sideOf(me));
    const allies = [];
    for (const tk of tokens) {
      if (tk.id === me.id || (await sideOf(tk)) !== mySide) continue;
      // An ally that cannot act does not flank.
      if (tk.ownerKind === 'character' && incapacitatedBy((await sheets.getSheet(db, tk.ownerId)).statuses)) continue;
      allies.push(tk);
    }
    const flanked = infos.every((t) => {
      const target = tokens.find((tk) => tk.id === t.tokenId);
      return target && flanks(me, target, allies.filter((a) => a.id !== target.id), dist);
    });
    if (!flanked) return [];
    const out = [];
    if (infos.every((t) => activeStatuses(t.statuses).deafened)) out.push({ label: T('Flanked and Deafened'), levels: 1 });
    const mine = activeStatuses(sheet.statuses);
    if (mine.unheard || mine.hidden) out.push({ label: T('Unheard while flanking'), levels: 1 });
    return out;
  }
  // A called shot (a part picked in the popup) has -2 to hit; a generic attack (a random part) has nothing (0.2.31, decided).
  const CALLED = { label: T('Called shot'), value: -2 };

  const get = (id) => {
    const p = pending.get(id);
    if (!p) throw new AppError('not_found', 'That attack is no longer waiting.');
    return p;
  };

  // ---- Enhancements everyone can use (made by the GM) -------------------------------------------

  const sendGlobals = async () => io.emit('arcane:enhancements', { enhancements: await arcane.listGlobal(db) });
  on('arcane:enhancements', { needsIdentity: true }, async () => ({ enhancements: await arcane.listGlobal(db) }));
  on('arcane:enhancement:save', { gmOnly: true }, async (p) => {
    const saved = await arcane.saveGlobal(db, p.id ?? null, p.enhancement);
    await sendGlobals();
    return { enhancement: saved };
  });
  on('arcane:enhancement:delete', { gmOnly: true }, async (p) => {
    await arcane.deleteGlobal(db, p.id);
    await sendGlobals();
  });

  // ---- The attack drafted in the Arcane tab ----------------------------------------------------------
  // p: { characterId, weapon, enhancements: [{ id, count }], advantage, modifier, confirmRange }
  // Rolls it, posts the roll in the chat and sends a pending attack to the GM's confirm card. When a
  // target is out of range the first call only answers { needsConfirm } (the range is a suggestion).
  on('attack:roll', { needsIdentity: true }, async (p) => {
    const c = await requireControl(p.characterId);
    const sheet = await sheets.getSheet(db, c.id);
    requireCanAct(c.name, sheet);
    // The release of a stored attack (server/stored.js): its AP was paid when it was stored.
    const fromStore = releasing(sheet, 'attack', p);
    const catalog = enhancementCatalog(await arcane.listGlobal(db), sheet);
    const choice = { weapon: p.weapon, enhancements: p.enhancements };
    // A Stance must be learned by this character (a base Stance too); its Cost is part of the attack from the start.
    const stance = p.stance == null ? null : await stances.getStance(db, p.stance);
    // What an action Stance left for this attack (its band's attack numbers), used up by it.
    const carry = sheet.nextAttack ? [{ name: sheet.nextAttack.name, effect: { ...blankEffect(), ...sheet.nextAttack.effect } }] : [];
    let plan = planAttack(sheet, catalog, choice, [...(stance ? [{ name: stance.name, effect: blankEffect(), cost: stance.cost }] : []), ...carry]);
    if (!plan.ok) throw new AppError('bad_value', plan.error, plan.params);
    // A player cannot use what the GM has locked (Magic, a Zodiac's Stances, Manifestations).
    const locks = isGm() ? [] : await listLocks(db);
    if ((plan.spellIds.length && magicLocked(locks)) || (plan.manifestationIds.length && manifestationsLocked(locks))) throw lockedError();
    if (!fromStore && sheet.ap.current < plan.ap) throw new AppError('no_ap', 'Not enough AP: this attack costs {cost} and you have {have}.', { cost: plan.ap, have: sheet.ap.current });
    const picked = await battle.effectiveTargets(db, shared, c.id, { asGm: isGm() });
    if (!picked.length) throw new AppError('no_target', 'Select at least one target first.');
    // Where it lands: `p.calledShot` ({ part }) is the part picked in the popup (one target only); anything else is a generic attack.
    // Melee or ranged, for a target's Prone and the melee Critical Hit on the helpless (decided): a Range of 1 is melee, a longer one
    // ranged; an Unarmed Attack with no Range is melee; any other weapon with no Range asks the attacker (`p.melee`) when a target is
    // Prone, Paralyzed or Unconscious.
    const melee = plan.range != null ? plan.range <= 1 : plan.weapon.unarmed ? true : typeof p.melee === 'boolean' ? p.melee : null;
    const { infos, hits, generic } = await aimAt(picked, p.calledShot, melee);
    if (!infos.length) throw new AppError('no_target', 'Select at least one target first.');
    if (melee == null && infos.some((t) => meleeMatters(t.statuses))) return { needsMelee: true };
    const sourceLevels = [...sourcedLevels(c, sheet, infos), ...(melee ? await flankLevels(c, sheet, infos) : [])];
    // An Opportunity Attack (p.reaction: the offer it answers; server/reactions.js): a Disengaged target gives it Disadvantage.
    const offer = reactions?.forAttack(p.reaction ?? null, c.id) ?? null;
    if (offer?.disengage) sourceLevels.push({ label: T('Disengage'), levels: -1 });

    if (stance && stancesLocked(locks, stance.sign)) throw lockedError();
    if (stance && !canUseStance(stance, c.id, sheet)) throw new AppError('forbidden', 'That Stance is not learned by this character.');
    if (stance && stance.kind === 'action') throw new AppError('bad_value', 'That Stance is an action on its own, not part of an attack.');

    // Where the attacker stands, and how far each target is (the range is only a suggestion).
    const sceneId = await scenes.getActiveSceneId(db);
    const token = sceneId == null ? null : await battle.tokenForCharacter(db, sceneId, c.id);
    if (token && plan.range != null && p.confirmRange !== true) {
      const far = [];
      const gridOff = !(await scenes.getScene(db, sceneId)).showGrid; // no squares: the straight line between the tokens
      for (const t of infos) {
        const d = tokenDistance(token, await battle.getToken(db, t.tokenId), gridOff);
        if (d > plan.range) far.push({ name: t.name, distance: d });
      }
      if (far.length) return { needsConfirm: { range: plan.range, targets: far } };
    }

    // The dice: the Stance roll (its band adds to the attack; the range check above ignores what the band adds to the range) and the
    // attack roll, from the sheet as it was. They run on a tape (server/tape.js) so that a Help Die added to either afterwards rolls
    // them again with the same dice and the band, the roll and the attack follow.
    const against = againstOf(infos);
    const basePlan = plan;
    const rollParts = () => {
      let made = basePlan;
      let stanceEntry = null;
      let stanceRoll = null;
      if (stance) {
        // An Iarch reaches the last band without rolling (shared/races.js).
        const fixed = fixedStanceTotal(sheet);
        if (fixed == null) {
          stanceRoll = under('stance', () => buildRoll(sheet, { kind: 'mastery', key: 'stances' }));
          stanceRoll.title = T('Stance roll');
        }
        const hit = resolveBand(stance.table, fixed ?? stanceRoll.total);
        made = planAttack(sheet, catalog, choice, [{ name: stance.name, effect: hit.effect, cost: stance.cost }, ...carry]);
        if (!made.ok) throw new AppError('bad_value', made.error, made.params);
        stanceEntry = { name: stance.name, band: BANDS[hit.band].label, total: stanceRoll?.total ?? null };
      }
      // Basic weapons roll the Prime stat; a spell rolls the Magic Mastery. A called shot has -2; wounds on the hand holding the
      // weapon weigh on it.
      const h = made.weapon.itemId ? handWoundMods(sheet, made.weapon.itemId) : { terms: [], levels: [] };
      const roll = under('attack', () =>
        buildRoll(sheet, {
          kind: made.weapon.mastery ? 'mastery' : 'weapon',
          key: made.weapon.mastery ?? 'prime',
          attack: made.weapon.mastery ?? 'weapon',
          against,
          advantage: Math.max(-MAX_MANUAL_LEVELS, Math.min(MAX_MANUAL_LEVELS, (p.advantage ?? 0) + made.advantage)),
          modifier: p.modifier ?? 0,
          bonuses: [...made.bonuses, ...h.terms, ...(generic ? [] : [CALLED])],
          levels: [...h.levels, ...made.levels, ...sourceLevels],
          dice: [...made.dice, ...helpDiceFor(sheet, p.help)],
        }),
      );
      if (made.weapon.mastery) roll.title = `${D.MASTERY_LABELS[made.weapon.mastery]} attack`;
      // Made outside its own turn in combat: a Reaction (an Opportunity Attack when it answers an offer).
      if (fromStore) roll.reactionKind = 'stored';
      else if (offer) roll.reactionKind = 'opportunity';
      else if (isOffTurn(shared, c.id)) roll.reactionKind = 'reaction';
      // The number to beat, shown big next to the total on the roll card.
      roll.against = {
        label: `${made.defence === 'physical' ? 'Physical' : 'Mental'} Defence`,
        targets: infos.map((t) => ({ name: t.name, value: t.defence[made.defence] })),
      };
      return { plan: made, stanceEntry, stanceRoll, roll };
    };
    const dice = await onTape(null, async () => rollParts());
    plan = dice.result.plan;
    const { stanceEntry, stanceRoll, roll } = dice.result;
    await spendHelp(db, c.id, p.help, emitSheet);
    if (carry.length) emitSheet(c.id, await sheets.updateSheet(db, c.id, (s) => sheets.normalizeSheet({ ...s, nextAttack: null })));
    await spendAfterRoll(c.id, roll, infos, against);
    // The attacker's own Effects: flat damage and the Critical Hit threshold.
    const mine = combatMods(sheet);
    // What the attack is, from its plan (worked out again when a Help Die changes the Stance band).
    const fromPlan = async (made, stEntry, r) => ({
      weaponName: made.weapon.name,
      enhancements: made.chosen.map((e) => ({ name: e.name, count: e.count })),
      ap: fromStore ? 0 : made.ap,
      spells: made.spellIds,
      manifestations: made.manifestationIds ?? [],
      stance: stEntry,
      base: Math.max(0, made.base + mine.damageDealt),
      effectGrants: [...(await grantsOf(sheet, made.effectRefs)), ...made.inline.filter((g) => g.def)],
      kind: made.kind,
      statuses: made.statuses,
      unique: made.unique,
      restores: made.restores ?? [],
      costs: {
        damage: made.costs.damage,
        statuses: made.costs.statuses,
        items: made.costs.items.map((i) => ({ ...i, name: sheet.items.find((x) => x.id === i.itemId)?.name ?? '' })),
      },
      defenceKind: made.defence,
      roll: r,
    });

    const attackId = shared.nextAttackId = (shared.nextAttackId ?? 0) + 1;
    const entry = {
      id: attackId,
      origin: attackId, // the attack this one comes from (kept through an Edit), for Help Dice added afterwards
      ts: Date.now(),
      characterId: c.id,
      characterName: c.name,
      attackerTokenId: token?.id ?? null,
      critThreshold: Math.max(2, 20 + mine.crit),
      melee,
      ...(await fromPlan(plan, stanceEntry, roll)),
      targets: infos.map((t) => t.tokenId),
      hits,
      generic,
    };
    pending.set(attackId, entry);
    while (pending.size > attack.MAX_PENDING) pending.delete(pending.keys().next().value);

    const author = await authorName();
    for (const n of against.notes) say({ key: '{effect} on {name} is not added to the roll: the targets differ. Use Edit on the card if it should count.', params: { effect: { t: n.label, c: 'effect' }, name: n.name } });
    let stanceCard = null;
    let stanceLine = null;
    const stanceLineOf = (st) =>
      st.total == null
        ? { key: '{name} uses the {stance} Stance: always band {band}, no roll.', params: { name: c.name, stance: stance.name, band: { t: st.band } } }
        : { key: '{name} uses the {stance} Stance: rolled {total}, band {band}.', params: { name: c.name, stance: stance.name, total: st.total, band: { t: st.band } } };
    if (stanceRoll) {
      stanceCard = shared.chat.add({ type: 'roll', author, characterId: c.id, characterName: c.name, roll: stanceRoll, secret: ['stances'] });
      shared.chat.send(stanceCard);
    }
    if (stanceEntry) stanceLine = say(stanceLineOf(stanceEntry), ['stances']);
    const message = shared.chat.add({ type: 'roll', author, characterId: c.id, characterName: c.name, roll, ...tag(secretOf(entry)) });
    shared.chat.send(message);
    io.to(GM_ROOM).emit('attack:pending', entry);
    // The attack answers the Opportunity Attack offer: the move waiting for it may go on once everyone answered.
    if (offer) reactions.answer(offer.id, c.id);
    if (fromStore) await clearStored(db, c.id, emitSheet);

    // A Help Die added afterwards to the attack roll or the Stance roll: both are rolled again on the tape (the same dice, the die
    // added), the band and the attack are worked out again, and the attack follows (waiting, or redone when applied).
    const tape = dice.tape;
    const again = async (key, term) => {
      // Once the GM has given the roll Advantage, that roll is the attack's: the die is added to it.
      const now = waitingFor(attackId) ?? applied.get(attackId)?.entry;
      if (now?.adjusted) return bump(attackId, shared.chat.history().find((m) => m.id === now.rollMessage) ?? message, term);
      tape.extra[key] = [...(tape.extra[key] ?? []), term];
      const next = await onTape(tape, async () => rollParts());
      Object.assign(tape, next.tape);
      const r = next.result;
      update(message.id, { roll: r.roll });
      if (stanceCard) update(stanceCard.id, { roll: r.stanceRoll });
      if (stanceLine) update(stanceLine.id, chatLine(stanceLineOf(r.stanceEntry)));
      await follow(attackId, await fromPlan(r.plan, r.stanceEntry, r.roll));
    };
    retro.link(message.id, (term) => again(roll.tapeKey, term));
    if (stanceCard) retro.link(stanceCard.id, (term) => again(stanceRoll.tapeKey, term));
    return { attackId, message };
  });

  // ---- Improvised Action (GM only, one time, stored nowhere) ----------------------------------------------
  // p: { characterId, ap: 1|2, roll: 'weapon'|'magic'|'stances'|'manifestation',
  //      defence: 'physical'|'mental', help?: [indices], effects: { damage?: { amount, kind }, help?: { sides },
  //      status?: { key, stacks }, temp?: { value } } }
  // Any combination of the four effects. Damage and Status need a roll (the picked Combat roll against the Defence,
  // then the usual confirm card); a Help Die and Temp HP alone are given at once. Everything goes to the selected
  // targets, and with none selected to the acting character.
  const intIn = (v, min, max, what) => {
    if (!Number.isInteger(v) || v < min || v > max) throw new AppError('bad_value', '{what} must be a whole number from {min} to {max}.', { what: { t: what }, min, max });
    return v;
  };
  on('spontaneous:do', { needsIdentity: true }, async (p) => {
    const c = await requireControl(p.characterId);
    if (p.ap !== 1 && p.ap !== 2) throw new AppError('bad_value', 'An Improvised Action costs 1 or 2 AP.');
    const fx = p.effects && typeof p.effects === 'object' ? p.effects : {};
    const effects = {};
    if (fx.damage) {
      if (!DAMAGE_KINDS.includes(fx.damage.kind)) throw new AppError('bad_value', 'Choose a damage type.');
      effects.damage = { amount: intIn(fx.damage.amount, 0, 999, 'Damage'), kind: fx.damage.kind };
    }
    if (fx.help) {
      if (!HELP_SIDES.includes(fx.help.sides)) throw new AppError('bad_value', 'Choose a die from d4 to d12.');
      effects.help = { sides: fx.help.sides };
    }
    if (fx.status) {
      const apply = normalizeApply(fx.status);
      if (!apply) throw new AppError('bad_value', 'Unknown status.');
      if (D.STATUSES.find((x) => x.key === apply.key).stackable) intIn(fx.status.stacks, 1, 10, 'Status stacks');
      effects.status = apply;
    }
    // Heal and Temp HP (shared/restore.js): a fixed amount, or a roll against a DC; on the targets or on the user. An old Temp HP
    // ({ value }) is a fixed amount on the targets.
    const restores = [];
    for (const kind of RESTORE_KINDS) {
      if (!fx[kind]) continue;
      const r = normalizeRestore({ kind, ...fx[kind], pass: fx[kind].pass ?? fx[kind].value });
      if (!r) throw new AppError('bad_value', 'Set how much {what} gives.', { what: { t: RESTORE_LABELS[kind] } });
      restores.push(r);
    }
    if (restores.length) effects.restores = restores;
    if (fx.effect) effects.effect = { id: String(fx.effect.id), to: fx.effect.to === 'self' ? 'self' : 'target' };
    if (!Object.keys(effects).length) throw new AppError('bad_value', 'Choose at least one effect.');
    const needsRoll = !!(effects.damage || effects.status);
    if (needsRoll && p.defence !== 'physical' && p.defence !== 'mental') throw new AppError('bad_value', 'Choose Physical or Mental Defence.');
    if (needsRoll && !['weapon', 'magic', 'stances', 'manifestation'].includes(p.roll)) throw new AppError('bad_value', 'Choose the roll to make.');

    const sheet = await sheets.getSheet(db, c.id);
    requireCanAct(c.name, sheet);
    const fromStore = releasing(sheet, 'improvised', p); // a stored Improvised Action was paid when stored
    const apCost = fromStore ? 0 : p.ap;
    if (sheet.ap.current < apCost) throw new AppError('no_ap', 'Not enough AP: this attack costs {cost} and you have {have}.', { cost: apCost, have: sheet.ap.current });

    // Who it is aimed at.
    const picked = await battle.effectiveTargets(db, shared, c.id, { asGm: isGm() });
    const sceneId = await scenes.getActiveSceneId(db);
    const ownToken = sceneId == null ? null : await battle.tokenForCharacter(db, sceneId, c.id);
    // An Improvised Action is always a generic attack (no popup): each target is hit on a weighted random part.
    // Melee or ranged (an Improvised Action has no weapon): asked of the attacker when a target is Prone, Paralyzed or Unconscious.
    const melee = needsRoll && typeof p.melee === 'boolean' ? p.melee : null;
    const aimed = await aimAt(picked.length ? picked : ownToken ? [ownToken.id] : [], null, melee);
    const infos = aimed.infos;
    if (picked.length && !infos.length) throw new AppError('no_target', 'Select at least one target first.');
    if (needsRoll && melee == null && picked.length && infos.some((t) => meleeMatters(t.statuses))) return { needsMelee: true };

    const title = T('Improvised Action');
    if (!needsRoll) {
      // Instant: a Help Die, Heal, Temp HP and an Effect, with no attack roll (a Heal or Temp HP may roll for its amount). Made on a tape
      // so a Help Die added afterwards to such a roll redoes the card (server/retro.js).
      const chars = [];
      for (const t of infos) {
        const token = await battle.getToken(db, t.tokenId);
        if (token.ownerKind === 'character') chars.push({ id: token.ownerId, name: token.name, hidden: token.hidden, tokenId: t.tokenId });
      }
      const work = async (journal) => {
        const blocks = [];
        const blockOf = (w) => {
          let b = blocks.find((x) => x.id === w.id);
          if (!b) blocks.push((b = { id: w.id, name: w.name, hidden: !!w.hidden, rows: [] }));
          return b;
        };
        if (effects.help) {
          for (const w of chars.length ? chars : [{ id: c.id, name: c.name }]) blockOf(w).rows.push(...(await attack.grantBenefits(db, journal, w.id, w.name, { help: effects.help }, emitSheet)));
        }
        const restored = await giveRestores(db, journal, { list: effects.restores ?? [], user: { id: c.id, name: c.name }, targets: chars, emitSheet });
        for (const [id, rows] of restored.rows) blockOf(chars.find((x) => x.id === id) ?? { id: c.id, name: c.name }).rows.push(...rows);
        if (effects.effect) {
          for (const g of await grantsOf(sheet, [effects.effect])) {
            if (g.to === 'self' || !chars.length) {
              blockOf({ id: c.id, name: c.name }).rows.push(...(await effectRuntime.giveEffect(db, journal, c.id, g.def, c.name, emitSheet)).rows);
              continue;
            }
            for (const w of chars) blockOf(w).rows.push(...(await effectRuntime.giveEffect(db, journal, w.id, g.def, c.name, emitSheet, c.id)).rows);
          }
        }
        const spent = await journal.update(db, c.id, (s) => {
          const next = structuredClone(s);
          next.ap.current = Math.max(0, next.ap.current - apCost);
          return sheets.normalizeSheet(next);
        });
        emitSheet(c.id, spent);
        blockOf({ id: c.id, name: c.name }).rows.push({ key: '{label} {n}.', params: { label: { t: 'AP spent', c: 'ap' }, n: { v: apCost, c: 'ap' } } });
        return { rolls: restored.rolls, card: { kind: 'spontaneous', title: { key: '{name} uses an Improvised Action ({ap} AP).', params: { name: c.name, ap: p.ap } }, blocks: blocks.map(({ id, ...b }) => b) } };
      };
      await retro.make(work, { postRoll });
      if (fromStore) await clearStored(db, c.id, emitSheet);
      return { instant: true };
    }

    if (!infos.length) throw new AppError('no_target', 'Select at least one target first.');
    const mastery = p.roll === 'weapon' ? null : p.roll;
    const dice = helpDiceFor(sheet, p.help);
    const against = againstOf(infos);
    const levels = sourcedLevels(c, sheet, infos);
    const roll = buildRoll(sheet, { kind: mastery ? 'mastery' : 'weapon', key: mastery ?? 'prime', attack: mastery === 'stances' ? undefined : (mastery ?? 'weapon'), against, dice, levels });
    await spendHelp(db, c.id, p.help, emitSheet);
    await spendAfterRoll(c.id, roll, infos, against);
    const mine = combatMods(sheet);
    roll.title = mastery ? `${D.MASTERY_LABELS[mastery]} attack` : T('Weapon Attack Roll');
    if (fromStore) roll.reactionKind = 'stored';
    else if (isOffTurn(shared, c.id)) roll.reactionKind = 'reaction';
    roll.against = {
      label: `${p.defence === 'physical' ? 'Physical' : 'Mental'} Defence`,
      targets: infos.map((t) => ({ name: t.name, value: t.defence[p.defence] })),
    };
    const attackId = (shared.nextAttackId = (shared.nextAttackId ?? 0) + 1);
    const entry = {
      id: attackId,
      ts: Date.now(),
      characterId: c.id,
      characterName: c.name,
      attackerTokenId: ownToken?.id ?? null,
      weaponName: title,
      enhancements: [],
      ap: apCost,
      spells: [],
      base: effects.damage ? Math.max(0, effects.damage.amount + mine.damageDealt) : 0,
      critThreshold: Math.max(2, 20 + mine.crit),
      effectGrants: effects.effect ? await grantsOf(sheet, [{ id: effects.effect.id, to: effects.effect.to }]) : [],
      kind: effects.damage?.kind ?? 'true',
      statuses: effects.status ? [effects.status] : [],
      unique: [],
      costs: { damage: [], statuses: [], items: [] },
      stance: null,
      spontaneous: { help: effects.help ?? null, temp: null },
      restores: effects.restores ?? [],
      defenceKind: p.defence,
      roll,
      targets: infos.map((t) => t.tokenId),
      hits: aimed.hits,
      generic: true,
      melee,
    };
    pending.set(attackId, entry);
    while (pending.size > attack.MAX_PENDING) pending.delete(pending.keys().next().value);
    entry.origin = attackId;
    const message = shared.chat.add({ type: 'roll', author: await authorName(), characterId: c.id, characterName: c.name, roll });
    shared.chat.send(message);
    retro.link(message.id, (term) => bump(attackId, message, term));
    io.to(GM_ROOM).emit('attack:pending', entry);
    if (fromStore) await clearStored(db, c.id, emitSheet);
    return { attackId };
  });

  on('attack:list', { gmOnly: true }, () => ({ attacks: [...pending.values()] }));

  // Before an attack: is there a called shot to ask about? Only with exactly one target that has a body. -> { aim: null } or
  // { aim: { tokenId, name, armored: [part], armor } }: everyone sees which parts are armored; only the GM gets the numbers.
  on('body:aim', { needsIdentity: true }, async (p) => {
    const c = await requireControl(p.characterId);
    const picked = await battle.effectiveTargets(db, shared, c.id, { asGm: isGm() });
    if (picked.length !== 1) return { aim: null };
    const token = await battle.getToken(db, picked[0]);
    if (token.ownerKind !== 'character') return { aim: null };
    const sheet = await sheets.getSheet(db, token.ownerId);
    const armored = PARTS.filter((part) => armorOn(sheet, part).length > 0);
    const armor = isGm() ? Object.fromEntries(PARTS.map((part) => [part, { physical: partArmor(sheet, part, 'physical'), mental: partArmor(sheet, part, 'mental') }])) : null;
    return { aim: { tokenId: token.id, name: token.name, armored, armor } };
  });

  // p: { tokenIds, parts?: { [tokenId]: part } } (the part each attack lands on, for its armor).
  on('attack:targets', { gmOnly: true }, async (p) => {
    const ids = Array.isArray(p.tokenIds) ? p.tokenIds.slice(0, attack.MAX_TARGETS) : [];
    const infos = [];
    for (const id of ids) {
      try {
        infos.push(await attack.targetInfo(db, id, p.parts?.[id] ?? null));
      } catch {
        // A token that has left the map is simply not offered.
      }
    }
    return { targets: infos };
  });

  on('attack:cancel', { gmOnly: true }, (p) => {
    get(p.id);
    pending.delete(p.id);
    io.to(GM_ROOM).emit('attack:resolved', { id: p.id });
  });

  // The GM gives the roll Advantage (levels > 0) or Disadvantage (levels < 0): the d20 that counted stays, more d20s join it
  // and the best or worst counts. Everything that had changed the dice before is forgotten. The adjusted roll is posted as a
  // new roll card and the confirm card shows the new numbers.
  on('attack:advantage', { gmOnly: true }, async (p) => {
    const entry = get(p.id);
    const roll = adjustLevels(entry.roll, p.levels);
    roll.title = T('Attack roll (set by the GM)');
    entry.roll = roll;
    delete entry.total;
    const message = shared.chat.add({ type: 'roll', author: { role: 'gm', name: 'GM' }, characterId: entry.characterId, characterName: entry.characterName, roll, ...tag(secretOf(entry)) });
    shared.chat.send(message);
    entry.adjusted = true;
    entry.rollMessage = message.id;
    const origin = entry.origin ?? entry.id;
    retro.link(message.id, (term) => bump(origin, message, term));
    io.to(GM_ROOM).emit('attack:pending', entry);
  });

  // Edit on an applied attack card: take its effects back and reopen the confirm card with what was applied, so the
  // GM can change the damage, the statuses or the roll and apply again. The old card shows as replaced.
  on('effects:edit', { gmOnly: true }, async ({ messageId }) => {
    const fx = cards.store.get(messageId);
    if (!fx?.entry || !fx.clean) throw new AppError('not_found', 'That card cannot be edited.');
    await cards.revert(messageId, 'replaced');
    const { entry: old, clean } = fx;
    const id = (shared.nextAttackId = (shared.nextAttackId ?? 0) + 1);
    const entry = {
      ...structuredClone(old),
      id,
      ts: Date.now(),
      base: clean.base,
      kind: clean.kind,
      ap: clean.ap,
      statuses: clean.statuses.map((x) => ({ key: x.key, stacks: x.stacks, duration: x.duration, dc: x.dc })),
      total: clean.total,
      hits: clean.targets.map((t) => ({ tokenId: t.tokenId, part: t.part, called: t.called })),
    };
    pending.set(id, entry);
    while (pending.size > attack.MAX_PENDING) pending.delete(pending.keys().next().value);
    io.to(GM_ROOM).emit('attack:pending', entry);
    return { attackId: id };
  });

  on('attack:apply', { gmOnly: true }, async (p) => {
    const entry = get(p.id);
    // Where each target is hit, as the GM left it on the card.
    const hits = attack.cleanHits(entry, p.hits);
    const infos = [];
    for (const h of hits) {
      try {
        infos.push(await attack.targetInfo(db, h.tokenId, h.part));
      } catch {
        // A token that has left the map is skipped.
      }
    }
    const clean = attack.cleanApply(entry, p, infos, hits);
    // Claim it first, so a double tap cannot apply it twice.
    pending.delete(p.id);
    await rewind.record(db, shared, { key: 'Attack by {name}', params: { name: entry.characterName } });
    // Board animation: one combined strike for the Stance, Spell and Manifestation it used, then each target's outcome.
    const sources = [...(entry.stance ? ['stance'] : []), ...(entry.spells?.length ? ['spell'] : []), ...(entry.manifestations?.length ? ['manifestation'] : [])];
    fx?.send({ kind: 'attack', from: entry.attackerTokenId, to: clean.targets.map((t) => t.tokenId), sources });
    try {
      const outcome = (tokenId, result) => fx?.send({ kind: 'outcome', tokenId, outcome: result.critical ? 'crit' : result.hit ? 'hit' : 'miss' });
      // Made on a tape so a Help Die added afterwards (to the attack roll or to a roll made here) can redo it (server/retro.js).
      const state = { entry, clean };
      const work = async (journal) => {
        const { blocks, rolls } = await attack.applyAttack(db, state.entry, state.clean, { emitSheet, journal, saves, outcome });
        return {
          rolls,
          card: {
            kind: 'attack',
            title: { key: '{name} attacks with {weapon}', params: { name: state.entry.characterName, weapon: state.entry.weaponName } },
            blocks,
            entry: state.entry,
            clean: state.clean,
            secret: secretOf(state.entry),
            secretTitle: { key: '{name} attacks.', params: { name: state.entry.characterName } },
          },
        };
      };
      const made = await retro.make(work, { postRoll });
      applied.set(entry.origin ?? entry.id, { ...state, chain: made.chain });
    } catch (err) {
      pending.set(p.id, entry);
      throw err;
    }
    io.to(GM_ROOM).emit('attack:resolved', { id: p.id });
  });

}
