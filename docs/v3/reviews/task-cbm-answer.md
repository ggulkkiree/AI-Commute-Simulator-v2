`Date`와 `Math.random` 없이 `at`(ms) 기반 순수 KST 달력·주 계산(`weekOf`)으로 구현한 CBM 계산 엔진과 `node:test` 테스트(20개)입니다.

### src/engine/cbm.js
```js
const KST_OFFSET_MS = 9 * 60 * 60 * 1000;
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

function aimYAt(aimLine, i) {
  return aimLine.from.y + aimSlopeOf(aimLine) * (i - aimLine.from.i);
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
  if (trend && trend.n >= 6 && trend.slope < aimSlope * 0.5) {
    return { ...DECISIONS.change_teaching };
  }
  const recent4 = phasePoints.slice(-4);
  if (recent4.every((p) => p.total > aimYAt(aimLine, p.i) + EPS)) {
    return { ...DECISIONS.raise_goal };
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
  const str = String(value);
  if (str.includes(',') || str.includes('"') || str.includes('\n') || str.includes('\r')) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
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
```

### tests/engine/cbm.test.js
```js
import test from 'node:test';
import assert from 'node:assert/strict';
import { cbmSeries, masteryMap, weakAreas, recordsToCsv, weekOf } from '../../src/engine/cbm.js';

const MIN_MS = 60_000;
const HOUR_MS = 3_600_000;
const DAY_MS = 86_400_000;
// 2025-12-06T00:00:00Z (토요일)
const BASE_UTC = 1_764_979_200_000;

function rec(overrides = {}) {
  return {
    at: BASE_UTC,
    targetId: 'INT',
    level: 2,
    support: 'na',
    companyId: 'sunshine-bakery',
    cbm: true,
    total: 80,
    errorFree: false,
    isFullSequence: true,
    excluded: false,
    areaScores: { time: 3, prep: 2, walk: 3, board: 2, alight: 3, problem: 2, work: 3 },
    ...overrides,
  };
}

function makeSeries(totals) {
  return totals.map((total, idx) => rec({ at: BASE_UTC + idx * DAY_MS, total }));
}

test('cbmSeries: 기초선 중앙값(홀수 3개) 및 비정렬 입력 시간순 정렬', () => {
  const input = [
    rec({ at: BASE_UTC + 2 * DAY_MS, total: 60 }),
    rec({ at: BASE_UTC, total: 70 }),
    rec({ at: BASE_UTC + DAY_MS, total: 50 }),
  ];
  const res = cbmSeries(input);
  assert.deepEqual(res.baseline, { median: 60, count: 3, complete: true });
  assert.deepEqual(res.points.map((p) => [p.i, p.total]), [[1, 70], [2, 50], [3, 60]]);
  assert.equal(res.yMax, 100);
});

test('cbmSeries: 기초선 중앙값(짝수 4개)', () => {
  const res = cbmSeries(makeSeries([50, 80, 60, 70]), { baselineCount: 4 });
  assert.deepEqual(res.baseline, { median: 65, count: 4, complete: true });
});

test('cbmSeries: 기초선 3개 미만이면 complete false, 빈 배열이면 median null', () => {
  const two = cbmSeries(makeSeries([60, 70]));
  assert.deepEqual(two.baseline, { median: 65, count: 2, complete: false });
  assert.equal(two.aimLine, null);

  const empty = cbmSeries([]);
  assert.deepEqual(empty.baseline, { median: null, count: 0, complete: false });
  assert.equal(empty.decision.code, 'need_data');
});

test('cbmSeries: 목표선(aimLine) 양 끝 계산 및 조건 미충족 시 null', () => {
  const res = cbmSeries(makeSeries([40, 60, 50]), { goal: { total: 80, byIndex: 9 } });
  assert.deepEqual(res.aimLine, { from: { i: 3, y: 50 }, to: { i: 9, y: 80 } });

  const noGoal = cbmSeries(makeSeries([40, 60, 50]));
  assert.equal(noGoal.aimLine, null);

  const incomplete = cbmSeries(makeSeries([40, 60]), { goal: { total: 80, byIndex: 9 } });
  assert.equal(incomplete.aimLine, null);
});

test('cbmSeries: 추세선 최소제곱 기울기·절편·양 끝과 3개 미만 null', () => {
  // 기초선 3개(중앙값 50) + 중재 4개: y = 3*i + 40
  const res = cbmSeries(makeSeries([40, 50, 60, 52, 55, 58, 61]));
  assert.deepEqual(res.trend, {
    slope: 3,
    intercept: 40,
    from: { i: 4, y: 52 },
    to: { i: 7, y: 61 },
    n: 4,
  });

  const short = cbmSeries(makeSeries([40, 50, 60, 52, 55]));
  assert.equal(short.trend, null);
});

test('cbmSeries: 위상 변경 후 마지막 위상 점들만 추세 계산 및 중재 위상 포함', () => {
  // i=1..3 기초선, i=4..6 중재(기울기 5), i=7..9 전략 변경(y = 10*i - 10)
  const records = makeSeries([40, 50, 60, 40, 45, 50, 60, 70, 80]);
  const res = cbmSeries(records, {
    phaseChanges: [{ at: records[6].at, label: '지원 변경' }],
  });
  assert.deepEqual(res.phases, [
    { startI: 4, label: '중재' },
    { startI: 7, label: '지원 변경' },
  ]);
  assert.deepEqual(res.trend, {
    slope: 10,
    intercept: -10,
    from: { i: 7, y: 60 },
    to: { i: 9, y: 80 },
    n: 3,
  });
});

test('cbmSeries: 4점 규칙 — 최근 4개 모두 목표선 위(raise_goal)', () => {
  // 목표선: (3,50)->(9,80), i=4..7 목표값 = 55,60,65,70
  const res = cbmSeries(makeSeries([50, 50, 50, 60, 65, 70, 75]), {
    goal: { total: 80, byIndex: 9 },
  });
  assert.deepEqual(res.decision, { code: 'raise_goal', text: '목표를 올려도 좋아요.' });
});

test('cbmSeries: 4점 규칙 — 최근 4개 모두 목표선 아래(change_teaching)', () => {
  const res = cbmSeries(makeSeries([50, 50, 50, 50, 55, 60, 65]), {
    goal: { total: 80, byIndex: 9 },
  });
  assert.deepEqual(res.decision, {
    code: 'change_teaching',
    text: '가르치는 방법을 바꿔 볼 때예요.',
  });
});

test('cbmSeries: 4점 규칙 — 목표선 위아래 섞임(keep)', () => {
  const res = cbmSeries(makeSeries([50, 50, 50, 60, 55, 70, 65]), {
    goal: { total: 80, byIndex: 9 },
  });
  assert.deepEqual(res.decision, { code: 'keep', text: '지금처럼 계속해요.' });
});

test('cbmSeries: 4점 규칙 — 점 부족 또는 목표선 없음(need_data)', () => {
  const few = cbmSeries(makeSeries([50, 50, 50, 60, 65, 70]), {
    goal: { total: 80, byIndex: 9 },
  });
  assert.deepEqual(few.decision, { code: 'need_data', text: '측정이 더 필요해요.' });

  const noGoal = cbmSeries(makeSeries([50, 50, 50, 60, 65, 70, 75]));
  assert.equal(noGoal.decision.code, 'need_data');
});

test('cbmSeries: 기울기 규칙 — 최근 6개 이상이고 기울기 < 목표 기울기×0.5이면 change_teaching 우선', () => {
  // 목표선 기울기 5 (절반 2.5), 중재 6개(i=4..9)는 y = i + 66 (기울기 1), 최근 4개는 위/위/아래/아래(섞임)
  const res = cbmSeries(makeSeries([50, 50, 50, 70, 71, 72, 73, 74, 75]), {
    goal: { total: 80, byIndex: 9 },
  });
  assert.equal(res.trend.slope, 1);
  assert.equal(res.trend.n, 6);
  assert.equal(res.decision.code, 'change_teaching');
});

test('cbmSeries: 기울기 규칙 — 최근 5개면 기울기가 낮아도 4점 규칙을 따른다', () => {
  // 중재 5개(i=4..8), 최근 4개(i=5..8)는 71>60, 72>65, 73>70, 74<75(섞임)
  const res = cbmSeries(makeSeries([50, 50, 50, 70, 71, 72, 73, 74]), {
    goal: { total: 80, byIndex: 9 },
  });
  assert.equal(res.trend.n, 5);
  assert.equal(res.decision.code, 'keep');
});

test('cbmSeries: excluded, total null, isFullSequence false, 비CBM, 비통합 기록 제외', () => {
  const records = [
    rec({ at: BASE_UTC, total: 50 }),
    rec({ at: BASE_UTC + DAY_MS, total: 99, excluded: true }),
    rec({ at: BASE_UTC + 2 * DAY_MS, total: null }),
    rec({ at: BASE_UTC + 3 * DAY_MS, total: 88, isFullSequence: false }),
    rec({ at: BASE_UTC + 4 * DAY_MS, total: 77, cbm: false }),
    rec({ at: BASE_UTC + 5 * DAY_MS, total: 66, targetId: 'E1' }),
    rec({ at: BASE_UTC + 6 * DAY_MS, total: 60 }),
    rec({ at: BASE_UTC + 7 * DAY_MS, total: 70 }),
  ];
  const res = cbmSeries(records);
  assert.deepEqual(res.points.map((p) => p.total), [50, 60, 70]);
  assert.deepEqual(res.baseline, { median: 60, count: 3, complete: true });
});

test('masteryMap: 3상태(none, practicing, mastered) 판정', () => {
  const records = [
    // E1 Lv.1: 최근 3회 모두 >=80, errorFree 1회 -> mastered
    rec({ at: BASE_UTC, targetId: 'E1', level: 1, total: 60, cbm: false, isFullSequence: false }),
    rec({ at: BASE_UTC + DAY_MS, targetId: 'E1', level: 1, total: 80, errorFree: false, cbm: false }),
    rec({ at: BASE_UTC + 2 * DAY_MS, targetId: 'E1', level: 1, total: 85, errorFree: true, cbm: false }),
    rec({ at: BASE_UTC + 3 * DAY_MS, targetId: 'E1', level: 1, total: 91, errorFree: false, cbm: false }),
    // E2 Lv.2: 최근 3회 중 1회가 80 미만 -> practicing
    rec({ at: BASE_UTC, targetId: 'E2', level: 2, total: 75, errorFree: true, cbm: false }),
    rec({ at: BASE_UTC + DAY_MS, targetId: 'E2', level: 2, total: 90, errorFree: true, cbm: false }),
    rec({ at: BASE_UTC + 2 * DAY_MS, targetId: 'E2', level: 2, total: 85, errorFree: true, cbm: false }),
  ];
  const map = masteryMap(records);
  assert.deepEqual(map.E1[1], { tries: 4, last: 91, recentAvg: 85, state: 'mastered' });
  assert.deepEqual(map.E2[2], { tries: 3, last: 85, recentAvg: 83, state: 'practicing' });
  assert.deepEqual(map.E8[3], { tries: 0, last: null, recentAvg: null, state: 'none' });
});

test('masteryMap: errorFree 없거나 window 미만이면 practicing 유지 및 excluded 제외', () => {
  const records = [
    // E3 Lv.1: 3회 모두 90점이지만 errorFree 없음
    rec({ at: BASE_UTC, targetId: 'E3', level: 1, total: 90, errorFree: false }),
    rec({ at: BASE_UTC + DAY_MS, targetId: 'E3', level: 1, total: 90, errorFree: false }),
    rec({ at: BASE_UTC + 2 * DAY_MS, targetId: 'E3', level: 1, total: 90, errorFree: false }),
    rec({ at: BASE_UTC + 3 * DAY_MS, targetId: 'E3', level: 1, total: 100, errorFree: true, excluded: true }),
    // E4 Lv.1: 2회만 있음(window=3 미만)
    rec({ at: BASE_UTC, targetId: 'E4', level: 1, total: 95, errorFree: true }),
    rec({ at: BASE_UTC + DAY_MS, targetId: 'E4', level: 1, total: 100, errorFree: true }),
  ];
  const map = masteryMap(records, { targets: ['E3', 'E4'], levels: [1] });
  assert.equal(map.E3[1].tries, 3);
  assert.equal(map.E3[1].state, 'practicing');
  assert.equal(map.E4[1].state, 'practicing');
});

test('weakAreas: 최근 lastN개만 집계, excluded 제외, 소수 1자리, 낮은 순 정렬', () => {
  const records = [
    // 오래된 기록 (lastN=3에서 제외되어야 함)
    rec({ at: BASE_UTC, areaScores: { time: 0, prep: 0, walk: 0, board: 3, alight: 0, problem: 0, work: 0 } }),
    // 최근 3개
    rec({ at: BASE_UTC + DAY_MS, areaScores: { time: 3, prep: 2, walk: 3, board: 1, alight: 2, problem: 2, work: 3 } }),
    rec({ at: BASE_UTC + 2 * DAY_MS, areaScores: { time: 3, prep: 2, walk: 2, board: 1, alight: 3, problem: 1, work: 3 } }),
    rec({ at: BASE_UTC + 3 * DAY_MS, excluded: true, areaScores: { time: 0, prep: 0, walk: 0, board: 3, alight: 0, problem: 3, work: 0 } }),
    rec({ at: BASE_UTC + 4 * DAY_MS, areaScores: { time: 3, prep: 1, walk: 3, board: 2, alight: 3, problem: 2, work: 2 } }),
  ];
  const areas = weakAreas(records, { lastN: 3 });
  assert.deepEqual(areas[0], { area: 'board', avg: 1.3, n: 3 });
  assert.deepEqual(areas[1], { area: 'prep', avg: 1.7, n: 3 });
  assert.deepEqual(areas[2], { area: 'problem', avg: 1.7, n: 3 });
  assert.deepEqual(areas[areas.length - 1], { area: 'time', avg: 3, n: 3 });
});

test('recordsToCsv: BOM, CRLF, 한글 지원수준, O/X 및 null 점수 처리', () => {
  const csv = recordsToCsv(
    [
      rec({
        at: BASE_UTC, // 2025-12-06T00:00:00Z -> KST 2025-12-06 09:00
        support: 'ga',
        total: null,
        errorFree: true,
        cbm: false,
        excluded: true,
      }),
    ],
    { studentName: '김민수' },
  );
  assert.equal(csv.startsWith('\uFEFF'), true);
  const lines = csv.slice(1).split('\r\n');
  assert.equal(lines.length, 2);
  assert.equal(
    lines[0],
    '날짜,시각,학생,연습,단계,지원수준,회사,점수,무오류,CBM,제외,시간관리,준비,걷기,버스타기,내리기,문제해결,직장',
  );
  assert.equal(
    lines[1],
    '2025-12-06,09:00,김민수,INT,2,가,sunshine-bakery,,O,X,O,3,2,3,2,3,2,3',
  );
});

test('recordsToCsv: 쉼표·큰따옴표·줄바꿈 포함 값 CSV 이스케이프', () => {
  const csv = recordsToCsv(
    [rec({ at: BASE_UTC, support: 'da', companyId: '해빛, "빵집"\n본점' })],
    { studentName: '이, "서연"' },
  );
  const dataRow = csv.slice(1).split('\r\n')[1];
  assert.equal(dataRow.includes('"이, ""서연"""'), true);
  assert.equal(dataRow.includes('"해빛, ""빵집""\n본점"'), true);
  assert.equal(dataRow.includes(',다,'), true);
});

test('recordsToCsv: UTC 자정 직전 기록이 KST로는 다음 날로 변환', () => {
  const utcBeforeMidnight = BASE_UTC + 23 * HOUR_MS + 30 * MIN_MS; // 2025-12-06T23:30:00Z -> KST 2025-12-07 08:30
  const utcAfternoon = BASE_UTC + 15 * HOUR_MS; // 2025-12-06T15:00:00Z -> KST 2025-12-07 00:00
  const csv = recordsToCsv([rec({ at: utcBeforeMidnight }), rec({ at: utcAfternoon })], {
    studentName: '박지훈',
  });
  const lines = csv.slice(1).split('\r\n');
  assert.equal(lines[1].startsWith('2025-12-07,00:00,'), true);
  assert.equal(lines[2].startsWith('2025-12-07,08:30,'), true);
});

test('weekOf: KST 기준 주 시작일 계산(월요일/일요일 시작 및 날짜 경계)', () => {
  // 2025-12-06 09:00 KST (토) -> 월요일 시작 주: 2025-12-01
  assert.equal(weekOf(BASE_UTC), '2025-12-01');
  // 2025-12-06T15:00:00Z = 2025-12-07 00:00 KST (일)
  assert.equal(weekOf(BASE_UTC + 15 * HOUR_MS, 1), '2025-12-01');
  assert.equal(weekOf(BASE_UTC + 15 * HOUR_MS, 0), '2025-12-07');
  // 2025-12-07T15:00:00Z = 2025-12-08 00:00 KST (월)
  assert.equal(weekOf(BASE_UTC + DAY_MS + 15 * HOUR_MS, 1), '2025-12-08');
});
```

### 구현 요약
- **순수 KST 날짜/주 계산**: `Date` 없이 에포크 ms와 그레고리력 공식(`civilFromDays`)만으로 KST `YYYY-MM-DD`, `HH:MM`, `weekOf(at, weekStartsOn = 1)`을 계산합니다.
- **통합 CBM(`cbmSeries`)**: 기초선 중앙값(홀/짝), 목표선, 자동 `'중재'` + 사용자 위상 변경선, 마지막 위상 대상 최소제곱 추세선, 4점 규칙 + 6점 이상 기울기 우선 규칙을 처리합니다.
- **숙달 맵(`masteryMap`) / 약점(`weakAreas`) / CSV(`recordsToCsv`)**: 제외 기록 필터링, 최근 창 기준 숙달 3상태, 최근 `lastN`개 영역 평균 정렬, 엑셀용 UTF-8 BOM(`\uFEFF`)·CRLF·RFC 4180 이스케이프를 지원합니다.
