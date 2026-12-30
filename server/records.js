import { applyChanges, checkChanges } from '../js/sync.js';
import { emptyData } from '../js/lib.js';

/** 一個人一份，各自獨立的資料庫；一次只處理一個要求，不會互相蓋掉 */
export class Records {
  constructor(db) {
    this.db = db;
    db.script(`CREATE TABLE IF NOT EXISTS records (kind TEXT, id TEXT, seq INTEGER, rev INTEGER, value TEXT, PRIMARY KEY (kind, id));
      CREATE INDEX IF NOT EXISTS by_rev ON records (rev);
      CREATE TABLE IF NOT EXISTS info (name TEXT PRIMARY KEY, value INTEGER);`);
  }

  number(name) { return this.db.one('SELECT value FROM info WHERE name = ?', name)?.value ?? 0; }
  setNumber(name, value) { this.db.run('INSERT OR REPLACE INTO info VALUES (?, ?)', name, value); }

  /** 檢查手機傳來的原文，沒問題才套用 */
  syncText(text) {
    let body;
    try {
      body = JSON.parse(text);
      if (!Number.isSafeInteger(body.since) || body.since < 0 || !Number.isSafeInteger(body.epoch ?? 0)) throw new Error('格式不對');
      checkChanges(body.changes);
    } catch (err) {
      return { problem: err instanceof SyntaxError || err instanceof TypeError ? '格式不對' : err.message, status: 400 };
    }
    return this.sync(body);
  }

  /** 存一批變動，回傳新的版本號。要在 transaction 裡呼叫 */
  save(changes) {
    const rev = this.number('rev') + 1;
    let seq = this.number('seq');
    for (const c of changes) {
      this.db.run(`INSERT INTO records VALUES (?, ?, ?, ?, ?)
        ON CONFLICT (kind, id) DO UPDATE SET rev = excluded.rev, value = excluded.value`,
      c.kind, c.id, ++seq, rev, c.value === null ? null : JSON.stringify(c.value));
    }
    this.setNumber('seq', seq);
    this.setNumber('rev', rev);
    return rev;
  }

  /** AI 唯一能寫的東西：菜單。plans 是 [日期, 內容]，內容是 null 代表刪除 */
  savePlans(plans) {
    const changes = plans.map(([date, value]) => ({ kind: 'plan', id: date, value }));
    checkChanges(changes);
    this.db.transaction(() => this.save(changes));
  }

  /** 套用手機傳來的變動，回傳 since 之後的所有變動。epoch 對不上代表換過帳號或資料庫，手機要從頭來。
   *  plans、cardio 是手機說自己認得菜單、有氧；舊版 app 收到不認得的種類會整批失敗，所以沒說就不給 */
  sync({ since, epoch, plans, cardio, changes }) {
    if (epoch && epoch !== this.epoch()) return { reset: true };
    return this.db.transaction(() => {
      let rev = this.number('rev');
      if (since > rev) return { reset: true };
      if (changes.length) rev = this.save(changes);
      this.setNumber('synced', Date.now());
      const rows = this.db.all('SELECT kind, id, value FROM records WHERE rev > ? ORDER BY seq', since)
        .filter((r) => (plans === true || r.kind !== 'plan') && (cardio === true || r.kind !== 'cardio'));
      return { epoch: this.epoch(), rev, cardio: true, changes: rows.map((r) => ({ ...r, value: r.value === null ? null : JSON.parse(r.value) })) };
    });
  }

  epoch() {
    if (!this.number('epoch')) this.setNumber('epoch', crypto.getRandomValues(new Uint32Array(1))[0] + 1);
    return this.number('epoch');
  }

  all() {
    const rows = this.db.all('SELECT kind, id, value FROM records WHERE value IS NOT NULL ORDER BY seq');
    return { data: applyChanges(emptyData(), rows.map((r) => ({ ...r, value: JSON.parse(r.value) }))), synced: this.number('synced') };
  }
}
