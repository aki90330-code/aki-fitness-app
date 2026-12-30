import test from 'node:test';
import assert from 'node:assert/strict';
import * as L from '../js/lib.js';
import { BODYWEIGHT, EXERCISES } from '../js/exercises.js';
import { joint } from '../js/figure.js';
import { CYCLE, FAMILIES, MACHINES, drawMachine, familyFor, machineFor, machineQuestion, machinesIn, motionAt } from '../js/machines.js';
import { MORE_MACHINES } from '../js/machines-more.js';

test('時間與配速', () => {
  assert.equal(L.parseDuration('31:05'), 1865);
  assert.equal(L.parseDuration('1:02:33'), 3753);
  assert.equal(L.parseDuration('00:31:05.4'), 1865.4);
  for (const bad of ['--', '', '12', null]) assert.equal(L.parseDuration(bad), null);
  assert.equal(L.formatPace(1500, 5), '5:00/km');
  assert.equal(L.formatPace(1799.9, 5), '6:00/km');
  assert.equal(L.formatDuration(3599.7), '1:00:00');
});

test('日期與週起始（星期一）', () => {
  assert.equal(L.weekStart('2026-12-27'), '2026-12-21');
  assert.equal(L.weekStart('2026-12-21'), '2026-12-21');
  assert.equal(L.weekStart('2027-01-01'), '2026-12-28');
  assert.equal(L.isDate('2026-02-30'), false);
});

test('CSV 引號、逗號、換行、BOM', () => {
  assert.deepEqual(L.parseCsv('\uFEFFa,"b,""c""\nd"\r\n1,\n'), [['a', 'b,"c"\nd'], ['1', '']]);
});

test('Garmin CSV：英文，跳過非跑步、缺資料的列', () => {
  const r = L.parseGarminCsv([
    'Activity Type,Date,Favorite,Title,Distance,Calories,Time,Avg HR',
    'Running,2026-12-20 06:31:05,false,"Taipei, Running","10.02","612","00:55:12","148"',
    'Track Running,2026-12-18 19:00:00,false,Track,"5,000","300","00:25:00","--"',
    'Strength Training,2026-12-19 19:00:00,false,Strength,--,"200","00:45:00","110"',
    'Treadmill Running,2026-12-17 19:00:00,false,x,--,"200","00:45:00","110"',
  ].join('\n'));
  assert.equal(r.runs.length, 2);
  assert.deepEqual(r.runs[0], {
    date: '2026-12-20', start: '2026-12-20T06:31:05', km: 10.02, sec: 3312, hr: 148, title: 'Taipei, Running', src: 'garmin',
    extra: [['Calories', '612']], laps: [],
  });
  assert.equal(r.runs[1].km, 5);
  assert.equal(r.runs[1].hr, null);
  assert.equal(r.skipped, 1);
  assert.equal(r.invalid, 1);
});

test('Garmin CSV：中文欄位、順序不同；不認得就報錯', () => {
  const r = L.parseGarminCsv('日期,活動類型,移動時間,時間,距離,平均心率\n2026-12-20 06:31:05,越野跑,00:50:00,00:55:00,8.5,150');
  assert.equal(r.runs[0].sec, 3300);
  assert.throws(() => L.parseGarminCsv('a,b\n1,2'), /找不到欄位/);
  assert.throws(() => L.parseGarminCsv(''), /空的/);
});

test('重複匯入不會重複記錄', () => {
  const run = { date: '2026-12-20', start: '2026-12-20T06:31:05', km: 10, sec: 3300 };
  const manual = { date: '2026-12-20', start: null, km: 10.1, sec: 3310 };
  const evening = { date: '2026-12-20', start: '2026-12-20T18:31:05', km: 10, sec: 3300 };
  assert.equal(L.mergeRuns([run], [run]).added, 0);
  assert.equal(L.mergeRuns([manual], [run]).added, 0);
  assert.equal(L.mergeRuns([run], [evening]).added, 1);
  assert.equal(L.mergeRuns([], [run, run]).added, 1);
});

test('槓片', () => {
  assert.deepEqual(L.platesPerSide(100).plates, [25, 15]);
  assert.deepEqual(L.platesPerSide(62.5).plates, [20, 1.25]);
  assert.equal(L.platesPerSide(61).rest, 0.5);
  assert.equal(L.platesPerSide(15).belowBar, true);
  assert.deepEqual(L.platesPerSide(20).plates, []);
});

