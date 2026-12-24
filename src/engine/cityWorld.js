// 오픈월드 도시: 떨어져 있는 동네 5곳과 그 사이를 다니는 버스 (순수 데이터·함수)
// 선생님(2026-12-22): '옆집 가는데 버스 타는 건 어색해. 진짜로 버스 타고 찾아가는 느낌' → 동네를 나누고, 다른 동네는 버스로만 감
// - 버스·정류장·걸리는 시간은 출근 연습과 같은 데이터(data/world/routes.js, stops.js)를 씀
// - 동네 그림: public/town/<동네>.webp (1344×756으로 봄). x 오른쪽, z 아래쪽. 화면은 scenes/openWorld/CityWorld.jsx
import { world } from '../data/index.js'; // 선생님이 고친 버스 번호·정류장 이름까지
import { createWalker } from './town.js';

export const CITY_SIZE = { w: 1344, h: 756 };
export const BUS_STOP = 'bus-stop'; // 정류장 자리의 id

/** 일터: x,z = 문 앞, tag = 이름표 자리, npc = 맞아 주는 직원 자리, look = 직원 모습(피부·머리·머리색·옷·안경), stop = 내리는 정류장 */
const place = (id, icon, name, x, tagZ, stop, npcX, look, z = 412) => ({ id, icon, name, x, z, tag: [x, tagZ - 34], stop, npc: npcX ? [npcX, z - 2] : null, look });
const STOP_AT = { x: 1010, z: 516 };

export const DISTRICTS = [
  { id: 'haessal-dong', icon: '🏠', name: '우리 동네', stop: 'home-front', map: [16, 56], places: [
    place('home', '🏠', '우리 집', 125, 226, 'home-front'), // 햇살아파트 = 걷기 지도의 집, 집 앞 정류장 그림과 같은 건물
  ] },
  { id: 'central-market', icon: '🏪', name: '중앙시장', stop: 'central-market', map: [44, 50], places: [
    place('job-center', '🏫', '햇살 취업센터', 145, 250, 'central-market', 207, ['fair', 'bob', 'black', 'beige', 'thin']),
    place('haessal-mart', '🛒', '햇살 마트', 663, 262, 'central-market', 729, ['medium', 'short', 'black', 'green', 'none'], 420),
  ] },
  { id: 'bakery-street', icon: '🥐', name: '베이커리 거리', stop: 'bakery-front', map: [80, 26], places: [
    place('pogeun-laundry', '🧺', '포근 세탁소', 193, 250, 'villa-front', 115, ['light', 'long', 'red', 'sky', 'none']),
    place('sunshine-bakery', '🥐', '햇살 베이커리', 695, 262, 'bakery-front', 629, ['fair', 'pony', 'brown', 'pink', 'none'], 420),
  ] },
  { id: 'byeolbit-dong', icon: '📚', name: '별빛동', stop: 'blue-library', map: [80, 56], places: [
    place('blue-library', '📚', '푸른 도서관', 240, 250, 'blue-library', 304, ['light', 'part', 'black', 'navy', 'round']),
    place('byeolbit-cafe', '☕', '별빛 카페', 660, 256, 'byeolbit-park', 712, ['medium', 'curly', 'lightBrown', 'beige', 'none'], 420),
    place('banjjak-clean', '🧹', '반짝 청소', 1070, 250, 'byeolbit-station', 1136, ['tan', 'pony', 'black', 'gray', 'none']),
  ] },
  { id: 'industrial', icon: '🚚', name: '산업단지', stop: 'industrial', map: [72, 84], places: [
    place('green-logistics', '🚚', '초록 물류', 690, 250, 'industrial', 754, ['tan', 'part', 'darkBrown', 'green', 'none'], 416),
  ] },
];
export const CITY_PLACES = DISTRICTS.flatMap((d) => d.places);
export const districtById = (id) => DISTRICTS.find((d) => d.id === id) ?? null;
export const districtOf = (placeId) => DISTRICTS.find((d) => d.places.some((p) => p.id === placeId)) ?? DISTRICTS[0];
/** 그 동네에서 서 있을 수 있는 곳: 일터 문 앞들 + 버스 정류장 */
export const spotsOf = (district) => [...district.places, { id: BUS_STOP, icon: '🚌', name: '버스 정류장', ...STOP_AT, tag: [1124, 446] }];

