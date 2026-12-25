// 버스 안에서 보는 창밖 거리 (순수 데이터·계산). 그리는 곳: scenes/busRide/BusCabin.jsx
// - 길이는 m. pos = 버스가 온 거리, z = 앞쪽 거리(pos에서 잰 것이 아니라 길 위의 자리), x = 옆(오른쪽 +)
// - 건물은 길을 따라 선 벽(길에서 본 앞모습 그림 한 장), 건물 사이는 낮은 돌담, 나무는 늘 나를 보는 그림
// - 길과 건물의 크기는 realSize.js. 버스는 4차로 길의 연석 쪽 차로 한가운데로 달림 (2026-12-25)
import { FRONT, roadOf, WALK } from './realSize.js';

export const CAM = { w: 1672, h: 941, vx: 875, vy: 370, f: 900, eye: 1.95 }; // 버스 안 그림의 소실점에 맞춤. eye = 버스 바닥(.38)에 선 눈
// 오른쪽 창가에 앉아서 보는 눈 (2026-12-24, bus-seat.webp): side = 눈이 버스 가운데에서 오른쪽으로 비켜난 거리. 뒷바퀴 위의 높은 자리라 서 있을 때와 비슷한 높이
export const SEAT_CAM = { w: 1672, h: 941, vx: 728, vy: 294, f: 950, eye: 1.9, side: 0.95 };
export const project = (x, y, z, cam = CAM) => [cam.vx + (cam.f * (x - (cam.side ?? 0))) / z, cam.vy + (cam.f * (cam.eye - y)) / z];

const SECTION = roadOf(4); const MID = -SECTION.lanes.at(-1).at; // 길 가운데 (버스 = 0)
/** 버스에서 본 길의 단면 [왼쪽, 오른쪽]: 연석, 인도 끝, 선들, 맞은편 차로의 가운데 */
export const ROAD = {
  curb: [MID - SECTION.half, MID + SECTION.half], walk: [MID - SECTION.half - WALK, MID + SECTION.half + WALK],
  center: SECTION.center.map((x) => MID + x), dashes: SECTION.dashes.map((x) => MID + x), edges: SECTION.edges.map((x) => MID + x), oncoming: SECTION.lanes.filter((l) => l.dir < 0).map((l) => MID + l.at),
};
export const ROW = { right: 14, left: -17 }; // 건물이 선 자리
export const STOP_AHEAD = 7; // 버스가 서면 정류장 표지판은 이만큼 앞(오른쪽 큰 창에 보임)
export const MARK_AHEAD = 15.5; // 그때 큰 창에 꽉 차게 보이는 건물 자리
export const SEE = 130; // 보이는 거리

/** 정류장을 알아보는 그림: 글을 못 읽어도 '내릴 곳'과 '이번 정류장', 창밖의 건물을 짝 맞출 수 있게 (2026-12-24) */
const MARKS = [[/^home-front/, 'apartment'], [/^central-market/, 'gate'], [/^village/, 'village'], [/^villa/, 'villa'], [/^bakery/, 'bakery'], [/^blue-library/, 'library'], [/^byeolbit-park/, 'park'], [/^byeolbit-station/, 'station'], [/^byeolbit/, 'cafe'], [/^haessal-park/, 'pavilion'], [/^metro/, 'public'], [/^industrial/, 'factory'], [/^pharmacy/, 'pharmacy'], [/^community/, 'community'], [/^city/, 'cityhall']];
export const markOf = (stopId = '') => MARKS.find(([re]) => re.test(stopId ?? ''))?.[1] ?? 'shop';

