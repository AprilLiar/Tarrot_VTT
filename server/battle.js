import { normalizeScript } from '../shared/scripts.js';
import { parseCrop } from '../shared/crop.js';
import { AppError } from './errors.js';
import { membersOf } from '../shared/templates.js';
import { MAP_MARGIN } from '../shared/board.js';
import { hasSelectedCard } from '../shared/manifest.js';
import * as scenes from './scenes.js';
import { combatView } from './combat.js';
import * as sheets from './sheet.js';
import * as roster from './roster.js';
import { effectiveMovement } from '../shared/effects.js';
import { tokenDistance } from '../shared/arcane.js';
import { STAND_COST, STATUS_NAMES, extraPerSpace, moveLimits, refusedStep, rootedBy } from '../shared/status-rules.js';

// Battle mode: tokens on a square grid over the scene's battle picture, shared
// drawings and spell templates, and the movement rules.
//
// Positions are cells (col, row) counted from the grid's top left corner: whole cells while the scene's grid is on, and anywhere (to
// a hundredth of a cell) while it is off.
// A token of size N covers N x N cells, with (col, row) as its top left cell.

export const BATTLE_SCHEMA = [
  `CREATE TABLE IF NOT EXISTS battle_tokens (
     id INTEGER PRIMARY KEY AUTOINCREMENT,
     scene_id INTEGER NOT NULL,
     character_id INTEGER,
     temp_npc_id INTEGER,
     picture_id INTEGER,
     col INTEGER NOT NULL DEFAULT 0,
     row INTEGER NOT NULL DEFAULT 0,
     hidden INTEGER NOT NULL DEFAULT 0,
     bank INTEGER NOT NULL DEFAULT 0,
     diagonals INTEGER NOT NULL DEFAULT 0,
     CHECK ((character_id IS NULL) != (temp_npc_id IS NULL))
   )`,
  `CREATE TABLE IF NOT EXISTS battle_marks (
     id INTEGER PRIMARY KEY AUTOINCREMENT,
     scene_id INTEGER NOT NULL,
     kind TEXT NOT NULL,
     data TEXT NOT NULL
   )`,
];

const n = (v) => (v == null ? null : Number(v));
const ownerColumn = (o) => (o.kind === 'character' ? 'character_id' : 'temp_npc_id');
const clampSize = (v) => (Number.isInteger(v) && v >= 1 && v <= scenes.SIZE_MAX ? v : 1);

// ---- Tokens ---------------------------------------------------------------------

// A character at 0 HP or less (with a maximum set) is down: its token sinks and greys (see the README, "Board animations").
function sheetDown(json) {
  try {
    const hp = JSON.parse(json ?? '{}').hp ?? {};
    return (hp.max ?? 0) > 0 && (hp.current ?? 0) <= 0;
  } catch {
    return false;
  }
}

function sheetSize(json) {
  try {
    return clampSize(JSON.parse(json ?? '{}').size);
  } catch {
    return 1;
  }
}

// The statuses a character has, as the icons on its token show them: [{ key, stacks }], in the order they were first applied
// (the order of the sheet's groups). Temporary NPCs have none.
export function tokenStatuses(json) {
  try {
    const sheet = JSON.parse(json ?? '{}');
    const totals = sheet.statuses ?? {};
    const keys = [];
    for (const g of sheet.statusGroups ?? []) if (totals[g.key] > 0 && !keys.includes(g.key)) keys.push(g.key);
    for (const k of Object.keys(totals)) if (totals[k] > 0 && !keys.includes(k)) keys.push(k);
    return keys.map((key) => ({ key, stacks: totals[key] }));
  } catch {
    return [];
  }
}

// The Effects a character has, as the icons on its token show them: [{ id, name, icon }] in the order they were put on.
export function tokenEffects(json) {
  try {
    return (JSON.parse(json ?? '{}').effects ?? []).map((e) => ({ id: e.id, name: e.name, icon: e.icon ?? '' }));
  } catch {
    return [];
  }
}

// The Manifestation a character is casting, or null.
export function tokenCast(json) {
  try {
    return JSON.parse(json ?? '{}').cast ?? null;
  } catch {
    return null;
  }
}

