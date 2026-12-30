import test from 'node:test';
import assert from 'node:assert/strict';
import * as L from '../js/lib.js';
import * as X from '../js/exercises.js';
import { NO_PICTURE, PICTURES, pictureFor } from '../js/moves.js';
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

test('示範圖：槓鈴以外的內建動作都有、每一格都畫得出來', () => {
  const d = make({});
  for (const name of X.exerciseNames(d)) assert.equal(Boolean(pictureFor(d, name)), !X.BAR_LIFTS.has(name), name);
  assert.equal(new Set(PICTURES.map((p) => p.ex)).size, PICTURES.length);
  for (const p of PICTURES) {
    assert(X.GROUPS.includes(p.group) && p.works && p.out && p.back && p.ex.length <= 20, p.ex);
    for (let t = 0; t <= 1.001; t += 0.05) assert.doesNotMatch(p.draw(t), /NaN|undefined|Infinity/, p.ex);
  }
});

test('示範圖：自訂動作自動配對，也能自己選，改名、備份、刪除都跟著', () => {
  const d = make({ customExercises: ['酒杯深蹲', 'T槓划船機窄握', '滑輪三頭', '斜上胸推機', '壺鈴擺盪'] });
  const at = (name) => pictureFor(d, name)?.ex;
  assert.deepEqual(d.customExercises.map(at), ['酒杯深蹲', 'T 槓划船', '三頭下壓', '斜上胸推機', undefined]);
  for (const [name, ex] of [['站姿T槓划船窄握', 'T 槓划船'], ['趴姿T槓划船', '趴姿 T 槓划船'], ['趴式腿後勾', '趴姿腿後勾'], ['站姿肩推機', '站姿肩推機']]) assert.equal(pictureFor(make({}), name)?.ex, ex, name);
  X.setPicture(d, '壺鈴擺盪', '酒杯深蹲');
  X.renameExercise(d, '壺鈴擺盪', '擺盪', '腿');
  assert.equal(at('擺盪'), '酒杯深蹲');
  assert.deepEqual(L.parseBackup(JSON.stringify(d)).customGroups, d.customGroups);
  X.removeExercise(d, '擺盪');
  assert(!Object.keys(d.customGroups).some((k) => k.includes('擺盪')));
  X.setPicture(d, '側平舉', NO_PICTURE);
  assert.equal(at('側平舉'), undefined);
  X.setPicture(d, '側平舉', '');
  assert.equal(at('側平舉'), '側平舉');
  X.renameExercise(d, '啞鈴彎舉', '二頭', '手臂');
  assert.equal(at('二頭'), '啞鈴彎舉');
});
