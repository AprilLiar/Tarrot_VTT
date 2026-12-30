import * as scenes from './scenes.js';

// The fights (see the README, "Combat tracker"). Every scene can have one: `shared.fights` (scene id -> combat, see combat.js). The one of the
// open scene is `shared.combat`; the others wait, frozen, until their scene is opened again (0.2.61, decided). They, and everybody's targets,
// are written to the database whenever they change, so a restart does not end a fight.
export const FIGHT_SCHEMA = [
  `CREATE TABLE IF NOT EXISTS battle_state (
     key TEXT PRIMARY KEY,
     value TEXT NOT NULL
   )`,
];

const TARGETS = 'targets';
const fightKey = (sceneId) => `fight:${sceneId}`;

const targetsJson = ({ targets }) => JSON.stringify({ lists: [...targets].map(([who, set]) => [who, [...set]]), order: [...(targets.order ?? [])], seq: targets.seq ?? 0 });

// Reads what was saved, once, when the server starts.
export async function loadFights(db, shared) {
  shared.fights = new Map();
  shared.savedState = new Map();
  const r = await db.execute('SELECT key, value FROM battle_state');
  for (const row of r.rows) {
    let value;
    try {
      value = JSON.parse(row.value);
    } catch {
      continue;
    }
    shared.savedState.set(row.key, row.value);
    if (row.key === TARGETS) {
      for (const [who, ids] of value.lists ?? []) shared.targets.set(who, new Set(ids));
      shared.targets.order = new Map(value.order ?? []);
      shared.targets.seq = value.seq ?? 0;
    } else if (row.key.startsWith('fight:') && value?.sceneId != null) shared.fights.set(value.sceneId, value);
  }
  shared.openScene = await scenes.getActiveSceneId(db);
  shared.combat = shared.fights.get(shared.openScene) ?? null;
}

// The fight of the scene that is open now, after another scene was opened, or this one's fight began or ended. -> whether it is another scene
export async function followScene(db, shared) {
  const sceneId = await scenes.getActiveSceneId(db);
  const moved = sceneId !== shared.openScene;
  if (moved) {
    shared.openScene = sceneId;
    shared.combat = shared.fights.get(sceneId) ?? null;
  } else if (shared.combat) shared.fights.set(shared.combat.sceneId, shared.combat);
  else shared.fights.delete(sceneId);
  return moved;
}

// Writes what changed since the last time (one write after another, nobody waits for them).
export function saveFights(db, shared) {
  const want = new Map([...shared.fights].map(([id, c]) => [fightKey(id), JSON.stringify(c)]));
  if (shared.targets.size) want.set(TARGETS, targetsJson(shared));
  const saved = shared.savedState;
  const writes = [];
  for (const [key, value] of want) if (saved.get(key) !== value) writes.push({ sql: 'INSERT INTO battle_state (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value', args: [key, value] });
  for (const key of saved.keys()) if (!want.has(key)) writes.push({ sql: 'DELETE FROM battle_state WHERE key = ?', args: [key] });
  if (!writes.length) return;
  shared.savedState = want;
  shared.saving = (shared.saving ?? Promise.resolve())
    .then(async () => {
      for (const w of writes) await db.execute(w);
    })
    .catch((err) => console.error('Saving the fights failed:', err.message));
}

// Whether a character is fighting now: turns are running in the open scene and it is in the order. Only then do its actions cost AP
// (0.2.61, decided).
export const fighting = (shared, characterId) => shared.combat?.phase === 'active' && shared.combat.order.some((e) => e.ownerKind === 'character' && e.ownerId === characterId);
export const apCost = (shared, characterId, n) => (fighting(shared, characterId) ? n : 0);

// How often a character's AP has been filled: a card gives AP back only before the next time (0.2.61, decided: within the same turn).
export const apTurn = (shared, characterId) => shared.apTurns?.get(characterId) ?? 0;
export function nextApTurn(shared, characterId) {
  shared.apTurns ??= new Map();
  shared.apTurns.set(characterId, apTurn(shared, characterId) + 1);
}

// The actions of one character run one after another, so two at once cannot both spend the same AP. Wraps a socket handler.
export const oneAtATime = (shared) => (fn) => (p) => {
  const chains = (shared.acting ??= new Map());
  const id = p.characterId;
  const run = (chains.get(id) ?? Promise.resolve()).then(() => fn(p));
  const tail = run.catch(() => {});
  chains.set(id, tail);
  tail.then(() => {
    if (chains.get(id) === tail) chains.delete(id);
  });
  return run;
};
