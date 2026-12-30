// 帳號與雲端同步（選用）。沒有登入時，這個檔案什麼都不會送出去。
import { CLOUD_URL } from './config.js';
import * as L from './lib.js';
import { applyChanges, fingerprint, keyOf, localChanges, toRecords } from './sync.js';

const $ = (id) => document.getElementById(id);
const KEY = 'aki-fitness-cloud'; // { url, token, user, rev, epoch, base, at, plans, cardio }，不進備份檔；登出後 token 是 null
const FIRST = { rev: 0, epoch: 0, base: {} };
const BATCH = 800; // 一次最多傳幾筆

let app = null; // { data, commit, toast }
let cloud = null;
let running = null;
let again = false;
let timer;
let lastPull = 0;
let problem = '';
let creating = false; // 正在建立帳號，不是登入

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
  if (!res.ok || !result) throw Object.assign(new Error(result?.error ?? '這個網址不是健身雲端'), { status: res.status });
  return result;
}

// ── 同步 ─────────────────────────────

/** 主機還沒更新到認得有氧紀錄時先不傳，否則整批都會被拒絕 */
function recordsToSync() {
  const all = toRecords(app.data());
  if (!cloud.cardio) for (const [key, r] of all) if (r.kind === 'cardio') all.delete(key);
  return all;
}

