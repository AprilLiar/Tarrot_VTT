import * as scenes from './scenes.js';
import * as battle from './battle.js';
import { T } from '../shared/localization.js';

// Names the players must not read (0.2.61, decided). A creature the GM hid is "Someone unseen" to them, and one shown as a silhouette or
// with its name in a race's script is "???": in the chat, on the prompts and in every other text from the server. The GM always sees the
// real name. A player's own kind of character (a PC) is never renamed in the chat.
export const UNSEEN = T('Someone unseen');

// Who is unseen now: `shared.unseen` = { list: [{ name, as, characterId, tokenIds }], open: Set of names somebody visible has too }.
// Worked out again with every change of the stage.
export async function lookAround(db, shared) {
  const [stage, mode, sceneId] = await Promise.all([scenes.buildStage(db, { forGm: true }), scenes.getMode(db), scenes.getActiveSceneId(db)]);
  const tokens = sceneId == null ? [] : await battle.listTokens(db, sceneId, { forGm: true });
  const who = new Map(); // 'character:7' -> { name, pc, summon, token }
  const add = (x, where, pc) => {
    const key = `${x.ownerKind}:${x.ownerId}`;
    who.set(key, { ...who.get(key), name: x.name, characterId: x.ownerKind === 'character' ? x.ownerId : null, pc, [where]: x });
  };
  for (const s of stage.summons) add(s, 'summon', s.side === 'left');
  for (const tk of tokens) add(tk, 'token', tk.kind === 'pc');
  const list = [];
  const open = new Set();
  for (const w of who.values()) {
    if (w.pc) continue;
    // What is on the screens decides: the map in a battle, the stage in a scene; somebody only on the other one counts as it is there.
    const seen = mode === 'battle' ? (w.token ?? w.summon) : (w.summon ?? w.token);
    const veiled = w.summon?.silhouette || (w.summon && w.summon.script !== 'regular');
    const as = seen.hidden ? UNSEEN : veiled ? scenes.SILHOUETTE_NAME : null;
    if (as) list.push({ name: w.name, as, characterId: w.characterId, tokenId: w.token?.id ?? null });
    else open.add(w.name);
  }
  shared.unseen = { list, open };
}

// A name as the players may read it (`characterId`: whose it is, when known).
export function nameFor(shared, name, characterId = null) {
  const { list = [], open } = shared.unseen ?? {};
  const hit = list.find((x) => (characterId != null && x.characterId != null ? x.characterId === characterId : x.name === name && !open.has(name)));
  return hit ? hit.as : name;
}
// The same inside a longer text, such as "Orc Captain (Cleaver)".
export function textFor(shared, text) {
  const { list = [], open } = shared.unseen ?? {};
  let out = text;
  for (const x of list) if (typeof out === 'string' && !open.has(x.name)) out = out.split(x.name).join(x.as);
  return out;
}

// The names to change in a chat message, settled when it is written (somebody shown later stays unseen in what was said before).
// -> [[name, as]] or null
export function masksFor(shared, m) {
  const list = shared.unseen?.list ?? [];
  if (!list.length || !['roll', 'effects', 'text'].includes(m.type) || (m.type === 'text' && !m.key)) return null;
  const json = JSON.stringify(m);
  const masks = list
    .filter((x) => json.includes(JSON.stringify(x.name).slice(1, -1)))
    .filter((x) => !shared.unseen.open.has(x.name) || (x.characterId != null && m.characterId === x.characterId) || (m.blocks ?? []).some((b) => x.tokenId != null && b.tokenId === x.tokenId))
    .map((x) => [x.name, x.as]);
  return masks.length ? masks : null;
}

// The message as the players get it: every name in `m.masks` changed, wherever it stands on its own (a name, a parameter of a line).
export function unnamed(m) {
  if (!m.masks) return m;
  const as = new Map(m.masks);
  const plain = (s) => m.masks.reduce((text, [name, to]) => text.split(name).join(to), s);
  const walk = (v, key, inParams) => {
    if (typeof v === 'string') {
      if (key === 'text') return plain(v);
      if (!as.has(v)) return v;
      return inParams ? { t: as.get(v) } : as.get(v);
    }
    if (Array.isArray(v)) return v.map((x) => walk(x, null, false));
    if (!v || typeof v !== 'object') return v;
    if (typeof v.v === 'string' && as.has(v.v)) return { ...v, v: undefined, t: as.get(v.v) };
    return Object.fromEntries(Object.entries(v).map(([k, x]) => [k, walk(x, k, key === 'params')]));
  };
  const { masks, ...rest } = m;
  return walk(rest, null, false);
}
