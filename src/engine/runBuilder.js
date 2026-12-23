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
  // 사건(incidents)도 포함: RunSpec이 사건 id를 가리키므로 사건 데이터가 바뀌면 옛 이어하기는 버린다 (M3 결과 검토)
  return hashCode(JSON.stringify([world.stops, world.routes, world.companies, world.stages, world.incidents, world.companyPool]));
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
 * @param opts   { stageId, student, seed, level?, companyId? }  companyId: 연습 배정에서 정한 회사(resolvePractice), 없으면 단계 기본 회사
 * @returns RunSpec
 */
// stage: 연습 과정 밖의 판 설계를 직접 넘길 때 (오픈월드 하루 OW-DAY), startTimeText: 출근 시간을 정해서 (오픈월드 퀘스트)
export function buildRun(world, { stageId, student, seed, level = student?.level ?? 'na', companyId: chosenCompany = null, stage: givenStage = null, startTimeText: givenStart = null }) {
  const rng = createRng(seed);
  const stage = givenStage ?? world.stages.find((s) => s.id === stageId);
  if (!stage) throw new Error(`단계 '${stageId}' 없음`);
  const companyIdUsed = chosenCompany ?? (stage.companyId === 'random' ? pick(createRng(`${seed}:company`), world.companyPool ?? []) : stage.companyId);
  const company = world.companies.find((c) => c.id === companyIdUsed);
  if (!company) throw new Error(`회사 '${companyIdUsed}' 없음`);
  const routeById = new Map(world.routes.map((r) => [r.id, r]));
  const companyRoute = routeById.get(company.routeId);
  const support = world.supportLevels[level] ?? world.supportLevels.na;

  // 1) 출근 시간·날씨·사건
  const startTimeText = givenStart ?? (stage.random.startTime ? pick(rng, company.startTimes) : company.startTimes[0]);
  const [h, m] = startTimeText.split(':').map(Number);
  const startTime = h * 60 + m;
  const weatherId = pick(rng, stage.random.weather);
  const wet = ['rain', 'snow'].includes(weatherId); // 벌써 비·눈이 오는 날에 '갑자기 비'가 또 오지 않게
  const pool = (stage.random.incidentPool
    ? world.incidents.filter((x) => stage.random.incidentPool.includes(x.id))
    : world.incidents.filter((x) => x.stageMin <= stage.order))
    .filter((x) => !(wet && x.effects?.some((e) => e.type === 'weatherChange')));
  const incidents = sample(rng, pool, stage.random.incidents ?? 0).map((x) => x.id);

  // 2) 노선별 출발 어긋남 (매판 도착 순서가 바뀜 → 외우기 방지)
  const offsets = {};
  for (const r of world.routes) offsets[r.id] = randInt(rng, Math.max(1, r.headway.peak));

  // 3) 출근 카드 (계획에는 당일 사건을 넣지 않음)
  const plan = planCommute(world, { companyId: company.id, startTime, routineMinutes: routineTotal(student?.routine ?? []), offsets });

  // 4) 정류장에 오는 버스 순서 (RunSpec이 이 판의 진실: 장면·도착 안내 전광판은 이것만 본다)
  const busStopStep = stage.sequence.find((x) => x.scene === 'busStop');
  const count = Math.max(2, (busStopStep?.params?.busCount ?? 3) + (support.busCountDelta ?? 0));
  // 정류장 임시 이동: 옮긴 정류장에도 서는 버스만
  const moved = world.incidents.filter((x) => incidents.includes(x.id)).flatMap((x) => x.effects ?? []).find((e) => e.type === 'relocateStop' && e.stopId === company.boardStopId);
  const stopsHere = (id) => boardingDirection(routeById.get(id), company.boardStopId) && (!moved || boardingDirection(routeById.get(id), moved.toStopId) === boardingDirection(routeById.get(id), company.boardStopId));
  const distractorIds = shuffle(rng, world.busPools[stage.random.busPool] ?? [])
    .filter((id) => id !== company.routeId && routeById.has(id) && stopsHere(id));
  const picked = [];
  for (let i = 0; picked.length < count - 1 && distractorIds.length; i++) picked.push(distractorIds[i % distractorIds.length]);
  // 회사 버스 앞에 올 수 있는 버스는 정류장 도착(atStop)~회사 버스 사이(최소 1분 간격)뿐
  const roomBefore = Math.max(0, plan.busArrival - plan.atStop - 1);
  // fixedOrder(오리엔테이션): 다른 버스 1대가 먼저 오고 회사 버스가 다음에 (모든 학생이 같은 안내를 받게)
  const before = stage.random.fixedOrder ? Math.min(1, picked.length, roomBefore) : Math.min(randInt(rng, count), picked.length, roomBefore);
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

  // 4-1) 늦잠 같은 '늦게 나오는' 사건(addMinutes): 집 아침 장면(morning)이 없는 판에서는 화면 시계로 겪게 함 (M8)
  //   계획(출근 카드)은 그대로, 실제로 집에서 나오는 시각·정류장 도착·버스 순서만 그만큼 뒤로 민다.
  const lateStartMin = stage.sequence.some((x) => x.scene === 'morning') ? 0
    : world.incidents.filter((x) => incidents.includes(x.id))
      .flatMap((x) => x.effects ?? []).filter((e) => e.type === 'addMinutes')
      .reduce((a, e) => a + (e.minutes ?? 0), 0);
  if (lateStartMin > 0) for (const b of queue) b.arrivalMinute += lateStartMin;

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
    lateStartMin,
  };
}

/** 회사 버스를 놓친 뒤: 같은 노선 다음 버스(배차 간격 뒤) + 섞는 버스 1대를 앞에 둔 새 큐 */
export function queueAfterMiss(world, run, missedArrival, seed = `${run.seed}:miss:${missedArrival}`) {
  const rng = createRng(seed);
  const route = world.routes.find((r) => r.id === run.busQueue.find((b) => b.target).routeId);
  const headway = (missedArrival >= 7 * 60 && missedArrival < 9 * 60) ? route.headway.peak : route.headway.offPeak;
  // 사건 표시(만원·지연)는 다음 버스에 옮기지 않음 (M8)
  const { crowded: _c, delayed: _d, ...base } = [...run.busQueue].reverse().find((b) => b.target && !b.crowded) ?? run.busQueue.find((b) => b.target);
  const target = { ...base, arrivalMinute: missedArrival + headway };
  const others = run.busQueue.filter((b) => !b.target).map(({ crowded: _c2, delayed: _d2, ...b }) => b);
  const q = [target];
  if (others.length) q.unshift({ ...pick(rng, others), arrivalMinute: target.arrivalMinute - 1 });
  return q;
}
