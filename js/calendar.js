// 日曆：有紀錄的日子有記號，點日期看那天的內容，也可以選來記錄。重訓、跑步、個人資訊共用。
// 手機內建的日期選單不能加記號，所以自己畫。
import * as L from './lib.js';

const $ = (id) => document.getElementById(id);

/** days 回傳 Map(日期 → 那天的紀錄)；show 把那天的紀錄變成標題與細節 */
const KINDS = {
  lift: {
    key: '有重訓的日子', none: '這天沒有重訓', use: '記錄這天', again: '看這天，或補記',
    days: (data) => L.groupBy(data.sets, 'date'),
    show(sets) {
      const byEx = L.groupBy(sets, 'ex');
      return [`${byEx.size} 個動作，${sets.length} 組`, [...byEx].map(([ex, list]) => `${ex}　${L.formatSets(list)}`).join('\n')];
    },
  },
  run: {
    key: '有跑步或有氧的日子', none: '這天沒有跑步或有氧', use: '記錄這天', again: '這天再記一筆',
    days: (data) => L.groupBy([...data.runs, ...data.cardio], 'date'),
    show(list) {
      const runs = list.filter((x) => !x.type);
      const cardio = list.filter((x) => x.type);
      const main = [runs.length && `${L.formatKm(runs.reduce((sum, r) => sum + r.km, 0))} km`,
        cardio.length && `有氧 ${Math.round(cardio.reduce((sum, c) => sum + c.sec, 0) / 60)} 分`].filter(Boolean).join('，');
      return [main, [
        ...runs.map((r) => [runs.length > 1 && `${L.formatKm(r.km)} km`, L.formatDuration(r.sec), L.formatPace(r.sec, r.km), r.hr && `心率 ${r.hr}`].filter(Boolean).join('・')),
        ...cardio.map((c) => [L.cardioLine(c), L.cardioDetail(c)].filter(Boolean).join('・')),
      ].join('\n')];
    },
  },
  weight: {
    key: '有量體重的日子', none: '這天沒有量', use: '記錄這天', again: '更新這天的紀錄',
    days: (data) => new Map(L.weightHistory(data.weights).map((w) => [w.date, w])),
    show: (w) => [L.formatBody(w), [L.changeText(w), L.formatInBody(w)].filter(Boolean).join('・')],
  },
};

let app = null; // { data, onUse }
let kind = null;
let opener = null;
let month = '';
let picked = '';

const field = () => $(opener.dataset.for);

function render() {
  const today = L.localDate();
  const days = kind.days(app.data());
  const [year, m] = month.split('-').map(Number);
  $('cal-title').textContent = `${year} 年 ${m} 月`;
  $('cal-next').disabled = month >= today.slice(0, 7);
  $('cal-days').innerHTML = L.monthDays(month).map((day) => {
    if (!day) return '<span></span>';
    const found = days.get(day);
    const state = [found && 'marked', day === today && 'today'].filter(Boolean).join(' ');
    return `<button type="button" data-day="${day}" class="${state}" ${day > today ? 'disabled' : ''} ` +
      `aria-label="${L.formatDate(day)}${found ? `，${L.escapeHtml(kind.show(found)[0])}` : ''}">${Number(day.slice(8))}</button>`;
  }).join('');
  showPicked();
}

function showPicked() {
  const found = kind.days(app.data()).get(picked);
  for (const b of $('cal-days').querySelectorAll('[data-day]')) b.setAttribute('aria-pressed', b.dataset.day === picked);
  const [main, more] = found ? kind.show(found) : [kind.none, ''];
  $('cal-key-text').textContent = kind.key;
  $('cal-day').textContent = L.formatDate(picked);
  $('cal-main').textContent = main;
  $('cal-more').textContent = more;
  $('cal-info').scrollTop = 0;
  $('cal-use').textContent = opener.dataset.use ?? (found ? kind.again : kind.use);
}

function move(by) {
  const [year, m] = month.split('-').map(Number);
  month = L.localDate(new Date(year, m - 1 + by, 1)).slice(0, 7);
  render();
}

function open(button) {
  opener = button;
  kind = KINDS[button.dataset.cal];
  const today = L.localDate();
  const now = field().value;
  picked = L.isDate(now) && now <= today ? now : today;
  month = picked.slice(0, 7);
  render();
  $('cal-dialog').showModal();
}

function use() {
  const input = field();
  if (input.value !== picked) {
    input.value = picked;
    for (const type of ['input', 'change']) input.dispatchEvent(new Event(type, { bubbles: true }));
  }
  showDates();
  $('cal-dialog').close();
  if (!opener.classList.contains('date-open')) app.onUse(opener.dataset.for); // 從「看日曆」來的，帶到填寫的地方
}

/** 日期欄位的文字跟著存的日期更新 */
export function showDates() {
  for (const b of document.querySelectorAll('.date-open')) {
    const { value } = $(b.dataset.for);
    b.textContent = L.isDate(value) ? L.formatDate(value) : '選日期';
  }
}

export function initCalendar(from) {
  app = from;
  for (const b of document.querySelectorAll('[data-cal]')) b.addEventListener('click', () => open(b));
  $('cal-prev').addEventListener('click', () => move(-1));
  $('cal-next').addEventListener('click', () => move(1));
  $('cal-close').addEventListener('click', () => $('cal-dialog').close());
  $('cal-use').addEventListener('click', use);
  $('cal-days').addEventListener('click', (e) => {
    const day = e.target.closest('[data-day]')?.dataset.day;
    if (!day) return;
    picked = day;
    showPicked();
  });
}
