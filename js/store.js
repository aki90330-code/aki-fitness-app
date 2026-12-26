// 資料只存在這台裝置的 localStorage。
import { emptyData, parseBackup } from './lib.js';

const KEY = 'aki-fitness';

/** 每次修改前都重新讀取，避免兩個分頁互相覆蓋 */
export function load() {
  const raw = localStorage.getItem(KEY);
  if (raw === null) return emptyData();
  try {
    return parseBackup(raw);
  } catch {
    // 丟出錯誤而不是回傳空資料，避免下一次存檔把原本的紀錄蓋掉
    throw new Error('手機上的紀錄內容有損壞，原資料已保留、沒有覆蓋');
  }
}

export function update(change) {
  const data = load();
  const result = change(data) ?? data;
  localStorage.setItem(KEY, JSON.stringify(result));
  return result;
}

export function onExternalChange(fn) {
  addEventListener('storage', (e) => { if (e.key === KEY || e.key === null) fn(); });
}

export const newId = () =>
  globalThis.crypto?.randomUUID?.() ?? `${Date.now().toString(36)}-${Math.random().toString(36).slice(2)}`;
