// bar: true 代表用標準槓鈴，畫面會顯示槓片怎麼掛；body: true 代表主要用自己的體重
export const EXERCISES = [
  { group: '腿', items: [
    { name: '槓鈴深蹲', bar: true }, { name: '硬舉', bar: true }, { name: '羅馬尼亞硬舉', bar: true },
    { name: '腿推' }, { name: '保加利亞分腿蹲' }, { name: '腿伸展' }, { name: '腿後勾' }, { name: '提踵' },
    { name: '哈克深蹲' }, { name: '史密斯深蹲' }, { name: '臀推' }, { name: '髖外展' }, { name: '髖內收' },
  ] },
  { group: '胸', items: [
    { name: '槓鈴臥推', bar: true }, { name: '上斜槓鈴臥推', bar: true }, { name: '啞鈴臥推' },
    { name: '伏地挺身', body: true }, { name: '雙槓撐體', body: true }, { name: '坐姿胸推' }, { name: '蝴蝶機夾胸' },
  ] },
  { group: '背', items: [
    { name: '槓鈴划船', bar: true }, { name: '引體向上', body: true }, { name: '滑輪下拉' }, { name: '坐姿划船' }, { name: '啞鈴划船' },
    { name: '輔助引體向上', body: true }, { name: '背部伸展', body: true },
  ] },
  { group: '肩', items: [
    { name: '槓鈴肩推', bar: true }, { name: '啞鈴肩推' }, { name: '側平舉' }, { name: '啞鈴飛鳥' }, { name: '臉拉' }, { name: '器械肩推' }, { name: '反向飛鳥' },
  ] },
  { group: '手臂', items: [
    { name: '啞鈴彎舉' }, { name: '槓鈴彎舉', bar: true }, { name: '三頭下壓' }, { name: '窄握臥推', bar: true },
  ] },
  { group: '核心', items: [{ name: '捲腹', body: true }, { name: '懸垂舉腿', body: true }, { name: '健腹輪', body: true }, { name: '器械捲腹' }] },
];
export const BAR_LIFTS = new Set(EXERCISES.flatMap((g) => g.items).filter((i) => i.bar).map((i) => i.name));
/** 用到自己體重的動作：記錄的重量不等於真正的負荷，不推算 1RM */
export const BODYWEIGHT = new Set([...EXERCISES.flatMap((g) => g.items).filter((i) => i.body).map((i) => i.name), '輔助雙槓撐體', '撐體舉腿', '平趴背部伸展']);

// ── 使用者自己編輯過的動作 ──
// 內建和自訂動作的更動都記在 customGroups：動作 → 分類；HIDDEN 代表不列在清單。
// 「原名:新名字」→ 內建動作的名字，讓改過名的內建動作保留槓片圖、教學，以及徒手動作不推算 1RM。

export const HIDDEN = '已隱藏';
export const GROUPS = EXERCISES.map((g) => g.group);
const ORIGIN = '原名:';
const PICTURE = '圖:'; // 「圖:動作」→ 示範圖用哪個動作的；沒有這筆就自動選
const HOME = new Map(EXERCISES.flatMap((g) => g.items.map((i) => [i.name, g.group])));
export const isBuiltIn = (name) => HOME.has(name);

const planned = (data) => data.plans.flatMap((p) => p.items.map((i) => i.ex));

/** 所有動作的名字，自訂的在前面；包含已隱藏的 */
export const exerciseNames = (data) => [...new Set([...data.customExercises, ...data.sets.map((s) => s.ex), ...planned(data)])]
  .filter((n) => !isBuiltIn(n)).concat([...HOME.keys()]);

/** 還沒歸類是空字串 */
export function groupOf(data, name) {
  const group = Object.hasOwn(data.customGroups, name) ? data.customGroups[name] : HOME.get(name);
  return group === HIDDEN || GROUPS.includes(group) ? group : '';
}
export const homeGroup = (name) => HOME.get(name) ?? '';

/** 原本是哪個內建動作；自己新增的動作就是它自己 */
export function originOf(data, name) {
  const origin = Object.hasOwn(data.customGroups, ORIGIN + name) ? data.customGroups[ORIGIN + name] : name;
  return isBuiltIn(origin) && !isBuiltIn(name) ? origin : name;
}
/** 內建動作現在叫什麼 */
export const currentName = (data, builtIn) => (groupOf(data, builtIn) === HIDDEN &&
  exerciseNames(data).find((n) => n !== builtIn && originOf(data, n) === builtIn && groupOf(data, n) !== HIDDEN)) || builtIn;
export const bodyweightNames = (data) => new Set(exerciseNames(data).filter((n) => BODYWEIGHT.has(originOf(data, n))));

export function setGroup(data, name, group) {
  data.customGroups = Object.fromEntries([...Object.entries(data.customGroups).filter(([n]) => n !== name), [name, group]]);
}

/** 自己選的示範圖；空字串是自動 */
export const pictureChoice = (data, name) => (Object.hasOwn(data.customGroups, PICTURE + name) ? data.customGroups[PICTURE + name] : '');
export function setPicture(data, name, choice) {
  if (choice) setGroup(data, PICTURE + name, choice);
  else data.customGroups = Object.fromEntries(Object.entries(data.customGroups).filter(([n]) => n !== PICTURE + name));
}

/** 改回內建動作原本的名字可以；和其他動作同名就不行，避免兩個動作的紀錄混在一起 */
export const canRename = (data, from, to) => !exerciseNames(data).includes(to) ||
  (originOf(data, from) === to && groupOf(data, to) === HIDDEN && !data.sets.some((s) => s.ex === to) && !planned(data).includes(to));

/** 改名，以前的紀錄和菜單一起改 */
export function renameExercise(data, from, to, group) {
  const origin = originOf(data, from);
  const picture = pictureChoice(data, from);
  for (const x of [...data.sets, ...data.plans.flatMap((p) => p.items)]) if (x.ex === from) x.ex = to;
  data.customExercises = data.customExercises.filter((n) => n !== from && n !== to);
  if (!isBuiltIn(to)) data.customExercises.push(to);
  data.customGroups = Object.fromEntries(Object.entries(data.customGroups).filter(([n]) => n !== from && n !== ORIGIN + from && n !== PICTURE + from));
  if (isBuiltIn(from)) setGroup(data, from, HIDDEN);
  setGroup(data, to, group);
  if (isBuiltIn(origin) && !isBuiltIn(to)) setGroup(data, ORIGIN + to, origin);
  setPicture(data, to, picture);
}

/** 有紀錄、排在菜單裡的或內建的只是隱藏；沒有紀錄的自訂動作就直接刪掉 */
export const onlyHides = (data, name) => isBuiltIn(originOf(data, name)) || data.sets.some((s) => s.ex === name) || planned(data).includes(name);
export function removeExercise(data, name) {
  if (onlyHides(data, name)) return setGroup(data, name, HIDDEN);
  data.customExercises = data.customExercises.filter((n) => n !== name);
  data.customGroups = Object.fromEntries(Object.entries(data.customGroups).filter(([n]) => n !== name && n !== PICTURE + name));
}
