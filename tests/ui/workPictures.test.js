import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { world } from '../../src/data/index.js';
import { placeOf, workRoomOf } from '../../src/data/briefing.js';
import { personUrl } from '../../src/ui/personPic.js';

const has = (path) => existsSync(new URL(`../../public/${path}`, import.meta.url));

test('회사마다 건물·일하는 방·담당자 그림이 있음', () => {
  for (const c of world.companies) {
    assert.ok(has(`images/cards/${placeOf(c.id)}.webp`), `${c.id} 건물`);
    assert.ok(has(`images/scenes/v4/${workRoomOf(c.id)}.webp`), `${c.id} 방`);
    for (const pose of ['work', 'portrait']) assert.ok(has(personUrl(c.contactPersonId, pose).replace(/^\//, '')), `${c.contactPersonId} ${pose}`);
  }
});

test('일하는 회사는 방 그림이 서로 다름', () => {
  const rooms = world.companies.filter((c) => c.id !== 'job-center').map((c) => workRoomOf(c.id));
  assert.equal(new Set(rooms).size, rooms.length);
});
