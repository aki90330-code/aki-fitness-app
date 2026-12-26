// 檔案都在 DATA_DIR：accounts.sqlite、logins.sqlite，以及每個人一個 users/<編號>.sqlite。
import { existsSync, mkdirSync, readdirSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import { Accounts } from './accounts.js';
import { Db, Kv } from './db.js';
import { Records } from './records.js';

const KEEP = 7; // 備份留幾天

export class Store {
  constructor({ dir, backups, invite }) {
    this.users = join(dir, 'users');
    this.backups = backups;
    for (const path of [this.users, backups]) mkdirSync(path, { recursive: true, mode: 0o700 });
    this.accountsDb = new Db(join(dir, 'accounts.sqlite'));
    this.kvDb = new Db(join(dir, 'logins.sqlite'));
    this.accounts = new Accounts(this.accountsDb, invite);
    this.kv = new Kv(this.kvDb);
    this.open = new Map();
  }

  records(id) {
    if (!/^[0-9a-f]{24}$/.test(id)) throw new Error('帳號編號不對');
    if (!this.open.has(id)) this.open.set(id, new Records(new Db(join(this.users, `${id}.sqlite`))));
    return this.open.get(id);
  }

  /** 連同備份一起刪掉 */
  removeRecords(id) {
    this.records(id).db.close();
    this.open.delete(id);
    for (const suffix of ['', '-wal', '-shm']) rmSync(join(this.users, `${id}.sqlite${suffix}`), { force: true });
    for (const day of readdirSync(this.backups)) rmSync(join(this.backups, day, `${id}.sqlite`), { force: true });
  }

  /** 每天一份，留最近幾天。備份在同一台主機上，防得了檔案損壞，防不了主機壞掉 */
  backup(day = new Date().toISOString().slice(0, 10)) {
    const to = join(this.backups, day);
    if (existsSync(join(to, 'accounts.sqlite'))) return;
    rmSync(to, { recursive: true, force: true });
    mkdirSync(to, { mode: 0o700 });
    for (const file of readdirSync(this.users).filter((f) => f.endsWith('.sqlite'))) this.records(file.slice(0, -7)).db.copyTo(join(to, file));
    this.accountsDb.copyTo(join(to, 'accounts.sqlite')); // 最後才寫，有它就代表這天的備份是完整的
    for (const old of readdirSync(this.backups).filter((d) => /^\d{4}-\d\d-\d\d$/.test(d)).sort().slice(0, -KEEP)) rmSync(join(this.backups, old), { recursive: true });
  }

  close() { for (const db of [this.accountsDb, this.kvDb, ...[...this.open.values()].map((r) => r.db)]) db.close(); }
}