// A token's picture: a character's custom token (`ctoken`) when it has one; otherwise the default token is made (in the browser) from the
// picture the character shows on this scene's stage, or from its first picture when it is not on the stage.
const OWNS = (a) => `((t.character_id IS NOT NULL AND ${a}.character_id = t.character_id) OR (t.temp_npc_id IS NOT NULL AND ${a}.temp_npc_id = t.temp_npc_id))`;
const TOKEN_SQL = `SELECT t.id, t.scene_id, t.character_id, t.temp_npc_id, t.picture_id, t.col, t.row, t.hidden, t.bank, t.diagonals, t.height, t.excluded,
                          c.name AS cname, c.type AS ctype, c.sheet AS csheet, c.portrait_image_id AS cportrait, c.token_image_id AS ctoken, c.portrait_crop AS cpcrop, c.token_crop AS ctcrop,
                          tn.name AS tname, tn.size AS tsize, tn.is_prop AS tprop,
                          COALESCE(
                            (SELECT sp.image_id FROM stage_summons s JOIN pictures sp ON sp.id = s.picture_id WHERE s.scene_id = t.scene_id AND ${OWNS('s')} LIMIT 1),
                            (SELECT fp.image_id FROM pictures fp WHERE ${OWNS('fp')} ORDER BY fp.position, fp.id LIMIT 1)
                          ) AS image_id,
                          (SELECT s.script FROM stage_summons s WHERE s.scene_id = t.scene_id AND ${OWNS('s')} LIMIT 1) AS script,
                          (SELECT s.silhouette FROM stage_summons s WHERE s.scene_id = t.scene_id AND ${OWNS('s')} LIMIT 1) AS silhouette
                   FROM battle_tokens t
                   LEFT JOIN characters c ON c.id = t.character_id
                   LEFT JOIN temp_npcs tn ON tn.id = t.temp_npc_id`;

function toToken(r, targets) {
  const isChar = r.character_id != null;
  const ownerId = Number(isChar ? r.character_id : r.temp_npc_id);
  return {
    id: Number(r.id),
    sceneId: Number(r.scene_id),
    ownerKind: isChar ? 'character' : 'temp_npc',
    ownerId,
    kind: isChar ? (r.ctype === 'pc' ? 'pc' : 'npc') : Number(r.tprop) === 1 ? 'prop' : 'npc',
    name: (isChar ? r.cname : r.tname) ?? '?',
    // The race script of the character's figure on this scene's stage (shared/scripts.js): its token's name is shown in it too.
    script: normalizeScript(r.script),
    // Its figure is a silhouette: nobody but the GM gets its name (listTokens).
    silhouette: Number(r.silhouette ?? 0) === 1,
    size: isChar ? sheetSize(r.csheet) : clampSize(Number(r.tsize)),
    col: Number(r.col),
    row: Number(r.row),
    pictureId: n(r.picture_id),
    // The picture the default token is cut from (see TOKEN_SQL), and a character's custom token, which is drawn instead when it is set.
    imageId: r.image_id ?? null,
    tokenImageId: isChar ? (r.ctoken ?? null) : null,
    // A character's Portrait (the combat order shows it before the token's picture).
    portraitImageId: isChar ? (r.cportrait ?? null) : null,
    // Crops (shared/crop.js): the Portrait's round thumbnail, and the default token's cut.
    portraitCrop: isChar ? parseCrop(r.cpcrop) : null,
    tokenCrop: isChar ? parseCrop(r.ctcrop) : null,
    hidden: Number(r.hidden) === 1,
    // Left out of combat (scenery): Start combat skips it and it has no initiative.
    excluded: Number(r.excluded ?? 0) === 1,
    down: isChar ? sheetDown(r.csheet) : false,
    bank: Number(r.bank),
    diagonals: Number(r.diagonals),
    // Spaces the character is in the air (shown above the token).
    height: Number(r.height ?? 0),
    statuses: isChar ? tokenStatuses(r.csheet) : [],
    effects: isChar ? tokenEffects(r.csheet) : [],
    // The Manifestation it is casting (shared/manifest.js), as buildBattle shows it.
    cast: isChar ? tokenCast(r.csheet) : null,
    // A selected Tarot Card: a gold star beside the name (what the card says is asked for with `tarot:peek`).
    tarot: isChar ? hasSelectedCard(r.csheet) : false,
    // Characters that currently have this token targeted (set from the remote).
    // Who has this token targeted ('gm' or 'pc:<id>', see targetKey), in the order they targeted it (each shows a marker in their colour).
    targetedBy: targets
      ? [...targets.entries()]
          .filter(([, set]) => set.has(Number(r.id)))
          .map(([who]) => who)
          .sort((a, b) => (targets.order?.get(`${a}|${r.id}`) ?? 0) - (targets.order?.get(`${b}|${r.id}`) ?? 0))
      : [],
  };
}

export async function listTokens(db, sceneId, { forGm, targets } = {}) {
  const r = await db.execute({ sql: `${TOKEN_SQL} WHERE t.scene_id = ? ORDER BY t.id`, args: [sceneId] });
  const tokens = r.rows.map((row) => toToken(row, targets));
  return forGm ? tokens : tokens.filter((t) => !t.hidden).map((t) => (t.silhouette ? { ...t, name: scenes.SILHOUETTE_NAME } : t));
}

export async function getToken(db, id) {
  if (!Number.isInteger(id)) throw new AppError('bad_id', 'Invalid token.');
  const r = await db.execute({ sql: `${TOKEN_SQL} WHERE t.id = ?`, args: [id] });
  if (!r.rows.length) throw new AppError('not_found', 'That token is no longer on the map.');
  return toToken(r.rows[0]);
}

