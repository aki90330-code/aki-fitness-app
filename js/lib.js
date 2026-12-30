// 純邏輯：日期、時間格式、Garmin 檔案解析、去重、備份驗證。不碰畫面與儲存。

export const pad = (n) => String(n).padStart(2, '0');

/** 本地日期 YYYY-MM-DD（不可用 toISOString，會變成 UTC） */
export const localDate = (d = new Date()) =>
  `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;

export const localDateTime = (d = new Date()) =>
  `${localDate(d)}T${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())}`;

const asDate = (ymd) => {
  const [y, m, d] = ymd.split('-').map(Number);
  return new Date(y, m - 1, d);
};

export function isDate(s) {
  return typeof s === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(s) && localDate(asDate(s)) === s;
}

export function formatDate(ymd) {
  const d = asDate(ymd);
  const year = d.getFullYear() === new Date().getFullYear() ? '' : `${d.getFullYear()}/`;
  return `${year}${d.getMonth() + 1}/${d.getDate()}（${'日一二三四五六'[d.getDay()]}）`;
}

/** 該日所在週的星期一 */
export function weekStart(ymd) {
  const d = asDate(ymd);
  d.setDate(d.getDate() - ((d.getDay() + 6) % 7));
  return localDate(d);
}

export function formatDuration(sec) {
  const s = Math.round(sec);
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  return h ? `${h}:${pad(m)}:${pad(s % 60)}` : `${m}:${pad(s % 60)}`;
}

export function formatPace(sec, km) {
  if (!(sec > 0) || !(km > 0)) return '–';
  return `${formatDuration(sec / km)}/km`;
}

export const formatKm = (km) => String(Math.round(km * 100) / 100);
const KG_PER_LB = 0.45359237;
const round = (n, digits) => Math.round(n * 10 ** digits) / 10 ** digits;

/** 重量一律以公斤儲存，另記下當時器材的單位，顯示時換回原本的數字 */
export const toKg = (value, unit) => (unit === 'lb' ? value * KG_PER_LB : value);
export const fromKg = (kg, unit) => round(unit === 'lb' ? kg / KG_PER_LB : kg, 2);
export const convertLoad = (value, from, to) => (from === to ? value : round(fromKg(toKg(value, from), to), 1));
export const formatLoad = ({ kg, unit = 'kg' }, gap = ' ') => (kg > 0 ? `${fromKg(kg, unit)}${gap}${unit}` : '自體重');
/** 有設目標時寫成「完成/目標」，例如 5/8 */
export const formatReps = (s) => (s.goal ? `${s.reps}/${s.goal}` : String(s.reps));
/** 做完還能再做幾下（rir）：0 是力竭，4 代表 4 下以上，沒填就不顯示 */
export const MAX_RIR = 4;
const plus = (rir) => (rir === MAX_RIR ? `${rir}+` : rir);
export const formatSet = (s) => `${formatLoad(s, '')}×${formatReps(s)}${s.rir == null ? '' : `（餘${plus(s.rir)}）`}`;
export const rirNote = ({ rir }) => (rir == null ? '' : rir === 0 ? '已力竭' : `還能再做 ${rir} 下${rir === MAX_RIR ? '以上' : ''}`);
export const goalNote = (s) => (!s.goal ? '' : `目標 ${s.goal}，${s.reps < s.goal ? `少 ${s.goal - s.reps} 下` : '達標'}`);

/** 中途降重續做的部分（drop）和前面那筆算同一組 */
export function groupSets(sets) {
  const groups = [];
  for (const s of sets) s.drop && groups.length ? groups.at(-1).push(s) : groups.push([s]);
  return groups;
}
export const formatSets = (sets) => groupSets(sets).map((g) => g.map(formatSet).join('→')).join('、');

/** 降重的建議重量：八成，取到槓片湊得出來的重量，且一定比原本輕 */
export function dropLoad(value, unit, min = 0) {
  const step = unit === 'lb' ? 5 : 2.5;
  const next = Math.round((value * 0.8) / step) * step;
  return Math.max(min, Math.min(value, next < value ? next : value - step), 0);
}

/** 刪除一筆；若它後面接著降重，由下一筆頂替成主要的一組。回傳可用來復原的函式 */
export function removeSet(data, id) {
  const before = data.sets;
  const i = before.findIndex((s) => s.id === id);
  if (i < 0) return null;
  const gone = before[i];
  const next = before.slice(i + 1).find((s) => s.date === gone.date && s.ex === gone.ex);
  const promote = !gone.drop && next?.drop ? next.id : null;
  const flag = (sets, drop) => sets.map((s) => (s.id === promote ? { ...s, drop } : s));
  data.sets = flag(before.filter((s) => s.id !== id), false);
  return (d) => {
    const sets = flag(d.sets, true);
    sets.splice(i, 0, gone);
    d.sets = sets;
  };
}

/** "1:02:33"、"31:05.4" → 秒；無法辨識回傳 null */
export function parseDuration(text) {
  const t = String(text ?? '').trim();
  if (!/^\d+(:\d{1,2}){1,2}([.,]\d+)?$/.test(t)) return null;
  return t.replace(',', '.').split(':').reduce((sum, part) => sum * 60 + Number(part), 0);
}

export function parseCsv(text) {
  const rows = [];
  let row = [];
  let cell = '';
  let quoted = false;
  const src = text.replace(/^\uFEFF/, '');
  const endRow = () => {
    row.push(cell);
    if (row.some((c) => c.trim() !== '')) rows.push(row);
    row = [];
    cell = '';
  };
  for (let i = 0; i < src.length; i++) {
    const ch = src[i];
    if (quoted) {
      if (ch !== '"') cell += ch;
      else if (src[i + 1] === '"') { cell += '"'; i++; } else quoted = false;
    } else if (ch === '"') quoted = true;
    else if (ch === ',') { row.push(cell); cell = ''; } 
    else if (ch === '\n') endRow();
    else if (ch !== '\r') cell += ch;
  }
  if (cell !== '' || row.length) endRow();
  return rows;
}

// Garmin 會依介面語言輸出欄位名稱，欄位順序也改過，所以一律用名稱找。
const HEADERS = {
  type: ['activity type', '活動類型', '活动类型'],
  date: ['date', '日期'],
  title: ['title', '標題', '标题'],
  distance: ['distance', '距離', '距离'],
  time: ['time', '時間', '时间'],
  hr: ['avg hr', 'average hr', '平均心率'],
};
const RUN_TYPE = /\brunning\b|\brun\b|跑/i;

const parseNumber = (text) => {
  const t = String(text ?? '').replace(/,/g, '').trim();
  return /^\d+(\.\d+)?$/.test(t) ? Number(t) : null;
};

// 其餘欄位（卡路里、步頻、爬升…）照 Garmin 給的名稱和數值原樣保留，略過沒有內容的
const EMPTY_VALUE = /^(|-+|0+([.:]0+)*|no|false|否)$/i;
const extraColumns = (header, row, used) => header
  .map((name, i) => [name.trim().slice(0, 60), (row[i] ?? '').trim().slice(0, 60), i])
  .filter(([name, value, i]) => name && !used.has(i) && !EMPTY_VALUE.test(value))
  .map(([name, value]) => [name, value]);

/** 回傳 { runs, skipped（非跑步）, invalid（跑步但缺資料） } */
export function parseGarminCsv(text) {
  const [header, ...rows] = parseCsv(text);
  if (!header) throw new Error('檔案是空的');
  const names = header.map((h) => h.trim().toLowerCase());
  const col = {};
  for (const [key, aliases] of Object.entries(HEADERS)) {
    col[key] = names.findIndex((n) => aliases.includes(n));
  }
  const missing = ['type', 'date', 'distance', 'time'].filter((k) => col[k] < 0);
  if (missing.length) {
    const label = missing.map((k) => HEADERS[k][1] ?? HEADERS[k][0]).join('、');
    throw new Error(`找不到欄位：${label}。請確認是 Garmin Connect「活動」清單匯出的 CSV`);
  }

  const favorite = names.findIndex((n) => ['favorite', '最愛', '我的最愛', '收藏'].includes(n));
  const used = new Set([...Object.values(col), favorite]);
  const result = { runs: [], skipped: 0, invalid: 0 };
  for (const row of rows) {
    if (!RUN_TYPE.test(row[col.type] ?? '')) { result.skipped++; continue; }
    const when = /^(\d{4}-\d{2}-\d{2})[ T](\d{2}:\d{2})(:\d{2})?/.exec((row[col.date] ?? '').trim());
    let km = parseNumber(row[col.distance]);
    const sec = parseDuration(row[col.time]);
    if (!when || !isDate(when[1]) || !(km > 0) || !(sec > 0)) { result.invalid++; continue; }
    // 田徑場跑步的距離可能以公尺輸出；換算後時速超過 43 km/h 就不可能是公里。
    if ((km * 1000) / sec > 12) km /= 1000;
    const hr = col.hr < 0 ? null : parseNumber(row[col.hr]);
    result.runs.push({
      date: when[1],
      start: `${when[1]}T${when[2]}${when[3] ?? ':00'}`,
      km, sec, hr: hr || null,
      title: col.title < 0 ? '' : (row[col.title] ?? '').trim(),
      src: 'garmin',
      extra: extraColumns(header, row, used), laps: [],
    });
  }
  return result;
}

const all = (node, tag) => [...node.getElementsByTagNameNS('*', tag)];
const childText = (node, tag) =>
  [...node.children].find((c) => c.localName === tag)?.textContent.trim() ?? '';

function runFrom(startIso, meters, sec, hr, title, extra, laps) {
  const start = new Date(startIso);
  if (Number.isNaN(start.getTime()) || !(meters > 0) || !(sec > 0)) return null;
  return {
    date: localDate(start), start: localDateTime(start),
    km: meters / 1000, sec, hr: hr ? Math.round(hr) : null, title, src: 'garmin', extra, laps,
  };
}

const inRange = (n, max) => (n > 0 && n <= max ? Math.round(n) : null);

/** Garmin 記的步頻是單腳、而且捨去小數；軌跡點的平均比較準，兩者對得上時才採用 */
export function lapCadence(lapAvg, pointValues) {
  const mean = pointValues.length ? pointValues.reduce((a, b) => a + b, 0) / pointValues.length : 0;
  return inRange(2 * (mean >= lapAvg && mean < lapAvg + 1 ? mean : lapAvg), 400);
}

/** TCX：逐圈加總 */
export function parseTcx(doc) {
  const result = { runs: [], skipped: 0, invalid: 0 };
  for (const act of all(doc, 'Activity')) {
    if (!RUN_TYPE.test(act.getAttribute('Sport') ?? '')) { result.skipped++; continue; }
    let meters = 0, sec = 0, hrSum = 0, hrSec = 0, calories = 0, maxHr = 0, maxCadence = 0, maxWatts = 0;
    const laps = [];
    for (const lap of all(act, 'Lap')) {
      const t = Number(childText(lap, 'TotalTimeSeconds')) || 0;
      const hr = Number(childText(lap, 'AverageHeartRateBpm')) || 0;
      const m = Number(childText(lap, 'DistanceMeters')) || 0;
      meters += m;
      sec += t;
      calories += Number(childText(lap, 'Calories')) || 0;
      maxHr = Math.max(maxHr, Number(childText(lap, 'MaximumHeartRateBpm')) || 0);
      const number = (tag) => Number(all(lap, tag)[0]?.textContent) || 0;
      maxCadence = Math.max(maxCadence, number('MaxRunCadence') * 2);
      maxWatts = Math.max(maxWatts, number('MaxWatts'));
      if (m > 0 && t > 0) {
        const cadence = lapCadence(number('AvgRunCadence'), all(lap, 'RunCadence').map((e) => Number(e.textContent) || 0));
        const watts = inRange(number('AvgWatts'), 5000);
        laps.push({ km: m / 1000, sec: t, hr: hr || null, ...(cadence && { cadence }), ...(watts && { watts }) });
      }
      if (hr) { hrSum += hr * t; hrSec += t; }
    }
    const extra = [
      ['卡路里', calories], ['最高心率', maxHr],
      ['平均步頻', lapAverage(laps, 'cadence')], ['最高步頻', maxCadence],
      ['平均功率', lapAverage(laps, 'watts'), ' W'], ['最高功率', maxWatts, ' W'],
    ].filter(([, v]) => v).map(([k, v, unit = '']) => [k, `${v}${unit}`]);
    const run = runFrom(childText(act, 'Id'), meters, sec, hrSec ? hrSum / hrSec : 0, '', extra, laps);
    run ? result.runs.push(run) : result.invalid++;
  }
  return result;
}

/** 各圈依時間加權的平均；沒有資料時回傳 null */
export function lapAverage(laps, key) {
  const have = laps.filter((l) => l[key]);
  const sec = have.reduce((sum, l) => sum + l.sec, 0);
  return sec ? Math.round(have.reduce((sum, l) => sum + l[key] * l.sec, 0) / sec) : null;
}

function haversine(a, b) {
  const rad = Math.PI / 180;
  const h = Math.sin(((b.lat - a.lat) * rad) / 2) ** 2 +
    Math.cos(a.lat * rad) * Math.cos(b.lat * rad) * Math.sin(((b.lon - a.lon) * rad) / 2) ** 2;
  return 2 * 6371000 * Math.asin(Math.sqrt(h));
}

/** 由累計距離與時間算出每公里分段；points: [{ m, t（秒） }] */
export function kmSplits(points) {
  const laps = [];
  if (points.length < 2) return laps;
  let from = points[0];
  let mark = points[0].m + 1000;
  for (let i = 1; i < points.length; i++) {
    const [a, b] = [points[i - 1], points[i]];
    while (b.m >= mark) {
      const at = { m: mark, t: a.t + ((b.t - a.t) * (mark - a.m)) / (b.m - a.m) };
      laps.push({ km: 1, sec: at.t - from.t, hr: null });
      from = at;
      mark += 1000;
    }
  }
  const end = points.at(-1);
  if (end.m - from.m >= 50) laps.push({ km: (end.m - from.m) / 1000, sec: end.t - from.t, hr: null });
  return laps.filter((l) => l.sec > 0);
}

/** GPX 沒有總距離，由軌跡點計算，會和手錶數字略有出入 */
export function parseGpx(doc) {
  const result = { runs: [], skipped: 0, invalid: 0 };
  for (const trk of all(doc, 'trk')) {
    const type = childText(trk, 'type');
    if (type && !RUN_TYPE.test(type)) { result.skipped++; continue; }
    let meters = 0;
    const times = [];
    const points = [];
    const hrs = [];
    for (const seg of all(trk, 'trkseg')) {
      let prev = null;
      for (const pt of all(seg, 'trkpt')) {
        const here = { lat: Number(pt.getAttribute('lat')), lon: Number(pt.getAttribute('lon')) };
        if (prev) meters += haversine(prev, here);
        prev = here;
        const time = Date.parse(childText(pt, 'time'));
        if (!Number.isNaN(time)) {
          times.push(time);
          points.push({ m: meters, t: time / 1000 });
        }
        const hr = Number(all(pt, 'hr')[0]?.textContent);
        if (hr) hrs.push(hr);
      }
    }
    const sec = times.length ? (times.at(-1) - times[0]) / 1000 : 0;
    const hr = hrs.length ? hrs.reduce((a, b) => a + b, 0) / hrs.length : 0;
    const run = runFrom(times[0], meters, sec, hr, childText(trk, 'name'), [], kmSplits(points));
    run ? result.runs.push(run) : result.invalid++;
  }
  return result;
}

const near = (a, b, ratio) => Math.abs(a - b) <= Math.max(a, b) * ratio;

/** 兩筆都有開始時間就比時間（2 分鐘內）；否則比同一天的距離與時間（2% 內） */
export function sameRun(a, b) {
  if (a.start && b.start) return Math.abs(new Date(a.start) - new Date(b.start)) <= 120000;
  return a.date === b.date && near(a.km, b.km, 0.02) && near(a.sec, b.sec, 0.02);
}

const richer = (a, b) => ((a?.length ?? 0) >= (b?.length ?? 0) ? a ?? [] : b);

/** 圈數一樣就逐圈補上缺的數據，例如以前匯入時還沒有讀步頻和功率 */
const richerLaps = (a, b) => (a?.length && a.length === b?.length
  ? a.map((lap, i) => ({ ...b[i], ...Object.fromEntries(Object.entries(lap).filter(([, v]) => v != null)) }))
  : richer(a, b));

/** 用重複的那筆補上原本缺的內容，例如先匯入 CSV、再匯入 TCX 補每圈配速 */
function fillIn(run, more) {
  // AI 讀的數字最不可靠：檔案或自己填的優先，AI 重讀時以新的為準
  const [main, other] = run.src === 'ai' ? [more, run] : [run, more];
  const { ai: _, ...rest } = main;
  const fromAi = (r) => (r.extra ?? []).filter(([label]) => r.ai?.includes(label));
  const fromFile = (r) => (r.extra ?? []).filter(([label]) => !r.ai?.includes(label));
  const file = richer(fromFile(main), fromFile(other));
  const known = new Set(file.map(([label]) => label));
  const ai = [...new Map([...fromAi(run), ...fromAi(more)])].filter(([label]) => !known.has(label));
  return {
    ...rest,
    id: run.id,
    start: main.start ?? other.start ?? null,
    hr: main.hr ?? other.hr ?? null,
    title: main.title || other.title || '',
    extra: [...file, ...ai],
    laps: richerLaps(main.laps, other.laps),
    ...((main.photo ?? other.photo) && { photo: main.photo ?? other.photo }),
    ...(ai.length && { ai: ai.map(([label]) => label) }),
  };
}
const detail = (r) => JSON.stringify([r.src, r.km, r.sec, r.start ?? null, r.hr ?? null, r.title || '', r.extra ?? [], r.laps ?? [], r.ai ?? [], r.photo ?? null]);

export function mergeRuns(existing, incoming) {
  const runs = [...existing];
  let added = 0;
  const filled = new Set();
  for (const run of incoming) {
    const i = runs.findIndex((r) => sameRun(r, run));
    if (i < 0) { runs.push(run); added++; continue; }
    const next = fillIn(runs[i], run);
    if (detail(next) !== detail(runs[i])) { runs[i] = next; if (i < existing.length) filled.add(i); }
  }
  return { runs, added, filled: filled.size, duplicates: incoming.length - added };
}

export const BAR = { kg: 20, lb: 45 };
const PLATES = { kg: [25, 20, 15, 10, 5, 2.5, 1.25], lb: [45, 35, 25, 10, 5, 2.5] };

/** 槓鈴單邊要掛的槓片；rest 是湊不出來的單邊重量 */
export function platesPerSide(weight, unit = 'kg') {
  let rest = (weight - BAR[unit]) / 2;
  const plates = [];
  if (rest < 0) return { plates, rest: 0, belowBar: true };
  for (const p of PLATES[unit]) {
    while (rest >= p - 1e-9) { plates.push(p); rest -= p; }
  }
  return { plates, rest: Math.round(rest * 1000) / 1000, belowBar: false };
}

export const emptyData = () => ({ version: 1, sets: [], runs: [], cardio: [], weights: [], plans: [], customExercises: [], customGroups: {}, lastBackup: null });

const isNum = (n, min, max) => typeof n === 'number' && Number.isFinite(n) && n >= min && n <= max;
const isText = (s, max) => typeof s === 'string' && s.length <= max;
const validSet = (s) => s && isText(s.id, 64) && isDate(s.date) && isText(s.ex, 60) && s.ex !== '' &&
  isNum(s.kg, 0, 2000) && (s.unit == null || s.unit === 'kg' || s.unit === 'lb') &&
  (s.goal == null || (Number.isInteger(s.goal) && isNum(s.goal, 1, 9999))) &&
  (s.rir == null || (Number.isInteger(s.rir) && isNum(s.rir, 0, MAX_RIR))) &&
  (s.drop == null || typeof s.drop === 'boolean') && Number.isInteger(s.reps) && isNum(s.reps, 1, 10000);
const validExtra = (list) => list == null || (Array.isArray(list) && list.every((e) =>
  Array.isArray(e) && e.length === 2 && isText(e[0], 60) && isText(e[1], 60)));
const validLaps = (list) => list == null || (Array.isArray(list) && list.every((l) =>
  l && isNum(l.km, 0, 2000) && isNum(l.sec, 0, 1e7) && (l.hr == null || isNum(l.hr, 1, 300)) &&
  (l.cadence == null || isNum(l.cadence, 1, 400)) && (l.watts == null || isNum(l.watts, 1, 5000))));
const validRun = (r) => r && isText(r.id, 64) && isDate(r.date) && isNum(r.km, 0.001, 2000) &&
  isNum(r.sec, 1, 1e7) && (r.hr == null || isNum(r.hr, 1, 300)) && isText(r.title ?? '', 500) && validExtra(r.extra) && validLaps(r.laps) &&
  (r.ai == null || (Array.isArray(r.ai) && r.ai.every((label) => isText(label, 60)))) &&
  (r.start == null || (isText(r.start, 30) && !Number.isNaN(Date.parse(r.start))));

// ── 健身房的有氧機 ──

export const CARDIO_FIELDS = [
  { key: 'km', label: '距離', ask: '公里', min: 0.01, max: 500, unit: ' km' },
  { key: 'floors', label: '樓層', names: '(?:爬升)?(?:樓層|層數)', ask: '層', min: 1, max: 5000, unit: ' 層' },
  { key: 'steps', label: '步數', names: '總?步數|總?階數', ask: '步', min: 1, max: 200000, unit: ' 步' },
  { key: 'kcal', label: '熱量', names: '熱量|卡路里|消耗(?:熱量|卡路里)?', ask: '大卡', min: 1, max: 10000, unit: ' 大卡' },
  { key: 'hr', label: '平均心率', names: '(?:平均)?心率', min: 30, max: 250, unit: '' },
  { key: 'watts', label: '平均功率', names: '(?:平均)?功率', ask: '瓦', min: 1, max: 2500, unit: ' W' },
  { key: 'cadence', label: '平均轉速', names: '(?:平均)?(?:轉速|槳頻)', ask: '每分鐘', min: 1, max: 300, unit: ' /分' },
  { key: 'level', label: '阻力等級', names: '阻力(?:等級)?|等級|強度', min: 0, max: 100, unit: '' },
  { key: 'incline', label: '坡度', ask: '%', min: 0, max: 60, unit: '%' },
];
/** fields 是這種機器常見的數字；match 用來認 AI 回覆的名稱 */
export const CARDIO = {
  treadmill: { name: '跑步機', match: /跑步機|treadmill/i, fields: ['km', 'kcal', 'hr', 'incline'] },
  bike: { name: '飛輪／健身車', match: /飛輪|健身車|單車|腳踏車|bike|cycl/i, fields: ['km', 'kcal', 'hr', 'watts', 'cadence', 'level'] },
  stairs: { name: '登高機', match: /登高|登階|樓梯|爬梯|stair|step|climb/i, fields: ['floors', 'steps', 'kcal', 'hr', 'level'] },
  elliptical: { name: '橢圓機', match: /橢圓|滑步|太空漫步|ellip|cross/i, fields: ['km', 'steps', 'kcal', 'hr', 'level'] },
  rower: { name: '划船機', match: /划船|row/i, fields: ['km', 'kcal', 'hr', 'watts', 'cadence'] },
  other: { name: '其他有氧', match: /其他/, fields: ['km', 'kcal', 'hr', 'level'] },
};
const validCardio = (c) => c && isText(c.id, 64) && c.id !== '' && isDate(c.date) && Object.hasOwn(CARDIO, c.type) && isNum(c.sec, 1, 86400) &&
  CARDIO_FIELDS.every((f) => c[f.key] == null || isNum(c[f.key], f.min, f.max));
export const cardioDetail = (c) => CARDIO_FIELDS.filter((f) => c[f.key] != null).map((f) => (f.unit ? `${c[f.key]}${f.unit}` : `${f.label} ${c[f.key]}`)).join('・');
export const cardioLine = (c) => `${CARDIO[c.type].name}・${formatDuration(c.sec)}`;

/** 菜單一天一份；kg 沒填代表重量由使用者自己決定 */
export const PLAN_MAX = { items: 20, sets: 20, reps: 100, note: 500, itemNote: 200 };
const validPlanItem = (i) => i && isText(i.ex, 60) && i.ex !== '' && (i.kg == null || isNum(i.kg, 0, 2000)) &&
  (i.unit == null || i.unit === 'kg' || i.unit === 'lb') && Number.isInteger(i.sets) && isNum(i.sets, 1, PLAN_MAX.sets) &&
  Number.isInteger(i.reps) && isNum(i.reps, 1, PLAN_MAX.reps) && (i.note == null || isText(i.note, PLAN_MAX.itemNote));
const validPlan = (p) => p && isDate(p.date) && (p.note == null || isText(p.note, PLAN_MAX.note)) &&
  Array.isArray(p.items) && isNum(p.items.length, 1, PLAN_MAX.items) && p.items.every(validPlanItem);

/** 體重以外可以不填的身體數值 */
export const BODY_FIELDS = [
  { key: 'fat', label: '體脂率', min: 1, max: 80 },
  { key: 'muscle', label: '骨骼肌重', min: 1, max: 150 },
  { key: 'visceral', label: '內臟脂肪', min: 1, max: 60 },
  { key: 'bmr', label: '基礎代謝', min: 300, max: 6000 },
];
const validWeight = (w) => w && isText(w.id, 64) && isDate(w.date) && isNum(w.kg, 1, 1000) &&
  BODY_FIELDS.every((f) => w[f.key] == null || isNum(w[f.key], f.min, f.max)) && (w.photo == null || isText(w.photo, 64));

/** 和上次的差距，並寫出上次是哪一天；w 來自 weightHistory，第一筆沒有上次，回傳空字串 */
export function changeText(w) {
  const compare = (n, unit, since) => (n === 0 ? `${since ? `和${since}` : ''}一樣` : `${since ? `比${since}` : ''}${n > 0 ? '增加' : '減少'} ${Math.abs(n)}${unit}`);
  return [
    w.change !== null && compare(w.change, ' kg', `上次 ${formatDate(w.prev)}`),
    // 上次沒量體脂時，是和更早的那次比，要另外寫日期
    w.fatChange !== null && `體脂${compare(w.fatChange, '%', w.fatPrev === w.prev ? '' : ` ${formatDate(w.fatPrev)}`)}`,
  ].filter(Boolean).join('・');
}

export const groupBy = (list, key) => {
  const map = new Map();
  for (const x of list) map.has(x[key]) ? map.get(x[key]).push(x) : map.set(x[key], [x]);
  return map;
};

/** 月曆的格子，從星期日開始；1 號之前用 null 補滿。month 是 YYYY-MM */
export function monthDays(month) {
  const [year, m] = month.split('-').map(Number);
  const count = new Date(year, m, 0).getDate();
  return [...Array(new Date(year, m - 1, 1).getDay()).fill(null),
    ...Array.from({ length: count }, (_, i) => `${month}-${pad(i + 1)}`)];
}

export const formatBody = (w) => `${w.kg} kg${w.fat == null ? '' : `，體脂 ${w.fat}%`}`;
export const formatInBody = (w) => [
  w.muscle == null ? '' : `骨骼肌 ${w.muscle} kg`,
  w.visceral == null ? '' : `內臟脂肪 ${w.visceral}`,
  w.bmr == null ? '' : `基礎代謝 ${w.bmr} 大卡`,
].filter(Boolean).join('・');

export const INBODY_QUESTION = `請讀這張 InBody 報告的數字，只用下面的格式回覆，一行一個。看不清楚的寫「看不清楚」，不要猜。不用寫出姓名或其他個人資料。

