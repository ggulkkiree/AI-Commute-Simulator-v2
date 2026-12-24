import { useEffect, useRef } from 'react';
import { CRUISE, SEE, dropStop, extendRoad, nextSpeed, placeStop, roadAt, stopDistance, trimRoad, wayOf } from '../../engine/busView.js';

// 연습 버스의 창밖: 달리는 동안 끝없이 지나가고, 정류장마다 안내판의 작은 그림과 같은 건물·표지판이 나옴 (글을 못 읽어도 어디인지 알게)
// - 몇 초 달릴지는 장면(타이머)이 정하므로 정류장은 곧 닿을 때 저 앞쪽에 놓음: 설 곳이면 그 앞까지 달려가 부드럽게 서고, 아니면 지나감
// - 움직임 줄이기: 흐르지 않고 구간·정류장마다 한 번씩만 바뀜
const STOP_SEC = 2.6; // 달리다가 완전히 설 때까지
const AHEAD = { stop: 42, soon: 28, pass: 16, calm: 10 }; // 그 정류장의 건물을 놓을 자리 (버스에서 m)

/** next = 이번 정류장 { id, name, goal }, soon = 안 서고 지나갈 정류장이 곧 나옴, arriving·stops = 정류장에 닿음·거기에 섬 */
export function useStreet({ rootRef, start, next, running, soon, arriving, stops, legKey, paused }) {
  const cabinRef = useRef(null);
  const world = useRef(null);
  world.current ??= { road: roadAt(start.id, start.name), pos: 0, v: 0, sec: 0, stop: null, halt: false, brake: false };
  const now = useRef({});
  now.current = { paused, way: wayOf(next.id) };
  const inside = running || arriving;
  const calm = () => Boolean(rootRef.current?.closest('.stage--reduce-motion')) || matchMedia('(prefers-reduced-motion: reduce)').matches;
  const draw = (dt = 0) => { const w = world.current; cabinRef.current?.draw(w.pos, w.road.items, calm() ? 0 : w.sec, calm() ? null : w.v, dt); }; // dt 0 = 쉬는 중 (흔들림도 멈춤)
  const fill = () => { const w = world.current; extendRoad(trimRoad(w.road, w.pos), w.pos + SEE, now.current.way); };
  const place = (ahead) => { const w = world.current; w.stop = placeStop(w.road, w.pos + ahead, next, calm() ? null : w.sec); };

  useEffect(() => { // 새 구간
    if (!running) return;
    const w = world.current;
    const left = Boolean(w.legKey) && w.legKey !== legKey;
    if (left) Object.assign(w, { stop: null, halt: false, brake: false });
    w.legKey = legKey;
    if (!calm()) return;
    if (left) w.pos += 60;
    fill(); draw();
  }, [running, legKey]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => { // 그냥 지나갈 정류장은 조금 먼저 놓아 멀리서부터 보이게
    const w = world.current;
    if (calm()) return;
    if (soon) { if (!w.stop) place(AHEAD.soon); } else if (w.stop && running && !arriving) { dropStop(w.stop, w.sec); w.stop = null; } // 그 사이에 벨을 누르거나 시간이 늘면 도로 거둠
  }, [soon]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => { // 정류장에 닿음
    if (!arriving) return;
    const w = world.current;
    if (calm()) { w.pos += 60; fill(); place(AHEAD.calm); w.pos = w.stop.at; draw(); return; }
    if (stops) { place(AHEAD.stop); w.halt = true; } else if (!w.stop) place(AHEAD.pass);
  }, [arriving, legKey]); // eslint-disable-line react-hooks/exhaustive-deps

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
        if (w.halt && w.stop.at - w.pos <= stopDistance(w.v, STOP_SEC)) w.brake = true;
        const v0 = w.v;
        w.v = nextSpeed(w.v, { stopping: w.brake, moving: true, dt, stopSec: STOP_SEC });
        w.pos += ((v0 + w.v) / 2) * dt;
        w.sec += dt;
      }
      fill(); draw(d.paused ? 0 : dt);
      raf = requestAnimationFrame(frame);
    };
    raf = requestAnimationFrame(frame);
    return () => cancelAnimationFrame(raf);
  }, [inside]); // eslint-disable-line react-hooks/exhaustive-deps

  /** 지금부터 정류장 앞에 완전히 설 때까지 걸리는 시간(ms). 설 곳을 놓은 다음에 물어봄 */
  const stopMs = () => {
    const w = world.current;
    if (!w.halt) return 1800;
    const run = Math.max(0, w.stop.at - w.pos - stopDistance(w.v, STOP_SEC));
    return (run / Math.max(w.v, CRUISE * .7) + (w.v / CRUISE) * STOP_SEC) * 1000 + 150;
  };
  return { cabinRef, stopMs };
}
