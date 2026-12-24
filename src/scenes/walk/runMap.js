import { haessalDong } from '../../data/world/maps/haessalDong.js';
import { haessalDongTutorial } from '../../data/world/maps/haessalDongTutorial.js';
import { haessalDongTraffic } from '../../data/world/maps/haessalDongTraffic.js';
import { haessalDongRelocated, relocatedMap } from '../../data/world/maps/haessalDongRelocated.js';
import { bakeryStreet } from '../../data/world/maps/bakeryStreet.js';
import { libraryStreet } from '../../data/world/maps/libraryStreet.js';
import { josa } from '../../engine/korean.js';

export const MAPS = Object.fromEntries([haessalDong, haessalDongTutorial, haessalDongTraffic, bakeryStreet, libraryStreet].map((m) => [m.id, m]));

/** 정류장이 옮겨진 판의 지도인가 (임시 정류장 이름을 바꾼 것도) */
export const isRelocated = (map) => map.id === haessalDongRelocated.id;

/** 선생님이 바꾼 이름(M9 편집)을 지도에도: 큰길 화살표의 방면(정류장 표지판과 같은 말), 회사 동네의 이름·간판·길 안내. 바꾼 것이 없으면 같은 지도 그대로 */
function withNames(world, map, company = null) {
  const stopOf = (id) => world.stops.find((s) => s.id === id);
  const main = map.roads.find((r) => r.towardWest || r.towardEast);
  const toward = {}; // 우측 통행: 큰길 아래쪽 정류장의 버스는 오른쪽으로, 위쪽은 왼쪽으로 감
  for (const [id, nodeId] of Object.entries({ ...map.places.closedStops, ...map.places.stops })) {
    const side = map.nodes.find((n) => n.id === nodeId).y > main.y ? 'towardEast' : 'towardWest';
    if (stopOf(id)?.toward) toward[side] = stopOf(id).toward;
  }
  const turned = Object.entries(toward).some(([side, text]) => main[side] !== text);
  const old = company ? map.buildings.find((b) => b.company && b.name !== company.name)?.name : null;
  const name = (company && stopOf(company.alightStopId)?.name) || map.name; // 회사 동네 지도의 이름 = 내리는 정류장
  if (!turned && !old && name === map.name) return map;
  const say = (hint) => hint.replace(new RegExp(`${old}(이에요|예요)`), josa(company.name, '이에요/예요'));
  return {
    ...map,
    name,
    ...(turned ? { roads: map.roads.map((r) => (r === main ? { ...r, ...toward } : r)) } : {}),
    ...(old ? {
      buildings: map.buildings.map((b) => (b.company ? { ...b, name: company.name } : b)),
      nodes: map.nodes.map((n) => (n.id === map.places.company ? { ...n, label: company.name } : n.hint?.includes(old) ? { ...n, hint: say(n.hint) } : n)),
    } : {}),
  };
}

/** 걷기 장면의 지도: 집→정류장은 햇살동(또는 단계가 정한 지도), 내린 정류장→회사(E6)는 회사 정류장의 동네 지도 */
export function walkMapOf(world, { company, step, relocation }) {
  const toCompany = step?.scene === 'walk' && step?.params?.from === 'alight';
  if (!toCompany && relocation && !step?.params?.map) return withNames(world, relocatedMap(world.stops.find((s) => s.id === relocation.toStopId)?.name));
  const map = (toCompany ? MAPS[world.stops.find((s) => s.id === company?.alightStopId)?.map?.mapId] : MAPS[step?.params?.map]) ?? haessalDong;
  return withNames(world, map, toCompany ? company : null);
}

/** 정류장 장면의 동네: 그 정류장이 있는 지도 (방금 걸어온 지도가 먼저). 지도가 없는 정류장이면 null */
export function stopMapOf(world, stopId, near = null) {
  if (near?.places.stops[stopId]) return near;
  const map = MAPS[world.stops.find((s) => s.id === stopId)?.map?.mapId];
  return map?.places.stops[stopId] ? withNames(world, map) : null;
}

/** 공사 사건이 이 지도(또는 같은 동네 변형 지도)의 길을 막는가 (M8) → 막힌 길 id | null */
export function blockedEdgeFor(world, incidents, map) {
  for (const id of incidents ?? []) {
    const fx = world.incidents.find((x) => x.id === id)?.effects?.find((f) => f.type === 'blockPath');
    if (fx && (fx.mapId === map.id || fx.mapId === map.variantOf) && map.edges.some((e) => e.id === fx.segmentId)) return fx.segmentId;
  }
  return null;
}
