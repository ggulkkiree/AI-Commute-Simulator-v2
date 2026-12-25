import { useEffect, useState } from 'react';
import WeatherFall, { GlassSky } from '../../ui/WeatherFall.jsx';
import OutsideStage from '../street3d/OutsideStage.jsx';
import { outPicture } from '../../engine/busView.js';
import { sfx } from '../../ui/sfx.js';
import './busDoor.css';

// 버스 문 앞 (튜토리얼을 더 실감 나게, 선생님 2026-12-23 / 제미나이 그림 2026-12-24): 문이 스르륵 열리고, 단말기에 카드를 찍음
// - mode 'board' = 길에서 앞문을 봄(옆모습 기사님, 기둥에 달린 단말기) / 'alight' = 버스 안에서 뒷문을 봄(열리면 밖이 보임)
// - deny = 카드가 안 됨: 단말기에 빨간 X
// - 뒷문과 창문은 뚫려 있고 밖은 3D (street3d/outside.js, 2026-12-25 선생님 QA '원근감이 없어'): 보도 → 광장 너머 그 정류장(stopId)의 건물. 다 세워질 때까지, 또 3D를 못 쓰면 그것을 찍어 둔 그림
// - near = 단말기 앞으로 다가섬(카드 찍을 때). 단말기 화면 글은 CardTap이 그림 속 화면 자리에 올림
const URL0 = import.meta.env.BASE_URL;

export default function BusDoor({ mode = 'alight', stopId = '', open = true, near = false, deny = false, sky = null, children }) {
  const [show, setShow] = useState(false); // 붙자마자 닫힌 모습 → 열림
  useEffect(() => { const t = setTimeout(() => setShow(true), 60); return () => clearTimeout(t); }, []);
  const [flat, setFlat] = useState(false);
  useEffect(() => { if (open && show) sfx.play('door'); }, [open, show]);
  const board = mode === 'board';
  const gap = <div className="bus-door__gap"><span className="bus-door__leaf is-l" /><span className="bus-door__leaf is-r" /></div>;
  const out = <><img className="bus-door__out" src={`${URL0}${outPicture(stopId)}`} alt="" draggable="false" decoding="sync" />{!flat && <OutsideStage kind="stop" stopId={stopId} sky={sky} className="bus-door__out" onFlat={() => setFlat(true)} />}</>;
  const art = <img className="bus-door__art" src={`${URL0}images/scenes/v4/${board ? 'bus-front' : 'bus-rear'}.webp`} alt={board ? '열린 앞문. 기사님과 카드 단말기가 보여요' : '버스 안 뒷문과 카드 단말기'} draggable="false" decoding="sync" />;
  return (
    <div className={`bus-door bus-door--${mode} ${open && show ? 'is-open' : ''} ${near ? 'is-near' : ''}`}>
      <div className="bus-door__view">{board ? <>{art}<GlassSky art="bus-front" id={sky} />{gap}</> : <>{out}<WeatherFall id={sky} />{gap}{art}</>}{deny && <span className="bus-door__deny" aria-hidden="true" />}</div>
      <b className="bus-door__sign">{board ? '타는 문' : '내리는 문'}</b>
      {children}
    </div>
  );
}
