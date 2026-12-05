import { test } from 'node:test';
import assert from 'node:assert/strict';
import { holeRect, blockerRects, bubblePlacement } from '../../src/ui/spotlightGeometry.js';

const stage = { left: 100, top: 50, width: 1280, height: 720 };

test('구멍은 무대 기준 좌표 + 여유', () => {
  const hole = holeRect({ left: 600, top: 400, width: 200, height: 100 }, stage, 12);
  assert.deepEqual(hole, { left: 488, top: 338, width: 224, height: 124 });
});

test('구멍은 무대 밖으로 나가지 않는다', () => {
  const hole = holeRect({ left: 95, top: 45, width: 50, height: 50 }, stage, 12);
  assert.equal(hole.left, 0);
  assert.equal(hole.top, 0);
});

test('4개 막과 구멍을 합치면 무대 전체를 빈틈없이 덮는다', () => {
  const hole = { left: 488, top: 338, width: 224, height: 124 };
  const rects = blockerRects(hole, 1280, 720);
  const area = rects.reduce((s, r) => s + r.width * r.height, 0) + hole.width * hole.height;
  assert.equal(area, 1280 * 720);
  // 막끼리 겹치지 않는다 (위·아래는 전체 너비, 좌·우는 구멍 높이만)
  const [top, bottom, left, right] = rects;
  assert.equal(top.height + hole.height + bottom.height, 720);
  assert.equal(left.width + hole.width + right.width, 1280);
});

test('말풍선은 아래 공간이 넉넉하면 아래, 아니면 위', () => {
  assert.equal(bubblePlacement({ top: 100, height: 100 }, 720), 'below');
  assert.equal(bubblePlacement({ top: 560, height: 100 }, 720), 'above');
});