日期：YYYY-MM-DD
體重：（kg）
體脂率：（%）
骨骼肌重：（kg）
內臟脂肪：（級）
基礎代謝：（大卡）`;

/** 去掉 AI 回覆的排版符號；1,650 是千分位，5,05 是 Garmin 中文版的小數點 */
const plainReply = (text) => String(text ?? '').normalize('NFKC').replace(/[*_`]/g, ' ')
  .replace(/(\d),(?=\d{3}(?!\d))/g, '$1').replace(/(\d),(?=\d)/g, '$1.');

/** 從 AI 的回覆找出 InBody 數值；找不到或明顯不合理的就略過 */
export function parseInBody(text) {
  const plain = plainReply(text).replace(/\|/g, ' ');
  const pick = (name, min, max) => {
    const n = Number(plain.match(new RegExp(`(?:${name})[^\\d\\n-]{0,16}(\\d+(?:\\.\\d+)?)`, 'i'))?.[1] ?? NaN);
    return n >= min && n <= max ? n : null;
  };
  const day = plain.match(/(\d{4})\s*[-/.年]\s*(\d{1,2})\s*[-/.月]\s*(\d{1,2})/);
  const date = day ? `${day[1]}-${pad(day[2])}-${pad(day[3])}` : null;
  const names = { fat: '體脂肪?率|體脂肪?百分比|PBF', muscle: '骨骼肌(?:肉)?重?量?|SMM', visceral: '內臟脂肪(?:級別|等級|程度)?', bmr: '基礎代謝(?:率|量)?|BMR' };
  return {
    kg: pick('體重', 20, 400), date: date && isDate(date) ? date : null,
    ...Object.fromEntries(BODY_FIELDS.map((f) => [f.key, pick(names[f.key], f.min, f.max)])),
  };
}