async function syncOnce() {
  // 舊版 app 不認得菜單，雲端會略過不給；更新後第一次同步從頭拿一遍，補上略過的
  if (!cloud.plans) save({ ...cloud, rev: 0, plans: true });
  const using = cloud;
  let before = recordsToSync();
  // 手機上突然整個空了，多半是資料被清掉，不是一筆一筆刪的：改成從雲端拿回來
  if (!before.size && Object.keys(cloud.base).length > 4) save({ ...cloud, ...FIRST });
  let changes = localChanges(before, cloud.base);
  do {
    const batch = changes.slice(0, BATCH);
    changes = changes.slice(BATCH);
    const result = await call('sync', { since: cloud.rev, epoch: cloud.epoch, plans: true, cardio: true, changes: batch });
    if (cloud !== using && cloud?.token !== using.token) return; // 等待時已中斷連接
    if (result.reset) {
      save({ ...cloud, ...FIRST });
      again = true;
      return;
    }
    // 主機剛更新成認得有氧：從頭同步一遍，補傳手機上的，也補拿之前略過的
    if (result.cardio && !cloud.cardio) {
      save({ ...cloud, rev: 0, cardio: true });
      again = true;
      return;
    }
    // 傳送途中又改過的那幾筆，以手機上的為準，下一輪再傳
    const now = recordsToSync();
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
      before = recordsToSync();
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
    const { token } = cloud;
    try {
      do { again = false; await syncOnce(); } while (again && cloud);
      lastPull = Date.now();
      return true;
    } catch (err) {
      if (cloud?.token !== token) return false; // 途中登出或改過密碼，這個錯誤已經過時
      if (err.status === 401) save({ ...cloud, token: null });
      problem = err.message;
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
  $('cloud-url-field').hidden = Boolean(CLOUD_URL);
  $('cloud-invite-field').hidden = $('cloud-privacy').hidden = !creating;
  $('cloud-invite').required = creating;
  $('cloud-password').autocomplete = creating ? 'new-password' : 'current-password';
  $('cloud-connect').textContent = creating ? '建立帳號' : '登入';
  $('cloud-mode').textContent = creating ? '已經有帳號？登入' : '第一次用？建立帳號';
  $('cloud-title').textContent = on ? `帳號：${cloud.user.name}` : '帳號、外接 AI（選用）';
  $('members').hidden = !cloud?.user?.admin;
  if (!on) {
    show(cloud ? `${problem || '已登出'}。手機上的紀錄都還在，登入後會接著同步。` : '');
    return;
  }
  const at = cloud.at ? new Date(cloud.at) : null;
  const when = at ? `${L.formatDate(L.localDate(at))} ${L.pad(at.getHours())}:${L.pad(at.getMinutes())}` : '還沒有';
  show(`${cloud.user.name}，${problem ? `${problem}，紀錄先存在手機，之後會再試。上次同步：${when}` : `已同步：${when}`}`);
  $('ai-url').textContent = `${cloud.url}/mcp`;
}

async function renderAis() {
  if (!cloud?.token) return;
  try {
    const { ais } = await call('ais');
    $('ai-list').innerHTML = ais.map((a) => {
      const at = new Date(a.createdAt);
      return `<div class="item"><div><b>${L.escapeHtml(a.name)}</b><small>${L.formatDate(L.localDate(at))} 連接・${a.body ? '可以看體重' : '看不到體重'}・${a.plan ? '可以寫菜單' : '不能寫菜單'}</small></div>` +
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

/** 上次登入的是別人時，先問清楚，免得把兩個人的紀錄混在一起 */
const mayMix = (user) => !cloud?.user || cloud.user.id === user.id || !toRecords(app.data()).size ||
  confirm(`這支手機上有${cloud.user.name}的紀錄，登入後會一起存進${user.name}的帳號。要繼續嗎？`);

async function connect(e) {
  e.preventDefault();
  const button = $('cloud-connect');
  button.disabled = true;
  show(creating ? '建立中…' : '登入中…');
  try {
    const url = CLOUD_URL || cleanUrl($('cloud-url').value);
    const { token, user } = await call(creating ? 'register' : 'login', {
      name: $('cloud-name').value, password: $('cloud-password').value, ...(creating && { invite: $('cloud-invite').value }),
    }, { url });
    if (!mayMix(user)) {
      call('logout', {}, { url, token }).catch(() => {});
      show('沒有登入，紀錄沒有變動。');
      return;
    }
    const same = cloud?.url === url && cloud.user?.id === user.id; // 同一個人重新登入，接著上次的進度
    problem = '';
    const wasNew = creating;
    creating = false;
    save({ ...FIRST, ...(same && cloud), url, token, user });
    $('cloud-form').reset();
    if (await sync()) app.toast(wasNew ? `帳號建立好了，${user.name}` : `${user.name}，已登入`);
    refresh();
  } catch (err) {
    show(err.message);
  } finally {
    button.disabled = false;
  }
}

const refresh = () => { renderAis(); renderMembers(); };

// ── 管理朋友 ─────────────────────────────

async function renderMembers() {
  if (!cloud?.token || !cloud.user.admin) return;
  try {
    const { members } = await call('members');
    $('member-list').innerHTML = members.map((m) => {
      const name = L.escapeHtml(m.name);
      const buttons = m.id === cloud.user.id ? '' :
        ['reset:重設密碼', 'remove:移除'].map((x) => x.split(':')).map(([act, text]) => `<button type="button" class="link" data-member="${L.escapeHtml(m.id)}" data-name="${name}" data-act="${act}" aria-label="${text}：${name}">${text}</button>`).join('');
      return `<div class="item"><div><b>${name}</b><small>${L.formatDate(L.localDate(new Date(m.created)))} 加入${m.admin ? '・管理的人' : ''}</small></div>${buttons}</div>`;
    }).join('');
  } catch (err) {
    $('member-list').innerHTML = `<p class="empty">${L.escapeHtml(err.message)}，看不到清單。</p>`;
  }
}

async function manage(e) {
  const button = e.target.closest('[data-member]');
  if (!button) return;
  const { member: id, name, act } = button.dataset;
  if (!confirm(act === 'reset' ? `重設${name}的密碼？原本的密碼會失效。` : `移除${name}？雲端上的紀錄會一起刪除，對方手機上的還在。`)) return;
  button.disabled = true;
  $('member-note').textContent = '';
  try {
    const { password } = await call(`members/${act}`, { id });
    if (act === 'reset') $('member-note').textContent = `${name}的新密碼：${password}　請私下傳給對方，登入後再自己改掉。離開這頁就看不到了。`;
    else { app.toast(`已移除${name}`); renderMembers(); }
  } catch (err) {
    app.toast(`沒有完成：${err.message}`);
  }
  button.disabled = false;
}

async function changePassword(e) {
  e.preventDefault();
  try {
    const { token } = await call('password', { old: $('password-old').value, password: $('password-new').value });
    save({ ...cloud, token });
    $('password-form').reset();
    $('password-form').closest('details').open = false;
    app.toast('密碼改好了');
    renderAis();
  } catch (err) {
    app.toast(`沒有改：${err.message}`);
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

function logout() {
  if (!confirm('要登出嗎？手機和雲端上的紀錄都會留著。')) return;
  call('logout').catch(() => {}); // 沒有網路也能登出
  clearTimeout(timer);
  problem = '';
  save({ ...cloud, token: null }); // 記得上次是誰、同步到哪
  render();
}

async function erase() {
  if (!confirm('刪除你的帳號和雲端上的全部紀錄？手機上的紀錄會留著。')) return;
  try {
    await call('delete');
  } catch (err) {
    app.toast(`沒有刪除：${err.message}`);
    return;
  }
  clearTimeout(timer);
  problem = '';
  save(null);
  render();
  app.toast('帳號和雲端紀錄已刪除');
}

export function initCloud(from) {
  app = from;
  try { cloud = JSON.parse(localStorage.getItem(KEY)); } catch { cloud = null; }
  $('cloud-form').addEventListener('submit', connect);
  $('cloud-mode').addEventListener('click', () => { creating = !creating; problem = ''; render(); });
  $('cloud-sync').addEventListener('click', () => { sync(); refresh(); });
  $('member-list').addEventListener('click', manage);
  $('password-form').addEventListener('submit', changePassword);
  $('ai-copy').addEventListener('click', copyAiUrl);
  $('ai-list').addEventListener('click', revoke);
  $('cloud-off').addEventListener('click', logout);
  $('cloud-erase').addEventListener('click', erase);
  $('cloud').addEventListener('toggle', () => { if ($('cloud').open) refresh(); else $('member-note').textContent = ''; });
  if (CLOUD_URL && !cloud?.token) $('cloud').open = true;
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
