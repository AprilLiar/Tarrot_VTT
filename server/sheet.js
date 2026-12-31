import { randomUUID } from 'node:crypto';
import { normalizeNextAttack } from '../shared/stances.js';
import { followDraft } from '../shared/ether.js';
import * as D from '../shared/rules-data.js';
import { T } from '../shared/localization.js';
import { AppError } from './errors.js';
import { normalizeWeapon, normalizeEnhancement, normalizeEffectRefs, defaultUnarmed, MAX_ENHANCEMENTS } from '../shared/arcane.js';
import { normalizeTarot, normalizeManifestations, normalizeCast } from '../shared/manifest.js';
import { normalizeHelp, HELP_SIDES, MAX_HELP } from '../shared/help.js';
import { oxStatuses } from '../shared/oxidization.js';
import { normalizeEquip, normalizeEquipped, normalizeArmor, normalizeEquipEffects, planEquip, cleanEquipment, normalizeBody, woundEffect, recordUnplaced, settleHealing, PARTS } from '../shared/body.js';
import { restMax } from '../shared/rest.js';
import { RACES } from '../shared/races.js';
import { reconcileGroups, totalsOf, DURATIONS, MINUTE_ROUNDS, statusInfo } from '../shared/statuses.js';
import { normalizeInstances, normalizeDefinition, effectiveMaxAp, statusImmunity, MAX_EFFECTS_LIBRARY } from '../shared/effects.js';
import { apPenalty, doomedOf } from '../shared/status-rules.js';
import { SIGNS, MAX_STONE_COUNT, MAX_SPELLS, normalizeDraft, normalizeSpell } from '../shared/spells.js';
import { MAX_PRESETS, MAX_PRESET_NAME, normalizePreset, normalizePresets, presetKey } from '../shared/presets.js';

// The character sheet lives as one JSON document per character
// (characters.sheet). Every write goes through `normalizeSheet`, so a sheet
// read from the database always has the full, valid shape, and adding a field
// later never needs a migration.

const MAX_FEATURES = 200;
const MAX_ITEMS = 500;
const MAX_STATES = 20;

const bad = (message, code = 'bad_value', params) => new AppError(code, message, params);

// Maximum AP: 4 (2 for a Minion), changed by the running Effects, less Stunned and Surprised.
export const apMax = effectiveMaxAp;

// Stunned X and Surprised take their AP off at once and give back what they took when they end (0.2.61, decided). `apHeld` = { n: the AP
// taken so far, penalty: what the statuses took when it was last looked at }. Changes the sheet in place, once its statuses are known.
function settleAp(sheet, raw) {
  const max = apMax(sheet);
  const penalty = apPenalty(sheet.statuses);
  let current = isInt(raw.ap?.current) ? Math.max(0, raw.ap.current) : null;
  let held = clampInt(raw.apHeld?.n, 0, 99, 0);
  const was = isInt(raw.apHeld?.penalty) ? raw.apHeld.penalty : null;
  if (current == null) {
    current = max;
    held = penalty;
  } else if (was == null) held = Math.min(penalty, Math.max(0, current - max)); // a sheet from before this rule
  else if (penalty > was) {
    const take = Math.min(current, penalty - was);
    current -= take;
    held += take;
  } else if (penalty < was) {
    const give = Math.max(0, held - penalty);
    current += give;
    held -= give;
  }
  sheet.ap.current = Math.min(current, max);
  sheet.apHeld = { n: Math.min(held, penalty), penalty };
}
// All of a character's AP back (Begin combat, the end of its turn): Stunned and Surprised keep theirs. Changes the sheet in place.
export function refillAp(sheet) {
  sheet.ap.current = apMax(sheet);
  sheet.apHeld = { n: apPenalty(sheet.statuses), penalty: apPenalty(sheet.statuses) };
}
// Doomed X takes X off the current HP too, once, as its stacks come; the HP stays lost when it ends (0.2.61, decided). `doomTaken`: the
// stacks that have taken theirs.
function settleDoom(sheet, raw) {
  const doom = doomedOf(sheet.statuses);
  const more = doom - (isInt(raw.doomTaken) ? raw.doomTaken : doom);
  if (more > 0) sheet.hp.current = Math.max(Math.min(0, sheet.hp.current), sheet.hp.current - more);
  sheet.doomTaken = doom;
}

const isInt = (v) => Number.isInteger(v);
const clampInt = (v, min, max, fallback) =>
  isInt(v) ? Math.min(max, Math.max(min, v)) : fallback;

function text(v, max, fallback = '') {
  return typeof v === 'string' ? v.slice(0, max) : fallback;
}

export function defaultResistance() {
  return { flat: 0, half: false, double: false, immunity: false, consumption: false };
}

function normalizeResistance(r) {
  const out = defaultResistance();
  if (r && typeof r === 'object') {
    out.flat = clampInt(r.flat, -99, 99, 0);
    out.half = r.half === true;
    out.double = r.double === true;
    out.immunity = r.immunity === true;
    out.consumption = r.consumption === true;
  }
  return out;
}

const isDefaultResistance = (r) =>
  r.flat === 0 && !r.half && !r.double && !r.immunity && !r.consumption;