// ── 請 AI 讀 Garmin 截圖或連結 ─────────────────────────────

/** 整趟的數據；label 是存下來的名稱，和 Garmin 檔案匯入的一致 */
export const RUN_FIELDS = [
  { key: 'hr', label: '平均心率', min: 30, max: 250, unit: '' },
  { key: 'maxHr', label: '最高心率', names: '最[高大]心率', min: 30, max: 250, unit: '' },
  { key: 'cadence', label: '平均步頻', min: 50, max: 300, unit: '' },
  { key: 'maxCadence', label: '最高步頻', names: '最[高大]步頻', min: 50, max: 400, unit: '' },
  { key: 'watts', label: '平均功率', ask: '瓦', min: 1, max: 2500, unit: ' W' },
  { key: 'maxWatts', label: '最高功率', names: '最[高大]功率', ask: '瓦', min: 1, max: 5000, unit: ' W' },
  { key: 'stride', label: '平均步幅', names: '平均步幅(?:長度)?', ask: '公尺', min: 0.2, max: 4, unit: ' 公尺' },
  { key: 'contact', label: '平均觸地時間', ask: '毫秒', min: 80, max: 600, unit: ' 毫秒' },
  { key: 'bounce', label: '平均垂直振幅', ask: '公分', min: 1, max: 30, unit: ' 公分' },
  { key: 'ratio', label: '平均移動效率', names: '平均(?:移動效率|垂直比例?)', ask: '%', min: 1, max: 30, unit: '%' },
  { key: 'aerobic', label: '有氧訓練效果', names: '有氧(?:訓練效果)?', min: 0, max: 5, unit: '' },
  { key: 'anaerobic', label: '無氧訓練效果', names: '無氧(?:訓練效果)?', min: 0, max: 5, unit: '' },
  { key: 'load', label: '運動負荷', names: '(?:運動|訓練)負荷', min: 1, max: 2000, unit: '' },
  { key: 'climb', label: '總爬升', ask: '公尺', min: 0, max: 20000, unit: ' 公尺' },
  { key: 'calories', label: '卡路里', names: '(?:總消耗)?卡路里', min: 1, max: 20000, unit: '' },
];

