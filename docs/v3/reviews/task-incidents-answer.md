## 설계 요약

### `events.js`에 추가할 `sudden-rain` 데이터 및 효과 타입
- `EFFECT_TYPES`에 1개 추가: `'weatherChange'` (`{ to: 'rain', at: 'busStop' }`)
- `incidents`에 추가할 한 줄:
```js
{ id: 'sudden-rain', name: '갑자기 비', stageMin: 4, effects: [{ type: 'weatherChange', to: 'rain', at: 'busStop' }, { type: 'requireItem', itemIds: ['umbrella'], mode: 'all' }] },
```

### 잔액 부족·갑자기 비 정답 근거 및 오류 등급 제안

| 상황 | 보기 ID | 설명 | 판정 | 등급 | 근거 |
|---|---|---|---|---|---|
| 만원 버스 | `choose(board:true)` | 타려고 시도 후 만원 확인 | 비오류 | `allowed` | 회사 버스에 자연스럽게 탑승을 시도한 행동으로 오류로 감점하지 않음 |
| 잔액 부족 | `getOffCharge` | 기사님께 말씀드리고 내려 편의점 충전 후 다음 버스 | **정답** | — | 현금 없는 버스 환경에서도 항상 통하는 안전·확실한 대처 |
| 잔액 부족 | `cash` | 현금으로 요금 내기 | 오답 | `task` | 서울·광역시 등 현금 없는 버스 확대로 현금통 없는 차량이 많아 권장 대처로 부적절(규칙 위반은 아니므로 `task`) |
| 잔액 부족 | `sneak` | 말하지 않고 그냥 들어가 앉기 | 오답 | `critical` | 무임승차(부정승차)는 사회적 규칙 위반 및 갈등·부가운임 유발 |
| 갑자기 비 | `openUmbrella` | 우산 펼치기 | 우산 보유 시 **정답** / 미보유 시 오답 | `task` | 챙긴 준비물을 상황에 맞게 사용(없는데 선택하면 과업 오류) |
| 갑자기 비 | `waitUnderShelter` | 정류장 지붕 아래에서 기다리기 | 우산 미보유 시 **정답** / 보유 시 오답 | `allowed` | 우산 없을 때 비를 피하며 출근 흐름을 유지하는 최선책 |
| 갑자기 비 | `walkInRain` | 비 맞으며 걸어가기 | 오답 | `task` | 체온 저하·복장 젖음 등 건강·안전 및 출근 준비 지장 |
| 갑자기 비 | `goHome` | 집에 돌아가기 | 오답 | `task` | 회사 연락 없는 출근 포기(결근·지각 초래) |

---

