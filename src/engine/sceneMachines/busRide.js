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
      // '반드시 내려야 함'(종점·지나침 한계)은 벨을 눌렀든 안 눌렀든 계속 탈 수 없다 (M3 결과 검토: 종점 계속 타기 → NaN 버그)
      const mustAlight = isTerminal || overshoot;
      if (s.bell || mustAlight) {
        const forced = mustAlight ? (isTerminal ? 'terminal' : 'overshoot') : null;
        const next = { ...s, phase: 'doorsOpen', forced, bellStop: s.bell };
        return mustAlight && !s.bell ? log(next, { type: 'forcedStop', reason: forced }) : next;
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
      const onTarget = s.atStopId === s.targetStopId;
      // 잘못 누른 벨을 바로잡음(자기 교정) / 내릴 곳에서 계속 탐(지나침)
      return log(
        { ...s, phase: 'riding', bell: false, departedStopId: s.atStopId, atStopId: null },
        onTarget ? { type: 'passedTarget', via: 'stayOn', stopId: s.atStopId } : { type: 'stayOn', selfCorrected: true, stopId: s.atStopId },
      );
    }
    case 'cardTapped': {
      if (s.phase !== 'alightingCard') return s;
      const at = idxOf(s, s.atStopId);
      const target = idxOf(s, s.targetStopId);
      const status = at === target ? 'arrived' : at < target ? 'early' : 'overshot';
      return log({ ...s, phase: 'alighted', result: { status, stopId: s.atStopId, trap: s.atStopId === s.trapStopId } }, { type: 'alighted', status, stopId: s.atStopId });
    }
    case 'hint': { // auto = 나·다에서 기다려도 못 해서 저절로 올라간 도움 (학생이 부탁한 힌트로 세지 않음)
      if (s.phase === 'alighted') return s;
      return log({ ...s, hints: a.auto ? s.hints : s.hints + 1 }, { type: a.auto ? 'prompt' : 'hint', rung: a.rung ?? null });
    }
    // 고르기 기록 (2026-12-24, 점수에는 넣지 않음): 자리 고르기 / 위험한 고르기('place' 안 잡고 서기, 'stand' 움직일 때 일어나기)
    case 'placed': return log(s, { type: 'placed', place: a.place });
    case 'unsafe': return log(s, { type: 'unsafe', what: a.what });
    default:
      return s;
  }
}

/** 이어하기 저장용: 정류장을 떠나 달리기 시작한 지점 */
export const isBusRideSavePoint = (s) => s.phase === 'riding';

/** 이어하기 복원: 달리는 중 상태만, 그 구간 처음부터 */
export function restoreBusRide(saved) {
  if (!saved || saved.phase !== 'riding' || !Array.isArray(saved.stopIds) || !Array.isArray(saved.segmentMinutes)) return null;
  const i = saved.stopIds.indexOf(saved.departedStopId);
  if (i < 0 || i >= saved.stopIds.length - 1) return null; // 종점에서는 달릴 수 없음
  if (!Number.isFinite(saved.clock) || !Array.isArray(saved.events)) return null;
  return { ...saved, bell: false, atStopId: null }; // 그 구간 처음부터, 벨은 다시
}

/** 결과 요약 (채점·기록용) */
export function busRideSummary(s) {
  const bells = s.events.filter((e) => e.type === 'bell');
  const stopId = s.result?.stopId ?? null;
  return {
    alighted: s.phase === 'alighted',
    status: s.result?.status ?? null,
    alightedStopId: stopId,                                   // M4: 실제 내린 정류장에서 걷기 시작
    stopsFromTarget: stopId ? idxOf(s, stopId) - idxOf(s, s.targetStopId) : null, // -: 일찍, +: 지나침
    trap: Boolean(s.result?.trap),
    bellCorrect: bells.some((b) => b.correct),
    wrongBells: bells.filter((b) => !b.correct).length,
    selfCorrected: s.events.filter((e) => e.type === 'stayOn' && e.selfCorrected).length,
    passedTarget: s.events.some((e) => e.type === 'passedTarget'),
    forced: s.events.find((e) => e.type === 'forcedStop')?.reason ?? null,
    hints: s.hints,
    autoPrompts: s.events.filter((e) => e.type === 'prompt').length,
    revealed: s.events.some((e) => (e.type === 'hint' || e.type === 'prompt') && (e.rung ?? 0) >= 3), // 정답을 반짝여 준 적이 있나
    place: s.events.find((e) => e.type === 'placed')?.place ?? null,
    unsafe: s.events.filter((e) => e.type === 'unsafe').length,
    clock: s.clock,
  };
}
