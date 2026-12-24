import { test } from 'node:test';
import assert from 'node:assert/strict';
import { frameOf, walkPose } from '../../src/engine/walkCam.js';
import { WALK_VIEW } from '../../src/data/walkView.js';
import { haessalDong } from '../../src/data/world/maps/haessalDong.js';
import { haessalDongTutorial } from '../../src/data/world/maps/haessalDongTutorial.js';
import { haessalDongTraffic } from '../../src/data/world/maps/haessalDongTraffic.js';
import { haessalDongRelocated } from '../../src/data/world/maps/haessalDongRelocated.js';
import { bakeryStreet } from '../../src/data/world/maps/bakeryStreet.js';
import { libraryStreet } from '../../src/data/world/maps/libraryStreet.js';

test('걷기 카메라: 어느 갈림길에 서도 누를 수 있는 동그라미가 버튼·자막·카드에 가리지 않는다', () => {
  for (const map of [haessalDong, haessalDongTutorial, haessalDongTraffic, haessalDongRelocated, bakeryStreet, libraryStreet]) {
    const node = new Map(map.nodes.map((n) => [n.id, n]));
    for (const me of map.nodes) {
      const near = map.edges.filter((e) => e.a === me.id || e.b === me.id).map((e) => node.get(e.a === me.id ? e.b : e.a));
      for (const [mode, sets] of [['guided', near.map((n) => [n])], ['practice', [near]]]) {
        const v = WALK_VIEW[mode];
        for (const set of sets) {
          const c = frameOf(map.size, me, set, v);
          for (const p of [me, ...set]) {
            const x = (p.x - c.x) / c.w; const y = (p.y - c.y) / c.h;
            assert.ok(x > v.safe.l && x < v.safe.r && y > v.safe.t && y < v.safe.b, `${map.id} ${mode} ${me.id}: 화면 밖`);
            assert.ok(!v.avoid.some((a) => x > a.l && x < a.r && y > a.t && y < a.b), `${map.id} ${mode} ${me.id}: 카드에 가림`);
          }
          assert.ok(Math.abs(c.h / c.w - 9 / 16) < 1e-9 && c.w >= v.base);
        }
      }
    }
  }
});

test('걷기 카메라: 갈 곳이 가까우면 버튼이나 작은 지도 뒤에 숨지 않고 함께 보인다', () => {
  const v = WALK_VIEW.practice;
  for (const map of [bakeryStreet, libraryStreet]) {
    const b = map.buildings.find((x) => x.company); const door = map.nodes.find((n) => n.id === map.places.company);
    const goal = { l: Math.min(b.x, door.x - 52), r: Math.max(b.x + b.w, door.x + 52), t: Math.min(b.y, door.y - 62), b: Math.max(b.y + b.h, door.y + 44) };
    const next = map.edges.filter((e) => e.a === door.id || e.b === door.id).map((e) => map.nodes.find((n) => n.id === (e.a === door.id ? e.b : e.a)));
    for (const me of next) { // 회사 문 바로 앞 갈림길
      const c = frameOf(map.size, me, [door], { ...v, goal });
      const l = (goal.l - c.x) / c.w; const r = (goal.r - c.x) / c.w; const t = (goal.t - c.y) / c.h; const u = (goal.b - c.y) / c.h;
      assert.ok(l >= v.safe.l - .01 && r <= v.safe.r + .01 && t >= v.safe.t - .01 && u <= v.safe.b + .01, `${map.id} ${me.id}: 화면 밖`);
      assert.ok(!v.avoid.some((a) => l < a.r && r > a.l && t < a.b && u > a.t), `${map.id} ${me.id}: 카드에 가림`);
    }
  }
});

test('걷는 모습: 옆은 한 그림을 뒤집어 쓰고, 위로 가면 뒷모습', () => {
  assert.deepEqual(walkPose(10, 1, 0, true), { pose: 'side1', flip: false });
  assert.deepEqual(walkPose(-10, 1, 1, true), { pose: 'side2', flip: true });
  assert.deepEqual(walkPose(0, -10, 0, true), { pose: 'back1', flip: false });
  assert.deepEqual(walkPose(0, 10, 3, true), { pose: 'walk2', flip: false });
  assert.deepEqual(walkPose(0, 10, 3, false), { pose: 'work', flip: false });
});
