import { test } from 'node:test';
import assert from 'node:assert/strict';
import { between, planTown, U } from '../../src/scenes/street3d/townPlan.js';
import { MAPS } from '../../src/scenes/walk/runMap.js';
import { haessalDongRelocated } from '../../src/data/world/maps/haessalDongRelocated.js';
import { readFileSync } from 'node:fs';

const FRONTS = JSON.parse(readFileSync(new URL('../../src/scenes/street3d/fronts.json', import.meta.url), 'utf8'));
const maps = [...Object.values(MAPS), haessalDongRelocated];
const inside = (q, p, pad = 0) => p.x > q.x0 - pad && p.x < q.x1 + pad && p.y > q.y0 - pad && p.y < q.y1 + pad;
const hits = (a, b) => a.x0 < b.x1 - .01 && a.x1 > b.x0 + .01 && a.y0 < b.y1 - .01 && a.y1 > b.y0 + .01;

test('지도에 이름이 있는 건물은 거리에도 모두 선다 (그림이 있는 것만)', () => {
  for (const m of maps) {
    const p = planTown(m); const named = new Set([...p.lots.map((l) => l.name), ...p.parks.map((x) => x.name)]);
    for (const b of m.buildings) assert.ok(named.has(b.name), `${m.id}: ${b.name}`);
    for (const l of p.lots) assert.ok(FRONTS[l.pic], `${m.id}: 그림 없음 ${l.pic}`);
  }
});

test('건물은 찻길·인도에 나오지 않고 서로 겹치지 않는다', () => {
  for (const m of maps) {
    const p = planTown(m); const street = p.ground.filter((g) => g.kind !== 'block');
    p.lots.forEach((l, i) => {
      assert.ok(!street.some((g) => hits(g, l.box)), `${m.id}: ${l.name ?? l.pic} 이 길에 나옴`);
      p.lots.slice(i + 1).forEach((k) => assert.ok(!hits(l.box, k.box), `${m.id}: ${l.name ?? l.pic} 과 ${k.name ?? k.pic} 이 겹침`));
    });
  }
});

test('걷는 길(인도·횡단보도·골목)은 건물에 막히지 않는다', () => {
  for (const m of maps) {
    const p = planTown(m); const at = new Map(m.nodes.map((n) => [n.id, { x: n.x * U, y: n.y * U }]));
    for (const e of m.edges) for (const l of p.lots) assert.ok(!between(at.get(e.a), at.get(e.b), l.box, .3), `${m.id}: ${e.id} 를 ${l.name ?? l.pic} 이 막음`);
    for (const c of p.crossings) { const mid = { x: (c.a.x + c.b.x) / 2, y: (c.a.y + c.b.y) / 2 }; assert.ok(inside(c.road, mid)); }
    assert.equal(p.crossings.length, m.edges.filter((e) => e.kind === 'crosswalk').length);
  }
});

test('신호등은 신호가 있는 횡단보도의 양 끝에, 정류장은 지도에 있는 만큼', () => {
  for (const m of maps) {
    const p = planTown(m);
    assert.equal(p.poles.length, m.edges.filter((e) => e.kind === 'crosswalk' && e.signalId).length * 2, m.id);
    assert.equal(p.stops.length, Object.keys({ ...m.places.stops, ...m.places.closedStops }).length, m.id);
    for (const s of p.poles) assert.ok(p.ground.some((g) => g.kind === 'walk' && inside(g, s, .1)), `${m.id}: 신호등이 인도 밖`);
  }
});