function normalizeItem(raw) {
  const r = raw && typeof raw === 'object' ? raw : {};
  // Uses are optional (see the README, Items): `uses: null` is an item with no uses and no Use (and no on-Use Effects). An item saved
  // before that had no such key and keeps the old 1 / 1.
  const noUses = r.uses === null;
  const max = clampInt(r.uses?.max, 1, D.ITEM_USES_MAX, 1);
  const states = Array.isArray(r.states)
    ? [...new Set(r.states.filter((s) => typeof s === 'string' && s.trim()).map((s) => s.trim().slice(0, D.NAME_MAX)))].slice(
        0,
        MAX_STATES,
      )
    : [];
  return {
    id: typeof r.id === 'string' && r.id ? r.id : randomUUID(),
    name: text(r.name, D.NAME_MAX, 'Item').trim() || 'Item',
    description: text(r.description, D.TEXT_MAX),
    uses: noUses ? null : { current: clampInt(r.uses?.current, 0, max, max), max },
    states,
    state: states.includes(r.state) ? r.state : '',
    // A Weapon item shows up in the Arcane tab (General); null for an ordinary item.
    weapon: r.weapon && typeof r.weapon === 'object' ? normalizeWeapon(r.weapon) : null,
    // Effects (shared/effects.js) the item puts on its user when it is used.
    effects: noUses ? [] : normalizeEffectRefs(r.effects).map((e) => ({ id: e.id, to: 'self' })),
    // The Created Spell this item is (see syncSpellItems), or null for an ordinary item.
    spellId: typeof r.spellId === 'string' && r.spellId ? r.spellId : null,
    ...equipFields(r),
  };
}

// The body fields of an item (shared/body.js): where it equips, where it is equipped now, its Armor and its Effects while equipped.
// A weapon item is always held (that is how it is used).
function equipFields(r) {
  const weapon = !!(r.weapon && typeof r.weapon === 'object');
  const equip = normalizeEquip(r.equip, weapon);
  return {
    equip,
    equipped: normalizeEquipped(r.equipped, equip),
    armor: normalizeArmor(r.armor),
    equipEffects: equip ? normalizeEquipEffects(r.equipEffects) : [],
  };
}

function normalizeFeature(raw) {
  const r = raw && typeof raw === 'object' ? raw : {};
  return {
    id: typeof r.id === 'string' && r.id ? r.id : randomUUID(),
    name: text(r.name, D.NAME_MAX, 'Feature').trim() || 'Feature',
    description: text(r.description, D.TEXT_MAX),
  };
}

// A status that was spelled differently before (stored sheets keep working).
const STATUS_RENAMES = { blood_oxydization: 'blood_oxidization' };
const renamed = (key) => STATUS_RENAMES[key] ?? key;

// The groups a character's status stacks are split into (shared/statuses.js), cleaned.
function normalizeGroups(raw) {
  const out = [];
  for (const g of Array.isArray(raw) ? raw : []) {
    const key = renamed(g?.key);
    const info = statusInfo(key);
    if (!info || !DURATIONS.includes(g.duration) || !isInt(g.stacks) || g.stacks < 1) continue;
    const group = { id: typeof g.id === 'string' && g.id ? g.id : randomUUID(), key, stacks: Math.min(99, g.stacks), duration: g.duration };
    if (g.duration === 'minute') group.rounds = clampInt(g.rounds, 1, MINUTE_ROUNDS, MINUTE_ROUNDS);
    if (g.duration === 'repeated') group.dc = clampInt(g.dc, 1, 99, 10);
    if (PARTS.includes(g.part)) group.part = g.part;
    // `once`: the stacks end after the first attack roll made against the character (the Exposed a natural 1 gives).
    if (g.once === true) group.once = true;
    if (Number.isInteger(g.by)) group.by = g.by; // who put it on (shared/statuses.js addToGroups)
    // Tethered: to a token, or to a square, within a number of Spaces (shared/status-rules.js).
    const t = g.tether;
    if (key === 'tethered' && t && isInt(t.distance) && t.distance >= 0) {
      if (isInt(t.tokenId)) group.tether = { tokenId: t.tokenId, distance: clampInt(t.distance, 0, 999, 1) };
      else if (Number.isFinite(t.col) && Number.isFinite(t.row)) group.tether = { col: t.col, row: t.row, distance: clampInt(t.distance, 0, 999, 1) };
    }
    if (key === 'blinded' && g.guided === true) group.guided = true; // the GM says someone guides it: no difficult terrain
    out.push(group);
  }
  return out;
}

// A stored action (0.2.40): { kind, request, name, trigger, ap } or null. `request` is what the action's own event takes when released.
const STORED_KINDS = ['attack', 'improvised', 'basic', 'stance'];
function normalizeStored(raw) {
  if (!raw || typeof raw !== 'object' || !STORED_KINDS.includes(raw.kind) || !raw.request || typeof raw.request !== 'object') return null;
  const json = JSON.stringify(raw.request);
  if (json.length > 8000) return null;
  return {
    kind: raw.kind,
    request: JSON.parse(json),
    name: typeof raw.name === 'string' ? raw.name.slice(0, 200) : '',
    trigger: typeof raw.trigger === 'string' ? raw.trigger.slice(0, 300) : '',
    ap: clampInt(raw.ap, 0, 99, 0),
  };
}

