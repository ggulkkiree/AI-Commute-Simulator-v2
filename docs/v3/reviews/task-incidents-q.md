# 작업 요청: 돌발 사건을 정류장 장면에 실제로 반영하는 엔진 (E8 돌발 대처, M8)

전공과(성인 특수교육) 학생용 출근 시뮬레이터 v3. 지금은 사건(incidents) id가 RunSpec에만 들어 있고 **정류장 장면에는 반영이 안 됩니다**(회사에 연락하기 장면의 '몇 분 늦음'만 씀). 아래 4가지를 순수 함수로 만들어 주세요. 화면(React)은 Claude가 합니다.

## 만들 파일 (각 300줄 이내, 답 전체 30KB 이내)
1. `src/engine/incidents.js` — 새 파일
2. `src/engine/sceneMachines/busStop.js` — **아래 현재 코드 전체를 고친 전체 파일** (기존 동작·이벤트 형식은 그대로 유지, 기존 테스트가 깨지면 안 됨)
3. `tests/engine/incidents.test.js` — 새 테스트 16개 이상 (node:test + node:assert/strict, 순수 함수, Date·Math.random 금지)

## 1) `applyIncidents(world, run)` → 새 run (원본 불변)
run 형식: `{ seed, incidents: ['bus-delay', ...], plan: { atStop, busArrival, ... }, busQueue: [{ routeId, direction, number, headsign, busType, arrivalMinute, target }], ... }` (busQueue는 arrivalMinute 오름차순, target=true 가 회사 버스 1대). world.incidents 는 아래 events.js 형식, world.routes[i].headway = { peak, offPeak }(분).
- `delayBus {minutes}`: 회사 버스(target) arrivalMinute += minutes, 그 버스에 `delayed: minutes` 표시. 회사 버스 뒤의 다른 버스는 그대로 두고, 앞에 오던 다른 버스 중 일부를 회사 버스 전으로 더 넣어 기다리는 동안 다른 번호가 지나가게 (seed 기반, 1~2대, 1분 이상 간격). 큐는 다시 정렬.
- `skipBus {count}` (만원 버스): 회사 버스 첫 대에 `crowded: true`, 그 뒤 배차 간격(7~9시는 peak) 뒤에 같은 노선 회사 버스 1대 추가(target: true, crowded 없음). → 큐에 target이 2대가 될 수 있음: **첫 대는 탈 수 없는 버스**.
- `cardProblem {kind:'lowBalance'}`: run에 `cardLowBalance: true`
- `relocateStop`: run에 `relocatedStop: { fromStopId, toStopId, notice }` (정류장 장면에는 영향 없음, 걷기 화면이 씀)
- `disableCue {cue:'bit'}`: 지금처럼 화면이 처리 → 여기서는 run.cueDisabled = ['bit'] 만
- 새 사건 **`sudden-rain`(갑자기 비)**: events.js에 넣을 사건 데이터도 제안해 주세요. 제안: 정류장에서 기다리는 중에 비가 오기 시작 → 학생 우산 여부(run.packedItemIds에 'umbrella' 있으면 우산 펼치기, 없으면 '정류장 지붕 아래에서 기다리기'가 정답, '비 맞으며 걸어가기/집에 돌아가기'는 오답). 효과 타입은 기존 EFFECT_TYPES(requireItem, speedFactor, addMinutes, delayBus, skipBus, blockPath, relocateStop, disableCue, cardProblem, shiftStartTime) 중에서만 쓰거나, 꼭 필요하면 새 타입 1개 `weatherChange {to:'rain', at:'busStop'}`.
- 반환 run에 `incidentFx: { busDelayMin, crowded, lowBalance, relocated, rain }` 요약도.

