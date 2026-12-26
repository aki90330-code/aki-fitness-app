// 個人資訊：體重、體脂與 InBody 數值（可附照片），以及推算 1RM。
import * as L from './lib.js';
import { BODYWEIGHT } from './exercises.js';
import { deletePhoto, getPhoto, prunePhotos, savePhoto, shrink } from './photo.js';
import { newId } from './store.js';

const $ = (id) => document.getElementById(id);
const PENDING = 'pending'; // 拍了還沒記錄的照片；切去 Claude 再回來時不會不見
const RECENT_WEEKS = 12;

let app = null; // { data, commit, toast, itemRow, readNumber, setDate }
let photo = null;
let photoUrl = null;
let viewUrl = null;
let best = [];

// ── 體重與體脂 ─────────────────────────────

const changeText = (n) => (n === 0 ? '和上次一樣' : `比上次${n > 0 ? '增加' : '減少'} ${Math.abs(n)} kg`);
const fatChange = (n) => (n === null ? '' : n === 0 ? '體脂和上次一樣' : `體脂${n > 0 ? '增加' : '減少'} ${Math.abs(n)}%`);

function renderBody() {
  const today = L.localDate();
  const history = L.weightHistory(app.data().weights);
  const doneToday = history.some((w) => w.date === today);
  const due = L.isSunday(today) && !doneToday;
  $('weight-due').hidden = !due;
  $('weight-status').textContent = due ? '今天是週日，記得量體重。'
    : doneToday ? '今天已經量過了，再記錄一次會更新今天的數字。'
      : `每週日量一次，下次：${L.formatDate(L.nextSunday(today))}`;
  $('weight-list').innerHTML = history.map((w) => app.itemRow('weights', w, L.formatBody(w),
    [L.formatDate(w.date), w.change === null ? '' : changeText(w.change), fatChange(w.fatChange), L.formatInBody(w)]
      .filter(Boolean).join('・'), w.photo ? 'photo' : '')).join('') ||
    '<p class="empty">還沒有紀錄。每週日量一次，這裡會列出和上次的差距。</p>';
}

function fillFields(values) {
  for (const f of L.BODY_FIELDS) if (values[f.key] != null) $(`body-${f.key}`).value = values[f.key];
  if (values.kg != null) $('weight-kg').value = values.kg;
  if (values.visceral != null || values.bmr != null) $('body-more').open = true;
}

async function saveBody(e) {
  e.preventDefault();
  const kg = app.readNumber('weight-kg');
  const date = $('weight-date').value;
  if (!(kg >= 20 && kg <= 400)) return app.toast('體重請填 20 到 400 的公斤數');
  if (!L.isDate(date) || date > L.localDate()) return app.toast('日期不能晚於今天');
  const extra = {};
  for (const f of L.BODY_FIELDS) {
    if ($(`body-${f.key}`).value.trim() === '') continue;
    const n = app.readNumber(`body-${f.key}`);
    if (!(n >= f.min && n <= f.max)) return app.toast(`${f.label}請填 ${f.min} 到 ${f.max} 的數字，或留空`);
    extra[f.key] = n;
  }
  const before = app.data().weights.filter((w) => w.date === date);
  let photoLost = false;
  if (photo) {
    const id = newId();
    $('body-save').disabled = true;
    try {
      await savePhoto(id, photo);
      extra.photo = id;
    } catch {
      photoLost = true;
    }
    $('body-save').disabled = false;
  }
  // 同一天再記一次：沒填的欄位沿用當天已經記的
  const entry = { ...before[0], ...extra, id: newId(), date, kg };
  const put = (list) => app.commit((d) => { d.weights = [...d.weights.filter((w) => w.date !== date), ...list]; });
  if (!put([entry])) return;
  if (!photoLost) setPhoto(null);
  $('weight-form').reset();
  app.setDate(null);
  app.toast(`${before.length ? '已更新' : '已記錄'} ${L.formatDate(date)} 體重 ${L.formatBody(entry)}${photoLost ? '\n照片沒有存成功，手機空間可能不夠' : ''}`, () => put(before));
}

