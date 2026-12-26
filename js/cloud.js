// 雲端同步（選用）：連到自己的雲端，之後自動同步。沒有連接時，這個檔案什麼都不會送出去。
import * as L from './lib.js';
import { applyChanges, fingerprint, keyOf, localChanges, toRecords } from './sync.js';

const $ = (id) => document.getElementById(id);
const KEY = 'aki-fitness-cloud'; // { url, token, rev, epoch, base, at }，不進備份檔
const FIRST = { rev: 0, epoch: 0, base: {} };
const BATCH = 800; // 一次最多傳幾筆

let app = null; // { data, commit, toast }
let cloud = null;
let running = null;
let again = false;
let timer;
let lastPull = 0;
let problem = '';

function save(next) {
  cloud = next;
  if (next) localStorage.setItem(KEY, JSON.stringify(next));
  else localStorage.removeItem(KEY);
}

const show = (text) => { $('cloud-status').textContent = text; };

async function call(path, body = {}, { url, token } = cloud) {
  let res;
  try {
    res = await fetch(`${url}/api/${path}`, {
      method: 'POST', body: JSON.stringify(body), signal: AbortSignal.timeout(30000), credentials: 'omit',
      headers: { 'Content-Type': 'application/json', ...(token && { Authorization: `Bearer ${token}` }) },
    });
  } catch {
    throw new Error('連不上雲端');
  }
  const result = await res.json().catch(() => null);
  if (!res.ok || !result) throw Object.assign(new Error(result?.error ?? '這個網址不是你的健身雲端'), { status: res.status });
  return result;
}

// ── 同步 ─────────────────────────────

async function syncOnce() {
  const using = cloud;
  let before = toRecords(app.data());
  // 手機上突然整個空了，多半是資料被清掉，不是一筆一筆刪的：改成從雲端拿回來
  if (!before.size && Object.keys(cloud.base).length > 4) save({ ...cloud, ...FIRST });
  let changes = localChanges(before, cloud.base);
  do {
    const batch = changes.slice(0, BATCH);
    changes = changes.slice(BATCH);
    const result = await call('sync', { since: cloud.rev, epoch: cloud.epoch, changes: batch });
    if (cloud !== using && cloud?.token !== using.token) return; // 等待時已中斷連接
    if (result.reset) {
      save({ ...cloud, ...FIRST });
      again = true;
      return;
    }
    // 傳送途中又改過的那幾筆，以手機上的為準，下一輪再傳
    const now = toRecords(app.data());
    const print = (records, key) => (records.has(key) ? fingerprint(records.get(key).value) : null);
    const incoming = result.changes.filter((c) => {
      const key = keyOf(c);
      const mine = print(now, key);
      const waiting = mine !== print(before, key) || changes.some((x) => keyOf(x) === key);
      return !waiting && mine !== (c.value === null ? null : fingerprint(c.value));
    });
    if (incoming.length) {
      const next = applyChanges(app.data(), incoming);
      if (!app.commit((d) => ({ ...next, lastBackup: d.lastBackup }))) throw new Error('手機存不下雲端的紀錄');
      before = toRecords(app.data());
    }
    const base = { ...cloud.base };
    for (const c of result.changes) {
      if (c.value === null) delete base[keyOf(c)];
      else base[keyOf(c)] = fingerprint(c.value);
    }
    save({ ...cloud, rev: result.rev, epoch: result.epoch, base, at: Date.now() });
  } while (changes.length);
}

/** 同一時間只跑一個；跑的途中又有變動，跑完再跑一次 */
function sync() {
  if (!cloud?.token) return Promise.resolve(false);
  if (running) { again = true; return running; }
  problem = '';
  running = (async () => {
    show('同步中…');
    try {
      do { again = false; await syncOnce(); } while (again && cloud);
      lastPull = Date.now();
      return true;
    } catch (err) {
      if (cloud && err.status === 401) save({ ...cloud, token: null });
      if (cloud) problem = err.message;
      return false;
    } finally {
      running = null;
      render();
    }
  })();
  return running;
}

/** app 每次存檔後呼叫；等手停下來再傳 */
export function cloudChanged() {
  if (!cloud?.token) return;
  if (running) { again = true; return; }
  clearTimeout(timer);
  timer = setTimeout(sync, 2000);
}

const syncIfStale = () => { if (cloud?.token && document.visibilityState === 'visible' && Date.now() - lastPull > 60_000) sync(); };

// ── 畫面 ─────────────────────────────