## 2) busStop.js 확장 (현재 코드 아래)
- **만원 버스**: 현재 버스가 `crowded`일 때 `choose(board:true)` → 오류 아님, `phase:'crowdedFull'`(화면: '사람이 너무 많아 못 타요. 다음 버스를 기다려요.'), 이벤트 `{type:'crowdedTried'}`. `choose(board:false)` → 오류 아님, 'departing'(놓침 아님). `crowdedFull` 에서 `{type:'crowdedOk'}` → 'departing'. timeout도 놓침 아님.
- **잔액 부족**: `initBusStop(run, support)`가 run.cardLowBalance를 기억. 회사 버스에서 `cardTapped` 첫 번째 → `phase:'lowBalance'` (단말기 '잔액이 부족합니다'). 여기서 고르기 `{type:'lowBalanceChoice', choice}`: 실제 한국 시내버스 현실에 맞는 보기 3개를 정해 주세요(예: 'getOffCharge' 기사님께 말씀드리고 내려서 편의점에서 충전 → 다음 회사 버스(배차 간격 뒤) 타기 = 정답 / 'sneak' 그냥 들어가 앉기 = critical 오류 / 'cash' 현금 내기 — 요즘 현금 없는 버스가 많다는 점 고려해 정답/오답 판단 근거 써 주세요). 정답이면 큐에 다음 회사 버스를 넣고 clock 진행, 잔액 부족은 해결된 것으로(다음 카드 찍기는 통과).
- **비**: 사건이 있으면 큐의 n번째(1번째 버스가 지나간 뒤) 시점에 `phase:'rainStart'` 한 번 → `{type:'rainChoice', choice}` 정답이면 원래 흐름 계속, 오답이면 오류 기록 후 정답 안내(정답 보기 다시 고르게).
- **버스 지연**: 화면용 `upcomingBuses`가 `delayed` 표시를 그대로 넘기게. 지연을 모르고 기다리다 지쳐 다른 번호를 타면 기존대로 wrongBus.
- 채점용 `busStopSummary` 에 `{ crowdedTried, lowBalance: { choice, ok }, rain: { choice, ok, wrongTries } }` 추가. 오류 등급 제안도 (critical/task/allowed).

