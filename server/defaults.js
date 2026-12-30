import { DEFAULT_ACTIONS, DEFAULT_EFFECTS } from '../shared/basicActions.js';

// The Basic Actions and the Effects of some of them are shipped with the app, and kept in the database like the GM's own so they can be
// edited and deleted. They are put in once (a row in `meta` remembers it), so a deleted default stays deleted.
const KEY = 'defaults_seeded_v1';
const done = new WeakSet();

export async function ensureDefaults(db) {
  if (done.has(db)) return;
  const have = await db.execute({ sql: 'SELECT value FROM meta WHERE key = ?', args: [KEY] });
  if (!have.rows.length) {
    const statements = [];
    DEFAULT_EFFECTS.forEach((e, i) => statements.push({ sql: 'INSERT OR IGNORE INTO effect_defs (id, data, position) VALUES (?, ?, ?)', args: [e.id, JSON.stringify(e), i + 1] }));
    DEFAULT_ACTIONS.forEach((a, i) => statements.push({ sql: 'INSERT OR IGNORE INTO basic_actions (id, data, position) VALUES (?, ?, ?)', args: [a.id, JSON.stringify(a), i + 1] }));
    statements.push({ sql: 'INSERT OR IGNORE INTO meta (key, value) VALUES (?, ?)', args: [KEY, '1'] });
    await db.batch(statements, 'write');
  }
  await addContests(db);
  await hideWithConcealment(db);
  done.add(db);
}

// 0.2.47: the shipped actions learned contests, DCs and what a success puts on (shared/basicActions.js). A database seeded before that
// gets them once: the new Feinted Effect, and on each shipped action still in the list (as stored before then: no `contest` field), its
// contest, DC, options and success, and its statuses and Effects when the GM has not given it any.
const KEY2 = 'defaults_contests_v2';
async function addContests(db) {
  const have = await db.execute({ sql: 'SELECT value FROM meta WHERE key = ?', args: [KEY2] });
  if (have.rows.length) return;
  const statements = [];
  const pos = Number((await db.execute('SELECT COALESCE(MAX(position), 0) + 1 AS p FROM effect_defs')).rows[0].p);
  DEFAULT_EFFECTS.forEach((e, i) => statements.push({ sql: 'INSERT OR IGNORE INTO effect_defs (id, data, position) VALUES (?, ?, ?)', args: [e.id, JSON.stringify(e), pos + i] }));
  const rows = (await db.execute("SELECT id, data FROM basic_actions WHERE id LIKE 'default:%'")).rows;
  for (const row of rows) {
    const def = DEFAULT_ACTIONS.find((a) => a.id === row.id);
    let data = {};
    try {
      data = JSON.parse(row.data);
    } catch {}
    if (!def || 'contest' in data) continue;
    const next = { ...data, contest: def.contest, dc: def.dc, options: def.options, success: def.success };
    if (!(data.statuses ?? []).length) next.statuses = def.statuses;
    if (!(data.effects ?? []).length) next.effects = def.effects;
    statements.push({ sql: 'UPDATE basic_actions SET data = ? WHERE id = ?', args: [JSON.stringify(next), row.id] });
  }
  statements.push({ sql: 'INSERT OR IGNORE INTO meta (key, value) VALUES (?, ?)', args: [KEY2, '1'] });
  await db.batch(statements, 'write');
}

// 0.2.62: the shipped Hide rolls the new Concealment skill. A database from before gets it once, when its Hide still has the old roll.
const KEY3 = 'defaults_hide_v3';
async function hideWithConcealment(db) {
  const have = await db.execute({ sql: 'SELECT value FROM meta WHERE key = ?', args: [KEY3] });
  if (have.rows.length) return;
  const statements = [];
  const row = (await db.execute("SELECT data FROM basic_actions WHERE id = 'default:hide'")).rows[0];
  let data = null;
  try {
    data = JSON.parse(row?.data ?? 'null');
  } catch {}
  if (data?.roll?.kind === 'skill' && data.roll.key === 'body_movement') {
    data.roll = { ...data.roll, key: 'concealment' };
    statements.push({ sql: "UPDATE basic_actions SET data = ? WHERE id = 'default:hide'", args: [JSON.stringify(data)] });
  }
  statements.push({ sql: 'INSERT OR IGNORE INTO meta (key, value) VALUES (?, ?)', args: [KEY3, '1'] });
  await db.batch(statements, 'write');
}
