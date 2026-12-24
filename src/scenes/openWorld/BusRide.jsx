import { useEffect, useRef, useState } from 'react';
import { josa } from '../../engine/korean.js';
import { rideSeconds } from '../../engine/cityWorld.js';
import { buildTrack, markOf, outsideOf } from '../../engine/busView.js';
import BusCabin from '../busRide/BusCabin.jsx';
import BusDoor from '../busRide/BusDoor.jsx';
import '../busRide/busRide.css';

// 오픈월드: 버스 타고 다른 동네로 가기. 출근 연습과 같은 버스 안에서 창밖을 봄 (선생님 2026-12-23)
// - 내릴 정류장이 다음이면 하차벨. 안 누르고 도착하면 버스가 기다려 줌 (틀림 없음)
// - 움직임 줄이기: 풍경이 흐르지 않고 떠날 때·설 때만 한 번씩 바뀜
const URL0 = import.meta.env.BASE_URL;
const SPEED = 12; // 1초에 가는 거리(m)
const STOP_SEC = 1.4;

export default function BusRide({ ride, level = 'na', reduceMotion = false, paused = false, say, onArrive }) {
  const last = ride.stops.length - 1;
  const [leg, setLeg] = useState(0); // 지금 달리는 구간 (leg → leg+1)
  const [bell, setBell] = useState(false);
  const [running, setRunning] = useState(false);
  const [waiting, setWaiting] = useState(false); // 내릴 곳에 섰는데 벨을 아직 안 누름
  const [opened, setOpened] = useState(false);
  const cabinRef = useRef(null);
  const clock = useRef(0);
  const live = useRef({});
  live.current = { paused, bell, say, calm: reduceMotion };
  const lastLeg = leg === last - 1;
  const [track] = useState(() => buildTrack(ride.stops, ride.minutes.map((m) => rideSeconds(m) * SPEED), (i) => ride.minutes[i] >= 5)); // 멀리 가는 구간은 들판과 강

  useEffect(() => {
    const goal = ride.stops[last].name;
    live.current.say?.(`${ride.number}번 버스를 탔어요. ${last === 1 ? `${goal}에서 내려요. 벨을 눌러요.` : `${josa(goal, '으로/로')} 가요.`}`, { force: true }); // 바로 다음이 내릴 곳이면 벨 이야기까지
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    let raf = 0;
    let prev = performance.now();
    let t = 0;
    let told = leg === 0; // 첫 구간은 '탔어요' 말이 아직 나오는 중
    let went = false;
    const sec = rideSeconds(ride.minutes[leg]);
    const from = track.at[leg];
    const to = track.at[leg + 1];
    const wait = leg === 0 ? 1.2 : STOP_SEC;
    const at = { x: from };
    let quiet = live.current.calm;
    const put = (x, dt = 0) => { // 빠르기 = 온 거리 ÷ 지난 시간
      const { calm } = live.current;
      const v = dt > 0 && !calm ? Math.max(0, (x - at.x) / dt) : null;
      at.x = x;
      cabinRef.current?.draw(x, track.items, calm ? 0 : clock.current, v, dt);
    };
    put(from);
    const frame = (now) => {
      const dt = Math.max(0, Math.min(1, (now - prev) / 1000)); // 화면이 뜸하게 그려져도(느린 컴퓨터) 버스 시간은 그대로
      prev = now;
      if (live.current.paused) { raf = requestAnimationFrame(frame); return; } // 쉬는 중: 그림은 그대로
      t += dt; clock.current += dt;
      let flow = dt;
      if (quiet !== live.current.calm) { // 버스 안에서 '움직임 줄이기'를 켜거나 끔: 길 가운데에서 멈추고, 거기서부터 다시 흐름 (뒤로 튀지 않게)
        quiet = live.current.calm;
        if (went && quiet) put((from + to) / 2);
        else if (went) { t = Math.max(t, wait + sec / 2); flow = 0; }
      }
      const p = Math.min(1, Math.max(0, (t - wait) / sec));
      if (!went && p > 0) { went = true; setRunning(true); if (live.current.calm) put((from + to) / 2); } // 떠났으면 지난 정류장이 창밖에 남아 있지 않게
      if (!told && t > wait) { // 진짜 버스처럼 떠날 때 다음 정류장 안내
        told = true;
        live.current.say?.(lastLeg ? `이번 정류장은 ${ride.stops[leg + 1].name}. 내릴 곳이에요. 벨을 눌러요.` : `이번 정류장은 ${ride.stops[leg + 1].name}.`, { force: true });
      }
      const ease = p < .5 ? 2 * p * p : 1 - ((-2 * p + 2) ** 2) / 2;
      if (!live.current.calm) put(from + (to - from) * ease, flow);
      if (p >= 1) {
        put(to);
        setRunning(false);
        if (leg + 1 < last) setLeg(leg + 1);
        else if (live.current.bell) setOpened(true);
        else setWaiting(true);
        return;
      }
      raf = requestAnimationFrame(frame);
    };
    raf = requestAnimationFrame(frame);
    return () => cancelAnimationFrame(raf);
  }, [leg]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => { if (waiting && !bell) live.current.say?.('내릴 곳에 왔어요. 벨을 눌러요.', { force: true }); }, [waiting]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { if (waiting && bell) setOpened(true); }, [waiting, bell]);
  useEffect(() => {
    if (!opened) return;
    live.current.say?.(`${ride.stops[last].name}에 도착했어요. ${ride.total}분 걸렸어요.`, { force: true });
  }, [opened]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    if (!opened || paused) return undefined;
    const id = setTimeout(() => onArrive?.(), reduceMotion ? 1600 : 2600); // 문이 열리고 동네가 보인 뒤 내림
    return () => clearTimeout(id);
  }, [opened, paused]); // eslint-disable-line react-hooks/exhaustive-deps

  const press = () => { setBell(true); if (!waiting) live.current.say?.('딩동! 다음에 내려요.', { force: true }); };
  const board = ride.stops[running || waiting ? leg + 1 : leg]; // 안내판: 서 있는 동안은 지금 선 정류장 (창밖의 건물·이름판과 같게), 떠나면 다음 정류장
  return (
    <div className="ow-ride is-seat" data-testid="ow-ride">
      {opened
        ? <BusDoor mode="alight" outside={outsideOf(ride.stops[last].id)} stopId={ride.stops[last].id} />
        : <BusCabin viewRef={cabinRef} moving={running && !paused && !reduceMotion} seat="sit" />}
      {!opened && (
        <div className="bus-ride__board ow-ride__board">
          <p className="bus-ride__row"><span className="bus-ride__label">{waiting ? '도착' : '이번 정류장'}</span></p>
          <p className="bus-ride__row is-this"><img src={`${URL0}town/map/${markOf(board.id)}.webp`} alt="" draggable="false" /><b className="bus-ride__this">{board.name}</b></p>
          {bell && <p className="bus-ride__row bus-ride__stop" aria-label="하차 표시등 켜짐"><img src={`${URL0}images/haebot/bell-on.webp`} alt="" draggable="false" />서요!</p>}
        </div>
      )}
      {!opened && <ol className="ow-ride__line" aria-label="정류장 순서">
        {ride.stops.map((s, i) => (
          <li key={s.id} className={`${i <= leg || waiting ? 'is-done' : ''} ${i === leg + 1 && !waiting ? 'is-next' : ''} ${i === last ? 'is-goal' : ''}`}>
            <i aria-hidden="true" /><span>{s.name}{i === last && <small>내릴 곳</small>}</span>
          </li>
        ))}
      </ol>}
      {((lastLeg && running) || waiting) && !opened && (
        <button type="button" className={`bus-ride__bell is-real ow-ride__bell ${bell ? 'is-pressed' : ''} ${!bell && (waiting || level !== 'ga') ? 'is-call' : ''} ${reduceMotion ? 'is-calm' : ''}`} disabled={bell}
          aria-label={bell ? '하차벨 눌림' : '하차벨 누르기'} data-testid="ow-ride-bell" onClick={press}>
          <img src={`${URL0}images/haebot/${bell ? 'bell-on' : 'bell-off'}.webp`} alt="" draggable="false" />
        </button>
      )}
      {opened && <p className="ow-ride__done">{ride.stops[last].name} 도착!</p>}
    </div>
  );
}