### src/engine/incidents.js
```js
// 돌발 사건(incidents)을 RunSpec에 반영하고 대처 보기를 판정하는 순수 엔진 (E8/M8)
// Date·Math.random 사용 금지: 모든 무작위성은 run.seed 기반 결정론적 PRNG 사용.

export const PEAK_START_MIN = 7 * 60; // 07:00
export const PEAK_END_MIN = 9 * 60;   // 09:00

export const ERROR_GRADES = Object.freeze({
  CRITICAL: 'critical',
  TASK: 'task',
  ALLOWED: 'allowed',
});

export const LOW_BALANCE_CHOICES = Object.freeze([
  { id: 'getOffCharge', label: '기사님께 말씀드리고 내려서 편의점에서 충전하고 다음 버스 타기' },
  { id: 'cash', label: '현금으로 요금 내기' },
  { id: 'sneak', label: '말하지 않고 그냥 들어가 앉기' },
]);

export const RAIN_CHOICES = Object.freeze([
  { id: 'openUmbrella', label: '우산을 펼쳐서 쓰기', requiresUmbrella: true },
  { id: 'waitUnderShelter', label: '정류장 지붕 아래에서 기다리기', requiresUmbrella: false },
  { id: 'walkInRain', label: '비 맞으며 걸어가기', requiresUmbrella: null },
  { id: 'goHome', label: '집에 돌아가기', requiresUmbrella: null },
]);

/** 잔액 부족 보기 채점 */
export function evaluateLowBalanceChoice(choice) {
  if (choice === 'getOffCharge') {
    return { ok: true, grade: null, correctChoice: 'getOffCharge' };
  }
  if (choice === 'sneak') {
    return { ok: false, grade: ERROR_GRADES.CRITICAL, correctChoice: 'getOffCharge' };
  }
  return { ok: false, grade: ERROR_GRADES.TASK, correctChoice: 'getOffCharge' };
}

/** 우산 여부에 따른 정류장 비 보기 목록(3개) */
export function getRainChoices(hasUmbrella) {
  return RAIN_CHOICES.filter(
    (c) => c.requiresUmbrella === null || c.requiresUmbrella === Boolean(hasUmbrella),
  );
}

/** 정류장 비 보기 채점 */
export function evaluateRainChoice(choice, hasUmbrella) {
  const correctChoice = hasUmbrella ? 'openUmbrella' : 'waitUnderShelter';
  if (choice === correctChoice) {
    return { ok: true, grade: null, correctChoice };
  }
  const grade =
    hasUmbrella && choice === 'waitUnderShelter' ? ERROR_GRADES.ALLOWED : ERROR_GRADES.TASK;
  return { ok: false, grade, correctChoice };
}

function hashSeed(seed) {
  if (typeof seed === 'number' && Number.isFinite(seed)) return seed >>> 0;
  const str = String(seed ?? 0);
  let h = 2166136261;
  for (let i = 0; i < str.length; i += 1) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

function createRng(seed) {
  let a = hashSeed(seed);
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** 노선·시각 기준 배차 간격(분). 7~9시는 peak, 그 외 offPeak */
export function getHeadway(world, routeId, minute) {
  const route = world?.routes?.find((r) => r.id === routeId);
  const isPeak = minute >= PEAK_START_MIN && minute < PEAK_END_MIN;
  if (isPeak) return route?.headway?.peak ?? 10;
  return route?.headway?.offPeak ?? 15;
}

function sortQueue(queue) {
  return queue
    .map((bus, idx) => ({ bus, idx }))
    .sort((a, b) => a.bus.arrivalMinute - b.bus.arrivalMinute || a.idx - b.idx)
    .map((x) => x.bus);
}

function stripIncidentFlags(bus) {
  const { crowded: _c, delayed: _d, ...rest } = bus;
  return rest;
}

function applyDelayBus(queue, minutes, rng) {
  const targetIdx = queue.findIndex((b) => b.target);
  if (targetIdx === -1 || !(minutes > 0)) return queue;

  const target = queue[targetIdx];
  const origArrival = target.arrivalMinute;
  const newArrival = origArrival + minutes;

  const beforeOthers = queue.filter((b) => !b.target && b.arrivalMinute <= origArrival);
  const templates = beforeOthers.length > 0 ? beforeOthers : queue.filter((b) => !b.target);

  const next = queue.map((b, i) =>
    i === targetIdx
      ? { ...b, arrivalMinute: newArrival, delayed: (b.delayed ?? 0) + minutes }
      : { ...b },
  );

  if (templates.length > 0) {
    const occupied = new Set(next.map((b) => b.arrivalMinute));
    const freeSlots = [];
    for (let m = origArrival + 1; m < newArrival; m += 1) {
      if (!occupied.has(m)) freeSlots.push(m);
    }
    const desired = 1 + Math.floor(rng() * 2); // seed 기반 1~2대
    const addCount = Math.min(desired, freeSlots.length);
    const pool = [...freeSlots];

    for (let i = 0; i < addCount; i += 1) {
      const slotIdx = Math.floor(rng() * pool.length);
      const slot = pool.splice(slotIdx, 1)[0];
      const tpl = templates[Math.floor(rng() * templates.length)];
      next.push({ ...stripIncidentFlags(tpl), arrivalMinute: slot, target: false });
    }
  }

  return sortQueue(next);
}

function applySkipBus(world, queue, count) {
  const idx = queue.findIndex((b) => b.target && !b.crowded);
  if (idx === -1 || !(count > 0)) return queue;

  const next = queue.map((b) => ({ ...b }));
  let prev = next[idx];
  const base = stripIncidentFlags(prev);

  for (let i = 0; i < count; i += 1) {
    prev.crowded = true;
    const hw = getHeadway(world, prev.routeId, prev.arrivalMinute);
    const replacement = { ...base, arrivalMinute: prev.arrivalMinute + hw, target: true };
    next.push(replacement);
    prev = replacement;
  }

  return sortQueue(next);
}

function collectEffects(world, incidentIds) {
  const byId = new Map((world?.incidents ?? []).map((inc) => [inc.id, inc]));
  const effects = [];
  for (const id of incidentIds ?? []) {
    const inc = byId.get(id);
    if (inc?.effects) effects.push(...inc.effects);
  }
  return effects;
}

/**
 * world와 run을 받아 사건 효과를 반영한 새 run을 반환한다(원본 불변).
 */
export function applyIncidents(world, run) {
  const rng = createRng(run.seed);
  const effects = collectEffects(world, run.incidents);

  let busQueue = (run.busQueue ?? []).map((b) => ({ ...b }));
  let cardLowBalance = Boolean(run.cardLowBalance);
  let relocatedStop = run.relocatedStop ? { ...run.relocatedStop } : null;
  const cueDisabled = [...(run.cueDisabled ?? [])];
  let rainAtBusStop = Boolean(run.rainAtBusStop);

  const incidentFx = {
    busDelayMin: 0,
    crowded: false,
    lowBalance: cardLowBalance,
    relocated: Boolean(relocatedStop),
    rain: rainAtBusStop,
  };

  // delayBus를 skipBus보다 먼저 적용해 지연된 첫 회사 버스 뒤에 만원 대체 버스가 배치되게 한다.
  for (const fx of effects) {
    if (fx.type === 'delayBus' && fx.minutes > 0) {
      busQueue = applyDelayBus(busQueue, fx.minutes, rng);
      incidentFx.busDelayMin += fx.minutes;
    }
  }

  for (const fx of effects) {
    if (fx.type === 'skipBus' && fx.count > 0) {
      busQueue = applySkipBus(world, busQueue, fx.count);
      incidentFx.crowded = true;
    } else if (fx.type === 'cardProblem' && fx.kind === 'lowBalance') {
      cardLowBalance = true;
      incidentFx.lowBalance = true;
    } else if (fx.type === 'relocateStop') {
      relocatedStop = {
        fromStopId: fx.stopId,
        toStopId: fx.toStopId,
        notice: fx.notice,
      };
      incidentFx.relocated = true;
    } else if (fx.type === 'disableCue' && fx.cue) {
      if (!cueDisabled.includes(fx.cue)) cueDisabled.push(fx.cue);
    } else if (fx.type === 'weatherChange' && fx.to === 'rain' && (fx.at ?? 'busStop') === 'busStop') {
      rainAtBusStop = true;
      incidentFx.rain = true;
    }
  }

  const boardableTarget = [...busQueue].reverse().find((b) => b.target && !b.crowded)
    ?? busQueue.find((b) => b.target);
  const targetHeadway = boardableTarget
    ? getHeadway(world, boardableTarget.routeId, boardableTarget.arrivalMinute)
    : (run.targetHeadway ?? 10);

  return {
    ...run,
    busQueue,
    cardLowBalance,
    relocatedStop,
    cueDisabled,
    rainAtBusStop,
    targetHeadway,
    incidentFx,
  };
}
```

