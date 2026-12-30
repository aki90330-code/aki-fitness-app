// 找器械：部位 → 動作 → 站、坐、趴等不同機型 → 看動畫與說明。拍了照就擺在旁邊對照。
// 照片只留在記憶體，關掉就沒了。
import { FAMILIES, GENERAL_CARE, MACHINES, drawMachine, familyFor, machineFor, machineQuestion, machinesIn, motionAt } from './machines.js';
import { shrink } from './photo.js';

const $ = (id) => document.getElementById(id);
const BREATH = { out: '吐氣', hold: '停一下', back: '吸氣，放慢', rest: '準備下一下' };

let linked = null; // 目前選的動作有沒有對應的器械
let swap = null; // 同類的其他機型
let goBack = () => {};
let photo = null;
let photoUrl = null;
let useMachine = () => {};
let nameOf = (m) => m.ex; // 記錄時用的動作名稱，可能被使用者改過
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

function setBack(text, action) {
  $('machine-back').textContent = text;
  $('machine-back').hidden = false;
  goBack = action;
}

function showList(title, hint, html) {
  stopMotion();
  $('machine-title').textContent = title;
  $('machine-hint').textContent = hint;
  $('machine-shoot').textContent = photo ? '重拍一張' : '拍照對照';
  $('machine-list').innerHTML = html;
  $('machine-pick').hidden = false;
  $('machine-guide').hidden = true;
}

/** 第一層：依部位列出動作 */
function showPicker() {
  const card = (f) => {
    const [first] = machinesIn(f);
    return `<button type="button" data-family="${FAMILIES.indexOf(f)}">${svg(first, 0.45)}<span>${f.name}<small>${f.ids.length > 1 ? `${f.ids.length} 種` : first.kind}</small></span></button>`;
  };
  showList(photo ? '這是練什麼動作？' : '找器械', photo
    ? '先找姿勢最像的動作，再選是哪一種機器。這裡不會自動辨認照片，認不出來可以傳給 AI。'
    : '先選動作，再選站、坐、趴等不同的機器。',
  [...new Set(FAMILIES.map((f) => f.group))].map((group) =>
    `<h3>${group}</h3><div class="machines">${FAMILIES.filter((f) => f.group === group).map(card).join('')}</div>`).join(''));
  $('machine-back').hidden = true;
  open();
}

/** 第二層：同一個動作的不同機器 */
function showFamily(family) {
  showList(`${family.name}：選你用的機器`, '機器不同，重量不能直接比，所以每一種分開記錄。',
    `<div class="machines kinds">${machinesIn(family).map((m) =>
      `<button type="button" data-machine="${m.id}">${svg(m, 0.45)}<span><b>${m.kind}</b><small>${m.name}</small></span></button>`).join('')}</div>`);
  setBack('‹ 看所有動作', showPicker);
  open();
}

const openFamily = (family) => (family.ids.length > 1 ? showFamily(family) : showGuide(machinesIn(family)[0]));

