import * as L from './lib.js';
import { EXERCISES, BAR_LIFTS } from './exercises.js';
import { initMachines, showMachineLink } from './machine-guide.js';
import { initOrganize, openOrganize } from './organize.js';
import { initRest, startRest, stopRest } from './rest.js';
import { load, update, onExternalChange, newId } from './store.js';

const $ = (id) => document.getElementById(id);
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
const NEW_EXERCISE = '__new__';
const ORGANIZE = '__organize__';
const TABS = { lift: '重訓', run: '跑步', weight: '體重', log: '歷史', backup: '備份' };
const PAGE = 60;

let data = L.emptyData();
let runLimit = PAGE;
let logLimit = PAGE;
const dateEdited = { 'lift-date': false, 'run-date': false, 'weight-date': false };

// ── 提示與儲存 ─────────────────────────────

let toastTimer;
function toast(text, undo) {
  $('toast-text').textContent = text;
  $('toast-undo').hidden = !undo;
  $('toast-undo').onclick = () => { $('toast').hidden = true; undo(); };
  $('toast').hidden = false;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => { $('toast').hidden = true; }, undo ? 7000 : 5000);
}

/** 成功才回傳 true；存不進去要讓使用者知道，不可假裝已記錄 */
function commit(change) {
  try {
    data = update(change);
  } catch (err) {
    toast(`沒有存成功：${err.name === 'QuotaExceededError' ? '儲存空間已滿' : err.message}`);
    return false;
  }
  render();
  return true;
}

function remove(kind, id) {
  if (kind === 'sets') {
    let undo;
    if (commit((d) => { undo = L.removeSet(d, id); }) && undo) toast('已刪除', () => commit(undo));
    return;
  }
  let index;
  let removed;
  const ok = commit((d) => {
    index = d[kind].findIndex((x) => x.id === id);
    if (index >= 0) [removed] = d[kind].splice(index, 1);
  });
  if (ok && removed) toast('已刪除', () => commit((d) => { d[kind].splice(index, 0, removed); }));
}

// ── 重訓 ─────────────────────────────

// sets 依記錄順序存放；同一天內維持這個順序
const setsOf = (ex) => data.sets.filter((s) => s.ex === ex);
const newestDate = (sets) => sets.reduce((max, s) => (s.date > max ? s.date : max), '');

const readNumber = (id) => {
  const t = $(id).value.trim().replace(',', '.');
  return /^\d+(\.\d+)?$/.test(t) ? Number(t) : NaN;
};

const BUILT_IN = new Set(EXERCISES.flatMap((g) => g.items.map((i) => i.name)));
const GROUPS = EXERCISES.map((g) => g.group);
const customNames = () => [...new Set([...data.customExercises, ...data.sets.map((s) => s.ex)])].filter((n) => !BUILT_IN.has(n));
/** 自訂動作的分類；還沒歸類是空字串 */
const groupOf = (name) => {
  const group = Object.hasOwn(data.customGroups, name) ? data.customGroups[name] : '';
  return GROUPS.includes(group) ? group : '';
};
const setGroup = (d, name, group) => { d.customGroups = Object.fromEntries([...Object.entries(d.customGroups), [name, group]]); };

function renderExercises(selected) {
  const custom = customNames();
  const option = (n) => `<option value="${esc(n)}">${esc(n)}</option>`;
  const mine = (group) => custom.filter((n) => groupOf(n) === group).map(option).join('');
  const loose = mine('');
  $('lift-ex').innerHTML =
    (loose ? `<optgroup label="自訂">${loose}</optgroup>` : '') +
    EXERCISES.map((g) => `<optgroup label="${g.group}">${mine(g.group)}${g.items.map((i) => option(i.name)).join('')}</optgroup>`).join('') +
    `<optgroup label="管理"><option value="${NEW_EXERCISE}">＋ 新增動作…</option>${
      custom.length ? `<option value="${ORGANIZE}">整理自訂動作…</option>` : ''}</optgroup>`;
  $('lift-ex').value = selected;
  showOrganizeLink();
}

/** 目前的動作是還沒歸類的自訂動作時，直接給入口 */
function showOrganizeLink() {
  const show = !BUILT_IN.has(currentEx) && groupOf(currentEx) === '';
  $('organize-open').hidden = !show;
  if (show) $('organize-open').textContent = `把「${currentEx}」歸到分類`;
}

let currentEx = '槓鈴深蹲';
let unit = 'kg';
const STEP = { kg: 2.5, lb: 5 };
const defaultLoad = (ex, u) => (BAR_LIFTS.has(ex) ? L.BAR[u] : 0);

