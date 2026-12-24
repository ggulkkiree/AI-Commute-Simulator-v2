import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { buildTrack, project, visible, nextSpeed, stopDistance, outsideOf, wayOf, markOf, roadAt, placeStop, dropStop, TOWN, FIELD, CAM, CRUISE, STOP_AHEAD, MARK_AHEAD, SEE } from '../../src/engine/busView.js';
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

test('문밖 그림: 모든 그림 파일이 있고, 모르는 정류장은 빈 거리', () => {
  for (const id of ['home-front-a', 'central-market-b', 'villa-front-a', 'bakery-front-a', 'blue-library', 'byeolbit-park', 'byeolbit-station', 'industrial', 'nowhere', null, undefined]) {
    const o = outsideOf(id);
    assert.ok(existsSync(`public/${o.src}`), `${id} → ${o.src}`);
    assert.ok(o.x === null || (o.x > 0 && o.x < 1));
  }
  assert.equal(outsideOf('nowhere').x, null);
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
    assert.ok(put.at + MARK_AHEAD >= from && put.at + MARK_AHEAD < from + 11.5, `${from} → ${put.at}`);
    assert.equal(put.sign.z, put.at + STOP_AHEAD);
    assert.ok(!road.items.some((x) => x.kind === 'tree' && x.x > 0 && x.gone == null && x.z > put.at + 1 && x.z < put.at + 34)); // 건물을 가리는 나무 없음
    dropStop(put, 6);
    assert.equal(walls(road, 'gate').length, 0);
    assert.deepEqual(road.items.filter((x) => x.kind === 'wall').map((x) => x.pic), had);
    assert.equal(put.sign.gone, 6);
  }
  assert.equal(placeStop({ items: [] }, 20, { id: 'x', name: '빈 길' }).at, 20 - MARK_AHEAD);
});
