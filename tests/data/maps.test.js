import { test } from 'node:test';
import assert from 'node:assert/strict';
import { haessalDong } from '../../src/data/world/maps/haessalDong.js';
import { haessalDongTutorial } from '../../src/data/world/maps/haessalDongTutorial.js';
import { bakeryStreet } from '../../src/data/world/maps/bakeryStreet.js';
import { libraryStreet } from '../../src/data/world/maps/libraryStreet.js';
import { signBox, stopLabelBox } from '../../src/engine/signLines.js';
import { world } from '../../src/data/index.js';
import { validateMap, buildGraph, shortestPath, minutesPerUnit } from '../../src/engine/mapGraph.js';

const edgeBetween = (map, a, b) => map.edges.find((x) => (x.a === a && x.b === b) || (x.b === a && x.a === b));
const crosswalksOn = (map, nodes) => nodes.slice(1).map((n, i) => edgeBetween(map, nodes[i], n)).filter((e) => e.kind === 'crosswalk');
// 교차로 수: 가로 도로 × 세로 도로가 겹치는 곳
const intersections = (map) => {
  const h = map.roads.filter((r) => r.w > r.h); const v = map.roads.filter((r) => r.h >= r.w);
  return h.flatMap((a) => v.filter((b) => a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h)).length;
};

for (const map of [haessalDong, haessalDongTutorial]) {
  test(`${map.name}: 무결성 오류가 없다`, () => {
    assert.deepEqual(validateMap(map, { stops: world.stops }), []);
  });

  test(`${map.name}: 우측 통행 — 출근 방향(중앙시장 방면) 정류장 a는 큰길 아래쪽, b는 위쪽, 집은 위쪽`, () => {
    const road = map.roads.find((r) => r.id === 'haessal-daero');
    const node = (id) => map.nodes.find((n) => n.id === id);
    assert.ok(node(map.places.stops['home-front-a']).y > road.y + road.h);
    assert.ok(node(map.places.stops['home-front-b']).y < road.y);
    assert.ok(node('home').y < road.y);
    assert.equal(world.stops.find((s) => s.id === 'home-front-a').toward, '중앙시장 방면');
  });

  test(`${map.name}: 기준 경로 완주 = 회사 데이터의 걷는 시간(분)`, () => {
    const p = shortestPath(buildGraph(map), 'home', 'stopA');
    assert.ok(Math.abs(p.length * minutesPerUnit(map) - 5) < 1e-9);
    assert.equal(map.calibration.minutes, world.companies.find((c) => c.id === 'sunshine-bakery').walkMinutes.homeToStop);
  });

  test(`${map.name}: 큰길 횡단보도(main-crossing)가 공사로 막혀도 돌아갈 길이 남는다`, () => {
    assert.ok(map.edges.some((e) => e.id === 'main-crossing'));
    const p = shortestPath(buildGraph(map, { blocked: ['main-crossing'] }), 'home', 'stopA');
    assert.ok(p, '우회 경로 있음');
  });
}

test('교차로 수: 튜토리얼 지도 1개, 1단계부터 쓰는 햇살동 지도 4개 이상 (선생님 요청)', () => {
  assert.equal(intersections(haessalDongTutorial), 1);
  assert.ok(intersections(haessalDong) >= 4);
});

test('햇살동: 집에서 맞는 정류장까지 가려면 큰길(햇살대로)을 정확히 한 번 건넌다', () => {
  const p = shortestPath(buildGraph(haessalDong), 'home', 'stopA');
  const road = haessalDong.roads.find((r) => r.id === 'haessal-daero');
  const node = (id) => haessalDong.nodes.find((n) => n.id === id);
  const crossMain = crosswalksOn(haessalDong, p.nodes).filter((e) => (node(e.a).y < road.y) !== (node(e.b).y < road.y));
  assert.equal(crossMain.length, 1);
  assert.ok(crossMain[0].signalId, '큰길 횡단보도는 신호가 있다');
});

test('햇살동: 큰길 교차로의 큰길 신호와 작은 길 신호는 동시에 초록이 아니다', () => {
  const sig = (id) => haessalDong.signals.find((s) => s.id === id);
  for (const i of ['i3', 'i4']) {
    const m = sig(`sig-${i}-main`); const s = sig(`sig-${i}-side`);
    const total = m.cycle.green + m.cycle.flash + m.cycle.red;
    const walkable = (x, t) => ((t + x.offset) % total) < x.cycle.green + x.cycle.flash;
    for (let t = 0; t < total; t += 0.5) assert.ok(!(walkable(m, t) && walkable(s, t)), `${i} t=${t}`);
  }
});

test('공사 사건 데이터가 가리키는 길이 실제 지도에 있다', () => {
  const block = world.incidents.find((x) => x.id === 'construction').effects[0];
  assert.equal(block.mapId, haessalDong.id);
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

test('회사 동네 지도(E6): 무결성, 교차로 4개 이상, 내린 정류장 → 회사 경로, 비슷한 간판 함정 건물 (M7)', async () => {
  const { bakeryStreet } = await import('../../src/data/world/maps/bakeryStreet.js');
  const { libraryStreet } = await import('../../src/data/world/maps/libraryStreet.js');
  for (const m of [bakeryStreet, libraryStreet]) {
    assert.deepEqual(validateMap(m, { stops: world.stops }), [], m.id);
    assert.ok(intersections(m) >= 4, m.id);
    assert.ok(shortestPath(buildGraph(m), m.places.start, m.places.company), m.id);
    assert.ok(m.buildings.some((b) => b.trap) && m.buildings.some((b) => b.company), m.id);
    // 정류장 데이터의 지도 연결과 같은 지도 id
    for (const sid of Object.keys(m.places.stops)) assert.equal(world.stops.find((s) => s.id === sid).map.mapId, m.id);
  }
});

test('큰길 화살표의 방면은 그 길 정류장 표지판과 같은 말 (우측 통행: 아래쪽 정류장 = 오른쪽 방향)', () => {
  for (const map of [haessalDong, haessalDongTutorial, bakeryStreet, libraryStreet]) {
    const main = map.roads.find((r) => r.towardWest || r.towardEast);
    for (const [stopId, nodeId] of Object.entries(map.places.stops)) {
      const below = map.nodes.find((n) => n.id === nodeId).y > main.y;
      assert.equal(below ? main.towardEast : main.towardWest, world.stops.find((s) => s.id === stopId).toward, `${map.name}: ${stopId}`);
    }
  }
});

test('지도: 정류장 이름표가 건물 이름을 가리지 않는다 (비슷한 이름의 가게를 글자로 가릴 수 있어야 함)', () => {
  for (const map of [haessalDong, haessalDongTutorial, bakeryStreet, libraryStreet]) {
    const main = map.roads.find((r) => r.towardWest || r.towardEast) ?? map.roads.find((r) => r.w > r.h);
    for (const [stopId, nodeId] of Object.entries(map.places.stops)) {
      const n = map.nodes.find((x) => x.id === nodeId);
      const tag = stopLabelBox(n, n.y < main.y, true);
      for (const b of map.buildings) {
        const s = signBox(b);
        const hit = tag.x < s.x + s.w && s.x < tag.x + tag.w && tag.y < s.y + s.h && s.y < tag.y + tag.h;
        assert.ok(!hit, `${map.name}: ${stopId} 이름표가 '${b.name}'을(를) 가림`);
      }
    }
  }
});
