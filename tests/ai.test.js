import test from 'node:test';
import assert from 'node:assert/strict';
import * as L from '../js/lib.js';
import { Db } from '../server/db.js';
import { Records } from '../server/records.js';
import { handleAi } from '../server/ai.js';

const today = new Intl.DateTimeFormat('sv-SE', { timeZone: 'Asia/Taipei', dateStyle: 'short' }).format(Date.now());
const tomorrow = L.addDays(today, 1);
const squat = { exercise: '槓鈴深蹲', weight: 80, unit: 'kg', sets: 4, reps: 8 };

function connect(props) {
  const records = new Records(new Db(':memory:'));
  records.sync({ since: 0, changes: [{ kind: 'set', id: 'a', value: { id: 'a', date: today, ex: '槓鈴深蹲', kg: 80, reps: 8 } }] });
  const ask = async (method, params) => {
    const res = await handleAi(new Request('http://localhost/mcp', {
      method: 'POST', body: JSON.stringify({ jsonrpc: '2.0', id: 1, method, params }),
      headers: { 'Content-Type': 'application/json', Accept: 'application/json, text/event-stream' },
    }), records, props);
    return (await res.json()).result;
  };
  return { records, names: async () => (await ask('tools/list', {})).tools.map((t) => t.name),
    use: async (name, args = {}) => { const r = await ask('tools/call', { name, arguments: args }); return { text: r.content[0].text, failed: Boolean(r.isError) }; } };
}
const plansOf = (ai) => ai.records.all().data.plans;

test('沒有同意寫菜單，就只能看', async () => {
  const ai = connect({ body: false, plan: false });
  assert.deepEqual(await ai.names(), ['training_overview', 'read_records', 'read_run', 'read_plans', 'list_exercises']);
  assert.equal((await ai.use('add_plans', { plans: [{ date: tomorrow, items: [squat] }] })).failed, true);
  assert.deepEqual(plansOf(ai), []);
});

test('新增、替換、刪除菜單，練過的紀錄不變', async () => {
  const ai = connect({ body: false, plan: true });
  const lb = { exercise: '滑輪下拉', weight: 100, unit: 'lb', sets: 3, reps: 10, note: '休息 90 秒' };
  assert.equal((await ai.use('add_plans', { plans: [{ date: today, items: [squat] }, { date: tomorrow, note: '背日', items: [lb] }] })).failed, false);
  assert.match((await ai.use('read_plans')).text, /槓鈴深蹲，80 kg，4 組 × 8 下（已做 1 組）[^]*背日[^]*滑輪下拉，100 lb，3 組 × 10 下（已做 0 組）：休息 90 秒/);
  assert.match((await ai.use('training_overview')).text, new RegExp(`已排菜單的日子\n${today}、${tomorrow}`));

  // 已經有菜單的那天擋下來，同一批的其他天也不寫
  const again = await ai.use('add_plans', { plans: [{ date: L.addDays(today, 2), items: [squat] }, { date: today, items: [lb] }] });
  assert.match(again.text, /沒有寫入/);
  assert.equal(plansOf(ai).length, 2);

  assert.equal((await ai.use('replace_plan', { date: today, items: [{ ...squat, reps: 5 }] })).failed, false);
  assert.equal(plansOf(ai).find((p) => p.date === today).items[0].reps, 5);
  assert.equal((await ai.use('delete_plan', { date: tomorrow })).failed, false);
  assert.deepEqual(plansOf(ai).map((p) => p.date), [today]);
  assert.deepEqual(ai.records.all().data.sets.map((s) => s.id), ['a']);
});

test('寫錯的整批擋下來，並說原因', async () => {
  const ai = connect({ body: false, plan: true });
  const wrong = [
    [{ date: tomorrow, items: [{ ...squat, exercise: '深蹲' }] }, /沒有這些動作：深蹲[^]*槓鈴深蹲/],
    [{ date: L.addDays(today, -1), items: [squat] }, /只能排今天/],
    [{ date: L.addDays(today, 91), items: [squat] }, /只能排今天/],
    [{ date: tomorrow, items: [{ ...squat, unit: undefined }] }, /要填單位/],
    [{ date: tomorrow, items: [{ ...squat, weight: 3000 }] }, /沒有寫入/],
    [{ date: tomorrow, items: [{ ...squat, sets: 0 }] }, /sets/],
  ];
  for (const [plan, reason] of wrong) {
    const { text, failed } = await ai.use('add_plans', { plans: [{ date: L.addDays(today, 3), items: [squat] }, plan] });
    assert.equal(failed, true);
    assert.match(text, reason);
  }
  assert.equal((await ai.use('add_plans', { plans: [{ date: tomorrow, items: [squat] }, { date: tomorrow, items: [squat] }] })).failed, true);
  assert.equal((await ai.use('replace_plan', { date: tomorrow, items: [squat] })).failed, true);
  assert.equal((await ai.use('delete_plan', { date: tomorrow })).failed, true);
  assert.deepEqual(plansOf(ai), []);
});
