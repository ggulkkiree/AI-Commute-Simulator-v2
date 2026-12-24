import { useEffect, useRef, useState } from 'react';
import { josa } from '../../engine/korean.js';
import { world } from '../../data/index.js';
import { BUS_STOP, DISTRICTS, districtById, districtOf, rideOptions, spotsOf } from '../../engine/cityWorld.js';
import PaintedTown from './PaintedTown.jsx';
import BusRide from './BusRide.jsx';
import { CardPic } from '../../ui/Haebot.jsx';
import { Icon } from './OwKit.jsx';

// 오픈월드 도시 (2026-12-22): 동네 안은 걸어서, 다른 동네는 정류장에서 버스를 타고 감
// - 지금 동네의 가게만 보임. 오늘 갈 곳이 다른 동네면 '버스 정류장' 이름표가 대신 안내
export default function CityWorld({ avatar, level, places, targetId, startId, rodeTo = null, reduceMotion = false, paused = false, say, onNear, onRide, onFail }) {
  const [at, setAt] = useState(() => rodeTo ?? districtOf(startId).id); // rodeTo: 버스를 타고 온 동네의 정류장에 있다가 다른 화면을 보고 돌아옴
  const [from, setFrom] = useState(rodeTo ? BUS_STOP : startId ?? 'home'); // 이 동네에서 처음 서 있는 곳
  const [near, setNear] = useState(null);
  const [ride, setRide] = useState(null);
  const [map, setMap] = useState(false);
  const live = useRef({});
  live.current = { say, onNear };
  const here = districtById(at);
  const goal = targetId ? districtOf(targetId) : null;
  const away = goal && goal.id !== at;
  const goalName = places.find((p) => p.id === targetId)?.name ?? '';
  const options = rideOptions(at, targetId);
  const labels = spotsOf(here).filter((p) => p.id !== BUS_STOP || near !== BUS_STOP).map( // 정류장에 서 있으면 이름표 대신 버스 고르기 (얼굴을 안 가리게)
(p) => (p.id === BUS_STOP ? { ...p, note: away && level !== 'ga' ? `${goal.name} 가기` : null } : { ...p, ...places.find((x) => x.id === p.id), note: p.id === targetId ? '오늘 갈 곳' : null }));

  const landed = useRef(Boolean(rodeTo)); // 방금 버스에서 내림: 갈 곳이 이 동네면 버스 고르기를 바로 또 띄우지 않음
  const arrive = (id) => {
    const justOff = landed.current && id === BUS_STOP && !away;
    landed.current = false;
    if (justOff) { live.current.onNear?.(null); return; }
    setNear(id);
    live.current.onNear?.(id === BUS_STOP ? null : id);
    if (id === BUS_STOP) live.current.say?.(away && level !== 'ga' ? `버스 정류장이에요. 오늘 갈 곳은 ${goal.name}에 있어요. 어디로 갈까요?` : '버스 정류장이에요. 어디로 갈까요?', { force: true });
  };
  const board = (o) => { live.current.onNear?.(null); setNear(null); setMap(false); setRide(o.ride); };
  const getOff = () => { landed.current = true; onRide?.(ride.to); setAt(ride.to); setFrom(BUS_STOP); setRide(null); };
  const first = useRef(true);
  useEffect(() => {
    if (first.current) { first.current = false; return; }
    const names = here.places.map((p) => places.find((x) => x.id === p.id)?.name ?? p.name);
    if (away) return; // 갈아타는 곳이면 정류장 안내가 대신 말함
    live.current.say?.(goal?.id === at ? `${josa(here.name, '이에요/예요')}. ${josa(goalName, '으로/로')} 걸어가요.` : `${josa(here.name, '이에요/예요')}. ${josa(names.at(-1), '이/가')} 있어요.`, { force: true });
  }, [at]); // eslint-disable-line react-hooks/exhaustive-deps

  if (ride) return <BusRide avatar={avatar} ride={ride} level={level} reduceMotion={reduceMotion} paused={paused} say={say} onArrive={getOff} />;
  return (
    <>
      <PaintedTown key={at} district={here} avatar={avatar} labels={labels} targetId={away ? BUS_STOP : targetId} startId={from}
        reduceMotion={reduceMotion} paused={paused || map} onNear={arrive} onFail={onFail} />
      <p className="ow-city__here" data-testid="ow-here">{here.name}</p>
      <button type="button" className="ow-town__zoom" data-testid="ow-city-map" onClick={() => { setMap(true); live.current.say?.('버스 지도예요. 갈 곳까지 어떤 색 길이 있는지 봐요.', { force: true }); }}><Icon name="map" />버스 지도</button>
      {near === BUS_STOP && !map && (
        <aside className="ow-place-card ow-city__stop" aria-label="버스 타고 가기" data-testid="ow-stop-card">
          <b>어디로 갈까요?</b>
          {options.map((o) => (
            <button key={o.district.id} type="button" className={o.isTarget && level !== 'ga' ? 'is-main' : ''} data-testid={`ow-ride-${o.district.id}`}
              aria-label={`${o.ride.number}번 버스, ${o.district.name}, ${o.ride.total}분${o.isTarget && level !== 'ga' ? (o.transfer ? ', 여기서 갈아타요' : ', 오늘 갈 곳') : ''}`} onClick={() => board(o)}>
              <i style={{ background: LINES.find((l) => l.id === o.ride.routeId)?.color }}>{o.ride.number}</i><span className="ow-city__pics">{o.district.places.slice(0, 3).map((p) => <CardPic key={p.id} img={`place-${p.id}`} />)}</span><b>{o.district.name}</b><small>{o.isTarget && level !== 'ga' && <em>{o.transfer ? '갈아타기' : '오늘 갈 곳'}</em>}{o.ride.total}분</small>
            </button>
          ))}
        </aside>
      )}
      {map && <CityMap at={at} goalId={goal?.id} places={places} onClose={() => setMap(false)} />}
    </>
  );
}

