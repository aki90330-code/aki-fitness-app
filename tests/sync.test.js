import test from 'node:test';
import assert from 'node:assert/strict';
import { emptyData } from '../js/lib.js';
import { Db } from '../server/db.js';
import { Records } from '../server/records.js';
import { applyChanges, checkChanges, fingerprint, keyOf, localChanges, toRecords } from '../js/sync.js';

const set = (id, reps = 5) => ({ id, date: '2026-01-02', ex: '槓鈴深蹲', kg: 100, reps });
const data = () => ({
  ...emptyData(), sets: [set('a'), set('b')], runs: [{ id: 'r', date: '2026-01-03', km: 5, sec: 1500 }],
  weights: [{ id: 'w', date: '2026-01-04', kg: 70, photo: 'p1' }], customExercises: ['我的:動作'], customGroups: { '我的:動作': '腿' }, lastBackup: '2026-01-01',
});
const baseOf = (d) => Object.fromEntries([...toRecords(d)].map(([k, r]) => [k, fingerprint(r.value)]));

test('整份紀錄拆開再套用，內容和順序都一樣', () => {
  const all = localChanges(toRecords(data()), {});
  assert.equal(all.length, 6);
  assert.doesNotThrow(() => checkChanges(all));
  const back = applyChanges(emptyData(), JSON.parse(JSON.stringify(all)));
  const { photo, ...weight } = data().weights[0];
  assert.deepEqual(back, { ...data(), weights: [weight], lastBackup: null }); // 照片和備份日期不上傳
});

test('只傳有變動的，刪除也會傳', () => {
  const d = data();
  const base = baseOf(d);
  assert.deepEqual(localChanges(toRecords(d), base), []);
  d.sets[0].reps = 6;
  d.sets.pop();
  d.customExercises = [];
  assert.deepEqual(localChanges(toRecords(d), base).map((c) => [keyOf(c), c.value === null]), [['set:a', false], ['set:b', true], ['custom:我的:動作', true]]);
});

test('套用雲端的變動時保留手機上的照片與其他紀錄', () => {
  const next = applyChanges(data(), [{ kind: 'weight', id: '2026-01-04', value: { id: 'w', date: '2026-01-04', kg: 71 } }, { kind: 'set', id: 'a', value: null }]);
  assert.deepEqual(next.weights, [{ id: 'w', date: '2026-01-04', kg: 71, photo: 'p1' }]);
  assert.deepEqual(next.sets.map((s) => s.id), ['b']);
  assert.equal(next.lastBackup, '2026-01-01');
});

test('不合格的內容整批拒絕', () => {
  const bad = [
    'x', [{ kind: 'nope', id: 'a', value: 1 }], [{ kind: 'set', id: 'a' }], [{ kind: 'set', id: 'a', value: set('b') }],
    [{ kind: 'set', id: 'a', value: { ...set('a'), reps: -1 } }], [{ kind: 'group', id: 'g', value: { a: 1 } }], [{ kind: 'custom', id: 'x'.repeat(61), value: true }],
  ];
  for (const changes of bad) assert.throws(() => checkChanges(changes), undefined, JSON.stringify(changes));
});

test('有氧紀錄：照片不上傳；舊版 app 拿不到，更新後從頭拿就有', () => {
  const d = { ...emptyData(), cardio: [{ id: 'c', date: '2026-01-02', type: 'stairs', sec: 1200, floors: 80, photo: 'p' }] };
  const changes = localChanges(toRecords(d), {});
  assert.doesNotThrow(() => checkChanges(changes));
  assert.equal(changes[0].value.photo, undefined);
  const records = new Records(new Db(':memory:'));
  assert.equal(records.sync({ since: 0, changes }).cardio, true);
  assert.deepEqual(records.sync({ since: 0, changes: [] }).changes, []);
  assert.equal(records.sync({ since: 0, cardio: true, changes: [] }).changes[0].value.floors, 80);
  assert.equal(records.all().data.cardio.length, 1);
});