/** 從分享文字裡找出 Garmin 的連結 */
export const garminLink = (text) => String(text).match(/https:\/\/(?:connect\.garmin\.(?:com|cn)|gar\.mn)\/[\w\-./?=&%]+/)?.[0] ?? null;

export const runQuestion = (today, link) => `請讀${link ? '下面連結或' : ''}截圖裡這次跑步的數字，只用下面的格式回覆，一行一個。沒有或看不清楚的寫「沒有」，不要猜，也不要自己計算。${link ? '如果連結打不開，請直接說打不開。' : ''}不用寫出姓名或地點。今天是 ${dayLabel(today)}，日期沒有寫年份就用最近的一次。
${link ? `\n${link}\n` : ''}
日期：YYYY-MM-DD
距離：（公里）
時間：（時:分:秒）
平均配速：（每公里 分:秒）
${RUN_FIELDS.map((f) => `${f.label}：${f.ask ? `（${f.ask}）` : ''}`).join('\n')}`;

/** 22:20、1:05:30、22 分 20 秒 → 秒數；看不懂回傳 NaN */
export function parseTime(text) {
  const t = String(text ?? '').normalize('NFKC');
  const colon = t.match(/(?:(\d+):)?(\d{1,3}):(\d{2}(?:\.\d+)?)/);
  if (colon) return Number(colon[1] ?? 0) * 3600 + Number(colon[2]) * 60 + Number(colon[3]);
  const words = t.match(/(?:(\d+)\s*(?:小時|時))?\s*(?:(\d+)\s*分鐘?)?\s*(?:(\d+(?:\.\d+)?)\s*秒)?/g)?.find((m) => /\d/.test(m));
  const [h, m, s] = ['(?:小時|時)', '分', '秒'].map((unit) => Number(words?.match(new RegExp(`(\\d+(?:\\.\\d+)?)\\s*${unit}`))?.[1] ?? 0));
  return h * 3600 + m * 60 + s || NaN;
}

