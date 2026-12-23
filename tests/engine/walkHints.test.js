import test from 'node:test';
import assert from 'node:assert/strict';
import { haessalDong } from '../../src/data/world/maps/haessalDong.js';
import { haessalDongRelocated } from '../../src/data/world/maps/haessalDongRelocated.js';
import { bakeryStreet } from '../../src/data/world/maps/bakeryStreet.js';
import { libraryStreet } from '../../src/data/world/maps/libraryStreet.js';

// 말의 왼쪽·오른쪽이 지도에서 갈 곳의 방향과 맞는지 ('오른쪽으로 가면 정류장'인데 정류장이 왼쪽이던 문제, 2026-12-24)
const check = (map, goalId, hintOf) => {
  const goal = map.nodes.find((n) => n.id === goalId);
  let seen = 0;
  for (const n of map.nodes) {
    const side = /(왼쪽|오른쪽)으로[^.]*(가요|가면)/.exec(hintOf(n) ?? '')?.[1];
    if (!side || Math.abs(goal.x - n.x) < 60) continue;
    seen += 1;
    assert.equal(side, goal.x > n.x ? '오른쪽' : '왼쪽', `${map.id} ${n.id}: ${hintOf(n)}`);
  }
  return seen;
};

test('정류장 가는 길: 말의 왼쪽·오른쪽이 정류장 방향과 맞음', () => {
  assert.ok(check(haessalDong, haessalDong.places.stops['home-front-a'], (n) => n.hint) >= 2);
});

test('정류장이 옮겨진 날: 안내문을 본 뒤에는 임시 정류장 방향으로 말함', () => {
  const temp = haessalDongRelocated.places.stops['community-center-a'];
  assert.ok(check(haessalDongRelocated, temp, (n) => n.hintMoved ?? (n.notice ? n.notice : null)) >= 4);
  for (const id of ['i4-se', 'i4-sw', 'i4-ne', 'i3-ne', 'i3-se']) assert.ok(haessalDongRelocated.nodes.find((n) => n.id === id).hintMoved, id);
});

test('회사 가는 길 지도에도 안내 말이 있음', () => {
  for (const map of [bakeryStreet, libraryStreet]) assert.ok(map.nodes.some((n) => n.hint), map.id);
});