function setUnit(next) {
  unit = next;
  for (const b of document.querySelectorAll('[data-unit]')) b.setAttribute('aria-pressed', b.dataset.unit === unit);
  for (const b of document.querySelectorAll('[data-step="lift-kg"]')) {
    const less = b.dataset.by.startsWith('-');
    b.dataset.by = less ? -STEP[unit] : STEP[unit];
    b.setAttribute('aria-label', `${less ? '減' : '加'} ${STEP[unit]} ${unit === 'lb' ? '磅' : '公斤'}`);
  }
}

/** 換單位時一起換算；還沒紀錄的動作若是預設值，就換成該單位的預設（空槓 20 kg／45 lb） */
function switchUnit(next) {
  if (next === unit) return;
  const now = readNumber('lift-kg');
  if (now >= 0) {
    const untouched = !setsOf(currentEx).length && now === defaultLoad(currentEx, unit);
    $('lift-kg').value = untouched ? defaultLoad(currentEx, next) : L.convertLoad(now, unit, next);
  }
  setUnit(next);
  renderLiftHints();
}

// ── 目標次數：跟著動作記住；次數欄預先帶出目標，沒做滿再改成實際數字 ──

let goal = null;
let filledReps = 8; // 自動帶出的次數，用來判斷使用者改過沒有

function fillReps(n) {
  filledReps = n;
  $('lift-reps').value = n;
}

function setGoal(n) {
  goal = n ?? null;
  const select = $('lift-goal');
  if (goal && ![...select.options].some((o) => Number(o.value) === goal)) select.add(new Option(`${goal} 下`, goal));
  select.value = goal ?? '';
}

let rir = null; // 還能再做幾下；每組重填，不沿用上一組

function setRir(n) {
  rir = n;
  for (const b of document.querySelectorAll('[data-rir]')) b.setAttribute('aria-pressed', Number(b.dataset.rir) === rir);
}

function selectExercise(name) {
  currentEx = name;
  $('lift-ex').value = name;
  const sets = setsOf(name);
  const day = newestDate(sets);
  const last = sets.filter((s) => s.date === day && !s.drop).at(-1);
  setDrop(null);
  setUnit(last?.unit ?? 'kg');
  $('lift-kg').value = last ? L.fromKg(last.kg, unit) : defaultLoad(name, unit);
  setRir(null);
  setGoal(last?.goal);
  fillReps(goal ?? last?.reps ?? 8);
  showMachineLink(name);
  showOrganizeLink();
  renderLiftHints();
}

// ── 中途降重：降重部分接在同一組後面，做完才開始休息 ──

let dropFrom = null; // 降重前的重量與次數，做完後填回去給下一組用

function setDrop(from) {
  dropFrom = from;
  $('drop-note').hidden = !from;
  $('lift-save').textContent = from ? '記錄降重' : '記錄這組';
  $('lift-drop').textContent = from ? '記錄，再降一次' : '記錄，接著降重';
}

function endDrop() {
  if (!dropFrom) return;
  setUnit(dropFrom.unit);
  $('lift-kg').value = dropFrom.value;
  fillReps(goal ?? dropFrom.reps);
  setDrop(null);
  renderLiftHints();
}

let editing = null;
function editSet(id) {
  editing = data.sets.find((s) => s.id === id);
  if (!editing) return;
  const u = editing.unit ?? 'kg';
  $('edit-title').textContent = `修改 ${editing.ex}`;
  $('edit-unit').textContent = `重量 ${u}`;
  $('edit-kg').value = L.fromKg(editing.kg, u);
  $('edit-reps').value = editing.reps;
  $('edit-rir').value = editing.rir ?? '';
  $('edit-goal').value = editing.goal ?? '';
  $('edit-goal-box').hidden = Boolean(editing.drop); // 降重部分沒有自己的目標
  $('edit-error').textContent = '';
  $('edit-dialog').showModal();
}

/** 檢查輸入；有問題回傳 { error } */
function readSet(kgId, repsId, u) {
  const kg = $(kgId).value.trim() === '' ? 0 : L.toKg(readNumber(kgId), u);
  const reps = readNumber(repsId);
  if (!(kg >= 0 && kg <= 2000)) return { error: '重量請填數字，最多 2000 kg' };
  if (!Number.isInteger(reps) || reps < 1 || reps > 9999) return { error: '次數請填 1 以上的整數' };
  return { kg, reps };
}

const PLATE_LOOK = {
  45: ['#2464c4', 84, 14], 35: ['#f2c21b', 76, 12],
  25: ['#d8342a', 84, 15], 20: ['#2464c4', 84, 13], 15: ['#f2c21b', 74, 12], 10: ['#2f9a50', 62, 11],
  5: ['#f4f0ec', 48, 9], 2.5: ['#3b3b40', 38, 7], 1.25: ['#a9adb3', 30, 6],
};

