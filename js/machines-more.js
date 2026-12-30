// 同一個動作的其他機型：趴姿、站姿、滑輪、史密斯等。欄位和 machines.js 相同。
import { FLOOR, LEN, between, cable, frame, grip, joint, line, mix, n, pad, person, polar, rad, roller, seat, seated, stack } from './figure.js';

const disc = (p, r, clear) => `<circle class="m-moving" cx="${n(p[0])}" cy="${n(p[1])}" r="${r}"${clear ? ' fill-opacity=".55"' : ''}/>`;
const head = (x, y, r = 12) => `<circle class="m-head" cx="${n(x)}" cy="${n(y)}" r="${r}"/>`;
/** 上方滑輪架，x 是滑輪的位置 */
const highPulley = (x) => frame([187, 70], [187, 12], [x - 6, 12]);
const vBar = (p) => line([[p[0] - 5, p[1] + 7], p, [p[0] + 5, p[1] + 7]], 'm-moving-line', 4);
/** 側面站姿：支撐腿 */
const leg = (hip, foot) => line([hip, joint(hip, foot, LEN.leg, -1), foot, [foot[0] + 13, foot[1] + 3]], 'm-body', 11);

/** 正面站姿或坐姿的身體，手臂另外畫 */
const frontBody = (x, hot) => line([[x, 78], [x, 112]], hot ? 'm-hot' : 'm-body', 28) + head(x, 45);
const frontLeg = (x, s) => line([[x + s * 8, 116], [x + s * 12, 184], [x + s * 19, 186]], 'm-body', 12);
const side = (p, s, deg, len) => [p[0] + s * len * Math.cos(rad(deg)), p[1] - len * Math.sin(rad(deg))];

const lying = { hip: [140, 131], sh: [88, 131], foot: [178, 184], toe: [191, 187], kneeSide: -1 };
const bench = pad([58, 144], [152, 144]) + frame([74, 150], [74, 190]) + frame([138, 150], [138, 190]);
const stool = (x) => pad([x - 16, 152], [x + 18, 152]) + frame([x, 158], [x, 190]);

