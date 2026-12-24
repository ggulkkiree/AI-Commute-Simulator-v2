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
    clock: run.plan.atStop + (run.lateStartMin ?? 0) + (run.walkLateMin ?? 0), // 늦게 나왔거나 걷다가 늦었으면 그만큼 늦게 도착 (버스 순서도 맞춰 밀려 있음)
    support: {
      askAgain: Boolean(support?.askAgain),
      revealAfterErrors: support?.revealAfterErrors ?? null,
    },
    errors: 0,
    hints: 0,
    asks: 0,
    revealed: false,      // 도움 사다리 마지막 칸(정답 버튼 밝히기)까지 갔는지
    hintRung: 0,          // 도움 사다리 (선생님 QA 2026-12-09): 0 스스로 / 1 번호 보기 / 2 내 번호와 비교 / 3 정답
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
/** 지금 선 버스를 타는 것이 맞나: 내 버스이고, 사람이 가득 차지 않았을 때 */
export const shouldBoard = (bus) => Boolean(bus?.target && !bus.crowded);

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
    case 'tick': { // 아직 안 온 버스를 기다리는 동안 시계와 도착 안내가 1분씩 흘러감 (갑자기 건너뛰지 않게)
      const bus = currentBus(s);
      if (s.phase !== 'approaching' || !bus || bus.arrivalMinute - s.clock <= 1) return s;
      return { ...s, clock: s.clock + 1 };
    }
    case 'arrived': {
      if (s.phase !== 'approaching') return s;
      const bus = currentBus(s);
      // 정답을 처음부터 밝히지 않음 (선생님 QA 2026-12-09) — 앞에서 틀렸으면 '번호 보기' 칸부터 시작
      const startRung = s.support.revealAfterErrors !== null && s.errors >= s.support.revealAfterErrors ? 1 : 0;
      return { ...s, phase: 'dwelling', clock: Math.max(s.clock, bus.arrivalMinute), hintRung: startRung };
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
            hintRung: 0,
            phase: 'rainStart',
            askedOnBus: false,
            rain: { choice: null, ok: false, wrongTries: 0 },
          },
          { type: 'rainStarted' },
        );
      }
      return { ...s, index, phase: 'approaching', askedOnBus: false, hintRung: 0 }; // 도움은 버스마다 첫 칸부터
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
          hintRung: 0,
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
      // 힌트 버튼(학생이 요청) 또는 auto(나·다: 기다려도 못 고르면 저절로) — 정차 중이면 도움 사다리 한 칸 위로
      if (['lowBalance', 'rainStart'].includes(s.phase)) { // 돌발 사건: 몇 번째 도움인지는 화면이 셈 (3 = 정답이 반짝임)
        const n = Math.min(a.rung ?? 1, 3);
        return log({ ...s, hints: s.hints + 1, revealed: s.revealed || n >= 3 }, { type: 'hint', rung: n });
      }
      if (!['dwelling', 'confirming'].includes(s.phase)) return s; // 버스를 기다리는 동안은 고르는 차례가 아님 → 도움으로 세지 않음 (말은 화면이 함)
      const rung = Math.min((s.hintRung ?? 0) + 1, 3);
      if (a.auto && rung === (s.hintRung ?? 0)) return s;
      const next = { ...s, hints: a.auto ? s.hints : s.hints + 1, hintRung: rung, revealed: s.revealed || rung >= 3 };
      const out = log(next, { type: a.auto ? 'prompt' : 'hint', rung });
      return rung >= 3 && !s.revealed ? log(out, { type: 'revealed' }) : out;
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
          hintRung: 0,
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
  if (!Array.isArray(saved.events) || !Number.isFinite(saved.clock)) return null;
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
    maxHintRung: Math.max(0, ...s.events.filter((e) => e.type === 'hint' || e.type === 'prompt').map((e) => e.rung ?? 0)),
    autoPrompts: s.events.filter((e) => e.type === 'prompt').length,
    wrongBoards: s.events.filter((e) => e.type === 'choice' && e.board && !e.correct).length,
    missedTarget: s.events.filter((e) => e.type === 'missedTarget' || e.type === 'timeoutMissedTarget').length,
    restarts: s.restarts,
    clock: s.clock,
    crowdedTried: s.events.filter((e) => e.type === 'crowdedTried').length,
    lowBalance: s.lowBalance ? { choice: s.lowBalance.choice, ok: s.lowBalance.ok } : null,
    rain: s.rain
      ? { choice: s.rain.choice, ok: s.rain.ok, wrongTries: s.rain.wrongTries }
      : null,
    // 잔액 부족·갑자기 비에서 틀린 고르기 (채점: 등급별) — M8
    incidentErrors: s.events
      .filter((e) => (e.type === 'lowBalanceChoice' || e.type === 'rainChoice') && !e.ok)
      .map((e) => ({ grade: e.grade, code: `${e.type === 'lowBalanceChoice' ? 'lowBalance' : 'rain'}_${e.choice}` })),
  };
}
