import { useEffect, useState } from 'react';
import WeatherFall, { GlassSky } from '../../ui/WeatherFall.jsx';
import OutsideStage from '../street3d/OutsideStage.jsx';
import { sfx } from '../../ui/sfx.js';
import './busDoor.css';

// 버스 문 앞 (튜토리얼을 더 실감 나게, 선생님 2026-12-23 / 제미나이 그림 2026-12-24): 문이 스르륵 열리고, 단말기에 카드를 찍음
// - mode 'board' = 길에서 앞문을 봄(기사님·계단) / 'alight' = 버스 안에서 뒷문을 봄(열리면 밖이 보임)
// - deny = 카드가 안 됨: 단말기에 빨간 X
// - 뒷문 밖은 3D (street3d/outside.js, 2026-12-25 선생님 QA '원근감이 없어'): 틈 → 보도 → 광장 너머 그 정류장의 건물. 못 쓰면 예전 그림(outside)
// - near = 단말기 앞으로 다가섬(카드 찍을 때). 단말기 화면 글은 CardTap이 그림 속 화면 자리에 올림
const URL0 = import.meta.env.BASE_URL;
const EMPTY = { src: 'images/scenes/v4/stop-empty.webp', x: null };
const WIDE = 3.9; // 바깥 동네 그림을 문 폭의 몇 배로 그리나
/** 동네 그림에서 가게와 보도까지만(찻길은 빼고), x 자리가 가운데 오게 */
function Street({ view }) {
  if (view.x == null) return <img className="bus-door__out is-plain" src={`${URL0}${view.src}`} alt="" draggable="false" />;
  const left = Math.min(0, Math.max(1 - WIDE, .5 - Math.min(1, Math.max(0, view.x)) * WIDE));
  return <img className="bus-door__out" src={`${URL0}${view.src}`} alt="" draggable="false" style={{ width: `${WIDE * 100}%`, left: `${left * 100}%` }} />;
}

export default function BusDoor({ mode = 'alight', busType = 'trunk', outside = EMPTY, stopId = null, open = true, near = false, deny = false, sky = null, children }) {
  const [show, setShow] = useState(false); // 붙자마자 닫힌 모습 → 열림
  useEffect(() => { const t = setTimeout(() => setShow(true), 60); return () => clearTimeout(t); }, []);
  const [flat, setFlat] = useState(false);
  useEffect(() => { if (open && show) sfx.play('door'); }, [open, show]);
  const board = mode === 'board';
  const gap = <div className="bus-door__gap">{!board && <>{stopId && !flat ? <OutsideStage kind="stop" stopId={stopId} sky={sky} className="bus-door__3d" onFlat={() => setFlat(true)} /> : <Street view={outside} />}<WeatherFall id={sky} /></>}<span className="bus-door__leaf is-l" /><span className="bus-door__leaf is-r" /></div>;
  const art = <img className="bus-door__art" src={`${URL0}images/scenes/v4/${board ? 'bus-front' : 'bus-rear'}.webp`} alt={board ? '열린 앞문. 기사님과 카드 단말기가 보여요' : '버스 안 뒷문과 카드 단말기'} draggable="false" decoding="sync" />;
  return (
    <div className={`bus-door bus-door--${mode} ${open && show ? 'is-open' : ''} ${near ? 'is-near' : ''}`} style={{ '--bus': `var(--bus-${busType})` }}>
      <div className="bus-door__view">{board ? <>{art}<GlassSky art="bus-front" id={sky} />{gap}</> : <>{gap}{art}<GlassSky art="bus-rear" id={sky} /></>}{deny && <span className="bus-door__deny" aria-hidden="true" />}</div>
      <b className="bus-door__sign">{board ? '타는 문' : '내리는 문'}</b>
      {children}
    </div>
  );
}
