const KST_OFFSET_MS = 9 * 60 * 60 * 1000;
import { WORK_WHERE } from './workLog.js';
const DAY_MS = 24 * 60 * 60 * 1000;
const EPS = 1e-9;

const DEFAULT_TARGETS = ['E1', 'E2', 'E3', 'E4', 'E5', 'E6', 'E7', 'E8'];
const DEFAULT_LEVELS = [1, 2, 3];
const AREA_KEYS = ['time', 'prep', 'walk', 'board', 'alight', 'problem', 'work'];
const SUPPORT_LABELS = { ga: '가', na: '나', da: '다' };

const DECISIONS = {
  raise_goal: { code: 'raise_goal', text: '목표를 올려도 좋아요.' },
  change_teaching: { code: 'change_teaching', text: '가르치는 방법을 바꿔 볼 때예요.' },
  keep: { code: 'keep', text: '지금처럼 계속해요.' },
  need_data: { code: 'need_data', text: '측정이 더 필요해요.' },
};

const CSV_HEADERS = [
  '날짜', '시각', '학생', '연습', '단계', '지원수준', '회사',
  '점수', '무오류', 'CBM', '제외',
  '시간관리', '준비', '걷기', '버스타기', '내리기', '문제해결', '직장',
];

function pad2(n) {
  return String(n).padStart(2, '0');
}

function pad4(n) {
  return String(n).padStart(4, '0');
}

function civilFromDays(days) {
  const z = days + 719468;
  const era = Math.floor((z >= 0 ? z : z - 146096) / 146097);
  const doe = z - era * 146097;
  const yoe = Math.floor(
    (doe - Math.floor(doe / 1460) + Math.floor(doe / 36524) - Math.floor(doe / 146096)) / 365,
  );
  const y = yoe + era * 400;
  const doy = doe - (365 * yoe + Math.floor(yoe / 4) - Math.floor(yoe / 100));
  const mp = Math.floor((5 * doy + 2) / 153);
  const day = doy - Math.floor((153 * mp + 2) / 5) + 1;
  const month = mp + (mp < 10 ? 3 : -9);
  return { year: y + (month <= 2 ? 1 : 0), month, day };
}

function kstFromAt(at) {
  const kstMs = at + KST_OFFSET_MS;
  const days = Math.floor(kstMs / DAY_MS);
  const msOfDay = kstMs - days * DAY_MS;
  const totalMinutes = Math.floor(msOfDay / 60000);
  const hour = Math.floor(totalMinutes / 60);
  const minute = totalMinutes % 60;
  const { year, month, day } = civilFromDays(days);
  return { days, year, month, day, hour, minute };
}

function formatDate({ year, month, day }) {
  return `${pad4(year)}-${pad2(month)}-${pad2(day)}`;
}

function formatTime({ hour, minute }) {
  return `${pad2(hour)}:${pad2(minute)}`;
}

export function weekOf(at, weekStartsOn = 1) {
  const days = Math.floor((at + KST_OFFSET_MS) / DAY_MS);
  const dow = (((days + 4) % 7) + 7) % 7;
  const start = ((weekStartsOn % 7) + 7) % 7;
  const diff = (dow - start + 7) % 7;
  return formatDate(civilFromDays(days - diff));
}

function medianOf(values) {
  if (values.length === 0) return null;
  const sorted = [...values].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 === 1 ? sorted[mid] : (sorted[mid - 1] + sorted[mid]) / 2;
}

function aimSlopeOf(aimLine) {
  return (aimLine.to.y - aimLine.from.y) / (aimLine.to.i - aimLine.from.i);
}

function aimYAt(aimLine, i) { // 목표 회차를 지나면 목표 점수 그대로 (100점을 넘는 목표가 되지 않게)
  return aimLine.from.y + aimSlopeOf(aimLine) * (Math.min(i, aimLine.to.i) - aimLine.from.i);
}

