import { useLayoutEffect, useRef, useState } from 'react';
import { carAt } from '../street3d/crossingPlan.js';
import { crossingLanes, makeTraffic, stepTraffic, warmTraffic } from '../street3d/traffic.js';

// 3D를 못 쓰는 컴퓨터의 횡단보도: 3D 길을 찍어 둔 그림 위로 옆모습 차 그림이 3D와 같은 차로, 같은 규칙(traffic.js)으로 달림
// 그림은 scripts/scenes/stop-views.html 로 다시 찍음 (길이나 차 모습이 바뀌면)
const URL0 = import.meta.env.BASE_URL;
const CAR = { w: 600, h: 300, ground: 265, k: 100 }; // 차 그림의 크기, 바퀴가 닿는 줄, 1m의 크기 (찍을 때와 같은 값)

/** go = 초록불, hold = 차가 서 있어야 함(초록불이거나 곧 초록불), still = 잠시 멈춤, calm = 움직임 줄이기 */
export default function CrossingStill({ lanes, go, hold, still, calm }) {
  const box = useRef(null); const live = useRef({}); live.current = { hold, still };
  const [flow] = useState(() => warmTraffic(makeTraffic(crossingLanes(lanes), { seed: 1 + Math.floor(Math.random() * 900) }), () => hold));
  const was = useRef(hold);
  useLayoutEffect(() => {
    const cars = [...box.current.children];
    const put = () => flow.cars.forEach((c, i) => {
      const p = carAt(lanes, c); const s = p.k / CAR.k; // 그림 속 차는 왼쪽을 봄 → 오른쪽으로 가는 차는 뒤집음
      cars[i].style.transform = `translate(${(p.x - CAR.w / 2) / 16}em, ${(p.y - CAR.ground) / 16}em) scale(${c.lane.dir > 0 ? -s : s}, ${s})`;
    });
    if (calm && was.current !== hold) warmTraffic(flow, () => hold, 9); // 움직임 줄이기: 신호가 바뀌면 차들이 옮겨 가 있음
    was.current = hold; put(); if (calm) return undefined;
    let prev = 0; let raf = 0;
    const loop = (t) => { raf = requestAnimationFrame(loop); const dt = prev ? Math.min(.05, (t - prev) / 1000) : 0; prev = t; if (live.current.still) return; stepTraffic(flow, dt, () => live.current.hold); put(); };
    raf = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(raf);
  }, [calm, calm && hold]); // eslint-disable-line react-hooks/exhaustive-deps

  return (
    <>
      <img className="crossing__bg" src={`${URL0}images/scenes/v4/crossing-${lanes}-${go ? 'green' : 'red'}.webp`} alt="" draggable="false" />
      <div className="crossing__cars" ref={box} aria-hidden="true">
        {flow.cars.map((c, i) => <img key={i} src={`${URL0}images/scenes/v4/car-${c.kind}-${c.tint}.webp`} alt="" draggable="false" style={{ width: `${CAR.w / 16}em`, height: `${CAR.h / 16}em`, transformOrigin: `50% ${(CAR.ground / CAR.h) * 100}%` }} />)}
      </div>
    </>
  );
}