const siblings = (m) => (m.family.ids.length < 2 ? '' :
  `<div class="siblings"><b>不是這台？換成</b><div>${machinesIn(m.family).filter((x) => x !== m).map((x) =>
    `<button type="button" data-sibling="${x.id}">${x.kind}</button>`).join('')}</div></div>`);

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
    ${siblings(m)}
    <h3>先調整</h3>${list('ul', m.setup)}
    <h3>怎麼做</h3>${list('ol', m.steps)}
    <div class="care"><h3>注意</h3>${list('ul', [...m.care, ...GENERAL_CARE])}</div>
    <p class="soft works">每家機型不太一樣，以機器上貼的圖示為準；不確定就問現場教練。</p>
    <button type="button" id="machine-use" class="go"></button>`;
  $('machine-use').textContent = `用「${nameOf(m)}」記錄`;
  $('machine-pick').hidden = true;
  $('machine-guide').hidden = false;
  const many = m.family.ids.length > 1;
  setBack(many ? `‹ ${m.family.name}有 ${m.family.ids.length} 種` : '‹ 看所有動作', many ? () => showFamily(m.family) : showPicker);
  $('machine-use').addEventListener('click', () => {
    $('machine-dialog').close();
    useMachine(m);
  });
  open();
  play(m);
}

async function takePhoto(e) {
  const file = e.target.files[0];
  e.target.value = '';
  if (!file) return;
  $('machine-status').textContent = '';
  try {
    setPhoto(await shrink(file, 1600, 'machine.jpg'));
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

async function askAI() {
  $('machine-status').textContent = '';
  try {
    await navigator.share({ files: [photo], text: machineQuestion() });
    $('machine-status').textContent = '如果 AI 只收到照片，按「複製要問的文字」再貼過去。知道名稱後，回來點下面的圖看動畫。';
  } catch (err) {
    if (err.name === 'AbortError') return;
    $('machine-status').textContent = '分享選單打不開。請按「複製要問的文字」，到 AI 貼上，並附上器械的照片。';
  }
  $('machine-copy').hidden = false;
}

async function copyQuestion() {
  try {
    await navigator.clipboard.writeText(machineQuestion());
    $('machine-status').textContent = '已複製。到 AI 貼上，並附上器械的照片。';
  } catch {
    $('machine-status').textContent = '沒辦法自動複製。請直接問 AI：「這是什麼健身器械？怎麼用？」並附上照片。';
  }
}

/** 重訓頁的連結：這台怎麼用、同類還有哪些機器。ex 是對應的內建動作或示範圖，沒有就不顯示 */
export function showMachineLink(ex, name) {
  linked = machineFor(ex) ?? null;
  $('machine-open').hidden = !linked;
  if (linked) $('machine-open').textContent = `看「${name}」怎麼用`;
  const family = familyFor(ex);
  const others = family ? machinesIn(family).filter((m) => m !== linked) : [];
  swap = others.length ? family : null;
  $('machine-swap').hidden = !swap;
  if (swap) $('machine-swap').textContent = `${linked ? '換別種機器' : '改用機器'}（${others.slice(0, 2).map((m) => m.kind).join('、')}${others.length > 2 ? `等 ${others.length} 種` : ''}）`;
}

export function initMachines({ onUse, nameOf: current }) {
  useMachine = onUse;
  nameOf = current;
  const shoot = () => $('machine-file').click();
  $('machine-camera').addEventListener('click', shoot);
  $('machine-shoot').addEventListener('click', shoot);
  $('machine-file').addEventListener('change', takePhoto);
  $('machine-file').addEventListener('cancel', showPicker); // 沒拍就直接看圖示清單
  $('machine-open').addEventListener('click', () => showGuide(linked));
  $('machine-swap').addEventListener('click', () => openFamily(swap));
  $('machine-back').addEventListener('click', () => goBack());
  $('machine-guide').addEventListener('click', (e) => {
    const id = e.target.closest('[data-sibling]')?.dataset.sibling;
    if (id) showGuide(MACHINES.find((m) => m.id === id));
  });
  $('machine-list').addEventListener('click', (e) => {
    const family = e.target.closest('[data-family]')?.dataset.family;
    if (family) return openFamily(FAMILIES[family]);
    const id = e.target.closest('[data-machine]')?.dataset.machine;
    if (id) showGuide(MACHINES.find((m) => m.id === id));
  });
  $('machine-ask').addEventListener('click', askAI);
  $('machine-copy').addEventListener('click', copyQuestion);
  $('machine-close').addEventListener('click', () => $('machine-dialog').close());
  $('machine-dialog').addEventListener('click', (e) => { if (e.target === e.currentTarget) e.target.close(); });
  $('machine-dialog').addEventListener('close', () => { stopMotion(); setPhoto(null); });
}
