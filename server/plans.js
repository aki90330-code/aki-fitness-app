// 給 AI 用的菜單工具。寫入只碰得到菜單，練過的紀錄沒有任何工具可以改。
import { z } from 'zod';
import * as L from '../js/lib.js';
import { exerciseNames, groupOf, GROUPS, HIDDEN } from '../js/exercises.js';

const AHEAD = 90; // 最多排到幾天後
const MAX_DAYS = 14;

const visible = (data) => exerciseNames(data).filter((n) => groupOf(data, n) !== HIDDEN);
const listNames = (data) => ['', ...GROUPS].map((g) => [g || '還沒歸類', visible(data).filter((n) => groupOf(data, n) === g)])
  .filter(([, names]) => names.length).map(([g, names]) => `- ${g}：${names.join('、')}`).join('\n');

const itemShape = z.object({
  exercise: z.string().max(60).describe('動作名稱，要和 list_exercises 裡的一模一樣'),
  weight: z.number().min(0).max(4000).optional().describe('重量，徒手填 0。不確定就不要填，app 會帶出使用者上次的重量'),
  unit: z.enum(['kg', 'lb']).optional().describe('重量單位，有填重量就要填；用使用者平常記這個動作的單位'),
  sets: z.number().int().min(1).max(L.PLAN_MAX.sets).describe('幾組'),
  reps: z.number().int().min(1).max(L.PLAN_MAX.reps).describe('每組目標幾下'),
  note: z.string().max(L.PLAN_MAX.itemNote).optional().describe('這個動作的提醒，例如休息多久、留幾下餘力'),
});

export function addPlanTools(server, records, { write, today, date, text, readOnly }) {
  const planShape = {
    date: date.describe('哪一天，YYYY-MM-DD'),
    note: z.string().max(L.PLAN_MAX.note).optional().describe('整天的重點，例如「腿日，最後一組留 2 下」'),
    items: z.array(itemShape).min(1).max(L.PLAN_MAX.items).describe('照要做的順序'),
  };
  const fail = (message) => ({ ...text(message), isError: true });

  server.registerTool('read_plans', {
    title: '看菜單', annotations: readOnly,
    description: '列出排好的健身菜單，以及每個動作已經做了幾組。不填日期就是今天起 28 天。',
    inputSchema: { from: date.optional().describe('從哪天開始，YYYY-MM-DD，預設今天'), to: date.optional().describe('到哪天，YYYY-MM-DD') },
  }, async ({ from = today(), to = L.addDays(from, 27) }) => {
    const { data } = records.all();
    const plans = data.plans.filter((p) => p.date >= from && p.date <= to).sort((a, b) => (a.date < b.date ? -1 : 1));
    return text(plans.map((p) => L.planText(p, data.sets)).join('\n\n') || `${from} 到 ${to} 沒有菜單`);
  });

  server.registerTool('list_exercises', {
    title: '看動作清單', annotations: readOnly,
    description: '使用者 app 裡可以選的重訓動作。寫菜單前先看，名稱要完全一樣，紀錄才接得起來。',
  }, async () => text(listNames(records.all().data)));

  if (!write) return;

  /** 檢查並換成存檔的格式；有問題回傳 { error } */
  function convert(plans, data) {
    const now = today();
    const last = L.addDays(now, AHEAD);
    const names = new Set(visible(data));
    const problems = [];
    for (const p of plans) {
      if (p.date < now || p.date > last) problems.push(`${p.date}：只能排今天（${now}）到 ${last}`);
      for (const i of p.items) if (i.weight > 0 && !i.unit) problems.push(`${p.date} ${i.exercise}：有重量就要填單位`);
    }
    const unknown = [...new Set(plans.flatMap((p) => p.items.map((i) => i.exercise)))].filter((n) => !names.has(n));
    if (unknown.length) {
      problems.push(`app 裡沒有這些動作：${unknown.join('、')}。請改用下面的名稱；真的需要新動作，請使用者先在 app 的重訓頁新增並同步。\n${listNames(data)}`);
    }
    if (problems.length) return { error: `沒有寫入。\n${problems.join('\n')}` };
    return {
      entries: plans.map((p) => [p.date, {
        date: p.date, ...(p.note?.trim() && { note: p.note.trim() }),
        items: p.items.map((i) => ({
          ex: i.exercise, ...(i.weight != null && { kg: L.toKg(i.weight, i.unit), unit: i.unit ?? 'kg' }),
          sets: i.sets, reps: i.reps, ...(i.note?.trim() && { note: i.note.trim() }),
        })),
      }]),
    };
  }
  function store(plans, data) {
    const { error, entries } = convert(plans, data);
    if (error) return fail(error);
    try {
      records.savePlans(entries);
    } catch (err) {
      return fail(`沒有寫入：${err.message}`);
    }
    return text(`已寫入，使用者打開 app 同步後就會看到。\n\n${entries.map(([, p]) => L.planText(p, data.sets)).join('\n\n')}`);
  }

  server.registerTool('add_plans', {
    title: '新增菜單', annotations: { readOnlyHint: false, destructiveHint: false, idempotentHint: false, openWorldHint: false },
    description: `把健身菜單放進使用者的 app，一天一份，一次最多 ${MAX_DAYS} 天。只新增：其中有一天已經有菜單，就整批不寫入。`,
    inputSchema: { plans: z.array(z.object(planShape)).min(1).max(MAX_DAYS) },
  }, async ({ plans }) => {
    const { data } = records.all();
    const dates = plans.map((p) => p.date);
    if (new Set(dates).size < dates.length) return fail('沒有寫入：同一天只能有一份菜單，請合併。');
    const taken = data.plans.filter((p) => dates.includes(p.date));
    if (taken.length) {
      return fail(`沒有寫入：這幾天已經有菜單了。先問使用者要不要換掉，同意再用 replace_plan。\n\n${taken.map((p) => L.planText(p, data.sets)).join('\n\n')}`);
    }
    return store(plans, data);
  });

  server.registerTool('replace_plan', {
    title: '替換一天的菜單', annotations: { readOnlyHint: false, destructiveHint: true, idempotentHint: true, openWorldHint: false },
    description: '用新的菜單整份換掉某一天原本的菜單。只想改一項，也要把其他項目一起帶上。',
    inputSchema: planShape,
  }, async (plan) => {
    const { data } = records.all();
    if (!data.plans.some((p) => p.date === plan.date)) return fail(`沒有寫入：${plan.date} 還沒有菜單，請用 add_plans。`);
    return store([plan], data);
  });

  server.registerTool('delete_plan', {
    title: '刪除一天的菜單', annotations: { readOnlyHint: false, destructiveHint: true, idempotentHint: true, openWorldHint: false },
    description: '刪除某一天的菜單。練過的紀錄不受影響。',
    inputSchema: { date: planShape.date },
  }, async ({ date: day }) => {
    if (!records.all().data.plans.some((p) => p.date === day)) return fail(`${day} 沒有菜單。`);
    records.savePlans([[day, null]]);
    return text(`已刪除 ${day} 的菜單。`);
  });
}