const LB_LOOK = { 25: ['#2f9a50', 64, 11], 10: ['#f4f0ec', 50, 9], 5: ['#3b3b40', 40, 7], 2.5: ['#a9adb3', 32, 6] };
const plateLook = (p) => (unit === 'lb' && LB_LOOK[p]) || PLATE_LOOK[p];

function renderBarbell(weight) {
  const show = BAR_LIFTS.has(currentEx) && weight >= 0;
  $('barbell').hidden = !show;
  if (!show) return;
  const { plates, rest, belowBar } = L.platesPerSide(weight, unit);
  const bar = `${L.BAR[unit]} ${unit}`;
  const total = plates.reduce((w, p) => w + plateLook(p)[2] + 2, 0);
  const scale = Math.min(1, 84 / Math.max(total, 1));
  let x = 0;
  const side = plates.map((p) => {
    const [fill, h, w] = plateLook(p);
    const rect = `<rect x="${x * scale}" y="${48 - h / 2}" width="${w * scale}" height="${h}" rx="2.5" fill="${fill}" stroke="#0006"/>` +
      `<rect x="${(x + w - 3) * scale}" y="${50 - h / 2}" width="${2 * scale}" height="${h - 4}" fill="#0003"/>`;
    x += w + 2;
    return rect;
  }).join('');
  const half = `<rect x="0" y="43.5" width="92" height="9" rx="2" fill="#b9bdc2"/><rect x="-6" y="38" width="6" height="20" rx="2" fill="#d5d8dc"/>${side}`;
  $('barbell-svg').innerHTML =
    `<rect x="70" y="45.5" width="220" height="5" fill="#d5d8dc"/><rect x="70" y="48.5" width="220" height="2" fill="#8d9298"/>` +
    `<g transform="translate(262)">${half}</g><g transform="translate(98) scale(-1 1)">${half}</g>`;
  const text = belowBar ? `比 ${bar} 標準槓鈴還輕`
    : plates.length ? `每邊 ${plates.join(' + ')} ${unit}，槓心 ${bar}${rest ? `（每邊還差 ${rest} ${unit}）` : ''}`
      : rest ? `槓心 ${bar}（每邊還差 ${rest} ${unit}）` : `空槓 ${bar}`;
  $('barbell-text').textContent = text;
  $('barbell-svg').setAttribute('aria-label', text);
}

function renderLiftHints() {
  const weight = readNumber('lift-kg');
  renderBarbell(weight);
  const equal = unit === 'lb' && weight > 0 ? `${weight} lb 約 ${L.convertLoad(weight, 'lb', 'kg')} kg\n` : '';
  const before = setsOf(currentEx).filter((s) => s.date < $('lift-date').value);
  const day = newestDate(before);
  $('lift-last').textContent = equal + (day
    ? `上次 ${L.formatDate(day)}：${L.formatSets(before.filter((s) => s.date === day))}`
    : '這個動作還沒有先前的紀錄');
}

const groupBy = (list, key) => {
  const map = new Map();
  for (const x of list) map.has(x[key]) ? map.get(x[key]).push(x) : map.set(x[key], [x]);
  return map;
};

/** open 是點整列時的動作：'run' 看詳細、'edit' 修改 */
const itemRow = (kind, x, main, sub, open) => {
  const body = `<b>${main}</b>${sub ? `<small>${sub}</small>` : ''}`;
  return `<div class="item">${open ? `<button class="open" data-${open}="${esc(x.id)}">${body}</button>` : `<div>${body}</div>`}` +
  `<button class="del" data-del="${kind}" data-id="${esc(x.id)}" aria-label="刪除這筆">×</button></div>`;
};

function renderLift() {
  const date = $('lift-date').value;
  const today = date === L.localDate();
  $('lift-day').textContent = today ? '今天的組數' : L.isDate(date) ? `${L.formatDate(date)}的組數` : '組數';
  const groups = groupBy(data.sets.filter((s) => s.date === date), 'ex');
  $('lift-list').innerHTML = [...groups].map(([ex, sets]) =>
    `<h3>${esc(ex)}</h3>${L.groupSets(sets).map((group, i) => group.map((s, j) =>
      itemRow('sets', s, `${L.formatLoad(s)} × ${s.reps}`, [`第 ${i + 1} 組`, j ? '降重' : L.goalNote(s), L.rirNote(s)].filter(Boolean).join('・'), 'edit')).join('')).join('')}`,
  ).join('') || '<p class="empty">還沒有紀錄。選好動作、重量和次數，做完一組就按「記錄這組」。</p>';
}

