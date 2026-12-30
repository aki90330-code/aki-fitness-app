import * as L from './lib.js';
import * as X from './exercises.js';
import { initMachines, showMachineLink } from './machine-guide.js';
import { NO_PICTURE, PICTURES, pictureFor } from './moves.js';
import { initMoveView, showMove } from './move-view.js';
import { initOrganize, openOrganize } from './organize.js';
import { initInfo, renderInfo } from './body.js';
import { initCalendar, showDates } from './calendar.js';
import { initCloud, cloudChanged } from './cloud.js';
import { initRunAi } from './run-ai.js';
import { initCardio, linkPhoto, showCardio } from './cardio.js';
import { initPlan, renderPlan } from './plan.js';
import { initRest, startRest, stopRest } from './rest.js';
import { load, update, onExternalChange, newId } from './store.js';

const $ = (id) => document.getElementById(id);
const esc = L.escapeHtml;
const NEW_EXERCISE = '__new__';
const ORGANIZE = '__organize__';
const TABS = { lift: '重訓', run: '跑步及有氧', weight: '個人資訊', log: '歷史', backup: '備份' };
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
  cloudChanged();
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

const visibleNames = () => X.exerciseNames(data).filter((n) => X.groupOf(data, n) !== X.HIDDEN);

function renderExercises(selected) {
  const names = X.exerciseNames(data);
  // 從器械教學選到已隱藏的動作時，還是要選得到
  const place = (n) => (X.groupOf(data, n) === X.HIDDEN && n === selected ? X.homeGroup(n) : X.groupOf(data, n));
  const options = (group) => names.filter((n) => place(n) === group).map((n) => `<option value="${esc(n)}">${esc(n)}</option>`).join('');
  const loose = options('');
  const organize = names.some((n) => !X.isBuiltIn(n) || X.groupOf(data, n) === X.HIDDEN);
  $('lift-ex').innerHTML =
    (loose ? `<optgroup label="自訂">${loose}</optgroup>` : '') +
    X.GROUPS.map((g) => `<optgroup label="${g}">${options(g)}</optgroup>`).join('') +
    `<optgroup label="管理"><option value="${NEW_EXERCISE}">＋ 新增動作…</option>${
      organize ? `<option value="${ORGANIZE}">整理動作…</option>` : ''}</optgroup>`;
  $('lift-ex').value = selected;
  showOrganizeLink();
}

/** 目前的動作還沒歸類時，直接給入口 */
function showOrganizeLink() {
  const show = X.groupOf(data, currentEx) === '';
  $('organize-open').hidden = !show;
  if (show) $('organize-open').textContent = `把「${currentEx}」歸到分類`;
}

// ── 新增、編輯動作 ──

let editingEx = null; // null 是新增

function openExercise(name) {
  editingEx = name;
  $('ex-title').textContent = name === null ? '新增動作' : '編輯動作';
  $('ex-save').textContent = name === null ? '新增' : '儲存';
  $('ex-text').value = name ?? '';
  const group = name === null ? '' : X.groupOf(data, name);
  $('ex-group').value = group === X.HIDDEN ? X.homeGroup(name) : group;
  $('ex-pic-box').hidden = name !== null && X.BAR_LIFTS.has(X.originOf(data, name)); // 槓鈴動作顯示槓片
  $('ex-pic').value = name === null ? '' : X.pictureChoice(data, name);
  $('ex-error').textContent = '';
  $('ex-remove').hidden = $('ex-note').hidden = name === null;
  if (name !== null) $('ex-remove').textContent = X.onlyHides(data, name) ? '從清單隱藏（紀錄會留著）' : '刪除這個動作';
  $('ex-dialog').showModal();
}