function render() {
  const on = Boolean(cloud?.token);
  $('cloud-form').hidden = on;
  $('cloud-on').hidden = !on;
  $('backup-note').hidden = on; // 已經不只存在手機了
  $('cloud-intro').hidden = Boolean(cloud);
  if (cloud && !$('cloud-url').value) $('cloud-url').value = cloud.url;
  if (!on) { show(cloud ? `${problem || '登入已失效'}。手機上的紀錄都還在，重新輸入密碼就會接著同步。` : ''); return; }
  const at = cloud.at ? new Date(cloud.at) : null;
  const when = at ? `${L.formatDate(L.localDate(at))} ${L.pad(at.getHours())}:${L.pad(at.getMinutes())}` : '還沒有';
  show(problem ? `${problem}，紀錄先存在手機，之後會再試。上次同步：${when}` : `已同步：${when}`);
  $('ai-url').textContent = `${cloud.url}/mcp`;
}

async function renderAis() {
  if (!cloud?.token) return;
  try {
    const { ais } = await call('ais');
    $('ai-list').innerHTML = ais.map((a) => {
      const at = new Date(a.createdAt);
      return `<div class="item"><div><b>${L.escapeHtml(a.name)}</b><small>${L.formatDate(L.localDate(at))} 連接・${a.body ? '可以看體重' : '看不到體重'}</small></div>` +
        `<button type="button" class="link" data-ai="${L.escapeHtml(a.id)}" aria-label="收回 ${L.escapeHtml(a.name)} 的連接">收回</button></div>`;
    }).join('') || '<p class="empty">還沒有連接 AI。</p>';
  } catch (err) {
    $('ai-list').innerHTML = `<p class="empty">${L.escapeHtml(err.message)}，看不到清單。</p>`;
  }
}

/** 只收 https；本機測試例外 */
function cleanUrl(text) {
  try {
    const url = new URL(/^https?:\/\//i.test(text.trim()) ? text.trim() : `https://${text.trim()}`);
    if (url.protocol === 'https:' || url.hostname === 'localhost') return url.origin;
  } catch { /* 下面一起處理 */ }
  throw new Error('網址不對，應該像 https://….workers.dev');
}

async function connect(e) {
  e.preventDefault();
  const button = $('cloud-connect');
  button.disabled = true;
  show('連接中…');
  try {
    const url = cleanUrl($('cloud-url').value);
    const { token } = await call('login', { password: $('cloud-password').value }, { url });
    const same = cloud?.url === url; // 只是重新登入，接著上次的進度
    problem = '';
    save({ ...FIRST, ...(same && cloud), url, token });
    $('cloud-password').value = '';
    if (await sync()) app.toast('雲端已連接');
    renderAis();
  } catch (err) {
    show(err.message);
  } finally {
    button.disabled = false;
  }
}

async function copyAiUrl() {
  try {
    await navigator.clipboard.writeText(`${cloud.url}/mcp`);
    app.toast('已複製網址');
  } catch {
    getSelection().selectAllChildren($('ai-url'));
    app.toast('沒辦法自動複製，網址已經選好，請按「拷貝」');
  }
}

async function revoke(e) {
  const button = e.target.closest('[data-ai]');
  if (!button) return;
  button.disabled = true;
  try {
    await call('ais/revoke', { id: button.dataset.ai });
    app.toast('已收回，這個 AI 不能再看你的紀錄');
    button.closest('.item').remove();
    if (!$('ai-list').children.length) $('ai-list').innerHTML = '<p class="empty">還沒有連接 AI。</p>';
  } catch (err) {
    button.disabled = false;
    app.toast(`沒有收回：${err.message}`);
  }
}

function forget() {
  clearTimeout(timer);
  save(null);
  problem = '';
  $('cloud-url').value = '';
  render();
}

function disconnect() {
  if (!confirm('這支手機不再同步？手機和雲端上的紀錄都會留著。')) return;
  call('logout').catch(() => {}); // 沒有網路也能中斷
  forget();
}

async function erase() {
  if (!confirm('刪除雲端上的全部紀錄，並收回所有 AI？手機上的紀錄會留著。')) return;
  try {
    await call('erase');
  } catch (err) {
    app.toast(`雲端沒有刪除：${err.message}`);
    return;
  }
  forget();
  app.toast('雲端的紀錄已刪除');
}

export function initCloud(from) {
  app = from;
  try { cloud = JSON.parse(localStorage.getItem(KEY)); } catch { cloud = null; }
  $('cloud-form').addEventListener('submit', connect);
  $('cloud-sync').addEventListener('click', () => { sync(); renderAis(); });
  $('ai-copy').addEventListener('click', copyAiUrl);
  $('ai-list').addEventListener('click', revoke);
  $('cloud-off').addEventListener('click', disconnect);
  $('cloud-erase').addEventListener('click', erase);
  $('cloud').addEventListener('toggle', () => { if ($('cloud').open) renderAis(); });
  addEventListener('online', sync);
  document.addEventListener('visibilitychange', syncIfStale);
  // 別的分頁同步過，進度要用新的
  addEventListener('storage', (e) => {
    if (e.key !== KEY) return;
    cloud = e.newValue ? JSON.parse(e.newValue) : null;
    render();
  });
  render();
  syncIfStale();
}
