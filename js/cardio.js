// 健身房的有氧機：拍下結束畫面，看著照片填，或請使用者自己的 AI 讀。照片只留在這支手機。
// 跑步機存成跑步（算進公里數）；其他機器存成有氧。
import * as L from './lib.js';
import { openViewer } from './body.js';
import { showDates } from './calendar.js';
import { PENDING_CARDIO, deletePhoto, getPhoto, savePhoto, shrink } from './photo.js';
import { newId } from './store.js';

const $ = (id) => document.getElementById(id);
const input = (key) => $(`cardio-${key}`);

let app = null; // { data, commit, toast }
let photo = null;
let photoUrl = null;
let shown = null; // 正在看詳細的那筆的照片

const status = (text) => { $('cardio-status').textContent = text; };

/** 只列出這種機器常見的數字；已經有填的一定列出來 */
function showFields() {
  const { fields } = L.CARDIO[input('type').value];
  for (const f of L.CARDIO_FIELDS) input(f.key).closest('label').hidden = !fields.includes(f.key) && input(f.key).value === '';
  $('cardio-note').textContent = input('type').value === 'treadmill' ? '跑步機會記成跑步，算進跑步公里數。' : '';
}

function openForm() {
  $('cardio-form').hidden = false;
  $('cardio-start').hidden = true;
  if (!input('date').value) { input('date').value = L.localDate(); showDates(); }
  showFields();
}

function closeForm() {
  setPhoto(null);
  $('cardio-form').reset();
  input('date').value = '';
  $('cardio-form').hidden = true;
  $('cardio-start').hidden = false;
}

function setPhoto(file, remember = true) {
  if (photoUrl) URL.revokeObjectURL(photoUrl);
  photo = file;
  photoUrl = file ? URL.createObjectURL(file) : null;
  $('cardio-photo').hidden = !file;
  $('cardio-add').hidden = Boolean(file);
  $('cardio-reply').hidden = true;
  status('');
  if (file) $('cardio-img').src = photoUrl;
  else $('cardio-img').removeAttribute('src');
  // 切去 AI 再回來時，照片還在
  if (remember) (file ? savePhoto(PENDING_CARDIO, file) : deletePhoto(PENDING_CARDIO)).catch(() => {});
}

async function takePhoto(e) {
  const file = e.target.files[0];
  e.target.value = '';
  if (!file) return;
  try {
    setPhoto(await shrink(file, 1600, 'cardio.jpg'));
    openForm();
  } catch {
    app.toast('這張照片讀不到，請重拍一張');
  }
}

// ── 請 AI 讀 ─────────────────────────────

async function askAI() {
  const content = { files: [photo], text: L.CARDIO_QUESTION };
  if (!navigator.canShare?.(content)) return copyQuestion();
  try {
    await navigator.share(content);
    status('AI 讀完後，複製它的回覆，回來按「貼上 AI 的回覆」。如果它只收到照片，請按「複製要問的文字」再貼過去。');
  } catch (err) {
    if (err.name !== 'AbortError') status('分享選單打不開。請看著照片自己填，或按「複製要問的文字」到 AI 貼上並附照片。');
  }
}

async function copyQuestion() {
  try {
    await navigator.clipboard.writeText(L.CARDIO_QUESTION);
    status('已複製。到 AI 貼上，並附上照片。');
  } catch {
    status('沒辦法自動複製，請看著照片自己填。');
  }
}

function useReply(text) {
  const values = L.parseCardioReply(text);
  const found = [values.sec != null && '時間', ...L.CARDIO_FIELDS.map((f) => values[f.key] != null && f.label)].filter(Boolean);
  if (!found.length) {
    $('cardio-reply').hidden = false;
    status('沒找到數字。請把 AI 的回覆貼到下面的框。');
    return;
  }
  if (values.type) input('type').value = values.type;
  if (values.sec != null) input('time').value = L.formatDuration(values.sec);
  for (const f of L.CARDIO_FIELDS) if (values[f.key] != null) input(f.key).value = values[f.key];
  $('cardio-reply').hidden = true;
  $('cardio-reply-text').value = '';
  showFields();
  status(`已填入${found.join('、')}。AI 可能會看錯，請對照照片再按「記錄」。`);
}

async function pasteReply() {
  let text = '';
  try { text = await navigator.clipboard.readText(); } catch { /* 不允許讀剪貼簿時改用手動貼上 */ }
  useReply(text);
}

// ── 記錄 ─────────────────────────────

/** 只打一個數字就當作分鐘 */
const readMinutes = (text) => (/^\s*\d+(\.\d+)?\s*$/.test(text.normalize('NFKC')) ? Number(text.normalize('NFKC')) * 60 : L.parseTime(text));

