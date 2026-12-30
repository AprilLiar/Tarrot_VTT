import { describe, it, expect, vi } from 'vitest';
import { createClient } from '@libsql/client';
import { withCache } from '../dbCache.js';

// Repeated reads are answered from memory until their table is written to.
async function setup() {
  const client = createClient({ url: 'file::memory:' });
  await client.executeMultiple('CREATE TABLE a (id INTEGER PRIMARY KEY, name TEXT, sheet TEXT); CREATE TABLE b (id INTEGER PRIMARY KEY, a_id INTEGER);');
  const spy = vi.spyOn(client, 'execute');
  let clock = 0;
  const db = withCache(client, { now: () => clock });
  await db.execute({ sql: 'INSERT INTO a (id, name, sheet) VALUES (?, ?, ?)', args: [1, 'Ada', '{}'] });
  await db.execute({ sql: 'INSERT INTO a (id, name, sheet) VALUES (?, ?, ?)', args: [2, 'Bob', '{}'] });
  clock = 1e6; // long after the start
  spy.mockClear();
  return { db, spy, tick: (ms) => (clock += ms) };
}
const name = (db, id) => db.execute({ sql: 'SELECT id, name FROM a WHERE id = ?', args: [id] }).then((r) => r.rows[0].name);

describe('the read cache of the database', () => {
  it('asks once, again after a write to that row, and again after a minute', async () => {
    const { db, spy, tick } = await setup();
    expect([await name(db, 1), await name(db, 1), await name(db, 2)]).toEqual(['Ada', 'Ada', 'Bob']);
    expect(spy).toHaveBeenCalledTimes(2);
    await db.execute({ sql: 'UPDATE a SET name = ? WHERE id = ?', args: ['Eva', 1] });
    expect([await name(db, 1), await name(db, 2)]).toEqual(['Eva', 'Bob']);
    expect(spy).toHaveBeenCalledTimes(4); // the write, and Ada's row only
    await db.execute({ sql: 'UPDATE a SET sheet = ? WHERE id = ?', args: ['{"x":1}', 1] });
    await name(db, 1);
    expect(spy).toHaveBeenCalledTimes(5); // a column it does not read
    tick(61_000);
    await name(db, 1);
    expect(spy).toHaveBeenCalledTimes(6);
  });

  it('forgets reads over a whole table and joins with any write to it, also in a batch', async () => {
    const { db } = await setup();
    const joined = () => db.execute('SELECT a.name AS n FROM b JOIN a ON a.id = b.a_id').then((r) => r.rows.map((x) => x.n));
    const count = () => db.execute('SELECT COUNT(*) AS n FROM a').then((r) => Number(r.rows[0].n));
    expect(await joined()).toEqual([]);
    await db.execute('INSERT INTO b (id, a_id) VALUES (1, 2)');
    expect(await joined()).toEqual(['Bob']);
    await db.execute({ sql: 'UPDATE a SET name = ? WHERE id = ?', args: ['Rob', 2] });
    expect(await joined()).toEqual(['Rob']);
    expect(await count()).toBe(2);
    await db.batch(['DELETE FROM a WHERE id = 1', 'DELETE FROM b'], 'write');
    expect([await count(), await joined()]).toEqual([1, []]);
  });

  it('a read that fails is not remembered', async () => {
    const { db } = await setup();
    await expect(db.execute('SELECT * FROM missing')).rejects.toThrow();
    await db.executeMultiple('CREATE TABLE missing (id INTEGER)');
    expect((await db.execute('SELECT * FROM missing')).rows).toEqual([]);
  });
});
