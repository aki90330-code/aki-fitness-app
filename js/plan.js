// 重訓頁上方的菜單。由使用者自己的 AI 透過雲端寫入，這裡只看、帶入和刪除。
import * as L from './lib.js';

const $ = (id) => document.getElementById(id);
const esc = L.escapeHtml;

let app = null; // { data, date, commit, toast, onUse }

const planOf = (date) => app.data().plans.find((p) => p.date === date);

export function renderPlan() {
  const { plans, sets } = app.data();
  const today = L.localDate();
  const date = app.date();
  const plan = planOf(date);
  const next = plans.filter((p) => p.date > today && p.date !== date).sort((a, b) => (a.date < b.date ? -1 : 1));
  $('plan').hidden = !plan && !next.length;
  $('plan-now').hidden = !plan;
  $('plan-next').hidden = !next.length;
  if (plan) {
    $('plan-title').textContent = date === today ? '今天的菜單' : `${L.formatDate(date)}的菜單`;
    $('plan-note').textContent = plan.note ?? '';
    $('plan-note').hidden = !plan.note;
    $('plan-list').innerHTML = L.planProgress(plan, sets).map((item, i) => {
      const detail = [L.planAmount(item), item.done && item.done < item.sets && `已做 ${item.done} 組`, item.note].filter(Boolean).join('・');
      return `<div class="item"><button type="button" class="open${item.done >= item.sets ? ' finished' : ''}" data-plan="${i}"><b>${esc(L.planName(item))}</b><small>${esc(detail)}</small></button></div>`;
    }).join('');
  }
  $('plan-days').innerHTML = next.map((p) =>
    `<div class="head"><h3>${L.formatDate(p.date)}</h3><button type="button" class="link" data-plan-drop="${p.date}" aria-label="刪掉${L.formatDate(p.date)}的菜單">刪掉</button></div>` +
    `${p.note ? `<p class="soft">${esc(p.note)}</p>` : ''}<ul>${p.items.map((i) => `<li>${esc(L.planName(i))}，${L.planAmount(i)}${i.note ? `<br><small class="soft">${esc(i.note)}</small>` : ''}</li>`).join('')}</ul>`).join('');
}

function drop(date) {
  const plan = planOf(date);
  if (!plan || !app.commit((d) => { d.plans = d.plans.filter((p) => p.date !== date); })) return;
  app.toast(`已刪掉${L.formatDate(date)}的菜單`, () => app.commit((d) => {
    if (!d.plans.some((p) => p.date === date)) d.plans.push(plan);
  }));
}

export function initPlan(from) {
  app = from;
  $('plan-drop').addEventListener('click', () => drop(app.date()));
  $('plan-list').addEventListener('click', (e) => {
    const index = e.target.closest('[data-plan]')?.dataset.plan;
    const item = index && planOf(app.date())?.items[index];
    if (item) app.onUse(item);
  });
  $('plan-days').addEventListener('click', (e) => {
    const date = e.target.closest('[data-plan-drop]')?.dataset.planDrop;
    if (date) drop(date);
  });
}