export function defaultSheet() {
  return normalizeSheet({});
}

const OX_DERIVED = ['slowed', 'unconscious'];

export function normalizeSheet(raw) {
  const r = raw && typeof raw === 'object' ? raw : {};
  const sheet = {
    ap: { current: 0, minion: r.ap?.minion === true },
    hp: {
      current: clampInt(r.hp?.current, -99, 9999, 0),
      max: clampInt(r.hp?.max, 0, 9999, 0),
      temp: clampInt(r.hp?.temp, 0, 9999, 0), // Temp HP: a shield without a maximum
    },
    helpDice: normalizeHelp(r.helpDice),
    defence: {
      physical: clampInt(r.defence?.physical, 0, 99, 0),
      mental: clampInt(r.defence?.mental, 0, 99, 0),
    },
    experience: clampInt(r.experience, D.EXPERIENCE_MIN, D.EXPERIENCE_MAX, D.EXPERIENCE_MIN),
    // An NPC's race, and the Zodiac of an Iarch (shared/races.js).
    race: RACES.includes(r.race) ? r.race : 'human',
    iarchSign: SIGNS.includes(r.iarchSign) ? r.iarchSign : null,
    // Squares this character can move for 1 AP, and the size of its token (N x N squares).
    movement: clampInt(r.movement, 0, D.MOVEMENT_MAX, D.MOVEMENT_DEFAULT),
    size: clampInt(r.size, 1, D.SIZE_MAX, 1),
    stats: {},
    xDefence: {},
    masteries: {},
    skills: {},
    features: (Array.isArray(r.features) ? r.features : []).slice(0, MAX_FEATURES).map(normalizeFeature),
    items: (Array.isArray(r.items) ? r.items : []).slice(0, MAX_ITEMS).map(normalizeItem),
    // The Unarmed Attack every character has (it can be changed, never removed) and the character's own Enhancements.
    unarmed: normalizeWeapon(r.unarmed, defaultUnarmed()),
    enhancements: (Array.isArray(r.enhancements) ? r.enhancements : []).slice(0, MAX_ENHANCEMENTS).map((e) => normalizeEnhancement(e, randomUUID())),
    // Magic: how many Spell Stones of each sign, the schemes saved as drafts, and the finished spells.
    stones: {},
    spellDrafts: (Array.isArray(r.spellDrafts) ? r.spellDrafts : []).slice(0, MAX_SPELLS).map((d) => normalizeDraft(d, randomUUID())),
    spells: (Array.isArray(r.spells) ? r.spells : []).slice(0, MAX_SPELLS).map((sp) => normalizeSpell(sp, randomUUID())),
    // An action Stance's attack numbers, waiting for the next attack this turn (shared/stances.js).
    nextAttack: normalizeNextAttack(r.nextAttack),
    // A stored (readied) action, paid when stored and released later (server/stored.js).
    stored: normalizeStored(r.stored),
    // Manifest: Tarot Cards (one is active) and Manifestations, both made by the GM.
    tarot: normalizeTarot(r.tarot, randomUUID),
    manifestations: normalizeManifestations(r.manifestations, randomUUID),
    resistances: {},
    statuses: {},
    statusGroups: [],
    // Effects: the ones running (shared/effects.js) and the character's own library of them.
    effects: normalizeInstances(r.effects, randomUUID),
    effectDefs: (Array.isArray(r.effectDefs) ? r.effectDefs : []).slice(0, MAX_EFFECTS_LIBRARY).map((e) => normalizeDefinition(e, randomUUID())),
    // Attack Presets: saved attack setups, kept by the names of their parts (shared/presets.js).
    attackPresets: normalizePresets(r.attackPresets, randomUUID),
  };
  for (const sign of SIGNS) sheet.stones[sign] = clampInt(r.stones?.[sign], 0, MAX_STONE_COUNT, 0);
  for (const s of D.STATS) sheet.stats[s] = clampInt(r.stats?.[s], D.STAT_MIN, D.STAT_MAX, 0);
  // Rest Points (shared/rest.js): up to the Strength score, at least 1; full at first.
  sheet.rest = { current: clampInt(r.rest?.current, 0, restMax(sheet), restMax(sheet)) };
  for (const s of D.SAVE_STATS) sheet.xDefence[s] = clampInt(r.xDefence?.[s], -D.X_DEFENCE_MAX, D.X_DEFENCE_MAX, 0);
  for (const m of D.MASTERIES) {
    sheet.masteries[m] = clampInt(r.masteries?.[m], D.MASTERY_MIN, D.MASTERY_MAX, D.MASTERY_MIN);
  }
  for (const sk of D.SKILLS) sheet.skills[sk.key] = clampInt(r.skills?.[sk.key], D.SKILL_TIER_MIN, D.SKILL_TIER_MAX, 0);
  for (const t of D.DAMAGE_TYPES) {
    const res = normalizeResistance(r.resistances?.[t]);
    if (!isDefaultResistance(res)) sheet.resistances[t] = res;
  }
  const rawStatuses = {};
  for (const [key, n] of Object.entries(r.statuses ?? {})) rawStatuses[renamed(key)] = (rawStatuses[renamed(key)] ?? 0) + (isInt(n) ? n : 0);
  for (const st of D.STATUSES) {
    const n = clampInt(rawStatuses[st.key], 0, 99, 0);
    if (n > 0) sheet.statuses[st.key] = st.stackable ? n : 1;
  }
  // Blood Oxidization puts on Slowed (from 2 Ox) and Unconscious (over the limit) by itself, and takes off again only what it put on
  // (`oxApplied`; a status the character already had is left alone).
  const applied = new Set((Array.isArray(r.oxApplied) ? r.oxApplied : []).filter((k) => OX_DERIVED.includes(k)));
  const want = oxStatuses(sheet);
  for (const k of OX_DERIVED) {
    if (want.includes(k) && !sheet.statuses[k]) {
      sheet.statuses[k] = 1;
      applied.add(k);
    } else if (!want.includes(k) && applied.has(k)) {
      delete sheet.statuses[k];
      applied.delete(k);
    } else if (!sheet.statuses[k]) applied.delete(k);
  }
  sheet.oxApplied = [...applied];
  // The stacks, split by how they last. Whatever the totals hold that the groups do not is Long (a manual change, an
  // older sheet); whatever the groups hold that the totals lack is taken away, Long first.
  sheet.statusGroups = reconcileGroups(sheet.statuses, normalizeGroups(r.statusGroups), randomUUID);
  syncSpellItems(sheet);
  // The body (shared/body.js): part damage, wounds, held HP and healing to place.
  sheet.body = normalizeBody(r.body);
  cleanEquipment(sheet.items, sheet.body);
  // Effects while equipped last only while their item is equipped and still lists them. A wound's Effect is made from the wound on
  // every read (it lasts while the wound is open).
  sheet.effects = sheet.effects.filter(
    (e) => !e.wound && (!e.item || sheet.items.some((it) => it.id === e.item.id && it.equipped && it.equipEffects.some((x) => x.id === e.defId && x.trigger === e.item.trigger))),
  );
  sheet.effects.push(...sheet.body.wounds.map(woundEffect));
  // An Effect's Immunity to a status: the status goes, whatever put it on; only what the GM sets by hand (`forced`) stays.
  const forced = (Array.isArray(r.forced) ? r.forced : []).filter((k, i, a) => a.indexOf(k) === i && sheet.statuses[k] && statusImmunity(sheet, k));
  if (forced.length) sheet.forced = forced;
  const barred = Object.keys(sheet.statuses).filter((k) => !forced.includes(k) && statusImmunity(sheet, k));
  if (barred.length) {
    sheet.statusGroups = sheet.statusGroups.filter((g) => !barred.includes(g.key));
    sheet.statuses = totalsOf(sheet.statusGroups);
  }
  // The Manifestation being cast (server/casting.js); a status that breaks it takes it off here, whatever put it on.
  sheet.cast = normalizeCast(r.cast, sheet.manifestations, sheet.statuses);
  settleAp(sheet, r);
  settleDoom(sheet, r);
  return sheet;
}

