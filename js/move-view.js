// 重訓頁上的示範圖：選到動作時播兩次就停，點一下再播，不會一直動。
import { CYCLE, motionAt } from './machines.js';

const $ = (id) => document.getElementById(id);
const TIMES = 2;
const STILL = 0.45; // 停下來時的姿勢，看得出動作方向

let move = null;
let frame = 0;

function pose(t, cue, action) {
  $('move-svg').innerHTML = move.draw(t);
  if ($('move-cue').textContent !== cue) $('move-cue').textContent = cue;
  if ($('move-play').textContent !== action) $('move-play').textContent = action;
}

function stop() {
  cancelAnimationFrame(frame);
  frame = 0;
  if (move) pose(STILL, move.out, '看動作');
}

function play() {
  let at = 0;
  let last = null;
  const draw = () => {
    const { phase, t } = motionAt(at);
    pose(t, { out: move.out, hold: '停住', back: move.back, rest: '回到起點' }[phase], '停止');
  };
  const tick = (now) => {
    at += last === null ? 0 : Math.min(now - last, 100);
    last = now;
    if (at >= CYCLE * TIMES) return stop();
    draw();
    frame = requestAnimationFrame(tick);
  };
  draw();
  frame = requestAnimationFrame(tick);
}

/** 沒有圖就整塊收起來 */
export function showMove(next) {
  const same = next === move;
  $('move').hidden = !next;
  if (same) return;
  stop();
  move = next;
  if (!move) return;
  $('move-works').textContent = `練到：${move.works}`;
  stop();
  if (!matchMedia('(prefers-reduced-motion: reduce)').matches) play();
}

export function initMoveView() {
  $('move').addEventListener('click', () => (frame ? stop() : play()));
}
