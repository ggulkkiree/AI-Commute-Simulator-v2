# 검토 요청: v3 M3 버스 장면 결과 (마일스톤 끝)

지난 M3 계획 검토(하차벨은 '이번 정류장' 기준, 완전 정차→뒷문 카드→하차, 단말기 문구, 정류장 사이 13초, 되묻기 중 타이머 멈춤, 상태 기계 보강, 이어하기 규칙)를 반영해 만들었다.

## 만든 것
- sceneTimer(일시정지·hold·최소 여유·dt 상한·제한 없음 null), useSceneTimer, TimerGauge
- runBuilder(RunSpec: 출근 시간·날씨·사건·출근 카드·버스 큐·함정 정류장), queueAfterMiss
- 정류장 장면: 상태 기계 busStop + BusStopScene(1인칭 접근, 전광판 번호+종점, 노선 색, 정류장 표지판, 도착 안내 전광판 n분 후(k정거장 전), 되묻기, 정답 강조, 카드 비교, 앞문 카드, 놓침·잘못 탐 결과 컷)
- 교통카드 CardTap(끌어 대기 + 누르기)
- 버스 안: 상태 기계 busRide + BusRideScene(전광판 이번/다음, 방송, 하차벨, 정차등, 감속 중 내리기 비활성, 뒷문 카드, 일찍 내림·지나침·종점 자동 개입)
- 이어하기(저장 지점·복원·잠시 쉬기에서 시작·판 끝나면 삭제)
- 테스트 114개 통과, 브라우저로 정상/놓침/잘못 탐/함정/이어하기 흐름 확인

