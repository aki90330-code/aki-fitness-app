// 給 AI 用的工具。紀錄只能讀；使用者同意的話，可以寫菜單（plans.js）。
import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { WebStandardStreamableHTTPServerTransport } from '@modelcontextprotocol/sdk/server/webStandardStreamableHttp.js';
import { z } from 'zod';
import * as L from '../js/lib.js';
import { bodyweightNames } from '../js/exercises.js';
import { addPlanTools } from './plans.js';

const taipei = (ms, options) => new Intl.DateTimeFormat('sv-SE', { timeZone: 'Asia/Taipei', ...options }).format(ms);
const today = () => taipei(Date.now(), { dateStyle: 'short' });
const text = (t) => ({ content: [{ type: 'text', text: t }] });
const date = z.string().refine(L.isDate, '日期格式是 YYYY-MM-DD');
const NO_BODY = '使用者連接時沒有開放體重與體脂。需要的話，請對方直接告訴你，或重新連接並勾選。';

function overview({ data, synced }, body) {
  const now = today();
  const weeks = [0, 1, 2, 3].map((n) => {
    const from = L.addDays(L.weekStart(now), -7 * n);
    const to = L.addDays(from, 6);
    const inWeek = (x) => x.date >= from && x.date <= to;
    const sets = data.sets.filter(inWeek);
    const runs = data.runs.filter(inWeek);
    const cardio = data.cardio.filter(inWeek);
    return `- ${n ? '' : '本週（還沒過完）'}${from} 到 ${to}：重訓 ${new Set(sets.map((s) => s.date)).size} 天、${sets.length} 組；跑步 ${runs.length} 次、${L.formatKm(runs.reduce((sum, r) => sum + r.km, 0))} km；其他有氧 ${cardio.length} 次、${Math.round(cardio.reduce((sum, c) => sum + c.sec, 0) / 60)} 分鐘`;
  });
  const best = L.bestLifts(data.sets, bodyweightNames(data)).slice(0, 12).map(({ max, set }) => `- ${set.ex}：${Math.round(L.fromKg(max, set.unit ?? 'kg'))} ${set.unit ?? 'kg'}（${set.date}，${L.formatSet(set)}）`);
  const weight = L.weightHistory(data.weights)[0];
  const planned = data.plans.map((p) => p.date).filter((d) => d >= now).sort();
  return [
    `今天是 ${L.formatDate(now)}。手機最後一次同步：${synced ? taipei(synced, { dateStyle: 'short', timeStyle: 'short' }) : '還沒同步過'}（台北時間），之後的紀錄這裡看不到。`,
    `## 最近四週\n${weeks.join('\n')}`,
    `## 推算的 1RM（公式估算，不是實際測得）\n${best.join('\n') || '還沒有可以推算的紀錄'}`,
    `## 體重\n${!body ? NO_BODY : weight ? `${weight.date}：${[L.formatBody(weight), L.changeText(weight), L.formatInBody(weight)].filter(Boolean).join('・')}` : '還沒有紀錄'}`,
    `## 今天起已排菜單的日子\n${planned.join('、') || '還沒有'}`,
  ].join('\n\n');
}

function buildServer(records, { body, plan }) {
  const server = new McpServer({ name: '我的健身紀錄', version: '1.1.0' }, {
    instructions: '這是使用者自己的重訓、跑步與身體紀錄，練過的紀錄唯讀。先用 training_overview 看近況，再用 read_records 看細節。用繁體中文回答；紀錄不足以判斷時直接問，不要猜。' + (plan
      ? '使用者要你把菜單放進 app 時，先看紀錄和 list_exercises，再用 add_plans 寫入；一天一份，那天已經有菜單就先問要不要替換。只在使用者要求時才寫、換或刪。'
      : '你只能看菜單，不能寫：使用者連接時沒有開放。對方要你寫菜單時，請對方在 AI 的連接器設定重新連接，並勾選「也讓它寫菜單」。'),
  });
  const readOnly = { readOnlyHint: true, destructiveHint: false, openWorldHint: false };

  server.registerTool('training_overview', {
    title: '看近況', annotations: readOnly,
    description: '最近四週的重訓天數與組數、跑步次數與距離、各動作推算 1RM、最新體重，以及手機最後同步時間。回答訓練問題前先用這個。',
  }, async () => text(overview(await records.all(), body)));

  server.registerTool('read_records', {
    title: '看紀錄', annotations: readOnly,
    description: '列出一段日期內每天的重訓組數、跑步（含每圈配速、心率、步頻、功率）、其他有氧（飛輪、登高機等）和體重。不填日期就是最近 28 天。',
    inputSchema: {
      from: date.optional().describe('從哪天開始，YYYY-MM-DD'),
      to: date.optional().describe('到哪天，YYYY-MM-DD，預設今天'),
      kinds: z.array(z.enum(['lifts', 'runs', 'body'])).optional().describe('要看哪幾種，不填就全部'),
      exercise: z.string().max(60).optional().describe('只看名稱包含這幾個字的重訓動作，例如「深蹲」'),
    },
  }, async ({ from, to = today(), kinds = ['lifts', 'runs', 'body'], exercise }) => {
    const { data } = await records.all();
    const start = from ?? L.addDays(to, -27);
    const sets = exercise ? data.sets.filter((s) => s.ex.includes(exercise)) : data.sets;
    const want = (kind) => kinds.includes(kind) && (!exercise || kind === 'lifts');
    return text([
      `範圍：${start} 到 ${to}`,
      ...L.recordSections({ ...data, sets }, { from: start, to, lifts: want('lifts'), runs: want('runs'), weights: want('body') && body }),
      ...(want('body') && !body ? [NO_BODY] : []),
    ].join('\n\n'));
  });

  server.registerTool('read_run', {
    title: '看一次跑步', annotations: readOnly,
    description: '某一天跑步的全部數據，包含爬升、步頻、步幅、功率等，以及每圈明細。',
    inputSchema: { date: date.describe('哪一天，YYYY-MM-DD') },
  }, async (args) => {
    const runs = (await records.all()).data.runs.filter((r) => r.date === args.date);
    return text(runs.map((r) => [
      `## 跑步（${r.start ?? r.date}）`, // 不給標題，Garmin 會把地名放進去,
      `距離 ${L.formatKm(r.km)} km，時間 ${L.formatDuration(r.sec)}，配速 ${L.formatPace(r.sec, r.km)}${r.hr ? `，平均心率 ${r.hr}` : ''}`,
      ...(r.extra ?? []).map(([label, value]) => `- ${label}：${value}${r.ai?.includes(label) ? '（AI 從截圖或連結讀的）' : ''}`),
      ...(r.laps ?? []).map((l, i) => `- 第 ${i + 1} 圈：${[`${L.formatKm(l.km)} km`, L.formatDuration(l.sec), L.formatPace(l.sec, l.km), l.hr && `心率 ${l.hr}`, l.cadence && `步頻 ${l.cadence}`, l.watts && `${l.watts} 瓦`].filter(Boolean).join('，')}`),
    ].join('\n')).join('\n\n') || `${args.date} 沒有跑步紀錄`);
  });
  addPlanTools(server, records, { write: plan, today, date, text, readOnly });
  return server;
}

export async function handleAi(request, records, props) {
  const transport = new WebStandardStreamableHTTPServerTransport({ sessionIdGenerator: undefined, enableJsonResponse: true });
  await buildServer(records, props).connect(transport);
  return transport.handleRequest(request);
}
