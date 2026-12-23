// 퇴근길 버스 (OW8): 회사 일이 끝나면 버스를 타고 집에 감 — 출근 노선을 반대 방향으로
// - 타는 곳: 아침에 내린 정류장의 길 건너편(짝 정류장). 짝이 없는 종점이면 같은 정류장
// - 내리는 곳: 집 앞 정류장의 길 건너편(햇살아파트, 시청 방면)
// - 장면은 출근 버스 장면(정류장·버스 안)을 그대로 쓰고, RunSpec에 trip을 얹어 '회사' 대신 이 길을 보게 함
import { makeIndex, oppositeDirection, arrivalsAtStop, rideMinutes, routesAtStop, stopsBetween } from './routes.js';
import { createRng, shuffle } from './random.js';
import { CARD_RULES } from '../data/openWorld.js';

/** 이 회사에서 집으로 가는 길. 노선이 집 앞(건너편)에 서지 않으면 null */
export function homeTripOf(world, companyId) {
  const co = world.companies.find((c) => c.id === companyId);
  if (!co) return null;
  const route = world.routes.find((r) => r.id === co.routeId);
  if (!route) return null;
  const direction = oppositeDirection(co.direction);
  const stopById = new Map(world.stops.map((s) => [s.id, s]));
  const morningOff = stopById.get(co.alightStopId);
  const morningOn = stopById.get(co.boardStopId);
  const boardStopId = morningOff?.pairStopId ?? co.alightStopId;
  const alightStopId = morningOn?.pairStopId ?? co.boardStopId;
  const ids = route.directions[direction]?.stopIds ?? [];
  const b = ids.indexOf(boardStopId);
  const a = ids.indexOf(alightStopId);
  if (b < 0 || a < 0 || a <= b) return null;
  return {
    companyId: co.id,
    routeId: co.routeId,
    direction,
    boardStopId,
    alightStopId,
    morningStopId: co.alightStopId, // 아침에 내린 곳 (= 회사 쪽 길가)
    crossStreet: boardStopId !== co.alightStopId, // 길을 건너야 하나
    walkToStop: co.walkMinutes?.stopToCompany ?? 3,
    walkHome: co.walkMinutes?.homeToStop ?? 5,
  };
}

/** 정류장 장면·버스 안 장면이 보는 '회사' (퇴근길이면 trip으로 바꿔 끼움) */
export function tripCompany(world, run) {
  const co = world.companies.find((c) => c.id === run?.companyId);
  if (!co || !run?.trip) return co;
  const { routeId, direction, boardStopId, alightStopId } = run.trip;
  return { ...co, routeId, direction, boardStopId, alightStopId };
}

/**
 * 퇴근길 판: 출근 판(run)을 바탕으로 버스 순서만 새로
 * @param leaveMin 회사를 나서는 시각(분) — 퇴근 시각
 */
export function buildHomeRun(world, run, { leaveMin, seed = `${run.seed}:home` }) {
  const trip = homeTripOf(world, run.companyId);
  if (!trip) return null;
  const idx = makeIndex(world);
  const rng = createRng(seed);
  const atStop = Math.round(leaveMin + trip.walkToStop);
  const route = world.routes.find((r) => r.id === trip.routeId);
  const rows = arrivalsAtStop(idx, trip.boardStopId, atStop + 2, { perRoute: 3, offsets: run.offsets ?? {} });
  const t = rows.find((x) => x.routeId === trip.routeId && x.direction === trip.direction);
  const busArrival = t ? t.arrivalMinute : atStop + 6;
  const ride = rideMinutes(idx, trip.routeId, trip.direction, trip.boardStopId, trip.alightStopId);
  // 섞는 버스: 이 정류장에 서는 다른 노선 (없으면 내 버스만 — 길 건너편 고르기와 내릴 곳이 오늘의 연습)
  const others = shuffle(rng, routesAtStop(idx, trip.boardStopId).filter((x) => x.routeId !== trip.routeId)).slice(0, 2);
  const queue = others.map((x, i) => ({ routeId: x.routeId, direction: x.direction, number: x.number, headsign: x.headsign, busType: x.busType, arrivalMinute: i === 0 ? busArrival - 1 : busArrival + 2, target: false }));
  queue.push({ routeId: route.id, direction: trip.direction, number: route.number, headsign: route.directions[trip.direction].headsign, busType: route.busType, arrivalMinute: busArrival, target: true });
  queue.sort((a, b) => a.arrivalMinute - b.arrivalMinute);
  // 함정 정류장: 집 바로 앞 정류장(예: 햇살약국) — 일찍 내리지 않게
  const between = stopsBetween(idx, trip.routeId, trip.direction, trip.boardStopId, trip.alightStopId).slice(1, -1); // 양 끝 빼고
  const trapStopId = between.length ? between.at(-1) : null;
  return {
    ...run,
    seed: String(seed),
    trip,
    morning: { plan: run.plan, lateStartMin: run.lateStartMin ?? 0, startTime: run.startTime }, // 출근길 계획 (하루 정산에 씀)
    incidents: [],
    lateStartMin: 0,
    walkLateMin: 0,
    alarmShift: 0,
    startTime: null,
    plan: { ...run.plan, leaveHome: Math.round(leaveMin), atStop, busArrival, ride, alightArrival: busArrival + ride, busNumber: route.number, headsign: route.directions[trip.direction].headsign, walkToStop: trip.walkToStop },
    busQueue: queue,
    trapStopId,
  };
}

/**
 * 퇴근길 결과 (하루 정산용)
 * @param side   길 건너편 고르기 장면 요약 { wrongPicks } 또는 null(건너지 않는 곳)
 * @param stop   정류장 장면 요약 (busStopSummary)
 * @param ride   버스 안 장면 요약 (busRideSummary)
 */
export function evaluateHomeTrip({ side = null, stop = null, ride = null }) {
  const rode = Boolean(stop?.boarded);
  const wrongSide = side?.wrongPicks ?? 0;
  const wrongBoards = stop?.wrongBoards ?? 0;
  const missed = stop?.missedTarget ?? 0;
  const status = ride?.status ?? null;
  const home = Boolean(ride?.alighted) && (ride?.stopsFromTarget ?? 1) === 0;
  return {
    rode,
    home,
    ok: rode && home && wrongBoards === 0,
    wrongSide,
    wrongBoards,
    missed,
    status,
    stopsFromTarget: ride?.stopsFromTarget ?? null,
    fare: rode ? CARD_RULES.fare : 0,
  };
}
