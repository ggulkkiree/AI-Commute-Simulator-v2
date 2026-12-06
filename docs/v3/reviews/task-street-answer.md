E3 Lv.3('차와 공사')용 순수 로직 엔진과 `node:test` 테스트입니다. `Math.random`·`Date` 없이 `t`(초)와 `random.js`의 시드 난수만 사용합니다.

### src/engine/street.js
```js
import { createRng, randInt, pick } from './random.js';
import { buildGraph, shortestPath } from './mapGraph.js';

const APPROACH_END = 0.15;
const DANGER_END = 0.80;
const BLOCK_SEC = 1.5;
const NO_LOOK_SEC = 0.5;
const SAFE_EPS = 0.01;
const FP_EPS = 1e-9;

const DIRS = ['L', 'R'];
const KINDS = ['car', 'bus', 'truck'];

const round1 = (v) => Math.round(v * 10) / 10;
const round3 = (v) => Math.round(v * 1000) / 1000;

export function unsignalizedCrosswalks(map) {
  return (map.edges || [])
    .filter((e) => e.kind === 'crosswalk' && !e.signal)
    .map((e) => e.id);
}

// ① 차량 통행 (traffic)

export function planTraffic({ crosswalkIds = [], level = 'na', seed = 1, durationSec = 300 }) {
  const rng = createRng(seed);
  const plan = {};

  for (const cwId of crosswalkIds) {
    const list = [];
    let t = 2 + randInt(rng, 3);
    let seq = 1;

    while (t < durationSec) {
      const passSec = (25 + randInt(rng, 11)) / 10; // 2.5 ~ 3.5초
      const dir = pick(rng, DIRS);
      const first = {
        carId: `${cwId}-c${seq++}`,
        enterAt: round1(t),
        passSec,
        dir,
        kind: pick(rng, KINDS),
      };
      list.push(first);

      let last = first;
      if (level === 'ga' && randInt(rng, 10) < 3) {
        const secondEnter = round1(first.enterAt + 1);
        if (secondEnter < durationSec) {
          const second = {
            carId: `${cwId}-c${seq++}`,
            enterAt: secondEnter,
            passSec: (25 + randInt(rng, 11)) / 10,
            dir,
            kind: pick(rng, KINDS),
          };
          list.push(second);
          last = second;
        }
      }

      const gap = level === 'da'
        ? (80 + randInt(rng, 41)) / 10  // 8.0 ~ 12.0초
        : (40 + randInt(rng, 51)) / 10; // 4.0 ~ 9.0초
      t = round1(last.enterAt + last.passSec + gap);
    }

    plan[cwId] = list;
  }

  return plan;
}

export function carState(plan, crosswalkId, t) {
  const schedule = (plan && plan[crosswalkId]) || [];
  const cars = [];
  let danger = false;
  let approaching = false;

  for (const c of schedule) {
    const p = (t - c.enterAt) / c.passSec;
    if (p >= -FP_EPS && p <= 1 + FP_EPS) {
      const clamped = Math.min(1, Math.max(0, p));
      cars.push({ carId: c.carId, progress: clamped, dir: c.dir, kind: c.kind });
      if (p < APPROACH_END - FP_EPS) {
        approaching = true;
        danger = true;
      } else if (p <= DANGER_END + FP_EPS) {
        danger = true;
      }
    }
  }

  if (!danger) {
    return { danger: false, cars, nextSafeAt: t, approaching: false };
  }

  const intervals = schedule
    .map((c) => [c.enterAt, c.enterAt + DANGER_END * c.passSec])
    .sort((a, b) => a[0] - b[0]);

  let end = t;
  for (const [start, finish] of intervals) {
    if (start <= t + FP_EPS && finish >= t - FP_EPS && finish > end) {
      end = finish;
    }
  }
  let merged = true;
  while (merged) {
    merged = false;
    for (const [start, finish] of intervals) {
      if (start <= end + SAFE_EPS + FP_EPS && finish > end) {
        end = finish;
        merged = true;
      }
    }
  }

  return { danger: true, cars, nextSafeAt: round3(end + SAFE_EPS), approaching };
}

export function decideCross(plan, crosswalkId, t) {
  const st = carState(plan, crosswalkId, t);
  if (st.danger) {
    return { ok: false, code: 'cross_while_car', message: '차가 지나갈 때까지 기다려요.' };
  }
  return { ok: true, code: null, message: '안전해요. 건너요.' };
}

export function initCrossing({ crosswalkId, level = 'na' }) {
  return {
    crosswalkId,
    level,
    arrivedAt: null,
    crossedAt: null,
    crossed: false,
    looked: false,
    blockedUntil: null,
    status: 'idle',
    guideLook: false,
    message: '',
    errors: { crossWhileCar: 0, noLook: 0 },
  };
}

export function crossingReducer(state, action) {
  if (!action || state.crossed) return state;

  if (action.type === 'ARRIVE') {
    return {
      ...state,
      arrivedAt: state.arrivedAt ?? action.t,
      status: 'waiting',
      guideLook: state.level === 'da' && !state.looked,
      message: state.level === 'da' ? '좌우를 살펴보고 건너요.' : '',
    };
  }

  if (action.type === 'LOOK') {
    return {
      ...state,
      looked: true,
      guideLook: false,
      message: '잘 살폈어요.',
    };
  }

  if (action.type === 'TRY_CROSS') {
    const { t, plan } = action;
    if (state.blockedUntil !== null && t < state.blockedUntil - FP_EPS) {
      return state;
    }
    const dec = decideCross(plan, state.crosswalkId, t);
    if (!dec.ok) {
      return {
        ...state,
        status: 'blocked',
        blockedUntil: round3(t + BLOCK_SEC),
        message: dec.message,
        errors: {
          ...state.errors,
          crossWhileCar: state.errors.crossWhileCar + 1,
        },
      };
    }

    const rushed =
      state.level !== 'ga' &&
      !state.looked &&
      state.arrivedAt !== null &&
      t - state.arrivedAt <= NO_LOOK_SEC + FP_EPS;

    return {
      ...state,
      crossed: true,
      crossedAt: t,
      status: 'crossed',
      blockedUntil: null,
      guideLook: false,
      message: dec.message,
      errors: {
        ...state.errors,
        noLook: state.errors.noLook + (rushed ? 1 : 0),
      },
    };
  }

  return state;
}

export function crossingSummary(state) {
  const waitSec =
    state.arrivedAt !== null && state.crossedAt !== null
      ? round3(Math.max(0, state.crossedAt - state.arrivedAt))
      : 0;
  return {
    crosswalkId: state.crosswalkId,
    crossed: state.crossed,
    counts: {
      crossWhileCar: state.errors.crossWhileCar,
      noLook: state.errors.noLook,
    },
    waitSec,
  };
}

// ② 공사 길 (construction)

function edgeLength(graph, edgeId) {
  const e = graph.edge.get(edgeId);
  if (!e) return 0;
  if (typeof e.length === 'number') return e.length;
  const a = graph.node.get(e.a);
  const b = graph.node.get(e.b);
  return a && b ? Math.hypot(b.x - a.x, b.y - a.y) : 0;
}

function pathEdgeIds(graph, nodes) {
  const ids = [];
  for (let i = 0; i < nodes.length - 1; i++) {
    const entry = (graph.adj.get(nodes[i]) || []).find((x) => x.to === nodes[i + 1]);
    if (entry) ids.push(entry.edgeId);
  }
  return ids;
}

export function planConstruction({ map, from, to, blockedEdgeId = null, seed = 1 }) {
  const base = buildGraph(map, { blocked: [] });
  const direct = shortestPath(base, from, to);
  if (!direct) return { blockedEdgeId: null, detour: null, direct: null };

  if (blockedEdgeId !== null) {
    const detour = shortestPath(buildGraph(map, { blocked: [blockedEdgeId] }), from, to);
    return { blockedEdgeId, detour, direct };
  }

  const rng = createRng(seed);
  const middle = pathEdgeIds(base, direct.nodes).slice(1, -1);
  const roads = middle.filter((id) => base.edge.get(id)?.kind !== 'crosswalk');
  const others = middle.filter((id) => base.edge.get(id)?.kind === 'crosswalk');

  const pickValid = (candidates) => {
    const valid = candidates
      .map((id) => ({ id, detour: shortestPath(buildGraph(map, { blocked: [id] }), from, to) }))
      .filter((x) => x.detour !== null);
    return valid.length ? pick(rng, valid) : null;
  };

  const chosen = pickValid(roads) || pickValid(others);
  if (!chosen) return { blockedEdgeId: null, detour: null, direct };
  return { blockedEdgeId: chosen.id, detour: chosen.detour, direct };
}

export function detourCheck({ map, blockedEdgeId = null, pos, to }) {
  const full = buildGraph(map, { blocked: [] });
  const bg = buildGraph(map, { blocked: blockedEdgeId ? [blockedEdgeId] : [] });
  const curPath = shortestPath(bg, pos, to);
  const curDist = curPath ? curPath.length : Infinity;

  return (full.adj.get(pos) || []).map(({ edgeId, to: nextNode }) => {
    const blocked = edgeId === blockedEdgeId;
    if (blocked) {
      return { edgeId, to: nextNode, blocked: true, closerToGoal: false };
    }
    const nextPath = shortestPath(bg, nextNode, to);
    const nextDist = nextPath ? nextPath.length : Infinity;
    return { edgeId, to: nextNode, blocked: false, closerToGoal: nextDist < curDist - FP_EPS };
  });
}

export function initDetour({ map, blockedEdgeId = null, from, to, level = 'na' }) {
  const bg = buildGraph(map, { blocked: blockedEdgeId ? [blockedEdgeId] : [] });
  const opt = shortestPath(bg, from, to);
  return {
    map,
    blockedEdgeId,
    from,
    to,
    level,
    pos: from,
    path: [from],
    visits: { [from]: 1 },
    steps: 0,
    walkedLength: 0,
    optimalLength: opt ? opt.length : 0,
    done: from === to,
    message: '',
    errors: { enterConstruction: 0, backtrack: 0 },
  };
}

export function detourReducer(state, action) {
  if (!action || action.type !== 'TRY_EDGE' || state.done) return state;

  const full = buildGraph(state.map, { blocked: [] });
  const entry = (full.adj.get(state.pos) || []).find((x) => x.edgeId === action.edgeId);
  if (!entry) return state;

  if (action.edgeId === state.blockedEdgeId) {
    return {
      ...state,
      message: '공사 중이에요. 다른 길로 가요.',
      errors: {
        ...state.errors,
        enterConstruction: state.errors.enterConstruction + 1,
      },
    };
  }

  const nextNode = entry.to;
  const nextVisit = (state.visits[nextNode] || 0) + 1;
  const done = nextNode === state.to;
  return {
    ...state,
    pos: nextNode,
    path: [...state.path, nextNode],
    visits: { ...state.visits, [nextNode]: nextVisit },
    steps: state.steps + 1,
    walkedLength: round3(state.walkedLength + edgeLength(full, action.edgeId)),
    done,
    message: done ? '도착했어요.' : '',
    errors: {
      ...state.errors,
      backtrack: state.errors.backtrack + (nextVisit === 3 ? 1 : 0),
    },
  };
}

export function detourSummary(state) {
  return {
    blockedEdgeId: state.blockedEdgeId,
    done: state.done,
    steps: state.steps,
    counts: {
      enterConstruction: state.errors.enterConstruction,
      backtrack: state.errors.backtrack,
    },
    extraLength: round3(Math.max(0, state.walkedLength - state.optimalLength)),
  };
}

// ③ 채점 어댑터 (fromStreet)

export function fromStreet({ crossings = [], detour = null } = {}) {
  const errors = [];
  let crossWhileCar = 0;
  let noLook = 0;

  for (const c of crossings) {
    crossWhileCar += c?.counts?.crossWhileCar || 0;
    noLook += c?.counts?.noLook || 0;
  }

  const enterConstruction = detour?.counts?.enterConstruction || 0;
  const backtrack = detour?.counts?.backtrack || 0;

  if (crossWhileCar > 0) errors.push({ grade: 'critical', code: 'cross_while_car', n: crossWhileCar });
  if (enterConstruction > 0) errors.push({ grade: 'task', code: 'enter_construction', n: enterConstruction });
  if (noLook > 0) errors.push({ grade: 'allowed', code: 'no_look', n: noLook });
  if (backtrack > 0) errors.push({ grade: 'allowed', code: 'detour_backtrack', n: backtrack });

  return { errors, help: { hints: 0, revealed: 0, reasons: [] } };
}
```

### tests/engine/street.test.js
```js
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
```

### 구현 메모
- **부동소수점 경계 보정**: `carState`에서 `0.15`·`0.80` 경계 비교에 `1e-9` 허용 오차를 두어 정확한 경계 시각 판정이 흔들리지 않으며, `nextSafeAt`은 겹치는 차량(연속 2대 포함)의 위험 구간을 병합한 뒤 `0.01초` 여유를 더해 즉시 안전함이 보장됩니다.
- **우회 판정**: `detourCheck`는 막히지 않은 그래프에서 현재 노드의 모든 인접 길을 순회하되, 남은 최단 거리는 막힌 그래프 기준으로 계산해 `'다'` 수준의 힌트 화살표 방향을 산출합니다.
