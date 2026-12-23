import test from 'node:test';
import assert from 'node:assert/strict';
import { world } from '../../src/data/index.js';
import { buildRun } from '../../src/engine/runBuilder.js';
import { applyIncidents } from '../../src/engine/incidents.js';
import { afterWalk, lateAtWork } from '../../src/engine/dayClock.js';
import { buildGraph, shortestPath, minutesPerUnit } from '../../src/engine/mapGraph.js';
import { haessalDongRelocated as MOVED } from '../../src/data/world/maps/haessalDongRelocated.js';

const runs = (stageId, n = 60) => ['ga', 'na', 'da'].flatMap((level) => Array.from({ length: n }, (_, i) => applyIncidents(world, buildRun(world, { stageId, student: { id: 's', level }, seed: `late${i}` }))));
const lateOf = (r) => lateAtWork(world, r, r.busQueue.find((b) => b.target && !b.crowded).arrivalMinute, r.relocatedStop?.toStopId); // 버스를 바르게 탔을 때 늦는 분
// 정류장이 옮겨진 날: 늘 가던 정류장에서 안내문을 읽고 새 정류장까지 더 걸음 + 신호를 기다린 번수
const toMoved = (waits) => {
  const g = buildGraph(MOVED);
  return ['ga', 'na', 'da'].flatMap((level) => Array.from({ length: 60 }, (_, i) => {
    const r = buildRun(world, { stageId: 'E8-L3', student: { id: 's', level }, seed: `late${i}` });
    const walked = (shortestPath(g, MOVED.places.home, 'stopA').length + shortestPath(g, 'stopA', 'stopTemp').length) * minutesPerUnit(MOVED);
    return applyIncidents(world, afterWalk(r, r.plan.leaveHome + walked + waits));
  }));
};

test('연습 이름에 나온 일은 그 연습에서 늘 일어남', () => {
  assert.ok(runs('E4-L3').every((r) => r.incidents.includes('bit-broken')), '전광판이 고장 난 날');
  assert.ok(runs('E8-L1').every((r) => r.busQueue.some((b) => b.target && b.delayed)), '버스가 늦어요');
  assert.ok(runs('E8-L3').every((r) => r.incidents.includes('stop-relocated') && r.relocatedStop), '정류장이 옮겨진 날');
});

test('연락하기 연습: 늦는 날과 안 늦는 날이 섞여 나옴 (답이 늘 같으면 연습이 안 됨)', () => {
  const share = (all) => all.filter((r) => lateOf(r) > 0).length / all.length;
  const first = share(runs('E8-L1'));
  assert.ok(first >= 0.55 && first <= 0.95, `1단계 늦는 날 ${first}`); // 처음에는 연락하는 날이 더 많게
  for (const waits of [0, 1, 2]) {
    const third = share(toMoved(waits));
    assert.ok(third >= 0.25 && third <= 0.75, `3단계 늦는 날 ${third} (신호 ${waits}번 기다림)`);
  }
});