export async function tokenForCharacter(db, sceneId, characterId) {
  const r = await db.execute({ sql: `${TOKEN_SQL} WHERE t.scene_id = ? AND t.character_id = ?`, args: [sceneId, characterId] });
  return r.rows.length ? toToken(r.rows[0]) : null;
}

export async function activeBattleScene(db) {
  const id = await scenes.getActiveSceneId(db);
  if (id == null) throw new AppError('no_scene', 'There is no active scene.');
  const scene = await scenes.getScene(db, id);
  if (!scene.battleImageId || !scene.battleAspect) throw new AppError('no_battle_map', 'This scene has no battle map yet.');
  return scene;
}

// With the grid on a token stands on whole squares; with it off it may stand anywhere on the map (to a hundredth of a square).
export const roundFree = (v) => Math.round(v * 100) / 100;
const isNumber = (v) => typeof v === 'number' && Number.isFinite(v);
const inBounds = (scene, size, col, row) => {
  const { cols, rows } = scenes.gridSize(scene);
  const fits = scene.showGrid ? Number.isInteger(col) && Number.isInteger(row) : isNumber(col) && isNumber(row);
  // The board reaches MAP_MARGIN squares past the picture's grid on every side.
  return fits && col >= -MAP_MARGIN && row >= -MAP_MARGIN && col + size <= cols + MAP_MARGIN && row + size <= rows + MAP_MARGIN;
};

// The first free spot scanning from the top left, so a new token never lands on another.
function freeSpot(scene, tokens, size) {
  const { cols, rows } = scenes.gridSize(scene);
  const taken = (c, r) => tokens.some((t) => c < t.col + t.size && t.col < c + size && r < t.row + t.size && t.row < r + size);
  for (let r = 0; r + size <= rows; r++) for (let c = 0; c + size <= cols; c++) if (!taken(c, r)) return { col: c, row: r };
  return { col: 0, row: 0 };
}

// Where a token goes when the GM taps the map at (u, v) (fractions of the picture): centred on the tap, snapped to the squares with the grid
// on (to a hundredth of a square with it off), and kept on the map.
function spotAt(scene, size, u, v) {
  const { cols, rows } = scenes.gridSize(scene);
  const { cell, ox, oy } = scene.grid;
  const place = scene.showGrid ? Math.round : roundFree;
  const col = place((u - ox) / cell - size / 2);
  const row = place((v - oy) / (cell * scene.battleAspect) - size / 2);
  return { col: Math.max(-MAP_MARGIN, Math.min(col, cols - size + MAP_MARGIN)), row: Math.max(-MAP_MARGIN, Math.min(row, rows - size + MAP_MARGIN)) };
}

// `at` ({ u, v }): where the GM tapped the map; without it, the first free square.
export async function addToken(db, owner, pictureId, at = null) {
  const scene = await activeBattleScene(db);
  await scenes.requireOwner(db, owner);
  const pictures = await scenes.listPictures(db, owner);
  // A custom token is enough without any picture.
  const custom = owner.kind === 'character' ? (await roster.getCharacter(db, owner.id))?.tokenImageId : null;
  if (!pictures.length && !custom) throw new AppError('no_picture', 'Add a picture first.');
  let picture = pictures[0] ?? null;
  if (pictureId != null) {
    picture = pictures.find((p) => p.id === pictureId);
    if (!picture) throw new AppError('bad_id', 'That picture does not belong to this character.');
  }
  const exists = await db.execute({
    sql: `SELECT id FROM battle_tokens WHERE scene_id = ? AND ${ownerColumn(owner)} = ?`,
    args: [scene.id, owner.id],
  });
  if (exists.rows.length) throw new AppError('already_on_map', 'Already on the map.');
  const tokens = await listTokens(db, scene.id, { forGm: true });
  // The size comes from the sheet (or the temp NPC), so ask what the token would look like.
  const size = owner.kind === 'character' ? (await sheets.getSheet(db, owner.id)).size : (await scenes.listTempNpcs(db)).find((t) => t.id === owner.id)?.size ?? 1;
  const spot = at && isNumber(at.u) && isNumber(at.v) ? spotAt(scene, size, at.u, at.v) : freeSpot(scene, tokens, size);
  const r = await db.execute({
    sql: `INSERT INTO battle_tokens (scene_id, ${ownerColumn(owner)}, picture_id, col, row) VALUES (?, ?, ?, ?, ?)`,
    args: [scene.id, owner.id, picture?.id ?? null, spot.col, spot.row],
  });
  return Number(r.lastInsertRowid);
}

export async function removeToken(db, id) {
  await getToken(db, id);
  await db.execute({ sql: 'DELETE FROM battle_tokens WHERE id = ?', args: [id] });
}

