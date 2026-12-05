import { test } from 'node:test';
import assert from 'node:assert/strict';
import { haessalDongTutorial as map } from '../../src/data/world/maps/haessalDongTutorial.js';
import { buildGraph } from '../../src/engine/mapGraph.js';
import { pointOf, tapTargets, dragStep, stepToward, distanceToPath, onCrosswalk } from '../../src/engine/walk.js';

const g = buildGraph(map);
const P = (id) => map.nodes.find((n) => n.id === id);

// 손가락을 대고 있는 동안 여러 프레임 걷기
function drag(pos, finger, frames = 200, step = 8, opts = {}) {
  let p = pos; let came = null; let total = 0; let blockedBy = null;
  for (let i = 0; i < frames; i++) {
    const r = dragStep(g, p, finger, step, { ...opts, cameFrom: came });
    p = r.pos; came = r.cameFrom; total += r.moved;
    if (r.blockedBy) { blockedBy = r.blockedBy; break; }
    if (r.moved === 0) break;
  }
  return { pos: p, total, blockedBy };
}

test('집 앞 골목을 따라 내려가 정문에 도착', () => {
  const r = drag({ node: 'home' }, P('gate'));
  assert.deepEqual(r.pos, { node: 'gate' });
  assert.ok(Math.abs(r.total - 142) < 1);
});

test('손가락을 멀리 휙 그어도 한 번에 걸음 상한만큼만 (순간이동 금지)', () => {
  const r = dragStep(g, { node: 'home' }, P('stopA'), 8);
  assert.ok(r.moved <= 8 + 1e-9);
});

test('정문에서 오른쪽을 끌면 횡단보도 앞(cwN)으로, 왼쪽을 끌면 햇살로 쪽(ne)으로', () => {
  assert.deepEqual(drag({ node: 'gate' }, P('cwN')).pos, { node: 'cwN' });
  assert.deepEqual(drag({ node: 'gate' }, P('ne')).pos, { node: 'ne' });
});

test('길 중간에서는 그 길 위에서만: 손가락이 길 건너편에 있어도 차도를 건너뛰지 않는다', () => {
  const mid = { edgeId: 'e-gate-cwN', from: 'gate', to: 'cwN', d: 40 };
  const r = drag(mid, { x: 1045, y: 578 }); // 길 건너편(아래쪽 인도) 쪽을 끎
  const pt = pointOf(g, r.pos);
  assert.ok(pt.y < 400, '아직 위쪽 인도에 있음');
});

test('횡단보도 진입은 막을 수 있고(빨간불), 이미 건너는 중이면 막지 않는다', () => {
  const red = { canEnter: (e) => e.id !== 'main-crossing' };
  const r = drag({ node: 'cwN' }, P('cwS'), 50, 8, red);
  assert.equal(r.blockedBy, 'main-crossing');
  assert.deepEqual(r.pos, { node: 'cwN' });
  // 건너는 중 (신호가 빨간불로 바뀌어도 끝까지)
  const crossing = { edgeId: 'main-crossing', from: 'cwN', to: 'cwS', d: 90 };
  assert.equal(onCrosswalk(g, crossing), true);
  const r2 = drag(crossing, P('cwS'), 50, 8, red);
  assert.deepEqual(r2.pos, { node: 'cwS' });
});

test('노드를 지나 남은 걸음은 다음 길로 이월된다', () => {
  // 정문 직전에서 큰 걸음 → 정문을 지나 오른쪽 길로 이어서
  const nearGate = { edgeId: 'e-home', from: 'home', to: 'gate', d: 140 };
  const r = dragStep(g, nearGate, { x: 1070, y: 392 }, 30);
  assert.equal(r.pos.edgeId, 'e-gate-cwN');
  assert.ok(r.pos.d > 20);
});

test('누를 수 있는 다음 교차점: 노드면 이웃, 길 위면 양쪽 끝', () => {
  assert.deepEqual(new Set(tapTargets(g, { node: 'gate' })), new Set(['home', 'cwN', 'ne']));
  assert.deepEqual(new Set(tapTargets(g, { edgeId: 'e-gate-cwN', from: 'gate', to: 'cwN', d: 30 })), new Set(['cwN', 'gate']));
});

test('누른 교차점까지 걷기: 이웃만 가능, 길 위에서 뒤로 돌아가기도 가능', () => {
  let p = { node: 'gate' };
  let r;
  do { r = stepToward(g, p, 'cwN', 10); p = r.pos; } while (!r.arrived);
  assert.deepEqual(p, { node: 'cwN' });
  assert.equal(stepToward(g, { node: 'gate' }, 'stopA', 10).invalid, true); // 이웃이 아님 = 자동 길찾기 없음
  const back = stepToward(g, { edgeId: 'e-gate-cwN', from: 'gate', to: 'cwN', d: 30 }, 'gate', 100);
  assert.deepEqual(back.pos, { node: 'gate' });
});

test('누르기도 빨간불 횡단보도 진입은 막힌다', () => {
  const r = stepToward(g, { node: 'cwN' }, 'cwS', 10, { canEnter: () => false });
  assert.equal(r.blockedBy, 'main-crossing');
});

test('손가락이 길에서 얼마나 떨어졌나', () => {
  assert.ok(distanceToPath(g, { node: 'gate' }, { x: 1040, y: 395 }) < 5);
  assert.ok(distanceToPath(g, { node: 'gate' }, { x: 1040, y: 520 }) > 100);
});

test('빠르게 끌어도 멈춰야 하는 노드(정류장·이정표)에서는 이월하지 않고 멈춘다, 지나간 노드 목록을 돌려준다 (M4 결과 검토)', () => {
  const nearGate = { edgeId: 'e-home', from: 'home', to: 'gate', d: 140 };
  const free = dragStep(g, nearGate, { x: 1070, y: 392 }, 30);
  assert.deepEqual(free.passed, ['gate']);
  const stop = dragStep(g, nearGate, { x: 1070, y: 392 }, 30, { stopAt: (id) => id === 'gate' });
  assert.deepEqual(stop.pos, { node: 'gate' });
});

test('손가락이 길과 직각보다 더 벌어지면 그 길로 들어가지 않는다 (교차점 걸림 방지)', () => {
  // 정문(1000,392)에서 손가락이 거의 바로 아래(집 반대쪽 아님, 차도 쪽) → 이어진 길 중 예각인 길이 없음
  const r = dragStep(g, { node: 'gate' }, { x: 1000, y: 470 }, 8);
  assert.equal(r.moved, 0);
});

test('누르며 걷기도 지나온 길을 알려 준다 (한 걸음 뒤로에 필요)', () => {
  const r = stepToward(g, { node: 'gate' }, 'cwN', 10);
  assert.equal(r.cameFrom, 'e-gate-cwN');
});

test('길 끝에서 남은 거리가 아주 작아도 노드로 붙어 빠져나온다 (횡단보도 끝에 갇히던 버그)', () => {
  const nearEnd = { edgeId: 'main-crossing', from: 'cwN', to: 'cwS', d: 185.6 }; // 길이 186
  const r = dragStep(g, nearEnd, { x: 1260, y: 578 }, 8);
  assert.equal(r.pos.node === 'cwS' || r.pos.edgeId === 'e-cwS-stopA', true);
});
