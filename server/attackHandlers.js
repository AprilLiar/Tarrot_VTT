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
import { buildRoll } from './rolls.js';
import { blankTune, intIn, rollGm, setTune, tuned, cleanLevels } from './tune.js';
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
import { apCost, fighting, oneAtATime } from './fights.js';
import { nameFor } from './unseen.js';
import { AppError } from './errors.js';
import { requireCanAct } from './statusGate.js';
import { line as chatLine } from './i18n.js';
import { T } from '../shared/localization.js';
import { PARTS, randomPart, armorOn, partArmor, handWoundMods } from '../shared/body.js';

// Socket events for attacks. See server/attack.js for the flow.
//  - attack:roll   (the GM, or a player for their own PC)  rolls the weapon and Enhancements drafted in
//                  the Arcane tab, posts it in the chat and applies it at once, as a card the GM can Revert or Change.
//  - attack:targets  (GM only)   the targets' numbers, for the Change window
export function registerAttackHandlers(ctx) {
  const { io, db, on, requireControl, emitSheet, effects: cards, saves, retro, authorName, shared, isGm, rooms, fx, reactions } = ctx;
  const acting = oneAtATime(shared);
  const seenName = (name, characterId) => (isGm() ? name : nameFor(shared, name, characterId));
  // No squares in the open scene: distances are straight lines.
  const gridIsOff = async () => {
    const id = await scenes.getActiveSceneId(db);
    return id != null && !(await scenes.getScene(db, id)).showGrid;
  };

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
  // A roll made as part of applying (a target's Save, a spell's durability check), as a roll card.
  const postRoll = ({ roll, name, characterId, secret = null }) => {
    const message = shared.chat.add({ type: 'roll', author: { role: 'player', name }, characterId, characterName: name, roll, ...tag(secret) });
    shared.chat.send(message);
    return message;
  };

  // ---- The card of an attack (server/retro.js) -----------------------------------------------------------------------------------
  // Applies an attack at once and posts its card. `entry` is the attack as rolled, `message` its roll card. `opts` go to retro.make (`key`,
  // `seed`, `rollTape`, `spent`). -> { card: the card's message id, follow }: `follow(fields)` makes it again when the attack is now `fields`
  // (a Help Die on its roll, and with a new Stance band its parts), keeping what the GM changed on the card.
  async function applyAtOnce(entry, message, opts) {
    // What the GM can change (the Change window), as the attack was rolled at first.
    const state = {
      ...blankTune(),
      roll: entry.roll,
      input: { base: entry.base, kind: entry.kind, ap: entry.ap, statuses: entry.statuses.map((x) => ({ ...x })), hits: entry.hits },
    };
    // The attack as it stands, checked and cleaned, against the targets as they are now (or as `sheetOf` shows them).
    const cleaned = async (input, sheetOf = null) => {
      const hits = attack.cleanHits(entry, input.hits);
      const infos = [];
      for (const h of hits) {
        try {
          infos.push(await attack.targetInfo(db, h.tokenId, h.part, { sheetOf }));
        } catch {
          // A token that has left the map is skipped.
        }
      }
      return attack.cleanApply(entry, input, infos, hits);
    };
    const show = () => {
      entry.roll = tuned(state, state.roll);
      update(message.id, { roll: entry.roll });
    };
    const gm = {
      menu: () => ({ type: 'attack', ...entry, ...state.input, levels: state.levels }),
      async set(p) {
        const input = { ...state.input };
        for (const k of ['base', 'kind', 'ap', 'statuses', 'hits']) if (p[k] !== undefined) input[k] = p[k];
        const tune = { ...state, spare: state.spare };
        setTune(tune, state.roll, p);
        await cleaned(input); // refused before anything is taken back
        state.levels = tune.levels;
        state.shift = tune.shift;
        state.input = input;
        show();
      },
      preview: (levels) => ({ roll: tuned({ ...state, levels: cleanLevels(levels) }, state.roll) }),
      rolled: () => state.roll,
    };

    // Board animation: one combined strike for the Stance, Spell and Manifestation it used, then each target's outcome.
    const sources = [...(entry.stance ? ['stance'] : []), ...(entry.spells?.length ? ['spell'] : []), ...(entry.manifestations?.length ? ['manifestation'] : [])];
    fx?.send({ kind: 'attack', from: entry.attackerTokenId, to: entry.targets, sources });
    const outcome = (tokenId, result) => fx?.send({ kind: 'outcome', tokenId, outcome: result.critical ? 'crit' : result.hit ? 'hit' : 'miss' });
    const work = async (journal) => {
      const { blocks, rolls } = await attack.applyAttack(db, entry, await cleaned(state.input), { emitSheet, journal, saves, outcome, gridOff: await gridIsOff() });
      return {
        rolls,
        card: {
          kind: 'attack',
          title: { key: '{name} attacks with {weapon}', params: { name: entry.characterName, weapon: entry.weaponName } },
          blocks,
          secret: secretOf(entry),
          secretTitle: { key: '{name} attacks.', params: { name: entry.characterName } },
        },
      };
    };
    const made = await retro.make(work, { postRoll, gm, who: entry.characterId, check: () => cleaned(state.input), ...opts });
    async function follow(fields) {
      state.roll = fields.roll;
      if (fields.base != null) state.input.base = Math.max(0, state.input.base + fields.base - entry.base);
      // Statuses the new band added or took away; the GM's own changes to the list stay.
      if (fields.statuses) {
        const had = new Set(entry.statuses.map((x) => x.key));
        const has = new Set(fields.statuses.map((x) => x.key));
        state.input.statuses = [...state.input.statuses.filter((x) => !had.has(x.key) || has.has(x.key)), ...fields.statuses.filter((x) => !had.has(x.key))];
      }
      Object.assign(entry, fields);
      show();
      await retro.redo(made.chain);
    }
    return { card: made.message?.id ?? null, follow, state };
  }
  // What the targets' Effects add to the one attack roll (only what every target shares).
  const NONE = { levels: [], terms: [], used: [] };
  const againstOf = (infos) => sharedAgainst(infos.map((t) => ({ name: t.name, mods: t.against ?? NONE })));
  // The Effects with Uses the rolls of an attack took one from: used up when it is applied (server/attack.js), so a Revert gives them back.
  const spendsOf = (rolls, infos, against) => ({
    own: [...new Set(rolls.flatMap((r) => r?.effectsUsed ?? []))],
    targets: Object.fromEntries(Object.entries(against.used).map(([i, ids]) => [infos[Number(i)].tokenId, ids])),
  });
  // The step of Rewind an attack is: saved before it uses anything up, forgotten when it fails.
  const attackStep = (c, fn) => rewind.around(db, shared, { key: 'Attack by {name}', params: { name: c.name } }, fn);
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
        const part = body ? (isCalled ? called.part : under(`aim:${id}`, () => randomPart())) : null;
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
  // p: { characterId, weapon, enhancements: [{ id, count }], advantage, modifier, confirmRange, release }
  // Rolls it, posts the roll in the chat and applies it at once (0.2.60, decided: the GM changes or reverts it on its card instead of
  // confirming it). When a target is out of range the first call only answers { needsConfirm } (the range is a suggestion).
  // After a Revert, the same weapon used next by the same character rolls the same dice (`replay`).
  on('attack:roll', { needsIdentity: true }, acting(async (p) => {
    const c = await requireControl(p.characterId);
    const sheet = await sheets.getSheet(db, c.id);
    requireCanAct(c.name, sheet);
    // The release of a stored attack (server/stored.js): its AP was paid when it was stored.
    const fromStore = releasing(sheet, 'attack', p);
    // A Manifestation is cast first, and released here when it is ready (server/casting.js); outside a fight it is used at once.
    const release = p.release === true ? sheet.cast : null;
    if (p.release === true && !(release?.ready && p.weapon?.manifestationId === release.id)) throw new AppError('bad_value', 'No Manifestation is ready to be released.');
    if (release && saves.focusWaits(c.id)) throw new AppError('save_waits', 'Answer the Save against Dazed first.');
    if (!release && p.weapon?.kind === 'manifestation' && fighting(shared, c.id)) throw new AppError('bad_value', 'In a fight a Manifestation is cast first, then released.');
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
    const costs = (n) => (fromStore ? 0 : apCost(shared, c.id, n));
    if (sheet.ap.current < costs(plan.ap)) throw new AppError('no_ap', 'Not enough AP: this attack costs {cost} and you have {have}.', { cost: plan.ap, have: sheet.ap.current });
    const picked = await battle.effectiveTargets(db, shared, c.id, { asGm: isGm() });
    if (!picked.length) throw new AppError('no_target', 'Select at least one target first.');
    // Where it lands: `p.calledShot` ({ part }) is the part picked in the popup (one target only); anything else is a generic attack.
    // Melee or ranged, for a target's Prone and the melee Critical Hit on the helpless (decided): a Range of 1 is melee, a longer one
    // ranged; an Unarmed Attack with no Range is melee; any other weapon with no Range asks the attacker (`p.melee`) when a target is
    // Prone, Paralyzed or Unconscious.
    const melee = plan.range != null ? plan.range <= 1 : plan.weapon.unarmed ? true : typeof p.melee === 'boolean' ? p.melee : null;
    const replayKey = `attack:${p.weapon?.kind}:${p.weapon?.itemId ?? p.weapon?.spellId ?? p.weapon?.manifestationId ?? ''}`;
    const replay = retro.peekReplay(c.id, replayKey);
    const aim = await onTape({ saved: replay ?? {} }, () => aimAt(picked, p.calledShot, melee));
    const { infos, hits, generic } = aim.result;
    if (!infos.length) throw new AppError('no_target', 'Select at least one target first.');
    if (melee == null && infos.some((t) => meleeMatters(t.statuses))) return { needsMelee: true };
    const sourceLevels = [...sourcedLevels(c, sheet, infos), ...(melee ? await flankLevels(c, sheet, infos) : [])];
    // An Opportunity Attack (p.reaction: the offer it answers; server/reactions.js): a Disengaged target gives it Disadvantage.
    const offer = reactions?.forAttack(p.reaction ?? null, c.id) ?? null;
    if (release?.short) sourceLevels.push({ label: T('Cast with less AP'), levels: -release.short });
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
        if (d > plan.range) far.push({ name: seenName(t.name, t.ownerKind === 'character' ? t.ownerId : null), distance: d });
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
          stanceRoll = under('stance', () => buildRoll(sheet, { kind: 'mastery', key: 'stances', stance: true }));
          stanceRoll.title = T('Stance roll');
        }
        const hit = resolveBand(stance.table, fixed ?? stanceRoll.total);
        made = planAttack(sheet, catalog, choice, [{ name: stance.name, effect: hit.effect, cost: stance.cost, rolled: true }, ...carry]);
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
          auto: made.autoCrit,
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
    retro.useReplay(c.id, replayKey);
    const dice = await onTape(aim.tape, async () => rollParts());
    plan = dice.result.plan;
    const { stanceEntry, stanceRoll, roll } = dice.result;
    return attackStep(c, async () => {
      await spendHelp(db, c.id, p.help, emitSheet);
      if (carry.length || release) emitSheet(c.id, await sheets.updateSheet(db, c.id, (s) => sheets.normalizeSheet({ ...s, nextAttack: null, cast: release ? null : s.cast })));
      // The attacker's own Effects: flat damage and the Critical Hit threshold.
      const mine = combatMods(sheet);
      // What the attack is, from its plan (worked out again when a Help Die changes the Stance band).
      const fromPlan = async (made, stEntry, r) => ({
        weaponName: made.weapon.name,
        enhancements: made.chosen.map((e) => ({ name: e.name, count: e.count })),
        ap: costs(made.ap),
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
      spends: spendsOf([roll, stanceRoll], infos, against),
    };
    const author = await authorName();
    for (const n of against.notes) say({ key: '{effect} on {name} is not added to the roll: the targets differ. Use Change on the card if it should count.', params: { effect: { t: n.label, c: 'effect' }, name: n.name } });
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
    const tape = dice.tape;
    const spent = { characterId: c.id, help: helpDiceFor(sheet, p.help).map((d) => d.sides), nextAttack: sheet.nextAttack ?? null, stored: fromStore ? sheet.stored : null, cast: release };
    const applied = await applyAtOnce(entry, message, { key: replayKey, seed: replay, rollTape: tape, spent });
    // The attack answers the Opportunity Attack offer: the move waiting for it may go on once everyone answered.
    if (offer) reactions.answer(offer.id, c.id);
    if (fromStore) await clearStored(db, c.id, emitSheet);

    // A Help Die added afterwards to the attack roll or the Stance roll: both are rolled again on the tape (the same dice, the die
    // added), the band and the attack are worked out again, and its card is made again.
    const again = async (key, term) => {
      tape.extra[key] = [...(tape.extra[key] ?? []), term];
      const next = await onTape(tape, async () => rollParts());
      Object.assign(tape, next.tape);
      const r = next.result;
      if (stanceCard) update(stanceCard.id, { roll: r.stanceRoll });
      if (stanceLine) update(stanceLine.id, chatLine(stanceLineOf(r.stanceEntry)));
      await applied.follow(await fromPlan(r.plan, r.stanceEntry, r.roll));
    };
    retro.link(message.id, (term) => again(roll.tapeKey, term));
    if (stanceCard) retro.link(stanceCard.id, (term) => again(stanceRoll.tapeKey, term));
    return { attackId, message, card: applied.card };
    });
  }));

  // ---- Improvised Action (one time, stored nowhere) ----------------------------------------------
  // p: { characterId, ap: 1|2, roll: 'weapon'|'magic'|'stances'|'manifestation',
  //      defence: 'physical'|'mental', autoCrit?: true (an Automatic Critical Hit), help?: [indices], effects: { damage?: { amount, kind }, help?: { sides },
  //      status?: { key, stacks }, temp?: { value } } }
  // Any combination of the four effects. Damage and Status need a roll (the picked Combat roll against the Defence)
  // and make an attack's card, so they need a target; a Help Die, Heal, Temp HP and an Effect alone are given at once, to the selected
  // targets, and with none selected to the acting character.
  const IMPROVISED = 'improvised'; // the action, for the dice remembered after a Revert
  on('spontaneous:do', { needsIdentity: true }, acting(async (p) => {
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
    const cost = fromStore ? 0 : apCost(shared, c.id, p.ap);
    if (sheet.ap.current < cost) throw new AppError('no_ap', 'Not enough AP: this attack costs {cost} and you have {have}.', { cost, have: sheet.ap.current });

    // Who it is aimed at.
    const picked = await battle.effectiveTargets(db, shared, c.id, { asGm: isGm() });
    if (needsRoll && !picked.length) throw new AppError('no_target', 'Select a target first.');
    const sceneId = await scenes.getActiveSceneId(db);
    const ownToken = sceneId == null ? null : await battle.tokenForCharacter(db, sceneId, c.id);
    // An Improvised Action is always a generic attack (no popup): each target is hit on a weighted random part.
    // Melee or ranged (an Improvised Action has no weapon): asked of the attacker when a target is Prone, Paralyzed or Unconscious.
    const melee = needsRoll && typeof p.melee === 'boolean' ? p.melee : null;
    const replay = retro.peekReplay(c.id, IMPROVISED);
    const aim = await onTape({ saved: replay ?? {} }, () => aimAt(picked.length ? picked : ownToken ? [ownToken.id] : [], null, melee));
    const aimed = aim.result;
    const infos = aimed.infos;
    if ((picked.length || needsRoll) && !infos.length) throw new AppError('no_target', 'Select at least one target first.');
    if (needsRoll && melee == null && infos.some((t) => meleeMatters(t.statuses))) return { needsMelee: true };

    const title = T('Improvised Action');
    retro.useReplay(c.id, IMPROVISED);
    const stored = fromStore ? sheet.stored : null;
    if (!needsRoll) {
      // Instant: a Help Die, Heal, Temp HP and an Effect, with no attack roll (a Heal or Temp HP may roll for its amount). Made on a tape
      // so a Help Die added afterwards to such a roll redoes the card (server/retro.js).
      const chars = [];
      for (const t of infos) {
        const token = await battle.getToken(db, t.tokenId);
        if (token.ownerKind === 'character') chars.push({ id: token.ownerId, name: token.name, tokenId: t.tokenId });
      }
      const state = { ...blankTune(), roll: null, ap: cost };
      const work = async (journal) => {
        const blocks = [];
        const blockOf = (w) => {
          let b = blocks.find((x) => x.id === w.id);
          if (!b) blocks.push((b = { id: w.id, name: w.name, tokenId: w.tokenId ?? null, rows: [] }));
          return b;
        };
        if (effects.help) {
          for (const w of chars.length ? chars : [{ id: c.id, name: c.name }]) blockOf(w).rows.push(...(await attack.grantBenefits(db, journal, w.id, w.name, { help: effects.help }, emitSheet)));
        }
        const restored = await giveRestores(db, journal, { list: effects.restores ?? [], user: { id: c.id, name: c.name }, targets: chars, emitSheet, state });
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
          next.ap.current = Math.max(0, next.ap.current - state.ap);
          return sheets.normalizeSheet(next);
        });
        emitSheet(c.id, spent);
        if (state.ap > 0) blockOf({ id: c.id, name: c.name }).rows.push({ key: '{label} {n}.', params: { label: { t: 'AP spent', c: 'ap' }, n: { v: state.ap, c: 'ap' } } });
        return { rolls: restored.rolls, card: { kind: 'spontaneous', title: cost ? { key: '{name} uses an Improvised Action ({ap} AP).', params: { name: c.name, ap: p.ap } } : { key: '{name} uses an Improvised Action.', params: { name: c.name } }, blocks: blocks.map(({ id, ...b }) => b) } };
      };
      await retro.make(work, { postRoll, gm: rollGm(state, { title, name: c.name }), who: c.id, key: IMPROVISED, seed: replay, spent: { characterId: c.id, stored } });
      if (fromStore) await clearStored(db, c.id, emitSheet);
      return { instant: true };
    }

    const mastery = p.roll === 'weapon' ? null : p.roll;
    const dice = helpDiceFor(sheet, p.help);
    const against = againstOf(infos);
    const levels = sourcedLevels(c, sheet, infos);
    const { result: roll, tape: rollTape } = await onTape(aim.tape, async () => under('attack', () => buildRoll(sheet, { kind: mastery ? 'mastery' : 'weapon', key: mastery ?? 'prime', attack: mastery === 'stances' ? undefined : (mastery ?? 'weapon'), auto: p.autoCrit === true ? title : null, against, dice, levels })));
    return attackStep(c, async () => {
      await spendHelp(db, c.id, p.help, emitSheet);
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
        ap: cost,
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
        spends: spendsOf([roll], infos, against),
      };
      const message = shared.chat.add({ type: 'roll', author: await authorName(), characterId: c.id, characterName: c.name, roll });
      shared.chat.send(message);
      const applied = await applyAtOnce(entry, message, { key: IMPROVISED, seed: replay, rollTape, spent: { characterId: c.id, help: dice.map((d) => d.sides), stored } });
      // A Help Die added afterwards only raises the total.
      retro.link(message.id, (term) => applied.follow({ roll: { ...applied.state.roll, terms: [...applied.state.roll.terms, term], total: applied.state.roll.total + term.value } }));
      if (fromStore) await clearStored(db, c.id, emitSheet);
      return { attackId, message, card: applied.card };
    });
  }));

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
    return { aim: { tokenId: token.id, name: seenName(token.name, token.ownerId), armored, armor } };
  });

  // The targets' numbers for the Change window. p: { tokenIds, parts?: { [tokenId]: part } (the part each attack lands on, for its armor),
  // messageId? } (the card being changed: the targets as they would be without it).
  on('attack:targets', { gmOnly: true }, async (p) => {
    const ids = Array.isArray(p.tokenIds) ? p.tokenIds.slice(0, attack.MAX_TARGETS) : [];
    const infos = [];
    for (const id of ids) {
      try {
        infos.push(await attack.targetInfo(db, id, p.parts?.[id] ?? null, { sheetOf: p.messageId ? (who, sheet) => cards.without(p.messageId, who, sheet) : null }));
      } catch {
        // A token that has left the map is simply not offered.
      }
    }
    return { targets: infos };
  });
}