// ── 걷기: 다섯 동네 모두 가게 앞 넓은 길 하나 (z 402~538), 정류장 지붕 자리는 막힘 ──
export function cityFree(x, z) {
  if (x < 36 || x > 1308 || z < 404 || z > 538) return false;
  return !(x > 1030 && x < 1190 && z > 476);
}
const walker = createWalker({ bounds: { minX: 36, maxX: 1308, minZ: 404, maxZ: 538 }, cell: 8, isFree: cityFree });
export const { findPath: cityPath, clearLine: cityClear, slide: citySlide } = walker;
/** 사람 앞을 가리는 것 */
export const CITY_FRONT = [{ base: 560, shape: [[1026, 462], [1172, 462], [1174, 512], [1240, 508], [1240, 650], [1026, 650]] }];

export function cityNear(district, pos, radius = 28) {
  let best = null;
  let bd = radius;
  for (const p of spotsOf(district)) {
    const d = Math.hypot(pos.x - p.x, pos.z - p.z);
    if (d <= bd) { bd = d; best = p.id; }
  }
  return best;
}
export const cityHeight = (z) => 146 + ((z - 412) / 126) * 18; // 얼굴이 잘 보이게 크게 (2026-12-24)

// ── 버스 ──
const COMMUTE = ['r200', 'r510', 'r310']; // 회사에 가는 버스만 (함정 버스는 출근 연습에서)
const base = (stopId) => stopId.replace(/-(a|b|terminal)$/, '');
const stopName = (stopId) => world.stops.find((s) => s.id === stopId)?.name ?? '';

/** 한 번에 가는 버스. 없으면 null (중앙시장에서 갈아타야 함). stops = 타는 곳부터 내리는 곳까지, minutes[i] = i → i+1 */
export function rideBetween(fromDistrictId, toDistrictId, toStop = null) {
  const from = districtById(fromDistrictId);
  const to = districtById(toDistrictId);
  if (!from || !to || from === to) return null;
  let best = null;
  for (const route of world.routes.filter((r) => COMMUTE.includes(r.id))) for (const dir of Object.values(route.directions)) {
    const a = dir.stopIds.findIndex((s) => base(s) === from.stop);
    const b = dir.stopIds.findIndex((s) => base(s) === (toStop ?? to.stop));
    if (a < 0 || b <= a) continue;
    const minutes = dir.segmentMinutes.slice(a, b);
    const total = minutes.reduce((x, y) => x + y, 0);
    if (!best || total < best.total) best = { from: from.id, to: to.id, routeId: route.id, number: route.number, announce: route.announce, headsign: dir.headsign, stops: dir.stopIds.slice(a, b + 1).map((s) => ({ id: s, name: stopName(s) })), minutes, total };
  }
  return best;
}

/** 정류장에서 고를 수 있는 곳. 오늘 갈 곳이 있는 동네는 그 일터 정류장에서 내림. targetHere: 고르면 되는 곳(갈아타야 하면 중앙시장) */
export function rideOptions(fromDistrictId, targetPlaceId = null) {
  const target = targetPlaceId ? districtOf(targetPlaceId) : null;
  const list = DISTRICTS.filter((d) => d.id !== fromDistrictId).map((d) => {
    const stop = target?.id === d.id ? d.places.find((p) => p.id === targetPlaceId).stop : null;
    const ride = rideBetween(fromDistrictId, d.id, stop);
    return ride && { district: d, ride };
  }).filter(Boolean);
  if (!target || target.id === fromDistrictId) return list.map((o) => ({ ...o, isTarget: false, transfer: false }));
  const direct = list.some((o) => o.district.id === target.id);
  return list.map((o) => ({ ...o, isTarget: o.district.id === (direct ? target.id : 'central-market'), transfer: !direct && o.district.id === 'central-market' }));
}

/** 정류장 사이를 달리는 시간(초): 먼 곳은 더 오래 */
export const rideSeconds = (minutes) => Math.min(7, 2.6 + minutes * 0.35);
