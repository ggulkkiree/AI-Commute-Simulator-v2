// 코드를 나누어 받는 것이 어긋나지 않게 (2026-12-24)
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { MAPS, blockedEdgeFor, isRelocated, walkMapOf } from '../../src/scenes/walk/runMap.js';
import { WALK_MAPS } from '../../src/data/world/maps/ids.js';
import { haessalDongRelocated } from '../../src/data/world/maps/haessalDongRelocated.js';
import { world } from '../../src/data/index.js';
import { applyCustom } from '../../src/engine/customData.js';

const files = (dir, ok) => readdirSync(dir, { withFileTypes: true }).flatMap((x) => (x.isDirectory() ? files(path.posix.join(dir, x.name), ok) : ok.test(x.name) ? [path.posix.join(dir, x.name)] : []));
const importsOf = (f) => [...readFileSync(f, 'utf8').matchAll(/^(?:import|export)\s+(?:[^'"]*?from\s+)?['"](\.[^'"]+)['"]/gm)].map((m) => path.posix.normalize(path.posix.join(path.posix.dirname(f), m[1])));

test('CSS 파일은 모두 styles/all.js에 있음 (나눠 받아도 앞뒤 차례가 같게)', () => {
  const listed = importsOf('src/styles/all.js');
  assert.deepEqual([...listed].sort(), files('src', /\.css$/).sort());
  assert.deepEqual(listed.slice(-2), ['src/styles/tokens.css', 'src/styles/base.css']);
});

test('첫 화면은 장면·오픈월드·선생님 설정의 코드를 끌고 오지 않음', () => {
  const seen = new Set();
  const visit = (f) => { if (seen.has(f) || !/\.jsx?$/.test(f)) return; seen.add(f); importsOf(f).forEach(visit); };
  visit('src/main.jsx');
  const heavy = ['src/scenes/PlayScene.jsx', 'src/scenes/walk/WalkScene.jsx', 'src/scenes/busStop/BusStopScene.jsx', 'src/scenes/openWorld/WorldScreens.jsx', 'src/scenes/openWorld/OpenWorldHub.jsx', 'src/teacher/Settings.jsx', 'src/engine/scoring.js', 'src/engine/homeE1.js', 'src/engine/homeE2.js', 'src/engine/workplace.js'];
  assert.deepEqual(heavy.filter((f) => seen.has(f)), []);
  assert.ok(seen.has('src/App.jsx') && seen.has('src/scenes/start/StartScreen.jsx'));
});

test('걷기 지도: id 목록이 진짜 지도와 같고, 판마다 맞는 지도를 줌', () => {
  assert.deepEqual([...WALK_MAPS].sort(), Object.keys(MAPS).sort());
  const company = world.companies.find((c) => c.id === 'sunshine-bakery');
  const home = { scene: 'walk', params: { from: 'home' } };
  const alight = { scene: 'walk', params: { from: 'alight' } };
  assert.equal(walkMapOf(world, { company, step: home }).id, 'haessal-dong');
  assert.equal(walkMapOf(world, { company, step: { scene: 'walk', params: { map: 'haessal-dong-tutorial' } } }).id, 'haessal-dong-tutorial');
  assert.equal(walkMapOf(world, { company, step: alight }).id, 'bakery-street');
  const relocation = { fromStopId: 'home-front-a', toStopId: 'community-center-a' };
  assert.equal(walkMapOf(world, { company, step: home, relocation }), haessalDongRelocated);
  assert.ok(isRelocated(walkMapOf(world, { company, step: home, relocation })));
  assert.equal(walkMapOf(world, { company, step: alight, relocation }).id, 'bakery-street');
  const renamed = walkMapOf(world, { company: { ...company, name: '우리 빵집' }, step: alight });
  assert.deepEqual(renamed.buildings.filter((b) => b.company).map((b) => b.name), ['우리 빵집']);
  assert.equal(renamed.nodes.find((n) => n.id === 'bakeryGate').hint, '오른쪽 골목으로 들어가면 우리 빵집이에요.');
  assert.equal(renamed.nodes.find((n) => n.id === renamed.places.company).label, '우리 빵집');
});

test('선생님이 정류장 이름을 바꾸면 지도의 큰길 화살표도 같은 이름, 안 바꾸면 지도를 새로 만들지 않음', () => {
  const company = world.companies.find((c) => c.id === 'sunshine-bakery');
  const home = { scene: 'walk', params: { from: 'home' } };
  for (const step of [home, { scene: 'walk', params: { map: 'haessal-dong-tutorial' } }, { scene: 'walk', params: { from: 'alight' } }]) assert.ok(Object.values(MAPS).includes(walkMapOf(world, { company, step })));
  const mine = applyCustom(world, { stops: { 'central-market-a': { name: '객사' }, 'central-market-b': { name: '객사' }, 'home-front-b': { toward: '전주역 방면' } } });
  const arrows = (args) => { const r = walkMapOf(mine, { company, ...args }).roads.find((x) => x.towardEast); return [r.towardWest, r.towardEast]; };
  assert.deepEqual(arrows({ step: home }), ['전주역 방면', '객사 방면']);
  assert.deepEqual(arrows({ step: home, relocation: { fromStopId: 'home-front-a', toStopId: 'community-center-a' } }), ['전주역 방면', '객사 방면']);
  assert.deepEqual(arrows({ step: { scene: 'walk', params: { from: 'alight' } } }), ['객사 방면', '햇살마을 방면']);
  const moved = applyCustom(world, { stops: { 'bakery-front-a': { name: '한옥마을' }, 'bakery-front-b': { name: '한옥마을' } } });
  assert.equal(walkMapOf(moved, { company, step: { scene: 'walk', params: { from: 'alight' } } }).name, '한옥마을');
});

test('공사 사건은 그 동네 지도의 길만 막음', () => {
  const incident = world.incidents.find((x) => x.effects?.some((f) => f.type === 'blockPath'));
  const fx = incident.effects.find((f) => f.type === 'blockPath');
  assert.equal(blockedEdgeFor(world, [incident.id], MAPS[fx.mapId]), fx.segmentId);
  assert.equal(blockedEdgeFor(world, [], MAPS[fx.mapId]), null);
  assert.equal(blockedEdgeFor(world, undefined, MAPS['bakery-street']), null);
});