// ── 跑步 ─────────────────────────────

const runOrder = (r) => r.start ?? `${r.date}T00:00:00`;
const sortedRuns = () => [...data.runs].sort((a, b) => (runOrder(a) < runOrder(b) ? 1 : -1));
const runLine = (r) => `${L.formatKm(r.km)} km・${L.formatDuration(r.sec)}・${L.formatPace(r.sec, r.km)}`;
const moreButton = (kind) => `<button class="go quiet more" data-more="${kind}">顯示更多</button>`;

function renderRuns() {
  const runs = sortedRuns();
  $('run-list').innerHTML = runs.slice(0, runLimit).map((r) => itemRow('runs', r, runLine(r), esc(
    [L.formatDate(r.date), r.start?.slice(11, 16), r.hr ? `心率 ${r.hr}` : '', r.title].filter(Boolean).join('・'),
  ), 'run')).join('') + (runs.length > runLimit ? moreButton('run') : '') ||
    '<p class="empty">還沒有跑步紀錄。從 Garmin 匯入，或手動新增一筆。</p>';
}

function showRun(id) {
  const r = data.runs.find((x) => x.id === id);
  if (!r) return;
  $('run-title').textContent = r.title || '跑步';
  $('run-when').textContent = [L.formatDate(r.date), r.start?.slice(11, 16), r.src === 'garmin' ? 'Garmin' : '手動新增'].filter(Boolean).join('・');
  const stat = (label, value) => `<div><dt>${esc(label)}</dt><dd>${esc(value)}</dd></div>`;
  $('run-stats').innerHTML = stat('距離', `${L.formatKm(r.km)} km`) + stat('時間', L.formatDuration(r.sec)) +
    stat('平均配速', L.formatPace(r.sec, r.km)) + stat('平均心率', r.hr ? `${r.hr} bpm` : '–');

  const laps = r.laps ?? [];
  const fastest = Math.max(...laps.map((l) => l.km / l.sec));
  $('run-laps').innerHTML = laps.length
    ? `<h3>每圈配速</h3><ol class="laps">${laps.map((l, i) =>
      `<li><span>${i + 1}</span><div style="width:${((l.km / l.sec / fastest) * 100).toFixed(1)}%"><b>${L.formatPace(l.sec, l.km)}</b></div>` +
      `<small>${L.formatKm(l.km)} km${l.hr ? `<br>心率 ${l.hr}` : ''}</small></li>`).join('')}</ol>`
    : `<p class="soft">${r.src === 'garmin'
      ? '沒有每圈配速。CSV 只有整趟的數據；在 Garmin Connect 打開這次跑步、匯出 TCX 再匯入，就會補到這一筆。'
      : '手動新增的跑步只有基本數據。匯入同一次跑步的 Garmin 檔案，就會補上詳細內容。'}</p>`;

  const extra = r.extra ?? [];
  $('run-extra').innerHTML = extra.length
    ? `<h3>Garmin 其他數據</h3><dl class="extra">${extra.map(([k, v]) => stat(k, v)).join('')}</dl>` : '';
  $('run-dialog').showModal();
  $('run-dialog').scrollTop = 0;
}

const readTime = () => {
  const parts = ['run-h', 'run-m', 'run-s'].map((id) => ($(id).value.trim() === '' ? 0 : readNumber(id)));
  return parts[0] * 3600 + parts[1] * 60 + parts[2];
};

async function importRuns(files) {
  const found = { runs: [], skipped: 0, invalid: 0 };
  const problems = [];
  for (const file of files) {
    try {
      const ext = file.name.toLowerCase().split('.').pop();
      if (ext === 'fit' || ext === 'zip') throw new Error('不支援原始檔，請改匯出 CSV 或 TCX');
      const text = await file.text();
      let part;
      if (text.trimStart().startsWith('<')) {
        const doc = new DOMParser().parseFromString(text, 'application/xml');
        const root = doc.documentElement.localName;
        if (doc.querySelector('parsererror')) throw new Error('檔案內容不完整');
        if (root === 'TrainingCenterDatabase') part = L.parseTcx(doc);
        else if (root === 'gpx') part = L.parseGpx(doc);
        else throw new Error('不是 TCX 或 GPX 檔');
      } else part = L.parseGarminCsv(text);
      found.runs.push(...part.runs);
      found.skipped += part.skipped;
      found.invalid += part.invalid;
    } catch (err) {
      problems.push(`${file.name}：${err.message}`);
    }
  }
  const lines = [];
  if (found.runs.length) {
    let merged;
    const ok = commit((d) => {
      merged = L.mergeRuns(d.runs, found.runs.map((r) => ({ id: newId(), ...r })));
      d.runs = merged.runs;
    });
    if (!ok) return;
    lines.push(`新增 ${merged.added} 筆跑步`);
    if (merged.filled) lines.push(`${merged.filled} 筆已有的跑步補上詳細內容`);
    const same = merged.duplicates - merged.filled;
    if (same > 0) lines.push(`${same} 筆已經有了，略過`);
  } else if (!problems.length) lines.push('檔案裡沒有可匯入的跑步');
  if (found.skipped) lines.push(`${found.skipped} 筆不是跑步，略過`);
  if (found.invalid) lines.push(`${found.invalid} 筆缺少距離或時間，沒有匯入`);
  toast([...lines, ...problems].join('\n'));
}

