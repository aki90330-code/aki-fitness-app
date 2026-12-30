// 固定式器械教學：每台的說明文字，以及用火柴人畫出來的動作。
// 場景是 t 的函式：t=0 是起始（放回），t=1 是出力到底；座標系 240×200，y 向下。

export const LEN = { torso: 52, arm: 28, leg: 42 };
const rad = (deg) => (deg * Math.PI) / 180;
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

const n = (v) => Math.round(v * 10) / 10;
export const line = (points, cls, width) =>
  `<polyline class="${cls}" stroke-width="${width}" points="${points.map((p) => `${n(p[0])},${n(p[1])}`).join(' ')}"/>`;
export const pad = (a, b) => line([a, b], 'm-pad', 9);
export const frame = (...points) => line(points, 'm-frame', 5);
export const cable = (...points) => line(points, 'm-cable', 2);
export const grip = (p, r = 5) => `<circle class="m-grip" cx="${n(p[0])}" cy="${n(p[1])}" r="${r}"/>`;
const roller = (p) => `<circle class="m-pad-fill" cx="${n(p[0])}" cy="${n(p[1])}" r="7"/>`;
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

/** 從上往下看：手臂張開或合起（蝴蝶機） */
function topView(deg, padY) {
  const half = (s) => {
    const sh = [120 + s * 22, 118];
    const at = (p, a, len) => [p[0] + s * len * Math.cos(rad(a)), p[1] - len * Math.sin(rad(a))];
    const e = at(sh, deg, 32);
    const h = at(e, deg + 14, 32);
    return { sh, e, h };
  };
  const sides = [half(-1), half(1)];
  return pad([98, padY], [142, padY]) +
    sides.map(({ h }) => frame([120, 30], [120 + (h[0] - 120) * 0.5, 34], h)).join('') +
    line([sides[0].sh, sides[1].sh], 'm-hot', 24) +
    sides.map(({ sh, e, h }) => line([sh, e, h], 'm-body', 10) + grip(h, 6)).join('') +
    '<circle class="m-head" cx="120" cy="116" r="13"/>';
}

/** 正面坐姿：大腿往外或往內 */
function frontView(deg, inside) {
  const legs = [-1, 1].map((s) => {
    const hip = [120 + s * 10, 126];
    const knee = [hip[0] + s * 44 * Math.sin(rad(deg)), hip[1] + 30 * Math.cos(rad(deg))];
    const padX = knee[0] + s * (inside ? -13 : 13);
    return line([knee, [knee[0], 183]], 'm-body', 11) + line([hip, knee], 'm-hot', 15) +
      line([[padX, knee[1] - 13], [padX, knee[1] + 9]], 'm-pad', 9);
  });
  return pad([120, 60], [120, 128]) + pad([98, 140], [142, 140]) + frame([120, 145], [120, 190]) +
    line([[120, 72], [120, 124]], 'm-body', 27) + legs.join('') +
    [-1, 1].map((s) => line([[120 + s * 15, 72], [120 + s * 27, 97], [120 + s * 25, 124]], 'm-body', 9) + grip([120 + s * 25, 124])).join('') +
    '<circle class="m-head" cx="120" cy="45" r="12"/>';
}

