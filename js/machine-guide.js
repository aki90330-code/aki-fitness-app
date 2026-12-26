// 拍器械 → 對照圖示選出是哪一台 → 看動畫與說明。照片只留在記憶體，關掉就沒了。
import { GENERAL_CARE, MACHINES, drawMachine, machineFor, machineQuestion, motionAt } from './machines.js';

const $ = (id) => document.getElementById(id);
const MAX_SIDE = 1600;
const BREATH = { out: '吐氣', hold: '停一下', back: '吸氣，放慢', rest: '準備下一下' };

let linked = null; // 目前選的動作有沒有對應的器械
let photo = null;
let photoUrl = null;
let useMachine = () => {};
let stopMotion = () => {};

const svg = (m, t, label) =>
  `<svg class="motion" viewBox="0 0 240 200" ${label ? `role="img" aria-label="${label}"` : 'aria-hidden="true"'}>${drawMachine(m, t)}</svg>`;
const list = (tag, items) => `<${tag}>${items.map((i) => `<li>${i}</li>`).join('')}</${tag}>`;

function open() {
  if (!$('machine-dialog').open) $('machine-dialog').showModal();
  $('machine-dialog').scrollTop = 0;
  $('machine-title').focus({ preventScroll: true });
}

function setPhoto(file) {
  if (photoUrl) URL.revokeObjectURL(photoUrl);
  photo = file;
  photoUrl = file ? URL.createObjectURL(file) : null;
  $('machine-photo').hidden = !file;
  if (file) $('machine-img').src = photoUrl;
  else $('machine-img').removeAttribute('src');
}

function showPicker() {
  stopMotion();
  $('machine-title').textContent = photo ? '這是哪一台？' : '器械教學';
  $('machine-hint').textContent = photo
    ? '找姿勢最像的圖點進去。這裡不會自動辨認照片，認不出來可以傳給 Claude。'
    : '點一台看動畫、步驟和注意事項。';
  $('machine-shoot').textContent = photo ? '重拍一張' : '拍照對照';
  $('machine-pick').hidden = false;
  $('machine-guide').hidden = $('machine-back').hidden = true;
  if (!$('machine-list').childElementCount) {
    $('machine-list').innerHTML = [...new Set(MACHINES.map((m) => m.group))].map((group) =>
      `<h3>${group}</h3><div class="machines">${MACHINES.filter((m) => m.group === group).map((m) =>
        `<button type="button" data-machine="${m.id}">${svg(m, 0.45)}<span>${m.name}</span></button>`).join('')}</div>`).join('');
  }
  open();
}

function play(m) {
  const stage = $('machine-guide').querySelector('.motion');
  const button = $('motion-toggle');
  let at = 0;
  let last = null;
  let frame = 0;
  let shown = '';
  const draw = () => {
    const { phase, t } = motionAt(at);
    stage.innerHTML = drawMachine(m, t);
    if (phase === shown) return;
    shown = phase;
    $('motion-cue').textContent = { out: m.out, hold: '停住', back: m.back, rest: '回到起點' }[phase];
    $('motion-breath').textContent = BREATH[phase];
  };
  const tick = (now) => {
    at += last === null ? 0 : Math.min(now - last, 100);
    last = now;
    draw();
    frame = requestAnimationFrame(tick);
  };
  const set = (on) => {
    cancelAnimationFrame(frame);
    frame = 0;
    last = null;
    if (on) frame = requestAnimationFrame(tick);
    button.textContent = on ? '暫停' : '播放';
  };
  button.addEventListener('click', () => set(!frame));
  stopMotion = () => set(false);
  draw();
  set(!matchMedia('(prefers-reduced-motion: reduce)').matches);
}

function showGuide(m) {
  stopMotion();
  $('machine-title').textContent = m.name;
  $('machine-guide').innerHTML = `<p class="soft">${m.look}</p>
    <figure class="stage">${svg(m, 0, `${m.name}動作示範：${m.out}，再${m.back}`)}
      <figcaption><div aria-hidden="true"><b id="motion-cue"></b><span id="motion-breath"></span></div><button type="button" id="motion-toggle"></button></figcaption></figure>
    <p class="works"><b>練到：</b>${m.works}</p>
    ${m.note ? `<p><b>${m.note}</b></p>` : ''}
    <h3>先調整</h3>${list('ul', m.setup)}
    <h3>怎麼做</h3>${list('ol', m.steps)}
    <div class="care"><h3>注意</h3>${list('ul', [...m.care, ...GENERAL_CARE])}</div>
    <p class="soft works">每家機型不太一樣，以機器上貼的圖示為準；不確定就問現場教練。</p>
    <button type="button" id="machine-use" class="go">用「${m.ex}」記錄</button>`;
  $('machine-pick').hidden = true;
  $('machine-guide').hidden = $('machine-back').hidden = false;
  $('machine-use').addEventListener('click', () => {
    $('machine-dialog').close();
    useMachine(m.ex);
  });
  open();
  play(m);
}