function saveExercise() {
  const name = $('ex-text').value.replace(/\s+/g, ' ').trim();
  const group = $('ex-group').value;
  const picture = $('ex-pic').value;
  if (!name) return;
  if (editingEx !== null) {
    if (name !== editingEx && !X.canRename(data, editingEx, name)) {
      $('ex-error').textContent = `已經有「${name}」了，請換一個名字`;
      return;
    }
    const old = editingEx;
    const saved = commit((d) => {
      name === old ? X.setGroup(d, name, group) : X.renameExercise(d, old, name, group);
      X.setPicture(d, name, picture);
    });
    $('ex-dialog').close(); // 沒存成功時，提示才看得到
    if (!saved) return;
    if (currentEx === old) {
      currentEx = name;
      renderExercises(name);
      renderLift();
      renderLiftHints();
      linkMachine();
    }
    toast(name === old ? `已儲存「${name}」` : `已改成「${name}」，以前的紀錄也一起改了`);
    return;
  }
  const known = X.exerciseNames(data).includes(name);
  const hidden = X.groupOf(data, name) === X.HIDDEN;
  const change = (d) => {
    if (!known) d.customExercises.push(name);
    if (group || hidden) X.setGroup(d, name, group || X.homeGroup(name));
    if (picture) X.setPicture(d, name, picture);
  };
  if ((known && !group && !hidden && !picture) || commit(change)) {
    $('ex-dialog').close();
    selectExercise(name);
  }
}

/** 隱藏或刪除；正在用的動作不見了，就換到清單上的第一個 */
function dropExercise(name) {
  if (!visibleNames().some((n) => n !== name)) { toast('清單上至少要留一個動作'); return false; }
  if (!commit((d) => X.removeExercise(d, name))) return false;
  if (currentEx === name) selectExercise(firstVisible());
  return true;
}

function removeEditing() {
  const name = editingEx;
  const { customExercises, customGroups } = data;
  const picture = X.pictureChoice(data, name);
  const hides = X.onlyHides(data, name);
  $('ex-dialog').close();
  if (dropExercise(name)) toast(hides ? `已隱藏「${name}」` : `已刪除「${name}」`, () => {
    if (commit((d) => {
      if (customExercises.includes(name) && !d.customExercises.includes(name)) d.customExercises.push(name);
      X.setGroup(d, name, Object.hasOwn(customGroups, name) ? customGroups[name] : X.homeGroup(name));
      X.setPicture(d, name, picture);
    })) selectExercise(name);
  });
}

const firstVisible = () => [...$('lift-ex').options].map((o) => o.value).find((n) => visibleNames().includes(n));
function linkMachine() {
  const picture = pictureFor(data, currentEx);
  showMachineLink(picture?.ex ?? X.originOf(data, currentEx), currentEx);
  showMove(picture);
}

let currentEx = '槓鈴深蹲';
let unit = 'kg';
const STEP = { kg: 2.5, lb: 5 };
const defaultLoad = (ex, u) => (X.BAR_LIFTS.has(X.originOf(data, ex)) ? L.BAR[u] : 0);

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
  renderExercises(name);
  const sets = setsOf(name);
  const day = newestDate(sets);
  const last = sets.filter((s) => s.date === day && !s.drop).at(-1);
  setDrop(null);
  setUnit(last?.unit ?? 'kg');
  $('lift-kg').value = last ? L.fromKg(last.kg, unit) : defaultLoad(name, unit);
  setRir(null);
  setGoal(last?.goal);
  fillReps(goal ?? last?.reps ?? 8);
  linkMachine();
  renderLiftHints();
}

/** 從菜單帶入動作、重量和目標次數；菜單沒寫重量就用上次的 */
function usePlan(item) {
  selectExercise(item.ex);
  if (item.kg != null) {
    setUnit(item.unit ?? 'kg');
    $('lift-kg').value = L.fromKg(item.kg, unit);
  }
  setGoal(item.reps);
  fillReps(item.reps);
  renderLiftHints();
  $('lift-form').scrollIntoView({ block: 'start' });
}

/** 這台機器記在哪個動作：清單上已經有就沿用，包括使用者自己取的名字 */
function machineName(m) {
  if (X.isBuiltIn(m.ex)) return X.currentName(data, m.ex);
  const names = visibleNames();
  return names.includes(m.ex) ? m.ex : names.find((n) => pictureFor(data, n)?.ex === m.ex) ?? m.ex;
}

