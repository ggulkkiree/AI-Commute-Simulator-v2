import { BUS, CURB, EDGE, LANE, PERSON, STOP } from '../../engine/realSize.js';

// 정류장 앞 길의 원근과, 그 길 위를 달리는 버스의 움직임 — 순수 계산 (three.js 없음, tests/scenes/traffic.test.js)
// - 자리: x = 오른쪽, y = 위, z = 보는 사람에게서 멀리 (m)
// - 길은 둘: TOWN = 3D 동네의 곧은 길, PAINTED = 3D 동네가 없는 정류장의 그림 속 굽은 길. 차로 너비는 둘 다 realSize.js
// - 버스는 앞바퀴와 뒷바퀴가 같은 길을 따라감 → 굽은 길에서 몸이 저절로 돌아감
export { BUS };

const clamp01 = (x) => Math.max(0, Math.min(1, x));
const smooth = (x) => { const t = clamp01(x); return t * t * (3 - 2 * t); };
const catmull = (a, b, c, d, t) => .5 * (2 * b + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t * t + (3 * b - a - 3 * c + d) * t ** 3);

// ── 눈: 1280×720 무대에서 본 카메라. 눈높이 h(m), 초점 거리 f(px), 지평선 줄 yh(px) ──
export const CAM = { W: 1280, H: 720, f: 1100, h: 1.2, yh: 332 };
/** 3D 동네의 정류장 앞 (street3d/town.js stand()): 내 발밑에서 길과 나란히 잰 자리(x = 찻길 쪽, z = 버스가 오는 쪽). 눈은 길보다 turn만큼 찻길 쪽을 봄 */
export const TOWN_VIEW = { cam: { ...CAM, h: CURB + PERSON * .93 }, turn: .2 };
/** (x, y, z) → 그 자리가 보이는 무대의 점 (px) */
const viewOf = ({ W, f, h, yh }, turn = 0) => { const [c, s] = [Math.cos(turn), Math.sin(turn)]; return (x, y, z) => { const d = x * s + z * c; return [W / 2 + ((x * c - z * s) * f) / d, yh + ((h - y) * f) / d]; }; };

// ── 그림 속 길 (images/scenes/v4/stop-empty.webp) ──
/** 그림에서 잰 우리 차로의 두 줄, 가까운 곳부터: [인도 쪽 흰 선 x, y, 옆 차로와의 점선 x, y] (무대 px) */
export const PAINTED_LINES = [
  [498, 576, 1190, 553], [486, 471, 908, 464.7], [482, 420, 750, 417.5], [492, 396.7, 676, 395.5], [510, 382.6, 640, 382.2], [532, 373.4, 624.5, 373.4],
  [553.5, 367.7, 621, 367.7], [569.4, 364, 623.8, 364], [591.4, 359.3, 634, 359.3], [614, 355, 648.5, 355.1], [627, 353.5, 654, 353.6],
];
/** 멀리 있는 담장 기둥: 이보다 멀고(z) 오른쪽(무대 px)인 버스는 담장에 가림 */
export const WALL = { z: 180, px: 702 };
// 두 줄 사이가 실제 차로 너비가 되게 하면 그곳이 얼마나 멀고 낮은지가 나옴 (가까이는 눈높이 1.2m로 딱 맞고, 먼 길은 조금 내리막)
const PAINTED_LANE = (() => {
  const wide = LANE + EDGE; const beside = (.35 + BUS.width / 2) / wide;
  const share = (z) => (z > 40 ? .57 : z > 20 || z < 8 ? .5 : beside); // 차로의 어디로: 가운데. 먼 굽이에서는 뒤가 바깥으로 나가므로 조금 안쪽, 설 때는 흰 선에서 .35m 떨어져 나란히
  const cuts = PAINTED_LINES.map((px) => {
    const [a, b] = [px.slice(0, 2), px.slice(2)].map(([x, y]) => [(x - CAM.W / 2) / (y - CAM.yh), CAM.f / (y - CAM.yh)]); // 눈높이가 1m일 때의 [x, z]
    const eye = wide / Math.hypot(a[0] - b[0], a[1] - b[1]); const z = ((a[1] + b[1]) / 2) * eye;
    return { z, y: CAM.h - eye, across: (k) => (a[0] + (b[0] - a[0]) * k) * eye };
  });
  const [p, q] = cuts; const lean = (p.across(.5) - q.across(.5)) / (p.z - q.z); const past = [0, -13, -30].map((z) => [z, p.across(.5) + lean * (z - p.z), 0]); // 내 옆을 지나 곧게
  return [[240, 24, -1.9], [194, 10.9, -1.8], ...cuts.map((c) => [c.z, c.across(share(c.z)), c.y]).reverse(), ...past]; // 앞의 두 점 = 담장 뒤
})();

