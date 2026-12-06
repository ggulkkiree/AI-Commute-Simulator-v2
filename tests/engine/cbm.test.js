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