/** 縮小並重新編碼：傳得快，也順便去掉照片裡的地點資訊 */
async function shrink(file) {
  const url = URL.createObjectURL(file);
  try {
    const img = new Image();
    img.src = url;
    await img.decode();
    const scale = Math.min(1, MAX_SIDE / Math.max(img.naturalWidth, img.naturalHeight));
    const canvas = document.createElement('canvas');
    canvas.width = Math.round(img.naturalWidth * scale);
    canvas.height = Math.round(img.naturalHeight * scale);
    canvas.getContext('2d').drawImage(img, 0, 0, canvas.width, canvas.height);
    const blob = await new Promise((done) => { canvas.toBlob(done, 'image/jpeg', 0.85); });
    if (!blob) throw new Error('no image');
    return new File([blob], 'machine.jpg', { type: 'image/jpeg' });
  } finally {
    URL.revokeObjectURL(url);
  }
}

async function takePhoto(e) {
  const file = e.target.files[0];
  e.target.value = '';
  if (!file) return;
  $('machine-status').textContent = '';
  try {
    setPhoto(await shrink(file));
    const canSend = Boolean(navigator.canShare?.({ files: [photo] }));
    $('machine-ask').hidden = !canSend;
    $('machine-copy').hidden = canSend; // 分享過、或分享不了才需要
    showPicker();
  } catch {
    setPhoto(null);
    showPicker();
    $('machine-hint').textContent = '這張照片讀不到，請重拍，或直接從下面的圖示找。';
  }
}

async function askClaude() {
  $('machine-status').textContent = '';
  try {
    await navigator.share({ files: [photo], text: machineQuestion() });
    $('machine-status').textContent = '如果 Claude 只收到照片，按「複製要問的文字」再貼過去。知道名稱後，回來點下面的圖看動畫。';
  } catch (err) {
    if (err.name === 'AbortError') return;
    $('machine-status').textContent = '分享選單打不開。請按「複製要問的文字」，到 Claude 貼上，再用 Claude 的相機拍這台器械。';
  }
  $('machine-copy').hidden = false;
}

async function copyQuestion() {
  try {
    await navigator.clipboard.writeText(machineQuestion());
    $('machine-status').textContent = '已複製。到 Claude 貼上，並附上器械的照片。';
  } catch {
    $('machine-status').textContent = '沒辦法自動複製。請直接問 Claude：「這是什麼健身器械？怎麼用？」並附上照片。';
  }
}

/** 選到有教學的動作時才出現連結，直接通往那一台 */
export function showMachineLink(ex) {
  linked = machineFor(ex) ?? null;
  $('machine-open').hidden = !linked;
  if (linked) $('machine-open').textContent = `看「${linked.ex}」怎麼用`;
}

export function initMachines({ onUse }) {
  useMachine = onUse;
  const shoot = () => $('machine-file').click();
  $('machine-camera').addEventListener('click', shoot);
  $('machine-shoot').addEventListener('click', shoot);
  $('machine-file').addEventListener('change', takePhoto);
  $('machine-file').addEventListener('cancel', showPicker); // 沒拍就直接看圖示清單
  $('machine-open').addEventListener('click', () => showGuide(linked));
  $('machine-back').addEventListener('click', showPicker);
  $('machine-list').addEventListener('click', (e) => {
    const id = e.target.closest('[data-machine]')?.dataset.machine;
    if (id) showGuide(MACHINES.find((m) => m.id === id));
  });
  $('machine-ask').addEventListener('click', askClaude);
  $('machine-copy').addEventListener('click', copyQuestion);
  $('machine-close').addEventListener('click', () => $('machine-dialog').close());
  $('machine-dialog').addEventListener('click', (e) => { if (e.target === e.currentTarget) e.target.close(); });
  $('machine-dialog').addEventListener('close', () => { stopMotion(); setPhoto(null); });
}
