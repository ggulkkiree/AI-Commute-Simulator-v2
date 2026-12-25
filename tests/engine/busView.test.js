import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { arrivedAt, buildTrack, project, visible, nextSpeed, stopDistance, drive, outsideOf, stopPicture, wayOf, markOf, roadAt, placeStop, dropStop, TOWN, FIELD, FRONTS, CAM, CRUISE, STOP_AHEAD, MARK_AHEAD, SEE } from '../../src/engine/busView.js';
import { DISTRICTS, rideOptions, rideSeconds } from '../../src/engine/cityWorld.js';
import { world } from '../../src/data/index.js';

const stops = [{ id: 'home-front-a', name: '집' }, { id: 'market-x', name: '가운데' }, { id: 'industrial', name: '끝' }];

test('정류장마다 알아보는 건물이 하나씩 다르고, 다른 곳에는 나오지 않음', () => {
  const drawn = (n) => ['map', 'front'].every((d) => existsSync(new URL(`../../public/town/${d}/${n}.webp`, import.meta.url)));
  const marks = new Map();
  for (const s of world.stops) {
    assert.ok([markOf(s.id), ...wayOf(s.id)].every(drawn), s.id);
    assert.equal(marks.get(s.name) ?? markOf(s.id), markOf(s.id), s.name); // 길 건너편도 같은 그림
    marks.set(s.name, markOf(s.id));
  }
  assert.equal(new Set(marks.values()).size, marks.size, [...marks].join(' / '));
  const plain = (n) => ![...marks.values()].includes(n); // 알아보는 건물은 다른 곳 풍경에 나오지 않음
  for (const s of world.stops) assert.ok(wayOf(s.id).every((n) => plain(n) || n === markOf(s.id)), s.id);
  assert.ok([...TOWN, ...FIELD].filter(Boolean).every((n) => drawn(n) && plain(n)));
  for (const n of [...marks.values(), ...world.stops.flatMap((s) => wayOf(s.id)), ...TOWN, ...FIELD, 'tree']) if (n) assert.ok(FRONTS.includes(n) && drawn(n), n); // 미리 받아 두는 목록에 다 있음
  assert.ok(FRONTS.every(drawn));
});

test('버스 창밖: 정류장마다 표지판이 버스 바로 앞에 서고, 내릴 곳은 하나뿐', () => {
  const { at, items } = buildTrack(stops, [120, 300], (i) => i === 1);
  assert.deepEqual(at, [0, 120, 420]);
  const signs = items.filter((x) => x.kind === 'stop').sort((a, b) => a.z - b.z);
  assert.deepEqual(signs.map((s) => [s.name, s.z]), stops.map((s, i) => [s.name, at[i] + STOP_AHEAD]));
  assert.deepEqual(signs.map((s) => s.goal), [false, false, true]);
});

test('버스 창밖: 멀리 가는 길에만 강이 있고, 강 위에는 건물이 없음', () => {
  const { items } = buildTrack(stops, [120, 300], (i) => i === 1);
  const rivers = items.filter((x) => x.kind === 'river');
  assert.equal(rivers.length, 1);
  const [r] = rivers;
  assert.ok(r.z > 120 && r.z + r.len < 420);
  for (const it of items) if (it.kind !== 'river') assert.ok(it.z + (it.w ?? 0) < r.z || it.z > r.z + r.len, `${it.kind} ${it.z}`);
});

test('버스 창밖: 어디를 달려도 볼 것이 있고 먼 것부터 그림', () => {
  const { at, items } = buildTrack(stops, [120, 300], (i) => i === 1);
  for (let pos = 0; pos <= at.at(-1); pos += 10) {
    const see = visible(items, pos);
    assert.ok(see.length > 3, `${pos}m`);
    for (let i = 1; i < see.length; i++) assert.ok(see[i - 1].z >= see[i].z);
    assert.ok(see.every((x) => x.z - pos < SEE));
  }
});

test('원근: 멀수록 소실점으로 모임', () => {
  const near = project(5, 0, 10); const far = project(5, 0, 1000);
  assert.ok(Math.abs(far[0] - CAM.vx) < Math.abs(near[0] - CAM.vx));
  assert.ok(Math.abs(far[1] - CAM.vy) < Math.abs(near[1] - CAM.vy));
});

test('연습 버스: 부드럽게 달리고, 미리 잰 거리만큼 가서 멈춤', () => {
  let v = 0;
  for (let i = 0; i < 300; i++) v = nextSpeed(v, { moving: true, dt: .02 });
  assert.equal(v, CRUISE);
  const want = stopDistance(v);
  let gone = 0;
  for (let i = 0; i < 2000 && v > 0; i++) { v = nextSpeed(v, { stopping: true, moving: true, dt: .005 }); gone += v * .005; }
  assert.equal(v, 0);
  assert.ok(Math.abs(gone - want) < .1, `${gone} ${want}`);
});

