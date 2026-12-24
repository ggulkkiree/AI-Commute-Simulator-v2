// 정류장 그림 속 길의 원근과, 그 길 위를 달리는 버스의 움직임 — 순수 계산 (three.js 없음)
// - 그림(images/scenes/v4/stop-empty.webp)의 차선을 재서 땅의 자리로 바꾼 것: x = 오른쪽(m), z = 보는 사람에게서 멀리(m)
// - 버스는 앞바퀴와 뒷바퀴가 같은 길을 따라감 → 굽은 길에서 몸이 저절로 돌아감

/** 1280×720 무대에서 본 카메라: 눈높이 h(m), 초점 거리 f(px), 지평선 줄 yh(px) */
export const CAM = { W: 1280, H: 720, f: 1100, h: 1.4, yh: 332 };
/** 땅에서 y(m) 위의 점이 무대 어디에 보이나 (px) */
export const project = (x, y, z) => [CAM.W / 2 + (x * CAM.f) / z, CAM.yh + ((CAM.h - y) * CAM.f) / z];

export const BUS = { length: 10.6, width: 2.49, front: 2.62, base: 5.3, wheel: .475 }; // 앞 끝~앞바퀴, 앞바퀴~뒷바퀴 (scripts/blender/build_bus.py와 같은 값)

// 우리 차선 가운데 [멀리 z, 오른쪽 x]: 먼 담장 뒤 → 굽은 길 → 정류장 → 내 옆을 지나감
const LANE = [
  [215, 25], [185, 18], [165, 13.6], [141, 8.6], [120, 4.7], [103, 2.1], [90, .5], [76, -.85], [64, -1.6], [51, -2.15], [43, -2.28], [35, -2.2], [28, -2.1],
  [20.5, -1.66], [16.5, -.98], [12, .10], [7.33, 1.21], [3.6, 1.98], [0, 2.6], [-6, 3.5], [-13, 4.4], [-30, 6.9],
];
/** 멀리 있는 담장 기둥: 이보다 멀고(z) 오른쪽(무대 px)인 버스는 담장에 가림 */
export const WALL = { z: 118, px: 702 };

/** 3D 동네의 정류장 앞 (street3d/town.js stand()): 곧은 길을 살짝 비스듬히 봄. 버스 길에서 나까지 2.6m, 바라보는 쪽은 길보다 TURN만큼 찻길 쪽 */
const SLOPE = .205;
export const TOWN_VIEW = { turn: Math.atan(SLOPE), lane: 2.65 * Math.cos(Math.atan(SLOPE)) };
const TOWN_LANE = [200, 150, 110, 80, 55, 35, 20, 10, 0, -10, -30].map((z) => [z, 2.65 - SLOPE * z]);

const catmull = (a, b, c, d, t) => .5 * (2 * b + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t * t + (3 * b - a - 3 * c + d) * t ** 3);
export const APPROACH_MS = 5400;
export const DEPART_MS = 2700;
export const DOOR_MS = 900;
const STOP_Z = 7.33;                                  // 다 섰을 때 버스 앞 끝까지의 거리
const EASE = 2.35;                                    // 클수록 끝에서 더 천천히 섬
const DOOR_SHUT = 520;                                // 떠날 때: 문을 닫고 나서 출발
const PULL = 7.6;                                     // 떠나는 빠르기 (m/s²)
const KNEEL = .021;                                   // 낮은 버스가 문 쪽으로 살짝 기울어 앉는 각 (rad)
const clamp01 = (x) => Math.max(0, Math.min(1, x));
const smooth = (x) => { const t = clamp01(x); return t * t * (3 - 2 * t); };
// 설 때 앞이 숙여졌다가 돌아오는 것: 용수철에 매단 몸 (처음 한 번만 계산해 둠)
const STEP = 1 / 120;
function spring(accel, seconds, { k = 46, c = 7.5, gain }) {
  const out = [0]; let p = 0; let v = 0;
  for (let i = 1; i <= seconds / STEP; i += 1) { v += (gain * accel(i * STEP) * k - k * p - c * v) * STEP; p += v * STEP; out.push(p); }
  return (sec) => { const x = Math.max(0, sec) / STEP; const i = Math.min(out.length - 1, Math.floor(x)); const j = Math.min(out.length - 1, i + 1); return out[i] + (out[j] - out[i]) * (x - Math.floor(x)); };
}

/** 길 하나에서 달리기: 점들 [멀리 z, 오른쪽 x]과 버스가 나타나는 거리 → 그 순간의 버스 */
function laneOf(points, startZ) {
/** 길을 촘촘히 나눈 점들과 거기까지의 거리 */
const road = (() => {
  const pts = [];
  for (let i = 0; i < points.length - 1; i += 1) {
    const [a, b, c, d] = [points[Math.max(0, i - 1)], points[i], points[i + 1], points[Math.min(points.length - 1, i + 2)]];
    const n = Math.max(6, Math.ceil(Math.hypot(b[0] - c[0], b[1] - c[1]) / .4));
    for (let k = 0; k < n; k += 1) pts.push([catmull(a[1], b[1], c[1], d[1], k / n), catmull(a[0], b[0], c[0], d[0], k / n)]);
  }
  pts.push([points.at(-1)[1], points.at(-1)[0]]);
  const s = [0];
  for (let i = 1; i < pts.length; i += 1) s.push(s[i - 1] + Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]));
  return { pts, s };
})();
const ROAD_LENGTH = road.s.at(-1);