// ── 3D 동네의 길: 제 차로 가운데로 오다가 연석 쪽으로 붙어 서고, 떠나면서 다시 제 차로로 들어감 ──
const IN_LANE = STOP.back + EDGE + LANE / 2; const AT_CURB = STOP.back + STOP.gap + BUS.width / 2; const NOSE = STOP.wait - STOP.nose; // NOSE = 다 섰을 때 버스 앞 끝
const TOWN_LANE = Array.from({ length: 81 }, (_, i) => 200 - i * 3).map((z) => [z, AT_CURB + (IN_LANE - AT_CURB) * Math.max(smooth((z - NOSE - 8.5) / 26), smooth((NOSE + 2 - z) / 22)), 0]);

// ── 빠르기도 실제 버스처럼 (2026-12-25): 시속 60km로 오다가 4.8초에 걸쳐 섬 ──
const CRUISE = 16.5;                                  // m/s
const BRAKE = { sec: 4.8, ease: 2.2 };                // 줄이기 시작해서 설 때까지. ease가 클수록 끝에서 더 천천히 섬
const BRAKE_M = (CRUISE * BRAKE.sec) / BRAKE.ease;    // 그동안 가는 거리
const DOOR_MS = 900;
const DOOR_SHUT = 520;                                // 떠날 때: 문을 닫고 나서 출발
const PULL = 4;                                       // 떠나는 빠르기 (m/s²)
const KNEEL = .021;                                   // 낮은 버스가 문 쪽으로 살짝 기울어 앉는 각 (rad)
export const DEPART_MS = 3500;
/** 다 서서 문까지 열려 더 움직일 것이 없는 때 (ms) */
export const SETTLED_MS = 2600;
// 설 때 앞이 숙여졌다가 돌아오는 것: 용수철에 매단 몸 (처음 한 번만 계산해 둠)
const STEP = 1 / 120;
function spring(accel, seconds, { k = 46, c = 7.5, gain }) {
  const out = [0]; let p = 0; let v = 0;
  for (let i = 1; i <= seconds / STEP; i += 1) { v += (gain * accel(i * STEP) * k - k * p - c * v) * STEP; p += v * STEP; out.push(p); }
  return (sec) => { const x = Math.max(0, sec) / STEP; const i = Math.min(out.length - 1, Math.floor(x)); const j = Math.min(out.length - 1, i + 1); return out[i] + (out[j] - out[i]) * (x - Math.floor(x)); };
}

