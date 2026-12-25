// 걷는 동네의 설계도 (선생님 2026-12-25: '물리적인 요소들을 잡아내고 수정하면 좋을 것 같은데')
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { BUS, CURB, LOW, roadOf, STOP, WALK, ZEBRA } from '../../src/engine/realSize.js';
import { between, planTown } from '../../src/scenes/street3d/townPlan.js';
import { MAPS } from '../../src/scenes/walk/runMap.js';
import { haessalDongRelocated } from '../../src/data/world/maps/haessalDongRelocated.js';

const FRONTS = JSON.parse(readFileSync(new URL('../../src/scenes/street3d/fronts.json', import.meta.url), 'utf8'));
const maps = [...Object.values(MAPS), haessalDongRelocated];
const inside = (q, p, pad = 0) => p.x > q.x0 - pad && p.x < q.x1 + pad && p.y > q.y0 - pad && p.y < q.y1 + pad;
const hits = (a, b, pad = -.01) => a.x0 < b.x1 + pad && a.x1 > b.x0 - pad && a.y0 < b.y1 + pad && a.y1 > b.y0 - pad;
const box = (name, x, y, a, b) => ({ name, x0: x - a / 2, x1: x + a / 2, y0: y - b / 2, y1: y + b / 2 });
const band = (c, a, b) => (c.along === 'x' ? { x0: a, x1: b, y0: c.c - c.half, y1: c.c + c.half } : { x0: c.c - c.half, x1: c.c + c.half, y0: a, y1: b }); // 횡단보도와 같은 너비의 띠
/** 인도에 놓인 것들의 발자국 */
const things = (p) => [
  ...p.poles.map((q) => box('신호등', q.x, q.y, .3, .3)), ...p.lamps.map((q) => box('가로등', q.x, q.y, .3, .3)), ...p.pots.map((q) => box('화분', q.x, q.y, q.h ? 1.5 : .5, q.h ? .5 : 1.5)),
  ...p.signs.map((q) => box('길 이름', q.x, q.y, .1, .1)), ...p.stops.flatMap((s) => [box('쉼터', s.hut.x, s.hut.y, s.hut.w, s.hut.d), box('정류장 표지판', s.pole.x, s.pole.y, .35, .35)]),
];

test('지도에 이름이 있는 건물은 거리에도 모두 선다 (그림이 있는 것만)', () => {
  for (const m of maps) {
    const p = planTown(m); const named = new Set([...p.lots.map((l) => l.name), ...p.parks.map((x) => x.name)]);
    for (const b of m.buildings) assert.ok(named.has(b.name), `${m.id}: ${b.name}`);
    for (const l of p.lots) assert.ok(FRONTS[l.pic], `${m.id}: 그림 없음 ${l.pic}`);
  }
});

