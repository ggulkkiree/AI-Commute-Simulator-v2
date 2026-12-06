import test from 'node:test';
import assert from 'node:assert/strict';
import {
  unsignalizedCrosswalks,
  planTraffic,
  carState,
  decideCross,
  initCrossing,
  crossingReducer,
  crossingSummary,
  planConstruction,
  detourCheck,
  initDetour,
  detourReducer,
  detourSummary,
  fromStreet,
} from '../../src/engine/street.js';

// 2x3 격자 지도 (노드 6개, 신호등 없는 횡단보도 e25 1개)
const GRID_MAP = {
  id: 'grid-2x3',
  nodes: [
    { id: 'n0', x: 0, y: 0 },
    { id: 'n1', x: 100, y: 0 },
    { id: 'n2', x: 200, y: 0 },
    { id: 'n3', x: 0, y: 100 },
    { id: 'n4', x: 100, y: 100 },
    { id: 'n5', x: 200, y: 100 },
  ],
  edges: [
    { id: 'e01', a: 'n0', b: 'n1', kind: 'road' },
    { id: 'e12', a: 'n1', b: 'n2', kind: 'road' },
    { id: 'e03', a: 'n0', b: 'n3', kind: 'road' },
    { id: 'e14', a: 'n1', b: 'n4', kind: 'road' },
    { id: 'e25', a: 'n2', b: 'n5', kind: 'crosswalk' },
    { id: 'e34', a: 'n3', b: 'n4', kind: 'road' },
    { id: 'e45', a: 'n4', b: 'n5', kind: 'road' },
  ],
};

// 우회로가 없는 직선 지도
const LINE_MAP = {
  id: 'line-4',
  nodes: [
    { id: 'a', x: 0, y: 0 },
    { id: 'b', x: 100, y: 0 },
    { id: 'c', x: 200, y: 0 },
    { id: 'd', x: 300, y: 0 },
  ],
  edges: [
    { id: 'ab', a: 'a', b: 'b', kind: 'road' },
    { id: 'bc', a: 'b', b: 'c', kind: 'road' },
    { id: 'cd', a: 'c', b: 'd', kind: 'road' },
  ],
};

test('1. 신호등 없는 횡단보도만 추출한다', () => {
  const mapWithSignal = {
    ...GRID_MAP,
    edges: [...GRID_MAP.edges, { id: 'sig', a: 'n0', b: 'n3', kind: 'crosswalk', signal: 's1' }],
  };
  assert.deepEqual(unsignalizedCrosswalks(mapWithSignal), ['e25']);
});

test('2. planTraffic: 같은 seed면 동일한 일정표를 생성한다', () => {
  const a = planTraffic({ crosswalkIds: ['e25'], level: 'na', seed: 42, durationSec: 120 });
  const b = planTraffic({ crosswalkIds: ['e25'], level: 'na', seed: 42, durationSec: 120 });
  assert.deepEqual(a, b);
  assert.ok(a.e25.length > 0);
});

test('3. planTraffic: 다 수준은 차량 간격이 항상 8초 이상이고 연속 2대가 없다', () => {
  for (let seed = 1; seed <= 5; seed++) {
    const plan = planTraffic({ crosswalkIds: ['e25'], level: 'da', seed, durationSec: 300 });
    const cars = plan.e25;
    assert.ok(cars.length >= 5);
    for (let i = 1; i < cars.length; i++) {
      const clearGap = cars[i].enterAt - (cars[i - 1].enterAt + cars[i - 1].passSec);
      assert.ok(clearGap >= 8 - 1e-6, `clearGap=${clearGap}`);
      assert.ok(cars[i].enterAt - cars[i - 1].enterAt >= 8);
    }
  }
});

