// 重訓頁的示範圖：器械沿用 machines.js 的動畫，這裡補上啞鈴、徒手和其他動作。
// 槓鈴動作不在這裡，重訓頁會畫出要掛的槓片。
import { FLOOR, LEN, MACHINES, between, cable, drawMachine, frame, grip, joint, line, mix, pad, person, polar, seat, seated, stack } from './machines.js';
import { BAR_LIFTS, homeGroup, originOf, pictureChoice } from './exercises.js';

const circle = (p, r, cls = 'm-moving') => `<circle class="${cls}" cx="${Math.round(p[0] * 10) / 10}" cy="${Math.round(p[1] * 10) / 10}" r="${r}"/>`;
/** 啞鈴：從側面看是一根短桿加兩端，從一端看是圓的 */
const dumbbell = (p, deg) => line([polar(p, deg, 11), polar(p, deg + 180, 11)], 'm-moving-line', 4) +
  [0, 180].map((d) => { const end = polar(p, deg + d, 11); return line([polar(end, deg + 90, 5), polar(end, deg - 90, 5)], 'm-moving-line', 7); }).join('');
const dumbbellEnd = (p) => circle(p, 9) + grip(p, 3);
const standing = (x, lean = 88, hipY = 102) => {
  const hip = [x, hipY];
  return { hip, sh: polar(hip, lean, LEN.torso), foot: [x - 2, 184] };
};
const bar = (p) => circle(p, 5, 'm-plate');

/** 正面站著，手臂往兩側抬 */
function frontRaise(deg) {
  const arms = [-1, 1].map((s) => {
    const sh = [120 + s * 18, 72];
    const at = (p, a, len) => [p[0] + s * len * Math.cos((a * Math.PI) / 180), p[1] - len * Math.sin((a * Math.PI) / 180)];
    const e = at(sh, deg, LEN.arm);
    const h = at(e, deg + 6, LEN.arm);
    return line([sh, e], 'm-hot', 10) + line([e, h], 'm-body', 8) + dumbbell(h, 90 + s * deg);
  }).join('');
  return [-1, 1].map((s) => line([[120 + s * 8, 116], [120 + s * 12, 184], [120 + s * 19, 186]], 'm-body', 12)).join('') +
    line([[120, 78], [120, 112]], 'm-body', 28) + arms + '<circle class="m-head" cx="120" cy="45" r="12"/>';
}

const lying = { hip: [140, 131], sh: [88, 131], foot: [178, 184], toe: [191, 187], kneeSide: -1 };
const bench = pad([58, 144], [152, 144]) + frame([74, 150], [74, 190]) + frame([138, 150], [138, 190]);

