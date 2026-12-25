// 길 위의 차들과 정류장 버스의 길 (선생님 2026-12-25 QA: '차량이 반대쪽 인도에서 운행', '반대편이 너무 가까워', '그냥 사진이 가까워지는 거잖아', '버스가 차선을 밟고 다녀')
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { BUS, CARS, EDGE, LANE, LINE, roadOf, STOP, ZEBRA } from '../../src/engine/realSize.js';
import { carState, planRoad } from '../../src/engine/street.js';
import { signalStates } from '../../src/engine/signals.js';
import { crossesSoon, crossingLanes, makeTraffic, middleOf, mustStop, onCrosswalk, passersAt, stepTraffic, townLanes, warmTraffic } from '../../src/scenes/street3d/traffic.js';
import { planTown } from '../../src/scenes/street3d/townPlan.js';
import { MAPS } from '../../src/scenes/walk/runMap.js';
import { CAM, DEPART_MS, PAINTED, PAINTED_LINES, TOWN } from '../../src/scenes/bus3d/road.js';

const run = (t, seconds, closed, each) => { for (let i = 0; i < seconds * 60; i += 1) { stepTraffic(t, 1 / 60, closed); each?.(i / 60); } };
const shut = () => true; const open = () => false;
const gaps = (t) => t.lanes.flatMap((l) => { const row = [...l.cars].sort((a, b) => b.s - a.s); return row.slice(1).map((c, i) => row[i].s - row[i].len - c.s); });
const hits = (a, b) => a.x0 < b.x1 && a.x1 > b.x0 && a.y0 < b.y1 && a.y1 > b.y0;

test('차는 늘 제 차로 가운데로만 다니고, 우측통행이다', () => {
  for (const lanes of [2, 4]) { const t = warmTraffic(makeTraffic(crossingLanes(lanes), { seed: 3 }), open); assert.equal(t.lanes.length, lanes); for (const c of t.cars) { assert.ok(roadOf(lanes).lanes.some((l) => l.at === c.lane.at && l.dir === c.lane.dir)); assert.equal(Math.sign(middleOf({ ...c, s: 10 })), c.lane.dir); } }
});

test('빨간불 동안에는 차가 이어서 지나가고 서로 부딪치지 않음', () => {
  for (const seed of [1, 2, 3, 4, 5, 6]) for (const lanes of [2, 4]) {
    const t = warmTraffic(makeTraffic(crossingLanes(lanes), { seed }), open); let seen = 0;
    run(t, 12, open, () => { if (onCrosswalk(t)) seen += 1; assert.ok(gaps(t).every((g) => g > 1.2), '차끼리 너무 붙음'); });
    assert.ok(seen > 12 * 60 * (lanes / 4) * .25, `${lanes}차로: 지나가는 차가 너무 적음 ${seen}`);
  }
});

test('초록불이 되기 전에 모두 섬: 알려 준 지 2.6초 뒤에는 횡단보도 위에 차가 없고, 앞 끝이 정지선 뒤에 섬', () => {
  for (let seed = 1; seed <= 30; seed += 1) {
    const t = warmTraffic(makeTraffic(crossingLanes(seed % 2 ? 4 : 2), { seed }), open); run(t, seed * .37, open);
    run(t, 2.6, shut); assert.ok(!onCrosswalk(t), `씨앗 ${seed}: 초록불인데 차가 지나감`);
    run(t, 6, shut, () => assert.ok(!onCrosswalk(t), `씨앗 ${seed}`));
    const paint = -(ZEBRA.half + ZEBRA.clear + ZEBRA.stop); const first = t.lanes.map((l) => l.cars.filter((c) => c.s < 0).sort((a, b) => b.s - a.s)[0]);
    for (const c of first) assert.ok(!c || c.s <= paint, `씨앗 ${seed}: 정지선을 넘어 섬 ${c.s}`); assert.ok(first.some((c) => c && c.v < .3 && c.s > paint - 2.5), `씨앗 ${seed}: 정지선에 선 차가 안 보임`);
    run(t, 8, open); assert.ok(t.cars.some((c) => c.v > 6), '다시 출발하지 않음');
  }
});

/** 동네의 큰길을 신호대로 seconds초 달려 봄. each(차들의 네모, 신호, t) */
function drive(map, seconds, stream, each) {
  const plan = planTown(map); const t = warmTraffic(makeTraffic(townLanes(plan), { seed: 77, space: [40, 26] }), shut, 12); let now = 0; let signals = {};
  const closed = (q) => q.crossings.some((c) => mustStop(signals[c.signal])) || Boolean(stream && q.met === stream.road && crossesSoon(plan, stream, q.road, now));
  for (let i = 0; i < seconds * 30; i += 1) {
    now = i / 30; signals = signalStates(map, now); stepTraffic(t, 1 / 30, closed);
    each(t.cars.map((c) => { const x = middleOf(c); const y = c.lane.road.across(c.lane.at); return { c, x0: x - c.len / 2, x1: x + c.len / 2, y0: y - CARS[c.kind].width / 2, y1: y + CARS[c.kind].width / 2 }; }), signals, now, plan, t);
  }
  return t;
}
const zebra = (c) => (c.along === 'x' ? { x0: c.from, x1: c.to, y0: c.c - c.half, y1: c.c + c.half } : { x0: c.c - c.half, x1: c.c + c.half, y0: c.from, y1: c.to });

