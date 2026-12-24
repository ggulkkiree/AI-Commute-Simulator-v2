import { useEffect, useRef } from 'react';
import { SEE, drive, dropStop, extendRoad, placeStop, roadAt, trimRoad, wayOf } from '../../engine/busView.js';

// 연습 버스의 창밖: 달리는 동안 끝없이 지나가고, 정류장마다 안내판의 작은 그림과 같은 건물·표지판이 나옴 (글을 못 읽어도 어디인지 알게)
// - 몇 초 달릴지는 장면(타이머)이 정하므로 정류장은 곧 닿을 때 저 앞쪽에 놓음: 설 곳이면 그 앞까지 달려가 부드럽게 서고, 아니면 지나감
// - 다 왔는지는 창밖의 버스에게 물어봄(arrived): 느린 컴퓨터에서도 달리는 중에 문이 열리지 않음
// - 움직임 줄이기: 흐르지 않고 구간·정류장마다 한 번씩만 바뀜
const STOP_SEC = 2.6; // 달리다가 완전히 설 때까지
const STAND_SEC = .3; // 선 다음 몸이 제자리로 돌아올 때까지
const PASS_SEC = 2.2; // 안 서는 정류장도 적어도 이만큼은 '지나가요'
const PAST = 8; // 그 정류장 앞을 이만큼(m) 지나면 다 지나간 것
const CALM_SEC = 2; // 움직임 줄이기: 정류장 그림을 보여 주는 시간 (쉬는 동안은 세지 않음)
const AHEAD = { stop: 42, pass: 28, calm: 10 }; // 그 정류장의 건물을 놓을 자리 (버스에서 m)
const QUIET = matchMedia('(prefers-reduced-motion: reduce)');

/** next = 이번 정류장 { id, name, goal }, soon = 안 서고 지나갈 정류장이 곧 나옴, arriving·stops = 정류장에 닿음·거기에 섬 */
export function useStreet({ rootRef, start, next, running, soon, arriving, stops, legKey, paused }) {
  const cabinRef = useRef(null);
  const world = useRef(null);
  world.current ??= { road: roadAt(start.id, start.name), pos: 0, v: 0, sec: 0, stop: null, halt: null, brake: false, since: 0, wait: 0, stood: null, quiet: false };
  const now = useRef({});
  now.current = { paused, way: wayOf(next.id) };
  const inside = running || arriving;
  const calm = () => QUIET.matches || Boolean(rootRef.current?.closest('.stage--reduce-motion'));
  const draw = (dt = 0) => { const w = world.current; cabinRef.current?.draw(w.pos, w.road.items, calm() ? 0 : w.sec, calm() ? null : w.v, dt); };
  const fill = () => { const w = world.current; extendRoad(trimRoad(w.road, w.pos), w.pos + SEE, now.current.way); };
  const place = (ahead) => { const w = world.current; w.stop = placeStop(w.road, w.pos + ahead, next, calm() ? null : w.sec); };
  const stand = () => { const w = world.current; Object.assign(w, { pos: w.stop.at, halt: w.stop.at, v: 0, brake: true, stood: w.sec }); }; // 그 정류장에 이미 서 있음

  useEffect(() => { // 새 구간: 서 있던 정류장을 떠남
    if (!running) return;
    const w = world.current;
    const left = w.legKey !== legKey;
    if (left) {
      if (w.halt != null) w.pos = Math.max(w.pos, w.halt); // 다 서기 전에 문이 열렸더라도 그 정류장에서 떠남
      Object.assign(w, { legKey, stop: null, halt: null, brake: false, stood: null });
    }
    if (!calm()) return;
    if (left) w.pos += 60; // 지난 정류장이 창밖에 남아 있지 않게
    fill(); draw();
  }, [running, legKey]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => { // 그냥 지나갈 정류장은 조금 먼저 놓아 멀리서부터 보이게
    const w = world.current;
    if (calm()) return;
    if (soon) { if (!w.stop) place(AHEAD.pass); } else if (w.stop && running && !arriving) { dropStop(w.stop, w.sec); w.stop = null; } // 그 사이에 벨을 누르거나 시간이 늘면 도로 거둠
  }, [soon]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => { // 정류장에 닿음
    if (!arriving) return;
    const w = world.current;
    w.since = w.sec; w.wait = 0;
    if (calm()) { w.pos += 60; fill(); place(AHEAD.calm); if (stops) stand(); else w.pos = w.stop.at; draw(); return; }
    if (stops) { place(AHEAD.stop); w.halt = w.stop.at; } else if (!w.stop) place(AHEAD.pass);
  }, [arriving, legKey]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    if (!inside) return undefined;
    let raf = 0;
    let prev = performance.now();
    world.current.quiet = calm();
    fill(); draw();
    const frame = (t) => {
      const w = world.current;
      const dt = Math.max(0, Math.min(.25, (t - prev) / 1000));
      prev = t;
      raf = requestAnimationFrame(frame);
      if (now.current.paused) return; // 쉬는 중: 그림은 그대로
      w.wait += dt;
      const quiet = calm();
      if (quiet && !w.quiet) { // 버스 안에서 '움직임 줄이기'를 켬: 흐르던 창밖을 볼 것(닿는 중인 정류장 / 길 가운데)에서 멈춤
        if (!w.stop) w.pos += 60; else if (w.halt != null) stand(); else w.pos = w.stop.at;
        fill(); draw();
      }
      w.quiet = quiet;
      if (quiet) return;
      drive(w, dt, STOP_SEC);
      w.sec += dt;
      if (w.brake && w.v === 0) w.stood ??= w.sec;
      fill(); draw(dt);
    };
    raf = requestAnimationFrame(frame);
    return () => cancelAnimationFrame(raf);
  }, [inside]); // eslint-disable-line react-hooks/exhaustive-deps

  /** 창밖에서도 다 왔나: 설 곳이면 완전히 섰을 때, 안 서는 곳이면 뒤로 지나갔을 때 */
  const arrived = () => {
    const w = world.current;
    if (calm() || !w.stop) return w.wait > CALM_SEC;
    return w.halt != null ? w.stood != null && w.sec - w.stood >= STAND_SEC : w.sec - w.since >= PASS_SEC && w.pos >= w.stop.at + PAST;
  };
  return { cabinRef, arrived };
}