## 핵심 코드
### src/engine/runBuilder.js
```js
// 판 생성기 (M3 계획·검토 반영)
// 단계 + 학생 + 시드 → RunSpec(판 명세서). RunSpec은 그대로 기록·이어하기에 저장되고,
// 장면은 RunSpec만 보고 진행한다 (재현 보장은 스냅샷, 시드는 생성·디버깅용).
import { createRng, pick, randInt, sample, shuffle } from './random.js';
import { planCommute } from './commutePlan.js';
import { routineTotal } from './records.js';
import { hashCode } from './teacherLock.js';

export const RUNSPEC_VERSION = 1;

/** 데이터가 바뀌면 달라지는 값 (옛 이어하기를 버릴지 판단) */
export function dataVersionOf(world) {
  return hashCode(JSON.stringify([world.stops, world.routes, world.companies, world.stages]));
}

/** 이 정류장에서 '타는 쪽'으로 서는 방향 (그 방향의 종점이 아니어야 함) */
function boardingDirection(route, stopId) {
  for (const d of ['outbound', 'inbound']) {
    const ids = route.directions[d].stopIds;
    const i = ids.indexOf(stopId);
    if (i >= 0 && i < ids.length - 1) return d;
  }
  return null;
}

/**
 * @param world  src/data/index.js의 world
 * @param opts   { stageId, student, seed, level? }
 * @returns RunSpec
 */
export function buildRun(world, { stageId, student, seed, level = student?.level ?? 'na' }) {
  const rng = createRng(seed);
  const stage = world.stages.find((s) => s.id === stageId);
  if (!stage) throw new Error(`단계 '${stageId}' 없음`);
  const company = world.companies.find((c) => c.id === stage.companyId);
  const routeById = new Map(world.routes.map((r) => [r.id, r]));
  const companyRoute = routeById.get(company.routeId);
  const support = world.supportLevels[level] ?? world.supportLevels.na;

  // 1) 출근 시간·날씨·사건
  const startTimeText = stage.random.startTime ? pick(rng, company.startTimes) : company.startTimes[0];
  const [h, m] = startTimeText.split(':').map(Number);
  const startTime = h * 60 + m;
  const weatherId = pick(rng, stage.random.weather);
  const pool = world.incidents.filter((x) => x.stageMin <= stage.order);
  const incidents = sample(rng, pool, stage.random.incidents ?? 0).map((x) => x.id);

  // 2) 노선별 출발 어긋남 (매판 도착 순서가 바뀜 → 외우기 방지)
  const offsets = {};
  for (const r of world.routes) offsets[r.id] = randInt(rng, Math.max(1, r.headway.peak));

  // 3) 출근 카드 (계획에는 당일 사건을 넣지 않음)
  const plan = planCommute(world, { companyId: company.id, startTime, routineMinutes: routineTotal(student?.routine ?? []), offsets });

  // 4) 정류장에 오는 버스 순서 (RunSpec이 이 판의 진실: 장면·도착 안내 전광판은 이것만 본다)
  const busStopStep = stage.sequence.find((x) => x.scene === 'busStop');
  const count = Math.max(2, (busStopStep?.busCount ?? 3) + (support.busCountDelta ?? 0));
  const distractorIds = shuffle(rng, world.busPools[stage.random.busPool] ?? [])
    .filter((id) => id !== company.routeId && routeById.has(id) && boardingDirection(routeById.get(id), company.boardStopId));
  const picked = [];
  for (let i = 0; picked.length < count - 1 && distractorIds.length; i++) picked.push(distractorIds[i % distractorIds.length]);
  // 회사 버스 앞에 올 수 있는 버스는 정류장 도착(atStop)~회사 버스 사이(최소 1분 간격)뿐
  const roomBefore = Math.max(0, plan.busArrival - plan.atStop - 1);
  const before = Math.min(randInt(rng, count), picked.length, roomBefore);
  const queue = [];
  picked.forEach((rid, i) => {
    const r = routeById.get(rid);
    const dir = boardingDirection(r, company.boardStopId);
    const arrivalMinute = i < before
      ? plan.busArrival - (before - i)            // 회사 버스 1분씩 앞
      : plan.busArrival + (i - before + 1) * 2;   // 회사 버스 뒤 2분 간격
    queue.push({ routeId: rid, direction: dir, number: r.number, headsign: r.directions[dir].headsign, busType: r.busType, arrivalMinute, target: false });
  });
  queue.push({
    routeId: companyRoute.id, direction: company.direction, number: companyRoute.number,
    headsign: companyRoute.directions[company.direction].headsign, busType: companyRoute.busType,
    arrivalMinute: plan.busArrival, target: true,
  });
  queue.sort((a, b) => a.arrivalMinute - b.arrivalMinute);

  // 5) 함정 정류장 (회사 정류장보다 앞이어야 함)
  const ids = companyRoute.directions[company.direction].stopIds;
  let trapStopId = stage.random.trapStopId ?? null;
  if (trapStopId && !(ids.indexOf(trapStopId) > ids.indexOf(company.boardStopId) && ids.indexOf(trapStopId) < ids.indexOf(company.alightStopId))) trapStopId = null;

  return {
    version: RUNSPEC_VERSION,
    dataVersion: dataVersionOf(world),
    seed: String(seed),
    stageId,
    companyId: company.id,
    level,
    startTime,
    weatherId,
    incidents,
    offsets,
    plan,
    busQueue: queue,
    trapStopId,
  };
}

/** 회사 버스를 놓친 뒤: 같은 노선 다음 버스(배차 간격 뒤) + 섞는 버스 1대를 앞에 둔 새 큐 */
export function queueAfterMiss(world, run, missedArrival, seed = `${run.seed}:miss:${missedArrival}`) {
  const rng = createRng(seed);
  const route = world.routes.find((r) => r.id === run.busQueue.find((b) => b.target).routeId);
  const headway = (missedArrival >= 7 * 60 && missedArrival < 9 * 60) ? route.headway.peak : route.headway.offPeak;
  const target = { ...run.busQueue.find((b) => b.target), arrivalMinute: missedArrival + headway };
  const others = run.busQueue.filter((b) => !b.target);
  const q = [target];
  if (others.length) q.unshift({ ...pick(rng, others), arrivalMinute: target.arrivalMinute - 1 });
  return q;
}

```