// A Created Spell is a real object, so every one (not a Learned Spell) has an Inventory item that IS it: the item shows the spell's name,
// description and uses (the spell is the one that is kept; the item follows it). A spell without its item gets one at the end of the
// list; an item whose spell is gone (deleted or learned) goes too.
function syncSpellItems(sheet) {
  const spells = new Map(sheet.spells.filter((sp) => !sp.learned).map((sp) => [sp.id, sp]));
  const seen = new Set();
  sheet.items = sheet.items.filter((it) => {
    if (!it.spellId) return true;
    if (!spells.has(it.spellId) || seen.has(it.spellId)) return false;
    seen.add(it.spellId);
    return true;
  });
  for (const sp of spells.values()) {
    // The id follows from the spell's, so a sheet read (and not saved) shows the same item every time.
    if (!seen.has(sp.id)) sheet.items.push({ id: `spell-${sp.id}`, spellId: sp.id });
  }
  for (const it of sheet.items) {
    if (!it.spellId) continue;
    const sp = spells.get(it.spellId);
    Object.assign(it, { name: sp.name, description: sp.description, uses: { ...sp.uses }, states: [], state: '', weapon: null, effects: [], equip: null, equipped: null, armor: null, equipEffects: [] });
  }
}

function intIn(value, min, max, what) {
  if (!isInt(value) || value < min || value > max) {
    throw bad('{what} must be a whole number from {min} to {max}.', 'bad_value', { what: { t: what }, min, max });
  }
  return value;
}

