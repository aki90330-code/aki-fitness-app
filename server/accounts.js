import { DurableObject } from 'cloudflare:workers';

const WINDOW = 15 * 60_000;
const TRIES = 10; // 15 分鐘內，同一個網路位置或同一個帳號最多試幾次
const MAX_MEMBERS = 50;
const MIN_PASSWORD = 8;
const ROUNDS = 6; // Workers 一次最多 10 萬次，所以串接 6 次

const hex = (bytes) => [...new Uint8Array(bytes)].map((b) => b.toString(16).padStart(2, '0')).join('');
const random = (n) => hex(crypto.getRandomValues(new Uint8Array(n)));
const encode = (t) => new TextEncoder().encode(t);
export const sha256 = async (t) => hex(await crypto.subtle.digest('SHA-256', encode(t)));
const equal = (a, b) => a.length === b.length && crypto.subtle.timingSafeEqual(encode(a), encode(b));
/** 比對用的名字：全形半形、大小寫都算同一個 */
const nameKey = (name) => String(name ?? '').normalize('NFKC').trim().replace(/\s+/g, ' ').toLowerCase();
const problem = (message, status) => ({ problem: message, status });

async function stretch(password, salt) {
  let bytes = encode(String(password).normalize('NFKC'));
  for (let i = 0; i < ROUNDS; i++) {
    const key = await crypto.subtle.importKey('raw', bytes, 'PBKDF2', false, ['deriveBits']);
    bytes = new Uint8Array(await crypto.subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt: encode(`${salt}:${i}`), iterations: 100_000 }, key, 256));
  }
  return hex(bytes);
}

function checkNew(name, password) {
  if (name !== undefined && (!name || [...name].length > 20 || /\p{C}/u.test(name))) return problem('名字要 1 到 20 個字', 400);
  if (typeof password !== 'string' || password.length < MIN_PASSWORD || password.length > 200) return problem(`密碼至少要 ${MIN_PASSWORD} 個字`, 400);
  return null;
}

/** 所有帳號。只存密碼加密後的結果，看不到原本的密碼 */
export class Accounts extends DurableObject {
  constructor(ctx, env) {
    super(ctx, env);
    this.sql = ctx.storage.sql;
    this.sql.exec(`CREATE TABLE IF NOT EXISTS users (id TEXT PRIMARY KEY, name TEXT, key TEXT UNIQUE, salt TEXT, hash TEXT, version TEXT, admin INTEGER, created INTEGER);
      CREATE TABLE IF NOT EXISTS devices (hash TEXT PRIMARY KEY, user TEXT, created INTEGER);
      CREATE TABLE IF NOT EXISTS tries (who TEXT, at INTEGER);`);
  }

  one(query, ...args) { return this.sql.exec(query, ...args).toArray()[0]; }
  view(u) { return { id: u.id, name: u.name, admin: u.admin === 1, version: u.version, created: u.created }; }

  /** 先記一次再檢查密碼，同時送很多次也擋得住 */
  attempt(...who) {
    this.sql.exec('DELETE FROM tries WHERE at < ?', Date.now() - WINDOW);
    if (who.some((w) => this.one('SELECT COUNT(*) AS n FROM tries WHERE who = ?', w).n >= TRIES)) return false;
    for (const w of who) this.sql.exec('INSERT INTO tries VALUES (?, ?)', w, Date.now());
    return true;
  }
  forgive(...who) {
    for (const w of who) this.sql.exec('DELETE FROM tries WHERE rowid = (SELECT MAX(rowid) FROM tries WHERE who = ?)', w);
  }

  async setPassword(id, password) {
    const salt = random(16);
    const hash = await stretch(password, salt);
    this.sql.exec('UPDATE users SET salt = ?, hash = ?, version = ? WHERE id = ?', salt, hash, random(8), id);
    this.sql.exec('DELETE FROM devices WHERE user = ?', id); // 改密碼後，其他手機和 AI 都要重新登入
  }

  async addDevice(id) {
    const token = random(32);
    this.sql.exec('INSERT INTO devices VALUES (?, ?, ?)', await sha256(token), id, Date.now());
    return token;
  }

