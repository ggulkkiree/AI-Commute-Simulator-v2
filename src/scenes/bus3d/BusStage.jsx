import { useEffect, useRef, useState } from 'react';
import { sfx } from '../../ui/sfx.js';
import { APPROACH_MS, BUS, busMoment, CAM, project, SETTLED_MS, WALL } from './road.js';
import './busStage.css';

// 정류장 그림 위에 겹치는 3D 버스 (three.js는 이 장면에서만 받음)
// - act: 'hide' 아직 안 옴 / 'come' 들어오는 중 / 'stand' 서 있음 / 'go' 떠나는 중. actKey가 바뀌면 처음부터
// - 3D를 못 쓰는 컴퓨터(또는 아직 못 받음)면 onFlat(true) → 부르는 쪽이 예전 그림 버스를 보여 줌
// - 움직임 줄이기(calm): 다가오는 모습 없이 서 있는 버스만
let toolsPromise = null;
const loadTools = () => { toolsPromise ??= import('./busModel.js').catch((e) => { toolsPromise = null; throw e; }); return toolsPromise; };
/** 정류장에 가기 전에 미리 받아 두기 */
export const warmBus = (types = ['trunk']) => loadTools().then((t) => Promise.all(types.map((x) => t.loadBus(x)))).catch(() => null);

export default function BusStage({ bus, act, actKey, sky = null, onFlat }) {
  const ref = useRef(null);
  const live = useRef({}); live.current = { bus, act, sky };
  const since = useRef({ key: null, act: null, at: 0 });
  const [ready, setReady] = useState(false);
  const world = useRef(null);
  const rain = sky === 'rain';

  useEffect(() => { // 무대 만들기 (장면에 들어올 때 한 번)
    let dead = false; let weak = false; let stage = null; let model = null; let raf = 0; let fit = null;
    const canvas = ref.current;
    const calm = Boolean(canvas.closest('.stage--reduce-motion')) || matchMedia('(prefers-reduced-motion: reduce)').matches;
    const fail = () => { if (!dead) onFlat?.(true); };
    (async () => {
      const tools = await loadTools();
      if (tools.isWeak()) { fail(); return; }
      const [gltf] = await tools.loadBus(live.current.bus?.busType);
      if (dead) return;
      stage = tools.makeStage(canvas, { rain }); model = tools.makeBus(gltf);
      stage.scene.add(model.root); model.root.visible = false;
      stage.scene.add(tools.makeWall(WALL));
      world.current = { stage, model, tools, dirty: true };
      fit = tools.fitStage(stage, canvas, CAM, () => { if (world.current) world.current.dirty = true; }, () => { weak = true; });
      let prev = 0; let seen = '';
      const loop = (now) => {
        raf = requestAnimationFrame(loop);
        const w = world.current; const { act: a, sky: k } = live.current;
        if (!w || !w.set) return;
        const ms = performance.now() - since.current.at;
        const kind = a === 'come' || a === 'go' ? a : 'stand';
        const wet = k === 'rain';
        const moving = a === 'come' || a === 'go' || (a === 'stand' && ms < SETTLED_MS) || wet;
        const blink = (now % 760) < 400;
        const sign = `${a}|${blink}`;
        if (a !== 'hide' && !moving && !w.dirty && sign === seen) return;   // 서 있을 때는 깜빡이가 바뀔 때만 다시 그림
        seen = sign; w.dirty = false;
        w.model.root.visible = a !== 'hide';
        if (a !== 'hide') w.model.pose(calm ? busMoment('stand', SETTLED_MS) : busMoment(kind, ms), now, { rain: wet && !calm });
        stage.draw();
        // 버벅이는 컴퓨터: 조금씩 작게 그림
        const took = now - prev; prev = now;
        if (moving) fit.watch(took);
        if (weak && a !== 'come' && a !== 'go') fail(); // 느린 컴퓨터: 버스가 움직이지 않을 때 그림 버스로 바꿈
      };
      raf = requestAnimationFrame(loop);
      if (import.meta.env.DEV) window.__bus3d = world.current;
      setReady(true); onFlat?.(false);
    })().catch(fail);
    return () => { dead = true; cancelAnimationFrame(raf); fit?.stop(); model?.dispose(); stage?.dispose(); world.current = null; };
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  if (since.current.key !== actKey || since.current.act !== act) since.current = { key: actKey, act, at: performance.now() };

  useEffect(() => { // 이번에 오는 버스의 색·번호
    const w = world.current;
    if (!ready || !w || !bus) return undefined;
    let dead = false;
    w.tools.loadBus(bus.busType).then(([, wrap]) => {
      if (dead || !world.current) return;
      w.model.set({ number: bus.number, dest: bus.headsign, type: bus.busType, crowded: Boolean(bus.crowded), wrap }); w.set = true; w.dirty = true;
    }).catch(() => onFlat?.(true));
    return () => { dead = true; };
  }, [ready, bus?.number, bus?.headsign, bus?.busType, bus?.crowded]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { if (world.current) world.current.dirty = true; }, [act, actKey]);
  useEffect(() => { // 멀리서 오는 엔진 소리 → 끼익 서고 → 떠남
    if (act === 'hide') { sfx.loop('engine', 0); return undefined; }
    if (act === 'stand') { sfx.loop('engine', .22); return undefined; }
    const come = act === 'come'; const t0 = performance.now(); const long = come ? 5400 : 2700; let braked = false;
    const t = setInterval(() => {
      const k = Math.min(1, (performance.now() - t0) / long); sfx.loop('engine', come ? .05 + .6 * k * k * (k > .82 ? 1 - (k - .82) * 3.4 : 1) : .35 + .5 * Math.sin(Math.min(1, k * 1.25) * Math.PI) * (1 - k * .5));
      if (come && k > .80 && !braked) { braked = true; sfx.play('brake'); } if (k >= 1) { clearInterval(t); if (!come) sfx.loop('engine', 0); }
    }, 90);
    return () => clearInterval(t);
  }, [act, actKey]);
  useEffect(() => () => sfx.loop('engine', 0), []);

  return <canvas ref={ref} className="bus-stage" aria-hidden="true" />;
}

/** 다 섰을 때 앞 전광판이 무대의 어디에 있나 (%) — 힌트 테두리와 이름표 자리 */
export const LED_BOX = (() => {
  const m = busMoment('stand', SETTLED_MS); const cos = Math.cos(m.yaw); const sin = Math.sin(m.yaw);
  const at = (side, up, ahead) => project(m.x + side * cos + ahead * sin, up, m.z + side * sin - ahead * cos);
  const pts = [-1, 1].flatMap((s) => [2.47, 2.84].map((h) => at(s * 1.0, h, BUS.front - .22)));
  const xs = pts.map((p) => p[0]); const ys = pts.map((p) => p[1]);
  const [x0, x1, y0, y1] = [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)];
  return { left: `${(x0 / CAM.W) * 100}%`, top: `${(y0 / CAM.H) * 100}%`, width: `${((x1 - x0) / CAM.W) * 100}%`, height: `${((y1 - y0) / CAM.H) * 100}%` };
})();
export { APPROACH_MS };