test('備份：來回一致、合併不重複、損壞就拒絕', () => {
  const data = {
    ...L.emptyData(),
    sets: [{ id: 's1', date: '2026-12-20', ex: '硬舉', kg: 100, reps: 5 }],
    runs: [{ id: 'r1', date: '2026-12-20', start: null, km: 5, sec: 1500, hr: null, title: '', src: 'manual' }],
    customExercises: ['壺鈴擺盪'],
  };
  const back = L.parseBackup(JSON.stringify(data));
  assert.deepEqual(back, data);
  assert.equal(L.mergeBackup(data, back).sets, 0);
  const restored = L.mergeBackup(L.emptyData(), back);
  assert.deepEqual([restored.sets, restored.runs], [1, 1]);
  assert.throws(() => L.parseBackup('x'));
  assert.throws(() => L.parseBackup('{"version":1}'));
  assert.throws(() => L.parseBackup(JSON.stringify({ ...data, sets: [{ id: 'x', date: 'nope' }] })), /損壞/);
});

test('重複匯入會補上缺的內容，但不蓋掉原有的', () => {
  const csv = { id: 'a', date: '2026-12-20', start: '2026-12-20T06:31:05', km: 10, sec: 3300, hr: 150, title: '晨跑', extra: [['卡路里', '600'], ['步頻', '172']], laps: [] };
  const tcx = { ...csv, id: 'b', km: 10.01, hr: 149, title: '', extra: [['卡路里', '600']], laps: [{ km: 1, sec: 330, hr: 140 }] };
  const once = L.mergeRuns([csv], [tcx]);
  assert.deepEqual([once.added, once.filled, once.duplicates], [0, 1, 1]);
  assert.deepEqual(once.runs, [{ ...csv, laps: tcx.laps }]);
  assert.equal(L.mergeRuns(once.runs, [tcx]).filled, 0);
  // 舊版存下的紀錄沒有 extra、laps
  const old = { id: 'o', date: csv.date, start: csv.start, km: 10, sec: 3300, hr: 150, title: '晨跑' };
  assert.deepEqual(L.mergeRuns([old], [csv]).runs[0].extra, csv.extra);
  assert.equal(L.parseBackup(JSON.stringify({ ...L.emptyData(), runs: [old, once.runs[0]] })).runs.length, 2);
  assert.throws(() => L.parseBackup(JSON.stringify({ ...L.emptyData(), runs: [{ ...csv, laps: [{}] }] })), /損壞/);
});

test('每公里分段', () => {
  const splits = L.kmSplits([{ m: 0, t: 0 }, { m: 1500, t: 450 }, { m: 2300, t: 770 }]);
  assert.deepEqual(splits.map((s) => [s.km, Math.round(s.sec)]), [[1, 300], [1, 350], [0.3, 120]]);
  assert.deepEqual(L.kmSplits([]), []);
});

test('體重：週日、差距、舊備份、合併', () => {
  assert.equal(L.isSunday('2026-12-27'), true);
  assert.equal(L.nextSunday('2026-12-27'), '2026-12-27');
  assert.equal(L.nextSunday('2026-12-28'), '2027-01-03');
  const weights = [{ id: 'a', date: '2026-12-20', kg: 70.3 }, { id: 'c', date: '2027-01-03', kg: 70.1 }, { id: 'b', date: '2026-12-27', kg: 69.9 }];
  assert.deepEqual(L.weightHistory(weights).map((w) => [w.id, w.change]), [['c', 0.2], ['b', -0.4], ['a', null]]);
  const { weights: _, ...old } = L.emptyData();
  assert.deepEqual(L.parseBackup(JSON.stringify(old)).weights, []);
  const phone = { ...L.emptyData(), weights: [{ id: 'z', date: '2026-12-20', kg: 71 }] };
  const merged = L.mergeBackup(phone, L.parseBackup(JSON.stringify({ ...L.emptyData(), weights })));
  assert.equal(merged.weights, 2);
  assert.equal(merged.data.weights.find((w) => w.date === '2026-12-20').kg, 71);
  assert.throws(() => L.parseBackup(JSON.stringify({ ...L.emptyData(), weights: [{ id: 'x', date: '2026-12-20' }] })), /損壞/);
});

