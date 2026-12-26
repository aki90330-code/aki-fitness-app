import test from 'node:test';
import assert from 'node:assert/strict';
import * as L from '../js/lib.js';
import * as X from '../js/exercises.js';
import { applyChanges, checkChanges, localChanges, toRecords, fingerprint, keyOf } from '../js/sync.js';

const set = (id, ex) => ({ id, date: '2026-01-01', ex, kg: 20, reps: 5 });
const make = (more) => ({ ...L.emptyData(), ...more });

test('內建動作改名：紀錄跟著改、特性保留、可以改回來', () => {
  const d = make({ sets: [set('a', '引體向上'), set('b', '槓鈴臥推')] });
  X.renameExercise(d, '引體向上', '拉單槓', '背');
  assert.equal(d.sets[0].ex, '拉單槓');
  assert.equal(X.groupOf(d, '引體向上'), X.HIDDEN);
  assert.equal(X.groupOf(d, '拉單槓'), '背');
  assert.equal(X.originOf(d, '拉單槓'), '引體向上');
  assert.equal(X.currentName(d, '引體向上'), '拉單槓');
  assert(X.bodyweightNames(d).has('拉單槓'));
  X.renameExercise(d, '拉單槓', '正手引體', '背');
  assert.equal(X.originOf(d, '正手引體'), '引體向上');
  assert(!X.exerciseNames(d).includes('拉單槓'));
  assert(X.canRename(d, '正手引體', '引體向上'));
  X.renameExercise(d, '正手引體', '引體向上', '背');
  assert.equal(d.sets[0].ex, '引體向上');
  assert.deepEqual([d.customExercises, d.customGroups], [[], { 引體向上: '背' }]);
});

test('不能改成別的動作的名字', () => {
  const d = make({ customExercises: ['壺鈴擺盪'] });
  assert(!X.canRename(d, '壺鈴擺盪', '腿推'));
  assert(!X.canRename(d, '腿推', '壺鈴擺盪'));
  X.removeExercise(d, '腿推');
  assert(!X.canRename(d, '壺鈴擺盪', '腿推'));
});

test('有紀錄的動作只隱藏，沒紀錄的自訂動作才刪除', () => {
  const d = make({ sets: [set('a', '壺鈴擺盪')], customExercises: ['壺鈴擺盪', '打錯字'], customGroups: { 打錯字: '腿' } });
  X.removeExercise(d, '壺鈴擺盪');
  X.removeExercise(d, '打錯字');
  assert.equal(X.groupOf(d, '壺鈴擺盪'), X.HIDDEN);
  assert.equal(d.sets.length, 1);
  assert.deepEqual([d.customExercises, d.customGroups], [['壺鈴擺盪'], { 壺鈴擺盪: X.HIDDEN }]);
});

test('改名和隱藏在備份、同步後都還在', () => {
  const before = make({ sets: [set('a', '啞鈴飛鳥')] });
  const base = Object.fromEntries([...toRecords(before).values()].map((r) => [keyOf(r), fingerprint(r.value)]));
  const d = structuredClone(before);
  X.renameExercise(d, '啞鈴飛鳥', '側飛鳥', '肩');
  X.removeExercise(d, '腿推');
  assert.deepEqual(L.parseBackup(JSON.stringify(d)).customGroups, d.customGroups);
  const changes = localChanges(toRecords(d), base);
  checkChanges(changes);
  const other = applyChanges(before, changes);
  assert.equal(other.sets[0].ex, '側飛鳥');
  assert.deepEqual([other.customExercises, other.customGroups], [d.customExercises, d.customGroups]);
});