---

### src/engine/sceneMachines/busStop.js
```js
// 정류장 장면 상태 기계 (M3 계획·검토 + M8 돌발 사건 반영) — 순수 reducer
//
// phase 흐름
//   approaching ─arrived→ dwelling ─choose(board)→ boardingCard ─cardTapped→ boarded | wrongBus | lowBalance
//                               ├─(만원 버스 board)→ crowdedFull ─crowdedOk→ departing
//                               ├─choose(pass)/timeout→ departing ─departed→ approaching(다음 버스) | rainStart
//                               ├─(회사 버스를 보내거나 놓침)→ missed
//                               └─(가나다 되묻기)→ confirming ─confirmAnswer→ (적용) | dwelling
//   lowBalance ─lowBalanceChoice(정답)→ approaching(충전 후 다음 회사 버스)
//   rainStart  ─rainChoice(정답)→ approaching
//   missed | wrongBus ─restartQueue→ approaching (새 버스 큐, 게임 시계 +분)
//
// 게임 시계(clock)는 사건으로 건너뛴다: 버스가 도착하면 그 버스 도착 시각, 다시 시작/충전하면 +분.
// events는 채점(M6)에 쓰는 결정 기록: { type, ... }

import { evaluateLowBalanceChoice, evaluateRainChoice } from '../incidents.js';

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
    askedOnBus: false,    // 이 버스에서 이미 되물었는지 (같은 버스에서 되묻기는 한 번만: M3 결과 검토)
    boardingWrong: false, // 카드 찍는 버스가 잘못 탄 버스인지
    restarts: 0,
    cardLowBalance: Boolean(run.cardLowBalance),
    lowBalanceResolved: false,
    lowBalance: null,     // { choice, ok, wrongTries, grade?, correctChoice? }
    rainAtBusStop: Boolean(run.rainAtBusStop),
    rainResolved: false,
    rain: null,           // { choice, ok, wrongTries, grade?, correctChoice? }
    hasUmbrella: Boolean(run.packedItemIds?.includes('umbrella')),
    targetHeadway: run.targetHeadway ?? 10,
    events: [],
  };
}

export const currentBus = (s) => s.queue[s.index] ?? null;

/** 지금 도착 안내 전광판(BIT)에 보일 버스: 아직 오지 않았거나 지금 서 있는 버스 (delayed 유지) */
export function upcomingBuses(s, max = 3) {
  return s.queue
    .slice(s.index, s.index + max)
    .map((b) => ({ ...b, etaMinutes: Math.max(0, b.arrivalMinute - s.clock) }));
}

const log = (s, e) => ({
  ...s,
  events: [...s.events, { ...e, clock: s.clock, bus: currentBus(s)?.number ?? null }],
});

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

function scheduleAfterCharge(s) {
  const bus = currentBus(s);
  const headway = s.targetHeadway ?? 10;
  const baseTime = Math.max(s.clock, bus.arrivalMinute);
  const nextArrival = baseTime + headway;
  const chargeMinutes = Math.min(5, Math.max(1, headway - 1));
  const nextClock = baseTime + chargeMinutes;
  const { crowded: _c, delayed: _d, ...baseBus } = bus;
  const nextTarget = { ...baseBus, arrivalMinute: nextArrival, target: true };

  const head = s.queue.slice(0, s.index + 1);
  const tail = [...s.queue.slice(s.index + 1), nextTarget].sort(
    (a, b) => a.arrivalMinute - b.arrivalMinute,
  );
  const queue = [...head, ...tail];
  const found = queue.findIndex((b, idx) => idx > s.index && b.arrivalMinute >= nextClock);
  const nextIndex = found === -1 ? queue.length - 1 : found;

  return { queue, index: nextIndex, clock: nextClock, nextArrival };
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
      if (bus.crowded) {
        if (a.board) return log({ ...s, phase: 'crowdedFull' }, { type: 'crowdedTried' });
        return log({ ...s, phase: 'departing' }, { type: 'choice', board: false, correct: true });
      }
      const correct = a.board === Boolean(bus.target);
      if (!correct && s.support.askAgain && !s.askedOnBus) {
        return log(
          { ...s, phase: 'confirming', confirmFor: a.board, asks: s.asks + 1, askedOnBus: true },
          { type: 'askAgain', board: a.board },
        );
      }
      return applyChoice(s, a.board);
    }
    case 'crowdedOk': {
      if (s.phase !== 'crowdedFull') return s;
      return { ...s, phase: 'departing' };
    }
    case 'confirmAnswer': {
      if (s.phase !== 'confirming') return s;
      if (a.keep) return applyChoice({ ...s, phase: 'dwelling' }, s.confirmFor);
      return log({ ...s, phase: 'dwelling', confirmFor: null }, { type: 'changedMind' });
    }
    case 'timeout': {
      if (s.phase !== 'dwelling') return s; // 되묻기·카드 찍는 중에는 시간이 멈춰 있음
      const bus = currentBus(s);
      if (bus.target && !bus.crowded) {
        return log({ ...s, errors: s.errors + 1, phase: 'missed' }, { type: 'timeoutMissedTarget' });
      }
      return log({ ...s, phase: 'departing' }, { type: 'timeoutPassed' });
    }
    case 'departed': {
      if (s.phase !== 'departing') return s;
      const index = s.index + 1;
      if (index >= s.queue.length) return { ...s, phase: 'missed' }; // 안전장치: 큐가 끝남
      if (s.rainAtBusStop && !s.rainResolved && index >= 1) {
        return log(
          {
            ...s,
            index,
            phase: 'rainStart',
            askedOnBus: false,
            rain: { choice: null, ok: false, wrongTries: 0 },
          },
          { type: 'rainStarted' },
        );
      }
      return { ...s, index, phase: 'approaching', askedOnBus: false };
    }
    case 'cardTapped': {
      if (s.phase !== 'boardingCard') return s;
      if (!s.boardingWrong && s.cardLowBalance && !s.lowBalanceResolved) {
        return log(
          {
            ...s,
            phase: 'lowBalance',
            lowBalance: { choice: null, ok: false, wrongTries: 0 },
          },
          { type: 'lowBalance' },
        );
      }
      return log({ ...s, phase: s.boardingWrong ? 'wrongBus' : 'boarded' }, { type: 'cardTapped' });
    }
    case 'lowBalanceChoice': {
      if (s.phase !== 'lowBalance') return s;
      const res = evaluateLowBalanceChoice(a.choice);
      const prevTries = s.lowBalance?.wrongTries ?? 0;
      if (!res.ok) {
        return log(
          {
            ...s,
            errors: s.errors + 1,
            lowBalance: {
              choice: a.choice,
              ok: false,
              wrongTries: prevTries + 1,
              grade: res.grade,
              correctChoice: res.correctChoice,
            },
          },
          { type: 'lowBalanceChoice', choice: a.choice, ok: false, grade: res.grade },
        );
      }
      const nextStop = scheduleAfterCharge(s);
      return log(
        {
          ...s,
          phase: 'approaching',
          queue: nextStop.queue,
          index: nextStop.index,
          clock: nextStop.clock,
          lowBalanceResolved: true,
          lowBalance: { choice: a.choice, ok: true, wrongTries: prevTries },
          boardingWrong: false,
          askedOnBus: false,
        },
        { type: 'lowBalanceChoice', choice: a.choice, ok: true, nextBusArrival: nextStop.nextArrival },
      );
    }
    case 'rainChoice': {
      if (s.phase !== 'rainStart') return s;
      const res = evaluateRainChoice(a.choice, s.hasUmbrella);
      const prevTries = s.rain?.wrongTries ?? 0;
      if (!res.ok) {
        return log(
          {
            ...s,
            errors: s.errors + 1,
            rain: {
              choice: a.choice,
              ok: false,
              wrongTries: prevTries + 1,
              grade: res.grade,
              correctChoice: res.correctChoice,
            },
          },
          {
            type: 'rainChoice',
            choice: a.choice,
            ok: false,
            grade: res.grade,
            correctChoice: res.correctChoice,
          },
        );
      }
      return log(
        {
          ...s,
          phase: 'approaching',
          rainResolved: true,
          rain: { choice: a.choice, ok: true, wrongTries: prevTries },
        },
        { type: 'rainChoice', choice: a.choice, ok: true },
      );
    }
    case 'hint': {
      if (!['dwelling', 'approaching', 'confirming'].includes(s.phase)) return s;
      return log({ ...s, hints: s.hints + 1 }, { type: 'hint' });
    }
    case 'restartQueue': {
      if (s.phase !== 'missed' && s.phase !== 'wrongBus') return s;
      return log(
        {
          ...s,
          phase: 'approaching',
          queue: a.queue,
          index: 0,
          clock: s.clock + (a.addMinutes ?? 0),
          restarts: s.restarts + 1,
          boardingWrong: false,
          askedOnBus: false,
        },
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
    crowdedTried: s.events.filter((e) => e.type === 'crowdedTried').length,
    lowBalance: s.lowBalance ? { choice: s.lowBalance.choice, ok: s.lowBalance.ok } : null,
    rain: s.rain
      ? { choice: s.rain.choice, ok: s.rain.ok, wrongTries: s.rain.wrongTries }
      : null,
  };
}
```

