import { useEffect, useRef } from 'react';
import { addStop, createRoad, extendRoad, nextSpeed, sceneryOf, stopDistance, trimRoad, SEE } from '../../engine/busView.js';

// 연습 버스의 창밖: 달리는 동안 끝없이 지나가고, 서야 하면 정류장 앞에서 부드럽게 섬
// - 몇 초 달릴지는 장면(타이머)이 정하므로 정류장은 '도착 중'이 되는 순간 앞쪽에 놓음
// - 움직임 줄이기: 흐르지 않고 구간·정류장마다 한 번씩만 바뀜
export function useStreet({ rootRef, startName, running, arriving, stops, atName, atGoal, sceneryId, legKey, paused, stopSec }) {
  const cabinRef = useRef(null);
  const world = useRef(null);
  world.current ??= { road: addStop(createRoad(), 0, startName), pos: 0, v: 0, sec: 0 };
  const now = useRef({});
  now.current = { paused, stopping: arriving && stops, scenery: sceneryOf(sceneryId) };
  const inside = running || arriving;
  const calm = () => Boolean(rootRef.current?.closest('.stage--reduce-motion')) || matchMedia('(prefers-reduced-motion: reduce)').matches;
  const draw = (dt = 0) => { const w = world.current; cabinRef.current?.draw(w.pos, w.road.items, calm() ? 0 : w.sec, calm() ? null : w.v, dt); }; // dt 0 = 쉬는 중 (흔들림도 멈춤)
  const fill = () => { const w = world.current; extendRoad(trimRoad(w.road, w.pos), w.pos + SEE, now.current.scenery); };

  useEffect(() => { // 정류장이 다가옴
    if (!arriving) return;
    const w = world.current;
    addStop(w.road, w.pos + (calm() ? 0 : stops ? stopDistance(w.v, stopSec) : 16), atName, atGoal, w.sec);
    if (calm()) draw();
  }, [arriving, atName]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => { // 움직임 줄이기: 새 구간이면 다른 거리로
    if (!running || !calm()) return;
    const w = world.current;
    if (w.legKey && w.legKey !== legKey) w.pos += 60;
    w.legKey = legKey;
    fill(); draw();
  }, [running, legKey]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    if (!inside || calm()) return undefined;
    let raf = 0;
    let prev = performance.now();
    const frame = (t) => {
      const w = world.current;
      const d = now.current;
      const dt = Math.min(.25, (t - prev) / 1000);
      prev = t;
      if (!d.paused) {
        const v0 = w.v;
        w.v = nextSpeed(w.v, { stopping: d.stopping, moving: true, dt, stopSec });
        w.pos += ((v0 + w.v) / 2) * dt;
        w.sec += dt;
      }
      fill(); draw(d.paused ? 0 : dt);
      raf = requestAnimationFrame(frame);
    };
    raf = requestAnimationFrame(frame);
    return () => cancelAnimationFrame(raf);
  }, [inside]); // eslint-disable-line react-hooks/exhaustive-deps
  return cabinRef;
}
