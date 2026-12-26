import { DurableObject } from 'cloudflare:workers';
import { applyChanges, checkChanges } from '../js/sync.js';
import { emptyData } from '../js/lib.js';
import { handleAi } from './ai.js';

/** 一個人一份，各自獨立的資料庫；讀寫會排隊，不會互相蓋掉 */
export class Records extends DurableObject {
  constructor(ctx, env) {
    super(ctx, env);
    this.sql = ctx.storage.sql;
    this.sql.exec(`CREATE TABLE IF NOT EXISTS records (kind TEXT, id TEXT, seq INTEGER, rev INTEGER, value TEXT, PRIMARY KEY (kind, id));
      CREATE INDEX IF NOT EXISTS by_rev ON records (rev);
      CREATE TABLE IF NOT EXISTS info (name TEXT PRIMARY KEY, value INTEGER);`);
  }

  number(name) { return this.sql.exec('SELECT value FROM info WHERE name = ?', name).toArray()[0]?.value ?? 0; }
  setNumber(name, value) { this.sql.exec('INSERT OR REPLACE INTO info VALUES (?, ?)', name, value); }

  /** 手機傳來的原文在這裡才解析，因為這裡的運算時間上限比較寬 */
  syncText(text) {
    let body;
    try {
      body = JSON.parse(text);
      if (!Number.isSafeInteger(body.since) || body.since < 0 || !Number.isSafeInteger(body.epoch ?? 0)) throw new Error('格式不對');
      checkChanges(body.changes);
    } catch (err) {
      return { problem: err instanceof SyntaxError || err instanceof TypeError ? '格式不對' : err.message, status: 400 };
    }
    return { text: JSON.stringify(this.sync(body)) };
  }

  /** AI 的要求；只有 index.js 檢查過登入後才會轉到這裡 */
  fetch(request) {
    return handleAi(request, this, { body: new URL(request.url).searchParams.get('body') === '1' });
  }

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
    if (!this.number('epoch')) this.setNumber('epoch', crypto.getRandomValues(new Uint32Array(1))[0] + 1);
    return this.number('epoch');
  }

  all() {
    const rows = this.sql.exec('SELECT kind, id, value FROM records WHERE value IS NOT NULL ORDER BY seq').toArray();
    return { data: applyChanges(emptyData(), rows.map((r) => ({ ...r, value: JSON.parse(r.value) }))), synced: this.number('synced') };
  }

  erase() {
    this.ctx.storage.transactionSync(() => {
      for (const table of ['records', 'info']) this.sql.exec(`DELETE FROM ${table}`);
    });
  }
}