// Sets one leaf of the sheet. `character` ({ type }) is needed for NPC-only fields.
export function applySet(sheet, path, value, character) {
  const next = structuredClone(sheet);
  const [a, b] = String(path).split('.');
  const unknownKey = (list) => {
    if (!list.includes(b)) throw bad('Unknown field.', 'bad_path');
  };

  switch (a) {
    case 'ap':
      if (b === 'current') next.ap.current = intIn(value, 0, apMax(next), T('AP'));
      else if (b === 'minion') {
        if (character?.type !== 'npc') throw bad('Only NPCs can be Minions.', 'npc_only');
        if (typeof value !== 'boolean') throw bad('Minion must be true or false.');
        next.ap.minion = value;
        next.ap.current = Math.min(next.ap.current, apMax(next));
      } else throw bad('Unknown field.', 'bad_path');
      break;
    case 'race':
      if (character?.type !== 'npc') throw bad('Only NPCs have a race.', 'npc_only');
      if (!RACES.includes(value)) throw bad('Unknown race.');
      next.race = value;
      break;
    case 'iarchSign':
      if (character?.type !== 'npc') throw bad('Only NPCs have a race.', 'npc_only');
      if (value !== null && !SIGNS.includes(value)) throw bad('Unknown sign.');
      next.iarchSign = value;
      break;
    case 'hp':
      if (b === 'current') next.hp.current = intIn(value, -99, 9999, T('HP'));
      else if (b === 'max') next.hp.max = intIn(value, 0, 9999, T('Max HP'));
      else if (b === 'temp') next.hp.temp = intIn(value, 0, 9999, T('Temp HP'));
      else throw bad('Unknown field.', 'bad_path');
      break;
    case 'rest':
      if (b !== 'current') throw bad('Unknown field.', 'bad_path');
      next.rest.current = intIn(value, 0, restMax(next), T('Rest Points'));
      break;
    case 'defence':
      unknownKey(['physical', 'mental']);
      next.defence[b] = intIn(value, 0, 99, T('Defence'));
      break;
    case 'movement':
      next.movement = intIn(value, 0, D.MOVEMENT_MAX, T('Movement'));
      break;
    case 'size':
      next.size = intIn(value, 1, D.SIZE_MAX, T('Size'));
      break;
    case 'experience':
      next.experience = intIn(value, D.EXPERIENCE_MIN, D.EXPERIENCE_MAX, T('Experience Modifier'));
      break;
    case 'stones':
      unknownKey(SIGNS);
      next.stones[b] = intIn(value, 0, MAX_STONE_COUNT, T('Spell Stones'));
      break;
    case 'unarmed':
      if (!value || typeof value !== 'object') throw bad('Invalid weapon.');
      next.unarmed = normalizeWeapon(value, defaultUnarmed());
      break;
    case 'stats':
      unknownKey(D.STATS);
      next.stats[b] = intIn(value, D.STAT_MIN, D.STAT_MAX, T('Stat'));
      // A higher Strength brings its Rest Points along (0.2.61, decided).
      if (b === 'strength') next.rest.current += Math.max(0, restMax(next) - restMax(sheet));
      break;
    case 'xDefence':
      unknownKey(D.SAVE_STATS);
      next.xDefence[b] = intIn(value, -D.X_DEFENCE_MAX, D.X_DEFENCE_MAX, T('Defence'));
      break;
    case 'masteries':
      unknownKey(D.MASTERIES);
      next.masteries[b] = intIn(value, D.MASTERY_MIN, D.MASTERY_MAX, T('Combat Mastery'));
      break;
    case 'skills':
      unknownKey(D.SKILLS.map((s) => s.key));
      next.skills[b] = intIn(value, D.SKILL_TIER_MIN, D.SKILL_TIER_MAX, T('Mastery tier'));
      break;
    case 'resistances': {
      unknownKey(D.DAMAGE_TYPES);
      if (!value || typeof value !== 'object') throw bad('Invalid resistance.');
      const res = normalizeResistance({ ...next.resistances[b], ...value });
      if (value.flat !== undefined) intIn(value.flat, -99, 99, T('Resistance'));
      if (isDefaultResistance(res)) delete next.resistances[b];
      else next.resistances[b] = res;
      break;
    }
    case 'statuses': {
      const st = D.STATUSES.find((s) => s.key === b);
      if (!st) throw bad('Unknown status.', 'bad_path');
      intIn(value, 0, 99, T('Stacks'));
      if (value === 0) delete next.statuses[b];
      else next.statuses[b] = st.stackable ? value : 1;
      if (value > 0 && statusImmunity(next, b)) next.forced = [...(next.forced ?? []), b]; // set by hand over an Immunity
      break;
    }
    default:
      throw bad('Unknown field.', 'bad_path');
  }
  return normalizeSheet(next);
}

function name(v) {
  if (typeof v !== 'string' || !v.trim()) throw bad('A name is required.', 'bad_name');
  if (v.trim().length > D.NAME_MAX) throw bad('Names can be at most {max} characters.', 'bad_name', { max: D.NAME_MAX });
  return v.trim();
}

const desc = (v) => {
  if (v === undefined) return undefined;
  if (typeof v !== 'string' || v.length > D.TEXT_MAX) throw bad('Text can be at most {max} characters.', 'bad_value', { max: D.TEXT_MAX });
  return v;
};

function find(list, id) {
  const i = list.findIndex((x) => x.id === id);
  if (i < 0) throw bad('That entry no longer exists.', 'not_found');
  return i;
}