  async register({ invite, name: raw, password, address }) {
    const who = `address:${address}`;
    if (!this.attempt(who)) return problem('試太多次了，請 15 分鐘後再試', 429);
    if (!equal(await sha256(String(invite ?? '').trim()), await sha256(this.env.INVITE_CODE))) return problem('邀請碼不對', 403);
    this.forgive(who);
    const name = String(raw ?? '').trim();
    const bad = checkNew(name, password);
    if (bad) return bad;
    const salt = random(16);
    const hash = await stretch(password, salt);
    // 加密要等一下，等完再檢查，免得兩個人同時搶到同一個名字
    if (this.one('SELECT 1 FROM users WHERE key = ?', nameKey(name))) return problem('這個名字有人用了，請換一個', 409);
    const { n } = this.one('SELECT COUNT(*) AS n FROM users');
    if (n >= MAX_MEMBERS) return problem('人數已滿', 403);
    const id = random(12);
    this.sql.exec('INSERT INTO users VALUES (?, ?, ?, ?, ?, ?, ?, ?)', id, name, nameKey(name), salt, hash, random(8), n === 0 ? 1 : 0, Date.now()); // 第一個註冊的人是管理的人
    return { user: this.view(this.one('SELECT * FROM users WHERE id = ?', id)), token: await this.addDevice(id) };
  }

  async verify({ name, password, address }) {
    const who = [`address:${address}`, `name:${nameKey(name).slice(0, 60)}`];
    if (!this.attempt(...who)) return problem('試太多次了，請 15 分鐘後再試', 429);
    const user = this.one('SELECT * FROM users WHERE key = ?', nameKey(name));
    const hash = await stretch(String(password ?? '').slice(0, 200), user?.salt ?? 'nobody'); // 沒有這個人也花一樣久，猜不出誰有註冊
    const fresh = user && this.one('SELECT * FROM users WHERE id = ?', user.id);
    if (!fresh || !equal(hash, fresh.hash)) return problem('名字或密碼不對', 403);
    this.forgive(...who);
    return { user: this.view(fresh) };
  }

  async login(args) {
    const result = await this.verify(args);
    return result.problem ? result : { ...result, token: await this.addDevice(result.user.id) };
  }

  device(hash) {
    const user = this.one('SELECT users.* FROM devices JOIN users ON users.id = devices.user WHERE devices.hash = ?', hash);
    return user ? this.view(user) : null;
  }
  removeDevice(hash) { this.sql.exec('DELETE FROM devices WHERE hash = ?', hash); }
  isCurrent(id, version) { return Boolean(this.one('SELECT 1 FROM users WHERE id = ? AND version = ?', id, version)); }

  async changePassword({ name, old, password, address }) {
    const result = await this.verify({ name, password: old, address });
    if (result.problem) return result.status === 403 ? problem('現在的密碼不對', 403) : result;
    const bad = checkNew(undefined, password);
    if (bad) return bad;
    await this.setPassword(result.user.id, password);
    return { token: await this.addDevice(result.user.id) };
  }

  members() { return this.sql.exec('SELECT * FROM users ORDER BY created').toArray().map((u) => { const { version, ...rest } = this.view(u); return rest; }); }

  async resetPassword(id) {
    if (!this.one('SELECT 1 FROM users WHERE id = ?', id)) return problem('找不到這個人', 404);
    const password = random(6).match(/.{4}/g).join('-');
    await this.setPassword(id, password);
    return { password };
  }

  /** 刪除帳號分兩步：先讓登入失效，等紀錄清完再移除 */
  lock(id) {
    const user = this.one('SELECT * FROM users WHERE id = ?', id);
    if (!user) return problem('找不到這個人', 404);
    if (user.admin && this.one('SELECT COUNT(*) AS n FROM users').n > 1) return problem('你是管理的人，要先移除其他朋友，才能刪除自己的帳號', 409);
    this.sql.exec('UPDATE users SET version = ? WHERE id = ?', random(8), id);
    this.sql.exec('DELETE FROM devices WHERE user = ?', id);
    return {};
  }
  remove(id) { this.sql.exec('DELETE FROM users WHERE id = ?', id); }
}
