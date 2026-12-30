// 雲端同步的資料格式：把整份紀錄拆成一筆一筆，只傳有變動的。手機和伺服器共用。
import { emptyData, parseBackup } from './lib.js';

const KINDS = { set: 'sets', run: 'runs', cardio: 'cardio', weight: 'weights', plan: 'plans' };
const idOf = (kind, x) => (kind === 'weight' || kind === 'plan' ? x.date : x.id); // 體重、菜單一天一筆
export const keyOf = (c) => `${c.kind}:${c.id}`;

/** 照片只留在手機，不上傳 */
const strip = ({ photo, ...x }) => x;

/** 整份紀錄 → Map('種類:編號' → { kind, id, value }) */
export function toRecords(data) {
  const all = Object.entries(KINDS).flatMap(([kind, list]) => data[list].map((x) => ({ kind, id: idOf(kind, x), value: strip(x) })));
  for (const name of data.customExercises) all.push({ kind: 'custom', id: name, value: true });
  for (const [name, group] of Object.entries(data.customGroups)) all.push({ kind: 'group', id: name, value: group });
  return new Map(all.map((r) => [keyOf(r), r]));
}

/** 內容的指紋，用來判斷有沒有改過；不是加密用途 */
export function fingerprint(value) {
  const text = JSON.stringify(value);
  let a = 0xdeadbeef;
  let b = 0x41c6ce57;
  for (let i = 0; i < text.length; i++) {
    const c = text.charCodeAt(i);
    a = Math.imul(a ^ c, 2654435761);
    b = Math.imul(b ^ c, 1597334677);
  }
  a = Math.imul(a ^ (a >>> 16), 2246822507) ^ Math.imul(b ^ (b >>> 13), 3266489909);
  b = Math.imul(b ^ (b >>> 16), 2246822507) ^ Math.imul(a ^ (a >>> 13), 3266489909);
  return (4294967296 * (2097151 & b) + (a >>> 0)).toString(36);
}

/** base 是上次同步後每筆的指紋；回傳要上傳的變動，value 是 null 代表刪除 */
export function localChanges(records, base) {
  const changes = [...records.values()].filter((r) => base[keyOf(r)] !== fingerprint(r.value));
  for (const key of Object.keys(base)) {
    if (records.has(key)) continue;
    const cut = key.indexOf(':');
    changes.push({ kind: key.slice(0, cut), id: key.slice(cut + 1), value: null });
  }
  return changes;
}

/** 套用一批變動，回傳新的整份紀錄；內容有問題就丟錯，不會只套一半 */
export function applyChanges(data, changes) {
  const lists = Object.fromEntries(Object.entries(KINDS).map(([kind, list]) => [kind, new Map(data[list].map((x) => [idOf(kind, x), x]))]));
  const custom = new Set(data.customExercises);
  const groups = new Map(Object.entries(data.customGroups));
  for (const { kind, id, value } of changes) {
    if (kind === 'custom') value === null ? custom.delete(id) : custom.add(id);
    else if (kind === 'group') value === null ? groups.delete(id) : groups.set(id, value);
    else if (!Object.hasOwn(KINDS, kind)) throw new Error('不認得的資料種類');
    else if (value === null) lists[kind].delete(id);
    else {
      if (idOf(kind, value) !== id) throw new Error('資料編號不一致');
      const photo = lists[kind].get(id)?.photo;
      lists[kind].set(id, photo ? { ...value, photo } : value);
    }
  }
  return parseBackup(JSON.stringify({
    ...data,
    ...Object.fromEntries(Object.entries(KINDS).map(([kind, list]) => [list, [...lists[kind].values()]])),
    customExercises: [...custom],
    customGroups: Object.fromEntries(groups),
  }));
}

/** 伺服器收到的變動要先檢查 */
export function checkChanges(changes) {
  if (!Array.isArray(changes)) throw new Error('格式不對');
  for (const c of changes) {
    if (!c || typeof c.id !== 'string' || !c.id || c.id.length > 64 || c.value === undefined) throw new Error('格式不對');
    if (![...Object.keys(KINDS), 'custom', 'group'].includes(c.kind)) throw new Error('不認得的資料種類');
  }
  const result = applyChanges(emptyData(), changes);
  const kept = toRecords(result);
  for (const c of changes) if (c.value !== null && !kept.has(keyOf(c))) throw new Error('內容不對');
}
