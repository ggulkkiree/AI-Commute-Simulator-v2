// 지도 걷기 이동 (M4 계획·검토 반영) — 순수 함수
// 위치(pos):
//   { node: 'id' }                              노드 위에 서 있음
//   { edgeId, from: 'a', to: 'b', d }           길 위, from에서 d만큼 떨어짐(지도 단위)
// 원칙 (Antigravity 검토):
//   - 길 중간에서는 그 길 위에서만 움직이고, 노드에 닿았을 때만 손가락 방향과 가장 맞는 다음 길로 갈아탐
//     → 차도 건너뛰기·순간이동 방지
//   - 이동 상한은 거리 단위, 노드를 지나 남은 거리는 다음 길로 이월
//   - 교차점 떨림 방지: 방금 지나온 길로 바로 되돌아가려면 더 확실한 방향이 필요(히스테리시스)
//   - 횡단보도 '진입'은 canEnter(edge)로 막을 수 있지만, 이미 건너는 중이면 막지 않는다
import { dist } from './mapGraph.js';

export const ANGLE_LIMIT = Math.PI * 0.45; // 손가락 방향과 길 방향 차이가 이보다 크면 그 길로 안 감 (예각만: 둔각이면 투영이 0이라 걸림 — M4 결과 검토)
const MIN_PULL = 6;                         // 손가락이 이만큼은 떨어져야 움직임

export const nodeOf = (g, id) => g.node.get(id);

/** 위치 → 지도 좌표 */
export function pointOf(g, pos) {
  if (pos.node) { const n = nodeOf(g, pos.node); return { x: n.x, y: n.y }; }
  const a = nodeOf(g, pos.from); const b = nodeOf(g, pos.to);
  const len = dist(a, b);
  const t = len === 0 ? 0 : pos.d / len;
  return { x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t };
}

/** 지금 갈 수 있는 길들 (노드면 이어진 길, 길 위면 그 길의 양쪽) */
export function exitsFrom(g, pos) {
  if (pos.node) return g.adj.get(pos.node) ?? [];
  return [{ edgeId: pos.edgeId, to: pos.to }, { edgeId: pos.edgeId, to: pos.from }];
}

/** 누를 수 있는 다음 교차점 (가까운 지점 누르기): 노드면 이웃 노드, 길 위면 양쪽 끝 */
export function tapTargets(g, pos) {
  return [...new Set(exitsFrom(g, pos).map((x) => x.to))];
}

const angleBetween = (ux, uy, vx, vy) => {
  const d = Math.hypot(ux, uy) * Math.hypot(vx, vy);
  if (d === 0) return Math.PI;
  return Math.acos(Math.max(-1, Math.min(1, (ux * vx + uy * vy) / d)));
};

/** 노드에서 손가락 방향과 가장 맞는 다음 길 고르기 (cameFrom 길은 더 확실할 때만) */
function pickExit(g, nodeId, finger, cameFromEdge) {
  const n = nodeOf(g, nodeId);
  const fx = finger.x - n.x; const fy = finger.y - n.y;
  if (Math.hypot(fx, fy) < MIN_PULL) return null;
  let best = null;
  for (const ex of g.adj.get(nodeId) ?? []) {
    const m = nodeOf(g, ex.to);
    let ang = angleBetween(fx, fy, m.x - n.x, m.y - n.y);
    if (ex.edgeId === cameFromEdge) ang += 0.35; // 되돌아가기는 약 20° 더 확실해야
    if (ang < ANGLE_LIMIT && (!best || ang < best.ang)) best = { ...ex, ang };
  }
  return best;
}

/**
 * 손가락 쪽으로 걷기 한 걸음
 * @param pos      현재 위치
 * @param finger   손가락의 지도 좌표 {x,y}
 * @param maxStep  이번에 걸을 수 있는 최대 거리(지도 단위) = 걷는 속도 × 시간
 * @param opts     { canEnter(edge) → boolean, cameFrom, stopAt(nodeId) → boolean }
 *                 stopAt: 이 노드에 닿으면 남은 걸음을 이월하지 않고 멈춤(정류장·이정표·횡단보도 앞 — 빠르게 끌어도 노드 이벤트를 놓치지 않게)
 * @returns { pos, moved, blockedBy, cameFrom, passed: [이번에 지나간 노드] }
 */
