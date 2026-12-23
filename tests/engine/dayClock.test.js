import test from 'node:test';
import assert from 'node:assert/strict';
import { world } from '../../src/data/index.js';
import { buildRun } from '../../src/engine/runBuilder.js';
import { applyIncidents } from '../../src/engine/incidents.js';
import { initBusStop } from '../../src/engine/sceneMachines/busStop.js';
import { sceneClock, afterWalk, lateAtWork } from '../../src/engine/dayClock.js';
import { owDayScenes } from '../../src/engine/openWorld.js';
import { buildHomeRun, homeTripOf } from '../../src/engine/homeTrip.js';

const student = { id: 's', level: 'na' };
const run = (stageId, seed = 'a', companyId = 'sunshine-bakery') => buildRun(world, { stageId, student, seed, companyId });
const at = (scenes, index, summaries, r, extra = {}) => sceneClock({ scenes, index, summaries, ...extra }, r);
const walk = { scene: 'walk', params: {} };
const alight = { scene: 'walk', params: { from: 'alight' } };
const S = (scene) => ({ scene, params: {} });

test('출근길 시각은 앞으로만 감: 나가기 → 정류장 → 버스 → 회사 → 퇴근', () => {
  const r = run('INT-L1');
  const scenes = [walk, S('busStop'), S('busRide'), alight, S('clockIn'), S('work'), S('clockOut')];
  const clocks = [r.plan.leaveHome, r.plan.atStop, r.plan.busArrival, r.plan.alightArrival, r.plan.companyArrival];
  const sums = [];
  const seen = [];
  scenes.forEach((x, i) => { // 장면마다: 시작 시각을 적고, 계획대로 끝난 것으로 다음 장면에
    seen.push(at(scenes, i, sums, r));
    sums.push({ scene: x.scene, summary: { clock: [r.plan.atStop, r.plan.busArrival, r.plan.alightArrival, r.plan.companyArrival][i] ?? null } });
  });
  assert.deepEqual(seen.slice(0, 5), clocks);
  assert.equal(seen[5], r.plan.companyArrival, '일하기 = 회사에 닿은 시각');
  assert.equal(seen[6], r.plan.startTime + 240, '퇴근 = 출근 시각 + 4시간');
  for (let i = 1; i < seen.length; i += 1) assert.ok(seen[i] >= seen[i - 1], `${scenes[i].scene} ${seen[i]}`);
});

test('버스에서 내려 바로 회사로 이어지는 연습: 걸어간 시간만큼 지남 / 회사 일만 하는 연습: 시각 없음', () => {
  const r = run('INT-L1');
  const scenes = [S('busStop'), S('busRide'), S('clockIn')];
  const sums = [{ scene: 'busStop', summary: { clock: 520 } }, { scene: 'busRide', summary: { clock: 533 } }];
  assert.equal(at(scenes, 1, sums.slice(0, 1), r), 520, '버스 안 = 버스를 탄 시각');
  assert.equal(at(scenes, 2, sums, r), 533 + r.plan.walkToCompany);
  assert.equal(at([S('clockIn'), S('work'), S('clockOut')], 2, [], r), null);
});

test('다음 라운드는 앞 라운드의 시각을 이어받지 않음', () => {
  const r = run('E8-L1');
  const scenes = [1, 2].flatMap((round) => [{ scene: 'busStop', round, params: {} }, { scene: 'contact', round, params: {} }]);
  const sums = [{ scene: 'busStop', round: 1, summary: { clock: 555 } }, { scene: 'contact', round: 1, summary: {} }];
  assert.equal(at(scenes, 1, sums.slice(0, 1), r), 555);
  assert.equal(at(scenes, 2, sums, r), r.plan.atStop);
});

test('아침 준비 뒤의 장면은 집을 나설 시각, 늦게 나서면 그만큼 뒤', () => {
  const r = run('E2-L3');
  const scenes = [S('morning'), S('weatherApp'), S('contact')];
  assert.equal(at(scenes, 0, [], r), null, '아침 준비는 장면이 시계를 보여 줌');
  assert.equal(at(scenes, 1, [{ scene: 'morning', summary: { leavingLateMin: 0 } }], r), r.plan.leaveHome);
  assert.equal(at(scenes, 2, [{ scene: 'morning', summary: { leavingLateMin: 15 } }, { scene: 'weatherApp', summary: {} }], r), r.plan.leaveHome + 15);
});

test('걷다가 늦으면 정류장에도 늦게 닿고, 지나간 버스를 기다리게 하지 않음', () => {
  for (let i = 0; i < 30; i += 1) {
    const r = run('INT-L1', `w${i}`);
    assert.equal(afterWalk(r, r.plan.atStop), r, '제시간이면 그대로');
    assert.equal(afterWalk(r, r.plan.atStop - 2), r, '일찍 닿아도 그대로');
    for (const late of [1, 4, 25]) {
      const w = afterWalk(r, r.plan.atStop + late + 0.6);
      assert.equal(w.walkLateMin, late);
      const s = initBusStop(applyIncidents(world, w), null);
      assert.equal(s.clock, r.plan.atStop + late, '정류장 시계 = 걸어서 닿은 시각');
      assert.ok(s.queue.every((b) => b.arrivalMinute > s.clock), '버스는 모두 그 뒤에 옴');
      const gap = (q) => q.map((b) => b.arrivalMinute - q[0].arrivalMinute);
      assert.deepEqual(gap(w.busQueue), gap(r.busQueue), '버스 순서와 간격은 그대로');
      assert.equal(at([walk, S('busStop')], 1, [{ scene: 'walk', summary: { clock: r.plan.atStop + late } }], w), s.clock, '상단 시계도 같음');
    }
  }
});

test('회사에 늦는 분: 계획대로 타면 여유 10분, 임시 정류장에서 타면 버스를 더 오래 탐', () => {
  const r = run('E8-L3');
  const usual = lateAtWork(world, r, r.plan.busArrival);
  assert.equal(usual, r.plan.companyArrival - r.plan.startTime);
  assert.ok(usual <= -r.plan.arrivalBuffer);
  assert.ok(lateAtWork(world, r, r.plan.busArrival, 'community-center-a') > usual);
});

test('오픈월드 하루: 퇴근 뒤에는 아침 시각으로 돌아가지 않음', () => {
  const r = run('INT-L1');
  const quest = { kind: 'work', companyId: r.companyId, startTime: '09:00', workHours: 4 };
  const scenes = owDayScenes(quest, { alightWalk: true, homeTrip: homeTripOf(world, r.companyId) });
  const p = { ow: { quest } };
  const upTo = (i) => scenes.slice(0, i).map((x) => ({ scene: x.scene, ...(x.params?.home ? { home: true } : {}), summary: { clock: x.scene === 'busStop' ? r.plan.busArrival : x.scene === 'busRide' ? r.plan.alightArrival : r.plan.companyArrival } }));
  const out = scenes.findIndex((x) => x.scene === 'clockOut');
  assert.equal(at(scenes, out, upTo(out), r, p), r.plan.startTime + 240);
  const home = buildHomeRun(world, afterWalk(r, r.plan.atStop + 6), { leaveMin: r.plan.startTime + 240 });
  assert.equal(home.walkLateMin, 0, '아침에 걷다가 늦은 것은 퇴근길에 다시 더하지 않음');
  const stop = scenes.findIndex((x) => x.scene === 'busStop' && x.params?.home);
  assert.equal(at(scenes, stop, upTo(stop), home, p), home.plan.atStop);
  assert.ok(home.plan.atStop > r.plan.startTime + 240);
});