const MOVES = [
  { ex: '保加利亞分腿蹲', works: '大腿、臀部', out: '前腳踩穩，站起來', back: '慢慢往下蹲', draw(t) {
    const hip = between([98, 140], [114, 106], t);
    const sh = polar(hip, mix(76, 84, t), LEN.torso);
    const rear = [54, 148];
    const hand = [sh[0] + 4, sh[1] + 53];
    return FLOOR + pad([34, 158], [74, 158]) + frame([40, 164], [40, 190]) + frame([68, 164], [68, 190]) +
      line([hip, joint(hip, rear, LEN.leg, -1), rear], 'm-body', 11) +
      person({ hip, sh, hand, foot: [140, 184], hot: ['thigh', 'hip'] }) + dumbbell(hand, 0);
  } },
  { ex: '酒杯深蹲', group: '腿', like: /酒杯|高腳杯/, works: '大腿、臀部', out: '踩穩，站起來', back: '屁股往後坐，慢慢蹲', draw(t) {
    const hip = between([80, 150], [102, 105], t);
    const sh = polar(hip, mix(66, 87, t), LEN.torso);
    const hand = [sh[0] + 21, sh[1] + 15];
    return FLOOR + person({ hip, sh, hand, foot: [112, 184], hot: ['thigh', 'hip'] }) + dumbbell(hand, 90);
  } },
  { ex: '啞鈴臥推', works: '胸、手臂後側', out: '往上推', back: '慢慢放到胸口兩側', draw(t) {
    const hand = between([102, 106], [91, 77], t);
    return FLOOR + bench + person({ ...lying, hand, elbowSide: 1, hot: ['torso', 'arm'] }) + dumbbellEnd(hand);
  } },
  { ex: '啞鈴飛鳥', works: '胸', out: '像抱大樹，往上合起來', back: '手肘微彎，慢慢打開', draw(t) {
    // 躺在椅子上，從頭的方向看過去
    const deg = mix(2, 74, t);
    const arms = [-1, 1].map((s) => {
      const sh = [120 + s * 21, 126];
      const at = (p, a, len) => [p[0] + s * len * Math.cos((a * Math.PI) / 180), p[1] - len * Math.sin((a * Math.PI) / 180)];
      const e = at(sh, deg - 8, 30);
      const h = at(e, deg + 22, 30);
      return line([sh, e, h], 'm-body', 9) + dumbbellEnd(h);
    }).join('');
    return FLOOR + frame([120, 152], [120, 190]) + frame([100, 190], [140, 190]) + pad([92, 147], [148, 147]) +
      line([[104, 130], [136, 130]], 'm-hot', 24) + arms + '<circle class="m-head" cx="120" cy="127" r="13"/>';
  } },
  { ex: '伏地挺身', works: '胸、手臂後側、核心', out: '推起來', back: '身體打直，慢慢下去', draw(t) {
    const foot = [38, 178];
    const a = mix(6, 19, t);
    const hip = polar(foot, a, 83.9);
    const hand = [166, 185];
    return FLOOR + person({ hip, sh: polar(hip, a, LEN.torso), knee: polar(foot, a, 42), foot, toe: [43, 188], hand, elbowSide: 1, hot: ['torso', 'arm'] });
  } },
  { ex: '雙槓撐體', works: '胸、手臂後側', out: '撐起來', back: '身體微前傾，慢慢下去', draw(t) {
    const hand = [112, 96];
    const sh = between([122, 78], [112, 43], t);
    const hip = polar(sh, mix(-108, -96, t), LEN.torso);
    return FLOOR + person({ hip, sh, hand, foot: [hip[0] - 36, hip[1] + 42], toe: [hip[0] - 46, hip[1] + 48], hot: ['torso', 'arm'] }) +
      frame([112, 190], [112, 101]) + frame([92, 190], [132, 190]) + bar(hand);
  } },
  { ex: '斜上胸推機', group: '胸', like: /(上斜|斜上).*推/, works: '上胸、肩膀前側', out: '往斜上方推', back: '慢慢收回胸前', draw(t) {
    const p = seated(80, 116);
    const hand = between([88, 86], [107, 55], t);
    return FLOOR + frame([204, 190], [204, 92]) + line([[204, 92], [hand[0] + 14, hand[1] - 6], hand], 'm-frame', 6) + circle(between([204, 92], hand, 0.42), 16) +
      seat(80, 116) + person({ ...p, hand, hot: ['torso', 'arm'] }) + grip(hand);
  } },
  { ex: '引體向上', works: '背、手臂前側', out: '胸口往上帶', back: '慢慢下來', draw(t) {
    const hand = [118, 20];
    const sh = between([112, 74], [98, 47], t);
    const hip = polar(sh, mix(-92, -84, t), LEN.torso);
    return FLOOR + frame([188, 190], [188, 12], [118, 12]) +
      person({ hip, sh, hand, foot: [hip[0] - 32, hip[1] + 52], toe: [hip[0] - 43, hip[1] + 58], hot: ['torso', 'arm'] }) + bar(hand);
  } },
  { ex: '啞鈴划船', works: '背、手臂前側', out: '手肘往後拉', back: '慢慢放下去', draw(t) {
    const hip = [84, 108];
    const sh = polar(hip, 12, LEN.torso);
    const hand = between([133, 150], [106, 116], t);
    return FLOOR + pad([146, 152], [208, 152]) + frame([156, 158], [156, 190]) + frame([200, 158], [200, 190]) +
      line([sh, joint(sh, [164, 145], LEN.arm, 1), [164, 145]], 'm-body', 8) +
      person({ hip, sh, hand, foot: [78, 184], hot: ['torso'] }) + dumbbell(hand, 0);
  } },
  { ex: 'T 槓划船', group: '背', like: /T\s*[槓杠桿].*划船/i, works: '背、手臂前側', out: '手肘往後拉，夾背', back: '慢慢放下去', draw(t) {
    const hip = [74, 112];
    const sh = polar(hip, 34, LEN.torso);
    const hand = between([124, 137], [112, 119], t);
    const pivot = [12, 186];
    const reach = Math.atan2(pivot[1] - hand[1], hand[0] - pivot[0]) * (180 / Math.PI);
    const end = polar(hand, reach, 60);
    return FLOOR + line([[62, 188], [106, 188]], 'm-plate-line', 6) + line([pivot, polar(end, reach, 12)], 'm-frame', 5) +
      person({ hip, sh, hand, foot: [80, 182], hot: ['torso'] }) + circle(end, 16) + grip(hand);
  } },
  { ex: '啞鈴肩推', works: '肩膀、手臂後側', out: '往上推', back: '慢慢放回肩旁', draw(t) {
    const p = seated(96);
    const hand = between([110, 80], [97, 35], t);
    return FLOOR + seat(96) + person({ ...p, hand, hot: ['arm'] }) + dumbbellEnd(hand);
  } },
  { ex: '站姿肩推機', group: '肩', like: /站姿.*肩推/, works: '肩膀、手臂後側', out: '往上推', back: '慢慢放回肩旁', draw(t) {
    const p = standing(96, 90, 107);
    const hand = between([116, 50], [103, 8], t);
    return FLOOR + frame([200, 190], [200, 62]) + line([[200, 62], hand], 'm-frame', 6) + circle(between([200, 62], hand, 0.4), 15) +
      person({ ...p, hand, hot: ['arm'] }) + grip(hand);
  } },
  { ex: '側平舉', works: '肩膀側面', out: '往兩側抬到肩膀高', back: '慢慢放下', draw: (t) => FLOOR + frontRaise(mix(-80, -2, t)) },
  { ex: '臉拉', works: '肩膀後側、上背', out: '往臉的兩側拉', back: '慢慢伸直', draw(t) {
    const p = standing(76, 90);
    const hand = between([129, 42], [100, 38], t);
    return FLOOR + stack(206, 34 * t) + frame([189, 70], [189, 40]) + cable([186, 44], hand) +
      person({ ...p, hand, elbowSide: mix(0.6, 0.3, t), hot: ['arm'] }) + grip(hand);
  } },
  { ex: '啞鈴彎舉', works: '手臂前側', out: '手肘不動，往上彎', back: '慢慢放下', draw(t) {
    const p = standing(112);
    const elbow = polar(p.sh, -88, LEN.arm);
    const hand = polar(elbow, mix(-78, 62, t), LEN.arm);
    return FLOOR + person({ ...p, elbow, hand, hot: ['arm'] }) + dumbbellEnd(hand);
  } },
  { ex: '捲腹', works: '腹部', out: '肩膀捲離地面', back: '慢慢躺回去', draw(t) {
    const hip = [128, 174];
    const a = mix(178, 148, t);
    const sh = polar(hip, a, LEN.torso);
    return FLOOR + line([[34, 187], [206, 187]], 'm-pad', 6) +
      person({ hip, sh, hand: polar(sh, a - 48, 21), elbowSide: 1, foot: [182, 178], hot: ['torso'] });
  } },
  { ex: '懸垂舉腿', works: '腹部', out: '用肚子把腿抬高', back: '慢慢放下，不要晃', draw(t) {
    const hand = [104, 14];
    const hip = [102, 118];
    const a = mix(-94, 0, t);
    const foot = polar(hip, a, mix(60, 82, t));
    return FLOOR + frame([48, 190], [48, 8], [104, 8]) +
      person({ hip, sh: [104, 66], hand, foot, toe: polar(foot, a + 90, 11), hot: ['torso'] }) + bar(hand);
  } },
  { ex: '健腹輪', works: '腹部', out: '收緊肚子，拉回來', back: '慢慢往前推', draw(t) {
    const knee = [62, 178];
    const hip = polar(knee, mix(35, 70, t), LEN.leg);
    const sh = polar(hip, mix(4, 20, t), LEN.torso);
    const hand = [mix(196, 138, t), 177];
    return FLOOR + line([[24, 187], [80, 187]], 'm-pad', 6) + circle(hand, 12) +
      person({ hip, sh, knee, foot: [28, 178], toe: [20, 182], hand, hot: ['torso'] }) + grip(hand, 4);
  } },
];

/** 所有示範圖，依部位排 */
export const PICTURES = [
  ...MACHINES.map((m) => ({ ex: m.ex, group: homeGroup(m.ex), works: m.works, out: m.out, back: m.back, like: m.ex === '三頭下壓' ? /(滑輪|繩索|纜繩).*三頭/ : undefined, draw: (t) => drawMachine(m, t) })),
  ...MOVES.map((m) => ({ ...m, group: m.group ?? homeGroup(m.ex) })),
];
export const NO_PICTURE = '不顯示';

/** 這個動作要顯示哪張圖；槓鈴動作顯示槓片，所以沒有 */
export function pictureFor(data, name) {
  const origin = originOf(data, name);
  if (BAR_LIFTS.has(origin)) return null;
  const choice = pictureChoice(data, name);
  if (choice === NO_PICTURE) return null;
  return PICTURES.find((p) => p.ex === choice) ?? PICTURES.find((p) => p.ex === origin) ?? PICTURES.find((p) => p.like?.test(name)) ?? null;
}
