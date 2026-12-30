// 火柴人和器械零件的畫法。座標系 240×200，y 向下；人在側面圖裡一律面向右邊。

export const LEN = { torso: 52, arm: 28, leg: 42 };
export const rad = (deg) => (deg * Math.PI) / 180;
export const mix = (a, b, t) => a + (b - a) * t;
export const between = (p, q, t) => [mix(p[0], q[0], t), mix(p[1], q[1], t)];
/** 從 p 往某角度走 len；0 度向右、90 度向上 */
export const polar = (p, deg, len) => [p[0] + len * Math.cos(rad(deg)), p[1] - len * Math.sin(rad(deg))];

/** 兩節等長的肢體：已知兩端求中間關節，side 決定往哪邊彎 */
export function joint(a, b, len, side) {
  const dx = b[0] - a[0];
  const dy = b[1] - a[1];
  const d = Math.min(Math.hypot(dx, dy) || 0.001, len * 2);
  const h = Math.sqrt(len * len - (d * d) / 4) * side;
  const size = Math.hypot(dx, dy) || 0.001;
  return [(a[0] + b[0]) / 2 - (dy / size) * h, (a[1] + b[1]) / 2 + (dx / size) * h];
}

export const n = (v) => Math.round(v * 10) / 10;
export const line = (points, cls, width) =>
  `<polyline class="${cls}" stroke-width="${width}" points="${points.map((p) => `${n(p[0])},${n(p[1])}`).join(' ')}"/>`;
export const pad = (a, b) => line([a, b], 'm-pad', 9);
export const frame = (...points) => line(points, 'm-frame', 5);
export const cable = (...points) => line(points, 'm-cable', 2);
export const grip = (p, r = 5) => `<circle class="m-grip" cx="${n(p[0])}" cy="${n(p[1])}" r="${r}"/>`;
export const roller = (p) => `<circle class="m-pad-fill" cx="${n(p[0])}" cy="${n(p[1])}" r="7"/>`;
export const FLOOR = line([[8, 191], [232, 191]], 'm-floor', 3);
/** 配重片：被選到的部分跟著上升 */
export const stack = (x, lift) => frame([x - 17, 188], [x - 17, 70], [x + 17, 70], [x + 17, 188]) +
  [0, 1, 2, 3, 4, 5].map((i) =>
    `<rect class="${i > 2 ? 'm-moving' : 'm-plate'}" x="${x - 13}" y="${n(180 - i * 8 - (i > 2 ? lift : 0))}" width="26" height="6.5"/>`).join('');

/** 側面的人。hot 是主要出力的部位，會用亮色 */
export function person({ hip, sh, hand, foot, knee, elbow, kneeSide = -1, elbowSide = 1, toe, hot = [] }) {
  const k = knee ?? joint(hip, foot, LEN.leg, kneeSide);
  const e = elbow ?? joint(sh, hand, LEN.arm, elbowSide);
  const up = [(sh[0] - hip[0]) / LEN.torso, (sh[1] - hip[1]) / LEN.torso];
  const cls = (part) => (hot.includes(part) ? 'm-hot' : 'm-body');
  const tip = toe ?? [foot[0] + 13, foot[1] + 3];
  return line([foot, tip], 'm-body', 8) + line([k, foot], cls('shin'), 11) + line([hip, k], cls('thigh'), 14) +
    line([hip, sh], cls('torso'), 17) + (hot.includes('hip') ? `<circle class="m-hot-fill" cx="${n(hip[0])}" cy="${n(hip[1])}" r="10"/>` : '') +
    `<circle class="m-head" cx="${n(sh[0] + up[0] * 20)}" cy="${n(sh[1] + up[1] * 20)}" r="11"/>` +
    line([sh, e], cls('arm'), 9) + line([e, hand], cls('forearm'), 8);
}
export const seated = (x, back = 94) => {
  const hip = [x, 140];
  return { hip, sh: polar(hip, back, LEN.torso), foot: [x + 42, 182] };
};
export const seat = (x, back = 94) => {
  const low = [x - 13, 143];
  return frame([x + 8, 152], [x + 8, 190]) + pad([x - 8, 152], [x + 24, 152]) + pad(low, polar(low, back, 62));
};