// 정류장 둘레 풍경: 알아보는 그림은 그 정류장에만 나오게, 여기에는 어디에나 있는 건물만 (전주 풍경, 2026-12-23)
const HOME = ['hanok', 'store', 'church', 'shop'];
const MARKET = ['market', 'shop', 'bank', 'hanok', 'market'];
const HANOK = ['church', 'hanok', 'laundry', 'hanok'];
const BAKERY = ['hanok', 'church', 'hanok', 'store'];
const LAKE = ['hanok', 'store', 'church', 'hanok'];
const WORKS = ['fringe', 'fringe', 'factory', 'fringe'];
export const TOWN = ['store', 'bank', 'hanok', 'shop', 'laundry'];
export const FIELD = ['fringe', 'hanok', null, 'fringe', null]; // null = 빈 들판
function around(stopId) {
  if (/^home-front/.test(stopId)) return HOME;
  if (/^central-market/.test(stopId)) return MARKET;
  if (/^bakery/.test(stopId)) return BAKERY;
  if (/^(villa|village)/.test(stopId)) return HANOK;
  if (/^(byeolbit|blue)/.test(stopId)) return LAKE;
  if (/^industrial/.test(stopId)) return WORKS;
  return TOWN;
}
/** 그 정류장 둘레의 흔한 건물들 (알아보는 건물은 markOf: 정류장마다 한 번만 세움) */
export const wayOf = (stopId = '') => around(stopId ?? '');
/** 창밖에 나올 수 있는 그림 모두 (public/town/front). 버스가 떠나기 전에 미리 받아 둠 */
export const FRONTS = [...new Set([...MARKS.map(([, name]) => name), 'shop', 'tree', ...[HOME, MARKET, HANOK, BAKERY, LAKE, WORKS, TOWN, FIELD].flat().filter(Boolean)])];

const WIDE = 10; // 나무숲·빈 들판의 폭
const GAP = 1.4; // 건물 사이
const widthOf = (pic) => FRONT[pic] ?? WIDE;
const isBuilt = (pic) => Boolean(pic) && pic !== 'fringe';

export const createRoad = (from = 0) => ({ items: [], right: from + 3, left: from + 1, tree: from + 9, n: { right: 0, left: 2 }, end: { right: null, left: null } });

/** 길을 z까지 이어 붙임. list = 그 구간의 건물 그림들. mark = 오른쪽에 먼저 한 번 세울 알아보는 건물. stop = z를 넘는 건물은 세우지 않음 (그 자리에 다른 것이 섬) */
export function extendRoad(road, z, list, { mark = null, stop = false } = {}) {
  for (const side of ['right', 'left']) {
    while (road[side] < z) {
      const one = side === 'right' ? mark : null; const turn = list.map((_, i) => list[(road.n[side] + i) % list.length]);
      const i = one || !stop ? 0 : turn.findIndex((p) => road[side] + widthOf(p) <= z); if (i < 0) break;
      const pic = one ?? turn[i]; const w = widthOf(pic);
      if (one) mark = null; else road.n[side] += i + 1;
      const from = road.end[side]; // 앞 건물이 끝난 자리부터 이 건물까지 돌담 (빈 들판 옆에는 없음)
      if (isBuilt(pic) && from != null && road[side] - from > .3) road.items.push({ kind: 'fence', x: ROW[side], z: from, w: road[side] - from });
      if (pic) road.items.push({ kind: 'wall', x: ROW[side], z: road[side], w, pic });
      road.end[side] = isBuilt(pic) ? road[side] + w : null;
      road[side] += w + GAP;
    }
  }
  while (road.tree < z) {
    road.items.push({ kind: 'tree', x: ROAD.walk[1] + 1.4, z: road.tree, h: 5.8 }, { kind: 'tree', x: ROAD.curb[0] - .9, z: road.tree + 6, h: 6.2 });
    road.tree += 19;
  }
  return road;
}
/** 서 있는 건물 하나를 다른 건물로 바꿈: 새 건물이 더 넓으면 겹치는 이웃을 비우고, 담으로 다시 이음. @returns 되돌리기(초) */
function swap(road, slot, pic, sec) {
  const was = { pic: slot.pic, w: slot.w }; const w = widthOf(pic); const end = slot.z + w;
  const beyond = road.items.filter((it) => (it.kind === 'wall' || it.kind === 'fence') && it.x > 0 && it.gone == null && it.z > slot.z + 1).sort((a, b) => a.z - b.z);
  const next = beyond.find((it) => it.kind === 'wall' && it.z >= end + .3); const covered = beyond.filter((it) => !next || it.z < next.z);
  const fence = next && isBuilt(pic) && isBuilt(next.pic) ? { kind: 'fence', x: slot.x, z: end, w: next.z - end, born: sec } : null; if (fence) road.items.push(fence);
  if (!next) { road.right = Math.max(road.right, end + GAP); road.end.right = isBuilt(pic) ? end : null; }
  Object.assign(slot, { was: was.pic, wasW: was.w, pic, w, born: sec }); for (const it of covered) it.gone = sec ?? 0;
  return (back) => { Object.assign(slot, { was: pic, wasW: w, ...was, born: back }); for (const it of covered) { it.gone = null; it.born = back; } if (fence) fence.gone = back; };
}

