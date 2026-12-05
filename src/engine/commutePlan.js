// 나의 아침 루틴 + 출근 시간 → 나의 출근 안내 카드 (시간 계획 방식 A, 기획서 5·6장)
// 실제 버스 시각표에 맞춘다: 회사에 (출근 시각 - 여유)까지 닿을 수 있는 가장 늦은 버스를 고르고,
// 그 버스가 정류장에 오기 조금 전에 정류장에 서 있도록 집에서 나오는 시각을 정한다.
import { arrivalsAtStop, rideMinutes, makeIndex } from './routes.js';

export class PlanError extends Error {
  constructor(code, message) { super(message); this.code = code; }
}

/** 예외 대신 결과로 돌려주는 안전한 버전 (화면에서 쓰기): { ok: true, plan } | { ok: false, code, reason } */
export function tryPlanCommute(world, input, opts) {
  try {
    return { ok: true, plan: planCommute(world, input, opts) };
  } catch (e) {
    return { ok: false, code: e.code ?? 'error', reason: e instanceof PlanError ? e.message : '출근 계획을 만들 수 없어요.' };
  }
}

// 주의: 출근 카드는 '계획'이므로 당일 사건(지연)을 넣지 않는다(delayByRoute 기본 {}). 실제 운행 지연은 장면에서 따로.
export const PLAN_DEFAULTS = {
  arrivalBuffer: 10,  // 회사에 몇 분 일찍 도착할지 (카드에 "여유 10분"으로 보여 줌: 숨은 규칙 금지)
  stopWait: 3,        // 버스 오기 몇 분 전에 정류장에 서 있을지
};

/**
 * @returns {{
 *   startTime, wakeUp, leaveHome, atStop, busArrival, busNumber, headsign, alightArrival, companyArrival,
 *   routineMinutes, walkToStop, ride, walkToCompany, arrivalBuffer, stopWait
 * }}
 */
export function planCommute(world, { companyId, startTime, routineMinutes, offsets = {}, delayByRoute = {} }, opts = {}) {
  const { arrivalBuffer, stopWait } = { ...PLAN_DEFAULTS, ...opts };
  const idx = makeIndex(world);
  const company = world.companies.find((c) => c.id === companyId);
  if (!company) throw new Error(`회사 '${companyId}' 없음`);
  const route = world.routes.find((r) => r.id === company.routeId);
  const ride = rideMinutes(idx, company.routeId, company.direction, company.boardStopId, company.alightStopId);
  const latestCompanyArrival = startTime - arrivalBuffer;
  const latestBusAtStop = latestCompanyArrival - company.walkMinutes.stopToCompany - ride;

  // 하루 버스 도착 목록에서 latestBusAtStop 이하인 가장 늦은 버스
  const dayStart = 4 * 60;
  const all = arrivalsAtStop(idx, company.boardStopId, dayStart, { perRoute: 400, offsets, delayByRoute })
    .filter((x) => x.routeId === company.routeId && x.direction === company.direction);
  const candidates = all.filter((x) => x.arrivalMinute <= latestBusAtStop);
  if (!candidates.length) throw new PlanError('noBus', '출근 시각이 너무 일러서 첫차로도 늦어요. 출근 시각을 늦춰 주세요.');
  // 정렬에 기대지 않고 가장 늦은 버스를 고른다
  const bus = candidates.reduce((best, x) => (x.arrivalMinute > best.arrivalMinute ? x : best));

  const atStop = bus.arrivalMinute - stopWait;
  const leaveHome = atStop - company.walkMinutes.homeToStop;
  const wakeUp = leaveHome - routineMinutes;
  if (wakeUp < 4 * 60) throw new PlanError('tooEarly', '아침 준비 시간이 길어서 새벽 4시 전에 일어나야 해요. 준비 시간이나 출근 시각을 조정해 주세요.');
  const alightArrival = bus.arrivalMinute + ride;
  return {
    startTime,
    wakeUp,
    leaveHome,
    atStop,
    busArrival: bus.arrivalMinute,
    busNumber: route.number,
    headsign: route.directions[company.direction].headsign,
    alightArrival,
    companyArrival: alightArrival + company.walkMinutes.stopToCompany,
    routineMinutes,
    walkToStop: company.walkMinutes.homeToStop,
    ride,
    walkToCompany: company.walkMinutes.stopToCompany,
    arrivalBuffer,
    stopWait,
  };
}