test('4. planTraffic: 가 수준은 여러 seed에서 연속 2대(간격 1초) 패턴이 등장하고 3연속은 없다', () => {
  let doubles = 0;
  for (let seed = 1; seed <= 10; seed++) {
    const cars = planTraffic({ crosswalkIds: ['e25'], level: 'ga', seed, durationSec: 300 }).e25;
    for (let i = 1; i < cars.length; i++) {
      const diff = Number((cars[i].enterAt - cars[i - 1].enterAt).toFixed(1));
      if (diff === 1) {
        doubles++;
        if (i >= 2) {
          const prevDiff = Number((cars[i - 1].enterAt - cars[i - 2].enterAt).toFixed(1));
          assert.notEqual(prevDiff, 1);
        }
      }
    }
  }
  assert.ok(doubles > 0);
});

test('5. carState: progress 경계(0, 0.14, 0.15, 0.80, 0.81)의 위험·안전 판정', () => {
  const plan = { cw1: [{ carId: 'c1', enterAt: 10, passSec: 10, dir: 'L', kind: 'car' }] };

  const s0 = carState(plan, 'cw1', 10.0); // progress 0.00
  assert.equal(s0.approaching, true);
  assert.equal(s0.danger, true);

  const s14 = carState(plan, 'cw1', 11.4); // progress 0.14
  assert.equal(s14.approaching, true);
  assert.equal(s14.danger, true);

  const s15 = carState(plan, 'cw1', 11.5); // progress 0.15
  assert.equal(s15.approaching, false);
  assert.equal(s15.danger, true);

  const s80 = carState(plan, 'cw1', 18.0); // progress 0.80
  assert.equal(s80.approaching, false);
  assert.equal(s80.danger, true);

  const s81 = carState(plan, 'cw1', 18.1); // progress 0.81
  assert.equal(s81.approaching, false);
  assert.equal(s81.danger, false);
  assert.equal(s81.nextSafeAt, 18.1);
});

test('6. carState: nextSafeAt 시점에는 안전하며 연속 2대 겹침도 끝까지 기다린다', () => {
  const plan = {
    cw1: [
      { carId: 'c1', enterAt: 5, passSec: 3, dir: 'R', kind: 'car' },
      { carId: 'c2', enterAt: 6, passSec: 3, dir: 'R', kind: 'bus' },
    ],
  };
  const mid = carState(plan, 'cw1', 5.5);
  assert.equal(mid.danger, true);
  assert.ok(mid.nextSafeAt > 6 + 3 * 0.8);
  assert.equal(carState(plan, 'cw1', mid.nextSafeAt).danger, false);
});

test('7. decideCross: 위험할 때 cross_while_car와 차분한 메시지를 반환한다', () => {
  const plan = { cw1: [{ carId: 'c1', enterAt: 10, passSec: 3, dir: 'L', kind: 'truck' }] };
  const bad = decideCross(plan, 'cw1', 10.2);
  assert.equal(bad.ok, false);
  assert.equal(bad.code, 'cross_while_car');
  assert.equal(bad.message, '차가 지나갈 때까지 기다려요.');

  const ok = decideCross(plan, 'cw1', 13.0);
  assert.equal(ok.ok, true);
  assert.equal(ok.code, null);
});

test('8. crossingReducer: 위험할 때 시도하면 blocked 1.5초 동안 재시도가 막힌다', () => {
  const plan = { cw1: [{ carId: 'c1', enterAt: 10, passSec: 2, dir: 'L', kind: 'car' }] };
  let st = initCrossing({ crosswalkId: 'cw1', level: 'na' });
  st = crossingReducer(st, { type: 'ARRIVE', t: 9 });
  st = crossingReducer(st, { type: 'TRY_CROSS', t: 10.5, plan });

  assert.equal(st.status, 'blocked');
  assert.equal(st.blockedUntil, 12);
  assert.equal(st.errors.crossWhileCar, 1);

  // 1.5초 이내(11.9초): 안전 구간이지만 blocked 상태라 건널 수 없고 오류도 늘지 않음
  const during = crossingReducer(st, { type: 'TRY_CROSS', t: 11.9, plan });
  assert.equal(during.crossed, false);
  assert.equal(during.errors.crossWhileCar, 1);

  // 1.5초 경과(12.0초): 정상 횡단 성공
  const after = crossingReducer(during, { type: 'TRY_CROSS', t: 12.0, plan });
  assert.equal(after.crossed, true);
  assert.equal(after.status, 'crossed');
});