// Dragging: free, and never touches AP or Movement. With the grid off the spot is kept as sent (to a hundredth of a square).
export async function placeToken(db, id, col, row) {
  const token = await getToken(db, id);
  const scene = await scenes.getScene(db, token.sceneId);
  if (!scene.showGrid && isNumber(col) && isNumber(row)) {
    col = roundFree(col);
    row = roundFree(row);
  }
  if (!inBounds(scene, token.size, col, row)) throw new AppError('out_of_bounds', 'That is off the map.');
  await db.execute({ sql: 'UPDATE battle_tokens SET col = ?, row = ? WHERE id = ?', args: [col, row, id] });
  await followTemplates(db, { ...token, col, row });
}

// Areas made from a token with "Follow Token" move with it: their origin is the token's centre.
async function followTemplates(db, token) {
  for (const m of await listMarks(db, token.sceneId)) {
    if (m.kind !== 'template' || !m.follow || m.selfTokenId !== token.id) continue;
    const x = token.col + token.size / 2;
    const y = token.row + token.size / 2;
    if (x !== m.x || y !== m.y) await updateTemplate(db, m.id, { x, y });
  }
}

export const HEIGHT_MAX = 99;

// `height` sets the number of Spaces; `heightBy` (-1 or 1, from the Up and Down buttons) changes it by one in a single database statement,
// so quick taps never lose a step however slow the screen is to catch up. The result stays between 0 and HEIGHT_MAX.
export async function updateToken(db, id, { pictureId, hidden, height, heightBy, excluded }) {
  const token = await getToken(db, id);
  if (pictureId !== undefined) {
    const pictures = await scenes.listPictures(db, { kind: token.ownerKind, id: token.ownerId });
    if (!pictures.some((p) => p.id === pictureId)) throw new AppError('bad_id', 'That picture does not belong to this character.');
    await db.execute({ sql: 'UPDATE battle_tokens SET picture_id = ? WHERE id = ?', args: [pictureId, id] });
  }
  if (hidden !== undefined) {
    if (typeof hidden !== 'boolean') throw new AppError('bad_value', 'Hidden must be true or false.');
    await db.execute({ sql: 'UPDATE battle_tokens SET hidden = ? WHERE id = ?', args: [hidden ? 1 : 0, id] });
  }
  if (excluded !== undefined) {
    if (typeof excluded !== 'boolean') throw new AppError('bad_value', 'Leave out of combat must be true or false.');
    await db.execute({ sql: 'UPDATE battle_tokens SET excluded = ? WHERE id = ?', args: [excluded ? 1 : 0, id] });
  }
  if (height !== undefined) {
    if (!Number.isInteger(height) || height < 0 || height > HEIGHT_MAX) throw new AppError('bad_value', 'Height must be from 0 to {max} Spaces.', { max: HEIGHT_MAX });
    await db.execute({ sql: 'UPDATE battle_tokens SET height = ? WHERE id = ?', args: [height, id] });
  }
  if (heightBy !== undefined) {
    if (heightBy !== 1 && heightBy !== -1) throw new AppError('bad_value', 'A height step is one Space up or down.');
    await db.execute({ sql: 'UPDATE battle_tokens SET height = MIN(?, MAX(0, height + ?)) WHERE id = ?', args: [HEIGHT_MAX, heightBy, id] });
  }
}

export async function clearBank(db, id) {
  await getToken(db, id);
  await db.execute({ sql: 'UPDATE battle_tokens SET bank = 0, diagonals = 0 WHERE id = ?', args: [id] });
}

// After a new grid or picture, keep every token on the map.
export async function clampTokens(db, sceneId) {
  const scene = await scenes.getScene(db, sceneId);
  const { cols, rows } = scenes.gridSize(scene);
  const tokens = await listTokens(db, sceneId, { forGm: true });
  for (const t of tokens) {
    const col = Math.max(-MAP_MARGIN, Math.min(t.col, cols - t.size + MAP_MARGIN));
    const row = Math.max(-MAP_MARGIN, Math.min(t.row, rows - t.size + MAP_MARGIN));
    if (col !== t.col || row !== t.row) {
      await db.execute({ sql: 'UPDATE battle_tokens SET col = ?, row = ? WHERE id = ?', args: [col, row, t.id] });
      await followTemplates(db, { ...t, col, row });
    }
  }
}

// ---- Movement rules --------------------------------------------------------------

// A straight step costs 1. Diagonal steps alternate: the first costs 1, the second 2, and so on.
export function stepCost(diagonals, dc, dr) {
  if (dc !== 0 && dr !== 0) return { cost: diagonals % 2 === 0 ? 1 : 2, diagonals: diagonals + 1 };
  return { cost: 1, diagonals };
}