/** 버스 지도: 동네들이 얼마나 떨어져 있고 몇 번 버스가 가는지 한눈에 */
const LINES = [
  { id: 'r200', color: '#2f6fdb', d: 'M16 56 L44 50 L80 26', at: [63, 36] },
  { id: 'r510', color: '#1f9d6b', d: 'M16 59 L44 53 L80 56', at: [63, 55] },
  { id: 'r310', color: '#d9722b', d: 'M16 62 L44 56 L72 84', at: [58, 71] },
];
function CityMap({ at, goalId, places, onClose }) {
  const ref = useRef(null);
  useEffect(() => { ref.current?.focus(); }, []);
  return (
    <section className="ow-map" role="dialog" aria-label="버스 지도" data-testid="ow-map">
      <svg viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">
        <path d="M30 -5 C24 25 38 40 31 60 S36 90 28 108" fill="none" stroke="#7cc8e6" strokeWidth="5" />
        {LINES.map((l) => <path key={l.id} d={l.d} fill="none" stroke={l.color} strokeWidth="6" vectorEffect="non-scaling-stroke" strokeLinejoin="round" strokeLinecap="round" />)}
      </svg>
      {LINES.map((l) => <b key={l.id} className="ow-map__num" style={{ left: `${l.at[0]}%`, top: `${l.at[1]}%`, background: l.color }}>{world.routes.find((r) => r.id === l.id)?.number}</b>)}
      {DISTRICTS.map((d) => (
        <div key={d.id} className={`ow-map__spot ${d.id === at ? 'is-here' : ''} ${d.id === goalId ? 'is-goal' : ''}`} style={{ left: `${d.map[0]}%`, top: `${d.map[1]}%` }}>
          <b>{d.name}</b>
          <div>{d.places.map((p) => <span key={p.id} title={places.find((x) => x.id === p.id)?.name ?? p.name}><CardPic img={`place-${p.id}`} /></span>)}</div>
          {(d.id === at || d.id === goalId) && <em>{d.id === at ? '지금 여기' : '오늘 갈 곳'}</em>}
        </div>
      ))}
      <button ref={ref} type="button" className="ow-map__close" data-testid="ow-map-close" onClick={onClose}>닫기</button>
    </section>
  );
}