// ── 體重 ─────────────────────────────

const changeText = (n) => (n === 0 ? '和上次一樣' : `比上次${n > 0 ? '增加' : '減少'} ${Math.abs(n)} kg`);

function renderWeight() {
  const today = L.localDate();
  const history = L.weightHistory(data.weights);
  const doneToday = history.some((w) => w.date === today);
  const due = L.isSunday(today) && !doneToday;
  $('weight-due').hidden = !due;
  $('weight-status').textContent = due ? '今天是週日，記得量體重。'
    : doneToday ? '今天已經量過了，再記錄一次會更新今天的數字。'
      : `下次量測：${L.formatDate(L.nextSunday(today))}`;
  $('weight-list').innerHTML = history.map((w) => itemRow('weights', w, `${w.kg} kg`,
    [L.formatDate(w.date), w.change === null ? '' : changeText(w.change)].filter(Boolean).join('・'))).join('') ||
    '<p class="empty">還沒有體重紀錄。每週日量一次，這裡會列出和上次的差距。</p>';
}

// ── 歷史、摘要、備份 ─────────────────────────────

function renderLog() {
  const sets = groupBy(data.sets, 'date');
  const runs = groupBy(sortedRuns(), 'date');
  const weights = groupBy(data.weights, 'date');
  const days = [...new Set([...sets.keys(), ...runs.keys(), ...weights.keys()])].sort().reverse();
  $('log-list').innerHTML = days.slice(0, logLimit).map((day) => {
    const lifts = [...groupBy(sets.get(day) ?? [], 'ex')].map(([ex, list]) =>
      `<p><b>${esc(ex)}</b>　${L.formatSets(list)}</p>`);
    const weighed = (weights.get(day) ?? []).map((w) => `<p><b>體重</b>　${w.kg} kg</p>`);
    const ran = (runs.get(day) ?? []).map((r) => `<button class="open" data-run="${esc(r.id)}"><b>跑步</b>　${runLine(r)}</button>`);
    return `<div class="log-day"><h2>${L.formatDate(day)}</h2>${[...weighed, ...ran, ...lifts].join('')}</div>`;
  }).join('') + (days.length > logLimit ? moreButton('log') : '') ||
    '<p class="empty" style="padding-top:20px">記錄重訓、跑步或體重後，每天的內容會排在這裡。</p>';
}

function renderSummary() {
  const from = L.weekStart(L.localDate());
  const to = L.localDate();
  const inWeek = (x) => x.date >= from && x.date <= to;
  const liftDays = new Set(data.sets.filter(inWeek).map((s) => s.date)).size;
  const km = data.runs.filter(inWeek).reduce((sum, r) => sum + r.km, 0);
  $('week').innerHTML = `<span>本週重訓 ${liftDays} 天，</span><span>跑步 ${L.formatKm(km)} km</span>`;
  $('backup-status').textContent =
    `目前有 ${data.sets.length} 組重訓、${data.runs.length} 筆跑步、${data.weights.length} 筆體重。` +
    (data.lastBackup ? `上次備份：${L.formatDate(data.lastBackup)}。` : '還沒有備份過。');
}

async function exportBackup() {
  const date = L.localDate();
  const name = `aki-fitness-${date}.json`;
  const text = JSON.stringify({ ...data, lastBackup: date }, null, 1);
  const file = new File([text], name, { type: 'application/json' });
  if (matchMedia('(pointer: coarse)').matches && navigator.canShare?.({ files: [file] })) {
    try {
      await navigator.share({ files: [file] });
    } catch (err) {
      if (err.name !== 'AbortError') toast(`匯出失敗：${err.message}`);
      return; // 取消分享就不算備份過
    }
  } else {
    const url = URL.createObjectURL(file);
    const a = Object.assign(document.createElement('a'), { href: url, download: name });
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 60000);
  }
  if (commit((d) => { d.lastBackup = date; })) toast('備份檔已匯出，請確認檔案有存好');
}