/** 정류장: 표지판 + 지붕. 앞쪽 나무는 비워 이름과 건물이 보이게. born = 달리는 중에 놓는 시각(초): 스르륵 나타나고 나무는 스르륵 사라짐 */
export function addStop(road, at, name, goal = false, born = null) {
  const hides = (it) => it.kind === 'tree' && it.x > 0 && it.z >= at + 1 && it.z <= at + 34;
  if (born == null) road.items = road.items.filter((it) => !hides(it));
  else for (const it of road.items) if (hides(it)) it.gone ??= born;
  road.items.push({ kind: 'stop', x: 5.1, z: at + STOP_AHEAD, name, goal, born });
  return road;
}
/** 정류장에 서 있는 버스의 길: 그 정류장을 알아보는 건물이 큰 창에, 그 너머는 그 동네 */
export function roadAt(stopId, name = '') {
  const road = extendRoad(createRoad(), MARK_AHEAD, wayOf(stopId), { stop: true });
  road.right = MARK_AHEAD;
  return addStop(extendRoad(road, SEE, wayOf(stopId), { mark: markOf(stopId) }), 0, name);
}
/** 달리는 길에 정류장을 놓음: from 너머 첫 건물 자리가 그 정류장을 알아보는 건물이 되고, 그 앞에 표지판. at = 버스가 설 자리 */
export function placeStop(road, from, { id, name, goal = false }, born = null) {
  const slot = road.items.filter((it) => it.kind === 'wall' && it.x > 0 && it.z >= from).sort((a, b) => a.z - b.z)[0] ?? null;
  const undo = slot && swap(road, slot, markOf(id), born);
  const at = (slot?.z ?? from) - MARK_AHEAD;
  addStop(road, at, name, goal, born);
  return { at, undo, sign: road.items.at(-1) };
}
/** 놓았던 정류장을 도로 거둠 (그냥 지나가려다 벨을 눌러 조금 더 가서 설 때) */
export function dropStop({ undo, sign }, sec) {
  undo?.(sec);
  sign.gone = sec;
}
/** 지나간 것 버리기 (끝없이 달리는 연습 버스용) */
export function trimRoad(road, pos) { road.items = road.items.filter((it) => it.z + (it.w ?? it.len ?? 8) > pos); return road; }

/** 정해진 정류장들을 지나는 길 전체 (오픈월드). at[i] = i번째 정류장에 섰을 때의 pos */
export function buildTrack(stops, lengths, isCountry = () => false) {
  const road = createRoad();
  const at = [0];
  lengths.forEach((len, i) => at.push(at[i] + len));
  const alignTo = (z) => { road.right = Math.max(road.right, z); };
  extendRoad(road, MARK_AHEAD, wayOf(stops[0].id), { stop: true });
  stops.forEach((s, i) => {
    const here = wayOf(s.id);
    const mark = markOf(s.id);
    alignTo(at[i] + MARK_AHEAD);
    const next = at[i + 1];
    if (next === undefined) { extendRoad(road, at[i] + SEE, here, { mark }); return; }
    const len = next - at[i];
    const half = Math.min(len * .4, 34);
    extendRoad(road, at[i] + MARK_AHEAD + half, here, { mark });
    extendRoad(road, next + MARK_AHEAD - half, isCountry(i) ? FIELD : TOWN);
    extendRoad(road, next + MARK_AHEAD, wayOf(stops[i + 1].id), { stop: true }); // 알아보는 건물은 정류장에 섰을 때
  });
  stops.forEach((s, i) => {
    addStop(road, at[i], s.name, i === stops.length - 1);
    if (i < stops.length - 1 && isCountry(i)) { // 멀리 가는 길은 다리로 강을 건넘
      const z = Math.max(at[i] + (at[i + 1] - at[i]) * .5 + 6, at[i] + MARK_AHEAD + widthOf(markOf(s.id)) + 3); // 알아보는 건물을 지나서
      const len = Math.min(22, at[i + 1] - 4 - z); // 다음 정류장에는 닿지 않게
      road.items = road.items.filter((it) => it.z > z + len || it.z + (it.w ?? 0) < z);
      road.items.push({ kind: 'river', x: 0, z, len });
    }
  });
  return { at, items: road.items };
}

