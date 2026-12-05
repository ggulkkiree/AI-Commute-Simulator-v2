import { test } from 'node:test';
import assert from 'node:assert/strict';
import { haessalDong } from '../../src/data/world/maps/haessalDong.js';
import { world } from '../../src/data/index.js';
import { validateMap, buildGraph, shortestPath, minutesPerUnit } from '../../src/engine/mapGraph.js';

test('햇살동 지도에 무결성 오류가 없다', () => {
  assert.deepEqual(validateMap(haessalDong, { stops: world.stops }), []);
});

test('우측 통행: 출근 방향(중앙시장 방면) 정류장 a는 큰길 아래쪽, 반대 방향 b는 위쪽', () => {
  const road = haessalDong.roads.find((r) => r.id === 'haessal-daero');
  const node = (id) => haessalDong.nodes.find((n) => n.id === id);
  const a = node(haessalDong.places.stops['home-front-a']);
  const b = node(haessalDong.places.stops['home-front-b']);
  assert.ok(a.y > road.y + road.h, '정류장 a는 도로 아래');
  assert.ok(b.y < road.y, '정류장 b는 도로 위');
  assert.equal(world.stops.find((s) => s.id === 'home-front-a').toward, '중앙시장 방면');
  // 집도 위쪽 → 맞는 정류장에 가려면 길을 건너야 함
  assert.ok(node('home').y < road.y);
});

test('집에서 맞는 정류장까지 가려면 횡단보도를 한 번 건넌다', () => {
  const g = buildGraph(haessalDong);
  const p = shortestPath(g, 'home', 'stopA');
  const crosswalks = p.nodes.slice(1).filter((n, i) => {
    const a = p.nodes[i];
    const e = haessalDong.edges.find((x) => (x.a === a && x.b === n) || (x.b === a && x.a === n));
    return e.kind === 'crosswalk';
  });
  assert.equal(crosswalks.length, 1);
});

test('기준 경로 완주가 정확히 회사 데이터의 걷는 시간(분)이 되게 눈금을 맞춘다', () => {
  const k = minutesPerUnit(haessalDong);
  const g = buildGraph(haessalDong);
  const p = shortestPath(g, 'home', 'stopA');
  assert.ok(Math.abs(p.length * k - 5) < 1e-9);
  const company = world.companies.find((c) => c.id === 'sunshine-bakery');
  assert.equal(haessalDong.calibration.minutes, company.walkMinutes.homeToStop);
});

test('큰길 횡단보도가 공사로 막혀도 돌아갈 길이 남는다', () => {
  const g = buildGraph(haessalDong, { blocked: ['main-crossing'] });
  const p = shortestPath(g, 'home', 'stopA');
  assert.ok(p, '우회 경로 있음');
  assert.ok(p.nodes.includes('nw') && p.nodes.includes('sw'));
  // 공사 사건 데이터가 가리키는 길이 실제로 있다
  const block = world.incidents.find((x) => x.id === 'construction').effects[0];
  assert.ok(haessalDong.edges.some((e) => e.id === block.segmentId));
});

test('무결성 검사가 잘못된 지도를 잡아낸다', () => {
  const bad = structuredClone(haessalDong);
  bad.edges.push({ id: 'x', a: 'home', b: 'nowhere', kind: 'sidewalk' });
  bad.edges.push({ id: 'y', a: 'home', b: 'gate', kind: 'crosswalk', signalId: 'ghost' });
  const errors = validateMap(bad, { stops: world.stops });
  assert.ok(errors.some((e) => e.includes('노드 없음')));
  assert.ok(errors.some((e) => e.includes("신호 'ghost'")));
});