test('연습 버스: 느린 컴퓨터에서도, 천천히 달리다가도 같은 자리에 섬', () => {
  for (const v0 of [0, 4, CRUISE]) for (const dt of [.004, 1 / 60, .07, .25]) for (const halt of [26.5, 38]) {
    const bus = { pos: 0, v: v0, halt, brake: false };
    let sec = 0;
    while (!(bus.brake && bus.v === 0) && sec < 20) { drive(bus, dt, 2.6); sec += dt; }
    assert.ok(sec < 8, `${v0} ${dt} ${halt} → ${sec}초`);
    assert.ok(Math.abs(bus.pos - halt) < .25, `${v0} ${dt} ${halt} → ${bus.pos}`);
  }
  const bus = drive({ pos: 0, v: CRUISE, halt: null }, 1, 2.6); // 설 곳이 없으면 계속 달림
  assert.ok(Math.abs(bus.pos - CRUISE) < 1e-6 && bus.v === CRUISE);
});

test('오픈월드 버스: 실제 노선에서 선 자리마다 그 정류장을 알아보는 건물이 보이고, 강은 정류장에 닿지 않음', () => {
  let rivers = 0;
  for (const from of DISTRICTS) for (const { ride } of rideOptions(from.id)) {
    const { at, items } = buildTrack(ride.stops, ride.minutes.map((m) => rideSeconds(m) * 12), (i) => ride.minutes[i] >= 5);
    ride.stops.forEach((s, i) => {
      const seen = items.filter((x) => x.kind === 'wall' && x.x > 0 && x.pic === markOf(s.id) && x.z >= at[i] + MARK_AHEAD && x.z < at[i] + MARK_AHEAD + 2);
      assert.equal(seen.length, 1, `${from.id} ${ride.number}번 ${s.name}`);
    });
    for (const r of items.filter((x) => x.kind === 'river')) {
      rivers += 1;
      assert.ok(r.len > 10 && at.every((a) => r.z + r.len <= a - 4 || r.z > a + MARK_AHEAD + 10), `${from.id} ${ride.number}번 강 ${r.z}~${r.z + r.len} / ${at}`);
    }
  }
  assert.ok(rivers > 0);
});

test('문밖 그림: 모든 그림 파일이 있고, 모르는 정류장은 빈 거리', () => {
  for (const id of ['home-front-a', 'central-market-b', 'villa-front-a', 'bakery-front-a', 'blue-library', 'byeolbit-park', 'byeolbit-station', 'industrial', 'nowhere', null, undefined]) {
    const o = outsideOf(id);
    assert.ok(existsSync(`public/${o.src}`), `${id} → ${o.src}`);
    assert.ok(o.x === null || (o.x > 0 && o.x < 1));
  }
  assert.equal(outsideOf('nowhere').x, null);
  // 정류장에 서서 본 그림과 내린 뒤의 그림도 모두 있어야 함
  for (const id of [...world.stops.map((s) => s.id), 'nowhere']) for (const url of [stopPicture(id), arrivedAt(id).bg]) assert.ok(existsSync(new URL(`../../public${url}`, import.meta.url)), url);
  assert.ok(wayOf(undefined).length > 0);
});

test('연습 버스 창밖: 서 있는 정류장·다가오는 정류장마다 그 정류장을 알아보는 건물이 큰 창 자리에 딱 하나', () => {
  const walls = (road, pic) => road.items.filter((x) => x.kind === 'wall' && x.pic === pic);
  for (const s of world.stops) {
    const road = roadAt(s.id, s.name);
    const [mark, ...more] = walls(road, markOf(s.id)).filter((x) => x.z < MARK_AHEAD + 60 && !wayOf(s.id).includes(x.pic));
    if (!wayOf(s.id).includes(markOf(s.id))) { assert.equal(mark?.z, MARK_AHEAD, s.id); assert.equal(more.length, 0, s.id); }
    assert.deepEqual(road.items.filter((x) => x.kind === 'stop').map((x) => [x.name, x.z]), [[s.name, STOP_AHEAD]]);
  }
  const road = roadAt('home-front-a', '집');
  for (const from of [20, 33, 42]) {
    const had = road.items.filter((x) => x.kind === 'wall').map((x) => x.pic);
    const put = placeStop(road, from, { id: 'central-market-b', name: '중앙시장', goal: true }, 5);
    assert.deepEqual(walls(road, 'gate').map((x) => x.z), [put.at + MARK_AHEAD]);
    assert.ok(put.at + MARK_AHEAD >= from && put.at + MARK_AHEAD < from + 15.5, `${from} → ${put.at}`);
    assert.equal(put.sign.z, put.at + STOP_AHEAD);
    assert.ok(!road.items.some((x) => x.kind === 'tree' && x.x > 0 && x.gone == null && x.z > put.at + 1 && x.z < put.at + 34)); // 건물을 가리는 나무 없음
    const row = road.items.filter((x) => ['wall', 'fence'].includes(x.kind) && x.x > 0 && x.gone == null).sort((a, b) => a.z - b.z);
    row.slice(1).forEach((x, i) => assert.ok(x.z >= row[i].z + row[i].w - .01, `${row[i].pic ?? '담'} 와 ${x.pic ?? '담'} 이 겹침`)); // 넓은 건물로 바뀌어도 이웃과 겹치지 않음
    dropStop(put, 6);
    assert.equal(walls(road, 'gate').length, 0);
    assert.deepEqual(road.items.filter((x) => x.kind === 'wall').map((x) => x.pic), had);
    assert.equal(put.sign.gone, 6);
  }
  assert.equal(placeStop({ items: [] }, 20, { id: 'x', name: '빈 길' }).at, 20 - MARK_AHEAD);
});