async function restoreBackup(file) {
  try {
    const backup = L.parseBackup(await file.text());
    let result;
    if (commit((d) => { result = L.mergeBackup(d, backup); return result.data; })) {
      toast(`已補上 ${result.sets} 組重訓、${result.runs} 筆跑步、${result.weights} 筆體重`);
    }
  } catch (err) {
    toast(`沒有還原：${err.message}`);
  }
}

// ── 問 Claude ─────────────────────────────

/** 只組文字，不連線：由使用者自己分享或貼到 Claude */
function renderAsk() {
  $('ask-text').value = L.buildPrompt(data, {
    today: L.localDate(),
    question: $('ask-question').value,
    weeks: Number($('ask-weeks').value),
    lifts: $('ask-lifts').checked,
    runs: $('ask-runs').checked,
    weights: $('ask-weights').checked,
  });
  $('ask-done').hidden = true;
}

async function copyAsk() {
  try {
    await navigator.clipboard.writeText($('ask-text').value);
    $('ask-result').textContent = '已複製。打開你常用的 Claude 對話，長按輸入框選「貼上」再送出。';
  } catch {
    $('ask-preview').open = true;
    $('ask-text').focus();
    $('ask-text').select();
    $('ask-result').textContent = '沒辦法自動複製。上面的文字已經選好，請按「拷貝」，再到你的 Claude 對話貼上。';
  }
  $('ask-done').hidden = false;
  $('ask-done').scrollIntoView({ block: 'nearest' });
}

// ── 畫面切換與事件 ─────────────────────────────

function render() {
  renderExercises(currentEx);
  renderLift();
  renderLiftHints();
  renderRuns();
  renderWeight();
  renderLog();
  renderSummary();
}

function showTab(tab) {
  for (const t of Object.keys(TABS)) $(`tab-${t}`).hidden = t !== tab;
  for (const b of document.querySelectorAll('nav button')) {
    b.dataset.tab === tab ? b.setAttribute('aria-current', 'page') : b.removeAttribute('aria-current');
  }
  $('heading').textContent = TABS[tab];
  $('machine-camera').hidden = tab !== 'lift';
  scrollTo(0, 0);
}

/** 沒手動改過日期就跟著今天走，app 開過午夜也不會記錯天 */
function refreshDates() {
  for (const id of Object.keys(dateEdited)) if (!dateEdited[id]) $(id).value = L.localDate();
}

document.querySelector('nav').addEventListener('click', (e) => {
  const tab = e.target.closest('button')?.dataset.tab;
  if (tab) showTab(tab);
});

document.addEventListener('click', (e) => {
  const b = e.target.closest('button');
  if (!b) return;
  if (b.dataset.del) remove(b.dataset.del, b.dataset.id);
  if (b.dataset.run) showRun(b.dataset.run);
  if (b.dataset.edit) editSet(b.dataset.edit);
  if (b.dataset.more === 'run') { runLimit += PAGE; renderRuns(); }
  if (b.dataset.more === 'log') { logLimit += PAGE; renderLog(); }
  if (b.dataset.step) {
    const id = b.dataset.step;
    const now = readNumber(id);
    const min = id === 'lift-reps' ? 1 : 0;
    $(id).value = Math.max(min, Math.round(((now >= 0 ? now : 0) + Number(b.dataset.by)) * 100) / 100);
    renderLiftHints();
  }
});