// Works out one step of the D-pad.
//  - free (the checkbox, or outside the character's own turn): nothing is spent.
//  - otherwise the step is paid from the banked Movement; if that is not enough, AP is spent
//    to bank more (each AP banks `movement` squares), but only after the player confirms.
// -> { free } | { needsConfirm, aps, movement } | { bank, diagonals, apSpent, cost }
// `extra`: what each Space costs on top (Slowed, Prone, Blinded; shared/status-rules.js).
export function planMove({ bank, diagonals, movement, ap, extra = 0 }, { dc, dr, free, confirmAp }) {
  if (free) return { free: true };
  const step = stepCost(diagonals, dc, dr);
  const nextDiagonals = step.diagonals;
  const cost = step.cost + extra;
  if (bank >= cost) return { bank: bank - cost, diagonals: nextDiagonals, apSpent: 0, cost };
  if (movement <= 0) throw new AppError('no_movement', 'This character has no Movement.');
  const aps = Math.ceil((cost - bank) / movement);
  if (aps > ap) throw new AppError('no_ap', 'Not enough AP left to move.');
  if (!confirmAp) return { needsConfirm: true, aps, movement: aps * movement, cost };
  return { bank: bank + aps * movement - cost, diagonals: nextDiagonals, apSpent: aps, cost };
}

// The statuses that stop a character's own move (0.2.37, decided; shared/status-rules.js): Immobilized, Grappled, Restrained and
// everything that keeps it from acting refuse any step; Tethered refuses going beyond its tether; Frightened refuses ending closer to its
// source, Terrified anything but ending farther away. `to` is { col, row }; `gridOff` measures in straight lines.
export async function checkStepRules(db, token, sheet, to, gridOff = false) {
  const rooted = rootedBy(sheet.statuses);
  if (rooted) throw new AppError('cannot_move', '{name} is {status} and cannot move.', { name: token.name, status: { t: STATUS_NAMES[rooted] } });
  const limits = moveLimits(sheet.statusGroups);
  if (!limits.length) return;
  const places = new Map();
  for (const l of limits) {
    try {
      if (l.tether?.tokenId != null) places.set(`t${l.tether.tokenId}`, await getToken(db, l.tether.tokenId));
      if (l.by != null) places.set(`c${l.by}`, await tokenForCharacter(db, token.sceneId, l.by));
    } catch {
      // A tether token that has left the map no longer holds.
    }
  }
  const refused = refusedStep(limits, {
    from: token,
    to: { ...token, col: to.col, row: to.row },
    dist: (a, b) => tokenDistance(a, b, gridOff),
    placeOf: (q) => (q.tokenId != null ? places.get(`t${q.tokenId}`) : places.get(`c${q.characterId}`)) ?? null,
  });
  if (refused) throw new AppError('cannot_move', refused.key, refused.params);
}

// Standing up from Prone (0.2.37): on its own turn it costs STAND_COST Movement, paid like a step (banked Movement first, then AP after a
// confirmation); outside its turn it is free. Prone is taken off. -> { stood } | { needsConfirm: { aps, movement } }
export async function standUp(db, { characterId, token, isOwnTurn, confirmAp }) {
  return sheets.withLock(characterId, async () => {
    const sheet = await sheets.getSheet(db, characterId);
    if (!sheet.statuses?.prone) throw new AppError('bad_value', 'This character is not Prone.');
    const rooted = rootedBy(sheet.statuses);
    if (rooted) throw new AppError('cannot_move', '{name} is {status} and cannot move.', { name: token?.name ?? '', status: { t: STATUS_NAMES[rooted] } });
    const next = structuredClone(sheet);
    let bank = null;
    if (isOwnTurn && token) {
      const movement = effectiveMovement(sheet);
      const have = token.bank ?? 0;
      let aps = 0;
      if (have < STAND_COST) {
        if (movement <= 0) throw new AppError('no_movement', 'This character has no Movement.');
        aps = Math.ceil((STAND_COST - have) / movement);
        if (aps > sheet.ap.current) throw new AppError('no_ap', 'Not enough AP left to move.');
        if (!confirmAp) return { needsConfirm: { aps, movement: aps * movement } };
      }
      bank = have + aps * movement - STAND_COST;
      next.ap.current -= aps;
    }
    next.statusGroups = (next.statusGroups ?? []).filter((g) => g.key !== 'prone');
    next.statuses = { ...next.statuses };
    delete next.statuses.prone;
    const saved = sheets.normalizeSheet(next);
    await sheets.saveSheet(db, characterId, saved);
    if (bank != null) await db.execute({ sql: 'UPDATE battle_tokens SET bank = ? WHERE id = ?', args: [bank, token.id] });
    return { stood: true, sheet: saved };
  });
}

// Where one D-pad step takes a token (the same rule as moveStep).
export function stepDestination(scene, token, dc, dr) {
  return { col: scene.showGrid ? Math.round(token.col) + dc : roundFree(token.col + dc), row: scene.showGrid ? Math.round(token.row) + dr : roundFree(token.row + dr) };
}

