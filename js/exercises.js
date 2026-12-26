// bar: true 代表用標準槓鈴，畫面會顯示槓片怎麼掛
export const EXERCISES = [
  { group: '腿', items: [
    { name: '槓鈴深蹲', bar: true }, { name: '硬舉', bar: true }, { name: '羅馬尼亞硬舉', bar: true },
    { name: '腿推' }, { name: '保加利亞分腿蹲' }, { name: '腿伸展' }, { name: '腿後勾' }, { name: '提踵' },
  ] },
  { group: '胸', items: [
    { name: '槓鈴臥推', bar: true }, { name: '上斜槓鈴臥推', bar: true }, { name: '啞鈴臥推' },
    { name: '啞鈴飛鳥' }, { name: '伏地挺身' }, { name: '雙槓撐體' },
  ] },
  { group: '背', items: [
    { name: '槓鈴划船', bar: true }, { name: '引體向上' }, { name: '滑輪下拉' }, { name: '坐姿划船' }, { name: '啞鈴划船' },
  ] },
  { group: '肩', items: [
    { name: '槓鈴肩推', bar: true }, { name: '啞鈴肩推' }, { name: '側平舉' }, { name: '臉拉' },
  ] },
  { group: '手臂', items: [
    { name: '啞鈴彎舉' }, { name: '槓鈴彎舉', bar: true }, { name: '三頭下壓' }, { name: '窄握臥推', bar: true },
  ] },
  { group: '核心', items: [{ name: '捲腹' }, { name: '懸垂舉腿' }, { name: '健腹輪' }] },
];
export const BAR_LIFTS = new Set(EXERCISES.flatMap((g) => g.items).filter((i) => i.bar).map((i) => i.name));
