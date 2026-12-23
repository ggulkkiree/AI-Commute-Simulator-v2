import { test } from 'node:test';
import assert from 'node:assert/strict';
import { world } from '../../src/data/index.js';
import { buildRun, queueAfterMiss, dataVersionOf } from '../../src/engine/runBuilder.js';
import { createDefaultState, saveCheckpoint, loadCheckpoint, clearCheckpoint } from '../../src/engine/records.js';

const student = createDefaultState().students[0];

test('늦잠(addMinutes): 아침 장면 없는 판은 버스 순서를 미루고 lateStartMin 기록, 계획(카드)은 그대로', () => {
  let found = 0;
  for (let i = 0; i < 300 && found < 3; i++) {
    const r = buildRun(world, { stageId: 'INT-L3', student, seed: `late${i}` });
    if (!r.incidents.includes('oversleep')) { assert.equal(r.lateStartMin, 0); continue; }
    found++;
    assert.equal(r.lateStartMin, 15);
    assert.equal(r.busQueue.find((b) => b.target).arrivalMinute, r.plan.busArrival + 15);
    assert.ok(r.busQueue.every((b) => b.arrivalMinute >= r.plan.atStop + 15 - 3));
  }
  assert.ok(found > 0, '늦잠 판을 찾지 못함');
  // 아침 장면이 있는 단계(E2 Lv.3 늦잠 잔 날)는 장면 안에서 다루므로 미루지 않음
  const e2 = world.stages.find((s) => s.sequence.some((x) => x.scene === 'morning') && s.random.incidentPool?.includes('oversleep'));
  if (e2) assert.equal(buildRun(world, { stageId: e2.id, student, seed: 'm' }).lateStartMin, 0);
});

test('같은 시드는 같은 판, JSON으로 저장해도 그대로', () => {
  const a = buildRun(world, { stageId: 'INT-L1', student, seed: 'abc' });
  const b = buildRun(world, { stageId: 'INT-L1', student, seed: 'abc' });
  assert.deepEqual(a, b);
  assert.deepEqual(JSON.parse(JSON.stringify(a)), a);
});

test('버스 큐에는 회사 버스가 정확히 한 대, 도착 순서대로, 최소 1분 간격', () => {
  for (let i = 0; i < 40; i++) {
    const r = buildRun(world, { stageId: 'INT-L1', student, seed: `s${i}` });
    assert.equal(r.busQueue.filter((b) => b.target).length, 1);
    const target = r.busQueue.find((b) => b.target);
    assert.equal(target.number, '200');
    assert.equal(target.headsign, '햇살마을');
    assert.equal(target.arrivalMinute, r.plan.busArrival);
    for (let k = 1; k < r.busQueue.length; k++) assert.ok(r.busQueue[k].arrivalMinute - r.busQueue[k - 1].arrivalMinute >= 1);
    // 회사 버스 앞 버스는 학생이 정류장에 선 뒤에 온다
    for (const b of r.busQueue) assert.ok(b.arrivalMinute > r.plan.atStop);
  }
});

test('회사 버스 위치가 판마다 달라진다 (외우기 방지)', () => {
  const positions = new Set();
  for (let i = 0; i < 60; i++) {
    const r = buildRun(world, { stageId: 'INT-L1', student, seed: `p${i}` });
    positions.add(r.busQueue.findIndex((b) => b.target));
  }
  assert.ok(positions.size >= 2, `위치 ${[...positions]}`);
});

test('출근 시간·날씨가 판마다 바뀐다 (통합 Lv.2)', () => {
  const times = new Set(); const weathers = new Set();
  for (let i = 0; i < 60; i++) {
    const r = buildRun(world, { stageId: 'INT-L2', student, seed: `w${i}` });
    times.add(r.startTime); weathers.add(r.weatherId);
  }
  assert.ok(times.size >= 2);
  assert.ok(weathers.size >= 3);
});