$('lift-ex').addEventListener('change', (e) => {
  const choice = e.target.value;
  if (choice !== NEW_EXERCISE && choice !== ORGANIZE) return selectExercise(choice);
  e.target.value = currentEx;
  if (choice === ORGANIZE) return openOrganize();
  $('ex-name').value = $('ex-group').value = '';
  $('ex-dialog').showModal();
});
$('ask-open').addEventListener('click', () => { renderAsk(); $('ask-dialog').showModal(); });
$('ask-close').addEventListener('click', () => $('ask-dialog').close());
$('ask-dialog').addEventListener('click', (e) => { if (e.target === e.currentTarget) e.target.close(); });
$('ask-form').addEventListener('input', renderAsk);
$('ask-form').addEventListener('submit', (e) => { e.preventDefault(); copyAsk(); });
// 有分享選單的裝置（iPhone）以分享為主，複製為輔
$('ask-share').hidden = !navigator.share;
$('ask-copy').classList.toggle('quiet', Boolean(navigator.share));
$('ask-share').addEventListener('click', async () => {
  try {
    await navigator.share({ text: $('ask-text').value });
  } catch (err) {
    if (err.name === 'AbortError') return;
    $('ask-result').textContent = '分享選單打不開，請改按「複製」，再到你的 Claude 對話貼上。';
    $('ask-done').hidden = false;
  }
});
$('ask-ideas').addEventListener('click', (e) => {
  const b = e.target.closest('button');
  if (!b) return;
  $('ask-question').value = b.textContent;
  renderAsk();
});
$('run-close').addEventListener('click', () => $('run-dialog').close());
$('run-dialog').addEventListener('click', (e) => { if (e.target === e.currentTarget) e.target.close(); });
$('ex-cancel').addEventListener('click', () => $('ex-dialog').close());
$('ex-form').addEventListener('submit', (e) => {
  e.preventDefault();
  const name = $('ex-name').value.trim();
  if (!name) return;
  const group = $('ex-group').value;
  const exists = [...$('lift-ex').options].some((o) => o.value === name);
  const change = (d) => {
    if (!exists) d.customExercises.push(name);
    if (group && !BUILT_IN.has(name)) setGroup(d, name, group);
  };
  if (exists && !group || commit(change)) {
    $('ex-dialog').close();
    selectExercise(name);
  }
});

$('lift-kg').addEventListener('input', renderLiftHints);
for (const b of document.querySelectorAll('[data-unit]')) b.addEventListener('click', () => switchUnit(b.dataset.unit));
$('lift-date').addEventListener('change', (e) => {
  endDrop();
  dateEdited['lift-date'] = e.target.value !== '' && e.target.value !== L.localDate();
  refreshDates();
  renderLift();
  renderLiftHints();
});
for (const id of ['lift-kg', 'lift-reps']) $(id).addEventListener('focus', (e) => e.target.select());

function recordSet(continues) {
  refreshDates();
  const { kg, reps, error } = readSet('lift-kg', 'lift-reps', unit);
  const date = $('lift-date').value;
  if (error) return toast(error);
  if (!L.isDate(date)) return toast('請選日期');
  const set = { id: newId(), date, ex: currentEx, kg, unit, reps, ...(rir !== null && { rir }), ...(dropFrom ? { drop: true } : goal && { goal }) };
  if (!commit((d) => { d.sets.push(set); })) return;
  setRir(null);
  const live = date === L.localDate(); // 補記過去的日期不需要休息
  if (continues) {
    const value = readNumber('lift-kg') || 0;
    stopRest();
    setDrop(dropFrom ?? { value, unit, reps });
    $('lift-kg').value = L.dropLoad(value, unit, value >= L.BAR[unit] ? defaultLoad(currentEx, unit) : 0);
    renderLiftHints();
  } else {
    endDrop();
    fillReps(goal ?? readNumber('lift-reps'));
    if (live) startRest();
  }
  toast(`已記錄 ${currentEx} ${L.formatLoad(set)} × ${L.formatReps(set)}${set.drop ? '（降重）' : ''}${L.rirNote(set) && `，${L.rirNote(set)}`}`, () => {
    endDrop();
    if (live) stopRest();
    remove('sets', set.id);
  });
}
for (const b of document.querySelectorAll('[data-rir]')) {
  b.addEventListener('click', () => setRir(Number(b.dataset.rir) === rir ? null : Number(b.dataset.rir)));
}
for (let n = 1; n <= 30; n++) $('lift-goal').add(new Option(`${n} 下`, n));
$('lift-goal').addEventListener('change', (e) => {
  setGoal(Number(e.target.value) || null);
  // 已經填了實際次數，或正在降重，就不要蓋掉
  if (goal && !dropFrom && readNumber('lift-reps') === filledReps) fillReps(goal);
});
$('lift-form').addEventListener('submit', (e) => { e.preventDefault(); recordSet(false); });
$('lift-drop').addEventListener('click', () => recordSet(true));
$('drop-cancel').addEventListener('click', () => {
  endDrop();
  if ($('lift-date').value === L.localDate()) startRest();
});

$('edit-cancel').addEventListener('click', () => $('edit-dialog').close());
$('edit-form').addEventListener('input', () => { $('edit-error').textContent = ''; });
$('edit-form').addEventListener('submit', (e) => {
  e.preventDefault();
  const { kg, reps, error } = readSet('edit-kg', 'edit-reps', editing.unit ?? 'kg');
  if (error) { $('edit-error').textContent = error; return; }
  const target = $('edit-goal').value.trim() === '' ? null : readNumber('edit-goal');
  if (target !== null && !(Number.isInteger(target) && target >= 1 && target <= 9999)) {
    $('edit-error').textContent = '目標次數請填 1 以上的整數，或留空';
    return;
  }
  const { id, drop } = editing;
  const left = $('edit-rir').value === '' ? null : Number($('edit-rir').value);
  if (commit((d) => { Object.assign(d.sets.find((s) => s.id === id) ?? {}, { kg, reps, rir: left, ...(!drop && { goal: target }) }); })) {
    $('edit-dialog').close();
    toast('已修改');
  }
});

