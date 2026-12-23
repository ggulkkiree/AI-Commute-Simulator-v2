import { test } from 'node:test';
import assert from 'node:assert/strict';
import { haessalDongTutorial as map } from '../../src/data/world/maps/haessalDongTutorial.js';
import { buildGraph } from '../../src/engine/mapGraph.js';
import {
  wrapAngle, headingBetween, relativeDirection, arrowLabel, groundArrows, initialHeading,
  turnToward, groundPose, horizonFromTop, easeInOutCubic, minimapView,
  nearFade, segmentHitsRect, clampBillboardWidth, approach,
} from '../../src/scenes/walk/groundCamera.js';
import { groundCoachSteps, applyGroundCoach, GROUND_MOVE_MESSAGE } from '../../src/scenes/walk/groundCoach.js';
import { coach } from '../../src/data/orientationCoach.js';
import { stepMessage, stepTarget } from '../../src/engine/coach.js';

const g = buildGraph(map);
const N = (id) => g.node.get(id);
const SOUTH = Math.PI / 2; const EAST = 0;

test('wrapAngle keeps angles in (-π, π]', () => {
  assert.ok(Math.abs(wrapAngle(3 * Math.PI) - Math.PI) < 1e-9);
  assert.ok(Math.abs(wrapAngle(-Math.PI) - Math.PI) < 1e-9);
  assert.ok(Math.abs(wrapAngle(Math.PI / 2 + 4 * Math.PI) - Math.PI / 2) < 1e-9);
});

test('relativeDirection: map y grows downward, so facing south east is on the left', () => {
  const o = { x: 0, y: 0 };
  assert.equal(relativeDirection(SOUTH, o, { x: 0, y: 10 }), 'front');
  assert.equal(relativeDirection(SOUTH, o, { x: 10, y: 0 }), 'left');
  assert.equal(relativeDirection(SOUTH, o, { x: -10, y: 0 }), 'right');
  assert.equal(relativeDirection(SOUTH, o, { x: 0, y: -10 }), 'back');
  assert.equal(relativeDirection(EAST, o, { x: 10, y: -9 }), 'front'); // 45°보다 조금 덜 비스듬히 = 앞
  assert.equal(relativeDirection(EAST, o, { x: 10, y: -11 }), 'left');
  assert.equal(relativeDirection(Math.PI, o, { x: -10, y: 1 }), 'front'); // ±π 경계
});

test('arrowLabel gives short text and clear aria names', () => {
  assert.deepEqual(arrowLabel('front'), { glyph: '↑', label: '앞으로 걷기', short: '앞으로' });
  assert.equal(arrowLabel('left').label, '왼쪽 길로');
  assert.equal(arrowLabel('right').label, '오른쪽 길로');
  assert.equal(arrowLabel('front', true).label, '건너기');
  assert.equal(arrowLabel('left', true).short, '건너기');
});

test('groundArrows uses the walk tap targets with directions relative to heading', () => {
  // 정문(gate)에 남쪽을 보고 섬: 집(뒤), cwN(동쪽=왼쪽), ne(서쪽=오른쪽)
  const arrows = groundArrows(g, { node: 'gate' }, SOUTH);
  assert.deepEqual(arrows.map((a) => [a.id, a.dir]), [['cwN', 'left'], ['ne', 'right'], ['home', 'back']]);
  // 횡단보도 앞(cwN)에서 동쪽을 봄: 남쪽 횡단보도는 오른쪽 '건너기'
  const atCw = groundArrows(g, { node: 'cwN' }, EAST);
  const cross = atCw.find((a) => a.id === 'cwS');
  assert.equal(cross.dir, 'right'); assert.equal(cross.crosswalk, true); assert.equal(cross.label, '오른쪽으로 건너기');
  assert.equal(atCw.find((a) => a.id === 'stopB').label, '앞으로 걷기');
  // 길 위: 앞뒤 두 끝
  const mid = groundArrows(g, { edgeId: 'e-gate-cwN', from: 'gate', to: 'cwN', d: 30 }, EAST);
  assert.deepEqual(mid.map((a) => [a.id, a.dir]), [['cwN', 'front'], ['gate', 'back']]);
});

test('initialHeading looks down a street toward the target', () => {
  // 집 → 정류장A: 집에서 갈 수 있는 길은 정문(남쪽) 하나
  assert.ok(Math.abs(initialHeading(g, 'home', 'stopA') - SOUTH) < 1e-9);
  // 정문에서 stopA(동남쪽) → 동쪽 길(cwN)
  assert.ok(Math.abs(initialHeading(g, 'gate', 'stopA') - headingBetween(N('gate'), N('cwN'))) < 1e-9);
});

test('turnToward is slow (≤45°/s), never overshoots, and settles', () => {
  const dt = 1 / 60;
  const step = turnToward(0, Math.PI / 2, dt);
  assert.ok(step > 0 && step <= (45 * Math.PI / 180) * dt + 1e-12);
  let a = 0; let t = 0;
  while (a !== wrapAngle(Math.PI / 2) && t < 10) { a = turnToward(a, Math.PI / 2, dt); t += dt; }
  assert.ok(t >= 2 && t < 10, `90° turn took ${t.toFixed(2)}s`);
  // 짧은 쪽으로 돈다 (170° → -170° 는 20°)
  const b = turnToward(170 * Math.PI / 180, -170 * Math.PI / 180, 0.1);
  assert.ok(b > 170 * Math.PI / 180 || b < -170 * Math.PI / 180);
});