function readDate(text, today) {
  const full = text.match(/(\d{4})\s*[-/.年]\s*(\d{1,2})\s*[-/.月]\s*(\d{1,2})/);
  const short = text.match(/(\d{1,2})\s*[/月]\s*(\d{1,2})/);
  const year = Number(today.slice(0, 4));
  const options = full ? [`${full[1]}-${pad(full[2])}-${pad(full[3])}`]
    : short ? [year, year - 1].map((y) => `${y}-${pad(short[1])}-${pad(short[2])}`) : [];
  return options.find((d) => isDate(d) && d <= today) ?? null;
}

/** 把 AI 一行一個的回覆整理好；names 是欄位名稱的正規式，找不到或明顯不合理的就是 null */
function readReply(text) {
  const lines = new Map();
  for (const raw of plainReply(text).split('\n')) {
    const line = raw.replace(/^[\s|\-•·>#]*(?:\d+[.)、]\s*)?/, '');
    const [, key, value] = line.match(/^([^\d:|=]+)[:|=]?\s*(.*)$/) ?? [];
    const name = key?.replace(/\([^)]*\)?/g, '').replace(/\s/g, '');
    if (name && /\d/.test(value) && !lines.has(name)) lines.set(name, value);
  }
  const find = (names) => [...lines].find(([name]) => new RegExp(`^(?:${names})$`).test(name))?.[1] ?? '';
  const between = (n, min, max) => (n >= min && n <= max ? n : null);
  return {
    find,
    pick: (names, min, max) => between(Number(find(names).match(/\d+(?:\.\d+)?/)?.[0] ?? NaN), min, max),
    time: (names, min, max) => between(parseTime(find(names)), min, max),
  };
}

/** 從 AI 的回覆找出跑步數據 */
export function parseRunReply(text, today) {
  const { find, pick, time } = readReply(text);
  return {
    date: readDate(find('日期'), today), km: pick('總?距離', 0.1, 500), sec: time('總?時間', 1, 360000), pace: time('平均配速', 60, 3600),
    ...Object.fromEntries(RUN_FIELDS.map((f) => [f.key, pick(f.names ?? f.label, f.min, f.max)])),
  };
}

export const CARDIO_QUESTION = `請讀這張健身房有氧機結束畫面的數字，只用下面的格式回覆，一行一個。畫面上沒有或看不清楚的寫「沒有」，不要猜，也不要自己計算。

機器：（${Object.values(CARDIO).map((t) => t.name).join('、')}，選一個；看不出來寫「不確定」）
時間：（時:分:秒，運動的總時間）
${CARDIO_FIELDS.map((f) => `${f.label}：${f.key === 'km' ? '（公里；畫面是英里就在數字後面寫「英里」）' : f.ask ? `（${f.ask}）` : ''}`).join('\n')}`;

/** 從 AI 的回覆找出有氧機的數字；type 認不出來是 null */
export function parseCardioReply(text) {
  const { find, pick, time } = readReply(text);
  const machine = plainReply(text).match(/(?:機器|器材|機型)[^:\n|]*[:|]\s*([^\n|]+)/)?.[1] ?? '';
  const values = Object.fromEntries(CARDIO_FIELDS.map((f) => [f.key, pick(f.names ?? f.label, f.min, f.max)]));
  const distance = find('總?距離');
  const said = Number(distance.match(/\d+(?:\.\d+)?/)?.[0] ?? NaN);
  const km = /英里|哩|\bmi/i.test(distance) ? said * 1.609344 : /公里|km/i.test(distance) || !/公尺|\d\s*m\b/i.test(distance) ? said : said / 1000;
  return {
    ...values, type: Object.keys(CARDIO).find((key) => CARDIO[key].match.test(machine)) ?? null,
    km: km >= 0.01 && km <= 500 ? Math.round(km * 100) / 100 : null, sec: time('(?:總|運動)?時間', 1, 86400),
  };
}

// ── 推算 1RM（Epley 公式：重量 ×（1 + 次數 ÷ 30））──

export const MAX_RM_REPS = 10; // 次數越多誤差越大，超過就不估
/** rir 是還能再做幾下；4 代表「4 下以上」，不知道確切次數所以不估 */
export function oneRepMax(kg, reps, rir = 0) {
  const total = reps + (rir ?? 0);
  if (!(kg > 0) || !Number.isInteger(reps) || reps < 1 || rir === MAX_RIR || total > MAX_RM_REPS) return null;
  return total === 1 ? kg : kg * (1 + total / 30);
}

/** 每個動作推算出來最高的一組；降重接著做的部分已經累了，不拿來估 */
export function bestLifts(sets, skip = new Set()) {
  const best = new Map();
  for (const set of sets) {
    const max = set.drop || skip.has(set.ex) ? null : oneRepMax(set.kg, set.reps, set.rir);
    if (max !== null && max >= (best.get(set.ex)?.max ?? 0)) best.set(set.ex, { max, set });
  }
  return [...best.values()].sort((a, b) => b.max - a.max);
}

export const trainingLoads = (max, unit) => [90, 85, 80, 75, 70].map((percent) => {
  const step = unit === 'lb' ? 5 : 2.5;
  return { percent, load: Math.round((fromKg(max, unit) * percent) / 100 / step) * step, reps: Math.round(30 * (100 / percent - 1)) };
});

export function addDays(ymd, days) {
  const d = asDate(ymd);
  d.setDate(d.getDate() + days);
  return localDate(d);
}

export const escapeHtml = (s) => String(s).replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);