// ── InBody 照片 ─────────────────────────────

function setPhoto(file, remember = true) {
  if (photoUrl) URL.revokeObjectURL(photoUrl);
  photo = file;
  photoUrl = file ? URL.createObjectURL(file) : null;
  $('body-photo').hidden = !file;
  $('body-shoot').hidden = Boolean(file);
  $('body-status').textContent = '';
  $('body-reply').hidden = true;
  if (file) {
    $('body-img').src = photoUrl;
    const canSend = Boolean(navigator.canShare?.({ files: [file] }));
    $('body-ask').hidden = !canSend;
    $('body-copy').hidden = canSend;
  } else {
    $('body-img').removeAttribute('src');
  }
  if (remember) (file ? savePhoto(PENDING, file) : deletePhoto(PENDING)).catch(() => {});
}

async function takePhoto(e) {
  const file = e.target.files[0];
  e.target.value = '';
  if (!file) return;
  try {
    setPhoto(await shrink(file, 2000, 'inbody.jpg'));
  } catch {
    app.toast('這張照片讀不到，請重拍一張');
  }
}

async function askClaude() {
  try {
    await navigator.share({ files: [photo], text: L.INBODY_QUESTION });
    $('body-status').textContent = 'Claude 讀完後，複製它的回覆，回來按「貼上 Claude 的回覆」。如果它只收到照片，請按「複製要問的文字」再貼過去。';
  } catch (err) {
    if (err.name === 'AbortError') return;
    $('body-status').textContent = '分享選單打不開。請看著照片自己填，或按「複製要問的文字」到 Claude 貼上並附照片。';
  }
  $('body-copy').hidden = false;
}

async function copyQuestion() {
  try {
    await navigator.clipboard.writeText(L.INBODY_QUESTION);
    $('body-status').textContent = '已複製。到 Claude 貼上，並附上 InBody 照片。';
  } catch {
    $('body-status').textContent = '沒辦法自動複製，請看著照片自己填。';
  }
}

function useReply(text) {
  const values = L.parseInBody(text);
  const found = [values.kg != null && '體重', ...L.BODY_FIELDS.map((f) => values[f.key] != null && f.label)].filter(Boolean);
  if (!found.length) {
    $('body-reply').hidden = false;
    $('body-status').textContent = '沒找到數字。請把 Claude 的回覆貼到下面的框。';
    return;
  }
  fillFields(values);
  const dated = values.date && values.date <= L.localDate();
  if (dated) app.setDate(values.date);
  $('body-reply').hidden = true;
  $('body-reply-text').value = '';
  $('body-status').textContent = `已填入${found.join('、')}${dated ? '和日期' : ''}。AI 可能看錯，請對照照片再按「記錄」。`;
}

async function pasteReply() {
  let text = '';
  try { text = await navigator.clipboard.readText(); } catch { /* 不允許讀剪貼簿時改用手動貼上 */ }
  useReply(text);
}

async function showPhoto(id) {
  const entry = app.data().weights.find((w) => w.id === id);
  const file = entry?.photo ? await getPhoto(entry.photo).catch(() => null) : null;
  if (!file) return app.toast('這張照片不在這支手機上。照片不會跟著備份檔搬過來。');
  openViewer(file, `${L.formatDate(entry.date)} 的 InBody`);
}

function openViewer(file, title) {
  if (viewUrl) URL.revokeObjectURL(viewUrl);
  viewUrl = URL.createObjectURL(file);
  $('photo-img').src = viewUrl;
  $('photo-title').textContent = title;
  $('photo-box').classList.remove('zoom');
  $('photo-dialog').showModal();
}

// ── 推算 1RM ─────────────────────────────

const about = (kg, unit) => Math.round(L.fromKg(kg, unit) * 2) / 2;

