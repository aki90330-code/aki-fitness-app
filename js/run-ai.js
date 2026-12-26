// 跑步頁：把 Garmin 截圖或活動連結交給使用者自己的 AI 讀，再把回覆填回來。截圖不儲存。
import * as L from './lib.js';
import { showDates } from './calendar.js';
import { shrink } from './photo.js';
import { newId } from './store.js';

const $ = (id) => document.getElementById(id);
const MAX_SHOTS = 8;

let app = null; // { data, commit, toast }
let shots = [];
let urls = [];

const status = (text) => { $('ra-status').textContent = text; };
const question = () => L.runQuestion(L.localDate(), L.garminLink($('ra-link').value));

function setShots(files) {
  urls.forEach((u) => URL.revokeObjectURL(u));
  shots = files;
  urls = files.map((f) => URL.createObjectURL(f));
  $('ra-shots').innerHTML = urls.map((u, i) => `<img src="${u}" alt="截圖 ${i + 1}">`).join('');
  $('ra-shots').hidden = !files.length;
  $('ra-pick').textContent = files.length ? `已選 ${files.length} 張，重選` : '選 Garmin 截圖（可多張）';
}

async function pickShots(e) {
  const files = [...e.target.files];
  e.target.value = '';
  if (!files.length) return;
  try {
    setShots(await Promise.all(files.slice(0, MAX_SHOTS).map((f, i) => shrink(f, 2400, `garmin-${i + 1}.jpg`))));
    status(files.length > MAX_SHOTS ? `一次最多 ${MAX_SHOTS} 張，只用前 ${MAX_SHOTS} 張。` : '');
  } catch {
    status('有截圖讀不到，請重選。');
  }
}

/** 可以傳就回傳要分享的內容，不行就說明原因 */
function ready() {
  const typed = $('ra-link').value.trim();
  if (typed && !L.garminLink(typed)) { status('這不像 Garmin 的活動連結，請重新複製，或清空改用截圖。'); return false; }
  if (!typed && !shots.length) { status('先選截圖，或貼上活動連結。'); return false; }
  return true;
}

async function send() {
  if (!ready()) return;
  const content = { text: question(), ...(shots.length && { files: shots }) };
  if (!navigator.share || (shots.length && !navigator.canShare?.(content))) return copy();
  try {
    await navigator.share(content);
    status('AI 讀完後，複製它的回覆，回來按「貼上 AI 的回覆」。如果它只收到截圖，請按「複製要問的文字」再貼過去。');
  } catch (err) {
    if (err.name !== 'AbortError') status('分享選單打不開。請按「複製要問的文字」，到你的 AI 貼上並附截圖。');
  }
}

async function copy() {
  if (!ready()) return;
  try {
    await navigator.clipboard.writeText(question());
    status(`已複製。到你的 AI 貼上${shots.length ? '，並附上截圖' : ''}。`);
  } catch {
    status('沒辦法自動複製，請改按「傳給你的 AI」。');
  }
}

// ── 對照與記錄 ─────────────────────────────

const input = (key) => $(`ra-${key}`);

function useReply(text) {
  const values = L.parseRunReply(text, L.localDate());
  const found = L.RUN_FIELDS.filter((f) => values[f.key] != null);
  if (values.km == null && values.sec == null && !found.length) {
    $('ra-reply').hidden = false;
    status('沒找到數字。請把 AI 的回覆貼到下面的框。');
    return;
  }
  input('date').value = values.date ?? '';
  showDates();
  input('km').value = values.km ?? '';
  input('time').value = values.sec == null ? '' : L.formatDuration(values.sec);
  input('hr').value = values.hr ?? '';
  // 只列出有讀到的，沒有的不佔位置
  for (const f of L.RUN_FIELDS) if (f.key !== 'hr') {
    input(f.key).value = values[f.key] ?? '';
    input(f.key).closest('label').hidden = values[f.key] == null;
  }
  $('ra-form').dataset.pace = values.pace ?? '';
  $('ra-reply').hidden = true;
  $('ra-reply-text').value = '';
  $('ra-form').hidden = false;
  status(values.date ? '' : 'AI 沒有讀到日期，請自己選。');
  check();
  $('ra-form').scrollIntoView({ block: 'nearest' });
}

