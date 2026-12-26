import { DurableObject } from 'cloudflare:workers';
import { applyChanges } from '../js/sync.js';
import { emptyData } from '../js/lib.js';

const MINUTE = 60_000;
const TRIES = { address: 5, everyone: 40 }; // 15 分鐘內最多輸錯幾次

/** 所有紀錄都在這一個物件裡，讀寫會排隊，不會互相蓋掉 */
export class Records extends DurableObject {
  constructor(ctx, env) {
    super(ctx, env);
    this.sql = ctx.storage.sql;
    this.sql.exec(`CREATE TABLE IF NOT EXISTS records (kind TEXT, id TEXT, seq INTEGER, rev INTEGER, value TEXT, PRIMARY KEY (kind, id));
      CREATE INDEX IF NOT EXISTS by_rev ON records (rev);
      CREATE TABLE IF NOT EXISTS devices (hash TEXT PRIMARY KEY, password TEXT, created INTEGER);
      CREATE TABLE IF NOT EXISTS tries (address TEXT, at INTEGER);
      CREATE TABLE IF NOT EXISTS info (name TEXT PRIMARY KEY, value INTEGER);`);
  }

  number(name) { return this.sql.exec('SELECT value FROM info WHERE name = ?', name).toArray()[0]?.value ?? 0; }
  setNumber(name, value) { this.sql.exec('INSERT OR REPLACE INTO info VALUES (?, ?)', name, value); }

  /** 套用手機傳來的變動，回傳 since 之後的所有變動。epoch 變了代表雲端清空過，手機要從頭來 */
  sync({ since, epoch, changes }) {
    if (epoch && epoch !== this.epoch()) return { reset: true };
    return this.ctx.storage.transactionSync(() => {
      let rev = this.number('rev');
      if (since > rev) return { reset: true };
      if (changes.length) {
        rev += 1;
        let seq = this.number('seq');
        for (const c of changes) {
          this.sql.exec(`INSERT INTO records VALUES (?, ?, ?, ?, ?)
            ON CONFLICT (kind, id) DO UPDATE SET rev = excluded.rev, value = excluded.value`,
          c.kind, c.id, ++seq, rev, c.value === null ? null : JSON.stringify(c.value));
        }
        this.setNumber('seq', seq);
        this.setNumber('rev', rev);
      }
      this.setNumber('synced', Date.now());
      const rows = this.sql.exec('SELECT kind, id, value FROM records WHERE rev > ? ORDER BY seq', since).toArray();
      return { epoch: this.epoch(), rev, changes: rows.map((r) => ({ ...r, value: r.value === null ? null : JSON.parse(r.value) })) };
    });
  }

  epoch() {
    if (!this.number('epoch')) this.setNumber('epoch', Date.now());
    return this.number('epoch');
  }

  all() {
    const rows = this.sql.exec('SELECT kind, id, value FROM records WHERE value IS NOT NULL ORDER BY seq').toArray();
    return { data: applyChanges(emptyData(), rows.map((r) => ({ ...r, value: JSON.parse(r.value) }))), synced: this.number('synced') };
  }

  /** 輸錯太多次就先擋下 */
  blocked(address) {
    this.sql.exec('DELETE FROM tries WHERE at < ?', Date.now() - 15 * MINUTE);
    const count = (where, ...args) => this.sql.exec(`SELECT COUNT(*) AS n FROM tries ${where}`, ...args).one().n;
    return count('WHERE address = ?', address) >= TRIES.address || count('') >= TRIES.everyone;
  }
  failed(address) { this.sql.exec('INSERT INTO tries VALUES (?, ?)', address, Date.now()); }

  addDevice(hash, password) { this.sql.exec('INSERT INTO devices VALUES (?, ?, ?)', hash, password, Date.now()); }
  hasDevice(hash, password) { return this.sql.exec('SELECT 1 FROM devices WHERE hash = ? AND password = ?', hash, password).toArray().length > 0; }
  removeDevice(hash) { this.sql.exec('DELETE FROM devices WHERE hash = ?', hash); }

  erase() {
    this.ctx.storage.transactionSync(() => {
      for (const table of ['records', 'devices', 'info']) this.sql.exec(`DELETE FROM ${table}`);
      this.setNumber('epoch', Date.now());
    });
  }
}