// List edits for features and items. Returns the new sheet.
export function applyList(sheet, list, action, p = {}) {
  const next = structuredClone(sheet);

  if (list === 'features') {
    const arr = next.features;
    if (action === 'add') {
      if (arr.length >= MAX_FEATURES) throw bad('Too many features.', 'limit');
      arr.push({ id: randomUUID(), name: name(p.name), description: desc(p.description) ?? '' });
    } else if (action === 'update') {
      const f = arr[find(arr, p.id)];
      if (p.name !== undefined) f.name = name(p.name);
      if (p.description !== undefined) f.description = desc(p.description);
    } else if (action === 'remove') {
      arr.splice(find(arr, p.id), 1);
    } else throw bad('Unknown action.', 'bad_action');
    return normalizeSheet(next);
  }

  if (list === 'items') {
    const arr = next.items;
    if (action === 'add') {
      if (arr.length >= MAX_ITEMS) throw bad('Too many items.', 'limit');
      // A new item has no uses unless it asks for them (`hasUses`, or a `usesMax`).
      const hasUses = p.hasUses !== undefined ? p.hasUses === true : p.usesMax !== undefined;
      const max = p.usesMax === undefined ? 1 : intIn(p.usesMax, 1, D.ITEM_USES_MAX, T('Max uses'));
      arr.push({
        id: randomUUID(),
        name: name(p.name),
        description: desc(p.description) ?? '',
        uses: hasUses ? { current: max, max } : null,
        states: [],
        state: '',
        weapon: p.weapon ? normalizeWeapon(p.weapon) : null,
        effects: hasUses ? normalizeEffectRefs(p.effects).map((e) => ({ id: e.id, to: 'self' })) : [],
        ...equipFields({ weapon: p.weapon, equip: p.equip, armor: p.armor, equipEffects: p.equipEffects }),
      });
    } else if (action === 'update') {
      const it = arr[find(arr, p.id)];
      if (it.spellId) {
        // A spell's item is the spell (see syncSpellItems): its name and description change the spell; the rest is the spell's own.
        const sp = next.spells.find((x) => x.id === it.spellId);
        const other = ['hasUses', 'usesMax', 'usesCurrent', 'states', 'state', 'weapon', 'effects', 'equip', 'armor', 'equipEffects'].some((k) => p[k] !== undefined);
        if (other) throw bad('A spell item changes with its spell, on the Arcane tab.', 'spell_item');
        if (sp && p.name !== undefined) sp.name = name(p.name);
        if (sp && p.description !== undefined) sp.description = desc(p.description);
        return normalizeSheet(next);
      }
      if (p.name !== undefined) it.name = name(p.name);
      if (p.description !== undefined) it.description = desc(p.description);
      // Uses switched on (full, from `usesMax` or 1) or off (no uses, no Use, no on-Use Effects).
      if (p.hasUses === false) {
        it.uses = null;
        it.effects = [];
      } else if (p.hasUses === true && !it.uses) {
        const max = p.usesMax === undefined ? 1 : intIn(p.usesMax, 1, D.ITEM_USES_MAX, T('Max uses'));
        it.uses = { current: max, max };
      }
      if ((p.usesMax !== undefined || p.usesCurrent !== undefined) && !it.uses) throw bad('{name} has no uses.', 'no_uses', { name: it.name });
      if (p.usesMax !== undefined) {
        it.uses.max = intIn(p.usesMax, 1, D.ITEM_USES_MAX, T('Max uses'));
        it.uses.current = Math.min(it.uses.current, it.uses.max);
      }
      if (p.usesCurrent !== undefined) it.uses.current = intIn(p.usesCurrent, 0, it.uses.max, T('Uses'));
      if (p.states !== undefined) {
        if (!Array.isArray(p.states) || p.states.some((s) => typeof s !== 'string')) throw bad('Invalid states.');
        it.states = p.states;
      }
      if (p.state !== undefined) {
        if (typeof p.state !== 'string') throw bad('Invalid state.');
        it.state = p.state;
      }
      if (p.weapon !== undefined) it.weapon = p.weapon ? normalizeWeapon(p.weapon) : null;
      if (p.effects !== undefined) it.effects = it.uses ? normalizeEffectRefs(p.effects).map((e) => ({ id: e.id, to: 'self' })) : [];
      if (p.equip !== undefined || p.armor !== undefined || p.equipEffects !== undefined || p.weapon !== undefined) {
        const before = it.equip;
        Object.assign(
          it,
          equipFields({
            weapon: it.weapon,
            equip: p.equip !== undefined ? p.equip : it.equip,
            armor: p.armor !== undefined ? p.armor : it.armor,
            equipEffects: p.equipEffects !== undefined ? p.equipEffects : it.equipEffects,
            equipped: it.equipped,
          }),
        );
        // Where it goes changed: it comes off (it is put on again by hand).
        if (JSON.stringify(before) !== JSON.stringify(it.equip)) it.equipped = null;
      }
    } else if (action === 'equip') {
      // Worn on its parts or held (one-handed: in `hand`); a slot that is taken refuses.
      const it = arr[find(arr, p.id)];
      if (it.spellId) throw bad('A spell item cannot be equipped.', 'spell_item');
      const plan = planEquip(next, it, p.hand ?? null);
      if (plan.problem === 'not_equippable') throw bad('This item cannot be equipped.', 'not_equippable');
      if (plan.problem === 'hand_unusable') throw bad('That hand cannot hold anything until its wound heals.', 'hand_unusable');
      if (plan.problem === 'slot_taken') throw bad('Take off {names} first.', 'slot_taken', { names: plan.blocking.join(', ') });
      it.equipped = { parts: plan.parts };
    } else if (action === 'unequip') {
      arr[find(arr, p.id)].equipped = null;
    } else if (action === 'use') {
      const it = arr[find(arr, p.id)];
      if (it.spellId) throw bad('A spell is cast from the Arcane tab.', 'spell_item');
      if (!it.uses) throw bad('{name} has no uses.', 'no_uses', { name: it.name });
      if (it.uses.current <= 0) throw bad('No uses left.', 'no_uses');
      it.uses.current -= 1;
    } else if (action === 'copy') {
      if (arr.length >= MAX_ITEMS) throw bad('Too many items.', 'limit');
      const i = find(arr, p.id);
      if (arr[i].spellId) throw bad('A spell item cannot be copied.', 'spell_item');
      arr.splice(i + 1, 0, { ...structuredClone(arr[i]), id: randomUUID(), equipped: null });
    } else if (action === 'remove') {
      const [gone] = arr.splice(find(arr, p.id), 1);
      // Deleting a spell's item deletes the spell.
      if (gone.spellId) next.spells = next.spells.filter((x) => x.id !== gone.spellId);
    } else throw bad('Unknown action.', 'bad_action');
    return normalizeSheet(next);
  }

  if (list === 'enhancements') {
    const arr = next.enhancements;
    if (action === 'add') {
      if (arr.length >= MAX_ENHANCEMENTS) throw bad('Too many Enhancements.', 'limit');
      arr.push(normalizeEnhancement(p.enhancement, randomUUID()));
      arr[arr.length - 1].id = randomUUID();
    } else if (action === 'update') {
      const i = find(arr, p.id);
      arr[i] = { ...normalizeEnhancement(p.enhancement, p.id), id: p.id };
    } else if (action === 'remove') {
      arr.splice(find(arr, p.id), 1);
    } else throw bad('Unknown action.', 'bad_action');
    return normalizeSheet(next);
  }

  if (list === 'effectDefs') {
    const arr = next.effectDefs;
    if (action === 'add') {
      if (arr.length >= MAX_EFFECTS_LIBRARY) throw bad('Too many Effects.', 'limit');
      const e = normalizeDefinition(p.effect, randomUUID());
      e.id = randomUUID();
      arr.push(e);
    } else if (action === 'update') {
      const i = find(arr, p.id);
      arr[i] = { ...normalizeDefinition(p.effect, p.id), id: p.id };
    } else if (action === 'remove') {
      arr.splice(find(arr, p.id), 1);
    } else throw bad('Unknown action.', 'bad_action');
    return normalizeSheet(next);
  }

  if (list === 'attackPresets') {
    const arr = next.attackPresets;
    if (action === 'add') {
      const preset = normalizePreset(p.preset, randomUUID());
      if (!preset) throw bad('That attack cannot be saved as a preset.');
      preset.id = randomUUID();
      if (arr.some((x) => presetKey(x) === presetKey(preset))) return normalizeSheet(next); // already saved
      if (arr.length >= MAX_PRESETS) throw bad('Too many presets.', 'limit');
      arr.push(preset);
    } else if (action === 'rename') {
      const name = typeof p.name === 'string' ? p.name.trim().slice(0, MAX_PRESET_NAME) : '';
      if (!name) throw bad('A name is required.', 'bad_name');
      arr[find(arr, p.id)].name = name;
    } else if (action === 'remove') {
      arr.splice(find(arr, p.id), 1);
    } else throw bad('Unknown action.', 'bad_action');
    return normalizeSheet(next);
  }

  if (list === 'helpDice') {
    if (action === 'add') {
      if (!HELP_SIDES.includes(p.sides)) throw bad('Choose a die from d4 to d12.');
      if (next.helpDice.length >= MAX_HELP) throw bad('A character holds at most {max} Help Dice.', 'limit', { max: MAX_HELP });
      next.helpDice.push(p.sides);
    } else if (action === 'remove') {
      if (!isInt(p.index) || p.index < 0 || p.index >= next.helpDice.length) throw bad('That die is no longer there.', 'not_found');
      next.helpDice.splice(p.index, 1);
    } else throw bad('Unknown action.', 'bad_action');
    return normalizeSheet(next);
  }

  if (list === 'spellDrafts') {
    const arr = next.spellDrafts;
    if (action === 'add') {
      if (arr.length >= MAX_SPELLS) throw bad('Too many spells.', 'limit');
      const d = normalizeDraft({ ...p.draft, id: undefined }, randomUUID());
      d.id = randomUUID();
      d.name = name(p.draft?.name);
      arr.push(d);
    } else if (action === 'update') {
      const i = find(arr, p.id);
      name(p.draft?.name);
      arr[i] = { ...normalizeDraft(p.draft, p.id), id: p.id };
      // A crafted spell always shows the rows of the draft it came from, for the Circles the spell has, as long as they still read and
      // name a Spell Stone (see shared/fineTuning.js): a draft edited into a broken row leaves its spells as they were.
      // Its Ether follows the same way, as long as the draft's Circles are balanced (shared/ether.js).
      for (const sp of next.spells) if (sp.draftId === p.id) followDraft(sp, arr[i]);
    } else if (action === 'remove') {
      arr.splice(find(arr, p.id), 1);
    } else throw bad('Unknown action.', 'bad_action');
    return normalizeSheet(next);
  }

  throw bad('Unknown list.', 'bad_list');
}