// One D-pad step for a character's token. `isOwnTurn` is decided by the combat tracker
// (null when there is no combat: every move is free then).
export async function moveStep(db, { token, dc, dr, freeChecked, confirmAp, isOwnTurn }) {
  if (![-1, 0, 1].includes(dc) || ![-1, 0, 1].includes(dr) || (dc === 0 && dr === 0)) {
    throw new AppError('bad_value', 'A step is one square in one of eight directions.');
  }
  const scene = await scenes.getScene(db, token.sceneId);
  // One square from where the token stands. With the grid on a token that was left between squares first counts as standing on its
  // nearest square (a step snaps it back); with the grid off it keeps its offset.
  const col = scene.showGrid ? Math.round(token.col) + dc : roundFree(token.col + dc);
  const row = scene.showGrid ? Math.round(token.row) + dr : roundFree(token.row + dr);
  if (!inBounds(scene, token.size, col, row)) throw new AppError('out_of_bounds', 'That is off the map.');

  // On its own turn the character's statuses decide whether it may go there at all (even a free step).
  if (isOwnTurn && token.ownerKind === 'character') await checkStepRules(db, token, await sheets.getSheet(db, token.ownerId), { col, row }, !scene.showGrid);

  // Only a character on its own turn pays for movement; anyone else moves free.
  const free = freeChecked === true || !isOwnTurn || token.ownerKind !== 'character';
  if (free) {
    await db.execute({ sql: 'UPDATE battle_tokens SET col = ?, row = ? WHERE id = ?', args: [col, row, token.id] });
    await followTemplates(db, { ...token, col, row });
    return { moved: true, free: true };
  }

  return sheets.withLock(token.ownerId, async () => {
    const sheet = await sheets.getSheet(db, token.ownerId);
    const plan = planMove({ bank: token.bank, diagonals: token.diagonals, movement: effectiveMovement(sheet), ap: sheet.ap.current, extra: extraPerSpace(sheet.statuses, sheet.statusGroups).extra }, { dc, dr, free: false, confirmAp });
    if (plan.needsConfirm) return { moved: false, needsConfirm: { aps: plan.aps, movement: plan.movement } };
    if (plan.apSpent > 0) {
      const next = structuredClone(sheet);
      next.ap.current -= plan.apSpent;
      await sheets.saveSheet(db, token.ownerId, sheets.normalizeSheet(next));
    }
    await db.execute({
      sql: 'UPDATE battle_tokens SET col = ?, row = ?, bank = ?, diagonals = ? WHERE id = ?',
      args: [col, row, plan.bank, plan.diagonals, token.id],
    });
    await followTemplates(db, { ...token, col, row });
    return { moved: true, free: false, apSpent: plan.apSpent, sheetChanged: plan.apSpent > 0 };
  });
}

// ---- Drawings and templates --------------------------------------------------------

export const MAX_MARKS = 300;
const HEX = /^#[0-9a-fA-F]{6}$/;
const SHAPES = ['circle', 'cone', 'arc', 'line', 'square'];
const bad = (m) => new AppError('bad_mark', m);

// Where a drawing or a ping may lie, in shares of the picture: the grid and the ring of MAP_MARGIN squares around it.
export function boardBounds(scene) {
  const { cols, rows } = scenes.gridSize(scene);
  const { cell, ox, oy } = scene.grid;
  const cellH = cell * scene.battleAspect;
  return { x0: Math.min(0, ox - MAP_MARGIN * cell), x1: Math.max(1, ox + (cols + MAP_MARGIN) * cell), y0: Math.min(0, oy - MAP_MARGIN * cellH), y1: Math.max(1, oy + (rows + MAP_MARGIN) * cellH) };
}
const onPicture = { x0: 0, x1: 1, y0: 0, y1: 1 };
export const onBoard = (b, x, y) => [x, y].every((v) => typeof v === 'number' && Number.isFinite(v)) && x >= b.x0 && x <= b.x1 && y >= b.y0 && y <= b.y1;

// `bounds`: see boardBounds; `free`: the grid is off, so an area stays exactly where it was put (otherwise on whole or half squares).
export function cleanMark(kind, data, { bounds = onPicture, free = false } = {}) {
  if (!data || typeof data !== 'object') throw bad('Invalid mark.');
  if (kind === 'draw') {
    const { color, width, points } = data;
    if (!HEX.test(color ?? '')) throw bad('Invalid colour.');
    if (!(typeof width === 'number' && width >= 1 && width <= 16)) throw bad('Invalid line width.');
    if (!Array.isArray(points) || points.length < 2 || points.length > 500) throw bad('A line needs 2 to 500 points.');
    const pts = points.map((p) => {
      if (!Array.isArray(p) || p.length !== 2 || !onBoard(bounds, p[0], p[1])) throw bad('Points must lie on the map.');
      return [Math.round(p[0] * 10000) / 10000, Math.round(p[1] * 10000) / 10000];
    });
    return { color, width, points: pts };
  }
  if (kind === 'template') {
    const { shape, x, y, size, angle, color } = data;
    // "From Token": the token the area was made from (its "self"), whether the area includes it, and whether the area follows it.
    const selfTokenId = Number.isInteger(data.selfTokenId) && data.selfTokenId > 0 ? data.selfTokenId : null;
    if (!SHAPES.includes(shape)) throw bad('Unknown shape.');
    if (!HEX.test(color ?? '')) throw bad('Invalid colour.');
    if (!(Number.isInteger(size) && size >= 1 && size <= 60)) throw bad('Size must be 1 to 60 squares.');
    if (![x, y].every((v) => typeof v === 'number' && Number.isFinite(v) && v >= -MAP_MARGIN - 1 && v <= 500)) throw bad('Invalid position.');
    if (!(typeof angle === 'number' && Number.isFinite(angle))) throw bad('Invalid direction.');
    const place = free ? roundFree : (v) => Math.round(v * 2) / 2;
    return {
      shape,
      x: place(x),
      y: place(y),
      size,
      angle: ((Math.round(angle) % 360) + 360) % 360,
      color,
      selfTokenId,
      includeSelf: data.includeSelf !== false,
      follow: selfTokenId != null && data.follow === true,
    };
  }
  throw bad('Unknown kind of mark.');
}