function computeTrend(pts) {
  const n = pts.length;
  if (n < 3) return null;
  let sumX = 0;
  let sumY = 0;
  for (const p of pts) {
    sumX += p.i;
    sumY += p.total;
  }
  const meanX = sumX / n;
  const meanY = sumY / n;
  let sxx = 0;
  let sxy = 0;
  for (const p of pts) {
    const dx = p.i - meanX;
    sxx += dx * dx;
    sxy += dx * (p.total - meanY);
  }
  const slope = sxx === 0 ? 0 : sxy / sxx;
  const intercept = meanY - slope * meanX;
  const firstI = pts[0].i;
  const lastI = pts[n - 1].i;
  return {
    slope,
    intercept,
    from: { i: firstI, y: slope * firstI + intercept },
    to: { i: lastI, y: slope * lastI + intercept },
    n,
  };
}

function decide(phasePoints, aimLine, trend) {
  if (!aimLine || phasePoints.length < 4) return { ...DECISIONS.need_data };
  const aimSlope = aimSlopeOf(aimLine);
  const recent4 = phasePoints.slice(-4);
  // 네 번 모두 목표선보다 위면 먼저 봄: 계속 100점이면 더 오를 데가 없어 기울기가 0이 됨
  if (recent4.every((p) => p.total > aimYAt(aimLine, p.i) + EPS)) {
    return { ...DECISIONS.raise_goal };
  }
  const onLine = recent4.every((p) => p.total >= aimYAt(aimLine, p.i) - EPS); // 목표선에 닿아 있으면(목표 100점에 100점) 더 오르지 않아도 됨
  if (trend && trend.n >= 6 && trend.slope < aimSlope * 0.5 && !onLine) {
    return { ...DECISIONS.change_teaching };
  }
  if (recent4.every((p) => p.total < aimYAt(aimLine, p.i) - EPS)) {
    return { ...DECISIONS.change_teaching };
  }
  return { ...DECISIONS.keep };
}

export function cbmSeries(records = [], { phaseChanges = [], goal = null, baselineCount = 3 } = {}) {
  const points = (records || [])
    .filter(
      (r) =>
        r &&
        !r.excluded &&
        r.targetId === 'INT' &&
        r.cbm === true &&
        r.total != null &&
        !Number.isNaN(r.total) &&
        r.isFullSequence !== false,
    )
    .sort((a, b) => a.at - b.at)
    .map((r, idx) => ({
      i: idx + 1,
      at: r.at,
      total: r.total,
      level: r.level,
      support: r.support,
      companyId: r.companyId,
    }));

  const basePoints = points.slice(0, baselineCount);
  const baseline = {
    median: medianOf(basePoints.map((p) => p.total)),
    count: basePoints.length,
    complete: baselineCount > 0 && basePoints.length >= baselineCount,
  };

  const aimLine =
    baseline.complete &&
    goal &&
    goal.total != null &&
    goal.byIndex != null &&
    goal.byIndex > baselineCount
      ? {
          from: { i: baselineCount, y: baseline.median },
          to: { i: goal.byIndex, y: goal.total },
        }
      : null;

  const phases = [];
  if (baseline.complete && points.length > baselineCount) {
    phases.push({ startI: baselineCount + 1, label: '중재' });
  }
  const sortedChanges = [...(phaseChanges || [])].sort((a, b) => a.at - b.at);
  for (const pc of sortedChanges) {
    const first = points.find((p) => p.at >= pc.at);
    if (first) phases.push({ startI: first.i, label: pc.label });
  }
  phases.sort((a, b) => a.startI - b.startI);

  let phasePoints = [];
  if (baseline.complete) {
    const startI = phases.reduce((max, ph) => Math.max(max, ph.startI), baselineCount + 1);
    phasePoints = points.filter((p) => p.i >= startI);
  }

  const trend = computeTrend(phasePoints);
  const decision = decide(phasePoints, aimLine, trend);

  return { points, baseline, aimLine, trend, phases, decision, yMax: 100 };
}

