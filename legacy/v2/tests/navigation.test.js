import test from 'node:test';
import assert from 'node:assert/strict';

import {
  commuteNavigationMap,
  destinationNavigationMap,
} from '../src/data/navigationMaps.js';
import {
  distanceBetween,
  getActiveDetourZone,
  getJoystickVector,
  moveWithCollisions,
  normalizeVector,
} from '../src/utils/navigation.js';

test('두 지도는 노드·이웃 경로 없이 같은 자유 이동 속도를 사용한다', () => {
  [commuteNavigationMap, destinationNavigationMap].forEach((map) => {
    assert.equal('nodes' in map, false);
    assert.equal('neighbors' in map, false);
    assert.ok(map.world.width > 0);
    assert.ok(map.world.height > 0);
    assert.ok(map.obstacles.length > 0);
  });
  assert.equal(commuteNavigationMap.speed, destinationNavigationMap.speed);
});

test('대각선 입력은 정규화되어 직선과 같은 속도로 이동한다', () => {
  const straight = normalizeVector(1, 0);
  const diagonal = normalizeVector(1, 1);
  assert.equal(straight.length, 1);
  assert.ok(Math.abs(Math.hypot(diagonal.x, diagonal.y) - 1) < 0.000001);
  assert.ok(Math.abs(diagonal.x - Math.SQRT1_2) < 0.000001);
  assert.ok(Math.abs(diagonal.y - Math.SQRT1_2) < 0.000001);
});

test('마우스와 터치가 공유하는 포인터 좌표를 조이스틱 입력으로 변환한다', () => {
  const bounds = { left: 100, top: 200, width: 120, height: 120 };
  const mouse = getJoystickVector(
    { clientX: 160 + 36, clientY: 260 - 36, pointerType: 'mouse' },
    bounds,
  );
  const touch = getJoystickVector(
    { clientX: 160 + 36, clientY: 260 - 36, pointerType: 'touch' },
    bounds,
  );

  assert.deepEqual(touch, mouse);
  assert.ok(mouse.input.x > 0);
  assert.ok(mouse.input.y < 0);
  assert.ok(Math.hypot(mouse.input.x, mouse.input.y) <= 1.000001);
});

test('delta time 기반 이동은 30fps와 60fps에서 같은 거리를 만든다', () => {
  const simulate = (frameCount, deltaSeconds) => {
    let position = { ...commuteNavigationMap.start };
    for (let frame = 0; frame < frameCount; frame += 1) {
      position = moveWithCollisions({
        map: commuteNavigationMap,
        position,
        input: { x: 1, y: 0 },
        speed: commuteNavigationMap.speed,
        deltaSeconds,
        radius: commuteNavigationMap.playerRadius,
      }).position;
    }
    return position;
  };

  const at30Fps = simulate(30, 1 / 30);
  const at60Fps = simulate(60, 1 / 60);
  assert.ok(distanceBetween(at30Fps, at60Fps) < 0.001);
  assert.ok(at60Fps.x > commuteNavigationMap.start.x + 200);
});

test('장애물에 대각선으로 닿으면 가능한 축을 따라 미끄러진다', () => {
  const start = { x: 562, y: 520 };
  const result = moveWithCollisions({
    map: commuteNavigationMap,
    position: start,
    input: { x: 1, y: 1 },
    speed: commuteNavigationMap.speed,
    deltaSeconds: 0.04,
    radius: commuteNavigationMap.playerRadius,
  });

  assert.equal(result.collided, true);
  assert.equal(result.moved, true);
  assert.equal(result.position.x, start.x);
  assert.ok(result.position.y > start.y);
});

test('두 지도에서 목적지와 미니맵 표기용 지형지물이 명확하다', () => {
  assert.equal(commuteNavigationMap.objective, '버스 정류장까지 걸어가세요');
  assert.equal(commuteNavigationMap.goal.label, '버스 정류장');
  assert.ok(
    commuteNavigationMap.landmarks.some(
      (landmark) =>
        landmark.id === 'bus-stop-sign' &&
        landmark.label === '버스 정류장',
    ),
  );

  assert.equal(
    destinationNavigationMap.objective,
    '본앤하이리까지 걸어가세요',
  );
  assert.equal(destinationNavigationMap.goal.label, '본앤하이리');
  ['학교', '주민센터', '편의점', '본앤하이리'].forEach((label) => {
    assert.ok(
      destinationNavigationMap.landmarks.some(
        (landmark) => landmark.label === label,
      ),
      `${label} 지형지물이 필요합니다.`,
    );
  });
});

test('시작 위치는 우회 구간이 아니며 실제 진입 구간만 별도로 정의한다', () => {
  [commuteNavigationMap, destinationNavigationMap].forEach((map) => {
    assert.equal(getActiveDetourZone(map, map.start), null);
    assert.ok(map.detourZones.length > 0);
    map.detourZones.forEach((zone) => {
      const center = {
        x: zone.x + zone.width / 2,
        y: zone.y + zone.height / 2,
      };
      assert.equal(getActiveDetourZone(map, center)?.id, zone.id);
    });
  });
});