### src/engine/sceneMachines/busStop.js
```js
// 정류장 장면 상태 기계 (M3 계획·검토 반영) — 순수 reducer
//
// phase 흐름
//   approaching ─arrived→ dwelling ─choose(board)→ boardingCard ─cardTapped→ boarded | wrongBus
//                               └─choose(pass)/timeout→ departing ─departed→ approaching(다음 버스)
//                               └─(회사 버스를 보내거나 놓침)→ missed
//                               └─(가나다 되묻기)→ confirming ─confirmAnswer→ (적용) | dwelling
//   missed | wrongBus ─restartQueue→ approaching (새 버스 큐, 게임 시계 +분)
//
// 게임 시계(clock)는 사건으로 건너뛴다: 버스가 도착하면 그 버스 도착 시각, 다시 시작하면 +분.
// events는 채점(M6)에 쓰는 결정 기록: { type, ... }

export function initBusStop(run, support) {
  return {
    phase: 'approaching',
    queue: run.busQueue,
    index: 0,
    clock: run.plan.atStop,
    support: {
      askAgain: Boolean(support?.askAgain),
      revealAfterErrors: support?.revealAfterErrors ?? null,
    },
    errors: 0,
    hints: 0,
    asks: 0,
    revealed: false,
    confirmFor: null,     // 되묻는 중인 선택 (true=타요, false=보내요)
    boardingWrong: false, // 카드 찍는 버스가 잘못 탄 버스인지
    restarts: 0,
    events: [],
  };
}

export const currentBus = (s) => s.queue[s.index] ?? null;

/** 지금 도착 안내 전광판(BIT)에 보일 버스: 아직 오지 않았거나 지금 서 있는 버스 */
export function upcomingBuses(s, max = 3) {
  return s.queue.slice(s.index, s.index + max).map((b) => ({ ...b, etaMinutes: Math.max(0, b.arrivalMinute - s.clock) }));
}

const log = (s, e) => ({ ...s, events: [...s.events, { ...e, clock: s.clock, bus: currentBus(s)?.number ?? null }] });

function applyChoice(s, board) {
  const bus = currentBus(s);
  const correct = board === Boolean(bus.target);
  let next = log({ ...s, confirmFor: null }, { type: 'choice', board, correct });
  if (board) {
    if (!correct) next = { ...next, errors: next.errors + 1 };
    return { ...next, phase: 'boardingCard', boardingWrong: !correct };
  }
  if (bus.target) return log({ ...next, errors: next.errors + 1, phase: 'missed' }, { type: 'missedTarget' });
  return { ...next, phase: 'departing' };
}

export function busStopReducer(s, a) {
  switch (a.type) {
    case 'arrived': {
      if (s.phase !== 'approaching') return s;
      const bus = currentBus(s);
      const revealed = s.support.revealAfterErrors !== null && s.errors >= s.support.revealAfterErrors;
      const next = { ...s, phase: 'dwelling', clock: Math.max(s.clock, bus.arrivalMinute), revealed };
      return revealed && !s.revealed ? log(next, { type: 'revealed' }) : next;
    }
    case 'choose': {
      if (s.phase !== 'dwelling') return s;
      const bus = currentBus(s);
      const correct = a.board === Boolean(bus.target);
      if (!correct && s.support.askAgain && s.confirmFor !== a.board) {
        return log({ ...s, phase: 'confirming', confirmFor: a.board, asks: s.asks + 1 }, { type: 'askAgain', board: a.board });
      }
      return applyChoice(s, a.board);
    }
    case 'confirmAnswer': {
      if (s.phase !== 'confirming') return s;
      if (a.keep) return applyChoice({ ...s, phase: 'dwelling' }, s.confirmFor);
      return log({ ...s, phase: 'dwelling', confirmFor: null }, { type: 'changedMind' });
    }
    case 'timeout': {
      if (s.phase !== 'dwelling') return s; // 되묻기·카드 찍는 중에는 시간이 멈춰 있음
      const bus = currentBus(s);
      if (bus.target) return log({ ...s, errors: s.errors + 1, phase: 'missed' }, { type: 'timeoutMissedTarget' });
      return log({ ...s, phase: 'departing' }, { type: 'timeoutPassed' });
    }
    case 'departed': {
      if (s.phase !== 'departing') return s;
      const index = s.index + 1;
      if (index >= s.queue.length) return { ...s, phase: 'missed' }; // 안전장치: 큐가 끝남
      return { ...s, index, phase: 'approaching' };
    }
    case 'cardTapped': {
      if (s.phase !== 'boardingCard') return s;
      return log({ ...s, phase: s.boardingWrong ? 'wrongBus' : 'boarded' }, { type: 'cardTapped' });
    }
    case 'hint': {
      if (!['dwelling', 'approaching', 'confirming'].includes(s.phase)) return s;
      return log({ ...s, hints: s.hints + 1 }, { type: 'hint' });
    }
    case 'restartQueue': {
      if (s.phase !== 'missed' && s.phase !== 'wrongBus') return s;
      return log(
        { ...s, phase: 'approaching', queue: a.queue, index: 0, clock: s.clock + (a.addMinutes ?? 0), restarts: s.restarts + 1, boardingWrong: false },
        { type: 'restart', reason: s.phase, addMinutes: a.addMinutes ?? 0 },
      );
    }
    default:
      return s;
  }
}

/** 이어하기 저장용: 안전한 지점(버스가 다가오기 시작할 때)의 상태만 저장 */
export const isBusStopSavePoint = (s) => s.phase === 'approaching';

/** 이어하기 복원: 모양이 맞고 안전한 지점이면 그대로, 아니면 null(처음부터) */
export function restoreBusStop(saved) {
  if (!saved || saved.phase !== 'approaching' || !Array.isArray(saved.queue) || !saved.queue.length) return null;
  if (!Number.isInteger(saved.index) || saved.index < 0 || saved.index >= saved.queue.length) return null;
  return saved;
}

/** 장면 결과 요약 (채점·기록용) */
export function busStopSummary(s) {
  return {
    boarded: s.phase === 'boarded',
    errors: s.errors,
    hints: s.hints,
    asks: s.asks,
    revealed: s.revealed,
    wrongBoards: s.events.filter((e) => e.type === 'choice' && e.board && !e.correct).length,
    missedTarget: s.events.filter((e) => e.type === 'missedTarget' || e.type === 'timeoutMissedTarget').length,
    restarts: s.restarts,
    clock: s.clock,
  };
}

```