test('모든 길은 차로 수에 맞는 실제 너비, 인도도 실제 너비 (약도에서 어떻게 그렸든)', () => {
  for (const m of maps) {
    const p = planTown(m);
    for (const r of p.roads) assert.ok(Math.abs((r.h ? r.y1 - r.y0 : r.x1 - r.x0) - roadOf(r.lanes).width) < 1e-6, `${m.id}: ${r.name}`);
    for (const e of m.edges) if (e.kind === 'crosswalk') { const a = p.at.get(e.a); const b = p.at.get(e.b); const c = p.crossings.find((x) => x.id === e.id); assert.ok(Math.abs(Math.hypot(a.x - b.x, a.y - b.y) - c.road.section.width - WALK) < .01, `${m.id}: ${e.id} 양 끝이 인도 가운데가 아님`); }
    for (const n of m.nodes) { const q = p.onMap(p.place(n)); assert.ok(Math.hypot(q.x - n.x, q.y - n.y) < 1e-6, `${m.id}: ${n.id}`); }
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

test('걷는 길(인도·횡단보도·골목)은 건물에도, 길가의 물건에도 막히지 않는다', () => {
  for (const m of maps) {
    const p = planTown(m); const put = things(p); const { at } = p;
    for (const e of m.edges) {
      const [a, b] = [at.get(e.a), at.get(e.b)]; for (const l of p.lots) assert.ok(!between(a, b, l.box, .3), `${m.id}: ${e.id} 를 ${l.name ?? l.pic} 이 막음`);
      for (const t of put) assert.ok(!between(a, b, t, t.name === '쉼터' ? .2 : .35), `${m.id}: ${e.id} 를 ${t.name} 이 막음`);
    }
    for (const c of p.crossings) { const mid = { x: (c.a.x + c.b.x) / 2, y: (c.a.y + c.b.y) / 2 }; assert.ok(inside(c.road, mid)); }
    assert.equal(p.crossings.length, m.edges.filter((e) => e.kind === 'crosswalk').length);
  }
});

test('길가의 물건은 서로 겹치지 않고, 찻길에도 점자블록에도 횡단보도 앞에도 없다', () => {
  for (const m of maps) {
    const p = planTown(m); const put = things(p); const roads = p.roads.map((r) => ({ x0: r.x0, x1: r.x1, y0: r.y0, y1: r.y1 })); const dots = p.crossings.flatMap((c) => [band(c, c.from - 1.2, c.from), band(c, c.to, c.to + 1.2)]);
    put.forEach((t, i) => {
      assert.ok(!roads.some((r) => hits(t, r)), `${m.id}: ${t.name} 이 찻길에 있음`); assert.ok(!dots.some((d) => hits(t, d)), `${m.id}: ${t.name} 이 점자블록 위에 있음`);
      for (const k of put.slice(i + 1)) assert.ok(!hits(t, k), `${m.id}: ${t.name} 과 ${k.name} 이 겹침`); for (const l of p.lots) assert.ok(!hits(t, l.box), `${m.id}: ${t.name} 이 ${l.name ?? l.pic} 에 파묻힘`);
    });
    const shut = p.barriers(p.crossings.map((c) => c.id)); for (const b of shut) assert.ok(!roads.some((r) => inside(r, b, -.01 + .2)), `${m.id}: 공사 울타리가 찻길에 나와 차와 부딪침`); assert.equal(shut.length, p.crossings.length * 2);
  }
});

test('나무는 제 집터 안에 서고, 신호등·가로등·길 이름을 잎으로 덮지 않는다', () => {
  for (const m of maps) {
    const p = planTown(m); const thin = [...p.poles, ...p.lamps, ...p.signs, ...p.stops.map((s) => s.pole)];
    for (const t of p.gardens) {
      assert.ok(p.blocks.some((b) => inside(b, t, -1.2)), `${m.id}: 나무가 인도로 나옴 ${t.x.toFixed(1)}, ${t.y.toFixed(1)}`);
      for (const q of thin) assert.ok(Math.hypot(t.x - q.x, t.y - q.y) > (t.kind === 'fringe' ? 3.2 : 2.4), `${m.id}: 나무가 기둥을 덮음 ${Math.hypot(t.x - q.x, t.y - q.y).toFixed(1)}m`);
    }
  }
});

test('버스는 정류장에 설 때 횡단보도에서 떨어져 제 차로 안에 서고, 문이 쉼터 앞에 온다', () => {
  for (const m of maps) {
    const p = planTown(m);
    for (const s of p.stops) {
      const lane = s.road.across(s.k * (s.road.section.half)); assert.ok(Math.abs(lane - s.curb) < 1e-6, `${m.id}: ${s.id} 버스가 가는 쪽 길가가 아님`);
      for (const c of p.crossings.filter((x) => x.road === s.road)) { const gap = Math.max(c.c - c.half - s.bus.x1, s.bus.x0 - c.c - c.half); assert.ok(gap >= STOP.clear - .05, `${m.id}: ${s.id} 버스와 ${c.id} 사이가 ${gap.toFixed(1)}m`); }
      assert.ok(s.bus.y0 > s.road.y0 && s.bus.y1 < s.road.y1); const door = s.x + s.k * (STOP.nose - BUS.door); assert.ok(Math.abs(door - s.hut.x) < s.hut.w / 2, `${s.id}: 앞문이 쉼터를 벗어남`);
      const me = p.stops.find((x) => x.id === s.id).wait; assert.ok(p.ground.some((g) => g.kind === 'walk' && inside(g, me)), `${m.id}: ${s.id} 기다리는 자리가 인도가 아님`); assert.ok(!things(p).some((t) => inside(t, me, .3)), `${m.id}: ${s.id} 기다리는 자리에 물건`);
    }
    assert.equal(p.stops.length, Object.keys({ ...m.places.stops, ...m.places.closedStops }).length, m.id);
  }
});

test('신호등은 신호가 있는 횡단보도의 양 끝에, 정지선은 횡단보도 앞 2m에', () => {
  for (const m of maps) {
    const p = planTown(m);
    assert.equal(p.poles.length, m.edges.filter((e) => e.kind === 'crosswalk' && e.signalId).length * 2, m.id);
    for (const s of p.poles) assert.ok(p.ground.some((g) => (g.kind === 'walk' || g.kind === 'ramp') && inside(g, s, .1)), `${m.id}: 신호등이 인도 밖`);
    for (const c of p.crossings) for (const dir of [1, -1]) { // 어느 쪽에서 오는 차든 이 횡단보도 앞에 설 자리가 있음
      const l = p.stopLines.find((q) => q.road === c.road && q.dir === dir && q.crossings.includes(c)); assert.ok(l, `${m.id}: ${c.id} 앞에 정지선이 없음`);
      assert.ok(dir * c.c - c.half - l.paint[1] >= ZEBRA.clear - .01 && l.at < l.paint[0], `${m.id}: ${c.id} 정지선이 너무 가까움`);
    }
  }
});

test('중앙선은 횡단보도 바로 앞까지 이어지고, 횡단보도와 사거리 안에는 없다', () => {
  for (const m of maps) {
    const p = planTown(m); const gold = p.lines.filter((l) => l.kind === 'gold');
    for (const c of p.crossings) {
      const band0 = band(c, c.from, c.to); assert.ok(!gold.some((l) => hits(l, band0)), `${m.id}: ${c.id} 위에 중앙선`);
      const mid = (c.from + c.to) / 2; const near = (d) => (c.along === 'x' ? { x: mid + .14, y: c.c + d } : { x: c.c + d, y: mid + .14 }); const single = c.road.section.center.length === 1; // 어느 한쪽(사거리 바깥쪽)에는 바로 닿아 있음
      assert.ok([1, -1].some((s) => { const q = near(s * (c.half + .2)); return gold.some((l) => inside(l, single ? { x: q.x - (c.along === 'x' ? .14 : 0), y: q.y - (c.along === 'x' ? 0 : .14) } : q, .02)); }), `${m.id}: ${c.id} 앞에서 중앙선이 끊김`);
    }
  }
});

test('인도는 턱이 있고, 횡단보도 앞만 비탈로 낮아진다', () => {
  for (const m of maps) {
    const p = planTown(m);
    for (const c of p.crossings) {
      const at = (d, off = 0) => (c.along === 'x' ? p.heightAt(c.from - d, c.c + off) : p.heightAt(c.c + off, c.from - d));
      assert.ok(Math.abs(at(.001) - LOW) < .01 && Math.abs(at(ZEBRA.ramp + .01) - CURB) < 1e-6, `${m.id}: ${c.id}`); for (let d = .1; d < 1.4; d += .1) assert.ok(at(d) >= at(d - .099) - 1e-9 && at(d) - at(d - .099) < .02, '비탈이 아니라 턱');
    }
    for (const s of p.stops) assert.equal(p.heightAt(s.x, s.curb + s.k * .3), CURB, `${m.id}: 정류장 앞은 낮추지 않음`);
    for (const r of p.roads) assert.equal(p.heightAt((r.x0 + r.x1) / 2, (r.y0 + r.y1) / 2), 0);
  }
});
