import { useEffect, useRef, useState } from 'react';
import TurnCards from '../../ui/TurnCards.jsx';
import { Standing, Walking } from './SignalWidget.jsx';
import WeatherFall from '../../ui/WeatherFall.jsx';
import { sfx, useLoop } from '../../ui/sfx.js';
import './crossingView.css';

// 횡단보도 앞에 선 1인칭 화면 (선생님 2026-12-24: '한 장면 한 장면에 녹여내서', '턴제 느낌으로')
// 지도에서 횡단보도에 닿으면 이 화면으로 바뀌어 [기다려요] / [건너요]를 고름. 판단·기록은 WalkScene
// - 빨간불에는 차가 지나가고, 초록불에는 차가 정지선에 서 있음 → 왜 기다리는지 눈으로 봄
// - 길과 차는 실제 크기의 3D (street3d/crossing.js, 선생님 2026-12-25 '차가 인도로 다님', '반대편이 너무 가까워'). 건너면 정말 앞으로 걸어 나감
// - 신호등은 진짜 거리(17m)에 작게 있고, 잘 보이게 옆에 크게 비춰 줌. 3D를 못 쓰는 컴퓨터에서는 예전 그림(flat)
const URL0 = import.meta.env.BASE_URL;
const CARS = [['near', 0, 0], ['far', .7, 1], ['near', 1.9, 2], ['far', 2.6, 0]]; // 그림일 때 [차선, 늦게 오는 초, 색]
const LOAD_MS = 4000;
let toolsPromise = null;
const loadTools = () => { toolsPromise ??= import('../street3d/crossing.js').catch((e) => { toolsPromise = null; throw e; }); return toolsPromise; };
/** 걷기 시작할 때 미리 받아 두기 */
export const warmCrossing = () => loadTools().then((t) => t.loadCrossing()).catch(() => null);

export default function CrossingView({ phase = 'red', remain = null, soon = false, ask = false, askKey = '', walking = false, still = false, colored = false, sky = null, help = 0, onPick }) {
  const go = phase !== 'red';
  const canvas = useRef(null); const view = useRef(null);
  const live = useRef(null); live.current = { go, hold: go || soon, walking, still };
  const [flat, setFlat] = useState(null); // null 받는 중 / false 3D / true 그림
  const [pole, setPole] = useState(null); // 멀리 있는 진짜 신호등이 보이는 자리
  useEffect(() => {
    let dead = false; const el = canvas.current;
    const late = setTimeout(() => setFlat((x) => x ?? true), LOAD_MS);
    const calm = Boolean(el.closest('.stage--reduce-motion')) || matchMedia('(prefers-reduced-motion: reduce)').matches;
    loadTools().then(async (t) => {
      const v = await t.makeCrossing(el, { rain: sky === 'rain' || sky === 'snow', calm, floorLight: colored, go: live.current.hold, onWeak: () => setFlat(true) });
      if (dead) { v.dispose(); return; }
      view.current = v; v.set(live.current); setPole(t.poleAt()); setFlat((x) => x ?? false);
      if (import.meta.env.DEV) window.__cross3d = v;
    }).catch(() => { if (!dead) setFlat(true); });
    return () => { dead = true; clearTimeout(late); view.current?.dispose(); view.current = null; };
  }, []); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { view.current?.set({ go, hold: go || soon, walking, still }); }, [go, soon, walking, still]);
  useLoop('road', still ? 0 : go ? .25 : .95); useLoop('rain', sky === 'rain' ? 1 : 0);
  useEffect(() => { // 초록불 동안 삐빅삐빅, 건너는 동안 발걸음
    if (!go || still) return undefined;
    sfx.play('signal'); const a = setInterval(() => sfx.play('signal'), 900); let n = 0; const b = walking ? setInterval(() => { n += 1; sfx.play('step', { n }); }, 330) : 0;
    return () => { clearInterval(a); clearInterval(b); };
  }, [go, still, walking]);

  return (
    <section className={`crossing is-${phase} ${flat ? '' : 'is-3d'} ${flat === null ? 'is-loading' : ''} ${walking ? 'is-walking' : ''} ${still ? 'is-still' : ''}`} aria-label="횡단보도 앞">
      <div className="crossing__view">
        {flat ? <img className="crossing__bg" src={`${URL0}images/scenes/v4/crossing.webp`} alt="" draggable="false" /> : <canvas ref={canvas} className={`crossing__stage ${flat === false ? 'is-ready' : ''}`} aria-hidden="true" />}
        {flat ? <WeatherFall id={sky} part="tint" /> : <i className={`street-light is-${sky}`} aria-hidden="true" />}
        {!flat && pole && ( // 멀리 있는 신호등 → 크게 비춘 창
          <svg className="crossing__zoom" viewBox="0 0 1280 720" aria-hidden="true">
            <path d={`M${pole[0] + 20} ${pole[1] - 34} L918 122 V300 L${pole[0] + 20} ${pole[1] + 36} Z`} /><rect x={pole[0] - 23} y={pole[1] - 42} width="46" height="84" rx="10" />
          </svg>
        )}
        <span className="crossing__light" role="status" aria-label={go ? (phase === 'flash' ? '초록불이 깜빡여요' : '초록불') : '빨간불'} data-spot="walk-signal">
          <span className={`crossing__lamp is-red ${go ? '' : 'is-on'}`}><Standing /></span>
          <span className={`crossing__lamp is-green ${go ? 'is-on' : ''}`}><Walking />{go && remain != null && <b>{remain}</b>}</span>
        </span>
        {flat && !go && CARS.map(([lane, late, tint], i) => (
          <img key={i} className={`crossing__car is-${lane}`} style={{ animationDelay: `${late}s` }} src={`${URL0}images/scenes/v4/car-${tint}.webp`} alt="" draggable="false" />
        ))}
        {flat && go && <img className="crossing__car is-near is-stopped" src={`${URL0}images/scenes/v4/car-1.webp`} alt="" draggable="false" />}
      </div>
      <WeatherFall id={sky} part="lines" /> {/* 신호등 불빛은 또렷하게: 어두운 하늘빛은 신호등 뒤에 */}
      {ask && (
        <TurnCards
          key={askKey} className="is-wide" label="기다릴까요, 건널까요?" onPick={onPick} glow={help >= 2 ? (phase === 'green' ? 'go' : 'wait') : null}
          // 손바닥 = 기다려요, 화살표 = 가요. 처음 배우기·다 수준은 신호등과 같은 색으로 (짝 맞추기 단서)
          cards={[{ id: 'wait', img: 'wait', label: '기다려요', spot: 'cross-wait', mark: 'wait', tone: colored ? 'red' : '' }, { id: 'go', img: 'cross', label: '건너요', spot: 'cross-go', mark: 'go', tone: colored ? 'green' : '' }]}
        />
      )}
    </section>
  );
}