test('동네의 큰길: 사람이 건너는 불이 켜져 있으면 어느 횡단보도에도 차가 없고, 차끼리 겹치지 않는다', () => {
  for (const map of Object.values(MAPS)) {
    let moved = 0;
    const t = drive(map, 150, null, (cars, signals, now, plan, all) => {
      for (const c of plan.crossings) if (c.signal && signals[c.signal].phase !== 'red') { const z = zebra(c); for (const v of cars) assert.ok(!hits(v, z), `${map.id} ${now.toFixed(1)}초: 초록불인 ${c.id} 위에 차`); }
      assert.ok(gaps(all).every((g) => g > 1), `${map.id} ${now.toFixed(1)}초: 차끼리 너무 붙음`); moved += cars.filter((v) => v.c.v > 3).length;
    });
    assert.ok(moved > t.cars.length * 150 * 30 * .25, `${map.id}: 차가 거의 서 있기만 함`);
  }
});

test('차가 오가는 작은 길: 같은 차들이 횡단보도를 차례로 지나고, 큰길의 차와도 저희끼리도 겹치지 않는다', () => {
  const map = MAPS['haessal-dong-traffic']; const plan = planTown(map); const road = plan.roads.find((r) => r.id === map.busyRoad); const on = plan.crossings.filter((c) => c.road === road);
  assert.ok(on.length >= 2 && on.every((c) => !c.signal));
  for (const level of ['ga', 'na', 'da']) for (const seed of [1, 2, 3]) {
    const stream = planRoad({ road: map.busyRoad, crosswalks: on.map((c) => ({ id: c.id, at: c.c })), level, seed, durationSec: 160 }); let passed = 0;
    drive(map, 110, stream, (cars, _, now) => {
      const small = passersAt(plan, stream, now).map((c) => { const len = c.kind === 'car' ? 4.7 : 5; return { id: c.id, dir: c.dir, x0: c.x - .95, x1: c.x + .95, y0: c.y - len / 2, y1: c.y + len / 2 }; });
      small.forEach((a, i) => {
        assert.ok(a.x0 > road.x0 + .2 && a.x1 < road.x1 - .2 && (a.dir > 0 ? a.x1 < road.mid : a.x0 > road.mid), '작은 길의 차가 제 차로를 벗어남');
        for (const v of cars) assert.ok(!hits(a, v), `${level} ${seed} ${now.toFixed(1)}초: 큰길의 차를 뚫고 지나감`); for (const b of small.slice(i + 1)) assert.ok(!hits(a, b), `${level} ${seed} ${now.toFixed(1)}초: 작은 길의 차끼리 겹침`);
        for (const c of on) if (hits(a, { ...zebra(c), y0: zebra(c).y0 - 1, y1: zebra(c).y1 + 1 })) { passed += 1; assert.ok(carState(stream.plan, c.id, now).danger, `${c.id}: 차가 있는데 위험 표시가 없음`); }
      });
    });
    assert.ok(passed > 0);
  }
});

/** 그 순간 차체 네 모서리의 땅 자리 [옆 x, 멀리 z] */
const corners = (m) => { const [c, s] = [Math.cos(m.yaw), Math.sin(m.yaw)]; return [-1, 1].flatMap((k) => [BUS.front, BUS.front - BUS.length].map((a) => [m.x + k * (BUS.width / 2) * c + a * s, m.z + k * (BUS.width / 2) * s - a * c])); };
const moments = (lane) => [...Array.from({ length: Math.floor(lane.ms / 100) + 1 }, (_, i) => ['come', i * 100]), ['stand', 5000], ...Array.from({ length: DEPART_MS / 100 }, (_, i) => ['go', i * 100])];

