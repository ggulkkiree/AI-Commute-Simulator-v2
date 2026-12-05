// 지도 그래프 기본 계산 (M4) — 순수 함수
// 길 그래프의 거리·최단 경로·연결성·막힌 길 검사. 이동(투영)·신호는 walk.js

export function buildGraph(map, { blocked = [] } = {}) {
  const node = new Map(map.nodes.map((n) => [n.id, n]));
  const edge = new Map(map.edges.map((e) => [e.id, e]));
  const adj = new Map(map.nodes.map((n) => [n.id, []]));
  const blockedSet = new Set(blocked);
  for (const e of map.edges) {
    if (blockedSet.has(e.id)) continue;
    if (!node.has(e.a) || !node.has(e.b)) continue; // 깨진 길은 그래프에서 뺌 (validateMap이 따로 오류로 알림)
    adj.get(e.a)?.push({ edgeId: e.id, to: e.b });
    adj.get(e.b)?.push({ edgeId: e.id, to: e.a });
  }
  return { map, node, edge, adj, blocked: blockedSet };
}

export const dist = (p, q) => Math.hypot(p.x - q.x, p.y - q.y);

/** edge 길이 (지도 단위) */
export function edgeLength(g, edgeId) {
  const e = g.edge.get(edgeId);
  return dist(g.node.get(e.a), g.node.get(e.b));
}

/** 최단 경로 (다익스트라). 없으면 null. { nodes: [...], length } */
export function shortestPath(g, from, to) {
  const d = new Map([[from, 0]]);
  const prev = new Map();
  const todo = new Set(g.map.nodes.map((n) => n.id));
  while (todo.size) {
    let u = null;
    for (const n of todo) if (d.has(n) && (u === null || d.get(n) < d.get(u))) u = n;
    if (u === null) break;
    todo.delete(u);
    if (u === to) break;
    for (const { edgeId, to: v } of g.adj.get(u) ?? []) {
      const nd = d.get(u) + edgeLength(g, edgeId);
      if (!d.has(v) || nd < d.get(v)) { d.set(v, nd); prev.set(v, u); }
    }
  }
  if (!d.has(to)) return null;
  const nodes = [to];
  while (nodes[0] !== from) nodes.unshift(prev.get(nodes[0]));
  return { nodes, length: d.get(to) };
}

/** 지도 단위 → 분 환산 계수: 기준 경로 완주 = calibration.minutes */
export function minutesPerUnit(map) {
  const g = buildGraph(map);
  const p = shortestPath(g, map.calibration.from, map.calibration.to);
  if (!p) throw new Error(`지도 '${map.id}': 기준 경로가 이어지지 않음`);
  return map.calibration.minutes / p.length;
}

/** 지도 무결성 검사 (테스트·편집기용). 오류 문장 배열 */
export function validateMap(map, { stops = [] } = {}) {
  const errors = [];
  const err = (m) => errors.push(`지도 '${map.id}': ${m}`);
  const ids = new Set();
  for (const n of map.nodes) { if (ids.has(n.id)) err(`노드 id 중복 ${n.id}`); ids.add(n.id); }
  const sigIds = new Set((map.signals ?? []).map((s) => s.id));
  const edgeIds = new Set();
  for (const e of map.edges) {
    if (edgeIds.has(e.id)) err(`길 id 중복 ${e.id}`);
    edgeIds.add(e.id);
    if (!ids.has(e.a) || !ids.has(e.b)) err(`길 '${e.id}'의 노드 없음`);
    if (!['sidewalk', 'crosswalk', 'alley'].includes(e.kind)) err(`길 '${e.id}' 종류 '${e.kind}' 모름`);
    if (e.kind === 'crosswalk' && e.signalId !== null && !sigIds.has(e.signalId)) err(`횡단보도 '${e.id}'의 신호 '${e.signalId}' 없음`);
  }
  for (const s of map.signals ?? []) {
    const c = s.cycle;
    if (!(c?.green > 0 && c?.flash >= 0 && c?.red > 0)) err(`신호 '${s.id}' 주기 오류`);
  }
  // 모든 노드가 이어져 있어야 함
  const g = buildGraph(map);
  const seen = new Set([map.nodes[0].id]);
  const stack = [map.nodes[0].id];
  while (stack.length) for (const { to } of g.adj.get(stack.pop()) ?? []) if (!seen.has(to)) { seen.add(to); stack.push(to); }
  const unreached = map.nodes.filter((n) => !seen.has(n.id));
  if (unreached.length) err(`이어지지 않은 노드: ${unreached.map((n) => n.id).join(', ')}`);
  // 장소
  // 집 지도는 home, 회사 동네 지도(E6)는 start(내린 정류장)·company(회사 입구)
  if (map.places?.start || map.places?.company) {
    if (!ids.has(map.places.start)) err('출발(내린 정류장) 노드 없음');
    if (!ids.has(map.places.company)) err('회사 입구 노드 없음');
  } else if (!ids.has(map.places?.home)) err('집 노드 없음');
  const stopById = new Map(stops.map((s) => [s.id, s]));
  for (const [stopId, nodeId] of Object.entries(map.places?.stops ?? {})) {
    if (!ids.has(nodeId)) err(`정류장 '${stopId}'의 노드 '${nodeId}' 없음`);
    const s = stopById.get(stopId);
    if (stops.length && !s) err(`정류장 '${stopId}'이 정류장 데이터에 없음`);
    if (s && s.map?.mapId !== (map.variantOf ?? map.id)) err(`정류장 '${stopId}'의 지도 연결(map.mapId)이 '${map.id}'가 아님`);
  }
  // 기준 경로
  if (!ids.has(map.calibration?.from) || !ids.has(map.calibration?.to) || !(map.calibration?.minutes > 0)) err('기준 경로(calibration) 오류');
  else if (!shortestPath(g, map.calibration.from, map.calibration.to)) err('기준 경로가 이어지지 않음');
  return errors;
}
