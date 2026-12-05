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