/** 從器械教學選了一台；清單上還沒有就加進去 */
function useMachine(m) {
  const name = machineName(m);
  if (!X.isBuiltIn(name) && !visibleNames().includes(name)) {
    if (!commit((d) => {
      if (!X.exerciseNames(d).includes(name)) d.customExercises.push(name);
      X.setGroup(d, name, m.part);
    })) return;
    toast(`已把「${name}」加到動作清單`);
  }
  selectExercise(name);
}

// ── 中途降重：降重部分接在同一組後面，做完才開始休息 ──

let dropFrom = null; // 降重前的重量與次數，做完後填回去給下一組用

/** 按鈕寫出現在是第幾組；降重算在同一組裡 */
function showSetNumber() {
  if (finished && finished !== finishKey()) hideFinish(); // 換動作、刪掉紀錄或又多做一組
  const done = L.groupSets(setsOf(currentEx).filter((s) => s.date === $('lift-date').value)).length;
  $('lift-save').textContent = dropFrom ? '記錄降重' : `記錄第 ${done + 1} 組`;
}

// ── 菜單上的動作做完了：顯示完成，不倒數 ──

let finished = null; // 剛做完的是菜單上哪一項
let nextItem = null;

const todaysPlan = () => data.plans.find((p) => p.date === L.localDate());
const finishedItem = () => ($('lift-date').value === L.localDate() ? L.planFinished(todaysPlan(), data.sets, currentEx) : undefined);
/** 同步後資料會換成新的一份，所以用位置比對 */
function finishKey() {
  const item = finishedItem();
  return item && `${todaysPlan().items.indexOf(item)} ${item.ex}`;
}

function hideFinish() {
  finished = null;
  $('finish').hidden = true;
  document.body.classList.remove('finishing');
}

/** 做完一組：菜單上這個動作的最後一組就顯示完成，其他的開始休息 */
function afterSet() {
  const item = finishedItem();
  hideFinish();
  if (!item) return startRest();
  stopRest();
  const plan = todaysPlan();
  const at = plan.items.indexOf(item);
  const left = L.planProgress(plan, data.sets).map((p, i) => ({ item: plan.items[i], i, open: p.done < p.sets })).filter((p) => p.open);
  nextItem = (left.find((p) => p.i > at) ?? left[0])?.item ?? null;
  finished = finishKey();
  $('finish-text').textContent = nextItem ? `${item.ex}・${item.sets} 組` : '今天的菜單都做完了';
  $('finish-go').textContent = nextItem ? '下一個動作' : '好';
  $('finish').hidden = false;
  document.body.classList.add('finishing');
}

