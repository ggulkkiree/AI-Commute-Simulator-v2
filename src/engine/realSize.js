// 거리의 실제 크기 (m) — 걷는 동네·횡단보도·정류장·버스 창밖·문 밖의 3D가 모두 이 숫자만 씀 (순수 데이터·계산)
// 2026-12-25 선생님: '버스가 차선을 밟고 다니거나 차선보다 더 넓어'. 장면마다 길 너비를 따로 정한 것이 원인이라 한곳으로 모음
// 크기를 바꿀 때는 여기만 고치면 됨. 어긋나면 tests/engine/realSize.test.js · tests/scenes/townPlan.test.js 가 알려 줌

// ── 길 ──
export const LANE = 3.25;                         // 차로 너비 (도시의 버스 다니는 길 3.0~3.5)
export const EDGE = .5;                           // 바깥 차로 끝에서 연석까지
export const WALK = 4;                            // 인도 너비
export const CURB = .15;                          // 인도가 찻길보다 높은 만큼
export const LOW = .02;                           // 횡단보도 앞에서 턱을 낮춘 높이
export const LINE = .12;                          // 선 굵기
export const DASH = { on: 3, step: 8 };           // 차로 사이 점선: 칠한 길이, 되풀이
/** 횡단보도: 반 너비, 흰 줄 두께와 되풀이, 정지선까지 거리와 정지선 두께, 턱을 낮추는 길이 */
export const ZEBRA = { half: 2, bar: .5, step: 1, clear: 2, stop: .4, ramp: 1.2 };

/** 차로가 lanes개인 길의 단면. 가운데가 0이고, + 쪽 차로의 차는 앞으로(dir 1), - 쪽은 거꾸로(dir -1) 감 = 우측통행 */
export function roadOf(lanes) {
  const side = (lanes / 2) * LANE;
  return {
    half: side + EDGE, width: 2 * (side + EDGE),
    lanes: Array.from({ length: lanes }, (_, i) => { const at = (i + .5) * LANE - side; return { at, dir: Math.sign(at) }; }),
    center: lanes >= 4 ? [-.14, .14] : [0],       // 중앙선 (노랑)
    dashes: Array.from({ length: lanes - 1 }, (_, i) => (i + 1) * LANE - side).filter((at) => Math.abs(at) > .01),
    edges: [-side, side],                         // 길 가장자리 선
  };
}
/** 너비 w인 길을 건너는 횡단보도의 흰 줄이 시작하는 자리들 (양쪽 여백이 같게) */
export function zebraBars(w) {
  const n = Math.floor((w - .6 - ZEBRA.bar) / ZEBRA.step) + 1; const from = (w - (n - 1) * ZEBRA.step - ZEBRA.bar) / 2;
  return Array.from({ length: n }, (_, i) => from + i * ZEBRA.step);
}

// ── 버스와 차 (모형의 실제 크기: public/models/*.glb) ──
/** 버스: 길이, 차체 너비, 거울까지 너비, 앞 끝~앞바퀴, 앞바퀴~뒷바퀴, 바퀴 반지름, 앞 끝~앞문 가운데 */
export const BUS = { length: 10.6, width: 2.49, mirrors: 2.84, front: 2.62, base: 5.3, wheel: .475, door: 1.21 };
export const CARS = { hatch: { length: 4.06, width: 1.75 }, sedan: { length: 4.66, width: 1.79 }, van: { length: 4.86, width: 1.87 }, truck: { length: 4.96, width: 2 } };

// ── 정류장 ──
/** 선 버스와 연석 사이, 표지판에서 버스 앞 끝까지, 기다리는 자리(표지판에서 · 연석에서), 횡단보도에서 떨어뜨리는 거리 (도로교통법: 10m) */
export const STOP = { gap: .45, nose: 2.65, wait: 9.6, back: 1.15, clear: 10 };

// ── 사람과 길가의 것 ──
export const PERSON = 1.7;
export const SIGNAL = { wide: .4, tall: .86, up: 2.5 };                                    // 보행 신호등: 너비, 높이, 아래 끝의 높이
export const LAMP = { main: { tall: 8.5, arm: 2.2 }, side: { tall: 6, arm: 1.5 } };          // 가로등: 큰길, 작은 길
/** 건물 앞모습 그림(public/town/front)의 너비: 문 높이가 2.1~2.8m가 되게 잰 값. 성문·시청·성당처럼 큰 건물은 큰 대로 */
export const FRONT = {
  apartment: 12.5, villa: 10.5, bakery: 10, cafe: 7.4, library: 11.5, store: 8, pharmacy: 7.4, bank: 10, public: 11.5, community: 12, shop: 6.8, hanok: 10.5, hanok2: 11.5, laundry: 6.4,
  church: 14, cityhall: 18, factory: 13, market: 11, station: 14, gate: 16, village: 14, park: 10, pavilion: 13,
};