// Every area has a number among the areas of its shape on the map: the name "Arc (3)" is the shape and this number.
// A new area gets one more than the largest number of its shape ever still on the map (1 for the first), and the number
// never changes afterwards, even when the others are deleted.
const nextNumber = (marks, shape) => 1 + Math.max(0, ...marks.filter((m) => m.kind === 'template' && m.shape === shape).map((m) => m.n ?? 0));

export async function listMarks(db, sceneId) {
  const r = await db.execute({ sql: 'SELECT id, kind, data FROM battle_marks WHERE scene_id = ? ORDER BY id', args: [sceneId] });
  const marks = r.rows.map((row) => ({ id: Number(row.id), kind: row.kind, ...JSON.parse(row.data) }));
  // Areas drawn before names existed are numbered once, in the order they were drawn.
  for (const m of marks) {
    if (m.kind !== 'template' || m.n != null) continue;
    m.n = nextNumber(marks, m.shape);
    const { id, kind, ...data } = m;
    await db.execute({ sql: 'UPDATE battle_marks SET data = ? WHERE id = ?', args: [JSON.stringify(data), id] });
  }
  return marks;
}

export async function addMark(db, kind, data) {
  const scene = await activeBattleScene(db);
  const clean = cleanMark(kind, data, { bounds: boardBounds(scene), free: !scene.showGrid });
  if (kind === 'template') clean.n = nextNumber(await listMarks(db, scene.id), clean.shape);
  const count = Number((await db.execute({ sql: 'SELECT COUNT(*) AS n FROM battle_marks WHERE scene_id = ?', args: [scene.id] })).rows[0].n);
  if (count >= MAX_MARKS) throw new AppError('limit', 'At most {max} drawings and templates. Clear some first.', { max: MAX_MARKS });
  const r = await db.execute({ sql: 'INSERT INTO battle_marks (scene_id, kind, data) VALUES (?, ?, ?)', args: [scene.id, kind, JSON.stringify(clean)] });
  return Number(r.lastInsertRowid);
}

// Moves or turns an area (the GM and the Display, "Move" in the Area tool). Only the position and the direction change; the
// name (shape and number) never does.
export async function updateTemplate(db, id, patch) {
  if (!Number.isInteger(id)) throw new AppError('bad_id', 'Invalid mark.');
  const r = await db.execute({ sql: 'SELECT id, scene_id, kind, data FROM battle_marks WHERE id = ?', args: [id] });
  if (!r.rows.length || r.rows[0].kind !== 'template') throw new AppError('not_found', 'That area is not on the map.');
  const data = JSON.parse(r.rows[0].data);
  const { showGrid } = await scenes.getScene(db, Number(r.rows[0].scene_id));
  const next = cleanMark('template', { ...data, ...patch }, { free: !showGrid });
  await db.execute({ sql: 'UPDATE battle_marks SET data = ? WHERE id = ?', args: [JSON.stringify({ ...next, n: data.n }), id] });
}

export async function removeMark(db, id) {
  if (!Number.isInteger(id)) throw new AppError('bad_id', 'Invalid mark.');
  await db.execute({ sql: 'DELETE FROM battle_marks WHERE id = ?', args: [id] });
}