test('다 수준은 버스가 한 대 적다 (최소 2대)', () => {
  const na = buildRun(world, { stageId: 'INT-L1', student, seed: 'x', level: 'na' });
  const da = buildRun(world, { stageId: 'INT-L1', student, seed: 'x', level: 'da' });
  assert.equal(na.busQueue.length, 3);
  assert.equal(da.busQueue.length, 2);
  const tut = buildRun(world, { stageId: 'ORI', student, seed: 'x', level: 'da' });
  assert.equal(tut.busQueue.length, 2);
});

test('섞는 버스는 이 정류장에서 탈 수 있는 방향의 버스', () => {
  const r = buildRun(world, { stageId: 'E4-L2', student, seed: 't' });
  for (const b of r.busQueue) {
    const route = world.routes.find((x) => x.id === b.routeId);
    const ids = route.directions[b.direction].stopIds;
    const i = ids.indexOf('home-front-a');
    assert.ok(i >= 0 && i < ids.length - 1, `${b.number} ${b.direction}`);
  }
});

test('버스 안 Lv.2 함정 정류장은 회사 정류장 앞에 있다, 통합 Lv.2는 사건이 1개', () => {
  const r3 = buildRun(world, { stageId: 'E5-L2', student, seed: 'q' });
  assert.equal(r3.trapStopId, 'villa-front-a');
  const r4 = buildRun(world, { stageId: 'INT-L2', student, seed: 'q' });
  assert.equal(r4.incidents.length, 1);
  const r1 = buildRun(world, { stageId: 'INT-L1', student, seed: 'q' });
  assert.deepEqual(r1.incidents, []);
});

test('회사 버스를 놓치면 배차 간격 뒤 다음 버스가 온다', () => {
  const r = buildRun(world, { stageId: 'INT-L1', student, seed: 'm' });
  const t = r.busQueue.find((b) => b.target);
  const q = queueAfterMiss(world, r, t.arrivalMinute);
  const next = q.find((b) => b.target);
  assert.ok(next.arrivalMinute - t.arrivalMinute >= 10);
  assert.ok(q.length >= 1 && q.length <= 2);
});

test('이어하기: 저장·불러오기·데이터 버전이 다르면 버림·지우기', () => {
  const run = buildRun(world, { stageId: 'INT-L1', student, seed: 'c' });
  let s = createDefaultState();
  s = saveCheckpoint(s, 's01', { runSpec: run, sceneIndex: 3, sceneState: {}, clock: 500, decisions: [] });
  assert.equal(loadCheckpoint(s, 's01', dataVersionOf(world)).sceneIndex, 3);
  assert.equal(loadCheckpoint(s, 's01', 'other-version'), null);
  assert.equal(loadCheckpoint(s, 's02', dataVersionOf(world)), null);
  s = clearCheckpoint(s, 's01');
  assert.equal(loadCheckpoint(s, 's01', dataVersionOf(world)), null);
});

test('정류장 임시 이동: 오는 버스가 모두 옮긴 정류장에도 선다 (안 서는 버스가 끼면 정류장 화면이 멈췄음, 2026-12-24)', () => {
  const move = world.incidents.find((x) => x.effects?.some((e) => e.type === 'relocateStop'));
  const { stopId, toStopId } = move.effects.find((e) => e.type === 'relocateStop');
  let seen = 0;
  for (const stageId of ['INT-L2', 'INT-L3']) for (const companyId of world.companyPool) for (let k = 0; k < 60; k += 1) {
    const run = buildRun(world, { stageId, student, seed: `move-${k}`, companyId });
    if (!run.incidents.includes(move.id) || world.companies.find((c) => c.id === companyId).boardStopId !== stopId) continue;
    seen += 1;
    for (const b of run.busQueue) {
      const ids = world.routes.find((r) => r.id === b.routeId).directions[b.direction].stopIds;
      assert.ok(ids.includes(toStopId), `${stageId} ${companyId} ${b.number}번이 옮긴 정류장에 안 섬`);
    }
  }
  assert.ok(seen > 5, `임시 이동 판 ${seen}개`);
});