// Item transfer helpers: the item leaves one sheet and arrives on another with
// a fresh id (same-named items are distinct, never merged).
export function takeItem(sheet, itemId) {
  const next = structuredClone(sheet);
  const [item] = next.items.splice(find(next.items, itemId), 1);
  item.equipped = null; // it comes off whoever gives it away
  // A spell's item takes its spell along (off this Arcane tab, onto the receiver's).
  if (item.spellId) {
    item.spell = next.spells.find((x) => x.id === item.spellId) ?? null;
    next.spells = next.spells.filter((x) => x.id !== item.spellId);
  }
  return { sheet: normalizeSheet(next), item };
}

export function giveItem(sheet, item) {
  const next = structuredClone(sheet);
  if (next.items.length >= MAX_ITEMS) throw bad('Too many items.', 'limit');
  const { spell, ...rest } = structuredClone(item);
  if (spell) {
    if (next.spells.length >= MAX_SPELLS) throw bad('Too many spells.', 'limit');
    const id = randomUUID();
    next.spells.push({ ...spell, id });
    next.items.push({ ...rest, id: randomUUID(), spellId: id });
  } else next.items.push({ ...rest, id: randomUUID(), spellId: null });
  return normalizeSheet(next);
}

// ---- Storage --------------------------------------------------------------