function readForm() {
  const entry = { date: input('date').value, type: input('type').value, sec: Math.round(readMinutes(input('time').value)) };
  if (!L.isDate(entry.date) || entry.date > L.localDate()) return { problem: '日期不能晚於今天' };
  if (!(entry.sec >= 1 && entry.sec <= 86400)) return { problem: '時間請填像 30:00，或直接填分鐘數' };
  for (const f of L.CARDIO_FIELDS) {
    const text = input(f.key).value.normalize('NFKC').trim().replace(',', '.');
    if (text === '') continue;
    const n = /^\d+(\.\d+)?$/.test(text) ? Number(text) : NaN;
    if (!(n >= f.min && n <= f.max)) return { problem: `${f.label}請填 ${f.min} 到 ${f.max}，或清空` };
    entry[f.key] = n;
  }
  if (entry.type === 'treadmill' && !entry.km) return { problem: '跑步機請填距離，才能算進跑步' };
  return { entry };
}

/** 跑步機 → 跑步紀錄 */
const asRun = ({ type, date, sec, km, hr, ...rest }) => ({
  date, start: null, km, sec, hr: hr == null ? null : Math.round(hr), title: L.CARDIO[type].name, src: 'machine', laps: [],
  extra: L.CARDIO_FIELDS.filter((f) => rest[f.key] != null).map((f) => [f.label, `${rest[f.key]}${f.unit}`]),
  ...(rest.photo && { photo: rest.photo }),
});

async function save(e) {
  e.preventDefault();
  const { entry, problem } = readForm();
  if (problem) return app.toast(problem);
  let photoLost = false;
  if (photo) {
    const id = newId();
    $('cardio-save').disabled = true;
    try {
      await savePhoto(id, photo);
      entry.photo = id;
    } catch {
      photoLost = true;
    }
    $('cardio-save').disabled = false;
  }
  const lost = photoLost ? '\n照片沒有存成功，手機空間可能不夠' : '';
  if (entry.type === 'treadmill') {
    const before = app.data().runs;
    let merged;
    if (!app.commit((d) => { merged = L.mergeRuns(d.runs, [{ id: newId(), ...asRun(entry) }]); d.runs = merged.runs; })) return;
    closeForm();
    return app.toast(`${merged.added ? `已記錄跑步機 ${L.formatKm(entry.km)} km` : '這次跑步已經有紀錄，補進同一筆'}${lost}`, () => app.commit((d) => { d.runs = before; }));
  }
  const id = newId();
  if (!app.commit((d) => { d.cardio.push({ id, ...entry }); })) return;
  closeForm();
  app.toast(`已記錄 ${L.cardioLine(entry)}${lost}`, () => app.commit((d) => { d.cardio = d.cardio.filter((c) => c.id !== id); }));
}

// ── 看詳細 ─────────────────────────────

export function showCardio(id) {
  const c = app.data().cardio.find((x) => x.id === id);
  if (!c) return;
  const stat = (label, value) => `<div><dt>${label}</dt><dd>${value}</dd></div>`;
  $('run-title').textContent = L.CARDIO[c.type].name;
  $('run-when').textContent = L.formatDate(c.date);
  $('run-stats').innerHTML = stat('時間', L.formatDuration(c.sec)) +
    L.CARDIO_FIELDS.filter((f) => c[f.key] != null).map((f) => stat(f.label, `${c[f.key]}${f.unit}`)).join('');
  $('run-laps').innerHTML = $('run-extra').innerHTML = '';
  linkPhoto(c);
  $('run-dialog').showModal();
  $('run-dialog').scrollTop = 0;
}

/** 詳細視窗裡的「看照片」，沒有照片就不顯示 */
export function linkPhoto(entry) {
  shown = entry;
  $('run-photo').hidden = !entry.photo;
}

async function viewPhoto() {
  const file = await getPhoto(shown.photo).catch(() => null);
  if (!file) return app.toast('這張照片不在這支手機上。照片不會同步，也不會放進備份檔。');
  openViewer(file, `${L.formatDate(shown.date)} 的結束畫面`);
}

export async function initCardio(from) {
  app = from;
  input('type').innerHTML = Object.entries(L.CARDIO).map(([key, t]) => `<option value="${key}">${t.name}</option>`).join('');
  $('cardio-fields').innerHTML = L.CARDIO_FIELDS.map((f) =>
    `<label>${f.label}${f.ask ? `（${f.ask}）` : ''}<input id="cardio-${f.key}" inputmode="decimal" maxlength="7" placeholder="可不填"></label>`).join('');
  for (const id of ['cardio-shoot', 'cardio-again', 'cardio-add']) $(id).addEventListener('click', () => $('cardio-file').click());
  $('cardio-file').addEventListener('change', takePhoto);
  $('cardio-manual').addEventListener('click', openForm);
  $('cardio-zoom').addEventListener('click', () => openViewer(photo, '結束畫面'));
  $('cardio-ask').addEventListener('click', askAI);
  $('cardio-copy').addEventListener('click', copyQuestion);
  $('cardio-paste').addEventListener('click', pasteReply);
  $('cardio-reply-use').addEventListener('click', () => useReply($('cardio-reply-text').value));
  $('cardio-drop').addEventListener('click', closeForm);
  input('type').addEventListener('change', showFields);
  $('cardio-form').addEventListener('submit', save);
  $('run-photo').addEventListener('click', viewPhoto);
  try {
    const waiting = await getPhoto(PENDING_CARDIO, 'cardio.jpg');
    if (waiting && !photo) { setPhoto(waiting, false); openForm(); }
  } catch { /* 沒有照片功能也能照常記錄 */ }
}
