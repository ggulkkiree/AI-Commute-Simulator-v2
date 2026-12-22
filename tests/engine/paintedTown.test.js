import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { PAINTED_PLACES, PAINTED_SIZE, paintedClear, paintedFree, paintedNear, paintedPath, paintedSlide } from '../../src/engine/paintedTown.js';
import { TOWN_PLACES } from '../../src/engine/town.js';
import { AVATAR_PARTS, AVATAR_PRESETS } from '../../src/engine/avatar.js';
import { PAINT_BOX, paintSvg, setPaint } from '../../src/ui/avatarPaint.js';
import { avatarSvg } from '../../src/ui/avatarArt.js';

const file = (p) => new URL(`../../public/${p}`, import.meta.url);

test('그림 마을: 일터가 3D 마을과 똑같이 있고, 문 앞에 설 수 있음', () => {
  assert.deepEqual(PAINTED_PLACES.map((p) => [p.id, p.name]), TOWN_PLACES.map((p) => [p.id, p.name]));
  for (const p of PAINTED_PLACES) {
    assert.ok(paintedFree(p.x, p.z), p.id);
    assert.equal(paintedNear(p), p.id);
    assert.ok(p.x < PAINTED_SIZE.w && p.z < PAINTED_SIZE.h);
  }
  assert.ok(existsSync(file('town/town.webp')));
});

test('그림 마을: 어느 일터에서든 다른 모든 일터까지 길로만 걸어감', () => {
  for (const a of PAINTED_PLACES) for (const b of PAINTED_PLACES) {
    if (a === b) continue;
    let cur = { x: a.x, z: a.z };
    for (const p of paintedPath(cur, { x: b.x, z: b.z })) { assert.ok(paintedClear(cur, p), `${a.id} → ${b.id}`); cur = p; }
    assert.deepEqual(cur, { x: b.x, z: b.z }, `${a.id} → ${b.id}`);
  }
});

test('그림 마을: 바다·지붕을 눌러도 갈 수 있는 자리까지, 화살표 키로 길 밖에 못 나감', () => {
  for (const to of [{ x: 20, z: 20 }, { x: 672, z: 290 }, { x: 671, z: 652 }]) {
    const end = paintedPath({ x: 372, z: 250 }, to).at(-1);
    assert.ok(paintedFree(end.x, end.z));
  }
  let p = { x: 372, z: 250 };
  for (let i = 0; i < 300; i += 1) p = paintedSlide(p, -1.5, 0.4);
  assert.ok(paintedFree(p.x, p.z));
});

test('캐릭터 그림: 모든 머리 모양에 모든 모습이 있고, 고른 색·안경이 들어감', () => {
  const hairs = AVATAR_PARTS.find((p) => p.id === 'hair').options.map((o) => o.id);
  const art = Object.fromEntries(hairs.map((h) => [h, JSON.parse(readFileSync(file(`avatars/${h}.json`), 'utf8'))]));
  try {
    setPaint(art);
    for (const h of hairs) for (const pose of Object.keys(PAINT_BOX)) {
      const svg = paintSvg({ ...AVATAR_PRESETS[0], hair: h }, pose);
      assert.ok(svg, `${h} ${pose}`);
      assert.ok(svg.match(/<image /g).length >= 4, `${h} ${pose}`); // 걷는 모습은 다리를 따로 그려 더 많음
      assert.ok(!/https?:\/\/(?!www\.w3\.org)/.test(svg), '바깥 주소 없음');
    }
    const base = AVATAR_PRESETS[0];
    assert.notEqual(avatarSvg(base, 'work'), avatarSvg({ ...base, top: 'pink' }, 'work'));
    assert.notEqual(avatarSvg(base, 'work'), avatarSvg({ ...base, glasses: 'round' }, 'work'));
  } finally { setPaint(null); }
  assert.ok(!avatarSvg(AVATAR_PRESETS[0], 'work').includes('<image'), '그림 파일이 없으면 예전 그림');
});
