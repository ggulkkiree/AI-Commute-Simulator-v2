import { haessalDong } from '../../data/world/maps/haessalDong.js';
import { haessalDongTutorial } from '../../data/world/maps/haessalDongTutorial.js';
import { haessalDongTraffic } from '../../data/world/maps/haessalDongTraffic.js';
import { haessalDongRelocated, relocatedMap } from '../../data/world/maps/haessalDongRelocated.js';
import { bakeryStreet } from '../../data/world/maps/bakeryStreet.js';
import { libraryStreet } from '../../data/world/maps/libraryStreet.js';

export const MAPS = Object.fromEntries([haessalDong, haessalDongTutorial, haessalDongTraffic, bakeryStreet, libraryStreet].map((m) => [m.id, m]));

/** 정류장이 옮겨진 판의 지도인가 (임시 정류장 이름을 바꾼 것도) */
export const isRelocated = (map) => map.id === haessalDongRelocated.id;

/**
 * 걷기 장면의 지도: 집→정류장은 햇살동(또는 단계가 정한 지도), 내린 정류장→회사(E6)는 회사 정류장의 동네 지도
 * 선생님이 바꾼 이름(M9 편집)은 지도 위 간판·안내문에도: 회사 이름, 임시 정류장 이름
 */
export function walkMapOf(world, { company, step, relocation }) {
  const toCompany = step?.scene === 'walk' && step?.params?.from === 'alight';
  if (!toCompany && relocation && !step?.params?.map) return relocatedMap(world.stops.find((s) => s.id === relocation.toStopId)?.name);
  const map = (toCompany ? MAPS[world.stops.find((s) => s.id === company?.alightStopId)?.map?.mapId] : MAPS[step?.params?.map]) ?? haessalDong;
  if (!toCompany || !company || !map.buildings?.some((b) => b.company && b.name !== company.name)) return map;
  return { ...map, buildings: map.buildings.map((b) => (b.company ? { ...b, name: company.name } : b)) };
}

/** 공사 사건이 이 지도(또는 같은 동네 변형 지도)의 길을 막는가 (M8) → 막힌 길 id | null */
export function blockedEdgeFor(world, incidents, map) {
  for (const id of incidents ?? []) {
    const fx = world.incidents.find((x) => x.id === id)?.effects?.find((f) => f.type === 'blockPath');
    if (fx && (fx.mapId === map.id || fx.mapId === map.variantOf) && map.edges.some((e) => e.id === fx.segmentId)) return fx.segmentId;
  }
  return null;
}