const SCENES = {
  legPress(t) {
    const hip = [88, 152];
    const sh = polar(hip, 146, LEN.torso);
    const foot = polar(hip, 45, mix(46, 82, t));
    const face = polar(foot, 45, 9);
    return FLOOR + frame([70, 190], [104, 172], [214, 62]) + frame([104, 172], [104, 190]) + frame([200, 76], [200, 190]) +
      pad([102, 164], polar([92, 166], 146, 78)) +
      person({ hip, sh, hand: [92, 164], foot, toe: polar(foot, 128, 13), hot: ['thigh'] }) +
      line([polar(face, 135, 26), polar(face, -45, 16)], 'm-moving-line', 8) + grip([92, 164]);
  },
  hackSquat(t) {
    const foot = [156, 178];
    const dir = 115;
    const hip = polar([134, 143], dir, mix(0, 38, t));
    const sh = polar(hip, dir, LEN.torso);
    const off = (p) => polar(p, dir + 90, 14);
    return FLOOR + frame([148, 190], [66, 14]) + line([[140, 187], [180, 180]], 'm-plate-line', 7) +
      line([off(hip), off(polar(sh, dir, 6))], 'm-moving-line', 9) +
      person({ hip, sh, hand: polar(sh, 20, 14), foot, hot: ['thigh'] }) + pad(polar(sh, dir, 9), polar(polar(sh, dir, 9), 25, 13));
  },
  smithSquat(t) {
    const foot = [116, 184];
    const hip = between([78, 150], [100, 105], t);
    const sh = [102, hip[1] - Math.sqrt(LEN.torso ** 2 - (102 - hip[0]) ** 2)];
    const bar = [96, sh[1] - 2];
    return FLOOR + frame([96, 190], [96, 14]) + frame([80, 190], [150, 190]) +
      person({ hip, sh, hand: [100, sh[1] + 4], foot, hot: ['thigh', 'hip'] }) +
      `<circle class="m-moving" cx="${bar[0]}" cy="${n(bar[1])}" r="15" fill-opacity=".55"/>` + grip(bar, 5);
  },
  legExtension(t) {
    const { hip, sh } = seated(80, 100);
    const knee = [122, 141];
    const foot = polar(knee, mix(-100, -6, t), 42);
    return FLOOR + stack(204, 40 * t) + seat(80, 100) + frame([122, 152], polar(knee, mix(-100, -6, t), 32)) +
      person({ hip, sh, knee, foot, toe: polar(foot, mix(-10, 70, t), 13), hand: [84, 150], hot: ['thigh'] }) +
      roller(polar(foot, mix(-10, 84, t), 11)) + grip([84, 150]);
  },
  legCurl(t) {
    const { hip, sh } = seated(80, 100);
    const knee = [122, 141];
    const a = mix(-8, -112, t);
    const foot = polar(knee, a, 42);
    return FLOOR + stack(204, 40 * t) + seat(80, 100) + frame([122, 152], polar(knee, a, 34)) +
      person({ hip, sh, knee, foot, toe: polar(foot, a + 80, 13), hand: [84, 150], hot: ['thigh'] }) +
      roller(polar(foot, a - 90, 12)) + pad([106, 127], [120, 127]) + grip([84, 150]);
  },
  hipThrust(t) {
    const sh = [66, 116];
    const hip = polar(sh, mix(-58, -4, t), LEN.torso);
    const foot = [154, 182];
    const top = [hip[0] + 4, hip[1] - 15];
    return FLOOR + frame([54, 190], [54, 132]) + pad([48, 128], [72, 134]) + frame([196, 190], [196, 150], top) + line([[140, 189], [182, 189]], 'm-plate-line', 6) +
      person({ hip, sh, hand: [hip[0] - 4, hip[1] - 14], elbowSide: -1, foot, hot: ['hip', 'thigh'] }) +
      line([[top[0] - 12, top[1]], [top[0] + 12, top[1]]], 'm-moving-line', 10) + `<circle class="m-moving" cx="196" cy="150" r="13"/>`;
  },
  abduction: (t) => FLOOR + frontView(mix(10, 52, t), false),
  adduction: (t) => FLOOR + frontView(mix(52, 10, t), true),
  calfRaise(t) {
    const toe = [124, 180];
    const foot = [109, mix(185, 167, t)];
    const hip = [109, foot[1] - 83.9];
    const sh = [109, hip[1] - 45];
    const y = sh[1] - 4;
    const hand = [142, sh[1] + 12];
    return FLOOR + stack(202, mix(0, 18, t)) + frame([185, 72], [185, 26]) + frame([185, y - 5], [112, y - 5]) + frame([142, y - 5], hand) +
      line([[120, 188], [146, 188]], 'm-plate-line', 11) + person({ hip, sh, foot, toe, hand, hot: ['shin'] }) + pad([98, y], [128, y]) + grip(hand);
  },
  chestPress(t) {
    const p = seated(82);
    const hand = between([102, 98], [131, 94], t);
    return FLOOR + stack(204, 34 * t) + frame([128, 34], [hand[0], hand[1] - 14], [hand[0], hand[1] + 12]) + frame([128, 34], [187, 34], [187, 70]) + seat(82) +
      person({ ...p, hand, hot: ['torso', 'arm'] }) + grip(hand);
  },
  shoulderPress(t) {
    const p = seated(90);
    const hand = between([106, 78], [95, 36], t);
    return FLOOR + stack(204, 34 * t) + frame([34, 190], [34, 76], [hand[0] + 6, hand[1]]) + seat(90) +
      person({ ...p, hand, hot: ['arm'] }) + grip(hand);
  },
  pecFly: (t) => topView(mix(-2, 72, t), 140),
  rearFly: (t) => topView(mix(72, -4, t), 97),
  latPulldown(t) {
    const p = seated(84, 98);
    const hand = between([96, 35], [101, 88], t);
    return FLOOR + stack(204, 44 * t) + frame([187, 70], [187, 12], [92, 12]) + cable([98, 12], hand) +
      frame([92, 152], [92, 190]) + pad([76, 152], [108, 152]) + person({ ...p, hand, hot: ['torso'] }) + frame([128, 190], [128, 128]) + pad([106, 127], [124, 127]) +
      line([[hand[0] - 10, hand[1] + 3], [hand[0], hand[1]], [hand[0] + 10, hand[1] + 3]], 'm-moving-line', 5);
  },
  seatedRow(t) {
    const hip = [66, 146];
    const sh = polar(hip, mix(88, 94, t), LEN.torso);
    const hand = between([120, 106], [87, 118], t);
    return FLOOR + stack(206, 38 * t) + cable([176, 118], hand) + frame([176, 190], [176, 112]) + frame([66, 160], [66, 190]) + pad([46, 159], [92, 159]) +
      person({ hip, sh, hand, foot: [142, 160], toe: [148, 147], hot: ['torso'] }) + line([[150, 142], [142, 172]], 'm-plate-line', 6) + grip(hand);
  },
  assistedPullUp(t) {
    const hand = [112, 26];
    const sh = [106, mix(80, 48, t)];
    const hip = [104, sh[1] + 50];
    const knee = [108, hip[1] + 40];
    const foot = [68, knee[1] + 2];
    return FLOOR + frame([160, 190], [160, 26], [104, 26]) + frame([160, knee[1] + 12], [84, knee[1] + 12]) +
      line([[82, knee[1] + 12], [122, knee[1] + 12]], 'm-moving-line', 9) +
      person({ hip, sh, hand, knee, foot, toe: [60, foot[1] - 9], hot: ['torso', 'arm'] }) + grip(hand);
  },
  tricepPushdown(t) {
    const hip = [84, 106];
    const sh = polar(hip, 84, LEN.torso);
    const elbow = [87, 81];
    const hand = polar(elbow, mix(42, -70, t), LEN.arm);
    return FLOOR + stack(204, 40 * t) + frame([187, 70], [187, 12], [112, 12]) + cable([118, 12], hand) +
      person({ hip, sh, elbow, hand, foot: [86, 184], hot: ['arm'] }) + grip(hand);
  },
  abCrunch(t) {
    const hip = [88, 140];
    const a = mix(98, 48, t);
    const sh = polar(hip, a, LEN.torso);
    const hand = polar(sh, a - 38, 25);
    return FLOOR + stack(204, 34 * t) + frame([75, 190], [75, 143]) + pad([80, 152], [112, 152]) + pad([75, 143], [71, 112]) + frame([62, 104], polar(sh, a + 90, 10), polar(hand, a, 6)) +
      person({ hip, sh, hand, foot: [128, 180], hot: ['torso'], elbowSide: 1 }) + roller([139, 170]) + grip(hand);
  },
  backExtension(t) {
    const foot = [56, 172];
    const hip = polar(foot, 48, 83.9);
    const sh = polar(hip, mix(-48, 46, t), LEN.torso);
    const side = polar(sh, mix(-48, 46, t) - 90, 10);
    return FLOOR + frame([40, 190], [126, 190]) + frame([110, 190], [110, 134]) + pad(polar(polar(foot, 48, 48), -42, 14), polar(polar(foot, 48, 74), -42, 14)) + line([[46, 184], [72, 186]], 'm-plate-line', 6) +
      person({ hip, sh, foot, toe: [68, 180], hand: between(side, hip, 0.35), hot: ['torso', 'hip'] }) + roller([45, 163]);
  },
};

