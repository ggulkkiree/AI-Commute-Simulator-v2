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
