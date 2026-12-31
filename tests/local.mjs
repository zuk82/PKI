import { DatabaseSync } from 'node:sqlite';
import { readFileSync } from 'node:fs';
export function memory() {
  const db = new DatabaseSync(':memory:');
  const sql = readFileSync(new URL('../sql/schema.sql', import.meta.url), 'utf8');
  db.exec(sql);
  db.exec(sql);
  db.exec("UPDATE v3_control SET owner_ref='owner',wallet_ref='wallet1'");
  const prepare = (s, bindings = []) => ({
    bind: (...args) => prepare(s, args),
    all: () => ({ results: db.prepare(s).all(...bindings) }),
    first: () => db.prepare(s).get(...bindings),
    run: () => ({ meta: db.prepare(s).run(...bindings) }),
  });
  return {
    prepare,
    close: () => db.close(),
    batch: (xs) => {
      db.exec('BEGIN');
      try {
        const result = xs.map((x) => x.run());
        db.exec('COMMIT');
        return result;
      } catch (e) {
        db.exec('ROLLBACK');
        throw e;
      }
    },
  };
}
