import { describe, it, expect } from 'vitest';
import { createDb, initSchema } from '../db.js';
import { ensureDefaults } from '../defaults.js';

// A database from before 0.2.62: the shipped actions are in it and Hide still rolls Body Movement (or what the GM chose).
async function oldDb(roll) {
  const old = createDb({ url: 'file::memory:?cache=shared' });
  await initSchema(old);
  await old.batch(['DELETE FROM meta', 'DELETE FROM basic_actions', 'DELETE FROM effect_defs'], 'write');
  await old.batch(
    [
      "INSERT INTO meta (key, value) VALUES ('defaults_seeded_v1', '1'), ('defaults_contests_v2', '1')",
      { sql: "INSERT INTO basic_actions (id, data, position) VALUES ('default:hide', ?, 1)", args: [JSON.stringify({ name: 'My Hide', ap: 2, roll, contest: null })] },
    ],
    'write',
  );
  return old;
}
const hide = async (db) => JSON.parse((await db.execute("SELECT data FROM basic_actions WHERE id = 'default:hide'")).rows[0].data);

describe('Hide rolls Concealment (0.2.62)', () => {
  it('is changed once in an older database, and keeps what else the GM set', async () => {
    const db = await oldDb({ kind: 'skill', key: 'body_movement' });
    await ensureDefaults(db);
    expect(await hide(db)).toMatchObject({ name: 'My Hide', ap: 2, roll: { kind: 'skill', key: 'concealment' } });
    expect((await db.execute("SELECT 1 FROM meta WHERE key = 'defaults_hide_v3'")).rows).toHaveLength(1);
  });

  it('leaves a roll the GM chose', async () => {
    const db = await oldDb({ kind: 'skill', key: 'speed' });
    await ensureDefaults(db);
    expect((await hide(db)).roll.key).toBe('speed');
  });
});