## 현재 busStop.js 전체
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
    askedOnBus: false,    // 이 버스에서 이미 되물었는지 (같은 버스에서 되묻기는 한 번만: M3 결과 검토)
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
      if (!correct && s.support.askAgain && !s.askedOnBus) {
        return log({ ...s, phase: 'confirming', confirmFor: a.board, asks: s.asks + 1, askedOnBus: true }, { type: 'askAgain', board: a.board });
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
      return { ...s, index, phase: 'approaching', askedOnBus: false };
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
        { ...s, phase: 'approaching', queue: a.queue, index: 0, clock: s.clock + (a.addMinutes ?? 0), restarts: s.restarts + 1, boardingWrong: false, askedOnBus: false },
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

## 현재 events.js (사건 데이터)
```js
// 사건 요소 풀 (기획서 4·7장, ARCHITECTURE 검토 반영: 선언적 효과 타입, M1 데이터 검토 반영)
// 장면은 아래 효과 종류(type)만 해석한다. 새 사건은 효과를 조합해서 만든다.
export const EFFECT_TYPES = [
  'requireItem',     // { itemIds, mode: 'any'|'all' } 이 물건이 없으면 결과(예: 비 맞음) 발생
  'addMinutes',      // { minutes, reason } 시간이 지나감 (예: 늦잠)
  'delayBus',        // { minutes } 버스 도착이 늦어짐
  'skipBus',         // { count } 만원 버스라 다음 n대를 못 탐
  'relocateStop',    // { stopId, toStopId, notice } 정류장 임시 이동 안내문 (toStopId는 같은 노선이 서는 정류장이어야 함: 무결성 검사)
  'speedFactor',     // { scene, factor } 걷기 속도 변화 (예: 눈길)
  'blockPath',       // { mapId, segmentId, notice } 공사로 길 막힘 → 돌아가기
  'disableCue',      // { cue: 'bit'|'announcement'|'phone' } 정보 단서가 고장·약화 (예: 전광판 고장)
  'shiftStartTime',  // { minutes, from } 담당자 연락으로 출근 시간 변경
  'cardProblem',     // { kind: 'lowBalance'|'forgotten' } 교통카드 문제 → 충전·대체 행동 선택
  'insertRecovery',  // { trigger: 'missedStop'|'wrongBus'|'oppositeBus', recovery } 실수 후 복구 장면을 끼워 넣음
];

// 실수 후 복구 방법 (insertRecovery가 가리킴). 장면 시퀀스를 동적으로 덧붙인다.
export const recoveries = {
  missedStop: { scenes: ['alightNext', 'crossToPairStop', 'busStopInbound'], addMinutesApprox: 10 },
  wrongBus: { scenes: ['alightNext', 'crossToPairStop', 'busStopInbound', 'busStop'], addMinutesApprox: 15 },
  oppositeBus: { scenes: ['alightNext', 'crossToPairStop', 'busStop'], addMinutesApprox: 12 },
};

export const weather = [
  { id: 'sunny', name: '맑음', icon: 'sun', effects: [] },
  { id: 'rain', name: '비', icon: 'rain', effects: [{ type: 'requireItem', itemIds: ['umbrella'], mode: 'all' }, { type: 'speedFactor', scene: 'walk', factor: 0.9 }] },
  { id: 'hot', name: '더움', icon: 'hot', effects: [{ type: 'requireItem', itemIds: ['water', 'fan'], mode: 'any' }] },
  { id: 'cold', name: '추움', icon: 'cold', effects: [{ type: 'requireItem', itemIds: ['coat'], mode: 'all' }] },
  { id: 'dust', name: '미세먼지 나쁨', icon: 'dust', effects: [{ type: 'requireItem', itemIds: ['mask'], mode: 'all' }] },
  { id: 'snow', name: '눈', icon: 'snow', effects: [{ type: 'requireItem', itemIds: ['coat'], mode: 'all' }, { type: 'speedFactor', scene: 'walk', factor: 0.8 }, { type: 'delayBus', minutes: 5 }] },
];

// 실수로 생기는 상황(정류장 지나침, 잘못 탑승)은 사건 풀에 넣지 않고 언제든 insertRecovery로 처리한다.
export const incidents = [
  { id: 'oversleep', name: '늦잠', stageMin: 4, effects: [{ type: 'addMinutes', minutes: 15, reason: '알람을 끄고 다시 잠들었어요' }] },
  { id: 'bus-delay', name: '버스 지연', stageMin: 4, effects: [{ type: 'delayBus', minutes: 15 }] },
  { id: 'crowded-bus', name: '만원 버스', stageMin: 4, effects: [{ type: 'skipBus', count: 1 }] },
  { id: 'construction', name: '공사 중 길 막힘', stageMin: 4, effects: [{ type: 'blockPath', mapId: 'haessal-dong', segmentId: 'main-crossing', notice: '공사 중입니다. 돌아가 주세요.' }] },
  // 200번과 510번 모두 서는 햇살동주민센터로 이동 → 어느 단계에서 뽑혀도 탈 수 있음
  { id: 'stop-relocated', name: '정류장 임시 이동', stageMin: 4, effects: [{ type: 'relocateStop', stopId: 'home-front-a', toStopId: 'community-center-a', notice: '공사로 햇살아파트 정류장을 햇살동주민센터 앞으로 임시 이동합니다.' }] },
  { id: 'bit-broken', name: '도착 안내 전광판 고장', stageMin: 4, effects: [{ type: 'disableCue', cue: 'bit' }] },
  { id: 'card-low-balance', name: '교통카드 잔액 부족', stageMin: 4, effects: [{ type: 'cardProblem', kind: 'lowBalance' }] },
  { id: 'shift-earlier', name: '오늘은 30분 일찍', stageMin: 5, effects: [{ type: 'shiftStartTime', minutes: -30, from: 'manager' }] },
];
```

## 답 형식
각 파일마다 블록 바로 위 줄에 `### src/engine/incidents.js` 처럼 경로를 쓰고 ```js 코드 블록. 그 외 설명은 짧게(잔액 부족·비 정답 근거, 채점 등급 제안, events.js에 넣을 sudden-rain 데이터 한 줄).