test('給 AI 的文字：期間、勾選、不含標題', () => {
  const data = {
    ...L.emptyData(),
    sets: [
      { id: '1', date: '2026-12-26', ex: '深蹲', kg: 100, reps: 5 }, { id: '2', date: '2026-12-26', ex: '深蹲', kg: 100, reps: 4 },
      { id: '3', date: '2026-12-26', ex: '引體向上', kg: 0, reps: 8 }, { id: '4', date: '2026-11-28', ex: '太舊', kg: 1, reps: 1 },
      { id: '5', date: '2026-11-29', ex: '剛好', kg: 1, reps: 1 },
    ],
    runs: [{ id: 'r', date: '2026-12-24', km: 2, sec: 600, hr: 150, title: '某地 跑步', laps: [{ km: 1, sec: 310 }, { km: 1, sec: 290 }] }],
    weights: [{ id: 'w', date: '2026-12-20', kg: 70.5 }],
  };
  const base = { today: '2026-12-26', question: ' 怎麼排？ ', weeks: 4, lifts: true, runs: true, weights: false };
  const text = L.buildPrompt(data, base);
  assert.match(text, /2026-12-26（六）：深蹲 100kg×5、100kg×4；引體向上 自體重×8/);
  assert.match(text, /2 km，10:00，配速 5:00\/km，平均心率 150，每圈配速 5:10\/km、4:50\/km/);
  assert.match(text, /剛好/);
  assert.doesNotMatch(text, /太舊|某地|體重\n|70\.5/);
  assert.ok(text.endsWith('## 我的問題\n怎麼排？'));
  const full = L.buildPrompt(data, { ...base, weeks: 0, weights: true, question: '' });
  assert.match(full, /太舊[\s\S]*70\.5 kg/);
  assert.ok(full.endsWith(L.DEFAULT_QUESTION));
  assert.match(L.buildPrompt(L.emptyData(), base), /這段期間沒有紀錄/);
});

test('組間休息：倒數、結束、逾時收起', () => {
  const rest = { endAt: 100000, total: 90 };
  assert.deepEqual(L.restView(rest, 10000), { phase: 'running', left: 90, ratio: 1 });
  assert.equal(L.restView(rest, 99500).left, 1);
  assert.deepEqual(L.restView(rest, 100000), { phase: 'done', over: 0, ratio: 0 });
  assert.equal(L.restView(rest, 112300).over, 12);
  assert.equal(L.restView(rest, 100000 + 600000).phase, 'idle');
  assert.equal(L.restView({ endAt: null, total: 0 }, 5).phase, 'idle');
});

test('公斤與磅', () => {
  for (const lb of [2.5, 45, 100, 137.5, 225]) assert.equal(L.fromKg(L.toKg(lb, 'lb'), 'lb'), lb);
  for (const kg of [2.5, 62.5, 100]) assert.equal(L.convertLoad(L.convertLoad(kg, 'kg', 'lb'), 'lb', 'kg'), kg);
  assert.equal(L.convertLoad(100, 'lb', 'kg'), 45.4);
  const set = { id: 's', date: '2026-12-26', ex: '滑輪下拉', kg: L.toKg(45, 'lb'), unit: 'lb', reps: 8 };
  assert.equal(L.formatLoad(set), '45 lb');
  assert.equal(L.formatSet(set), '45lb×8');
  assert.equal(L.formatSet({ kg: 60, reps: 5 }), '60kg×5'); // 舊紀錄沒有單位，就是公斤
  assert.equal(L.formatSet({ kg: 0, unit: 'lb', reps: 5 }), '自體重×5');
  assert.deepEqual(L.platesPerSide(225, 'lb').plates, [45, 45]);
  assert.deepEqual(L.platesPerSide(190, 'lb').plates, [45, 25, 2.5]);
  assert.equal(L.parseBackup(JSON.stringify({ ...L.emptyData(), sets: [set] })).sets[0].unit, 'lb');
  assert.throws(() => L.parseBackup(JSON.stringify({ ...L.emptyData(), sets: [{ ...set, unit: 'oz' }] })), /損壞/);
});