### src/engine/sceneMachines/busRide.js
```js
// 버스 안 장면 상태 기계 (M3 계획·검토 반영) — 순수 reducer
//
// 실제 버스처럼: 정류장 A를 떠나면 전광판·방송이 "이번 정류장 B / 다음 정류장 C".
// B에서 내리려면 B가 '이번 정류장'일 때(A→B 사이) 하차벨을 누른다.
//
// phase 흐름
//   riding(A→B, 벨 누를 수 있음) ─segmentDone→ arriving(감속, 내리기 꺼짐) ─stopped→
//       벨 누름 → doorsOpen ─alight→ alightingCard ─cardTapped→ alighted
//                         └stayOn→ riding(다음 구간)
//       벨 안 누름 → riding(다음 구간, 통과)  ※ 회사 정류장 +2이거나 종점이면 강제로 doorsOpen(자동 개입)
//
// 게임 시계: 구간이 끝날 때(stopped) 그 구간 시간만큼 한 번만 더한다.
import { makeIndex, onboardAnnouncement } from '../routes.js';

export const OVERSHOOT_LIMIT = 2;

export function initBusRide(world, { routeId, direction, boardStopId, targetStopId, trapStopId = null, clock }) {
  const route = world.routes.find((r) => r.id === routeId);
  return {
    routeId,
    direction,
    stopIds: route.directions[direction].stopIds,
    segmentMinutes: route.directions[direction].segmentMinutes,
    targetStopId,
    trapStopId,
    departedStopId: boardStopId, // 막 떠난 정류장
    atStopId: null,              // 서 있는 정류장(감속·정차 중)
    phase: 'riding',
    bell: false,
    forced: null,                // 'overshoot' | 'terminal'
    clock,
    hints: 0,
    events: [],
    result: null,                // alighted 때: { status, stopId }
  };
}

const idxOf = (s, id) => s.stopIds.indexOf(id);
const log = (s, e) => ({ ...s, events: [...s.events, { ...e, clock: s.clock }] });

/** 전광판·방송 (riding 중: 이번/다음 정류장) */
export function rideDisplay(world, s) {
  if (s.phase === 'riding') return onboardAnnouncement(makeIndex(world), s.routeId, s.direction, s.departedStopId);
  return null;
}

/** 지금 '이번 정류장' (riding 중) 또는 서 있는 정류장 */
export function upcomingStopId(s) {
  if (s.phase === 'riding') return s.stopIds[idxOf(s, s.departedStopId) + 1] ?? null;
  return s.atStopId;
}

export function busRideReducer(s, a) {
  switch (a.type) {
    case 'bell': {
      if (s.phase !== 'riding' || s.bell) return s;
      const thisStop = upcomingStopId(s);
      return log({ ...s, bell: true }, { type: 'bell', stopId: thisStop, correct: thisStop === s.targetStopId });
    }
    case 'segmentDone': { // 구간 타이머 끝 (제한 없음이면 '다음 정류장으로' 버튼)
      if (s.phase !== 'riding') return s;
      const i = idxOf(s, s.departedStopId);
      const atStopId = s.stopIds[i + 1];
      return { ...s, phase: 'arriving', atStopId, clock: s.clock + s.segmentMinutes[i] };
    }
    case 'stopped': { // 감속이 끝나고 완전히 섬
      if (s.phase !== 'arriving') return s;
      const at = idxOf(s, s.atStopId);
      const isTerminal = at === s.stopIds.length - 1;
      const overshoot = at - idxOf(s, s.targetStopId) >= OVERSHOOT_LIMIT;
      if (s.bell || isTerminal || overshoot) {
        const forced = s.bell ? null : isTerminal ? 'terminal' : 'overshoot';
        const next = { ...s, phase: 'doorsOpen', forced };
        return forced ? log(next, { type: 'forcedStop', reason: forced }) : next;
      }
      // 벨을 안 눌렀으면 서지 않고 지나감
      const passed = s.atStopId === s.targetStopId;
      const next = { ...s, phase: 'riding', departedStopId: s.atStopId, atStopId: null };
      return passed ? log(next, { type: 'passedTarget' }) : next;
    }
    case 'alight': {
      if (s.phase !== 'doorsOpen') return s;
      return { ...s, phase: 'alightingCard' };
    }
    case 'stayOn': { // 문이 열렸지만 계속 탐 (벨을 잘못 눌렀다가 바로잡기)
      if (s.phase !== 'doorsOpen' || s.forced) return s;
      return log({ ...s, phase: 'riding', bell: false, departedStopId: s.atStopId, atStopId: null }, { type: 'stayOn', stopId: s.atStopId });
    }
    case 'cardTapped': {
      if (s.phase !== 'alightingCard') return s;
      const at = idxOf(s, s.atStopId);
      const target = idxOf(s, s.targetStopId);
      const status = at === target ? 'arrived' : at < target ? 'early' : 'overshot';
      return log({ ...s, phase: 'alighted', result: { status, stopId: s.atStopId, trap: s.atStopId === s.trapStopId } }, { type: 'alighted', status, stopId: s.atStopId });
    }
    case 'hint': {
      if (s.phase === 'alighted') return s;
      return log({ ...s, hints: s.hints + 1 }, { type: 'hint' });
    }
    default:
      return s;
  }
}

/** 이어하기 저장용: 정류장을 떠나 달리기 시작한 지점 */
export const isBusRideSavePoint = (s) => s.phase === 'riding';

/** 이어하기 복원: 달리는 중 상태만, 그 구간 처음부터 */
export function restoreBusRide(saved) {
  if (!saved || saved.phase !== 'riding' || !Array.isArray(saved.stopIds)) return null;
  if (!saved.stopIds.includes(saved.departedStopId)) return null;
  return saved;
}

/** 결과 요약 (채점·기록용) */
export function busRideSummary(s) {
  const bells = s.events.filter((e) => e.type === 'bell');
  return {
    alighted: s.phase === 'alighted',
    status: s.result?.status ?? null,
    trap: Boolean(s.result?.trap),
    bellCorrect: bells.some((b) => b.correct),
    wrongBells: bells.filter((b) => !b.correct).length,
    passedTarget: s.events.some((e) => e.type === 'passedTarget'),
    forced: s.events.find((e) => e.type === 'forcedStop')?.reason ?? null,
    hints: s.hints,
    clock: s.clock,
  };
}

```