/** 길을 따라 s(m) 간 곳 [x, z] */
function roadAt(s) {
  const at = Math.min(Math.max(s, 0), ROAD_LENGTH - 1e-6);
  let lo = 0; let hi = road.s.length - 1;
  while (hi - lo > 1) { const mid = (lo + hi) >> 1; if (road.s[mid] <= at) lo = mid; else hi = mid; }
  const t = (at - road.s[lo]) / (road.s[hi] - road.s[lo] || 1);
  const [a, b] = [road.pts[lo], road.pts[hi]];
  return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];
}
/** 멀리 z인 곳까지의 길이 */
function lengthTo(z) {
  const i = road.pts.findIndex((p) => p[1] <= z);
  if (i <= 0) return i ? ROAD_LENGTH : 0;
  const [a, b] = [road.pts[i - 1], road.pts[i]];
  return road.s[i - 1] + ((a[1] - z) / (a[1] - b[1])) * (road.s[i] - road.s[i - 1]);
}

/** 앞바퀴가 s에 있을 때의 버스: 앞바퀴 자리, 향한 쪽(rad, 0 = 똑바로 나를 향함, + = 내 오른쪽으로 비스듬히), 앞바퀴를 꺾은 각 */
function poseAt(s) {
  const front = roadAt(s); const back = roadAt(s - BUS.base); const ahead = roadAt(s + 1.6);
  const yaw = Math.atan2(front[0] - back[0], back[1] - front[1]);
  const steer = Math.atan2(ahead[0] - front[0], front[1] - ahead[1]) - yaw;
  return { x: front[0], z: front[1], yaw, steer: Math.max(-.5, Math.min(.5, steer * 1.5)) };
}

// ── 시간에 따른 움직임 ──
const S_STOP = lengthTo(STOP_Z + BUS.front - .05);
const S_START = lengthTo(startZ);
const DIST = S_STOP - S_START;

/** 들어온 지 ms: 앞바퀴가 간 거리 */
const approachS = (ms) => S_STOP - DIST * (1 - clamp01(ms / APPROACH_MS)) ** EASE;
/** 떠난 지 ms: 앞바퀴가 간 거리 */
const departS = (ms) => { const t = Math.max(0, ms - DOOR_SHUT) / 1000; return S_STOP + .5 * PULL * t * t * smooth(.35 + t); };

const T = APPROACH_MS / 1000;
const slow = (t) => (t >= T ? 0 : (DIST * EASE * (EASE - 1) / T ** 2) * (1 - t / T) ** (EASE - 2));
const SLOW_MAX = slow(0);
const dive = spring((t) => (t < T * .45 ? 0 : (slow(t) / SLOW_MAX) * smooth((t - T * .45) / .8) * (1 + .5 * smooth((t - T * .8) / .6))), T + 3, { gain: .024 });
const squat = spring((t) => (t > DOOR_SHUT / 1000 ? 1 : 0), DEPART_MS / 1000 + 1, { gain: -.014 });

/**
 * 그 순간의 버스. kind: 'come' 들어옴 / 'stand' 서 있음 / 'go' 떠남, ms = 그 일이 시작된 지
 * pitch + = 앞이 숙여짐, roll + = 문 쪽이 내려감, door 0 닫힘 ~ 1 열림
 */
function moment(kind, ms) {
  if (kind === 'go') {
    const s = departS(ms); const shut = 1 - smooth(ms / DOOR_SHUT);
    return { ...poseAt(s), s, pitch: squat(ms / 1000), roll: KNEEL * shut, door: shut, right: false, left: true, brake: ms < DOOR_SHUT };
  }
  const stood = kind === 'stand';
  const s = stood ? S_STOP : approachS(ms);
  const down = stood ? smooth((ms - 250) / 900) : 0;
  return {
    ...poseAt(s), s, steer: poseAt(s).steer * (stood ? 0 : smooth((APPROACH_MS - ms) / 500)),
    pitch: dive(stood ? T + ms / 1000 : ms / 1000), roll: KNEEL * down, door: stood ? smooth((ms - 420) / DOOR_MS) : 0,
    right: stood || ms > APPROACH_MS * .38, left: false, brake: stood || ms > APPROACH_MS * .5,
  };
}
return { moment, S_STOP };
}

export const PAINTED = laneOf(LANE, 158);  // 그림 속 굽은 길
export const TOWN = laneOf(TOWN_LANE, 92); // 3D 동네의 곧은 길
export const S_STOP = PAINTED.S_STOP;
/** 그 순간의 버스 (lane = PAINTED | TOWN) */
export const busMoment = (kind, ms, lane = PAINTED) => lane.moment(kind, ms);
/** 다 서서 문까지 열려 더 움직일 것이 없는 때 (ms) */
export const SETTLED_MS = 2600;