test('9. crossingReducer: 나·다 수준에서 LOOK 없이 0.5초 내 건너면 no_look 기록', () => {
  const emptyPlan = { cw1: [] };
  let st = initCrossing({ crosswalkId: 'cw1', level: 'na' });
  st = crossingReducer(st, { type: 'ARRIVE', t: 10 });
  st = crossingReducer(st, { type: 'TRY_CROSS', t: 10.4, plan: emptyPlan });
  assert.equal(st.crossed, true);
  assert.equal(st.errors.noLook, 1);

  // LOOK을 먼저 눌렀으면 no_look 없음
  let looked = initCrossing({ crosswalkId: 'cw1', level: 'da' });
  looked = crossingReducer(looked, { type: 'ARRIVE', t: 10 });
  assert.equal(looked.guideLook, true);
  looked = crossingReducer(looked, { type: 'LOOK', t: 10.1 });
  assert.equal(looked.guideLook, false);
  looked = crossingReducer(looked, { type: 'TRY_CROSS', t: 10.3, plan: emptyPlan });
  assert.equal(looked.errors.noLook, 0);
});

test('10. crossingReducer: 가 수준은 LOOK 없이 바로 건너도 no_look이 기록되지 않는다', () => {
  const emptyPlan = { cw1: [] };
  let st = initCrossing({ crosswalkId: 'cw1', level: 'ga' });
  st = crossingReducer(st, { type: 'ARRIVE', t: 5 });
  st = crossingReducer(st, { type: 'TRY_CROSS', t: 5.2, plan: emptyPlan });
  assert.equal(st.crossed, true);
  assert.equal(st.errors.noLook, 0);
});

test('11. crossingSummary: 대기 시간과 오류 횟수를 요약한다', () => {
  const plan = { cw1: [{ carId: 'c1', enterAt: 10, passSec: 2, dir: 'R', kind: 'car' }] };
  let st = initCrossing({ crosswalkId: 'cw1', level: 'na' });
  st = crossingReducer(st, { type: 'ARRIVE', t: 9.5 });
  st = crossingReducer(st, { type: 'LOOK', t: 10 });
  st = crossingReducer(st, { type: 'TRY_CROSS', t: 10.2, plan });
  st = crossingReducer(st, { type: 'TRY_CROSS', t: 12.5, plan });

  assert.deepEqual(crossingSummary(st), {
    crosswalkId: 'cw1',
    crossed: true,
    counts: { crossWhileCar: 1, noLook: 0 },
    waitSec: 3,
  });
});

test('12. planConstruction: 최단 경로 중간의 road를 막아도 우회 경로가 존재한다', () => {
  const res1 = planConstruction({ map: GRID_MAP, from: 'n0', to: 'n5', seed: 7 });
  const res2 = planConstruction({ map: GRID_MAP, from: 'n0', to: 'n5', seed: 7 });
  assert.deepEqual(res1, res2);
  assert.ok(res1.blockedEdgeId);
  assert.ok(res1.detour && res1.detour.nodes[0] === 'n0' && res1.detour.nodes.at(-1) === 'n5');
  assert.notEqual(res1.blockedEdgeId, 'e25'); // crosswalk 제외하고 road 선택
});

test('13. planConstruction: 우회로가 없는 지도에서는 blockedEdgeId가 null이다', () => {
  const res = planConstruction({ map: LINE_MAP, from: 'a', to: 'd', seed: 1 });
  assert.equal(res.blockedEdgeId, null);
  assert.equal(res.detour, null);
  assert.ok(res.direct);
});