/** 出力 → 停 → 慢慢放回 → 停；回傳動作位置與目前階段 */
const PHASES = [['out', 1300], ['hold', 400], ['back', 2300], ['rest', 400]];
export const CYCLE = PHASES.reduce((sum, [, ms]) => sum + ms, 0);
export function motionAt(ms) {
  let left = ((ms % CYCLE) + CYCLE) % CYCLE;
  for (const [phase, length] of PHASES) {
    if (left < length) {
      const ease = (1 - Math.cos((Math.PI * left) / length)) / 2;
      return { phase, t: { out: ease, hold: 1, back: 1 - ease, rest: 0 }[phase] };
    }
    left -= length;
  }
  return { phase: 'rest', t: 0 };
}

export const drawMachine = (machine, t) => SCENES[machine.scene](t);

/** 每台都適用 */
export const GENERAL_CARE = [
  '第一次先用最輕的重量試 10 下，順了再加。',
  '重量插銷要插到底，手和衣角離配重片遠一點。',
  '出現刺痛、頭暈或胸悶就停下來，不要硬撐。',
];

// ex 是記錄時用的動作名稱；out／back 是動畫旁的口令
export const MACHINES = [
  { id: 'leg-press', name: '腿推機', ex: '腿推', group: '腿和臀', scene: 'legPress', look: '斜躺，腳踩大踏板往上推', works: '大腿前側、臀部', out: '腳跟出力，推出去', back: '膝蓋彎，慢慢放回',
    setup: ['椅背調到下背和臀部都能貼滿。', '雙腳與肩同寬，踩在踏板中間。'],
    steps: ['先把踏板推起一點，再打開兩側的安全卡榫。', '慢慢彎膝蓋，到大腿和小腿約 90 度。', '用腳跟和前腳掌一起推，膝蓋快伸直就停。', '做完把安全卡榫扣回去才放鬆。'],
    care: ['膝蓋不要完全打直鎖死。', '放太深會讓臀部離開椅墊、下背拱起，碰到就縮小幅度。', '膝蓋朝腳尖方向，不要往內夾。'] },
  { id: 'hack-squat', name: '哈克深蹲機', ex: '哈克深蹲', group: '腿和臀', scene: 'hackSquat', look: '背靠斜板站著，肩膀頂墊子往下蹲', works: '大腿前側、臀部', out: '踩穩，站起來', back: '背貼墊，慢慢蹲下',
    setup: ['肩膀頂好肩墊，整個背貼住背墊。', '腳與肩同寬，踩在踏板中間偏前。'],
    steps: ['站直，把安全把手轉開。', '慢慢往下蹲，到自己控制得住的深度。', '整個腳掌踩穩推起來，膝蓋不鎖死。', '做完站直，把安全把手轉回去。'],
    care: ['先確認安全擋的位置，萬一站不起來才有地方放。', '腳跟不要離開踏板。', '膝蓋朝腳尖方向，膝蓋會痛就蹲淺一點。'] },
  { id: 'smith', name: '史密斯機', ex: '史密斯深蹲', group: '腿和臀', scene: 'smithSquat', look: '槓子固定在兩根直軌道上', works: '以深蹲為例：大腿、臀部', out: '踩穩，站起來', back: '屁股往後坐，慢慢蹲',
    setup: ['槓子高度調到肩膀下方一點。', '兩側安全擋調到比蹲到底再低一點點。'],
    steps: ['槓子放在上背的肌肉上，不要壓在脖子。', '腳站在槓子正下方稍微前面。', '站直後轉動手腕，把掛鉤轉開。', '往下蹲再站起來；做完轉回掛鉤，確認兩邊都掛好。'],
    care: ['開始前先練習一次怎麼把槓子掛回去。', '每台槓子本身的重量不同，先看機器標示再加槓片。', '軌道是固定的，姿勢卡卡的就調整腳的位置，不要硬做。'] },
  { id: 'leg-extension', name: '腿伸展機', ex: '腿伸展', group: '腿和臀', scene: 'legExtension', look: '坐著，滾輪壓在小腿前面往上踢', works: '大腿前側', out: '小腿往上伸直', back: '慢慢放下',
    setup: ['膝蓋對齊機器側邊的轉軸。', '滾輪調到腳踝上方，不要壓在腳背。', '背貼椅背，手握兩側把手。'],
    steps: ['小腿往上抬到接近伸直。', '在上面停一下，感覺大腿前側用力。', '用 2 到 3 秒慢慢放下，配重片不要碰撞。'],
    care: ['不要用甩的，也不要用力踢到鎖死。', '臀部離開椅子代表太重。', '膝蓋受過傷或會痛，先問過醫師或治療師。'] },
  { id: 'leg-curl', name: '腿後勾機', ex: '腿後勾', group: '腿和臀', scene: 'legCurl', look: '滾輪在腳踝後面，往下、往後勾', works: '大腿後側', out: '腳跟往後勾', back: '慢慢伸直回去',
    setup: ['膝蓋對齊機器側邊的轉軸。', '滾輪放在腳踝後方上面一點。', '坐姿的要把大腿上方的墊子壓好；趴姿的膝蓋要露出墊子外。'],
    steps: ['腳跟往臀部方向勾。', '勾到底停一下。', '用 2 到 3 秒慢慢回去，不要整個放掉。'],
    care: ['臀部不要離開墊子，下背不要拱起來。', '大腿後側容易抽筋，抽筋就停下來伸展。', '重量從輕的開始，這裡通常比前側弱。'] },
  { id: 'hip-thrust', name: '臀推機', ex: '臀推', group: '腿和臀', scene: 'hipThrust', look: '上背靠墊，用臀部把墊子或帶子往上頂', works: '臀部、大腿後側', out: '夾臀，往上頂', back: '慢慢放下',
    setup: ['上背（肩胛骨下緣）靠在墊子邊緣。', '墊子或帶子放在骨盆前面，不要壓在肚子。', '腳踩到頂起來時小腿約垂直地面。'],
    steps: ['腳跟踩穩，臀部往上頂到身體呈一直線。', '在上面夾緊停 1 秒。', '慢慢放下，臀部不要完全放鬆落地。'],
    care: ['頂到水平就好，不要腰往後仰。', '下巴微收，眼睛看前方。', '感覺都在腰，就降重量並收緊肚子。'] },
  { id: 'hip-abduction', name: '髖外展機', ex: '髖外展', group: '腿和臀', scene: 'abduction', look: '坐著，墊子在膝蓋外側，往外打開', works: '臀部側邊', out: '膝蓋往外打開', back: '慢慢合起來',
    setup: ['坐到底，背貼椅背。', '墊子靠在膝蓋外側，起始位置兩腿靠近。'],
    steps: ['用臀部側邊的力量把膝蓋往外推。', '開到最大停一下。', '慢慢合起來，配重片不要碰撞。'],
    care: ['不要靠身體前後晃動借力。', '髖關節有夾到或刺痛感，就縮小打開的角度。'] },
  { id: 'hip-adduction', name: '髖內收機', ex: '髖內收', group: '腿和臀', scene: 'adduction', look: '坐著，墊子在膝蓋內側，往內夾', works: '大腿內側', out: '膝蓋往內夾', back: '慢慢打開',
    setup: ['坐到底，背貼椅背。', '用側邊的把手調整張開的角度，大腿內側有一點緊就好。'],
    steps: ['大腿往內夾到墊子靠近。', '夾住停一下。', '慢慢打開回到起點。'],
    care: ['一開始角度不要開太大，大腿內側容易拉傷。', '回去的時候不要被重量彈開。'] },
  { id: 'calf-raise', name: '提踵機', ex: '提踵', group: '腿和臀', scene: 'calfRaise', look: '面向機器站，肩膀頂墊子，前腳掌踩在台階上', works: '小腿', out: '踮腳到最高', back: '腳跟慢慢往下',
    setup: ['面向機器站進肩墊下面，雙手握住前面的把手。', '肩墊高度調到腳跟放低時，墊子仍壓在肩膀上。', '前腳掌踩在踏板邊緣，腳跟懸空。'],
    steps: ['踮起腳尖到最高，停 1 秒。', '慢慢放下，腳跟降到比踏板低一點。', '膝蓋保持微彎，全程不要彈。'],
    care: ['踏板要踩穩，鞋底濕滑先擦乾。', '跑步後小腿或阿基里斯腱在痛，這天先跳過。'] },
  { id: 'chest-press', name: '坐姿胸推機', ex: '坐姿胸推', group: '胸、肩、手臂', scene: 'chestPress', look: '坐著，把手在胸前往前推', works: '胸、肩膀前側、手臂後側', out: '往前推出去', back: '慢慢收回胸前',
    setup: ['調座椅高度，讓把手對齊胸口中間。', '背貼椅背，腳踩穩地面。'],
    steps: ['肩膀往後、往下收好，胸口挺起。', '往前推到手肘快伸直。', '慢慢收回到胸口兩側，配重片不要碰撞。'],
    care: ['手肘比肩膀低一點，不要抬到跟肩膀一樣高。', '肩膀不要往前聳。', '有腳踏板的機型，先用腳踩出把手再握。'] },
  { id: 'shoulder-press', name: '肩推機', ex: '器械肩推', group: '胸、肩、手臂', scene: 'shoulderPress', look: '坐著，把手在肩膀旁往上推', works: '肩膀、手臂後側', out: '往上推', back: '慢慢放回肩旁',
    setup: ['調座椅高度，讓把手大約在肩膀到耳朵的高度。', '背貼椅背，肚子收緊。'],
    steps: ['手肘在把手正下方，稍微朝前。', '往上推到手肘快伸直。', '慢慢放回，到把手接近肩膀的高度。'],
    care: ['腰不要往後拱，拱起來代表太重。', '肩膀不要聳到耳朵旁。', '肩膀前面會夾痛，就把放下的幅度縮小。'] },
  { id: 'pec-fly', name: '蝴蝶機（夾胸）', ex: '蝴蝶機夾胸', group: '胸、肩、手臂', scene: 'pecFly', look: '背靠墊子，手臂像抱大樹往前合（圖是從上往下看）', works: '胸', out: '往前合起來', back: '慢慢打開',
    setup: ['調座椅高度，讓手和胸口差不多高。', '起始位置不要拉到身體後面太多。'],
    steps: ['手肘微彎，角度固定不變。', '像抱大樹一樣把手合到胸前，停一下。', '慢慢打開，到胸口有一點伸展就停。'],
    care: ['不要開到手肘在身體後面很遠，肩膀容易受傷。', '用胸口的力量，不要用手腕硬扳。'] },
  { id: 'triceps', name: '繩索三頭下壓', ex: '三頭下壓', group: '胸、肩、手臂', scene: 'tricepPushdown', look: '站著，把上方的繩索或短槓往下壓', works: '手臂後側', out: '往下壓到伸直', back: '慢慢回到胸前',
    setup: ['滑輪調到比頭高的位置。', '站近一點，身體微微前傾。'],
    steps: ['手肘夾在身體兩側，固定不動。', '往下壓到手臂伸直，停一下。', '慢慢回到前臂比水平高一點。'],
    care: ['手肘往外飄或身體往下壓，代表太重。', '手腕保持直的，不要往後折。'] },
  { id: 'lat-pulldown', name: '滑輪下拉機', ex: '滑輪下拉', group: '背', scene: 'latPulldown', look: '坐著，把上方的長槓往下拉', works: '背部兩側、手臂前側', out: '往下拉到上胸', back: '慢慢放回上面',
    setup: ['大腿墊調到剛好壓住大腿。', '雙手比肩膀寬一點握住槓子，再坐下。'],
    steps: ['胸口挺起，身體微微後仰。', '先把肩膀往下沉，再用手肘帶著往下拉。', '拉到鎖骨下方，停一下，再慢慢放回。'],
    care: ['拉到胸前，不要拉到脖子後面。', '不要大力往後躺來借力。', '做完站起來把槓子送回去，不要直接放手。'] },
  { id: 'seated-row', name: '坐姿划船機', ex: '坐姿划船', group: '背', scene: 'seatedRow', look: '坐著，把前方的把手往肚子拉', works: '中背、背部兩側、手臂前側', out: '往肚子拉', back: '慢慢伸直手臂',
    setup: ['腳踩穩踏板，膝蓋微彎。', '有胸墊的機型，調到手臂伸直剛好握到把手。'],
    steps: ['背打直坐正。', '手肘往後拉，把手靠近肚臍上方。', '夾住肩胛骨停一下，再慢慢伸直手臂。'],
    care: ['身體不要前後大幅搖晃。', '伸直時下背不要駝。', '拿把手時用腿往前靠，不要彎腰硬拉。'] },
  { id: 'assisted-pullup', name: '輔助引體向上機', ex: '輔助引體向上', group: '背', scene: 'assistedPullUp', look: '跪在會上下移動的墊子上拉單槓', works: '背部兩側、手臂前側', out: '胸口往上拉', back: '慢慢往下降',
    setup: ['這台的重量是幫忙的力量：重量越重，做起來越輕鬆。', '第一次選自己體重的一半左右，或更重。'],
    steps: ['先握好把手，再一腳一腳跪上墊子。', '肩膀往下沉，把胸口往上帶。', '下巴接近把手，再慢慢下降到手臂伸直。'],
    care: ['下來時手先握緊，一腳踩回踏階，再換另一腳。', '膝蓋不要突然離開墊子，墊子會彈上來。'],
    note: '記錄的重量是輔助重量，數字變小才是進步。' },
  { id: 'rear-fly', name: '反向飛鳥機', ex: '反向飛鳥', group: '背', scene: 'rearFly', look: '面向墊子，手臂往兩側打開（圖是從上往下看）', works: '肩膀後側、上背', out: '往兩側打開', back: '慢慢回到前面',
    setup: ['胸口貼著墊子坐。', '調座椅高度，讓手和肩膀差不多高。'],
    steps: ['手肘微彎，角度固定。', '往兩側打開到和身體同一平面，停一下。', '慢慢回到前面。'],
    care: ['肩膀不要聳起來。', '這裡的肌肉比較小，重量輕一點，不要用甩的。'] },
  { id: 'ab-crunch', name: '腹部捲腹機', ex: '器械捲腹', group: '核心', scene: 'abCrunch', look: '坐著握住頭旁的把手，身體往前捲', works: '腹部', out: '肚子用力，往前捲', back: '慢慢回正',
    setup: ['調座椅高度，讓轉軸大約在肚子旁邊。', '腳勾好或踩穩。'],
    steps: ['把肋骨往骨盆方向捲。', '捲到肚子最緊，停一下。', '慢慢回正，不要整個放鬆。'],
    care: ['用肚子捲，不要用手把把手往下拉。', '下背會痛或有椎間盤問題，先不要用這台。'] },
  { id: 'back-extension', name: '背部伸展椅', ex: '背部伸展', group: '核心', scene: 'backExtension', look: '斜趴，腳跟卡住，上半身往下再抬起', works: '下背、臀部、大腿後側', out: '抬到一直線', back: '慢慢往下彎',
    setup: ['墊子上緣調到骨盆下面，讓髖部可以彎。', '腳跟卡好，腳掌踩穩。'],
    steps: ['雙手抱胸，背打直。', '從髖部往下彎，到大腿後側有點緊。', '用臀部的力量抬起來，到身體呈一直線就停。'],
    care: ['不要抬超過一直線，腰不要往後仰。', '徒手做得穩再考慮加重量。', '頭暈就停一下再慢慢下來。'],
    note: '沒有加重量時，重量填 0 就好。' },
];
export const machineFor = (ex) => MACHINES.find((m) => m.ex === ex);

export const machineQuestion = () => `這是我在健身房拍的器械，我不知道怎麼用。請用繁體中文告訴我：
1. 這是什麼器械？練哪裡？
2. 座椅和重量怎麼調？
3. 動作步驟和呼吸
4. 要注意什麼、常見錯誤

如果是下面其中一種，請在第一行寫出清單上的名稱；看不清楚或不確定，請直接說不確定：
${MACHINES.map((m) => m.name).join('、')}`;