---

### tests/engine/incidents.test.js
```js
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';

import {
  applyIncidents,
  evaluateLowBalanceChoice,
  evaluateRainChoice,
  getRainChoices,
} from '../../src/engine/incidents.js';
import {
  initBusStop,
  busStopReducer,
  currentBus,
  upcomingBuses,
  busStopSummary,
  isBusStopSavePoint,
  restoreBusStop,
} from '../../src/engine/sceneMachines/busStop.js';

const WORLD = {
  routes: [
    { id: 'r200', headway: { peak: 8, offPeak: 14 } },
    { id: 'r510', headway: { peak: 10, offPeak: 18 } },
  ],
  incidents: [
    { id: 'bus-delay', name: '버스 지연', effects: [{ type: 'delayBus', minutes: 15 }] },
    { id: 'crowded-bus', name: '만원 버스', effects: [{ type: 'skipBus', count: 1 }] },
    {
      id: 'stop-relocated',
      name: '정류장 임시 이동',
      effects: [
        {
          type: 'relocateStop',
          stopId: 'home-front-a',
          toStopId: 'community-center-a',
          notice: '공사로 임시 이동합니다.',
        },
      ],
    },
    { id: 'bit-broken', name: '전광판 고장', effects: [{ type: 'disableCue', cue: 'bit' }] },
    { id: 'card-low-balance', name: '잔액 부족', effects: [{ type: 'cardProblem', kind: 'lowBalance' }] },
    {
      id: 'sudden-rain',
      name: '갑자기 비',
      effects: [
        { type: 'weatherChange', to: 'rain', at: 'busStop' },
        { type: 'requireItem', itemIds: ['umbrella'], mode: 'all' },
      ],
    },
  ],
};

function makeRun(overrides = {}) {
  return {
    seed: 101,
    incidents: [],
    packedItemIds: ['card'],
    plan: { atStop: 460, busArrival: 470 },
    busQueue: [
      { routeId: 'r100', direction: 'out', number: '100', headsign: '시청', busType: 'trunk', arrivalMinute: 463, target: false },
      { routeId: 'r305', direction: 'out', number: '305', headsign: '역전', busType: 'branch', arrivalMinute: 466, target: false },
      { routeId: 'r200', direction: 'out', number: '200', headsign: '공단', busType: 'trunk', arrivalMinute: 470, target: true },
      { routeId: 'r510', direction: 'out', number: '510', headsign: '터미널', busType: 'branch', arrivalMinute: 474, target: false },
    ],
    ...overrides,
  };
}

function deepFreeze(obj) {
  if (obj && typeof obj === 'object') {
    Object.freeze(obj);
    for (const v of Object.values(obj)) deepFreeze(v);
  }
  return obj;
}

const dispatchAll = (state, actions) => actions.reduce(busStopReducer, state);

describe('applyIncidents', () => {
  it('1. 사건이 없으면 원본을 변경하지 않고 기본 incidentFx를 반환한다', () => {
    const run = deepFreeze(makeRun());
    const out = applyIncidents(WORLD, run);

    assert.notEqual(out, run);
    assert.notEqual(out.busQueue, run.busQueue);
    assert.deepEqual(out.busQueue, run.busQueue);
    assert.deepEqual(out.incidentFx, {
      busDelayMin: 0,
      crowded: false,
      lowBalance: false,
      relocated: false,
      rain: false,
    });
  });

  it('2. delayBus: 회사 버스를 지연시키고 delayed 표시·중간 버스 1~2대 추가·정렬한다', () => {
    const run = deepFreeze(makeRun({ incidents: ['bus-delay'], seed: 7 }));
    const out = applyIncidents(WORLD, run);

    const target = out.busQueue.find((b) => b.target);
    assert.equal(target.arrivalMinute, 485);
    assert.equal(target.delayed, 15);
    assert.equal(out.incidentFx.busDelayMin, 15);

    // 원래 뒤에 있던 510번(474분)은 그대로 유지
    assert.ok(out.busQueue.some((b) => b.number === '510' && b.arrivalMinute === 474));

    // 지연 구간에 1~2대 추가
    const addedCount = out.busQueue.length - run.busQueue.length;
    assert.ok(addedCount >= 1 && addedCount <= 2);

    // 큐 오름차순 및 1분 이상 간격 유지
    for (let i = 1; i < out.busQueue.length; i += 1) {
      assert.ok(out.busQueue[i].arrivalMinute - out.busQueue[i - 1].arrivalMinute >= 1);
    }
  });

  it('3. delayBus: 같은 seed면 결정론적으로 완전히 동일한 큐를 만든다', () => {
    const a = applyIncidents(WORLD, makeRun({ incidents: ['bus-delay'], seed: 'seed-abc' }));
    const b = applyIncidents(WORLD, makeRun({ incidents: ['bus-delay'], seed: 'seed-abc' }));
    assert.deepEqual(a.busQueue, b.busQueue);
  });

  it('4. skipBus (피크 7~9시): 첫 회사 버스 crowded 표시 후 peak 배차 간격 뒤 회사 버스 추가', () => {
    const out = applyIncidents(WORLD, makeRun({ incidents: ['crowded-bus'] }));
    const targets = out.busQueue.filter((b) => b.target);

    assert.equal(targets.length, 2);
    assert.equal(targets[0].arrivalMinute, 470);
    assert.equal(targets[0].crowded, true);
    assert.equal(targets[1].arrivalMinute, 478); // r200 peak = 8분
    assert.equal(targets[1].crowded, undefined);
    assert.equal(out.incidentFx.crowded, true);
  });

  it('5. skipBus (비피크 9시 이후): offPeak 배차 간격을 사용한다', () => {
    const run = makeRun({
      incidents: ['crowded-bus'],
      plan: { atStop: 545, busArrival: 550 },
      busQueue: [
        { routeId: 'r200', direction: 'out', number: '200', headsign: '공단', busType: 'trunk', arrivalMinute: 550, target: true },
      ],
    });
    const out = applyIncidents(WORLD, run);
    const targets = out.busQueue.filter((b) => b.target);

    assert.equal(targets.length, 2);
    assert.equal(targets[1].arrivalMinute, 564); // r200 offPeak = 14분
  });

  it('6. cardProblem(lowBalance): cardLowBalance와 incidentFx.lowBalance를 켠다', () => {
    const out = applyIncidents(WORLD, makeRun({ incidents: ['card-low-balance'] }));
    assert.equal(out.cardLowBalance, true);
    assert.equal(out.incidentFx.lowBalance, true);
  });

  it('7. relocateStop: relocatedStop에 fromStopId/toStopId/notice를 기록한다', () => {
    const out = applyIncidents(WORLD, makeRun({ incidents: ['stop-relocated'] }));
    assert.deepEqual(out.relocatedStop, {
      fromStopId: 'home-front-a',
      toStopId: 'community-center-a',
      notice: '공사로 임시 이동합니다.',
    });
    assert.equal(out.incidentFx.relocated, true);
  });

  it('8. disableCue(bit): cueDisabled에 bit를 담는다', () => {
    const out = applyIncidents(WORLD, makeRun({ incidents: ['bit-broken'] }));
    assert.deepEqual(out.cueDisabled, ['bit']);
  });

  it('9. sudden-rain: rainAtBusStop과 incidentFx.rain을 켠다', () => {
    const out = applyIncidents(WORLD, makeRun({ incidents: ['sudden-rain'] }));
    assert.equal(out.rainAtBusStop, true);
    assert.equal(out.incidentFx.rain, true);
  });

  it('10. 복합 사건(지연+만원+잔액부족+비)을 충돌 없이 함께 반영한다', () => {
    const out = applyIncidents(
      WORLD,
      makeRun({ incidents: ['crowded-bus', 'bus-delay', 'card-low-balance', 'sudden-rain'] }),
    );
    const targets = out.busQueue.filter((b) => b.target);
    assert.equal(targets.length, 2);
    assert.equal(targets[0].arrivalMinute, 485);
    assert.equal(targets[0].delayed, 15);
    assert.equal(targets[0].crowded, true);
    assert.equal(targets[1].arrivalMinute, 493);
    assert.equal(targets[1].crowded, undefined);
    assert.deepEqual(out.incidentFx, {
      busDelayMin: 15,
      crowded: true,
      lowBalance: true,
      relocated: false,
      rain: true,
    });
  });
});

describe('busStop 돌발 사건 확장', () => {
  it('11. 만원 버스: 타기 선택은 오류 아님 → crowdedFull → crowdedOk → 다음 회사 버스 탑승', () => {
    const run = applyIncidents(WORLD, makeRun({ incidents: ['crowded-bus'] }));
    let s = initBusStop(run);
    // 100, 305 보내기
    s = dispatchAll(s, [
      { type: 'arrived' }, { type: 'choose', board: false }, { type: 'departed' },
      { type: 'arrived' }, { type: 'choose', board: false }, { type: 'departed' },
      { type: 'arrived' },
    ]);
    assert.equal(currentBus(s).crowded, true);

    s = busStopReducer(s, { type: 'choose', board: true });
    assert.equal(s.phase, 'crowdedFull');
    assert.equal(s.errors, 0);
    assert.equal(s.events.at(-1).type, 'crowdedTried');

    s = dispatchAll(s, [
      { type: 'crowdedOk' },
      { type: 'departed' },
      { type: 'arrived' }, { type: 'choose', board: false }, { type: 'departed' }, // 510(474분)
      { type: 'arrived' }, { type: 'choose', board: true }, { type: 'cardTapped' }, // 200(478분)
    ]);
    const sum = busStopSummary(s);
    assert.equal(sum.boarded, true);
    assert.equal(sum.errors, 0);
    assert.equal(sum.crowdedTried, 1);
  });

  it('12. 만원 버스: 보내기와 timeout 모두 놓침(missed)이나 오류가 아니다', () => {
    const run = applyIncidents(WORLD, makeRun({
      incidents: ['crowded-bus'],
      busQueue: [{ routeId: 'r200', direction: 'out', number: '200', headsign: '공단', busType: 'trunk', arrivalMinute: 470, target: true }],
    }));

    const sPass = dispatchAll(initBusStop(run), [{ type: 'arrived' }, { type: 'choose', board: false }]);
    assert.equal(sPass.phase, 'departing');
    assert.equal(sPass.errors, 0);

    const sTime = dispatchAll(initBusStop(run), [{ type: 'arrived' }, { type: 'timeout' }]);
    assert.equal(sTime.phase, 'departing');
    assert.equal(sTime.errors, 0);
  });

  it('13. 만원 버스에서는 askAgain 지원이 켜져 있어도 되묻지 않는다', () => {
    const run = applyIncidents(WORLD, makeRun({
      incidents: ['crowded-bus'],
      busQueue: [{ routeId: 'r200', direction: 'out', number: '200', headsign: '공단', busType: 'trunk', arrivalMinute: 470, target: true }],
    }));
    const s = dispatchAll(initBusStop(run, { askAgain: true }), [
      { type: 'arrived' },
      { type: 'choose', board: true },
    ]);
    assert.equal(s.phase, 'crowdedFull');
    assert.equal(s.asks, 0);
  });

  it('14. 잔액 부족: sneak(critical)·cash(task) 오답 후 getOffCharge 정답으로 충전·다음 버스 탑승', () => {
    const run = applyIncidents(WORLD, makeRun({
      incidents: ['card-low-balance'],
      busQueue: [{ routeId: 'r200', direction: 'out', number: '200', headsign: '공단', busType: 'trunk', arrivalMinute: 470, target: true }],
    }));
    let s = dispatchAll(initBusStop(run), [
      { type: 'arrived' },
      { type: 'choose', board: true },
      { type: 'cardTapped' },
    ]);
    assert.equal(s.phase, 'lowBalance');

    s = busStopReducer(s, { type: 'lowBalanceChoice', choice: 'sneak' });
    assert.equal(s.phase, 'lowBalance');
    assert.equal(s.errors, 1);
    assert.equal(s.events.at(-1).grade, 'critical');

    s = busStopReducer(s, { type: 'lowBalanceChoice', choice: 'cash' });
    assert.equal(s.phase, 'lowBalance');
    assert.equal(s.errors, 2);
    assert.equal(s.events.at(-1).grade, 'task');

    s = busStopReducer(s, { type: 'lowBalanceChoice', choice: 'getOffCharge' });
    assert.equal(s.phase, 'approaching');
    assert.equal(s.lowBalanceResolved, true);
    assert.ok(s.clock > 470);
    assert.equal(currentBus(s).arrivalMinute, 478); // 470 + peak 8

    s = dispatchAll(s, [
      { type: 'arrived' },
      { type: 'choose', board: true },
      { type: 'cardTapped' },
    ]);
    const sum = busStopSummary(s);
    assert.equal(sum.boarded, true);
    assert.deepEqual(sum.lowBalance, { choice: 'getOffCharge', ok: true });
    assert.equal(evaluateLowBalanceChoice('sneak').grade, 'critical');
  });

  it('15. 잔액 부족 사건이어도 잘못 탄 버스에서 카드 찍으면 기존대로 wrongBus가 된다', () => {
    const run = applyIncidents(WORLD, makeRun({ incidents: ['card-low-balance'] }));
    const s = dispatchAll(initBusStop(run), [
      { type: 'arrived' },
      { type: 'choose', board: true },
      { type: 'cardTapped' },
    ]);
    assert.equal(s.phase, 'wrongBus');
    assert.equal(busStopSummary(s).lowBalance, null);
  });

  it('16. 갑자기 비(우산 있음): 1번째 버스 지나간 뒤 1회 rainStart, 오답 안내 후 openUmbrella로 계속', () => {
    const run = applyIncidents(WORLD, makeRun({
      incidents: ['sudden-rain'],
      packedItemIds: ['card', 'umbrella'],
    }));
    assert.equal(getRainChoices(true).length, 3);

    let s = dispatchAll(initBusStop(run), [
      { type: 'arrived' }, { type: 'choose', board: false }, { type: 'departed' },
    ]);
    assert.equal(s.phase, 'rainStart');

    s = busStopReducer(s, { type: 'rainChoice', choice: 'walkInRain' });
    assert.equal(s.phase, 'rainStart');
    assert.equal(s.rain.correctChoice, 'openUmbrella');
    assert.equal(s.errors, 1);

    s = busStopReducer(s, { type: 'rainChoice', choice: 'openUmbrella' });
    assert.equal(s.phase, 'approaching');

    // 두 번째 버스 지나가도 rainStart는 다시 뜨지 않음
    s = dispatchAll(s, [
      { type: 'arrived' }, { type: 'choose', board: false }, { type: 'departed' },
    ]);
    assert.equal(s.phase, 'approaching');
    assert.deepEqual(busStopSummary(s).rain, { choice: 'openUmbrella', ok: true, wrongTries: 1 });
  });

  it('17. 갑자기 비(우산 없음): waitUnderShelter가 정답이고 openUmbrella는 오답이다', () => {
    const run = applyIncidents(WORLD, makeRun({
      incidents: ['sudden-rain'],
      packedItemIds: ['card'],
    }));
    let s = dispatchAll(initBusStop(run), [
      { type: 'arrived' }, { type: 'choose', board: false }, { type: 'departed' },
      { type: 'rainChoice', choice: 'goHome' },
    ]);
    assert.equal(s.phase, 'rainStart');
    assert.equal(evaluateRainChoice('openUmbrella', false).ok, false);

    s = busStopReducer(s, { type: 'rainChoice', choice: 'waitUnderShelter' });
    assert.equal(s.phase, 'approaching');
    assert.deepEqual(busStopSummary(s).rain, { choice: 'waitUnderShelter', ok: true, wrongTries: 1 });
  });

  it('18. 버스 지연 upcomingBuses 표시·잘못 탑승(wrongBus)·기존 저장/복원 동작 유지', () => {
    const run = applyIncidents(WORLD, makeRun({ incidents: ['bus-delay'], seed: 5 }));
    const s0 = initBusStop(run);
    assert.equal(isBusStopSavePoint(s0), true);
    assert.equal(restoreBusStop(s0), s0);

    const upcoming = upcomingBuses(s0, 10);
    const delayedTarget = upcoming.find((b) => b.target);
    assert.equal(delayedTarget.delayed, 15);
    assert.equal(delayedTarget.etaMinutes, 25); // 485 - 460

    // 기다리다 지쳐 다른 번호 탑승 → 기존대로 wrongBus
    const sWrong = dispatchAll(s0, [
      { type: 'arrived' },
      { type: 'choose', board: true },
      { type: 'cardTapped' },
    ]);
    assert.equal(sWrong.phase, 'wrongBus');
    assert.equal(busStopSummary(sWrong).wrongBoards, 1);
  });
});
```