### src/scenes/busRide/BusRideScene.jsx
```js
import { useEffect, useMemo, useReducer, useRef } from 'react';
import { initBusRide, busRideReducer, rideDisplay, upcomingStopId, busRideSummary, isBusRideSavePoint, restoreBusRide } from '../../engine/sceneMachines/busRide.js';
import { useSceneTimer } from '../../ui/useSceneTimer.js';
import { useSpeech } from '../../ui/useSpeech.jsx';
import TimerGauge from '../../ui/TimerGauge.jsx';
import BigButton from '../../ui/BigButton.jsx';
import CutScene from '../../ui/CutScene.jsx';
import CardTap from '../../ui/CardTap.jsx';
import { guardInput } from '../../ui/inputGuard.js';
import './busRide.css';

// 버스 안 장면 (1인칭: 버스 안 시야)
// - 앞 정류장을 떠나면 전광판·방송: "이번 정류장 ○○ / 다음 정류장 △△"
// - 이번 정류장이 내릴 곳이면 도착 전에 하차벨 → "띵동" + 정차 표시등
// - 버스가 감속(내리기 꺼짐) → 완전히 서면 문 열림 → 뒷문 카드 "삑, 하차입니다" → 내림
// - 제한 없음 타이밍이면 '다음 정류장으로' 버튼으로 진행
const DECEL_MS = 1800;
const EARLY_WALK_MIN = 6;
const OVERSHOT_WALK_MIN = 8;

export default function BusRideScene({ world, run, level, timing, paused, characterId, boardClock, hintSignal = 0, onClock, onFinish, initialState = null, onProgress }) {
  const speech = useSpeech();
  const support = world.supportLevels[level] ?? world.supportLevels.na;
  const company = world.companies.find((c) => c.id === run.companyId);
  const stopName = (id) => world.stops.find((x) => x.id === id)?.name ?? '';
  const [s, dispatch] = useReducer(busRideReducer, null, () => restoreBusRide(initialState) ?? initBusRide(world, {
    routeId: company.routeId, direction: company.direction, boardStopId: company.boardStopId,
    targetStopId: company.alightStopId, trapStopId: run.trapStopId, clock: boardClock,
  }));

  // 이어하기 저장 지점: 정류장을 떠나 달리기 시작할 때
  useEffect(() => { if (isBusRideSavePoint(s)) onProgress?.(s); }, [s.phase, s.departedStopId]); // eslint-disable-line react-hooks/exhaustive-deps
  const display = useMemo(() => rideDisplay(world, s), [world, s]);
  const thisStopId = upcomingStopId(s);
  const segKey = `${s.departedStopId}`;

  useEffect(() => { onClock?.(s.clock); }, [s.clock, onClock]);

  // 구간 시작: 안내 방송 (실제 말투)
  useEffect(() => {
    if (s.phase !== 'riding' || !display) return;
    const extra = support.compareCard && thisStopId === company.alightStopId ? ' 내릴 곳이에요. 하차벨을 눌러요.' : '';
    speech.say(display.speech + extra, { id: `ride.${thisStopId}` });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [segKey, s.phase === 'riding']);

  // 정류장 사이 진행 (잠시 쉬기·감속·문 열림 중에는 멈춤)
  const { timer } = useSceneTimer({
    kind: 'betweenStops', timing, paused: paused || s.phase !== 'riding',
    runKey: segKey, onDone: () => dispatch({ type: 'segmentDone' }),
  });

  // 감속 → 완전 정차
  useEffect(() => {
    if (s.phase !== 'arriving' || paused) return undefined;
    speech.say(s.bell ? '버스가 서고 있어요. 완전히 멈출 때까지 앉아 있어요.' : `${stopName(s.atStopId)}. 이번 정류장은 서지 않고 지나가요.`, { force: s.bell });
    const t = setTimeout(() => dispatch({ type: 'stopped' }), DECEL_MS);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [s.phase, s.atStopId, paused]);

  useEffect(() => {
    if (s.phase !== 'doorsOpen') return;
    if (s.forced === 'terminal') speech.say('종점이에요. 모두 내려 주세요.', { force: true });
    else if (s.forced === 'overshoot') speech.say('내릴 곳을 지나쳤어요. 여기서 내려서 걸어서 돌아가요.', { force: true });
    else speech.say(`문이 열렸어요. ${stopName(s.atStopId)}이에요. 내릴까요?`);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [s.phase === 'doorsOpen']);

  // 힌트
  const lastHint = useRef(hintSignal);
  useEffect(() => {
    if (hintSignal === lastHint.current) return;
    lastHint.current = hintSignal;
    dispatch({ type: 'hint' });
    speech.say(`전광판의 이번 정류장을 봐요. 내 카드의 내리는 곳은 ${stopName(company.alightStopId)}이에요.`, { force: true });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [hintSignal]);

  // 결과 컷
  if (s.phase === 'alighted') {
    const st = s.result.status;
    const add = st === 'early' ? EARLY_WALK_MIN : st === 'overshot' ? OVERSHOT_WALK_MIN : 0;
    const finish = () => { guardInput(400); onFinish?.({ ...busRideSummary(s), walkMinutes: add, clock: s.clock + add }); };
    if (st === 'arrived') {
      return (
        <CutScene
          bg="/images/scenes/v3/bon-highlee-arrival-clean-v3.png" bgPosition="center"
          character={`/images/characters/poses/${characterId}-standing-workwear-v2.png`}
          tag={stopName(s.atStopId)} title="내릴 곳에서 내렸어요"
          body={`전광판의 '이번 정류장'을 보고 하차벨을 눌렀어요. 이제 ${company.name}까지 걸어가요.`}
          actionLabel="다음" onAction={finish}
        />
      );
    }
    return (
      <CutScene
        bg="/images/scenes/bus-stop-clean-v1.png" bgPosition="8% 60%"
        character={`/images/characters/poses/${characterId}-standing-workwear-v2.png`}
        tag={stopName(s.atStopId)}
        title={st === 'early' ? `여기는 ${stopName(s.atStopId)}이에요` : '내릴 곳을 지나쳤어요'}
        body={st === 'early'
          ? `내 카드의 내리는 곳은 ${stopName(company.alightStopId)}이에요. 이름 앞부분이 비슷했어요. 한 정거장을 걸어가요. (${add}분)`
          : `${stopName(company.alightStopId)}을 지나 ${stopName(s.atStopId)}에서 내렸어요. 걸어서 돌아가요. (${add}분)`}
        actionLabel="걸어가기" onAction={finish}
      />
    );
  }

  const canBell = s.phase === 'riding' && !s.bell;
  return (
    <section className={`bus-ride bus-ride--${s.phase}`} aria-label="버스 안">
      <div className={`bus-ride__view ${s.phase === 'riding' ? 'is-moving' : ''}`}>
        <img src="/images/scenes/bus-ride-clean-v1.png" alt="버스 안. 앞쪽 창으로 도로가 보여요" draggable="false" />
      </div>

      {/* 버스 안 전광판 */}
      <div className="bus-ride__board" aria-live="polite">
        {s.phase === 'riding' && display ? (
          <>
            <p className="bus-ride__row"><span className="bus-ride__label">이번 정류장</span><b className="bus-ride__this">{display.display.thisStop}</b></p>
            <p className="bus-ride__row bus-ride__row--next"><span className="bus-ride__label">다음 정류장</span><span>{display.display.nextStop ?? '종점'}</span></p>
          </>
        ) : (
          <p className="bus-ride__row"><span className="bus-ride__label">{s.phase === 'arriving' ? '도착 중' : '정차 중'}</span><b className="bus-ride__this">{stopName(s.atStopId)}</b></p>
        )}
      </div>

      {/* 정차 표시등 */}
      <div className={`bus-ride__stoplamp ${s.bell ? 'is-on' : ''}`} aria-label={s.bell ? '하차 표시등 켜짐' : '하차 표시등 꺼짐'}>하차</div>

      {/* 다 수준: 내 카드의 내리는 곳 */}
      {support.compareCard && (
        <div className="bus-ride__card-hint">내 카드 · 내리는 곳 <b>{stopName(company.alightStopId)}</b></div>
      )}

      <div className="bus-ride__controls">
        {s.phase === 'riding' && <TimerGauge timer={timer} label="다음 정류장까지" />}
        <div className="bus-ride__buttons">
          {s.phase === 'riding' && timing === 'unlimited' && (
            <BigButton variant="ghost" ariaLabel="다음 정류장으로" onPress={() => dispatch({ type: 'segmentDone' })}>다음 정류장으로 ▶</BigButton>
          )}
          {s.phase === 'doorsOpen' && !s.forced && (
            <BigButton variant="ghost" ariaLabel="계속 타기" onPress={() => dispatch({ type: 'stayOn' })}>계속 타기</BigButton>
          )}
          {s.phase === 'doorsOpen' && (
            <BigButton ariaLabel="뒷문으로 내리기" onPress={() => dispatch({ type: 'alight' })}>🚪 내리기</BigButton>
          )}
          {s.phase === 'arriving' && s.bell && <BigButton ariaLabel="내리기 (버스가 아직 움직여요)" disabled onPress={() => {}}>🚪 내리기</BigButton>}
        </div>
      </div>

      {/* 하차벨 (오른쪽 기둥) */}
      <button
        type="button"
        className={`bus-ride__bell ${s.bell ? 'is-pressed' : ''}`}
        aria-label={s.bell ? '하차벨 눌림' : '하차벨 누르기'}
        disabled={!canBell}
        onClick={() => { if (canBell) { dispatch({ type: 'bell' }); speech.say('띵동. 잠시 후 하차합니다.', { force: true }); } }}
      >
        <span className="bus-ride__bell-dot" aria-hidden="true" />
        <span>하차벨</span>
      </button>

      {s.phase === 'alightingCard' && (
        <CardTap
          mode="alight"
          tapMode={Boolean(support.walk?.tapMode)}
          onBeep={(t) => speech.say(t, { force: true })}
          onMiss={() => speech.say('뒷문 단말기에 카드를 대 주세요.', { force: true })}
          onDone={() => dispatch({ type: 'cardTapped' })}
        />
      )}
    </section>
  );
}

```