test('中途降重：分組、文字、建議重量、刪除與復原', () => {
  const mk = (id, kg, reps, drop) => ({ id, date: '2026-12-26', ex: '深蹲', kg, reps, ...(drop && { drop }) });
  const sets = [mk('a', 100, 8), mk('b', 100, 5), mk('c', 80, 4, true), mk('d', 60, 3, true), mk('e', 100, 6)];
  assert.deepEqual(L.groupSets(sets).map((g) => g.length), [1, 3, 1]);
  assert.equal(L.formatSets(sets), '100kg×8、100kg×5→80kg×4→60kg×3、100kg×6');
  assert.equal(L.dropLoad(100, 'kg'), 80);
  assert.equal(L.dropLoad(135, 'lb', 45), 110);
  assert.equal(L.dropLoad(22.5, 'kg', 20), 20);
  assert.equal(L.dropLoad(5, 'kg'), 2.5);
  assert.equal(L.dropLoad(0, 'kg'), 0);
  const data = { ...L.emptyData(), sets: [...sets] };
  const undo = L.removeSet(data, 'b');
  assert.equal(L.formatSets(data.sets), '100kg×8、80kg×4→60kg×3、100kg×6'); // 不會誤接到前一組
  undo(data);
  assert.deepEqual(data.sets, sets);
  const undoDrop = L.removeSet(data, 'c');
  assert.equal(L.formatSets(data.sets), '100kg×8、100kg×5→60kg×3、100kg×6');
  undoDrop(data);
  assert.deepEqual(data.sets, sets);
  assert.equal(L.removeSet(data, 'zzz'), null);
});

test('目標次數', () => {
  const s = { id: 'g', date: '2026-12-26', ex: '深蹲', kg: 100, reps: 5, goal: 8 };
  assert.equal(L.formatSet(s), '100kg×5/8');
  assert.equal(L.goalNote(s), '目標 8，少 3 下');
  assert.equal(L.goalNote({ ...s, reps: 8 }), '目標 8，達標');
  assert.equal(L.goalNote({ ...s, reps: 10 }), '目標 8，達標');
  assert.equal(L.goalNote({ ...s, goal: null }), '');
  assert.equal(L.formatSets([s, { ...s, kg: 80, reps: 4, goal: undefined, drop: true }]), '100kg×5/8→80kg×4');
  const backup = (goal) => JSON.stringify({ ...L.emptyData(), sets: [{ ...s, goal }] });
  assert.equal(L.parseBackup(backup(8)).sets[0].goal, 8);
  L.parseBackup(backup(null));
  for (const bad of [0, 2.5, '8']) assert.throws(() => L.parseBackup(backup(bad)), /損壞/);
});

test('還能再做幾下', () => {
  const s = { id: 'r', date: '2026-12-26', ex: '深蹲', kg: 100, reps: 8, goal: 8 };
  assert.equal(L.formatSet({ ...s, rir: 2 }), '100kg×8/8（餘2）');
  assert.equal(L.formatSet({ ...s, rir: 0 }), '100kg×8/8（餘0）');
  assert.equal(L.formatSet({ ...s, rir: 4 }), '100kg×8/8（餘4+）');
  assert.equal(L.formatSet({ ...s, rir: null }), '100kg×8/8');
  assert.deepEqual([undefined, null, 0, 1, 4].map((rir) => L.rirNote({ rir })), ['', '', '已力竭', '還能再做 1 下', '還能再做 4 下以上']);
  const backup = (rir) => JSON.stringify({ ...L.emptyData(), sets: [{ ...s, rir }] });
  assert.equal(L.parseBackup(backup(0)).sets[0].rir, 0);
  L.parseBackup(backup(null));
  for (const bad of [-1, 5, 1.5, '2']) assert.throws(() => L.parseBackup(backup(bad)), /損壞/);
});

