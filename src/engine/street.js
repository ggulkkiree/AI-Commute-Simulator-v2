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