export const MORE_SCENES = {
  legPressSeated(t) {
    const foot = [mix(118, 142, t), 128];
    const { hip, sh } = seated(62, 104);
    return FLOOR + stack(212, 32 * t) + frame([70, 176], [194, 176]) + frame([foot[0] + 9, 176], [foot[0] + 9, 140]) + seat(62, 104) +
      person({ hip, sh, foot, toe: [foot[0] + 3, 115], hand: [68, 150], hot: ['thigh', 'hip'] }) +
      line([[foot[0] + 11, 104], [foot[0] + 11, 146]], 'm-moving-line', 8) + grip([68, 150]);
  },
  legCurlProne(t) {
    const hip = [96, 112];
    const knee = [138, 116];
    const a = mix(-3, 104, t);
    const foot = polar(knee, a, LEN.leg);
    return FLOOR + stack(213, 40 * t) + frame([50, 134], [50, 190]) + frame([126, 134], [126, 190]) + frame([138, 130], polar(knee, a, 30)) +
      pad([34, 130], [90, 125]) + pad([90, 125], [132, 131]) +
      person({ hip, sh: [44, 114], knee, foot, toe: polar(foot, a - 62, 13), hand: [62, 154], elbowSide: 1, hot: ['thigh'] }) +
      roller(polar(foot, a + 90, 12)) + grip([62, 154]);
  },
  legCurlStanding(t) {
    const hip = [100, 102];
    const sh = polar(hip, 78, LEN.torso);
    const knee = [102, 144];
    const a = mix(-94, -192, t);
    const foot = polar(knee, a, LEN.leg - 4);
    return FLOOR + stack(206, 38 * t) + frame([134, 190], [134, 78], [142, 78]) + pad([124, 74], [120, 98]) + pad([119, 116], [119, 142]) + frame([134, 128], [122, 128]) +
      leg(hip, [110, 184]) + frame(knee, polar(knee, a, 30)) +
      person({ hip, sh, knee, foot, toe: polar(foot, a + 84, 13), hand: [142, 78], hot: ['thigh'] }) + roller(polar(foot, a - 90, 12)) + grip([142, 78]);
  },
  calfSeated(t) {
    const foot = [114, mix(184, 168, t)];
    const knee = [118, foot[1] - 42];
    const hip = [77, 140];
    const y = knee[1] - 13;
    return FLOOR + stool(74) + frame([178, 190], [178, y + 2]) + frame([178, y], [122, y]) + frame([132, y], [126, y - 26]) + line([[126, 188], [150, 188]], 'm-plate-line', 11) +
      person({ hip, sh: [80, 88], knee, foot, toe: [128, 180], hand: [126, y - 26], hot: ['shin'] }) + pad([106, y], [130, y]) + disc([158, y], 14) + grip([126, y - 26]);
  },
  calfPress(t) {
    const hip = [88, 152];
    const sh = polar(hip, 146, LEN.torso);
    const foot = polar(hip, 45, 78);
    const toe = polar(foot, mix(150, 88, t), 15);
    const face = polar(toe, 45, 6);
    return FLOOR + frame([70, 190], [104, 172], [214, 62]) + frame([104, 172], [104, 190]) + frame([200, 76], [200, 190]) +
      pad([102, 164], polar([92, 166], 146, 78)) + person({ hip, sh, hand: [92, 164], foot, toe, hot: ['shin'] }) +
      line([polar(face, 135, 14), polar(face, -45, 30)], 'm-moving-line', 8) + grip([92, 164]);
  },
  kickbackMachine(t) {
    const hip = [104, 100];
    const sh = polar(hip, 66, LEN.torso);
    const foot = between([116, 158], [46, 152], t);
    const lean = mix(-60, -150, t);
    return FLOOR + stack(206, 36 * t) + frame([152, 190], [152, 60], [160, 60]) + pad([137, 62], [129, 98]) + frame([152, 84], [138, 84]) +
      leg(hip, [106, 184]) + frame(hip, polar(foot, 180, 9)) +
      person({ hip, sh, foot, toe: polar(foot, lean + 40, 13), hand: [158, 74], hot: ['hip', 'thigh'] }) +
      line([polar(polar(foot, 180, 10), 80, 9), polar(polar(foot, 180, 8), -80, 15)], 'm-moving-line', 7) + grip([158, 74]);
  },
  kickbackCable(t) {
    const hip = [104, 102];
    const sh = polar(hip, 72, LEN.torso);
    const a = mix(-84, -132, t);
    const foot = polar(hip, a, 81);
    return FLOOR + stack(206, 30 * t) + frame([189, 84], [164, 84]) + cable([188, 180], foot) + leg(hip, [108, 184]) +
      person({ hip, sh, knee: polar(hip, a, LEN.leg), foot, toe: polar(foot, a + 80, 13), hand: [166, 80], hot: ['hip', 'thigh'] }) +
      line([polar(foot, a + 90, 5), polar(foot, a - 90, 5)], 'm-moving-line', 7) + grip([166, 84]);
  },
  abductionCable(t) {
    const x = 104;
    const hip = [x - 8, 116];
    const foot = side(hip, -1, mix(-88, -52, t), 68);
    return FLOOR + stack(212, 30 * t) + frame([195, 100], [166, 100]) + cable([194, 182], foot) + frontLeg(x, 1) + line([hip, foot], 'm-hot', 13) +
      line([foot, [foot[0] - 7, foot[1] + 3]], 'm-body', 8) + frontBody(x) + line([[x + 17, 72], [x + 34, 96], [166, 100]], 'm-body', 9) + line([[x - 17, 72], [x - 31, 95], [x - 15, 112]], 'm-body', 9) + grip([166, 100]);
  },
  inclinePress(t) {
    const p = seated(80, 116);
    const hand = between([88, 86], [107, 55], t);
    return FLOOR + frame([204, 190], [204, 92]) + line([[204, 92], [hand[0] + 14, hand[1] - 6], hand], 'm-frame', 6) + disc(between([204, 92], hand, 0.42), 16) +
      seat(80, 116) + person({ ...p, hand, hot: ['torso', 'arm'] }) + grip(hand);
  },
  declinePress(t) {
    const p = seated(80, 100);
    const hand = between([97, 108], [119, 114], t);
    return FLOOR + frame([204, 190], [204, 62]) + line([[204, 62], [hand[0] + 14, hand[1] - 10], hand], 'm-frame', 6) + disc(between([204, 62], hand, 0.42), 16) +
      seat(80, 100) + person({ ...p, hand, hot: ['torso', 'arm'] }) + grip(hand);
  },
  lyingPress(t) {
    const hand = between([102, 106], [92, 77], t);
    return FLOOR + frame([24, 190], [24, 92]) + line([[24, 92], hand], 'm-frame', 6) + disc(between([24, 92], hand, 0.3), 15) + bench +
      person({ ...lying, hand, elbowSide: 1, hot: ['torso', 'arm'] }) + grip(hand);
  },
  smithBench(t) {
    const hand = [95, mix(112, 77, t)];
    return FLOOR + frame([95, 190], [95, 14]) + bench + person({ ...lying, hand, elbowSide: 1, hot: ['torso', 'arm'] }) + disc(hand, 18, true) + grip(hand);
  },
  cableFly(t) {
    const arms = [-1, 1].map((s) => {
      const sh = [120 + s * 18, 74];
      const hand = between([120 + s * 70, 84], [120 + s * 5, 116], t);
      return cable([120 + s * 100, 26], hand) + frame([120 + s * 104, 190], [120 + s * 104, 20]) + line([sh, joint(sh, hand, 28, -s), hand], 'm-body', 9) + grip(hand);
    }).join('');
    return FLOOR + frontLeg(120, -1) + frontLeg(120, 1) + frontBody(120, true) + arms;
  },
  assistedDip(t) {
    const hand = [114, 98];
    const sh = between([121, 78], [114, 43], t);
    const hip = [sh[0] - 7, sh[1] + 51];
    const knee = [hip[0] + 4, hip[1] + 40];
    return FLOOR + frame([172, 190], [172, 98], [112, 98]) + frame([172, knee[1] + 12], [100, knee[1] + 12]) + line([[88, knee[1] + 12], [128, knee[1] + 12]], 'm-moving-line', 9) +
      person({ hip, sh, hand, knee, foot: [knee[0] - 40, knee[1] + 2], toe: [knee[0] - 48, knee[1] - 7], hot: ['torso', 'arm'] }) + grip(hand);
  },
  closePulldown(t) {
    const p = seated(84, 102);
    const hand = between([102, 38], [104, 92], t);
    return FLOOR + stack(204, 44 * t) + highPulley(106) + cable([106, 12], hand) + stool(90) +
      person({ ...p, hand, hot: ['torso'] }) + frame([128, 190], [128, 128]) + pad([106, 127], [124, 127]) + vBar(hand);
  },
  leverPulldown(t) {
    const p = seated(84, 96);
    const hand = between([100, 37], [101, 86], t);
    return FLOOR + frame([206, 190], [206, 40]) + line([[206, 40], [hand[0] + 16, hand[1] - 12], hand], 'm-frame', 6) + disc(between([206, 40], hand, 0.35), 16) + stool(90) +
      person({ ...p, hand, hot: ['torso'] }) + frame([128, 190], [128, 128]) + pad([106, 127], [124, 127]) + grip(hand);
  },
  straightArm(t) {
    const hip = [82, 104];
    const sh = polar(hip, 72, LEN.torso);
    const hand = polar(sh, mix(26, -84, t), 54);
    return FLOOR + stack(204, 40 * t) + highPulley(164) + cable([164, 12], hand) +
      person({ hip, sh, hand, foot: [86, 184], elbowSide: 1, hot: ['torso'] }) + line([[hand[0] - 7, hand[1]], [hand[0] + 7, hand[1]]], 'm-moving-line', 5);
  },
  rowChest(t) {
    const hip = [74, 140];
    const hand = between([130, 98], [94, 110], t);
    return FLOOR + stack(206, 36 * t) + frame([189, 70], [189, 34], [150, 34]) + line([[150, 34], [hand[0] + 6, hand[1] - 14], hand], 'm-frame', 5) + stool(74) + frame([112, 190], [112, 122], [100, 122]) +
      pad([97, 98], [97, 130]) + person({ hip, sh: [77, 88], hand, foot: [122, 182], hot: ['torso'] }) + grip(hand);
  },
  tbarStanding(t) {
    const hip = [74, 112];
    const sh = polar(hip, 34, LEN.torso);
    const hand = between([124, 137], [112, 119], t);
    const pivot = [12, 186];
    const reach = Math.atan2(pivot[1] - hand[1], hand[0] - pivot[0]) / rad(1);
    const end = polar(hand, reach, 60);
    return FLOOR + line([[62, 188], [106, 188]], 'm-plate-line', 6) + line([pivot, polar(end, reach, 12)], 'm-frame', 5) +
      person({ hip, sh, hand, foot: [80, 182], hot: ['torso'] }) + disc(end, 16) + grip(hand);
  },
  tbarProne(t) {
    const hip = [82, 118];
    const sh = polar(hip, 40, LEN.torso);
    const under = (p) => polar(p, -50, 15);
    const hand = between([138, 134], [118, 112], t);
    const pivot = [30, 178];
    const reach = Math.atan2(pivot[1] - hand[1], hand[0] - pivot[0]) / rad(1);
    const end = polar(hand, reach, 66);
    return FLOOR + line([[44, 187], [76, 182]], 'm-plate-line', 6) + frame([112, 190], under(between(hip, sh, 0.55))) + frame([96, 190], [130, 190]) + line([pivot, polar(end, reach, 10)], 'm-frame', 5) +
      pad(under(polar(hip, 40, 4)), under(polar(hip, 40, 50))) + person({ hip, sh, hand, foot: [58, 176], hot: ['torso'] }) + disc(end, 15) + grip(hand);
  },
  backExtensionFlat(t) {
    const foot = [42, 116];
    const hip = [125, 112];
    const a = mix(-66, 1, t);
    const sh = polar(hip, a, LEN.torso);
    return FLOOR + frame([54, 190], [54, 128]) + frame([106, 190], [106, 132]) + frame([40, 190], [120, 190]) + pad([84, 128], [120, 126]) + frame([54, 128], [106, 132]) +
      person({ hip, sh, foot, knee: [84, 115], toe: [40, 129], hand: between(polar(sh, a - 90, 10), hip, 0.35), hot: ['torso', 'hip'] }) + roller([50, 103]);
  },
  backExtensionSeated(t) {
    const hip = [96, 140];
    const a = mix(54, 110, t);
    const sh = polar(hip, a, LEN.torso);
    const behind = polar(polar(hip, a, 46), a + 90, 15);
    return FLOOR + stack(206, 34 * t) + stool(98) + frame([78, 190], [78, 150], behind) + line([[128, 188], [158, 182]], 'm-plate-line', 6) +
      person({ hip, sh, foot: [138, 178], hand: between(polar(sh, a - 90, 14), hip, 0.35), hot: ['torso', 'hip'] }) + roller(behind);
  },
  shoulderStanding(t) {
    const hand = between([116, 46], [103, 5], t);
    return FLOOR + frame([200, 190], [200, 62]) + line([[200, 62], hand], 'm-frame', 6) + disc(between([200, 62], hand, 0.4), 15) +
      person({ hip: [96, 103], sh: [96, 51], foot: [94, 184], hand, hot: ['arm'] }) + grip(hand);
  },
  smithShoulder(t) {
    const hand = [106, mix(74, 38, t)];
    return FLOOR + frame([106, 190], [106, 14]) + seat(94) + person({ ...seated(94), hand, hot: ['arm'] }) + disc(hand, 17, true) + grip(hand);
  },
  lateralMachine(t) {
    const deg = mix(-72, -4, t);
    const arms = [-1, 1].map((s) => {
      const sh = [120 + s * 18, 74];
      const elbow = side(sh, s, deg, 32);
      const top = (len) => side(side(sh, s, deg, len), s, deg - 90, -12);
      return frame([120 + s * 20, 40], top(24)) + line([sh, elbow], 'm-hot', 11) + line([elbow, side(elbow, s, deg - 70, 12)], 'm-body', 9) + pad(top(16), top(38));
    }).join('');
    const legs = [-1, 1].map((s) => line([[120 + s * 9, 128], [120 + s * 18, 146], [120 + s * 18, 184]], 'm-body', 12)).join('');
    return FLOOR + frame([120, 190], [120, 26]) + frame([100, 40], [140, 40]) + pad([98, 144], [142, 144]) + line([[120, 78], [120, 122]], 'm-body', 28) + legs + head(120, 47) + arms;
  },
  lateralCable(t) {
    const x = 104;
    const sh = [x - 18, 72];
    const elbow = side(sh, -1, mix(-76, -2, t), 28);
    const hand = side(elbow, -1, mix(-88, 2, t), 28);
    return FLOOR + stack(212, 32 * t) + frame([195, 100], [166, 100]) + frontLeg(x, -1) + frontLeg(x, 1) + frontBody(x) + cable([194, 182], hand) +
      line([sh, elbow], 'm-hot', 10) + line([elbow, hand], 'm-body', 8) + line([[x + 17, 72], [x + 34, 96], [166, 100]], 'm-body', 9) + grip([166, 100]) + grip(hand);
  },
  facePull(t) {
    const hand = between([129, 42], [100, 38], t);
    return FLOOR + stack(206, 34 * t) + frame([189, 70], [189, 40]) + cable([186, 44], hand) +
      person({ hip: [76, 90], sh: polar([76, 90], 88, LEN.torso), foot: [74, 184], hand, elbowSide: mix(0.6, 0.3, t), hot: ['arm'] }) + grip(hand);
  },
  tricepsOverhead(t) {
    const hip = [98, 108];
    const sh = polar(hip, 60, LEN.torso);
    const elbow = polar(sh, 42, LEN.arm);
    const hand = polar(elbow, mix(168, 34, t), LEN.arm);
    return FLOOR + stack(34, 36 * t) + frame([51, 70], [51, 30]) + cable([54, 36], hand) + leg(hip, [128, 184]) +
      person({ hip, sh, elbow, hand, foot: [84, 184], hot: ['arm'] }) + grip(hand);
  },
  tricepsDip(t) {
    const p = seated(88, 96);
    const hand = between([106, 98], [106, 136], t);
    return FLOOR + stack(206, 34 * t) + seat(88, 96) + frame([164, 190], [164, 112], [hand[0] + 12, hand[1] - 2], hand) + person({ ...p, hand, hot: ['arm'] }) + grip(hand);
  },
  preacher(t) {
    const hip = [72, 140];
    const sh = [80, 89];
    const elbow = polar(sh, -34, LEN.arm);
    const hand = polar(elbow, mix(-22, 100, t), LEN.arm);
    const under = (len) => polar(polar(sh, -34, len), -124, 12);
    return FLOOR + stack(206, 34 * t) + stool(72) + frame([104, 190], under(26)) + frame(elbow, hand) + pad(under(10), under(38)) +
      person({ hip, sh, elbow, hand, foot: [118, 182], hot: ['arm'] }) + grip(hand);
  },
  curlCable(t) {
    const hip = [92, 102];
    const sh = polar(hip, 90, LEN.torso);
    const elbow = polar(sh, -86, LEN.arm);
    const hand = polar(elbow, mix(-62, 66, t), LEN.arm);
    return FLOOR + stack(206, 34 * t) + cable([188, 180], hand) + person({ hip, sh, elbow, hand, foot: [90, 184], hot: ['arm'] }) + grip(hand);
  },
  crunchCable(t) {
    const hip = [80, 141];
    const a = mix(74, 14, t);
    const sh = polar(hip, a, LEN.torso);
    const hand = polar(sh, a - 14, 24);
    return FLOOR + stack(206, 36 * t) + highPulley(150) + cable([150, 12], hand) + line([[44, 187], [106, 187]], 'm-pad', 6) +
      person({ hip, sh, knee: [94, 180], foot: [54, 178], toe: [44, 182], hand, elbowSide: 1, hot: ['torso'] }) + grip(hand);
  },
  captainChair(t) {
    const hip = [104, 98];
    const a = mix(-92, 0, t);
    const foot = polar(hip, a, mix(76, 82, t));
    return FLOOR + frame([78, 190], [78, 40]) + frame([62, 190], [124, 190]) + frame([78, 84], [134, 84]) + pad([90, 48], [90, 100]) +
      person({ hip, sh: [104, 46], elbow: [106, 73], hand: [132, 72], foot, toe: polar(foot, a + 90, 11), hot: ['torso'] }) + pad([102, 82], [134, 82]) + grip([132, 72]);
  },
  rotary(t) {
    const turn = mix(-34, 34, t);
    const c = [120, 128];
    const ends = [polar(c, 180 + turn, 23), polar(c, turn, 23)];
    const hands = [polar(c, 104 + turn, 46), polar(c, 76 + turn, 46)];
    return pad([88, 132], [152, 132]) + [-1, 1].map((s) => line([[120 + s * 11, 122], [120 + s * 13, 66]], 'm-body', 17) + pad([120 + s * 27, 72], [120 + s * 27, 96])).join('') +
      line(ends, 'm-hot', 24) + ends.map((p, i) => line([p, joint(p, hands[i], 28, i ? 1 : -1), hands[i]], 'm-body', 9)).join('') +
      line([polar(hands[0], 180 + turn, 5), polar(hands[1], turn, 5)], 'm-moving-line', 6) + head(c[0], c[1], 13);
  },
};