/** 지금 보이는 것만, 먼 것부터 */
export const visible = (items, pos) => items.filter((it) => it.z - pos < SEE && it.z + (it.w ?? it.len ?? 8) - pos > 2).sort((a, b) => b.z - a.z);

/** 달리는 빠르기 (연습 버스): 원하는 빠르기로 부드럽게. 서는 중이면 정해진 시간에 0 */
export const CRUISE = 11;
export function nextSpeed(v, { stopping, moving, dt, stopSec = 1.8 }) {
  if (stopping) return Math.max(0, v - (CRUISE / stopSec) * dt);
  if (!moving) return Math.max(0, v - CRUISE * dt);
  return Math.min(CRUISE, v + 5 * dt);
}
/** 지금 빠르기에서 stopSec 규칙으로 설 때까지 더 가는 거리 */
export const stopDistance = (v, stopSec = 1.8) => (v * v * stopSec) / (2 * CRUISE);
const STEP = 1 / 60;
/** 버스를 dt초만큼 몲. halt = 설 자리(m, 없으면 계속 달림). 한 번에 많이 지나가는 느린 컴퓨터에서도 같은 자리에 서게 잘게 나눔 */
export function drive(bus, dt, stopSec) {
  for (let rest = dt; rest > 1e-6; rest -= STEP) {
    const h = Math.min(STEP, rest);
    if (bus.halt != null && bus.halt - bus.pos <= stopDistance(bus.v, stopSec)) bus.brake = true;
    const v0 = bus.v;
    bus.v = nextSpeed(v0, { stopping: bus.brake, moving: true, dt: h, stopSec });
    bus.pos += ((v0 + bus.v) / 2) * h;
  }
  return bus;
}

/** 정류장에 서서 본 그림: 3D 동네가 있는 정류장은 그 자리를 찍어 둔 것 (scripts/scenes/stop-views.html), 없으면 그린 거리 */
const STOP_VIEWS = { 'home-front-a': 'stop-home', 'community-center-a': 'stop-temp', 'bakery-front-b': 'stop-bakery', 'blue-library-b': 'stop-library', 'home-front-b': 'stop-home-b', 'bakery-front-a': 'stop-bakery-a', 'blue-library-a': 'stop-library-a' };
export const stopPicture = (stopId) => '/images/scenes/v4/' + (STOP_VIEWS[stopId] ?? 'stop-empty') + '.webp';

/** 그 정류장에서 버스 뒷문과 창문으로 보이는 밖을 찍어 둔 그림 (scripts/scenes/stop-views.html, 3D는 street3d/outside.js) */
export const outPicture = (stopId) => `images/scenes/v4/out-${markOf(stopId)}.webp`;

/** 그 정류장이 있는 동네 그림과 그 앞에 설 가게 자리(그림 속 x). 모르는 곳은 빈 정류장 거리 */
const OUTSIDE = {
  'home-front': ['haessal-dong', 125], 'central-market': ['central-market', 663], 'villa-front': ['bakery-street', 193], 'bakery-front': ['bakery-street', 695],
  'blue-library': ['byeolbit-dong', 240], 'byeolbit-park': ['byeolbit-dong', 660], 'byeolbit-station': ['byeolbit-dong', 1070], industrial: ['industrial', 690],
};
export function outsideOf(stopId = '') {
  const spot = OUTSIDE[(stopId ?? '').replace(/-(a|b|terminal)$/, '')];
  return spot ? { src: `town/${spot[0]}.webp`, x: spot[1] / 1344 } : { src: 'images/scenes/v4/stop-empty.webp', x: null };
}
/** 버스에서 내려 서 있는 곳의 그림 (CutScene의 bg): 이어서 걸을 3D 동네의 그 정류장, 없으면 동네 그림 */
export function arrivedAt(stopId) {
  if (STOP_VIEWS[stopId]) return { bg: stopPicture(stopId) };
  const { src, x } = outsideOf(stopId);
  return { bg: `/${src}`, bgPosition: `${Math.round((x ?? .5) * 100)}% 60%` };
}