export function masteryMap(
  records = [],
  { targets = DEFAULT_TARGETS, levels = DEFAULT_LEVELS, window = 3, masteryTotal = 80 } = {},
) {
  const win = Math.max(1, window);
  const valid = (records || [])
    .filter((r) => r && !r.excluded && r.total != null && !Number.isNaN(r.total))
    .sort((a, b) => a.at - b.at);

  const grouped = new Map();
  for (const r of valid) {
    const key = `${r.targetId}::${r.level}`;
    if (!grouped.has(key)) grouped.set(key, []);
    grouped.get(key).push(r);
  }

  const map = {};
  for (const targetId of targets) {
    map[targetId] = {};
    for (const level of levels) {
      const list = grouped.get(`${targetId}::${level}`) || [];
      if (list.length === 0) {
        map[targetId][level] = { tries: 0, last: null, recentAvg: null, state: 'none' };
        continue;
      }
      const recent = list.slice(-win);
      const sum = recent.reduce((acc, r) => acc + r.total, 0);
      const recentAvg = Math.round(sum / recent.length);
      const mastered =
        recent.length >= win &&
        recent.every((r) => r.total >= masteryTotal) &&
        recent.some((r) => r.errorFree === true);
      map[targetId][level] = {
        tries: list.length,
        last: list[list.length - 1].total,
        recentAvg,
        state: mastered ? 'mastered' : 'practicing',
      };
    }
  }
  return map;
}

export function weakAreas(records = [], { lastN = 5 } = {}) {
  if (lastN <= 0) return [];
  const recent = (records || [])
    .filter((r) => r && !r.excluded)
    .sort((a, b) => a.at - b.at)
    .slice(-lastN);

  const stats = new Map(AREA_KEYS.map((area) => [area, { sum: 0, n: 0 }]));
  for (const r of recent) {
    if (!r.areaScores) continue;
    for (const area of AREA_KEYS) {
      const score = r.areaScores[area];
      if (typeof score === 'number' && !Number.isNaN(score)) {
        const entry = stats.get(area);
        entry.sum += score;
        entry.n += 1;
      }
    }
  }

  const result = [];
  for (const area of AREA_KEYS) {
    const { sum, n } = stats.get(area);
    if (n > 0) {
      result.push({ area, avg: Math.round((sum / n) * 10) / 10, n });
    }
  }
  result.sort((a, b) => a.avg - b.avg);
  return result;
}

function csvCell(value) {
  if (value == null) return '';
  const str = typeof value === 'string' && /^[=+\-@\t\r]/.test(value) ? `'${value}` : String(value);
  if (str.includes(',') || str.includes('"') || str.includes('\n') || str.includes('\r')) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

/** 오픈월드 일 기록(engine/workLog.js) → 엑셀 */
export function workLogToCsv(log = [], { studentName = '', companyName = (id) => id } = {}) {
  const rows = [['날짜', '시각', '학생', '지원 수준', '오픈월드 날', '일터', '무엇', '정확도', '틀림', '힌트 누름', '정답 보여 줌', '걸린 시간(초)', '끝까지']];
  for (const e of log) {
    const kst = kstFromAt(e.at);
    rows.push([formatDate(kst), formatTime(kst), studentName ?? '', SUPPORT_LABELS[e.support] ?? e.support ?? '', e.day, companyName(e.companyId), WORK_WHERE[e.where], e.acc, e.wrong, e.hints, e.shown, e.sec, e.done ? 'O' : 'X']);
  }
  return `\uFEFF${rows.map((row) => row.map(csvCell).join(',')).join('\r\n')}`;
}

export function recordsToCsv(records = [], { studentName = '' } = {}) {
  const sorted = [...(records || [])].filter(Boolean).sort((a, b) => a.at - b.at);
  const rows = [CSV_HEADERS];
  for (const r of sorted) {
    const kst = kstFromAt(r.at);
    const areas = r.areaScores || {};
    rows.push([
      formatDate(kst),
      formatTime(kst),
      studentName ?? '',
      r.targetId ?? '',
      r.level ?? '',
      SUPPORT_LABELS[r.support] ?? r.support ?? '',
      r.companyId ?? '',
      r.total ?? '',
      r.errorFree ? 'O' : 'X',
      r.cbm ? 'O' : 'X',
      r.excluded ? 'O' : 'X',
      ...AREA_KEYS.map((k) => areas[k] ?? ''),
    ]);
  }
  return `\uFEFF${rows.map((row) => row.map(csvCell).join(',')).join('\r\n')}`;
}