export const isSunday = (ymd) => asDate(ymd).getDay() === 0;

/** 今天是週日就回傳今天，否則回傳接下來的週日 */
export function nextSunday(ymd) {
  const d = asDate(ymd);
  d.setDate(d.getDate() + ((7 - d.getDay()) % 7));
  return localDate(d);
}

/** 由新到舊，附上和前一次量測的差距（第一筆是 null） */
export function weightHistory(weights) {
  const sorted = [...weights].sort((a, b) => (a.date < b.date ? 1 : -1));
  return sorted.map((w, i) => {
    const before = sorted[i + 1];
    const fatBefore = w.fat == null ? undefined : sorted.slice(i + 1).find((x) => x.fat != null);
    return {
      ...w,
      change: before ? round(w.kg - before.kg, 1) : null, prev: before?.date,
      fatChange: fatBefore ? round(w.fat - fatBefore.fat, 1) : null, fatPrev: fatBefore?.date,
    };
  });
}

/** 驗證備份內容；任何一筆不對就整份拒絕，避免悄悄漏資料 */
export function parseBackup(text) {
  let data;
  try { data = JSON.parse(text); } catch { throw new Error('這不是有效的備份檔'); }
  if (data?.version !== 1 || !Array.isArray(data.sets) || !Array.isArray(data.runs)) {
    throw new Error('這不是這個 app 的備份檔');
  }
  const weights = data.weights ?? []; // 舊版備份沒有體重
  const plans = data.plans ?? []; // 舊版備份沒有菜單
  if (!Array.isArray(weights) || !weights.every(validWeight) || !Array.isArray(plans) || !plans.every(validPlan) ||
      !data.sets.every(validSet) || !data.runs.every(validRun)) throw new Error('備份檔內容有損壞');
  const custom = Array.isArray(data.customExercises) ? data.customExercises : [];
  const cardio = data.cardio ?? [];
  if (!Array.isArray(cardio) || !cardio.every(validCardio)) throw new Error('備份檔內容有損壞');
  return {
    ...emptyData(), sets: data.sets, runs: data.runs, cardio, weights, plans,
    customExercises: custom.filter((n) => isText(n, 60) && n),
    customGroups: Object.fromEntries(Object.entries(data.customGroups ?? {}).filter(([n, g]) => isText(n, 60) && isText(g, 20))),
    lastBackup: isText(data.lastBackup, 30) ? data.lastBackup : null,
  };
}