test('groundPose sits behind and above, looking ahead; horizon about 40% from top', () => {
  const pose = groundPose({ x: 100, y: 200 }, EAST);
  assert.ok(pose.pos.x < 100 && Math.abs(pose.pos.z - 200) < 1e-9 && pose.pos.y > 60);
  assert.ok(pose.look.x > 100 && pose.look.y < pose.pos.y);
  const h = horizonFromTop();
  assert.ok(h > 0.36 && h < 0.44, `horizon ${h}`);
  assert.ok(pose.fov >= 50 && pose.fov <= 60);
});

test('easeInOutCubic goes 0→1 smoothly and clamps', () => {
  assert.equal(easeInOutCubic(-1), 0); assert.equal(easeInOutCubic(0), 0);
  assert.equal(easeInOutCubic(0.5), 0.5); assert.equal(easeInOutCubic(2), 1);
});

test('minimapView centres on me, includes the target, stays inside the map', () => {
  const size = map.size;
  const [x, y, w, h] = minimapView(size, N('gate'), N('stopA')).split(' ').map(Number);
  for (const p of [N('gate'), N('stopA')]) assert.ok(p.x >= x && p.x <= x + w && p.y >= y && p.y <= y + h);
  assert.ok(x >= 0 && y >= 0 && x + w <= size.w && y + h <= size.h);
  assert.ok(Math.abs(w / h - 4 / 3) < 0.02);
  const [, , fw] = minimapView(size, { x: 10, y: 10 }, null).split(' ').map(Number);
  assert.equal(fw, 400);
});

test('nearFade hides props right in front of the camera or between camera and character', () => {
  const cam = { x: 0, z: 0 }; const me = { x: 0, z: 200 };
  assert.equal(nearFade(cam, me, { x: 30, z: 60 }), 0);   // 카메라 바로 앞
  assert.equal(nearFade(cam, me, { x: 50, z: 190 }), 0);  // 캐릭터 옆 (사이 통로 안)
  assert.equal(nearFade(cam, me, { x: 40, z: 400 }), 1);  // 캐릭터보다 한참 앞 (건너편 신호등)
  assert.equal(nearFade(cam, me, { x: 300, z: 200 }), 1); // 옆으로 멀리
  assert.equal(nearFade(cam, me, { x: 0, z: -300 }), 1);  // 카메라 뒤 멀리 (어차피 안 보임)
});

test('segmentHitsRect finds buildings between camera and character', () => {
  const rect = { x: 100, y: 100, w: 100, h: 100 };
  assert.equal(segmentHitsRect({ x: 0, z: 150 }, { x: 300, z: 150 }, rect), true);
  assert.equal(segmentHitsRect({ x: 0, z: 0 }, { x: 90, z: 300 }, rect), false);
  assert.equal(segmentHitsRect({ x: 150, z: 150 }, { x: 150, z: 400 }, rect), true); // 카메라가 건물 안
  assert.equal(segmentHitsRect({ x: 0, z: 50 }, { x: 300, z: 50 }, rect), false);
  assert.equal(segmentHitsRect({ x: 0, z: 95 }, { x: 300, z: 95 }, rect, 6), true);
});

test('clampBillboardWidth keeps labels within 25% of the screen width', () => {
  const visible = 2 * 100 * Math.tan(27.5 * Math.PI / 180) * 1.5;
  assert.ok(Math.abs(clampBillboardWidth(500, 100, 55, 1.5) - visible * 0.25) < 1e-9);
  assert.equal(clampBillboardWidth(40, 2000, 55, 1.5), 40);
  assert.equal(clampBillboardWidth(40, -5, 55, 1.5), 40);
});

test('approach moves opacity at a steady rate without overshooting', () => {
  assert.ok(Math.abs(approach(1, 0, 0.1) - 0.7) < 1e-9);
  assert.equal(approach(0.05, 0, 0.1), 0);
  assert.equal(approach(1, 1, 0.1), 1);
});

test('ground coach replaces drag / white-dot steps with the arrow-button step', () => {
  const steps = groundCoachSteps(coach.walk);
  const move = steps.find((s) => s.id === 'walk-1');
  assert.equal(move.message, GROUND_MOVE_MESSAGE);
  assert.equal(move.levels, null);
  assert.equal(stepMessage(move, 'na'), GROUND_MOVE_MESSAGE);
  assert.equal(stepTarget(move, 'ga'), '[data-spot="walk-taps"]');
  assert.equal(stepTarget(move, 'da'), '[data-spot="walk-taps"]');
  assert.equal(move.advance.event, 'walk:dragStart'); // 화살표 누름(walk:tapNode)으로 통과
  for (const s of steps) for (const text of [s.message, ...Object.values(s.levels ?? {}), ...(s.ladder ?? []).map((r) => r.message)]) assert.ok(!/끌어|하얀 점|동그라미/.test(text ?? ''), text);
  assert.equal(steps.find((s) => s.id === 'walk-5'), coach.walk.find((s) => s.id === 'walk-5')); // 다른 단계는 그대로
  // 원본 대본은 그대로, 적용은 한 번만
  assert.match(coach.walk.find((s) => s.id === 'walk-1').message, /동그라미/);
  const copy = { walk: [...coach.walk] };
  applyGroundCoach(copy); const once = copy.walk; applyGroundCoach(copy);
  assert.equal(copy.walk, once);
});

test('crosswalk arrows carry their edge id (for the waiting badge)', () => {
  const cross = groundArrows(g, { node: 'cwN' }, EAST).find((a) => a.crosswalk);
  assert.equal(cross.edgeId, 'main-crossing');
  assert.equal(g.edge.get(cross.edgeId).signalId, 'sig-main');
});