export function dragStep(g, pos, finger, maxStep, { canEnter = () => true, cameFrom = null, stopAt = () => false } = {}) {
  let p = pos;
  let left = maxStep;
  let moved = 0;
  let blockedBy = null;
  let came = cameFrom;
  const passed = [];
  for (let hop = 0; hop < 4 && left > 0.01; hop++) {
    if (p.node) {
      const ex = pickExit(g, p.node, finger, came);
      if (!ex) break;
      const e = g.edge.get(ex.edgeId);
      if (e.kind === 'crosswalk' && !canEnter(e)) { blockedBy = e.id; break; } // 진입만 막음
      p = { edgeId: e.id, from: p.node, to: ex.to, d: 0 };
    }
    // 길 위: 손가락을 이 길에 투영한 지점 쪽으로
    const a = nodeOf(g, p.from); const b = nodeOf(g, p.to);
    const len = dist(a, b);
    if (len === 0) { p = { node: p.to }; passed.push(p.node); break; }
    const ux = (b.x - a.x) / len; const uy = (b.y - a.y) / len;
    const proj = Math.max(0, Math.min(len, (finger.x - a.x) * ux + (finger.y - a.y) * uy));
    const want = proj - p.d;
    if (Math.abs(want) < 0.5) {
      // 길 끝에 거의 닿았는데 남은 거리가 아주 작아 멈추는 일 방지 (횡단보도 끝에 갇히던 버그) → 노드로 붙임
      const snapEnd = p.d >= len - 0.5 && proj >= len - 0.5;
      const snapStart = p.d <= 0.5 && proj <= 0.5 && p.d > 0;
      if (snapEnd || snapStart) {
        moved += snapEnd ? len - p.d : p.d;
        came = p.edgeId; p = { node: snapEnd ? p.to : p.from }; passed.push(p.node);
      }
      break;
    }
    const step = Math.sign(want) * Math.min(Math.abs(want), left);
    const nd = p.d + step;
    moved += Math.abs(step);
    left -= Math.abs(step);
    if (nd >= len - 0.01 || nd <= 0.01) {
      // 앞 노드 도착(또는 뒤 노드로 돌아옴) → 남은 걸음 이월, 단 멈춰야 하는 노드면 여기서 끝
      came = p.edgeId; p = { node: nd >= len - 0.01 ? p.to : p.from }; passed.push(p.node);
      if (stopAt(p.node)) break;
      continue;
    }
    p = { ...p, d: nd };
    break;
  }
  return { pos: p, moved, blockedBy, cameFrom: came, passed };
}

/** 누른 교차점 쪽으로 걷기 한 걸음 (이웃 노드·지금 길의 끝만 가능) */
export function stepToward(g, pos, targetNode, maxStep, { canEnter = () => true } = {}) {
  if (pos.node === targetNode) return { pos, moved: 0, arrived: true, blockedBy: null };
  let p = pos;
  if (p.node) {
    const ex = (g.adj.get(p.node) ?? []).find((x) => x.to === targetNode);
    if (!ex) return { pos, moved: 0, arrived: false, blockedBy: null, invalid: true };
    const e = g.edge.get(ex.edgeId);
    if (e.kind === 'crosswalk' && !canEnter(e)) return { pos, moved: 0, arrived: false, blockedBy: e.id };
    p = { edgeId: e.id, from: p.node, to: targetNode, d: 0 };
  } else if (p.to !== targetNode && p.from !== targetNode) {
    return { pos, moved: 0, arrived: false, blockedBy: null, invalid: true };
  } else if (p.from === targetNode) {
    // 뒤로 돌아가기: 방향 뒤집기
    const len = dist(nodeOf(g, p.from), nodeOf(g, p.to));
    p = { edgeId: p.edgeId, from: p.to, to: p.from, d: len - p.d };
  }
  const len = dist(nodeOf(g, p.from), nodeOf(g, p.to));
  const nd = Math.min(len, p.d + maxStep);
  const moved = nd - p.d;
  if (nd >= len - 0.01) return { pos: { node: targetNode }, moved, arrived: true, blockedBy: null, cameFrom: p.edgeId };
  return { pos: { ...p, d: nd }, moved, arrived: false, blockedBy: null, cameFrom: p.edgeId };
}

/** 손가락이 길에서 얼마나 떨어졌나 (지금 길·이어진 길 중 가장 가까운 거리) */
export function distanceToPath(g, pos, finger) {
  let best = Infinity;
  const segs = pos.node ? (g.adj.get(pos.node) ?? []).map((x) => [pos.node, x.to]) : [[pos.from, pos.to]];
  for (const [ia, ib] of segs) {
    const a = nodeOf(g, ia); const b = nodeOf(g, ib);
    const len2 = (b.x - a.x) ** 2 + (b.y - a.y) ** 2;
    const t = len2 === 0 ? 0 : Math.max(0, Math.min(1, ((finger.x - a.x) * (b.x - a.x) + (finger.y - a.y) * (b.y - a.y)) / len2));
    best = Math.min(best, Math.hypot(finger.x - (a.x + t * (b.x - a.x)), finger.y - (a.y + t * (b.y - a.y))));
  }
  return best;
}

/** 지금 횡단보도 위에 있나 (건너는 중이면 신호와 상관없이 끝까지) */
export function onCrosswalk(g, pos) {
  return !pos.node && g.edge.get(pos.edgeId)?.kind === 'crosswalk';
}
