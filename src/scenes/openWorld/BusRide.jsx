import { useEffect, useRef, useState } from 'react';
import { josa } from '../../engine/korean.js';
import { rideSeconds } from '../../engine/cityWorld.js';
import { avatarUrl } from '../../ui/avatarArt.js';

// 오픈월드: 버스 타고 다른 동네로 가기 (2026-12-22). 창밖 풍경이 지나가고, 정류장마다 섬
// - 내릴 정류장이 다음이면 하차벨. 안 누르고 도착하면 버스가 기다려 줌 (틀림 없음)
// - 움직임 줄이기: 풍경이 흐르지 않고 정류장 줄만 한 칸씩
const URL0 = import.meta.env.BASE_URL;
const PX = 17; // 1초에 지나가는 거리(em)
const STOP_SEC = 1.4;
// 풍경: [그림, 폭em, 땅에서 높이em]
const FIELD = [['tree', 10], ['tree', 8], ['fringe', 10], ['park', 15], ['tree', 11]];
// 정류장 둘레는 그 동네의 전주 풍경 (2026-12-23). 눈에 띄는 것(풍남문·전동성당…)이 정류장에서 가장 가까움
const HOME = [['pavilion', 16], ['tree', 9], ['hanok', 14], ['apartment', 13], ['tree', 9], ['store', 14]];
const MARKET = [['gate', 17], ['market', 16], ['tree', 9], ['hanok2', 14], ['shop', 13], ['bank', 14]];
const HANOK = [['church', 16], ['hanok', 14], ['hanok2', 14], ['tree', 9], ['hanok', 13]];
const LAKE = [['pavilion', 16], ['tree', 10], ['park', 15], ['hanok2', 14], ['tree', 9]];
const WORKS = [['factory', 16], ['fringe', 11], ['fringe', 9], ['factory', 14], ['fringe', 11]];
const TOWN = [['pharmacy', 12], ['tree', 9], ['public', 14], ['store', 14], ['tree', 9]];
const around = (id) => (/^home-front/.test(id) ? HOME : /^central-market/.test(id) ? MARKET : /^(villa|bakery|village)/.test(id) ? HANOK : /^(byeolbit|blue)/.test(id) ? LAKE : /^industrial/.test(id) ? WORKS : TOWN);