async function pasteReply() {
  let text = '';
  try { text = await navigator.clipboard.readText(); } catch { /* 不允許讀剪貼簿時改用手動貼上 */ }
  useReply(text);
}

const number = (key) => {
  const t = input(key).value.trim().replace(',', '.');
  return /^\d+(\.\d+)?$/.test(t) ? Number(t) : NaN;
};

function readForm() {
  const run = { date: input('date').value, start: null, km: number('km'), sec: L.parseTime(input('time').value), hr: null, title: '', src: 'ai', laps: [] };
  if (!L.isDate(run.date) || run.date > L.localDate()) return { problem: '請選跑步的日期，不能晚於今天' };
  if (!(run.km >= 0.1 && run.km <= 500)) return { problem: '距離請填 0.1 到 500 公里' };
  if (!(run.sec >= 1)) return { problem: '時間請填像 22:20 或 1:05:30' };
  const extra = [];
  for (const f of L.RUN_FIELDS) {
    if (input(f.key).value.trim() === '') continue;
    const n = number(f.key);
    if (!(n >= f.min && n <= f.max)) return { problem: `${f.label}請填 ${f.min} 到 ${f.max}，或清空` };
    if (f.key === 'hr') run.hr = Math.round(n);
    else extra.push([f.label, `${n}${f.unit}`]);
  }
  return { run: { ...run, extra, ai: extra.map(([label]) => label) } };
}

/** 邊改邊提醒：配速對不對、會新增還是補進已有的紀錄 */
function check() {
  const { run } = readForm();
  $('ra-pace').textContent = `配速 ${L.formatPace(L.parseTime(input('time').value), number('km'))}`;
  const lines = [];
  if (run) {
    const said = Number($('ra-form').dataset.pace);
    if (said && Math.abs(run.sec / run.km - said) > said * 0.03) lines.push(`AI 讀到的配速是 ${L.formatDuration(said)}，和距離、時間對不上，請檢查。`);
    const sameDay = app.data().runs.filter((r) => r.date === run.date);
    if (sameDay.some((r) => L.sameRun(r, run))) lines.push('這次跑步已經有紀錄，會補進同一筆，不會多一筆。');
    else if (sameDay.length) lines.push(`那天已有 ${sameDay.map((r) => `${L.formatKm(r.km)} km`).join('、')}，和這次不一樣，會另外新增一筆。`);
  }
  $('ra-check').textContent = lines.join('\n');
}

function save(e) {
  e.preventDefault();
  const { run, problem } = readForm();
  if (problem) return app.toast(problem);
  const before = app.data().runs;
  let merged;
  const ok = app.commit((d) => {
    merged = L.mergeRuns(d.runs, [{ id: newId(), ...run }]);
    d.runs = merged.runs;
  });
  if (!ok) return;
  $('ra-form').hidden = true;
  $('ra-form').reset();
  $('ra-link').value = '';
  setShots([]);
  status('');
  const text = merged.added ? `已記錄 ${L.formatKm(run.km)} km` : merged.filled ? '已補進原本那筆跑步' : '這次跑步已經有這些數據了';
  app.toast(text, merged.added || merged.filled ? () => app.commit((d) => { d.runs = before; }) : undefined);
}

export function initRunAi(from) {
  app = from;
  $('ra-fields').innerHTML = L.RUN_FIELDS.map((f) =>
    `<label>${f.label}${f.ask ? `（${f.ask}）` : ''}<input id="ra-${f.key}" inputmode="decimal" maxlength="7"></label>`).join('');
  $('ra-pick').addEventListener('click', () => $('ra-files').click());
  $('ra-files').addEventListener('change', pickShots);
  $('ra-send').addEventListener('click', send);
  $('ra-copy').addEventListener('click', copy);
  $('ra-paste').addEventListener('click', pasteReply);
  $('ra-reply-use').addEventListener('click', () => useReply($('ra-reply-text').value));
  $('ra-form').addEventListener('input', check);
  $('ra-form').addEventListener('submit', save);
  $('ra-drop').addEventListener('click', () => { $('ra-form').hidden = true; status(''); });
}
