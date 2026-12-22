import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { BUS_STOP, CITY_PLACES, CITY_SIZE, DISTRICTS, cityClear, cityFree, cityNear, cityPath, citySlide, districtOf, rideBetween, rideOptions, spotsOf } from '../../src/engine/cityWorld.js';
import { companies } from '../../src/data/world/companies.js';
import { TOWN_PLACES } from '../../src/engine/town.js';
import { AVATAR_PARTS, AVATAR_PRESETS } from '../../src/engine/avatar.js';
import { PAINT_BOX, paintSvg, setPaint } from '../../src/ui/avatarPaint.js';
import { avatarSvg } from '../../src/ui/avatarArt.js';

const file = (p) => new URL(`../../public/${p}`, import.meta.url);

test('도시: 일터 9곳이 빠짐없이 한 동네씩 있고, 문 앞과 정류장에 설 수 있음', () => {
  assert.deepEqual(CITY_PLACES.map((p) => [p.id, p.name]).sort(), TOWN_PLACES.map((p) => [p.id, p.name]).sort());
  for (const d of DISTRICTS) {
    assert.ok(existsSync(file(`town/${d.id}.webp`)), d.id);
    for (const p of spotsOf(d)) {
      assert.ok(cityFree(p.x, p.z), p.id);
      assert.equal(cityNear(d, p), p.id);
      assert.ok(p.x < CITY_SIZE.w && p.z < CITY_SIZE.h);
      if (p.npc) assert.ok(Math.hypot(p.npc[0] - p.x, p.npc[1] - p.z) > 40, p.id);
    }
  }
  assert.ok(existsSync(file('town/bus.webp')));
});

test('도시: 출근 연습 데이터와 같은 동네·버스·정류장·시간', () => {
  for (const c of companies) {
    const d = districtOf(c.id);
    assert.equal(d.id, c.district, c.id);
    const p = d.places.find((x) => x.id === c.id);
    const ride = rideBetween('haessal-dong', d.id, p.stop);
    assert.equal(ride.stops[0].id, c.boardStopId, c.id);
    assert.equal(ride.stops.at(-1).id, c.alightStopId, c.id);
    assert.ok(ride.total >= 7, `${c.id} 버스 탈 만큼 멂`);
    if (c.id !== 'job-center' && c.id !== 'haessal-mart') assert.equal(`r${ride.number}`, c.routeId, c.id);
  }
});

test('도시: 어느 동네에서든 우리 동네로 돌아오고, 한 번에 못 가면 중앙시장에서 갈아탐', () => {
  for (const d of DISTRICTS) {
    if (d.id !== 'haessal-dong') assert.ok(rideBetween(d.id, 'haessal-dong'), d.id);
    for (const p of CITY_PLACES) {
      const goal = districtOf(p.id);
      const hits = rideOptions(d.id, p.id).filter((o) => o.isTarget);
      if (goal === d) { assert.equal(hits.length, 0); continue; }
      assert.equal(hits.length, 1, `${d.id} → ${p.id}`);
      if (hits[0].transfer) assert.ok(rideBetween('central-market', goal.id, p.stop), p.id);
      else assert.equal(hits[0].district.id, goal.id);
    }
  }
  assert.equal(rideBetween('bakery-street', 'byeolbit-dong'), null);
  assert.equal(rideOptions('bakery-street', 'blue-library').find((o) => o.isTarget).transfer, true);
});

test('도시: 동네 안 어디로든 길로만 걸어가고, 길 밖으로 못 나감', () => {
  for (const d of DISTRICTS) for (const a of spotsOf(d)) for (const b of spotsOf(d)) {
    if (a.id === b.id) continue;
    let cur = { x: a.x, z: a.z };
    for (const p of cityPath(cur, { x: b.x, z: b.z })) { assert.ok(cityClear(cur, p), `${a.id} → ${b.id}`); cur = p; }
    assert.deepEqual(cur, { x: b.x, z: b.z });
  }
  const start = spotsOf(DISTRICTS[0]).find((p) => p.id === BUS_STOP);
  for (const to of [{ x: 20, z: 20 }, { x: 1100, z: 520 }, { x: 700, z: 700 }]) { const end = cityPath(start, to).at(-1); assert.ok(cityFree(end.x, end.z)); }
  let p = { x: start.x, z: start.z };
  for (let i = 0; i < 300; i += 1) p = citySlide(p, 2, 0.7);
  assert.ok(cityFree(p.x, p.z));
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