test('器械教學：內容完整、都能記錄、動畫每一格都畫得出來', () => {
  const names = new Set(EXERCISES.flatMap((g) => g.items.map((i) => i.name)));
  const parts = EXERCISES.map((g) => g.group);
  assert.equal(new Set(MACHINES.map((m) => m.id)).size, MACHINES.length);
  assert.equal(new Set(MACHINES.map((m) => m.ex)).size, MACHINES.length);
  for (const m of MACHINES) {
    assert.ok(m.ex.length <= 20 && parts.includes(m.part), m.id);
    for (const key of ['name', 'kind', 'look', 'works', 'out', 'back']) assert.ok(m[key], `${m.id} 缺 ${key}`);
    for (const key of ['setup', 'steps', 'care']) assert.ok(m[key].length >= 2, `${m.id} 的 ${key} 太少`);
    for (let t = 0; t <= 1; t += 0.05) assert.doesNotMatch(drawMachine(m, t), /NaN|undefined|Infinity/, m.id);
    assert.ok(machineQuestion().includes(m.name));
  }
  assert.equal(machineFor('腿推').id, 'leg-press');
  assert.equal(machineFor('槓鈴深蹲'), undefined);
  for (const m of MORE_MACHINES) assert.ok(MACHINES.some((x) => x.id === m.id), `${m.id} 沒有放進分類`);
  for (const f of FAMILIES) {
    assert.equal(new Set(Object.values(f.kinds)).size, f.ids.length, f.name);
    for (const ex of f.free) assert.ok(names.has(ex) || ex === '酒杯深蹲', ex);
  }
  assert.deepEqual(machinesIn(familyFor('腿後勾')).map((m) => m.kind), ['坐姿', '趴姿', '站姿']);
  assert.equal(familyFor('槓鈴臥推').name, '胸推');
  assert.equal(familyFor('硬舉'), undefined);
  const k = joint([0, 0], [50, 0], 42, 1);
  assert.ok(Math.abs(Math.hypot(...k) - 42) < 1e-9);
  assert.deepEqual(motionAt(0), { phase: 'out', t: 0 });
  assert.equal(motionAt(1400).phase, 'hold');
  assert.equal(motionAt(1400).t, 1);
  assert.equal(motionAt(CYCLE + 1400).phase, 'hold');
  assert.equal(motionAt(CYCLE - 1).phase, 'rest');
});

test('自訂動作的分類：備份、合併、舊資料', () => {
  const at = (customGroups) => L.parseBackup(JSON.stringify({ ...L.emptyData(), customExercises: ['酒杯深蹲'], customGroups }));
  assert.deepEqual(at({ 酒杯深蹲: '腿' }).customGroups, { 酒杯深蹲: '腿' });
  assert.deepEqual(at(undefined).customGroups, {}); // 舊資料沒有這一欄
  assert.deepEqual(at({ 酒杯深蹲: 3 }).customGroups, {});
  const merged = L.mergeBackup(at({ 酒杯深蹲: '腿' }), at({ 酒杯深蹲: '胸', 壺鈴擺盪: '背' })).data;
  assert.deepEqual(merged.customGroups, { 酒杯深蹲: '腿', 壺鈴擺盪: '背' }); // 以手機上的為準
});

test('體脂與 InBody：差距、文字、驗證、舊資料', () => {
  const w = (id, date, kg, more) => ({ id, date, kg, ...more });
  const list = [w('a', '2026-12-13', 71, { fat: 20 }), w('b', '2026-12-20', 70.5), w('c', '2026-12-27', 70, { fat: 19.2, muscle: 32.1, visceral: 6, bmr: 1580, photo: 'p' })];
  const [now, mid] = L.weightHistory(list);
  assert.deepEqual([now.change, now.fatChange, mid.fatChange], [-0.5, -0.8, null]); // 體脂跳過沒量的那次
  assert.equal(L.formatBody(now), '70 kg，體脂 19.2%');
  assert.equal(L.formatBody(mid), '70.5 kg');
  assert.equal(L.formatInBody(now), '骨骼肌 32.1 kg・內臟脂肪 6・基礎代謝 1580 大卡');
  const file = (weights) => JSON.stringify({ ...L.emptyData(), weights });
  assert.deepEqual(L.parseBackup(file(list)).weights, list);
  for (const bad of [{ fat: 0 }, { fat: '20' }, { bmr: 9 }, { photo: 5 }]) assert.throws(() => L.parseBackup(file([w('x', '2026-12-13', 70, bad)])), /損壞/);
});

test('讀 AI 回覆的 InBody 數值', () => {
  const want = { date: '2026-12-26', kg: 72.5, fat: 18.2, muscle: 33.1, visceral: 6, bmr: 1650 };
  assert.deepEqual(L.parseInBody('日期：2026-12-26\n體重：72.5 kg\n體脂率：18.2%\n骨骼肌重：33.1 kg\n內臟脂肪：6 級\n基礎代謝：1,650 大卡'), want);
  assert.deepEqual(L.parseInBody('- **日期**：2026/12/26\n- **體重**：72.5\n- **體脂肪率**：18.2 %\n- **骨骼肌**：33.1\n- **內臟脂肪級別**：6\n- **基礎代謝率**：1650'), want);
  assert.deepEqual(L.parseInBody('體重：72.5\n體脂率：看不清楚\n內臟脂肪：（級）\n日期：看不清楚'), { date: null, kg: 72.5, fat: null, muscle: null, visceral: null, bmr: null });
  assert.equal(L.parseInBody('體重：7250').kg, null);
  assert.equal(L.parseInBody('你好').kg, null);
  assert.ok(Object.values(L.parseInBody(L.INBODY_QUESTION)).every((v) => v === null)); // 誤貼問題本身
});

