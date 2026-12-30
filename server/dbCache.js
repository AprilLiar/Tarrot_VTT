// The same reads again and again: one attack used to ask the database for the same sheet, token and scene some eighty times in a row, a
// round trip each. This wraps the database client so a SELECT asked again within CACHE_MS is answered from memory, until something is
// written to a table it reads. Only this server writes to the database, and every write goes through the same client.
//
// What a read depends on: its tables, or one row of a table for a plain "SELECT ... FROM t WHERE id = ?". An "UPDATE t ... WHERE id = ?"
// forgets the reads of the whole table and of that row that ask for a column it sets; any other write forgets everything read from the
// tables it names.
// While an update goes live the old and the new server run side by side for a moment, so just after the start hardly anything is remembered.
const CACHE_MS = 60_000;
const FRESH_MS = 2_000;
const STARTING_MS = 120_000;
const MAX_ENTRIES = 2000;
// Pictures are big and rarely asked for twice.
const NEVER = /\b(images|chat_images)\b|\brandom\s*\(|\bchanges\s*\(|\blast_insert_rowid\s*\(/i;
const ONE_ROW = /^\s*SELECT\b[^()]*\bFROM\s+(\w+)\s+WHERE\s+id\s*=\s*\?\s*$/is;
const ONE_ROW_WRITE = /^\s*UPDATE\s+(\w+)\s+SET\s([^()]*)\bWHERE\s+id\s*=\s*\?\s*$/is;

const partsOf = (stmt) => (typeof stmt === 'string' ? { sql: stmt, args: [] } : { sql: stmt.sql, args: stmt.args ?? [] });
const isRead = (sql) => /^\s*SELECT\b/i.test(sql);
const tablesOf = (sql) => [...new Set([...sql.matchAll(/\b(?:FROM|JOIN|INTO|UPDATE|TABLE(?:\s+IF\s+NOT\s+EXISTS)?)\s+(\w+)/gi)].map((m) => m[1].toLowerCase()))];

export function withCache(client, { now = Date.now } = {}) {
  const started = now();
  const entries = new Map(); // key -> { at, sql, deps: [table | table#id], result: promise }

  function forget(sql, args) {
    const one = ONE_ROW_WRITE.exec(sql);
    const tables = one ? [one[1].toLowerCase()] : tablesOf(sql);
    if (!tables.length) return entries.clear(); // not understood: forget everything
    const row = one ? `${tables[0]}#${args.at(-1)}` : null;
    const columns = one ? [...one[2].matchAll(/(\w+)\s*=/g)].map((m) => new RegExp(`\\b${m[1]}\\b`, 'i')) : [];
    for (const [key, e] of entries) {
      if (one && !e.sql.includes('*') && !columns.some((c) => c.test(e.sql))) continue;
      if (e.deps.some((d) => (row ? d === tables[0] || d === row : tables.includes(d.split('#')[0])))) entries.delete(key);
    }
  }

  async function execute(stmt) {
    const { sql, args } = partsOf(stmt);
    if (!isRead(sql)) {
      // Before and after: a read made while the write is on its way may still see the old row.
      forget(sql, args);
      try {
        return await client.execute(stmt);
      } finally {
        forget(sql, args);
      }
    }
    if (NEVER.test(sql) || !Array.isArray(args)) return client.execute(stmt);
    const key = JSON.stringify([sql, args], (_, v) => (typeof v === 'bigint' ? `${v}n` : v));
    const have = entries.get(key);
    const at = now();
    if (have && at - have.at < (at - started < STARTING_MS ? FRESH_MS : CACHE_MS)) return have.result;
    const one = ONE_ROW.exec(sql);
    const entry = { at, sql, deps: one ? [`${one[1].toLowerCase()}#${args[0]}`] : tablesOf(sql), result: client.execute(stmt) };
    entries.set(key, entry);
    if (entries.size > MAX_ENTRIES) entries.delete(entries.keys().next().value);
    try {
      return await entry.result;
    } catch (err) {
      if (entries.get(key) === entry) entries.delete(key);
      throw err;
    }
  }

  async function around(fn) {
    entries.clear();
    try {
      return await fn();
    } finally {
      entries.clear();
    }
  }

  // What a read would answer now, known by whoever has just written it (server/sheet.js saveSheet).
  function remember({ sql, args }, rows) {
    entries.set(JSON.stringify([sql, args]), { at: now(), sql, deps: [`${ONE_ROW.exec(sql)[1].toLowerCase()}#${args[0]}`], result: Promise.resolve({ rows }) });
  }

  return new Proxy(client, {
    get(target, name) {
      if (name === 'remember') return remember;
      if (name === 'execute') return execute;
      if (name === 'batch') return (stmts, mode) => (stmts.every((s) => isRead(partsOf(s).sql)) ? target.batch(stmts, mode) : around(() => target.batch(stmts, mode)));
      if (name === 'executeMultiple') return (sql) => around(() => target.executeMultiple(sql));
      const v = target[name];
      return typeof v === 'function' ? v.bind(target) : v;
    },
  });
}