/** 還原是合併：保留手機上現有紀錄，只補上缺的 */
export function mergeBackup(current, backup) {
  const ids = new Set(current.sets.map((s) => s.id));
  const newSets = backup.sets.filter((s) => !ids.has(s.id));
  const weighed = new Set(current.weights.map((w) => w.date)); // 一天一筆，以手機上的為準
  const newWeights = backup.weights.filter((w) => !weighed.has(w.date));
  const planned = new Set(current.plans.map((p) => p.date));
  const cardioIds = new Set(current.cardio.map((c) => c.id));
  const newCardio = backup.cardio.filter((c) => !cardioIds.has(c.id));
  const runIds = new Set(current.runs.map((r) => r.id));
  const merged = mergeRuns(current.runs, backup.runs.filter((r) => !runIds.has(r.id)));
  return {
    data: {
      ...current,
      sets: [...current.sets, ...newSets],
      runs: merged.runs,
      cardio: [...current.cardio, ...newCardio],
      weights: [...current.weights, ...newWeights],
      plans: [...current.plans, ...backup.plans.filter((p) => !planned.has(p.date))],
      customExercises: [...new Set([...current.customExercises, ...backup.customExercises])],
      customGroups: { ...backup.customGroups, ...current.customGroups },
    },
    sets: newSets.length,
    runs: merged.added,
    cardio: newCardio.length,
    weights: newWeights.length,
  };
}