test('推算 1RM', () => {
  assert.equal(L.oneRepMax(100, 1), 100);
  assert.equal(L.oneRepMax(90, 10), 120);
  assert.equal(L.oneRepMax(100, 4, 2), 120); // 做 4 下還能 2 下，當 6 下算
  for (const bad of [[100, 11], [100, 9, 2], [100, 5, 4], [0, 5], [100, 0], [100, 2.5], [NaN, 5]]) assert.equal(L.oneRepMax(...bad), null);
  const s = (ex, kg, reps, more) => ({ id: ex + kg, date: '2026-12-26', ex, kg, reps, ...more });
  const best = L.bestLifts([s('深蹲', 100, 5), s('深蹲', 90, 10), s('深蹲', 130, 5, { drop: true }), s('臥推', 60, 8), s('臥推', 50, 20), s('引體向上', 10, 5)], BODYWEIGHT);
  assert.deepEqual(best.map((b) => [b.set.ex, b.set.kg, Math.round(b.max)]), [['深蹲', 90, 120], ['臥推', 60, 76]]);
  assert.deepEqual(L.trainingLoads(120, 'kg').map((r) => [r.percent, r.load, r.reps]), [[90, 107.5, 3], [85, 102.5, 5], [80, 95, 8], [75, 90, 10], [70, 85, 13]]);
  assert.equal(L.trainingLoads(L.toKg(200, 'lb'), 'lb')[2].load, 160);
  assert.equal(L.addDays('2026-01-01', -1), '2025-12-31');
});

test('每圈步頻與功率：換算、補進舊紀錄、備份、給 AI 的文字', () => {
  assert.equal(L.lapCadence(85, [85, 85, 86]), 171); // 單腳換成雙腳，用軌跡點補回捨去的小數
  assert.equal(L.lapCadence(85, [40, 41]), 170); // 對不上就用整圈的數字
  assert.equal(L.lapCadence(85, []), 170);
  assert.equal(L.lapCadence(0, []), null);
  assert.equal(L.lapAverage([{ sec: 100, watts: 400 }, { sec: 300, watts: 200 }, { sec: 50 }], 'watts'), 250);
  assert.equal(L.lapAverage([{ sec: 100 }], 'watts'), null);

  const run = { id: 'a', date: '2026-12-20', start: '2026-12-20T07:00:00', km: 2, sec: 600, hr: 150, title: '', src: 'garmin', extra: [],
    laps: [{ km: 1, sec: 310, hr: 145 }, { km: 1, sec: 290, hr: null }] };
  const again = { ...run, id: 'b', laps: [{ km: 1, sec: 310, hr: 145, cadence: 172, watts: 300 }, { km: 1, sec: 290, hr: 155, cadence: 176 }] };
  const once = L.mergeRuns([run], [again]);
  assert.deepEqual([once.added, once.filled], [0, 1]);
  assert.deepEqual(once.runs[0].laps, again.laps);
  assert.equal(L.mergeRuns(once.runs, [again]).filled, 0); // 再匯入一次不會又說有補
  const file = (laps) => JSON.stringify({ ...L.emptyData(), runs: [{ ...run, laps }] });
  assert.deepEqual(L.parseBackup(file(again.laps)).runs[0].laps, again.laps);
  assert.throws(() => L.parseBackup(file([{ km: 1, sec: 300, watts: 'x' }])), /損壞/);
  const ask = (r) => L.buildPrompt({ ...L.emptyData(), runs: [r] }, { today: '2026-12-26', question: '', weeks: 4, runs: true });
  assert.match(ask(again), /每圈心率 145、155，每圈步頻 172、176，每圈功率（瓦） 300、–/);
  assert.doesNotMatch(ask(run), /步頻|功率/);
});