export const MORE_MACHINES = [
  { id: 'leg-press-seated', name: '坐姿腿推機', ex: '坐姿腿推', scene: 'legPressSeated', look: '坐直，腳踩正前方的踏板往前推', works: '大腿前側、臀部', out: '腳跟出力，往前推', back: '膝蓋彎，慢慢放回',
    setup: ['座椅往前調，起始時膝蓋大約彎 90 度。', '雙腳與肩同寬，整個腳掌貼在踏板上。'],
    steps: ['背和臀部貼滿椅墊，手握兩側把手。', '用腳跟往前推，膝蓋快伸直就停。', '慢慢放回，配重片快碰到時再推下一下。'],
    care: ['膝蓋不要打直鎖死。', '膝蓋朝腳尖方向，不要往內夾。'],
    note: '有些機型是踏板不動、座椅往後滑，做法一樣。' },
  { id: 'leg-curl-prone', name: '趴姿腿後勾機', ex: '趴姿腿後勾', like: /[趴俯].*(腿後|腿彎)/, scene: 'legCurlProne', look: '趴著，腳跟把滾筒往屁股勾', works: '大腿後側', out: '腳跟往屁股勾', back: '慢慢伸直',
    setup: ['膝蓋剛好在墊子邊緣外，對齊機器的轉軸。', '滾筒調到腳踝後方、腳跟上面一點。'],
    steps: ['趴好，髖部貼住墊子，手握前面的把手。', '腳跟往屁股方向勾，停一下。', '慢慢放下，到膝蓋快伸直。'],
    care: ['屁股不要翹起來，翹起來就是太重，腰會不舒服。', '不要用甩的，放下比勾起來更慢。', '大腿後側容易抽筋，第一組先做輕的。'] },
  { id: 'leg-curl-standing', name: '站姿腿後勾機', ex: '站姿腿後勾', like: /站.*(腿後|腿彎)/, scene: 'legCurlStanding', look: '站著，一次勾一隻腳', works: '大腿後側', out: '腳跟往屁股勾', back: '慢慢放下',
    setup: ['大腿前面貼住墊子，膝蓋對齊轉軸。', '滾筒調到腳踝後方。'],
    steps: ['手握把手，身體微微前傾站穩。', '一隻腳往後勾到最高，停一下。', '慢慢放下，做完一邊再換另一邊。'],
    care: ['站著的那隻腳膝蓋微彎，不要鎖死。', '身體不要跟著晃。', '兩邊用一樣的重量，從比較弱的那邊先做。'] },
  { id: 'calf-seated', name: '坐姿提踵機', ex: '坐姿提踵', like: /坐.*(提踵|舉踵)/, scene: 'calfSeated', look: '坐著，墊子壓在大腿靠膝蓋的地方', works: '小腿（深層）', out: '踮腳到最高', back: '腳跟慢慢往下',
    setup: ['墊子壓在膝蓋上方的大腿，不要壓在膝蓋骨上。', '前腳掌踩在踏板邊緣，腳跟懸空。'],
    steps: ['先踮腳把重量頂起，再打開安全卡榫。', '腳跟慢慢降到比踏板低一點。', '踮到最高，停 1 秒。', '做完先扣回卡榫再放鬆。'],
    care: ['不要彈，慢慢做才有用到小腿。', '阿基里斯腱在痛就先跳過。'] },
  { id: 'calf-press', name: '腿推機提踵', ex: '腿推機提踵', scene: 'calfPress', look: '坐在腿推機上，只用前腳掌推踏板', works: '小腿', out: '腳尖往前推', back: '腳跟慢慢往回',
    setup: ['前腳掌踩在踏板下緣，腳跟懸空。', '重量比平常腿推輕很多，先從一半以下開始。'],
    steps: ['先把踏板推到膝蓋快伸直，膝蓋保持微彎。', '腳尖往前推到底，停 1 秒。', '腳跟慢慢往回，小腿有伸展感就停。'],
    care: ['安全卡榫保持扣著，腳滑掉時才擋得住。', '前腳掌要踩穩，鞋底濕滑先擦乾。', '膝蓋不要鎖死。'] },
  { id: 'kickback-machine', name: '站姿後踢腿機', ex: '站姿後踢腿', scene: 'kickbackMachine', look: '上半身靠著墊子，一隻腳把踏板往後推', works: '臀部、大腿後側', out: '腳跟往後推', back: '慢慢收回',
    setup: ['胸口或肚子靠穩墊子，手握把手。', '腳掌踩滿踏板，起始時膝蓋彎著。'],
    steps: ['肚子收緊，腳跟往後推。', '推到大腿和身體接近一直線，夾緊屁股停一下。', '慢慢收回，做完一邊再換另一邊。'],
    care: ['腰不要往後拱，推不高沒關係。', '骨盆朝正前方，不要轉開。'] },
  { id: 'kickback-cable', name: '滑輪後踢腿', ex: '滑輪後踢腿', scene: 'kickbackCable', look: '腳踝綁帶子接低滑輪，腿往後踢', works: '臀部', out: '腿往後踢', back: '慢慢收回',
    setup: ['滑輪調到最低，帶子綁在腳踝。', '面向機器，手扶架子，身體微微前傾。'],
    steps: ['肚子收緊，站著的腳微彎。', '腿往後踢，夾緊屁股停一下。', '慢慢收回，不要讓重量拉著走。'],
    care: ['踢高不是重點，腰拱起來就太高了。', '這個動作重量都很輕，寧可慢。'] },
  { id: 'abduction-cable', name: '滑輪髖外展', ex: '站姿髖外展', scene: 'abductionCable', look: '側面對著機器，外側的腳往旁邊抬', works: '臀部外側', out: '腿往外側抬', back: '慢慢放回',
    setup: ['滑輪調到最低，帶子綁在離機器較遠的腳踝。', '側身站，靠機器的手扶架子。'],
    steps: ['站直，肚子收緊。', '腿往外側抬，到臀部外側有感覺就停。', '慢慢放回，做完一邊再換另一邊。'],
    care: ['身體不要往另一邊倒。', '腳尖朝前，不要往外轉。'] },
  { id: 'chest-incline', name: '斜上胸推機', ex: '斜上胸推機', like: /(上斜|斜上).*推/, scene: 'inclinePress', look: '椅背往後斜，把手往斜上方推', works: '上胸、肩膀前側、手臂後側', out: '往斜上方推', back: '慢慢收回胸前',
    setup: ['調座椅高度，讓把手對齊上胸，大約鎖骨下面一點。', '背貼椅背，腳踩穩地面。'],
    steps: ['肩膀往後、往下收好。', '往斜上方推到手肘快伸直。', '慢慢收回到上胸兩側。'],
    care: ['肩膀不要往耳朵聳。', '通常比平推輕，不要用一樣的重量。', '掛片的機型兩邊要掛一樣重。'] },
  { id: 'chest-decline', name: '斜下胸推機', ex: '斜下胸推機', scene: 'declinePress', look: '坐著，把手往前下方推', works: '下胸、手臂後側', out: '往前下方推', back: '慢慢收回胸前',
    setup: ['調座椅高度，讓把手對齊胸口下緣。', '背貼椅背，腳踩穩地面。'],
    steps: ['胸口挺起，肩膀往後收。', '往前下方推到手肘快伸直。', '慢慢收回到胸口兩側。'],
    care: ['肩膀不要往前捲。', '掛片的機型兩邊要掛一樣重。'] },
  { id: 'chest-lying', name: '躺姿胸推機', ex: '躺姿胸推', scene: 'lyingPress', look: '平躺，把手從胸口往上推', works: '胸、肩膀前側、手臂後側', out: '往上推', back: '慢慢放到胸口兩側',
    setup: ['躺下後，把手要在胸口中間的高度。', '頭、背、臀部貼住椅子，腳踩穩地面。'],
    steps: ['肩膀往後、往下收好。', '往上推到手肘快伸直。', '慢慢放下，到胸口有伸展感就停。'],
    care: ['手肘不要張到跟肩膀一樣高。', '屁股不要離開椅子。', '先找到安全擋的位置，力竭時才放得下來。'] },
  { id: 'smith-bench', name: '史密斯臥推', ex: '史密斯臥推', scene: 'smithBench', look: '躺在椅子上，槓子沿軌道上下', works: '胸、肩膀前側、手臂後側', out: '往上推', back: '慢慢放到胸口',
    setup: ['椅子擺在中間，槓子往下剛好落在胸口中間。', '安全擋調到比胸口高一點點的位置。'],
    steps: ['握得比肩膀寬一點，轉動槓子解開掛勾。', '慢慢放到接近胸口。', '往上推到手肘快伸直，做完轉回去掛好。'],
    care: ['每次都先設安全擋再開始。', '槓子不要落在脖子上方。', '槓子本身的重量每台不同，記錄時固定用同一種算法。'] },
  { id: 'cable-fly', name: '滑輪夾胸', ex: '滑輪夾胸', like: /(滑輪|繩索|纜繩|龍門).*(夾胸|飛鳥)/, scene: 'cableFly', look: '站在兩支滑輪中間，把手往前合', works: '胸', out: '像抱大樹，往前合', back: '慢慢打開',
    setup: ['兩邊滑輪調到一樣高，重量也一樣。', '站在正中間，一腳往前站穩。'],
    steps: ['手肘微彎，角度固定不變。', '兩手往前合到胸前，停一下。', '慢慢打開，到胸口有伸展感就停。'],
    care: ['手不要拉到身體後面很遠。', '身體不要跟著前後晃。'] },
  { id: 'assisted-dip', name: '輔助雙槓撐體機', ex: '輔助雙槓撐體', scene: 'assistedDip', look: '膝蓋跪在墊子上，手撐把手往上', works: '胸、手臂後側', out: '撐起來', back: '慢慢往下',
    setup: ['重量越重，幫你越多，第一次先選重一點。', '先握好把手，再把膝蓋放上墊子。'],
    steps: ['手撐直，身體微微前傾。', '慢慢往下，到手肘大約 90 度。', '撐起來，手肘快伸直就停。'],
    care: ['不要沉太低，肩膀前面會不舒服。', '下來時先踩穩踏板，墊子會往上彈。'],
    note: '這台的重量是「幫你的重量」，數字變小才是進步。' },
  { id: 'pulldown-close', name: '窄握滑輪下拉', ex: '窄握下拉', scene: 'closePulldown', look: '和寬握同一台，換成三角把手', works: '背、手臂前側', out: '往胸口拉', back: '慢慢往上伸直',
    setup: ['換上三角把手，掌心相對。', '大腿墊壓緊，身體才不會被拉起來。'],
    steps: ['胸口挺起，身體微微後仰。', '手肘往下、往身體兩側拉，把手到上胸。', '慢慢往上放，手伸直但肩膀不要聳起。'],
    care: ['不要靠身體往後倒去拉。', '換把手後確認扣環有扣好。'] },
  { id: 'pulldown-lever', name: '掛片下拉機', ex: '掛片下拉', scene: 'leverPulldown', look: '坐著，把上方的兩支把手往下拉', works: '背、手臂前側', out: '手肘往下拉', back: '慢慢往上伸直',
    setup: ['兩邊掛一樣重的槓片。', '調座椅高度，讓手剛好抓得到把手。', '大腿墊壓緊。'],
    steps: ['胸口挺起，肩膀往下收。', '手肘往下拉到身體兩側。', '慢慢往上放到手伸直。'],
    care: ['兩邊同時出力，不要一邊先到。', '坐下和站起來時手扶好把手，不要突然放開。'] },
  { id: 'straight-arm', name: '直臂下壓', ex: '直臂下壓', scene: 'straightArm', look: '站著，手臂伸直把橫桿往大腿壓', works: '背', out: '往大腿壓', back: '慢慢往上',
    setup: ['滑輪調到最高，接橫桿或繩索。', '往後退一步，身體微微前傾。'],
    steps: ['手肘微彎，角度固定不變。', '用背的力量把橫桿壓到大腿前。', '慢慢往上，到大約額頭高度。'],
    care: ['手肘彎來彎去就變成練手臂。', '肚子收緊，腰不要拱。'] },
  { id: 'row-chest', name: '坐姿靠胸划船機', ex: '坐姿靠胸划船', scene: 'rowChest', look: '坐著，胸口靠墊子，把手往後拉', works: '背、手臂前側', out: '手肘往後拉，夾背', back: '慢慢伸直',
    setup: ['座椅調到把手大約在胸口下緣的高度。', '胸墊調到手伸直時剛好抓得到把手。'],
    steps: ['胸口貼住墊子，肩膀往下收。', '手肘往後拉，肩胛骨夾緊停一下。', '慢慢往前伸直。'],
    care: ['胸口不要離開墊子，離開就是太重。', '肩膀不要聳到耳朵旁。'] },
  { id: 'tbar-standing', name: '站姿 T 槓划船', ex: 'T 槓划船', like: /^(?!.*(趴|靠胸|胸靠)).*T\s*[槓杠桿].*划船/i, scene: 'tbarStanding', look: '站著俯身，把長槓的把手往身體拉', works: '背、手臂前側', out: '手肘往後拉，夾背', back: '慢慢放下去',
    setup: ['雙腳站在踏板上，與肩同寬。', '膝蓋微彎，屁股往後，身體前傾，背打直。'],
    steps: ['先用腿的力量把重量帶起來。', '手肘往後拉到把手靠近肚子，停一下。', '慢慢放下到手伸直，背保持打直。'],
    care: ['背不要圓起來，圓起來就停，把重量減輕。', '身體不要越拉越直。', '窄握時手肘貼近身體，寬握時會多練到上背。'] },
  { id: 'tbar-prone', name: '趴姿 T 槓划船機', ex: '趴姿 T 槓划船', like: /(趴|靠胸|胸靠).*T\s*[槓杠桿]|T\s*[槓杠桿].*(趴|靠胸|胸靠)/i, scene: 'tbarProne', look: '胸口趴在斜墊上，把手往身體拉', works: '背、手臂前側', out: '手肘往後拉，夾背', back: '慢慢放下去',
    setup: ['踏板調到胸口上緣剛好在墊子頂端。', '雙腳踩穩，胸口貼住墊子。'],
    steps: ['握好把手，把重量從架上拿起。', '手肘往後拉，肩胛骨夾緊停一下。', '慢慢放到手伸直，做完放回架上。'],
    care: ['胸口不要離開墊子。', '墊子不要壓到脖子，會不舒服就往上站一點。'] },
  { id: 'back-extension-flat', name: '水平背部伸展椅', ex: '平趴背部伸展', scene: 'backExtensionFlat', look: '腿水平固定，上半身往下再抬平', works: '下背、臀部', out: '抬到身體一直線', back: '慢慢往下彎',
    setup: ['墊子邊緣在髖關節下面一點，身體才彎得下去。', '腳踝固定在滾筒下面。'],
    steps: ['雙手抱胸，背打直往下彎。', '用屁股和下背的力量抬到水平。', '停一下，再慢慢往下。'],
    care: ['抬到一直線就好，不要往後仰。', '比斜趴的難，先不要加重量。', '腰正在痛就先跳過。'] },
  { id: 'back-extension-seated', name: '坐姿背部伸展機', ex: '坐姿背部伸展', scene: 'backExtensionSeated', look: '坐著，上背把滾筒往後推', works: '下背', out: '身體往後推', back: '慢慢回到前傾',
    setup: ['滾筒調到上背、肩胛骨的位置。', '腳踩穩踏板，屁股坐到底。'],
    steps: ['雙手抱胸，肚子收緊。', '上半身往後推，到微微後仰就停。', '慢慢回到前傾。'],
    care: ['不要往後仰太多。', '從很輕開始，慢慢做，不要用甩的。', '腰正在痛就先跳過。'] },
  { id: 'shoulder-standing', name: '站姿肩推機', ex: '站姿肩推機', like: /站姿.*肩推/, scene: 'shoulderStanding', look: '站著，把手從肩膀旁往上推', works: '肩膀、手臂後側', out: '往上推', back: '慢慢放回肩旁',
    setup: ['把手起始高度調到肩膀旁邊。', '雙腳與肩同寬站穩，膝蓋微彎。'],
    steps: ['肚子和屁股收緊。', '往上推到手肘快伸直。', '慢慢放回到肩膀旁。'],
    care: ['腰不要往後拱，拱起來代表太重。', '不要用腿彈起來借力。', '掛片的機型兩邊要掛一樣重。'] },
  { id: 'smith-shoulder', name: '史密斯肩推', ex: '史密斯肩推', scene: 'smithShoulder', look: '坐著，槓子沿軌道往上推', works: '肩膀、手臂後側', out: '往上推', back: '慢慢放到下巴高度',
    setup: ['椅背調到接近垂直，槓子往下剛好在臉前面。', '安全擋調到下巴高度附近。'],
    steps: ['握得比肩膀寬一點，轉動槓子解開掛勾。', '往上推到手肘快伸直。', '慢慢放到下巴高度，做完轉回去掛好。'],
    care: ['槓子走臉前面，不要放到脖子後面。', '腰不要拱離椅背。'] },
  { id: 'lateral-machine', name: '側平舉機', ex: '器械側平舉', scene: 'lateralMachine', look: '坐著，手臂把兩側的墊子往外頂', works: '肩膀側面', out: '手肘往兩側抬', back: '慢慢放下',
    setup: ['調座椅高度，讓肩膀對齊機器的轉軸。', '手臂外側貼住墊子。'],
    steps: ['肩膀往下收，不要聳。', '用手肘帶，往兩側抬到肩膀高度。', '停一下，慢慢放下。'],
    care: ['不要抬超過肩膀。', '用手肘的力量推墊子，手只是輕輕扶著。'] },
  { id: 'lateral-cable', name: '滑輪側平舉', ex: '滑輪側平舉', scene: 'lateralCable', look: '側面對著機器，外側的手往旁邊抬', works: '肩膀側面', out: '往外側抬到肩膀高', back: '慢慢放下',
    setup: ['滑輪調到最低。', '側身站，用離機器較遠的手握把手，另一手扶架子。'],
    steps: ['手肘微彎，肩膀往下收。', '往外側抬到肩膀高度。', '慢慢放下，做完一邊再換另一邊。'],
    care: ['身體不要往另一邊倒去借力。', '從最輕開始，這個動作本來就拿不重。'] },
  { id: 'face-pull', name: '滑輪臉拉', ex: '臉拉', scene: 'facePull', look: '站著，把繩索往臉的兩側拉', works: '肩膀後側、上背', out: '往臉的兩側拉', back: '慢慢伸直',
    setup: ['滑輪調到大約臉的高度，接繩索。', '往後退到手伸直時繩子有拉力。'],
    steps: ['肩膀往下收，手肘抬高。', '把繩索往臉的兩側拉開，停一下。', '慢慢往前伸直。'],
    care: ['身體不要往後倒。', '重量輕一點，感覺到肩膀後面在出力。'] },
  { id: 'triceps-overhead', name: '滑輪過頭三頭伸展', ex: '過頭三頭伸展', scene: 'tricepsOverhead', look: '背對機器，把繩索從頭後往前伸直', works: '手臂後側', out: '往前上方伸直', back: '慢慢彎回頭後',
    setup: ['滑輪調到大約頭的高度，接繩索。', '背對機器，一腳往前站穩，身體前傾。'],
    steps: ['手肘在耳朵旁邊，固定不動。', '把繩索往前上方伸直，停一下。', '慢慢彎回頭後面。'],
    care: ['手肘不要往外張開。', '腰不要拱，肚子收緊。', '肩膀不舒服就改做下壓。'] },
  { id: 'triceps-dip', name: '坐姿三頭下推機', ex: '坐姿三頭下推', scene: 'tricepsDip', look: '坐著，把身體兩側的把手往下推', works: '手臂後側、下胸', out: '往下推到伸直', back: '慢慢彎回來',
    setup: ['調座椅高度，讓起始時手肘大約 90 度。', '背貼椅背，有安全帶就繫上。'],
    steps: ['肩膀往下收，手肘靠近身體。', '往下推到手肘快伸直，停一下。', '慢慢讓把手升回來。'],
    care: ['肩膀不要聳起來。', '把手不要升太高，肩膀前面會不舒服。'] },
  { id: 'preacher', name: '牧師椅彎舉機', ex: '牧師椅彎舉', like: /牧師/, scene: 'preacher', look: '坐著，上手臂靠在斜墊上往上彎', works: '手臂前側', out: '往上彎', back: '慢慢放下',
    setup: ['座椅調到腋下剛好貼住墊子上緣。', '手肘對齊機器的轉軸。'],
    steps: ['上手臂整個貼住墊子。', '往上彎到最高，停一下。', '慢慢放下，到手肘快伸直就停。'],
    care: ['手肘不要完全打直，重的時候容易拉傷。', '手腕保持打直，不要往後折。'] },
  { id: 'curl-cable', name: '滑輪彎舉', ex: '滑輪彎舉', scene: 'curlCable', look: '站著，把低滑輪的把手往上彎', works: '手臂前側', out: '手肘不動，往上彎', back: '慢慢放下',
    setup: ['滑輪調到最低，接短槓或繩索。', '面向機器，往後退一小步。'],
    steps: ['手肘貼近身體兩側。', '往上彎到最高，停一下。', '慢慢放下。'],
    care: ['身體不要前後晃。', '手肘不要往前跑。'] },
  { id: 'crunch-cable', name: '跪姿滑輪捲腹', ex: '跪姿滑輪捲腹', scene: 'crunchCable', look: '跪著，握繩索把身體往下捲', works: '腹部', out: '用肚子往下捲', back: '慢慢往上',
    setup: ['滑輪調到最高，接繩索。', '膝蓋下面墊軟墊，面向機器跪好。'],
    steps: ['繩索固定在頭兩側，手不要動。', '用肚子的力量把胸口往大腿捲。', '慢慢往上，肚子保持出力。'],
    care: ['不是用手拉，也不是整個人往下坐。', '脖子放鬆，下巴微收。'] },
  { id: 'captain-chair', name: '撐體舉腿架', ex: '撐體舉腿', scene: 'captainChair', look: '手肘撐在墊子上，把腿往上抬', works: '腹部', out: '用肚子把腿抬高', back: '慢慢放下',
    setup: ['手肘在肩膀正下方，手握把手。', '背貼住靠墊。'],
    steps: ['肩膀往下收，身體撐穩。', '把腿抬到和地面平行，停一下。', '慢慢放下，不要晃。'],
    care: ['太難就彎膝蓋，把膝蓋抬到胸前。', '腰不要拱離靠墊。', '肩膀不要聳起來。'] },
  { id: 'rotary', name: '坐姿轉體機', ex: '坐姿轉體', scene: 'rotary', look: '腿固定，上半身往左右轉（圖是從上往下看）', works: '腹部兩側', out: '慢慢轉過去', back: '慢慢轉回來',
    setup: ['起始角度不要設太大，先從最小的開始。', '膝蓋夾好墊子，屁股坐穩。'],
    steps: ['坐直，肚子收緊。', '上半身和肩膀一起轉過去，停一下。', '慢慢轉回來，做完一邊再換方向。'],
    care: ['速度要慢，不要用甩的。', '用很輕的重量就好。', '腰不舒服或椎間盤有問題，先不要做這台。'] },
];