function setDrop(from) {
  dropFrom = from;
  $('drop-note').hidden = !from;
  showSetNumber();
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
  const show = X.BAR_LIFTS.has(X.originOf(data, currentEx)) && weight >= 0;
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

const { groupBy } = L;

/** open 是點整列時的動作：'run' 看詳細、'edit' 修改、'photo' 看照片 */
const itemRow = (kind, x, main, sub, open) => {
  const body = `<b>${main}</b>${sub ? `<small>${sub}</small>` : ''}`;
  return `<div class="item">${open ? `<button class="open" data-${open}="${esc(x.id)}">${body}</button>` : `<div>${body}</div>`}` +
  `<button class="del" data-del="${kind}" data-id="${esc(x.id)}" aria-label="刪除這筆">×</button></div>`;
};

function renderLift() {
  const date = $('lift-date').value;
  const today = date === L.localDate();
  $('lift-day').textContent = today ? '今天的組數' : L.isDate(date) ? `${L.formatDate(date)}的組數` : '組數';
  const exercises = [...groupBy(data.sets.filter((s) => s.date === date), 'ex')].map(([ex, sets]) => [ex, L.groupSets(sets)]);
  showSetNumber();
  renderPlan();
  $('lift-list').innerHTML = exercises.map(([ex, groups]) =>
    `<h3>${esc(ex)}・${groups.length} 組</h3>${groups.map((group, i) => group.map((s, j) =>
      itemRow('sets', s, `${L.formatLoad(s)} × ${s.reps}`, [`第 ${i + 1} 組`, j ? '降重' : L.goalNote(s), L.rirNote(s)].filter(Boolean).join('・'), 'edit')).join('')).join('')}`,
  ).join('') || '<p class="empty">還沒有紀錄。選好動作、重量和次數，做完一組按一次「記錄」，組數會自動累加。</p>';
}

// ── 跑步 ─────────────────────────────

const runOrder = (r) => r.start ?? `${r.date}T00:00:00`;
const sortedRuns = () => [...data.runs].sort((a, b) => (runOrder(a) < runOrder(b) ? 1 : -1));
const runLine = (r) => `${L.formatKm(r.km)} km・${L.formatDuration(r.sec)}・${L.formatPace(r.sec, r.km)}`;
const moreButton = (kind) => `<button class="go quiet more" data-more="${kind}">顯示更多</button>`;

function renderRuns() {
  // 有氧沒有開始時間，排在同一天的跑步後面
  const all = [...sortedRuns(), ...[...data.cardio].reverse()].sort((a, b) => (a.date < b.date ? 1 : a.date > b.date ? -1 : 0));
  $('run-list').innerHTML = all.slice(0, runLimit).map((x) => (x.type
    ? itemRow('cardio', x, L.cardioLine(x), [L.formatDate(x.date), L.cardioDetail(x)].filter(Boolean).join('・'), 'cardio')
    : itemRow('runs', x, runLine(x), esc([L.formatDate(x.date), x.start?.slice(11, 16), x.hr ? `心率 ${x.hr}` : '', x.title].filter(Boolean).join('・')), 'run')
  )).join('') + (all.length > runLimit ? moreButton('run') : '') ||
    '<p class="empty">還沒有紀錄。拍有氧機的結束畫面、從 Garmin 匯入，或手動新增一筆。</p>';
}

const lapForm = (l) => {
  const parts = [l.cadence && `步頻 ${l.cadence}`, l.watts && `功率 ${l.watts} W`].filter(Boolean);
  return parts.length ? `<em>${parts.join('・')}</em>` : '';
};

function showRun(id) {
  const r = data.runs.find((x) => x.id === id);
  if (!r) return;
  $('run-title').textContent = r.title || '跑步';
  $('run-when').textContent = [L.formatDate(r.date), r.start?.slice(11, 16), { garmin: 'Garmin', ai: 'AI 讀取', machine: '有氧機' }[r.src] ?? '手動新增'].filter(Boolean).join('・');
  const stat = (label, value) => `<div><dt>${esc(label)}</dt><dd>${esc(value)}</dd></div>`;
  $('run-stats').innerHTML = stat('距離', `${L.formatKm(r.km)} km`) + stat('時間', L.formatDuration(r.sec)) +
    stat('平均配速', L.formatPace(r.sec, r.km)) + stat('平均心率', r.hr ? `${r.hr} bpm` : '–');

  const laps = r.laps ?? [];
  const fastest = Math.max(...laps.map((l) => l.km / l.sec));
  $('run-laps').innerHTML = laps.length
    ? `<h3>每圈數據</h3><ol class="laps">${laps.map((l, i) =>
      `<li><span>${i + 1}</span><div style="width:${((l.km / l.sec / fastest) * 100).toFixed(1)}%"><b>${L.formatPace(l.sec, l.km)}</b></div>` +
      `<small>${L.formatKm(l.km)} km${l.hr ? `<br>心率 ${l.hr}` : ''}</small>${lapForm(l)}</li>`).join('')}</ol>`
    : `<p class="soft">${r.src === 'garmin'
      ? '沒有每圈數據。CSV 只有整趟的數據；在 Garmin Connect 打開這次跑步、匯出 TCX 再匯入，就會補到這一筆。'
      : `${{ ai: 'AI 讀取', machine: '有氧機' }[r.src] ?? '手動新增'}的跑步沒有每圈數據。匯入同一次跑步的 Garmin 檔案，就會補上。`}</p>`;

  const extra = r.extra ?? [];
  $('run-extra').innerHTML = extra.length
    ? `<h3>${r.src === 'machine' ? '' : 'Garmin '}其他數據</h3><dl class="extra">${extra.map(([k, v]) => stat(r.ai?.includes(k) ? `${k}（AI）` : k, v)).join('')}</dl>` : '';
  linkPhoto(r);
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

// ── 歷史、摘要、備份 ─────────────────────────────

function renderLog() {
  const sets = groupBy(data.sets, 'date');
  const runs = groupBy(sortedRuns(), 'date');
  const weights = groupBy(data.weights, 'date');
  const cardio = groupBy(data.cardio, 'date');
  const days = [...new Set([...sets.keys(), ...runs.keys(), ...cardio.keys(), ...weights.keys()])].sort().reverse();
  $('log-list').innerHTML = days.slice(0, logLimit).map((day) => {
    const lifts = [...groupBy(sets.get(day) ?? [], 'ex')].map(([ex, list]) =>
      `<p><b>${esc(ex)}</b>　${L.formatSets(list)}</p>`);
    const weighed = (weights.get(day) ?? []).map((w) => `<p><b>體重</b>　${L.formatBody(w)}</p>`);
    const ran = (runs.get(day) ?? []).map((r) => `<button class="open" data-run="${esc(r.id)}"><b>跑步</b>　${runLine(r)}</button>`);
    const machines = (cardio.get(day) ?? []).map((c) => `<button class="open" data-cardio="${esc(c.id)}"><b>有氧</b>　${[L.cardioLine(c), L.cardioDetail(c)].filter(Boolean).join('・')}</button>`);
    return `<div class="log-day"><h2>${L.formatDate(day)}</h2>${[...weighed, ...ran, ...machines, ...lifts].join('')}</div>`;
  }).join('') + (days.length > logLimit ? moreButton('log') : '') ||
    '<p class="empty" style="padding-top:20px">記錄重訓、跑步、有氧或體重後，每天的內容會排在這裡。</p>';
}

function renderSummary() {
  const from = L.weekStart(L.localDate());
  const to = L.localDate();
  const inWeek = (x) => x.date >= from && x.date <= to;
  const liftDays = new Set(data.sets.filter(inWeek).map((s) => s.date)).size;
  const km = data.runs.filter(inWeek).reduce((sum, r) => sum + r.km, 0);
  const minutes = Math.round(data.cardio.filter(inWeek).reduce((sum, c) => sum + c.sec, 0) / 60);
  $('week').innerHTML = `<span>本週重訓 ${liftDays} 天，</span><span>跑步 ${L.formatKm(km)} km${minutes ? `，</span><span>有氧 ${minutes} 分` : ''}</span>`;
  $('backup-status').textContent =
    `目前有 ${data.sets.length} 組重訓、${data.runs.length} 筆跑步、${data.cardio.length} 筆有氧、${data.weights.length} 筆體重。` +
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
      toast(`已補上 ${result.sets} 組重訓、${result.runs} 筆跑步、${result.cardio} 筆有氧、${result.weights} 筆體重`);
    }
  } catch (err) {
    toast(`沒有還原：${err.message}`);
  }
}