test('讀 AI 回覆的跑步數據', () => {
  const today = '2026-12-26';
  const read = (t) => Object.fromEntries(Object.entries(L.parseRunReply(t, today)).filter(([, v]) => v !== null));
  const full = { date: '2026-12-23', km: 5.05, sec: 1340, pace: 265, hr: 165, maxHr: 175, cadence: 178, contact: 235.3, aerobic: 4.3, anaerobic: 2.1, load: 187, climb: 1, calories: 1342 };
  assert.deepEqual(read('日期：2026-12-23\n距離：5.05 公里\n時間：22:20\n平均配速：4:25\n平均心率：165\n最高心率：175 bpm\n平均步頻：178\n平均功率：沒有\n平均觸地時間：235.3 毫秒\n有氧訓練效果：4.3\n無氧訓練效果：2.1\n運動負荷：187\n總爬升：1\n卡路里：1,342'), full);
  // 粗體、清單、表格、Garmin 中文版的逗號小數、沒寫年份
  assert.deepEqual(read('- **日期**：12月23日\n- **距離**(公里)：5,05\n1. 時間：0:22:20\n| 最大心率 | 175 |\n| 平均觸地時間（毫秒） | 235,3 |'), { date: '2026-12-23', km: 5.05, sec: 1340, maxHr: 175, contact: 235.3 });
  assert.deepEqual(read('觸地時間：235\n移動時間：22:13\n距離：505000\n日期：2027-01-01'), {}); // 不把別的時間當總時間；不合理的不收
  assert.equal(L.parseRunReply('日期：12/30', today).date, '2025-12-30');
  for (const link of [null, 'https://connect.garmin.com/modern/activity/123']) assert.deepEqual(read(L.runQuestion(today, link)), {}); // 誤貼問題本身
  assert.deepEqual(['22:20', '1:05:30', '22 分 20 秒', '1小時5分', 'x', ''].map(L.parseTime), [1340, 3930, 1340, 3900, NaN, NaN]);
  assert.equal(L.garminLink('查看我的跑步活動。 #beatyesterday https://connect.garmin.com/modern/activity/123 '), 'https://connect.garmin.com/modern/activity/123');
  assert.equal(L.garminLink('https://example.com/connect.garmin.com/1'), null);
  assert.equal(L.parseInBody('體脂率：18,2').fat, 18.2);
});

test('AI 讀的跑步：檔案的數字優先，不多記一筆', () => {
  const ai = { id: 'a', date: '2026-12-23', start: null, km: 5.05, sec: 1340, hr: 160, title: '', src: 'ai', laps: [], extra: [['卡路里', '999'], ['運動負荷', '187']], ai: ['卡路里', '運動負荷'] };
  const tcx = { id: 't', date: '2026-12-23', start: '2026-12-23T19:10:07', km: 5.049, sec: 1340.3, hr: 165, title: '', src: 'garmin', extra: [['卡路里', '342']], laps: [{ km: 5.049, sec: 1340.3, hr: 165 }] };
  const want = { ...tcx, extra: [['卡路里', '342'], ['運動負荷', '187']], ai: ['運動負荷'] };
  const later = L.mergeRuns([tcx], [ai]); // 先有檔案
  assert.deepEqual([later.added, later.filled, later.runs], [0, 1, [want]]);
  const first = L.mergeRuns([ai], [tcx]); // 先有 AI，之後才匯入檔案
  assert.deepEqual([first.added, first.filled, first.runs], [0, 1, [{ ...want, id: 'a' }]]);
  for (const again of [ai, tcx]) assert.equal(L.mergeRuns(first.runs, [again]).filled, 0);
  const fixed = L.mergeRuns([ai], [{ ...ai, id: 'b', hr: 165, extra: [['卡路里', '342']], ai: ['卡路里'] }]).runs; // 重讀更正
  assert.deepEqual([fixed.length, fixed[0].id, fixed[0].hr, fixed[0].extra], [1, 'a', 165, [['卡路里', '342'], ['運動負荷', '187']]]);
  const file = (run) => JSON.stringify({ ...L.emptyData(), runs: [run] });
  assert.deepEqual(L.parseBackup(file(want)).runs, [want]);
  assert.throws(() => L.parseBackup(file({ ...ai, ai: [1] })), /損壞/);
});

test('體重日曆的格子', () => {
  const dec = L.monthDays('2026-12'); // 12/1 是星期二
  assert.deepEqual([dec.indexOf('2026-12-01'), dec.length, dec.at(-1)], [2, 33, '2026-12-31']);
  assert.equal(L.monthDays('2026-02').length, 28); // 剛好從星期日開始
  assert.equal(L.monthDays('2028-02').at(-1), '2028-02-29');
});

