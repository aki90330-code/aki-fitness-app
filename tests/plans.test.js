import test from 'node:test';
import assert from 'node:assert/strict';
import * as L from '../js/lib.js';
import * as X from '../js/exercises.js';
import { applyChanges, checkChanges, toRecords } from '../js/sync.js';
import { Db } from '../server/db.js';
import { Records } from '../server/records.js';

const plan = (date = '2026-12-30', items = [{ ex: '槓鈴深蹲', kg: 80, unit: 'kg', sets: 4, reps: 8 }]) => ({ date, items });
const set = (id, more) => ({ id, date: '2026-12-30', ex: '槓鈴深蹲', kg: 80, reps: 8, ...more });

test('菜單進備份，舊備份沒有菜單也能讀，壞的整份拒絕', () => {
  const file = (plans) => JSON.stringify({ ...L.emptyData(), plans });
  assert.deepEqual(L.parseBackup(file([plan()])).plans, [plan()]);
  const { plans: _, ...old } = L.emptyData();
  assert.deepEqual(L.parseBackup(JSON.stringify(old)).plans, []);
  for (const bad of [{ date: 'x' }, { items: [] }, { items: [{ ex: 'a', sets: 0, reps: 1 }] }, { items: [{ ex: 'a', sets: 1, reps: 1.5 }] }, { note: 1 }]) {
    assert.throws(() => L.parseBackup(file([{ ...plan(), ...bad }])), /損壞/, JSON.stringify(bad));
  }
  const merged = L.mergeBackup({ ...L.emptyData(), plans: [plan()] }, { ...L.emptyData(), plans: [{ ...plan(), note: '舊' }, plan('2026-12-31')] });
  assert.deepEqual(merged.data.plans, [plan(), plan('2026-12-31')]); // 同一天以手機上的為準
});

test('做了幾組：降重不多算，同一個動作排兩次照順序算', () => {
  const twice = plan(undefined, [{ ex: '槓鈴深蹲', sets: 2, reps: 5 }, { ex: '槓鈴臥推', sets: 3, reps: 8 }, { ex: '槓鈴深蹲', sets: 3, reps: 10 }]);
  const sets = [set('a'), set('b', { drop: true }), set('c'), set('d'), set('e', { date: '2026-12-29' })];
  assert.deepEqual(L.planProgress(twice, sets).map((i) => i.done), [2, 0, 1]);
});

test('改名時菜單跟著改；排在菜單裡的自訂動作只會隱藏', () => {
  const data = { ...L.emptyData(), customExercises: ['酒杯深蹲'], plans: [plan(undefined, [{ ex: '酒杯深蹲', sets: 3, reps: 10 }])] };
  assert.equal(X.onlyHides(data, '酒杯深蹲'), true);
  X.renameExercise(data, '酒杯深蹲', '高腳杯深蹲', '腿');
  assert.equal(data.plans[0].items[0].ex, '高腳杯深蹲');
});

test('菜單用日期同步', () => {
  const changes = [{ kind: 'plan', id: '2026-12-30', value: plan() }];
  assert.doesNotThrow(() => checkChanges(changes));
  assert.throws(() => checkChanges([{ ...changes[0], id: '2026-12-31' }]));
  const data = applyChanges(L.emptyData(), changes);
  assert.deepEqual([...toRecords(data).keys()], ['plan:2026-12-30']);
  assert.deepEqual(applyChanges(data, [{ ...changes[0], value: null }]).plans, []);
});

test('舊版 app 拿不到菜單、同步照常；更新後從頭拿就有', () => {
  const records = new Records(new Db(':memory:'));
  records.sync({ since: 0, changes: [{ kind: 'set', id: 'a', value: set('a') }] });
  const { synced } = records.all();
  records.savePlans([['2026-12-30', plan()]]);
  assert.equal(records.all().synced, synced); // AI 寫入不算手機同步
  const old = records.sync({ since: 1, changes: [] });
  assert.deepEqual([old.rev, old.changes], [2, []]);
  assert.deepEqual(records.sync({ since: 0, plans: true, changes: [] }).changes.map((c) => c.kind), ['set', 'plan']);
  assert.throws(() => records.savePlans([['2026-12-31', { ...plan('2026-12-31'), items: [] }]]));
  assert.equal(records.all().data.plans.length, 1);
});

test('剛好做完菜單上的組數才算完成', () => {
  const twice = plan(undefined, [{ ex: '槓鈴深蹲', sets: 2, reps: 5 }, { ex: '槓鈴臥推', sets: 1, reps: 8 }, { ex: '槓鈴深蹲', sets: 1, reps: 10 }]);
  const done = (n, more = []) => L.planFinished(twice, [...Array.from({ length: n }, (_, i) => set(`s${i}`)), ...more], '槓鈴深蹲');
  assert.deepEqual([0, 1, 2, 3, 4].map((n) => done(n)), [undefined, undefined, twice.items[0], twice.items[2], undefined]);
  assert.equal(done(2, [set('d', { drop: true })]), twice.items[0]); // 降重算在同一組
  assert.equal(done(1, [set('y', { date: '2026-12-29' })]), undefined);
  assert.equal(L.planFinished(twice, [set('a')], '硬舉'), undefined);
  assert.equal(L.planFinished(undefined, [set('a')], '槓鈴深蹲'), undefined);
});
