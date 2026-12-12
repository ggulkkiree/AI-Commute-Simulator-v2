// '땅에서 보기' 시험 (?walk3d=ground) — three.js 없이 쓰는 작은 계산 함수들 (node:test로 검사)
// 지도 좌표: x 오른쪽, y 아래쪽 (SVG). 방향(heading)은 atan2(dy, dx) 라디안.
//   y가 아래로 커지므로, 방향 차이가 음수면 왼쪽, 양수면 오른쪽.
import { pointOf, tapTargets } from '../../engine/walk.js';

const TAU = Math.PI * 2;
const DEG = Math.PI / 180;

/** 각도를 (-π, π] 로 */
export function wrapAngle(a) {
  let r = ((a + Math.PI) % TAU + TAU) % TAU - Math.PI;
  if (r === -Math.PI) r = Math.PI;
  return r;
}

/** a 에서 b 를 바라보는 방향 */
export function headingBetween(a, b) {
  return Math.atan2(b.y - a.y, b.x - a.x);
}

/** 지금 바라보는 방향 기준으로 from→to 가 어느 쪽인가: 'front' | 'left' | 'right' | 'back' */
export function relativeDirection(heading, from, to) {
  const diff = wrapAngle(headingBetween(from, to) - heading);
  const abs = Math.abs(diff);
  if (abs <= 45 * DEG) return 'front';
  if (abs >= 135 * DEG) return 'back';
  return diff < 0 ? 'left' : 'right';
}

const ARROW = {
  front: { glyph: '↑', walk: '앞으로 걷기', cross: '건너기', short: '앞으로' },
  left: { glyph: '←', walk: '왼쪽 길로', cross: '왼쪽으로 건너기', short: '왼쪽' },
  right: { glyph: '→', walk: '오른쪽 길로', cross: '오른쪽으로 건너기', short: '오른쪽' },
  back: { glyph: '↓', walk: '뒤로 돌아가기', cross: '뒤로 건너기', short: '뒤로' },
};

/** 화살표 버튼 글자: 화면 글자(short)는 짧게, 읽어 주는 이름(label)은 분명하게 */
export function arrowLabel(dir, crosswalk = false) {
  const a = ARROW[dir] ?? ARROW.front;
  return { glyph: a.glyph, label: crosswalk ? a.cross : a.walk, short: crosswalk ? '건너기' : a.short };
}

/** 지금 갈 수 있는 이웃 지점(WalkScene의 누르기 지점과 같음)을 화살표 버튼 정보로 */
export function groundArrows(g, pos, heading) {
  const here = pointOf(g, pos);
  const order = { left: 0, front: 1, right: 2, back: 3 };
  return tapTargets(g, pos).map((id) => {
    const n = g.node.get(id);
    const edgeId = pos.node ? (g.adj.get(pos.node) ?? []).find((x) => x.to === id)?.edgeId : pos.edgeId;
    const crosswalk = g.edge.get(edgeId)?.kind === 'crosswalk';
    const dir = relativeDirection(heading, here, n);
    return { id, dir, crosswalk, edgeId, ...arrowLabel(dir, crosswalk) };
  }).sort((a, b) => order[a.dir] - order[b.dir]);
}

/** 처음 바라볼 방향: 목적지 쪽과 가장 비슷한 이웃 길 방향 (길을 따라 보게, 건물 벽을 보지 않게) */
export function initialHeading(g, startNode, targetNode) {
  const s = g.node.get(startNode); const t = g.node.get(targetNode);
  if (!s) return 0;
  const want = t && (t.x !== s.x || t.y !== s.y) ? headingBetween(s, t) : 0;
  let best = null;
  for (const { to } of g.adj.get(startNode) ?? []) {
    const h = headingBetween(s, g.node.get(to));
    const d = Math.abs(wrapAngle(h - want));
    if (!best || d < best.d) best = { h, d };
  }
  return best ? best.h : want;
}

/** 카메라가 천천히 돌아서기: 부드럽게 다가가되 1초에 maxRate(기본 45°)를 넘지 않음 */
export function turnToward(current, target, dt, { rate = 2.5, maxRate = 45 * DEG } = {}) {
  const delta = wrapAngle(target - current);
  const smooth = delta * (1 - Math.exp(-rate * dt));
  const cap = maxRate * dt;
  const step = Math.max(-cap, Math.min(cap, smooth));
  // 아주 가까우면 딱 맞춤 (끝없이 조금씩 도는 일 방지)
  if (Math.abs(delta) < 0.002) return wrapAngle(target);
  return wrapAngle(current + step);
}

// 캐릭터 키(약 60단위) ≈ 1.7m → 1m ≈ 35단위.
// 눈높이 약 2.7m(95), 캐릭터 뒤 약 5.7m(200): 캐릭터가 화면 아래쪽 1/4쯤, 수평선이 위에서 약 40%.
export const GROUND = { back: 200, eye: 95, ahead: 260, lookHeight: 45, fov: 55 };

