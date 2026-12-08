import { test } from 'node:test';
import assert from 'node:assert/strict';
import { world } from '../../src/data/index.js';
import { homeTripOf, buildHomeRun, tripCompany, evaluateHomeTrip } from '../../src/engine/homeTrip.js';
import { buildRun } from '../../src/engine/runBuilder.js';
import { owDayScenes, applyDayResult, normalizeOpenWorld, defaultOpenWorld, createDailyQuest, evaluateDay } from '../../src/engine/openWorld.js';
import { OW_STAGE, OW_JOBS, CARD_RULES, MIN_WAGE, WAGE_YEAR } from '../../src/data/openWorld.js';
import { settleQuests } from '../../src/engine/workLife.js';

test('퇴근길: 회사 4곳 모두 집 앞(건너편)까지 가는 길이 있음, 반대 방향·길 건너편에서 탐', () => {
  for (const j of OW_JOBS) {
    const t = homeTripOf(world, j.companyId);
    assert.ok(t, j.companyId);
    const co = world.companies.find((c) => c.id === j.companyId);
    assert.notEqual(t.direction, co.direction);
    assert.equal(t.alightStopId, 'home-front-b');
  }
  const bakery = homeTripOf(world, 'sunshine-bakery');
  assert.deepEqual([bakery.boardStopId, bakery.crossStreet], ['bakery-front-b', true]);
  const logi = homeTripOf(world, 'green-logistics');
  assert.deepEqual([logi.boardStopId, logi.crossStreet], ['industrial-terminal', false], '종점은 같은 정류장에서 탐');
});

test('퇴근길 판: 퇴근 뒤 오는 내 버스, 집 바로 앞 정류장이 함정, 장면은 trip을 봄', () => {
  const student = { level: 'na', routine: [] };
  const run = buildRun(world, { stageId: OW_STAGE.id, stage: OW_STAGE, student, seed: 'h1', companyId: 'sunshine-bakery', startTimeText: '09:00' });
  const leave = 13 * 60;
  const h = buildHomeRun(world, run, { leaveMin: leave });
  const target = h.busQueue.find((b) => b.target);
  assert.equal(target.number, '200');
  assert.equal(target.headsign, '시청');
  assert.ok(target.arrivalMinute >= leave + h.trip.walkToStop);
  assert.equal(h.trapStopId, 'pharmacy-b');
  assert.equal(h.startTime, null);
  assert.equal(h.morning.plan, run.plan);
  const co = tripCompany(world, h);
  assert.deepEqual([co.boardStopId, co.alightStopId, co.direction], ['bakery-front-b', 'home-front-b', 'inbound']);
  assert.equal(tripCompany(world, run).boardStopId, 'home-front-a', '출근 판은 그대로');
});

test('하루 장면: 회사 가는 날만 퇴근길 (건너야 하면 정류장 고르기부터)', () => {
  const work = { kind: 'work' };
  const s = owDayScenes(work, { homeTrip: homeTripOf(world, 'sunshine-bakery') }).map((x) => x.scene);
  assert.deepEqual(s.slice(-4), ['clockOut', 'homeSide', 'busStop', 'busRide']);
  const t = owDayScenes(work, { homeTrip: homeTripOf(world, 'green-logistics') }).map((x) => x.scene);
  assert.deepEqual(t.slice(-3), ['clockOut', 'busStop', 'busRide']);
  const c = owDayScenes({ kind: 'center', trainingJobType: 'packing' }, { homeTrip: homeTripOf(world, 'sunshine-bakery') }).map((x) => x.scene);
  assert.ok(!c.includes('homeSide'));
});

test('퇴근길 결과: 집 앞에서 내리면 성공, 퀘스트·배지·요금 두 번', () => {
  const ok = evaluateHomeTrip({ side: { wrongPicks: 1 }, stop: { boarded: true, wrongBoards: 0, missedTarget: 0 }, ride: { alighted: true, status: 'arrived', stopsFromTarget: 0 } });
  assert.deepEqual([ok.ok, ok.rode, ok.wrongSide], [true, true, 1]);
  const early = evaluateHomeTrip({ stop: { boarded: true, wrongBoards: 0 }, ride: { alighted: true, stopsFromTarget: -1 } });
  assert.equal(early.ok, false);

  const MIN = MIN_WAGE[WAGE_YEAR];
  const o = normalizeOpenWorld({ ...defaultOpenWorld(), day: 5, trust: 70, cardBalance: 10000, quests: settleQuests({}),
    job: { companyId: 'sunshine-bakery', jobType: 'packing', startTime: '09:00', wage: MIN, hiredDay: 4 } });
  const q = createDailyQuest({ studentId: 's01', ow: o, companies: world.companies });
  const day = evaluateDay({ quest: q, arrival: 9 * 60 - 5, work: { wrongPlacements: 0, completedRounds: 2, rounds: 2 } });
  const r = applyDayResult(o, q, { ...day, home: ok });
  assert.equal(r.ow.cardBalance, 10000 - 2 * CARD_RULES.fare);
  assert.equal(r.ow.quests.commute_home, 'done');
  assert.ok(r.questsDone.includes('commute_home'));
  assert.ok(r.newBadges.includes('commute_home'));
  const r2 = applyDayResult(o, q, { ...day, home: early });
  assert.equal(r2.ow.quests.commute_home, 'pending');
  assert.equal(r2.ow.cardBalance, 10000 - 2 * CARD_RULES.fare, '탔으면 요금은 빠짐');
});
