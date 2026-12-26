import { DatabaseSync } from 'node:sqlite';

/** SQLite 的薄包裝 */
export class Db {
  constructor(file) {
    this.db = new DatabaseSync(file);
    this.script('PRAGMA journal_mode = WAL; PRAGMA secure_delete = ON; PRAGMA busy_timeout = 3000;');
  }
  script(text) { this.db.exec(text); }
  run(query, ...args) { return this.db.prepare(query).run(...args); }
  all(query, ...args) { return this.db.prepare(query).all(...args); }
  one(query, ...args) { return this.db.prepare(query).get(...args); }
  transaction(work) {
    this.db.exec('BEGIN IMMEDIATE');
    try {
      const result = work();
      this.db.exec('COMMIT');
      return result;
    } catch (err) {
      this.db.exec('ROLLBACK');
      throw err;
    }
  }
  copyTo(file) { this.run('VACUUM INTO ?', file); }
  close() { this.db.close(); }
}

/** 登入套件要的鍵值儲存，介面和 Cloudflare KV 一樣，只做用得到的部分 */
export class Kv {
  constructor(db) {
    this.db = db;
    db.script('CREATE TABLE IF NOT EXISTS kv (name TEXT PRIMARY KEY, value TEXT, expires INTEGER)');
  }
  async get(name, options) {
    const row = this.db.one('SELECT value FROM kv WHERE name = ? AND (expires IS NULL OR expires > ?)', name, Date.now());
    if (!row) return null;
    return (options?.type ?? options) === 'json' ? JSON.parse(row.value) : row.value;
  }
  async put(name, value, { expirationTtl, expiration } = {}) {
    const expires = expiration ? expiration * 1000 : expirationTtl ? Date.now() + expirationTtl * 1000 : null;
    this.db.run('INSERT OR REPLACE INTO kv VALUES (?, ?, ?)', name, value, expires);
  }
  async delete(name) { this.db.run('DELETE FROM kv WHERE name = ?', name); }
  async list({ prefix = '', limit = 1000, cursor = '' } = {}) {
    const rows = this.db.all('SELECT name, expires FROM kv WHERE substr(name, 1, ?) = ? AND name > ? AND (expires IS NULL OR expires > ?) ORDER BY name LIMIT ?',
      [...prefix].length, prefix, cursor, Date.now(), limit + 1);
    const more = rows.length > limit;
    const keys = rows.slice(0, limit).map((r) => ({ name: r.name, ...(r.expires && { expiration: Math.floor(r.expires / 1000) }) }));
    return { keys, list_complete: !more, ...(more && { cursor: keys.at(-1).name }) };
  }
  clean() { this.db.run('DELETE FROM kv WHERE expires < ?', Date.now()); }
}
