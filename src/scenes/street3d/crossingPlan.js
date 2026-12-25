// 횡단보도 앞에 선 내 눈과 길의 자리 — 순수 계산 (three.js 없음). 3D 길(crossing.js)과, 3D를 못 쓰는 컴퓨터의 그림 길(walk/CrossingStill.jsx)이 같은 자리를 씀
// - 자리: x = 내 오른쪽(횡단보도 가운데가 0), d = 길 건너 쪽 (m), 높이 0 = 인도
import { CURB, roadOf, SIGNAL, ZEBRA } from '../../engine/realSize.js';
import { middleOf } from './traffic.js';

export const CAM = { W: 1280, H: 720, f: 950, h: 1.5, yh: 262 };
export const NEAR = 3.6;                                    // 내 앞의 연석까지
export const POLE = ZEBRA.half + .5;                        // 신호등: 횡단보도 바로 옆
export const farOf = (lanes) => NEAR + roadOf(lanes).width; // 건너편 연석까지
export const WALK_MS = 3400;                                // 건너는 모습
export const WALK_M = 8.2;                                  // 그동안 걸어 나가는 거리

/** 그 자리가 보이는 무대의 점과 그곳 1m의 크기 (px) */
const seen = (x, up, d) => { const k = CAM.f / d; return { x: CAM.W / 2 + x * k, y: CAM.yh + (CAM.h - up) * k, k }; };
/** 건너편 신호등 머리 — 크게 보여 주는 창의 꼬리표가 가리킴 */
export const poleAt = (lanes) => seen(POLE, SIGNAL.up + SIGNAL.tall / 2, farOf(lanes) + .55);
/** 제 차로를 달리는 차(traffic.js)의 가운데 아래, 바퀴가 닿은 찻길 */
export const carAt = (lanes, c) => seen(middleOf(c), -CURB, NEAR + roadOf(lanes).half - c.lane.at);