function renderCalculator() {
  const unit = $('rm-unit').value;
  const load = app.readNumber('rm-kg');
  const reps = app.readNumber('rm-reps');
  const max = L.oneRepMax(L.toKg(load, unit), reps, Number($('rm-rir').value));
  const typed = $('rm-kg').value.trim() !== '' && $('rm-reps').value.trim() !== '';
  $('rm-result').hidden = !typed;
  if (!typed) return;
  if (max === null) {
    $('rm-result').innerHTML = `<p>請填重量和次數。次數加上還能再做的，要在 ${L.MAX_RM_REPS} 下以內才估得準。</p>`;
    return;
  }
  $('rm-result').innerHTML = `<p class="rm-big">約 ${about(max, unit)} ${unit}</p>
    <table><thead><tr><th>1RM 的</th><th>重量</th><th>大約能做</th></tr></thead><tbody>${L.trainingLoads(max, unit).map((r) =>
      `<tr><td>${r.percent}%</td><td><b>${r.load} ${unit}</b></td><td>${r.reps} 下</td></tr>`).join('')}</tbody></table>`;
}

function renderBest() {
  const first = L.addDays(L.localDate(), -RECENT_WEEKS * 7);
  best = L.bestLifts(app.data().sets.filter((s) => s.date >= first), BODYWEIGHT);
  $('rm-list').innerHTML = best.map(({ max, set }, i) => {
    const unit = set.unit ?? 'kg';
    return `<div class="item"><button class="open" data-rm="${i}"><b>${L.escapeHtml(set.ex)}　約 ${about(max, unit)} ${unit}</b>` +
      `<small>${L.formatDate(set.date)}・${L.formatSet({ ...set, goal: null })}</small></button></div>`;
  }).join('') || `<p class="empty">記錄重訓後會自動列在這裡。只看最近 ${RECENT_WEEKS} 週、${L.MAX_RM_REPS} 下以內的組，徒手動作不列。</p>`;
}

function useBest(i) {
  const { set } = best[i];
  const unit = set.unit ?? 'kg';
  $('rm-unit').value = unit;
  $('rm-kg').value = L.fromKg(set.kg, unit);
  $('rm-reps').value = set.reps;
  $('rm-rir').value = String(set.rir ?? 0);
  renderCalculator();
  $('rm-title').scrollIntoView({ block: 'start' });
}

export function renderInfo() {
  renderBody();
  renderBest();
}

export async function initInfo(from, loaded) {
  app = from;
  $('weight-form').addEventListener('submit', saveBody);
  $('body-file').addEventListener('change', takePhoto);
  for (const id of ['body-shoot', 'body-again']) $(id).addEventListener('click', () => $('body-file').click());
  $('body-drop').addEventListener('click', () => setPhoto(null));
  $('body-zoom').addEventListener('click', () => openViewer(photo, 'InBody 照片'));
  $('body-ask').addEventListener('click', askClaude);
  $('body-copy').addEventListener('click', copyQuestion);
  $('body-paste').addEventListener('click', pasteReply);
  $('body-reply-use').addEventListener('click', () => useReply($('body-reply-text').value));
  $('weight-list').addEventListener('click', (e) => {
    const id = e.target.closest('[data-photo]')?.dataset.photo;
    if (id) showPhoto(id);
  });
  $('photo-img').addEventListener('click', () => $('photo-box').classList.toggle('zoom'));
  $('photo-close').addEventListener('click', () => $('photo-dialog').close());
  for (const id of ['rm-kg', 'rm-reps', 'rm-rir', 'rm-unit']) $(id).addEventListener('input', renderCalculator);
  $('rm-list').addEventListener('click', (e) => {
    const row = e.target.closest('[data-rm]');
    if (row) useBest(Number(row.dataset.rm));
  });
  try {
    const waiting = await getPhoto(PENDING);
    if (waiting && !photo) setPhoto(waiting, false);
    // 紀錄讀不到時不能清，否則會把還有用的照片當成沒人用
    if (loaded) await prunePhotos(new Set([PENDING, ...app.data().weights.map((w) => w.photo).filter(Boolean)]));
  } catch { /* 沒有照片功能也能照常記錄 */ }
}