/** 休息結束後繼續顯示超過的時間，10 分鐘後自動收起 */
const REST_LINGER = 600;
export function restView({ endAt, total }, now) {
  if (endAt === null) return { phase: 'idle' };
  const left = (endAt - now) / 1000;
  if (left > 0) return { phase: 'running', left: Math.ceil(left), ratio: Math.min(1, left / total) };
  const over = Math.floor((now - endAt) / 1000);
  if (over < REST_LINGER) return { phase: 'done', over, ratio: 0 };
  return { phase: 'idle' };
}

export const DEFAULT_QUESTION = '請看看我最近的訓練，給我下週的安排建議。';

const dayLabel = (ymd) => `${ymd}（${'日一二三四五六'[asDate(ymd).getDay()]}）`;

const lapList = (laps, key, label) => (laps?.length > 1 && laps.some((l) => l[key])
  ? `${label} ${laps.map((l) => l[key] ?? '–').join('、')}` : '');

/** 把一段日期內的紀錄寫成 AI 看得懂的文字，每種一段 */
export function recordSections(data, { from, to, lifts, runs, weights }) {
  const recent = (list) => list.filter((x) => x.date >= from && x.date <= to)
    .sort((a, b) => ((a.start ?? a.date) < (b.start ?? b.date) ? -1 : (a.start ?? a.date) > (b.start ?? b.date) ? 1 : 0));
  const section = (title, lines) => `## ${title}\n${lines.length ? lines.join('\n') : '這段期間沒有紀錄'}`;
  const parts = [];
  if (lifts) {
    const days = new Map();
    for (const s of recent(data.sets)) {
      if (!days.has(s.date)) days.set(s.date, new Map());
      const day = days.get(s.date);
      day.set(s.ex, [...(day.get(s.ex) ?? []), s]);
    }
    parts.push(section('重訓（重量×次數，每項是一組；5/8 是目標 8 下、完成 5 下；餘2 是做完還能再做 2 下，餘0 是力竭，沒寫就是沒記錄；→ 是同一組中途降重續做；lb 是磅）', [...days].map(([date, day]) =>
      `- ${dayLabel(date)}：${[...day].map(([ex, sets]) => `${ex} ${formatSets(sets)}`).join('；')}`)));
  }
  if (runs) {
    parts.push(section('跑步', recent(data.runs).map((r) => `- ${dayLabel(r.date)}：` + [
      r.src === 'machine' ? '跑步機' : '', `${formatKm(r.km)} km`, formatDuration(r.sec), `配速 ${formatPace(r.sec, r.km)}`,
      r.hr ? `平均心率 ${r.hr}` : '',
      r.laps?.length > 1 ? `每圈配速 ${r.laps.map((l) => formatPace(l.sec, l.km)).join('、')}` : '',
      lapList(r.laps, 'hr', '每圈心率'), lapList(r.laps, 'cadence', '每圈步頻'), lapList(r.laps, 'watts', '每圈功率（瓦）'),
    ].filter(Boolean).join('，'))));
    const cardio = recent(data.cardio);
    if (cardio.length) parts.push(section('其他有氧（健身房機器上顯示的數字，熱量是機器估的）', cardio.map((c) => `- ${dayLabel(c.date)}：${[cardioLine(c), cardioDetail(c)].filter(Boolean).join('・')}`)));
  }
  if (weights) parts.push(section('體重、體脂', recent(data.weights).map((w) => `- ${dayLabel(w.date)}：${[formatBody(w), formatInBody(w)].filter(Boolean).join('・')}`)));
  return parts;
}

// ── 菜單 ──

/** 每一項加上 done（當天已做幾組）；同一個動作排了兩次，就照順序算 */
export function planProgress(plan, sets) {
  const left = new Map([...groupBy(sets.filter((s) => s.date === plan.date), 'ex')].map(([ex, list]) => [ex, groupSets(list).length]));
  return plan.items.map((item) => {
    const done = Math.min(left.get(item.ex) ?? 0, item.sets);
    left.set(item.ex, (left.get(item.ex) ?? 0) - done);
    return { ...item, done };
  });
}
/** 這個動作剛好做完菜單上的組數，回傳那一項；還沒做完，或已經多做了，就是 undefined */
export function planFinished(plan, sets, ex) {
  const done = groupSets(sets.filter((s) => s.date === plan?.date && s.ex === ex)).length;
  let total = 0;
  return plan?.items.find((i) => i.ex === ex && (total += i.sets) === done);
}
export const planName = (i) => (i.kg == null ? i.ex : `${i.ex}　${formatLoad(i)}`);
export const planAmount = (i) => `${i.sets} 組 × ${i.reps} 下`;

/** 寫成 AI 看得懂的文字 */
export const planText = (plan, sets) => [`## ${dayLabel(plan.date)}`, ...(plan.note ? [`備註：${plan.note}`] : []),
  ...planProgress(plan, sets).map((i) => `- ${i.ex}，${i.kg == null ? '重量自己決定' : formatLoad(i)}，${planAmount(i)}（已做 ${i.done} 組）${i.note ? `：${i.note}` : ''}`),
].join('\n');

/** 組出要貼給 AI 的文字；weeks 為 0 代表全部。不含跑步標題，因為 Garmin 會把地名放進去 */
export function buildPrompt(data, { today, question, weeks, lifts, runs, weights }) {
  const first = asDate(today);
  first.setDate(first.getDate() - weeks * 7 + 1);
  const from = weeks ? localDate(first) : '';
  const parts = [
    `以下是我的運動紀錄，今天是 ${dayLabel(today)}。請根據紀錄用繁體中文回答最後的問題，資料不夠判斷時請直接問我。`,
    `範圍：${weeks ? `${from} 到 ${today}` : '全部紀錄'}`,
  ];
  parts.push(...recordSections(data, { from, to: today, lifts, runs, weights }));
  parts.push(`## 我的問題\n${question.trim() || DEFAULT_QUESTION}`);
  return parts.join('\n\n');
}
