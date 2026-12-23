// 장면이 시작할 때의 게임 시각 — 순수 함수 (2026-12-24)
// 안내 카드·장면·이어하기가 모두 이것을 씀. 앞 장면에서 흐른 시각이 먼저, 겪지 않은 것은 계획으로 셈
// (정류장에 8:54에 닿았는데 8:48로 되돌아가거나, 퇴근할 때도 아침 시각이던 것을 고침)
import { makeIndex, rideMinutes } from './routes.js';

const WORK_HOURS = 4; // 퀘스트가 없는 연습의 하루 근무 시간

/** @returns 분 | null (모르거나, 앞 장면에서 흐른 그대로) */
export function sceneClock(p, r) {
  const step = p?.scenes?.[p.index];
  const plan = r?.plan;
  if (!step || !plan) return null;
  const round = step.round ?? 1;
  // 끝난 장면의 요약은 장면 순서와 같은 차례로 쌓임
  const done = (p.summaries ?? []).map((x, i) => ({ ...x, params: p.scenes[i]?.params ?? {} })).filter((x) => (x.round ?? 1) === round);
  const last = (scene, ok = () => true) => done.filter((x) => x.scene === scene && ok(x)).at(-1)?.summary ?? null;
  const late = r.lateStartMin ?? 0;
  const ride = last('busRide', (x) => !x.home);
  const atWork = last('walk', (x) => x.params.from === 'alight')?.clock ?? (ride?.clock != null ? ride.clock + plan.walkToCompany : null); // 회사에 닿은 시각
  switch (step.scene) {
    case 'leaveHome': return plan.leaveHome + late;
    case 'walk':
      if (step.params?.from === 'alight') return ride?.clock ?? plan.startTime - plan.arrivalBuffer - plan.walkToCompany;
      return plan.leaveHome + late;
    case 'busStop': return plan.atStop + late + (r.walkLateMin ?? 0); // 퇴근길 판이면 회사 앞 정류장에 닿는 시각
    case 'busRide': return last('busStop')?.clock ?? plan.busArrival;
    case 'weatherApp': case 'entryItems': case 'contact': {
      const stop = step.scene === 'contact' ? last('busStop') : null;
      if (stop) return stop.clock;
      const up = last('morning');
      return up ? plan.leaveHome + late + (up.leavingLateMin ?? 0) : null; // 아침 준비를 마친 뒤
    }
    case 'clockIn': case 'work': return atWork;
    case 'clockOut': case 'homeSide':
      if (r.trip) return plan.leaveHome;
      return atWork == null ? null : Math.max(atWork, plan.startTime + (p.ow?.quest?.workHours ?? WORK_HOURS) * 60);
    default: return null;
  }
}

/**
 * 걸어서 정류장에 닿은 시각(clock)이 계획보다 늦으면(신호 기다리기·돌아온 길) 그 시각부터 이어지는 판으로
 * 버스도 그만큼 뒤로: 이미 지나간 버스를 기다리게 하지 않음 (늦은 만큼은 회사 도착 시각에 그대로 남음)
 */
export function afterWalk(r, clock) {
  const planned = r.plan.atStop + (r.lateStartMin ?? 0);
  const walkLateMin = Math.max(0, Math.floor(clock) - planned);
  if (!walkLateMin) return r;
  const first = Math.min(...r.busQueue.map((b) => b.arrivalMinute));
  const shift = Math.max(0, planned + walkLateMin + 1 - first);
  return { ...r, walkLateMin, busQueue: shift ? r.busQueue.map((b) => ({ ...b, arrivalMinute: b.arrivalMinute + shift })) : r.busQueue };
}

/** 정류장에서 이 시각에 버스를 타면 회사에 몇 분 늦나. boardStopId = 임시 정류장 (버스를 더 오래 탐) */
export function lateAtWork(world, r, clock, boardStopId = null) {
  const co = world.companies.find((c) => c.id === r.companyId);
  const ride = boardStopId && co ? rideMinutes(makeIndex(world), co.routeId, co.direction, boardStopId, co.alightStopId) : r.plan.ride;
  return clock + ride + r.plan.walkToCompany - r.plan.startTime;
}