/** 캐릭터 위치 p({x,y} 지도 좌표)와 방향으로 카메라 자리·바라볼 점 (3D 좌표 x, y=높이, z=지도 y) */
export function groundPose(p, heading, opts = GROUND) {
  const dx = Math.cos(heading); const dz = Math.sin(heading);
  return {
    pos: { x: p.x - dx * opts.back, y: opts.eye, z: p.y - dz * opts.back },
    look: { x: p.x + dx * opts.ahead, y: opts.lookHeight, z: p.y + dz * opts.ahead },
    fov: opts.fov,
  };
}

/** 수평선이 화면 위에서 몇 % 높이에 오는지 (검사용) */
export function horizonFromTop(opts = GROUND) {
  const pitch = Math.atan2(opts.eye - opts.lookHeight, opts.back + opts.ahead);
  return (1 - Math.tan(pitch) / Math.tan((opts.fov / 2) * DEG)) / 2;
}

/** 하늘↔땅 전환 곡선 */
export function easeInOutCubic(t) {
  const x = Math.max(0, Math.min(1, t));
  return x < 0.5 ? 4 * x * x * x : 1 - ((-2 * x + 2) ** 3) / 2;
}

// ── 가까운 물건이 시야를 막지 않게 (3D 좌표: x, z = 바닥, y = 높이) ──

/** 카메라 바로 앞이거나 카메라와 캐릭터 사이(옆으로 corridor 안)에 있으면 0(숨김), 아니면 1 */
export function nearFade(cam, me, p, { near = 180, corridor = 90, beyond = 1.1 } = {}) {
  const dx = p.x - cam.x; const dz = p.z - cam.z;
  if (Math.hypot(dx, dz) < near) return 0;
  const sx = me.x - cam.x; const sz = me.z - cam.z; const len = Math.hypot(sx, sz);
  if (len > 0) {
    const t = (dx * sx + dz * sz) / (len * len);
    const lateral = Math.abs(dx * sz - dz * sx) / len;
    if (t > 0 && t < beyond && lateral < corridor) return 0;
  }
  return 1;
}

/** 바닥 위 선분 a→b 가 건물 네모 {x, y, w, h}(지도 좌표, y = 3D z)를 지나가나 (Liang–Barsky) */
export function segmentHitsRect(a, b, r, pad = 0) {
  const x0 = r.x - pad; const x1 = r.x + r.w + pad; const z0 = r.y - pad; const z1 = r.y + r.h + pad;
  const dx = b.x - a.x; const dz = b.z - a.z;
  let t0 = 0; let t1 = 1;
  for (const [p, q] of [[-dx, a.x - x0], [dx, x1 - a.x], [-dz, a.z - z0], [dz, z1 - a.z]]) {
    if (p === 0) { if (q < 0) return false; continue; }
    const t = q / p;
    if (p < 0) { if (t > t1) return false; if (t > t0) t0 = t; } else { if (t < t0) return false; if (t < t1) t1 = t; }
  }
  return t0 <= t1;
}

/** 간판 폭이 화면 폭의 maxFrac(기본 25%)를 넘지 않게: depth = 카메라 앞쪽 거리 */
export function clampBillboardWidth(width, depth, fovDeg, aspect, maxFrac = 0.25) {
  if (!(depth > 0)) return width;
  const visible = 2 * depth * Math.tan((fovDeg / 2) * DEG) * aspect;
  return Math.min(width, visible * maxFrac);
}

/** 투명도 천천히 바꾸기 (1초에 rate만큼) */
export function approach(current, target, dt, rate = 3) {
  const step = rate * dt;
  return Math.abs(target - current) <= step ? target : current + Math.sign(target - current) * step;
}

/** 작은 지도 viewBox: 나를 가운데 두고, 목적지까지 들어오게 (지도 밖으로는 넘지 않음) */
export function minimapView(size, me, target, aspect = 4 / 3, { min = 300, margin = 120 } = {}) {
  let halfW = min * aspect / 2; let halfH = min / 2;
  if (target) {
    halfW = Math.max(halfW, Math.abs(target.x - me.x) + margin);
    halfH = Math.max(halfH, Math.abs(target.y - me.y) + margin);
  }
  // 비율 맞추기
  if (halfW / halfH > aspect) halfH = halfW / aspect; else halfW = halfH * aspect;
  const w = Math.min(halfW * 2, size.w); const h = Math.min(halfH * 2, size.h);
  const x = Math.max(0, Math.min(size.w - w, me.x - w / 2));
  const y = Math.max(0, Math.min(size.h - h, me.y - h / 2));
  return `${Math.round(x)} ${Math.round(y)} ${Math.round(w)} ${Math.round(h)}`;
}