test('和上次的差距會寫出上次的日期', () => {
  const y = new Date().getFullYear(); // 今年的日期不寫年份
  const w = (date, kg, fat) => ({ id: date, date, kg, ...(fat && { fat }) });
  const [d, c, b, a] = [`${y}-03-04`, `${y}-03-03`, `${y}-03-02`, `${y - 1}-08-15`].map(L.formatDate);
  assert.match(a, new RegExp(`^${y - 1}/8/15`));
  assert.deepEqual(L.weightHistory([w(`${y - 1}-08-15`, 83, 30), w(`${y}-03-02`, 74.5, 29), w(`${y}-03-03`, 74.5), w(`${y}-03-04`, 75, 28.5)]).map(L.changeText), [
    `比上次 ${c}增加 0.5 kg・體脂比 ${b}減少 0.5%`, `和上次 ${b}一樣`, `比上次 ${a}減少 8.5 kg・體脂減少 1%`, '',
  ]);
  assert.equal(d.startsWith('3/4'), true);
});

test('有氧機：讀 AI 的回覆', () => {
  const reply = `**機器：登高機**\n時間：30:00\n距離：沒有\n樓層：112（層）\n步數：1,792 步\n熱量：315 大卡\n平均心率：沒有\n平均功率：沒有\n平均轉速：沒有\n阻力等級：8\n坡度：沒有`;
  const v = L.parseCardioReply(reply);
  assert.deepEqual([v.type, v.sec, v.km, v.floors, v.steps, v.kcal, v.hr, v.level, v.incline], ['stairs', 1800, null, 112, 1792, 315, null, 8, null]);
  const km = (text) => L.parseCardioReply(`距離：${text}`).km;
  assert.deepEqual(['5.02', '5.02 公里', '3.1 英里', '2500 公尺', '2,500 m', '3 mi', '看不清楚'].map(km), [5.02, 5.02, 4.99, 2.5, 2.5, 4.83, null]);
  const type = (name) => L.parseCardioReply(`機器：${name}\n時間：20:00`).type;
  assert.deepEqual(['跑步機', '飛輪／健身車', '橢圓機', '划船機', '其他有氧', '不確定'].map(type), ['treadmill', 'bike', 'elliptical', 'rower', 'other', null]);
  assert.equal(L.parseCardioReply('我看不懂這張').sec, null);
  for (const t of Object.values(L.CARDIO)) assert.ok(L.CARDIO_QUESTION.includes(t.name));
});

test('有氧紀錄：備份、合併、給 AI 的文字；舊備份沒有也能讀', () => {
  const bike = { id: 'b', date: '2026-12-30', type: 'bike', sec: 1800, km: 12.4, kcal: 260, level: 0 };
  const file = (cardio) => JSON.stringify({ ...L.emptyData(), cardio });
  assert.deepEqual(L.parseBackup(file([bike])).cardio, [bike]);
  const { cardio: _, ...old } = L.emptyData();
  assert.deepEqual(L.parseBackup(JSON.stringify(old)).cardio, []);
  for (const bad of [{ type: 'x' }, { type: 'constructor' }, { sec: 0 }, { kcal: 'a' }, { date: '1' }, { id: '' }, { hr: 999 }]) assert.throws(() => L.parseBackup(file([{ ...bike, ...bad }])), /損壞/, JSON.stringify(bad));
  const merged = L.mergeBackup(L.parseBackup(file([bike])), L.parseBackup(file([bike, { ...bike, id: 'c', type: 'stairs' }])));
  assert.deepEqual([merged.data.cardio.map((c) => c.id), merged.added?.cardio ?? merged.cardio], [['b', 'c'], 1]);
  const text = L.buildPrompt(merged.data, { today: '2026-12-30', question: '', weeks: 4, lifts: true, runs: true, weights: true });
  assert.match(text, /飛輪／健身車・30:00・12\.4 km・260 大卡・阻力等級 0/);
  assert.doesNotMatch(L.buildPrompt(merged.data, { today: '2026-12-30', question: '', weeks: 4, lifts: true, runs: false, weights: true }), /飛輪/);
});

test('補進同一筆跑步時，照片留著', () => {
  const run = { id: 'a', date: '2026-12-30', km: 5, sec: 1500, src: 'garmin' };
  const { runs, added } = L.mergeRuns([run], [{ ...run, id: 'b', src: 'machine', title: '跑步機', photo: 'p' }]);
  assert.deepEqual([added, runs.length, runs[0].id, runs[0].photo], [0, 1, 'a', 'p']);
});