$('run-date').addEventListener('change', (e) => {
  dateEdited['run-date'] = e.target.value !== '' && e.target.value !== L.localDate();
  refreshDates();
});
$('run-form').addEventListener('input', () => {
  $('run-pace').textContent = `配速 ${L.formatPace(readTime(), readNumber('run-km'))}`;
});
$('run-form').addEventListener('submit', (e) => {
  e.preventDefault();
  refreshDates();
  const km = readNumber('run-km');
  const sec = readTime();
  const hr = $('run-hr').value.trim() === '' ? null : readNumber('run-hr');
  if (!(km >= 0.01 && km <= 2000)) return toast('距離請填大於 0 的公里數');
  if (!(sec >= 1)) return toast('請填跑步時間');
  if (hr !== null && !(hr >= 30 && hr <= 250)) return toast('平均心率請填 30 到 250');
  const run = { id: newId(), date: $('run-date').value, start: null, km, sec, hr, title: '', src: 'manual' };
  if (!commit((d) => { d.runs.push(run); })) return;
  e.target.reset();
  dateEdited['run-date'] = false;
  refreshDates();
  $('run-pace').textContent = '配速 –';
  toast(`已記錄 ${L.formatKm(km)} km`, () => remove('runs', run.id));
});

$('weight-date').addEventListener('change', (e) => {
  dateEdited['weight-date'] = e.target.value !== '' && e.target.value !== L.localDate();
  refreshDates();
});
$('weight-form').addEventListener('submit', (e) => {
  e.preventDefault();
  refreshDates();
  const kg = readNumber('weight-kg');
  const date = $('weight-date').value;
  if (!(kg >= 20 && kg <= 400)) return toast('體重請填 20 到 400 的公斤數');
  if (!L.isDate(date) || date > L.localDate()) return toast('日期不能晚於今天');
  const entry = { id: newId(), date, kg };
  const put = (list) => commit((d) => { d.weights = [...d.weights.filter((w) => w.date !== date), ...list]; });
  const before = data.weights.filter((w) => w.date === date);
  if (!put([entry])) return;
  $('weight-kg').value = '';
  dateEdited['weight-date'] = false;
  refreshDates();
  toast(`${before.length ? '已更新' : '已記錄'} ${L.formatDate(date)} 體重 ${kg} kg`, () => put(before));
});

$('run-files').addEventListener('change', async (e) => {
  const files = [...e.target.files];
  e.target.value = '';
  if (files.length) await importRuns(files);
});
$('restore').addEventListener('change', async (e) => {
  const file = e.target.files[0];
  e.target.value = '';
  if (file) await restoreBackup(file);
});
$('export').addEventListener('click', exportBackup);

document.addEventListener('visibilitychange', () => {
  if (document.hidden) return;
  refreshDates();
  render();
});

function reload() {
  try {
    data = load();
  } catch (err) {
    toast(`讀不到紀錄：${err.message}`);
  }
}
onExternalChange(() => { reload(); render(); });

refreshDates();
reload();
currentEx = data.sets.at(-1)?.ex ?? currentEx;
render();
for (const g of GROUPS) $('ex-group').add(new Option(g, g));
$('organize-open').addEventListener('click', openOrganize);
initOrganize({
  zones: () => ['', ...GROUPS].map((group) => ({ group, label: group || '還沒歸類', names: customNames().filter((n) => groupOf(n) === group) })),
  move: (name, group) => commit((d) => setGroup(d, name, group)),
});
initMachines({ onUse: selectExercise });
selectExercise(currentEx);
initRest();

const standalone = matchMedia('(display-mode: standalone)').matches || navigator.standalone;
const isApple = /iPhone|iPad/.test(navigator.userAgent) || (/Mac/.test(navigator.userAgent) && navigator.maxTouchPoints > 1);
if (isApple && !standalone && window.top === window) {
  $('install-note').textContent = '開始記錄前，先用 Safari 的分享按鈕「加入主畫面」，再從主畫面打開。兩邊的紀錄是分開存的。';
  $('install-note').hidden = false;
}
if (window.top === window) {
  navigator.storage?.persist?.().catch(() => {});
  navigator.serviceWorker?.register('sw.js').catch(() => {});
}