### src/ui/CardTap.jsx
```js
import { useRef, useState } from 'react';
import BigButton from './BigButton.jsx';
import './cardTap.css';

// 교통카드 찍기 (M3 계획·검토 반영)
// - mode: 'board'(앞문·타는 곳: "삑, 감사합니다" / 승차 완료) | 'alight'(뒷문·내리는 곳: "삑, 하차입니다" / 하차 완료)
// - 카드를 손가락으로 끌어 단말기에 대면 찍힘. 끌기가 어려운 학생을 위해 '누르기로 찍기' 버튼도 늘 있음
//   (tapMode=true면 누르기 버튼을 크게 앞에)
// - onBeep(문장): 소리·자막은 부르는 쪽에서 / onDone(): 찍힌 뒤 0.9초 뒤
export const CARD_TEXT = {
  board: { where: '앞문 · 타는 곳', ok: '승차 완료', beep: '삑, 감사합니다.' },
  alight: { where: '뒷문 · 내리는 곳', ok: '하차 완료', beep: '삑, 하차입니다.' },
};

export default function CardTap({ mode = 'board', tapMode = false, onBeep, onDone, onMiss }) {
  const text = CARD_TEXT[mode];
  const [done, setDone] = useState(false);
  const [drag, setDrag] = useState(null); // { dx, dy }
  const start = useRef(null);
  const terminalRef = useRef(null);

  const succeed = () => {
    if (done) return;
    setDone(true);
    onBeep?.(text.beep);
    setTimeout(() => onDone?.(), 900);
  };

  const down = (e) => {
    if (done || e.isPrimary === false) return;
    try { e.currentTarget.setPointerCapture?.(e.pointerId); } catch { /* 무시 */ }
    start.current = { x: e.clientX, y: e.clientY, id: e.pointerId };
    setDrag({ dx: 0, dy: 0 });
  };
  const move = (e) => {
    if (!start.current || start.current.id !== e.pointerId) return;
    setDrag({ dx: e.clientX - start.current.x, dy: e.clientY - start.current.y });
  };
  const up = (e) => {
    if (!start.current || start.current.id !== e.pointerId) return;
    start.current = null;
    const r = terminalRef.current?.getBoundingClientRect();
    const over = r && e.clientX >= r.left && e.clientX <= r.right && e.clientY >= r.top && e.clientY <= r.bottom;
    setDrag(null);
    if (over) succeed();
    else onMiss?.();
  };

  return (
    <div className={`card-tap card-tap--${mode}`} role="dialog" aria-label={`교통카드 찍기 (${text.where})`}>
      <p className="card-tap__where">{text.where}</p>
      <div ref={terminalRef} className={`card-tap__terminal ${done ? 'is-ok' : ''} ${drag ? 'is-target' : ''}`}>
        {done ? <><b>{text.ok}</b><span>{text.beep.replace('.', '')}</span></> : <><b>카드를 대 주세요</b><span>여기에 카드를 대요</span></>}
      </div>
      {!done && (
        <div className="card-tap__controls">
          <div
            className="card-tap__card"
            role="button"
            tabIndex={-1}
            aria-label="교통카드 (끌어서 단말기에 대기)"
            style={drag ? { transform: `translate(${drag.dx}px, ${drag.dy}px) rotate(-6deg)` } : undefined}
            onPointerDown={down}
            onPointerMove={move}
            onPointerUp={up}
            onPointerCancel={() => { start.current = null; setDrag(null); }}
          >
            <span className="card-tap__chip" aria-hidden="true" />
            <span>교통카드</span>
          </div>
          <BigButton size={tapMode ? 'main' : 'sub'} variant={tapMode ? 'primary' : 'ghost'} ariaLabel="누르기로 카드 찍기" onPress={succeed}>
            {tapMode ? '💳 카드 대기' : '누르기로 찍기'}
          </BigButton>
        </div>
      )}
    </div>
  );
}

```

## 질문
1. 실제 한국 시내버스 경험과 아직 다른 점이 있나요? (특히 버스 안 흐름, 정차·문 열림, 하차 태그)
2. 상태 기계·RunSpec·이어하기에서 버그나 빠진 경계 상황이 있나요?
3. 특수교육 대상 성인 학습자 관점에서 화면 문구·피드백(결과 컷 문구 등)에 고칠 점이 있나요?
4. M4(지도 걷기)와 M6(채점) 전에 꼭 고쳐야 할 것 3가지를 우선순위로.