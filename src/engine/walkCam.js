// 걷기 화면의 카메라 (누르며 걷기, 2026-12-24) — 순수 함수
// 설 때마다 '나와 지금 누를 수 있는 동그라미'가 모두 보이게 지도를 잡고, 걷는 동안에는 가만히 둠.
// 위(시계·버튼)·아래(자막)·옆(할 일 목록·작은 지도)에 가려서 못 누르는 동그라미가 없어야 한다.

export const ME_TALL = 106; // 지도에서 캐릭터 키 (지도 단위)
const DOT = 46;             // 동그라미 둘레 여유
const EDGES = [60, 230];    // 지도 밖(잔디)을 보여 줄 수 있는 만큼: 조금만 → 카드에 가려지면 더
const SLIDE = [0, .05, -.05, .1, -.1, .16, -.16, .22, -.22]; // 가운데에서 조금씩 비켜 보기
const NEAR = .62;           // 갈 곳이 이만큼(평소 너비의 비율) 가까우면 함께 보임
const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));

/**
 * 화면에 보일 지도 자리
 * @param size  지도 크기 { w, h }
 * @param at    내 자리 { x, y }
 * @param nodes 지금 누를 수 있는 곳 [{ x, y }]
 * @param base  평소 보이는 너비 (지도 단위), max: 가장 넓게
 * @param safe  가리지 않는 자리 (화면 비율 0~1) { l, r, t, b }
 * @param avoid 떠 있는 카드가 가리는 자리 [{ l, r, t, b }]
 * @param goal  갈 곳의 자리 { l, r, t, b } (지도 단위). 가까우면 갈 곳도 함께 보이게 잡음 (버튼·작은 지도 뒤에 숨지 않게)
 * @returns { x, y, w, h } 왼쪽 위와 크기 (지도 밖이면 잔디가 보임)
 */
export function frameOf(size, at, nodes = [], { base = 800, max = 1480, safe = { l: .02, r: .98, t: .145, b: .855 }, avoid = [], goal = null } = {}) {
  const mine = [
    { l: at.x - 45, r: at.x + 45, t: at.y - ME_TALL * 1.25, b: at.y + 12 },
    ...nodes.map((n) => ({ l: n.x - DOT, r: n.x + DOT, t: n.y - DOT, b: n.y + DOT })),
  ];
  const place = (pts, w, dx, dy, edge) => {
    const h = (w * 9) / 16;
    const cx = (Math.min(...pts.map((p) => p.l)) + Math.max(...pts.map((p) => p.r))) / 2;
    const cy = (Math.min(...pts.map((p) => p.t)) + Math.max(...pts.map((p) => p.b))) / 2;
    return {
      x: clamp(cx - w * ((safe.l + safe.r) / 2 + dx), -w * safe.l - edge, Math.max(-w * safe.l - edge, size.w - w * safe.r + edge)),
      y: clamp(cy - h * ((safe.t + safe.b) / 2 + dy), -h * safe.t - edge, Math.max(-h * safe.t - edge, size.h - h * safe.b + edge)),
      w, h,
    };
  };
  const seen = (pts, c) => pts.every((p) => {
    const l = (p.l - c.x) / c.w; const r = (p.r - c.x) / c.w; const t = (p.t - c.y) / c.h; const b = (p.b - c.y) / c.h;
    return l >= safe.l - .001 && r <= safe.r + .001 && t >= safe.t - .001 && b <= safe.b + .001
      && !avoid.some((a) => l < a.r && r > a.l && t < a.b && b > a.t);
  });
  const find = (pts, widest) => {
    for (let w = base; w <= widest; w *= 1.07) {
      for (const edge of EDGES) for (const dy of SLIDE) for (const dx of SLIDE) { const c = place(pts, w, dx, dy, edge); if (seen(pts, c)) return c; }
    }
    return null;
  };
  const far = goal ? Math.hypot(at.x - clamp(at.x, goal.l, goal.r), at.y - clamp(at.y, goal.t, goal.b)) : Infinity;
  return (far < base * NEAR && find([...mine, goal], Math.min(max, base * 1.35))) || find(mine, max) || place(mine, max, 0, 0, EDGES[1]);
}

/** 걷기 시작 그림: 나와 갈 곳이 아래 판(할 일·시작 버튼) 위쪽에 보이게 지도를 얼마나 잘라 보여 줄지 (SVG viewBox, 16:9) */
export function briefMapView(me, goal, { l = .1, r = .96, t = .16, b = .475 } = {}) {
  const w = Math.abs(me.x - goal.x) + 180; // 이름표까지 보이게 둘레를 조금 남김
  const h = Math.abs(me.y - goal.y) + 170;
  const W = Math.max(1500, w / (r - l), (h / (b - t)) * (16 / 9)); // 너무 바짝 다가가지 않게 1500부터
  const H = (W * 9) / 16;
  const x = (me.x + goal.x) / 2 - W * ((l + r) / 2);
  const y = (me.y + goal.y) / 2 + 25 - H * ((t + b) / 2); // 이름표가 아래에 붙으므로 25만큼 내려 잡음
  return `${Math.round(x)} ${Math.round(y)} ${Math.round(W)} ${Math.round(H)}`;
}

/** 걷는 모습 고르기: 가는 쪽(dx, dy)과 걸음 번호 → { pose, flip } (옆모습은 오른쪽으로 걷는 그림 하나) */
export function walkPose(dx, dy, stepN, moving) {
  if (!moving) return { pose: 'work', flip: false };
  const f = 1 + (stepN % 2);
  if (Math.abs(dx) > Math.abs(dy)) return { pose: `side${f}`, flip: dx < 0 };
  return { pose: `${dy < 0 ? 'back' : 'walk'}${f}`, flip: false };
}