test('버스: 실제 버스의 빠르기로 와서 부드럽게 서고, 문이 닫힌 뒤에 떠난다', () => {
  for (const lane of [PAINTED, TOWN]) {
    let last = lane.moment('come', 0); let speed = null;
    for (let ms = 50; ms <= lane.ms; ms += 50) {
      const m = lane.moment('come', ms); const v = (m.s - last.s) / .05; assert.ok(m.s >= last.s && m.z <= last.z, '뒤로 감');
      if (lane.end - last.s < 35.5) { assert.ok(v < 61 / 3.6, `가까이서 시속 ${(v * 3.6).toFixed(0)}km`); if (speed != null) assert.ok((speed - v) / .05 < 4.6, `급브레이크 ${((speed - v) / .05).toFixed(1)}m/s²`); speed = v; }
      last = m;
    }
    assert.ok(Math.abs(last.s - lane.end) < .01 && speed < 1.2, '끝에서 확 섬');
    for (const kind of ['stand', 'go']) assert.equal(lane.moment(kind, 0).s.toFixed(3), lane.end.toFixed(3), '이어지는 자리에서 튐');
    assert.equal(lane.moment('stand', 5000).door, 1); assert.equal(lane.moment('go', 600).door, 0); assert.equal(lane.moment('go', 500).s, lane.end, '문이 닫히기 전에 떠남');
    const gone = corners(lane.moment('go', DEPART_MS)).every(([x, z]) => z < .1 || lane.see(x, 0, z)[0] > CAM.W || lane.see(x, 0, z)[0] < 0); assert.ok(gone, '떠났는데 아직 화면에 있음');
    const led = Object.fromEntries(Object.entries(lane.led).map(([k, v]) => [k, parseFloat(v)])); assert.ok(led.left > 42 && led.left + led.width < 80 && led.top > 12 && led.top + led.height < 34, `앞 전광판이 단추나 안내판에 가림 ${JSON.stringify(led)}`);
    const flat = lane.flatCome(); assert.match(flat.at(-1).transform, /^translate\(-?0(\.0+)?(e-\d+)?%, -?0(\.0+)?(e-\d+)?%\) scale\(1\)$/, '그림 버스가 다 선 자리에서 튐');
  }
});

test('그림 정류장의 버스: 그림 속 두 줄 사이로만 달리고 줄을 밟지 않는다', () => {
  /** 그림에서 그 줄(y)의 흰 선과 점선 자리. 가까운 곳은 곧게 이어짐 */
  const between = (y, k) => { const line = PAINTED_LINES.map((q) => [q[k], q[k + 1]]); const i = Math.min(Math.max(0, line.findIndex((p) => p[1] <= y) - 1), line.length - 2); const [a, b] = [line[i], line[i + 1]]; return a[0] + ((b[0] - a[0]) * (y - a[1])) / (b[1] - a[1]); };
  const yaws = []; let seen = 0;
  for (const [kind, ms] of moments(PAINTED)) {
    const m = PAINTED.moment(kind, ms); yaws.push(m.yaw);
    for (const [x, z] of corners(m)) {
      if (z < 3 || z > 115) continue; // 내 옆을 지난 뒤와, 담장 옆의 아주 먼 굽이는 재지 않음
      const [px, py] = PAINTED.see(x, m.y, z); const per = CAM.f / z; const [edge, dash] = [between(py, 0), between(py, 2)]; seen += 1;
      assert.ok(px - edge > .12 * per, `${kind} ${ms}: 흰 선까지 ${((px - edge) / per).toFixed(2)}m (z ${z.toFixed(0)})`); assert.ok(dash - px > .12 * per, `${kind} ${ms}: 점선까지 ${((dash - px) / per).toFixed(2)}m (z ${z.toFixed(0)})`);
    }
  }
  assert.ok(seen > 200); assert.ok(Math.max(...yaws) - Math.min(...yaws) > .3, '굽은 길에서 몸이 돌지 않으면 사진처럼 보임');
});

test('동네의 버스: 오는 동안에도, 서 있을 때도, 떠날 때도 차선을 밟거나 연석을 넘지 않는다', () => {
  const curb = STOP.back; const line = curb + EDGE + LANE - LINE / 2; // 내 발에서 잰 연석과 옆 차로의 점선
  for (const [kind, ms] of moments(TOWN)) {
    const side = corners(TOWN.moment(kind, ms)).map((p) => p[0]);
    assert.ok(Math.min(...side) > curb + .2, `${kind} ${ms}: 연석까지 ${(Math.min(...side) - curb).toFixed(2)}m`); assert.ok(Math.max(...side) < line - .15, `${kind} ${ms}: 차선까지 ${(line - Math.max(...side)).toFixed(2)}m`);
  }
  const far = TOWN.moment('come', 0); assert.ok(Math.abs(far.x - (curb + EDGE + LANE / 2)) < .01, '제 차로 가운데로 오지 않음');
  const stood = TOWN.moment('stand', 5000); assert.ok(Math.abs(stood.x - BUS.width / 2 - curb - STOP.gap) < .01 && Math.abs(stood.yaw) < .002, '연석과 나란히 붙어 서지 않음');
  assert.ok(Math.abs(stood.z - BUS.front - (STOP.wait - STOP.nose)) < .01, '설계도(townPlan)의 버스 자리와 다름');
});
