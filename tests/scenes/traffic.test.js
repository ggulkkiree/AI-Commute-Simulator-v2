// 횡단보도 앞의 차들과 정류장 버스의 길 (선생님 2026-12-25 QA: '차량이 반대쪽 인도에서 운행', '반대편이 너무 가까워', '그냥 사진이 가까워지는 거잖아')
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { CROSSWALK, LANES, makeTraffic, onCrosswalk, placeOf, ROAD, stepTraffic, warmTraffic } from '../../src/scenes/street3d/traffic.js';
import { APPROACH_MS, busMoment, DEPART_MS, project, S_STOP } from '../../src/scenes/bus3d/road.js';

const run = (t, seconds, hold, each) => { for (let i = 0; i < seconds * 60; i += 1) { stepTraffic(t, 1 / 60, hold); each?.(i / 60); } };

test('차는 늘 차도의 제 차로로만 다니고, 길은 실제 4차로 너비', () => {
  assert.ok(ROAD.far - ROAD.near >= 12, '건너편이 너무 가까움');
  for (const l of LANES) assert.ok(l.z - 1 > ROAD.near && l.z + 1 < ROAD.far, '차가 인도를 침범');
  assert.deepEqual(LANES.map((l) => l.dir), [1, 1, -1, -1]); // 우측통행: 가까운 쪽은 왼쪽에서 옴
  const t = warmTraffic(makeTraffic(3), false);
  for (const c of t.cars) assert.ok(LANES.some((l) => l.z === placeOf(c).z));
});

test('빨간불 동안에는 차가 이어서 지나가고 서로 부딪치지 않음', () => {
  for (const seed of [1, 2, 3, 4, 5, 6]) {
    const t = warmTraffic(makeTraffic(seed), false); let seen = 0;
    run(t, 12, false, () => {
      if (onCrosswalk(t)) seen += 1;
      for (let i = 0; i < 4; i += 1) { const row = t.cars.filter((c) => c.lane === i).sort((a, b) => b.front - a.front); row.slice(1).forEach((c, k) => assert.ok(row[k].front - row[k].len - c.front > .8, '차끼리 너무 붙음')); }
    });
    assert.ok(seen > 12 * 60 * .3, `지나가는 차가 너무 적음 ${seen}`);
  }
});

test('초록불이 되기 전에 모두 섬: 알려 준 지 2.6초 뒤에는 횡단보도 위에 차가 없고, 정지선도 넘지 않음', () => {
  for (let seed = 1; seed <= 30; seed += 1) {
    const t = warmTraffic(makeTraffic(seed), false); run(t, seed * .37, false);
    run(t, 2.6, true);
    assert.ok(!onCrosswalk(t), `씨앗 ${seed}: 초록불인데 차가 지나감`);
    run(t, 6, true, () => assert.ok(!onCrosswalk(t), `씨앗 ${seed}`));
    const first = LANES.map((_, i) => t.cars.filter((c) => c.lane === i && c.front <= -CROSSWALK.stop + .6).sort((a, b) => b.front - a.front)[0]);
    assert.ok(first.some((c) => c && c.v < .3 && c.front > -CROSSWALK.stop - 2.5), `씨앗 ${seed}: 정지선에 선 차가 안 보임`);
    run(t, 8, false); assert.ok(t.cars.some((c) => c.v > 6), '다시 출발하지 않음');
  }
});

test('버스: 멀리서 굽은 길을 돌아와 부드럽게 서고, 바퀴는 간 만큼만 구름', () => {
  let last = busMoment('come', 0); let grew = 0; const yaws = [last.yaw];
  for (let ms = 50; ms <= APPROACH_MS; ms += 50) {
    const m = busMoment('come', ms);
    assert.ok(m.s >= last.s - 1e-9 && m.z <= last.z + 1e-6, '뒤로 감'); if (m.z < last.z) grew += 1;
    last = m; yaws.push(m.yaw);
  }
  assert.ok(grew > 80 && Math.abs(last.s - S_STOP) < .01);
  assert.ok(Math.max(...yaws) - Math.min(...yaws) > .3, '몸이 돌지 않으면 사진처럼 보임');
  const before = busMoment('come', APPROACH_MS - 100); assert.ok((last.s - before.s) / .1 < 1.2, '끝에서 확 섬');
  assert.deepEqual([busMoment('stand', 0).s, busMoment('go', 0).s].map((x) => x.toFixed(3)), [S_STOP.toFixed(3), S_STOP.toFixed(3)]); // 이어지는 자리에서 튀지 않음
  assert.equal(busMoment('stand', 5000).door, 1); assert.ok(busMoment('go', 600).door === 0);
  assert.ok(busMoment('go', DEPART_MS).z < -7, '떠났는데 아직 화면에 있음');
  const [x, y] = project(last.x, 2.65, last.z - 2.4); assert.ok(x > 640 && x < 950 && y > 98 && y < 200, `앞 전광판이 단추나 안내판에 가림 ${x} ${y}`);
});