// The eraser. Removes the parts of every drawing that pass within `r` (picture widths) of (x, y),
// which are fractions of the picture. A drawing that is cut in the middle becomes two drawings.
// -> true when something was erased
export async function eraseMarksAt(db, { x, y, r }) {
  const ok = (v, lo, hi) => typeof v === 'number' && Number.isFinite(v) && v >= lo && v <= hi;
  const scene = await activeBattleScene(db);
  if (!onBoard(boardBounds(scene), x, y) || !ok(r, 0.001, 0.2)) throw new AppError('bad_value', 'Erase on the map.');
  const marks = (await listMarks(db, scene.id)).filter((m) => m.kind === 'draw');
  const aspect = scene.battleAspect;
  // Distances are measured in picture widths, so the eraser is round.
  const dist = (p) => Math.hypot(p[0] - x, (p[1] - y) / aspect);
  const segmentDist = (a, b) => {
    const ax = a[0] - x, ay = (a[1] - y) / aspect, bx = b[0] - x, by = (b[1] - y) / aspect;
    const dx = bx - ax, dy = by - ay;
    const len2 = dx * dx + dy * dy;
    const t = len2 === 0 ? 0 : Math.max(0, Math.min(1, -(ax * dx + ay * dy) / len2));
    return Math.hypot(ax + t * dx, ay + t * dy);
  };
  let changed = false;
  for (const m of marks) {
    const pts = m.points;
    const pieces = [];
    let cur = [];
    for (let i = 0; i < pts.length; i++) {
      const inside = dist(pts[i]) <= r;
      if (inside) {
        if (cur.length) pieces.push(cur);
        cur = [];
        continue;
      }
      cur.push(pts[i]);
      // A long segment can pass through the eraser without a point inside it: cut there too.
      if (i + 1 < pts.length && dist(pts[i + 1]) > r && segmentDist(pts[i], pts[i + 1]) <= r) {
        pieces.push(cur);
        cur = [];
      }
    }
    if (cur.length) pieces.push(cur);
    const kept = pieces.filter((p) => p.length >= 2);
    const untouched = kept.length === 1 && kept[0].length === pts.length;
    if (untouched) continue;
    changed = true;
    await db.execute({ sql: 'DELETE FROM battle_marks WHERE id = ?', args: [m.id] });
    for (const piece of kept) {
      const data = { color: m.color, width: m.width, points: piece };
      await db.execute({ sql: 'INSERT INTO battle_marks (scene_id, kind, data) VALUES (?, ?, ?)', args: [scene.id, 'draw', JSON.stringify(data)] });
    }
  }
  return changed;
}

export async function clearMarks(db, kind) {
  const sceneId = await scenes.getActiveSceneId(db);
  if (sceneId == null) return;
  if (kind === 'draw' || kind === 'template') {
    await db.execute({ sql: 'DELETE FROM battle_marks WHERE scene_id = ? AND kind = ?', args: [sceneId, kind] });
  } else {
    await db.execute({ sql: 'DELETE FROM battle_marks WHERE scene_id = ?', args: [sceneId] });
  }
}

// ---- What clients see ----------------------------------------------------------------

// The characters (not props) standing in an area, by the rule of shared/templates.js.
export const tokensInArea = membersOf;

// Whose target list a character uses: a PC its own ('pc:<id>', its player's), every NPC the GM's one list ('gm').
export async function targetKey(db, characterId) {
  const c = await roster.getCharacter(db, characterId);
  return c?.type === 'pc' ? `pc:${c.id}` : 'gm';
}

// Everything a character has selected as targets: the tokens picked one by one (picking an area adds the characters inside it at that
// moment, see `battle:target_area`). Hidden tokens are included.
// `asGm`: the GM is the one acting (0.2.49, decided: targets follow who USES the action): the GM's own list, also on a PC's sheet.
export async function effectiveTargets(db, shared, characterId, { asGm = false } = {}) {
  const picked = [...(shared.targets.get(asGm ? 'gm' : await targetKey(db, characterId)) ?? [])];
  if (!picked.length) return picked;
  // Only those on the map that is up: targets left on another scene's map are not seen by anyone, so they do not count.
  const sceneId = await scenes.getActiveSceneId(db);
  if (sceneId == null) return [];
  const here = new Set((await listTokens(db, sceneId, { forGm: true })).map((t) => t.id));
  return picked.filter((id) => here.has(id));
}

// The battle part of the stage. Hidden tokens are left out for everyone but the GM.
export async function buildBattle(db, { forGm, targets, combat = null }) {
  const sceneId = await scenes.getActiveSceneId(db);
  if (sceneId == null) return null;
  const scene = await scenes.getScene(db, sceneId).catch(() => null);
  if (!scene) return null;
  const { cols, rows } = scenes.gridSize(scene);
  const [tokens, rawMarks] = await Promise.all([listTokens(db, sceneId, { forGm, targets }), listMarks(db, sceneId)]);
  const marks = rawMarks;
  // The gold circle under whoever casts a Manifestation in the running fight; the players do not read what a non-player character casts.
  const fights = (tk) => combat?.phase === 'active' && combat.order.some((e) => e.tokenId === tk.id);
  for (const tk of tokens) tk.cast = tk.cast && fights(tk) ? { turns: tk.cast.turns, done: tk.cast.done, ready: tk.cast.ready, name: forGm || tk.kind === 'pc' ? tk.cast.name : null } : null;
  return {
    imageId: scene.battleImageId,
    aspect: scene.battleAspect,
    fit: scene.battleFit,
    grid: scene.grid,
    showGrid: scene.showGrid,
    cols,
    rows,
    tokens,
    marks,
    combat: combatView(combat, tokens),
  };
}
