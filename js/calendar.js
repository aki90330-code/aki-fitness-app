// 體重日曆：量過的日子有記號，點日期看那天的數字，也可以選來記錄。
// 手機內建的日期選單不能加記號，所以自己畫。
import * as L from './lib.js';

const $ = (id) => document.getElementById(id);
let app = null; // { data, setDate }
let month = '';
let picked = '';

function render() {
  const today = L.localDate();
  const byDate = new Map(L.weightHistory(app.data().weights).map((w) => [w.date, w]));
  const [year, m] = month.split('-').map(Number);
  $('cal-title').textContent = `${year} 年 ${m} 月`;
  $('cal-next').disabled = month >= today.slice(0, 7);
  $('cal-days').innerHTML = L.monthDays(month).map((day) => {
    if (!day) return '<span></span>';
    const w = byDate.get(day);
    const state = [w && 'measured', day === today && 'today'].filter(Boolean).join(' ');
    return `<button type="button" data-day="${day}" class="${state}" aria-pressed="${day === picked}" ${day > today ? 'disabled' : ''} ` +
      `aria-label="${L.formatDate(day)}${w ? `，${L.escapeHtml(L.formatBody(w))}` : ''}">${Number(day.slice(8))}</button>`;
  }).join('');
  const w = byDate.get(picked);
  $('cal-day').textContent = L.formatDate(picked);
  $('cal-weight').textContent = w ? L.formatBody(w) : '這天沒有量';
  $('cal-more').textContent = w ? [L.changeText(w.change), L.formatInBody(w)].filter(Boolean).join('・') : '';
  $('cal-use').textContent = w ? '更新這天的紀錄' : '記錄這天';
}

function move(by) {
  const [year, m] = month.split('-').map(Number);
  month = L.localDate(new Date(year, m - 1 + by, 1)).slice(0, 7);
  render();
}

function open() {
  picked = $('weight-date').value || L.localDate();
  month = picked.slice(0, 7);
  render();
  $('cal-dialog').showModal();
}

export function showWeightDate() {
  $('weight-date-open').textContent = L.isDate($('weight-date').value) ? L.formatDate($('weight-date').value) : '選日期';
}

export function initCalendar(from) {
  app = from;
  for (const id of ['weight-date-open', 'cal-open']) $(id).addEventListener('click', open);
  $('cal-prev').addEventListener('click', () => move(-1));
  $('cal-next').addEventListener('click', () => move(1));
  $('cal-close').addEventListener('click', () => $('cal-dialog').close());
  $('cal-days').addEventListener('click', (e) => {
    const day = e.target.closest('[data-day]')?.dataset.day;
    if (!day) return;
    picked = day;
    render();
    $('cal-days').querySelector(`[data-day="${day}"]`).focus();
  });
  $('cal-use').addEventListener('click', () => {
    app.setDate(picked);
    $('cal-dialog').close();
    $('weight-form').scrollIntoView({ block: 'start' });
  });
}