/** 길 하나: 점들 [멀리 z, 오른쪽 x, 높이 y], from = 버스가 나타나는 거리, stop = 다 섰을 때 앞 끝까지의 거리, ms = 오는 데 걸리는 시간, see = 그 길을 보는 눈 */
function laneOf(points, { from, stop, ms, see }) {
  // 길을 촘촘히 나눈 점들 [x, y, z]과 거기까지의 거리
  const pts = []; const upTo = [0];
  for (let i = 0; i < points.length - 1; i += 1) {
    const [a, b, c, d] = [points[Math.max(0, i - 1)], points[i], points[i + 1], points[Math.min(points.length - 1, i + 2)]];
    const n = Math.max(6, Math.ceil(Math.hypot(b[0] - c[0], b[1] - c[1]) / .4));
    for (let k = 0; k < n; k += 1) pts.push([1, 2, 0].map((j) => catmull(a[j], b[j], c[j], d[j], k / n)));
  }
  pts.push([1, 2, 0].map((j) => points.at(-1)[j]));
  for (let i = 1; i < pts.length; i += 1) upTo.push(upTo[i - 1] + Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][2] - pts[i - 1][2]));
  /** 길을 따라 s(m) 간 곳 [x, y, z] */
  const roadAt = (s) => {
    const at = Math.min(Math.max(s, 0), upTo.at(-1) - 1e-6); let lo = 0; let hi = upTo.length - 1;
    while (hi - lo > 1) { const mid = (lo + hi) >> 1; if (upTo[mid] <= at) lo = mid; else hi = mid; }
    const t = (at - upTo[lo]) / (upTo[hi] - upTo[lo] || 1);
    return pts[lo].map((v, j) => v + (pts[hi][j] - v) * t);
  };
  /** 멀리 z인 곳까지의 길이 */
  const lengthTo = (z) => { const i = Math.max(1, pts.findIndex((p) => p[2] <= z)); const [a, b] = [pts[i - 1][2], pts[i][2]]; return upTo[i - 1] + clamp01((a - z) / (a - b)) * (upTo[i] - upTo[i - 1]); };

  /** 앞바퀴가 s에 있을 때의 버스: 앞바퀴 자리, 향한 쪽(yaw, 0 = 똑바로 나를 향함, + = 내 오른쪽으로 비스듬히), 오르막에 기댄 각(lean, + = 앞이 낮음), 앞바퀴를 꺾은 각(steer) */
  const poseAt = (s) => {
    const front = roadAt(s); const back = roadAt(s - BUS.base); const ahead = roadAt(s + 1.6);
    const yaw = Math.atan2(front[0] - back[0], back[2] - front[2]); const steer = Math.atan2(ahead[0] - front[0], front[2] - ahead[2]) - yaw;
    return { s, x: front[0], y: front[1], z: front[2], yaw, lean: Math.atan2(back[1] - front[1], BUS.base), steer: Math.max(-.5, Math.min(.5, steer * 1.5)) };
  };

  const T = ms / 1000; const end = lengthTo(stop + BUS.front); const spare = T - BRAKE.sec;
  const hurry = (end - lengthTo(from) - BRAKE_M - CRUISE * spare) / spare ** 2; // 길이 길면 먼 곳(작게 보이는 곳)에서만 더 빨리
  /** 서기까지 sec초 남았을 때 남은 거리 */
  const leftAt = (sec) => { const far = Math.max(0, sec - BRAKE.sec); return BRAKE_M * Math.min(1, sec / BRAKE.sec) ** BRAKE.ease + CRUISE * far + hurry * far * far; };
  const slowing = (sec) => (sec <= 0 || sec > BRAKE.sec ? 0 : (sec / BRAKE.sec) ** (BRAKE.ease - 2) * smooth((BRAKE.sec - sec) / .8) * (1 + .5 * smooth((1.1 - sec) / .6)));
  const dive = spring((t) => slowing(T - t), T + 3, { gain: .02 });
  const squat = spring((t) => (t > DOOR_SHUT / 1000 ? 1 : 0), DEPART_MS / 1000 + 1, { gain: -.014 });

  /**
   * 그 순간의 버스. kind: 'come' 들어옴 / 'stand' 서 있음 / 'go' 떠남, at = 그 일이 시작된 지 (ms)
   * pitch + = 앞이 숙여짐, roll + = 문 쪽이 내려감, door 0 닫힘 ~ 1 열림
   */
  function moment(kind, at) {
    if (kind === 'go') {
      const t = Math.max(0, at - DOOR_SHUT) / 1000; const shut = 1 - smooth(at / DOOR_SHUT);
      return { ...poseAt(end + .5 * PULL * t * t * smooth(.35 + t)), pitch: squat(at / 1000), roll: KNEEL * shut, door: shut, right: false, left: true, brake: at < DOOR_SHUT };
    }
    const stood = kind === 'stand'; const sec = stood ? 0 : Math.max(0, T - at / 1000); const p = poseAt(end - leftAt(sec));
    return {
      ...p, steer: p.steer * smooth(sec * 2), pitch: dive(stood ? T + at / 1000 : at / 1000), roll: stood ? KNEEL * smooth((at - 250) / 900) : 0, door: stood ? smooth((at - 420) / DOOR_MS) : 0,
      right: sec < BRAKE.sec, left: false, brake: sec < BRAKE.sec,
    };
  }

  /** 다 섰을 때 앞 전광판이 무대의 어디에 있나 — 힌트 테두리와 읽어 주기 자리 (CSS) */
  const led = (() => {
    const m = moment('stand', SETTLED_MS); const [c, s] = [Math.cos(m.yaw), Math.sin(m.yaw)]; const ahead = BUS.front - .22;
    const seen = [-1, 1].flatMap((side) => [2.47, 2.84].map((up) => see(m.x + side * c + ahead * s, m.y + up, m.z + side * s - ahead * c)));
    const [xs, ys] = [0, 1].map((j) => seen.map((p) => p[j])); const pct = (v, of) => `${(v / of) * 100}%`; const [x, y] = [Math.min(...xs), Math.min(...ys)];
    return { left: pct(x, CAM.W), top: pct(y, CAM.H), width: pct(Math.max(...xs) - x, CAM.W), height: pct(Math.max(...ys) - y, CAM.H) };
  })();
  /** 3D를 못 쓰는 컴퓨터: 다 선 버스를 무대 크기로 찍은 그림이 같은 길을 같은 빠르기로 오게 하는 키프레임 (앞면 아래 가운데를 그 순간의 자리로 옮기고 크기를 맞춤) */
  const flatCome = () => {
    const front = (at) => { const m = moment('come', at); const p = [m.x + Math.sin(m.yaw) * BUS.front, m.z - Math.cos(m.yaw) * BUS.front]; const [x, y] = see(p[0], m.y, p[1]); return { x, y, tall: y - see(p[0], m.y + 1, p[1])[1] }; };
    const last = front(ms);
    return Array.from({ length: 41 }, (_, i) => { const p = front((i / 40) * ms); const k = p.tall / last.tall; return { transformOrigin: '0 0', transform: `translate(${((p.x - k * last.x) / CAM.W) * 100}%, ${((p.y - k * last.y) / CAM.H) * 100}%) scale(${k})` }; });
  };
  return { ms, end, moment, see, led, flatCome };
}

export const PAINTED = laneOf(PAINTED_LANE, { from: 205, stop: 7.6, ms: 7400, see: viewOf(CAM) });
export const TOWN = laneOf(TOWN_LANE, { from: 80, stop: NOSE, ms: 6600, see: viewOf(TOWN_VIEW.cam, TOWN_VIEW.turn) });