const chains = new Map();

// Serialises read-modify-write cycles per character so two devices editing at
// the same moment cannot overwrite each other's change.
export function withLock(id, fn) {
  const prev = chains.get(id) ?? Promise.resolve();
  const run = prev.then(fn, fn);
  const tail = run.catch(() => {});
  chains.set(id, tail);
  tail.then(() => {
    if (chains.get(id) === tail) chains.delete(id);
  });
  return run;
}

const SHEET = 'SELECT sheet FROM characters WHERE id = ?';
async function readSheet(db, id) {
  const r = await db.execute({ sql: SHEET, args: [id] });
  if (!r.rows.length) throw new AppError('not_found', 'That character no longer exists.');
  const json = r.rows[0].sheet ?? '{}';
  let raw = {};
  try {
    raw = JSON.parse(json);
  } catch {}
  return { json, sheet: normalizeSheet(raw) };
}
export const getSheet = async (db, id) => (await readSheet(db, id)).sheet;

export async function saveSheet(db, id, sheet) {
  const json = JSON.stringify(sheet);
  const { rowsAffected } = await db.execute({ sql: 'UPDATE characters SET sheet = ? WHERE id = ?', args: [json, id] });
  if (rowsAffected) db.remember?.({ sql: SHEET, args: [id] }, [{ sheet: json }]);
}

// Told the sheet as it was before each change (the board animations compare against it, see server/fx.js).
let beforeChange = null;
export function watchSheetChanges(fn) {
  beforeChange = fn;
}

// Read, change, save: returns the saved sheet.
export function updateSheet(db, id, fn) {
  return withLock(id, async () => {
    const { json, sheet: prev } = await readSheet(db, id);
    beforeChange?.(id, prev);
    // Healing joins the points to place on the body; an HP loss the change did not put on a body part itself lands on a random one
    // (shared/body.js).
    const next = recordUnplaced(prev, settleHealing(prev, await fn(prev)));
    if (JSON.stringify(next) !== json) await saveSheet(db, id, next); // nothing changed: nothing to write
    return next;
  });
}

// Fine Tuning balance (0.2.19, see the README) made every earlier Spell Draft and Created Spell invalid, so they are deleted once, at the
// first boot after the update (a row in `meta` remembers it). Learned Spells, stones and everything else stay.
const FT_CLEAR_KEY = 'fine_tuning_v1_cleared';
export async function clearPreBalanceSpells(db) {
  const have = await db.execute({ sql: 'SELECT value FROM meta WHERE key = ?', args: [FT_CLEAR_KEY] });
  if (have.rows.length) return 0;
  const rows = await db.execute('SELECT id, sheet FROM characters');
  let changed = 0;
  for (const r of rows.rows) {
    let raw = {};
    try {
      raw = JSON.parse(r.sheet ?? '{}');
    } catch {}
    const drafts = Array.isArray(raw.spellDrafts) ? raw.spellDrafts.length : 0;
    const spells = Array.isArray(raw.spells) ? raw.spells : [];
    const keep = spells.filter((sp) => sp?.learned);
    if (!drafts && keep.length === spells.length) continue;
    await saveSheet(db, r.id, normalizeSheet({ ...raw, spellDrafts: [], spells: keep }));
    changed++;
  }
  await db.execute({ sql: 'INSERT OR IGNORE INTO meta (key, value) VALUES (?, ?)', args: [FT_CLEAR_KEY, '1'] });
  return changed;
}
