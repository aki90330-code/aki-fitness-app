// 組間休息計時。只存結束時間點，所以鎖屏或重開 app 後剩餘時間仍然正確。
import { formatDuration, restView } from './lib.js';

const KEY = 'aki-fitness-rest';
const DEFAULT_SECONDS = 90;
const $ = (id) => document.getElementById(id);

let state = { seconds: DEFAULT_SECONDS, endAt: null, total: 0 };
let audio = null;
let wakeLock = null;
let ticker = null;
let rang = false;

function save() {
  try { localStorage.setItem(KEY, JSON.stringify(state)); } catch { /* 計時照跑，只是重開後不會接續 */ }
}

function restore() {
  try {
    const s = JSON.parse(localStorage.getItem(KEY));
    if (Number.isFinite(s?.seconds) && s.seconds >= 0) state.seconds = s.seconds;
    if (Number.isFinite(s?.endAt) && Number.isFinite(s?.total)) Object.assign(state, { endAt: s.endAt, total: s.total });
  } catch { /* 用預設值 */ }
}

/** iPhone 只允許在使用者點擊時啟用聲音 */
function unlockAudio() {
  const Context = window.AudioContext ?? window.webkitAudioContext;
  if (!Context) return;
  audio ??= new Context();
  if (audio.state !== 'running') audio.resume().catch(() => {});
}

function ring() {
  navigator.vibrate?.([300, 150, 300]);
  if (audio?.state !== 'running') return;
  [0, 0.3, 0.6].forEach((delay, i) => {
    const at = audio.currentTime + delay;
    const tone = audio.createOscillator();
    const gain = audio.createGain();
    tone.frequency.value = i === 2 ? 1175 : 880;
    gain.gain.setValueAtTime(0.0001, at);
    gain.gain.exponentialRampToValueAtTime(0.5, at + 0.02);
    gain.gain.exponentialRampToValueAtTime(0.0001, at + 0.22);
    tone.connect(gain).connect(audio.destination);
    tone.start(at);
    tone.stop(at + 0.24);
  });
}

/** 休息時讓螢幕保持亮著，鎖屏後網頁無法發出提示音 */
async function keepAwake(on) {
  try {
    if (on && !wakeLock && !document.hidden) {
      const lock = await navigator.wakeLock?.request('screen');
      if (!lock) return;
      if (restView(state, Date.now()).phase !== 'running') return void lock.release();
      wakeLock = lock;
      lock.addEventListener('release', () => { if (wakeLock === lock) wakeLock = null; });
    } else if (!on && wakeLock) {
      const lock = wakeLock;
      wakeLock = null;
      await lock.release();
    }
  } catch { /* 不支援或省電模式：計時不受影響 */ }
}

function render() {
  const view = restView(state, Date.now());
  const active = view.phase !== 'idle';
  const done = view.phase === 'done';
  $('rest').hidden = !active;
  document.body.classList.toggle('resting', active);
  if (!active) {
    clearInterval(ticker);
    ticker = null;
    state.endAt = null;
    save();
    keepAwake(false);
    return;
  }
  $('rest').classList.toggle('done', done);
  $('rest-label').textContent = done ? '休息結束' : '組間休息';
  $('rest-time').textContent = done ? `+${formatDuration(view.over)}` : formatDuration(view.left);
  $('rest-fill').style.width = `${view.ratio * 100}%`;
  $('rest-less').hidden = $('rest-more').hidden = done;
  $('rest-stop').textContent = done ? '關閉' : '跳過';
  if (done && !rang) {
    rang = true;
    // 離開期間早就結束的，回來時不再響
    if (view.over <= 2) ring();
    $('rest-status').textContent = '休息結束，可以開始下一組';
    keepAwake(false);
  }
}

function run() {
  rang = false;
  $('rest-status').textContent = '';
  save();
  render();
  ticker ??= setInterval(render, 250);
  keepAwake(true);
}

export function startRest() {
  if (!state.seconds) return;
  unlockAudio();
  state.total = state.seconds;
  state.endAt = Date.now() + state.seconds * 1000;
  run();
}

export function stopRest() {
  state.endAt = null;
  render();
}

function adjust(seconds) {
  if (state.endAt === null) return;
  state.endAt = Math.max(Date.now(), state.endAt + seconds * 1000);
  state.total = Math.max(1, state.total + seconds);
  save();
  render();
}

export function initRest() {
  restore();
  const select = $('rest-seconds');
  if (![...select.options].some((o) => Number(o.value) === state.seconds)) state.seconds = DEFAULT_SECONDS;
  select.value = String(state.seconds);
  select.addEventListener('change', () => {
    state.seconds = Number(select.value);
    save();
  });
  $('rest-less').addEventListener('click', () => adjust(-15));
  $('rest-more').addEventListener('click', () => adjust(15));
  $('rest-stop').addEventListener('click', stopRest);
  document.addEventListener('pointerdown', () => { if (state.endAt !== null) unlockAudio(); });
  document.addEventListener('visibilitychange', () => {
    if (document.hidden || state.endAt === null) return;
    render();
    if (restView(state, Date.now()).phase === 'running') keepAwake(true);
  });
  if (state.endAt !== null) run();
}