test('14. detourCheck: 막힌 길과 목표에 가까워지는 길을 정확히 표시한다', () => {
  const opts = detourCheck({ map: GRID_MAP, blockedEdgeId: 'e12', pos: 'n1', to: 'n5' });
  const byId = Object.fromEntries(opts.map((o) => [o.edgeId, o]));

  assert.deepEqual(byId.e12, { edgeId: 'e12', to: 'n2', blocked: true, closerToGoal: false });
  assert.deepEqual(byId.e14, { edgeId: 'e14', to: 'n4', blocked: false, closerToGoal: true });
  assert.deepEqual(byId.e01, { edgeId: 'e01', to: 'n0', blocked: false, closerToGoal: false });
});

test('15. detourReducer: 막힌 길 시도 시 이동하지 않고 enterConstruction이 증가한다', () => {
  let st = initDetour({ map: GRID_MAP, blockedEdgeId: 'e12', from: 'n0', to: 'n5', level: 'na' });
  st = detourReducer(st, { type: 'TRY_EDGE', edgeId: 'e01' });
  assert.equal(st.pos, 'n1');

  st = detourReducer(st, { type: 'TRY_EDGE', edgeId: 'e12' });
  assert.equal(st.pos, 'n1');
  assert.equal(st.errors.enterConstruction, 1);
  assert.equal(st.message, '공사 중이에요. 다른 길로 가요.');
});

test('16. detourReducer: 최단 우회 경로로 완주하면 done=true, extraLength=0', () => {
  let st = initDetour({ map: GRID_MAP, blockedEdgeId: 'e12', from: 'n0', to: 'n5', level: 'da' });
  for (const edgeId of ['e01', 'e14', 'e45']) {
    st = detourReducer(st, { type: 'TRY_EDGE', edgeId });
  }
  assert.deepEqual(detourSummary(st), {
    blockedEdgeId: 'e12',
    done: true,
    steps: 3,
    counts: { enterConstruction: 0, backtrack: 0 },
    extraLength: 0,
  });
});

test('17. detourReducer: 같은 노드를 3번째 지나가면 backtrack이 기록되고 extraLength가 증가한다', () => {
  let st = initDetour({ map: GRID_MAP, blockedEdgeId: 'e12', from: 'n0', to: 'n5', level: 'na' });
  // n0(1) -> n1(1) -> n0(2) -> n1(2) -> n0(3: backtrack!) -> n3 -> n4 -> n5
  for (const edgeId of ['e01', 'e01', 'e01', 'e01', 'e03', 'e34', 'e45']) {
    st = detourReducer(st, { type: 'TRY_EDGE', edgeId });
  }
  const sum = detourSummary(st);
  assert.equal(sum.done, true);
  assert.equal(sum.counts.backtrack, 1);
  assert.equal(sum.extraLength, 400);
});

test('18. fromStreet: 등급 매핑(critical/task/allowed)과 0회 항목 제외를 검증한다', () => {
  const res = fromStreet({
    crossings: [
      { crosswalkId: 'e25', crossed: true, counts: { crossWhileCar: 2, noLook: 1 }, waitSec: 4 },
      { crosswalkId: 'e99', crossed: true, counts: { crossWhileCar: 1, noLook: 0 }, waitSec: 2 },
    ],
    detour: {
      blockedEdgeId: 'e12',
      done: true,
      steps: 5,
      counts: { enterConstruction: 1, backtrack: 1 },
      extraLength: 200,
    },
  });

  assert.deepEqual(res, {
    errors: [
      { grade: 'critical', code: 'cross_while_car', n: 3 },
      { grade: 'task', code: 'enter_construction', n: 1 },
      { grade: 'allowed', code: 'no_look', n: 1 },
      { grade: 'allowed', code: 'detour_backtrack', n: 1 },
    ],
    help: { hints: 0, revealed: 0, reasons: [] },
  });

  assert.deepEqual(fromStreet({ crossings: [], detour: null }), {
    errors: [],
    help: { hints: 0, revealed: 0, reasons: [] },
  });
});