export default function BusRide({ avatar, ride, level = 'na', reduceMotion = false, paused = false, say, onArrive }) {
  const last = ride.stops.length - 1;
  const [leg, setLeg] = useState(0); // 지금 달리는 구간 (leg → leg+1)
  const [bell, setBell] = useState(false);
  const [waiting, setWaiting] = useState(false); // 내릴 곳에 섰는데 벨을 아직 안 누름
  const [opened, setOpened] = useState(false);
  const roadRef = useRef(null);
  const live = useRef({});
  live.current = { paused, bell, say };
  const lastLeg = leg === last - 1;

  // 구간마다의 길이와 풍경 자리
  const [track] = useState(() => {
    const at = [0];
    const items = [];
    ride.minutes.forEach((m, i) => {
      const len = rideSeconds(m) * PX;
      const x0 = at[i];
      const country = m >= 5; // 멀리 가는 구간은 들판과 강
      const half = Math.min(len / 2, 42);
      const mid = country ? FIELD : TOWN;
      const river = x0 + len * .62; // 정류장 옆 풍경(+26)을 가리지 않는 자리
      const count = new Map();
      let x = x0 + 26; // 정류장 표지판(+14) 다음부터
      for (let k = 0; x < x0 + len - 2; k += 1) {
        if (country && Math.abs(x - river) < 15) { x = river + 15; continue; }
        const part = x < x0 + half ? 'from' : x > x0 + len - half ? 'to' : 'mid';
        const list = { from: around(ride.stops[i].id), to: around(ride.stops[i + 1].id), mid }[part];
        const n = count.get(part) ?? (part === 'to' ? 1 : 0); // 풍남문 같은 것은 정류장에 섰을 때 옆에 보이게
        count.set(part, n + 1);
        const [pic, w] = list[n % list.length];
        items.push({ key: `${i}-${k}`, pic, w, x });
        x += w + 1.5;
      }
      if (country) items.push({ key: `river${i}`, river: true, x: river });
      at.push(x0 + len);
    });
    let end = at[last] + 26; // 내리는 정류장 뒤쪽 풍경
    around(ride.stops[last].id).slice(0, 3).forEach(([pic, w], k) => { items.push({ key: `end-${k}`, pic, w, x: end }); end += w + 1.5; });
    return { at, items };
  });

  useEffect(() => {
    live.current.say?.(`${ride.number}번 버스를 탔어요. ${josa(ride.stops[last].name, '으로/로')} 가요.`, { force: true });
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    let raf = 0;
    let prev = performance.now();
    let t = 0;
    let told = leg === 0;
    const sec = rideSeconds(ride.minutes[leg]);
    const from = track.at[leg];
    const to = track.at[leg + 1];
    const wait = leg === 0 ? 1.2 : STOP_SEC;
    const put = (x) => { if (roadRef.current) roadRef.current.style.transform = `translateX(${-x}em)`; };
    put(from);
    const frame = (now) => {
      const dt = Math.min(1, (now - prev) / 1000); // 화면이 뜸하게 그려져도(느린 컴퓨터) 버스 시간은 그대로
      prev = now;
      if (!live.current.paused) t += dt;
      const p = Math.min(1, Math.max(0, (t - wait) / sec));
      if (!told && t > .3) { // 진짜 버스처럼 다음 정류장 안내
        told = true;
        live.current.say?.(lastLeg ? `다음은 ${ride.stops[leg + 1].name}. 내릴 곳이에요. 하차벨을 눌러요.` : `다음은 ${ride.stops[leg + 1].name}.`, { force: true });
      }
      const ease = p < .5 ? 2 * p * p : 1 - ((-2 * p + 2) ** 2) / 2;
      if (!reduceMotion) put(from + (to - from) * ease);
      if (p >= 1) {
        put(to);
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

  useEffect(() => { if (waiting && !bell) live.current.say?.('내릴 곳에 왔어요. 하차벨을 눌러요.', { force: true }); }, [waiting]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { if (waiting && bell) setOpened(true); }, [waiting, bell]);
  useEffect(() => {
    if (!opened) return undefined;
    live.current.say?.(`${ride.stops[last].name}에 도착했어요. ${ride.total}분 걸렸어요.`, { force: true });
    const id = setTimeout(() => onArrive?.(), reduceMotion ? 1200 : 1900);
    return () => clearTimeout(id);
  }, [opened]); // eslint-disable-line react-hooks/exhaustive-deps

  const press = () => { setBell(true); if (!waiting) live.current.say?.('딩동! 다음에 내려요.', { force: true }); };
  const moving = !opened && !waiting && !paused && !reduceMotion;
  return (
    <div className={`ow-ride ${moving ? 'is-moving' : ''} ${reduceMotion ? 'is-calm' : ''}`} data-testid="ow-ride">
      <div className="ow-ride__sky" aria-hidden="true" />
      <div ref={roadRef} className="ow-ride__world" style={{ width: `${track.at[last] + 170}em` }} aria-hidden="true">
        {track.items.map((it) => (it.river
          ? <span key={it.key} className="ow-ride__river" style={{ left: `${it.x + 40}em` }} />
          : <img key={it.key} src={`${URL0}town/map/${it.pic}.webp`} alt="" className="ow-ride__pic" draggable="false" style={{ left: `${it.x + 40}em`, width: `${it.w}em` }} />))}
        {ride.stops.map((s, i) => (
          <span key={s.id} className={`ow-ride__stop ${i === last ? 'is-goal' : ''}`} style={{ left: `${track.at[i] + 54}em` }}><b>🚏 {s.name}</b></span>
        ))}
        {Array.from({ length: Math.ceil((track.at[last] + 170) / 26) }, (_, i) => <img key={`t${i}`} src={`${URL0}town/map/tree.webp`} alt="" className="ow-ride__front" draggable="false" style={{ left: `${i * 26 + 6}em` }} />)}
      </div>
      <div className="ow-ride__bus" aria-hidden="true">
        <img src={`${URL0}town/bus.webp`} alt="" draggable="false" />
        <span className="ow-ride__number">{ride.number}</span>
        <span className="ow-ride__me"><img src={avatarUrl(avatar, 'portrait')} alt="" draggable="false" /></span>
      </div>
      <ol className="ow-ride__line" aria-label="정류장 순서">
        {ride.stops.map((s, i) => (
          <li key={s.id} className={`${i <= leg || opened || waiting ? 'is-done' : ''} ${i === leg + 1 && !opened && !waiting ? 'is-next' : ''} ${i === last ? 'is-goal' : ''}`}>
            <i aria-hidden="true" /><span>{s.name}{i === last && <small>내릴 곳</small>}</span>
          </li>
        ))}
      </ol>
      <div className="ow-ride__side">
        {(lastLeg || waiting) && !opened && (
          <button type="button" className={`ow-ride__bell ${bell ? 'is-on' : ''} ${!bell && (waiting || level !== 'ga') ? 'is-call' : ''}`} disabled={bell} data-testid="ow-ride-bell" onClick={press}>
            {bell ? '딩동! 내려요' : '🔔 하차벨'}
          </button>
        )}
        {opened && <p className="ow-ride__done">{ride.stops[last].name} 도착!</p>}
      </div>
    </div>
  );
}
