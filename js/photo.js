// 照片：縮小、存放、讀取。存在 IndexedDB（localStorage 放不下），不會離開這支手機。
const DB = 'aki-fitness-photos';
const STORE = 'photos';
// 拍了還沒記錄的照片；切去 AI 再回來時不會不見
export const PENDING = 'pending';
export const PENDING_CARDIO = 'pending-cardio';

/** 縮小並重新編碼：傳得快，也順便去掉照片裡的地點資訊 */
export async function shrink(file, maxSide = 1600, name = 'photo.jpg') {
  const url = URL.createObjectURL(file);
  try {
    const img = new Image();
    img.src = url;
    await img.decode();
    const scale = Math.min(1, maxSide / Math.max(img.naturalWidth, img.naturalHeight));
    const canvas = document.createElement('canvas');
    canvas.width = Math.round(img.naturalWidth * scale);
    canvas.height = Math.round(img.naturalHeight * scale);
    canvas.getContext('2d').drawImage(img, 0, 0, canvas.width, canvas.height);
    const blob = await new Promise((done) => { canvas.toBlob(done, 'image/jpeg', 0.85); });
    if (!blob) throw new Error('no image');
    return new File([blob], name, { type: 'image/jpeg' });
  } finally {
    URL.revokeObjectURL(url);
  }
}

async function run(mode, work) {
  const db = await new Promise((done, fail) => {
    const open = indexedDB.open(DB, 1);
    open.onupgradeneeded = () => open.result.createObjectStore(STORE);
    open.onsuccess = () => done(open.result);
    open.onerror = () => fail(open.error);
  });
  try {
    return await new Promise((done, fail) => {
      const tx = db.transaction(STORE, mode);
      const request = work(tx.objectStore(STORE));
      tx.oncomplete = () => done(request?.result);
      tx.onerror = tx.onabort = () => fail(tx.error);
    });
  } finally {
    db.close();
  }
}

export async function savePhoto(id, file) {
  const bytes = await file.arrayBuffer();
  await run('readwrite', (s) => s.put(bytes, id));
}
export async function getPhoto(id, name = 'inbody.jpg') {
  const bytes = await run('readonly', (s) => s.get(id));
  return bytes ? new File([bytes], name, { type: 'image/jpeg' }) : null;
}
export const deletePhoto = (id) => run('readwrite', (s) => s.delete(id));

/** 刪掉已經沒有紀錄在用的照片 */
export async function prunePhotos(keep) {
  const ids = await run('readonly', (s) => s.getAllKeys());
  await Promise.all(ids.filter((id) => !keep.has(id)).map(deletePhoto));
}