// ── 問你的 AI ─────────────────────────────

/** 只組文字，不連線：由使用者自己分享或貼到 AI */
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
    $('ask-result').textContent = '已複製。打開你常用的 AI，長按輸入框選「貼上」再送出。';
  } catch {
    $('ask-preview').open = true;
    $('ask-text').focus();
    $('ask-text').select();
    $('ask-result').textContent = '沒辦法自動複製。上面的文字已經選好，請按「拷貝」，再到你的 AI 貼上。';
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
  renderInfo();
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
  showDates();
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
  if (b.dataset.cardio) showCardio(b.dataset.cardio);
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
  openExercise(null);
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
    $('ask-result').textContent = '分享選單打不開，請改按「複製」，再到你的 AI 貼上。';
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
$('ex-form').addEventListener('submit', (e) => { e.preventDefault(); saveExercise(); });
// 用 textarea 且不叫 name：iPhone 會把單行的名稱欄當成聯絡人，用「自動填寫聯絡人」蓋掉注音的選字列
$('ex-text').addEventListener('keydown', (e) => {
  if (e.key !== 'Enter' || e.isComposing || e.keyCode === 229) return; // 選字中的 Enter 不是送出
  e.preventDefault();
  saveExercise();
});
$('ex-text').addEventListener('input', () => { $('ex-error').textContent = ''; });
$('ex-remove').addEventListener('click', removeEditing);
$('ex-edit').addEventListener('click', () => openExercise(currentEx));

$('lift-kg').addEventListener('input', renderLiftHints);
for (const b of document.querySelectorAll('[data-unit]')) b.addEventListener('click', () => switchUnit(b.dataset.unit));
for (const id of Object.keys(dateEdited)) $(id).addEventListener('change', (e) => {
  dateEdited[id] = e.target.value !== L.localDate();
  refreshDates();
});
$('lift-date').addEventListener('change', () => {
  endDrop();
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
    if (live) afterSet();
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
$('finish-go').addEventListener('click', () => {
  const next = nextItem;
  hideFinish();
  if (!next) return;
  showTab('lift');
  usePlan(next);
});
$('drop-cancel').addEventListener('click', () => {
  endDrop();
  if ($('lift-date').value === L.localDate()) afterSet();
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
    return true;
  } catch (err) {
    toast(`讀不到紀錄：${err.message}`);
    return false;
  }
}
onExternalChange(() => { reload(); render(); });

refreshDates();
const loaded = reload();
currentEx = data.sets.filter((s) => X.groupOf(data, s.ex) !== X.HIDDEN).at(-1)?.ex ?? currentEx;
initInfo({
  data: () => data, commit, toast, itemRow, readNumber,
  setDate(date) {
    $('weight-date').value = date ?? '';
    dateEdited['weight-date'] = date !== null && date !== L.localDate();
    refreshDates();
  },
}, loaded);
initCalendar({
  data: () => data,
  onUse(id) {
    if (id === 'run-date') $('manual').open = true;
    $(`${id}-open`).closest('form').scrollIntoView({ block: 'start' });
  },
});
initRunAi({ data: () => data, commit, toast });
initPlan({ data: () => data, date: () => $('lift-date').value, commit, toast, onUse: usePlan });
render();
for (const g of X.GROUPS) $('ex-group').add(new Option(g, g));
$('ex-pic').innerHTML = `<option value="">自動</option><option value="${NO_PICTURE}">${NO_PICTURE}</option>` + X.GROUPS.map((g) =>
  `<optgroup label="${g}">${PICTURES.filter((p) => p.group === g).map((p) => `<option>${p.ex}</option>`).join('')}</optgroup>`).join('');
initMoveView();
$('organize-open').addEventListener('click', openOrganize);
initOrganize({
  // 內建動作太多，拖曳畫面只列自訂的和已隱藏的；其他用「編輯這個動作」改
  zones: () => ['', ...X.GROUPS, X.HIDDEN].map((group) => ({ group, label: group || '還沒歸類',
    names: X.exerciseNames(data).filter((n) => X.groupOf(data, n) === group && (group === X.HIDDEN ? X.currentName(data, n) === n : !X.isBuiltIn(n))) })),
  move: (name, group) => (group === X.HIDDEN ? dropExercise(name) : commit((d) => X.setGroup(d, name, group))),
});
initMachines({ onUse: useMachine, nameOf: machineName });
selectExercise(X.groupOf(data, currentEx) === X.HIDDEN ? firstVisible() ?? currentEx : currentEx);
initRest();
initCardio({ data: () => data, commit, toast });
if (loaded) initCloud({ data: () => data, commit, toast });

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
