import { useEffect, useRef } from 'react';
import { CardPic } from './Haebot.jsx';
import { ClockFace } from '../scenes/home/RoomKit.jsx';
import { formatClock } from '../engine/clock.js';
import { cardTimes } from '../engine/cardTimes.js';
import { markOf } from '../engine/busView.js';
import { placeOf } from '../data/briefing.js';
import { josa } from '../engine/korean.js';
import './myCard.css';

// '내 카드': 오늘 갈 길을 왼쪽에서 오른쪽으로 그림으로 (2026-12-24, 글 목록 → 그림 칸)
// 일어나기 → 나가기 → 타는 곳 → 내 버스 번호 → 내릴 곳 → 회사. 칸을 누르면 읽어 줌
// 처음 배우기(simple): 내 버스 → 내릴 곳 → 회사만 크게. read = 열자마자 차례로 읽어 줄 칸, now = 지금 들리는 말(그 칸이 도드라짐) → 말이 끝나면 onRead (선생님 QA 2026-12-24)
// 퇴근길이면 집 가는 정보만: 타는 곳 → 버스 번호 → 내릴 곳 → 우리 집 (OW8 리뷰: 회사 하차 정류장을 보여 주지 않음)
const URL0 = import.meta.env?.BASE_URL ?? '/';
const Mark = ({ id }) => <span className="card-pic is-mark"><img src={`${URL0}town/map/${markOf(id)}.webp`} alt="" draggable="false" decoding="sync" /></span>;
const Clock = ({ min, img }) => <span className="mycard__clock"><ClockFace min={min} /><CardPic img={img} /></span>;

/** 단추에 넣는 작은 '내 카드' 그림: 내 버스 번호 + 회사 */
export const MiniCard = ({ number, companyId }) => <span className="card-pic is-mini"><b>{number}</b><img src={`${URL0}images/cards/${placeOf(companyId)}.webp`} alt="" draggable="false" decoding="sync" /></span>;

/** 카드의 칸들 [{ id, pic, label, sub, text(읽어 줄 말) }] */
function cellsOf({ plan, company, trip, stopName, simple }) {
  const { wake, leave } = cardTimes(plan);
  const board = trip?.boardStopId ?? company?.boardStopId;
  const off = trip?.alightStopId ?? company?.alightStopId;
  const bus = `${plan.busNumber}번`;
  return [
    !trip && !simple && { id: 'wake', pic: <Clock min={wake} img="wakeup" />, label: formatClock(wake), sub: '일어나기', text: `${formatClock(wake)}에 일어나요.` },
    !trip && !simple && { id: 'leave', pic: <Clock min={leave} img="door" />, label: formatClock(leave), sub: '나가기', text: `${formatClock(leave)}에 집에서 나가요.` },
    !simple && { id: 'board', pic: <Mark id={board} />, label: stopName(board), sub: '타는 곳', text: `${stopName(board)} 정류장에서 타요.` },
    { id: 'bus', pic: <CardPic num={plan.busNumber} />, label: bus, sub: '내 버스', text: simple ? `내 버스는 ${bus}이에요.` : `${josa(`${bus} 버스`, '을/를')} 타요.` },
    { id: 'off', pic: <Mark id={off} />, label: stopName(off), sub: '내릴 곳', text: `${stopName(off)}에서 내려요.` },
    trip ? { id: 'home', pic: <CardPic img="place-home" />, label: '우리 집', sub: '도착', text: '우리 집에 가요.' }
      : { id: 'company', pic: <CardPic img={placeOf(company?.id)} />, label: formatClock(plan.startTime), sub: company?.name, text: `${company?.name ?? '회사'}에 ${formatClock(plan.startTime)}까지 가요.` },
  ].filter(Boolean);
}

export default function MyCard({ plan, company, trip = null, stopName, say, simple = false, read = null, now = '', onRead }) {
  const cells = plan ? cellsOf({ plan, company, trip, stopName, simple }) : [];
  const aloud = cells.filter((c) => read?.includes(c.id));
  const at = read && now ? cells.find((c) => c.text.includes(now))?.id ?? null : null; // 글자를 크게 하면 한 문장이 두 자막으로 나뉠 수 있음
  const began = useRef(false);
  useEffect(() => { if (aloud.length) say?.(aloud.map((c) => c.text).join('\n'), { force: true }); }, []); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { if (at) began.current = true; else if (began.current) onRead?.(); }, [at]); // eslint-disable-line react-hooks/exhaustive-deps
  if (!plan) return <h2 className="mycard__title">아직 카드가 없어요</h2>;
  return (
    <>
      <h2 className="mycard__title">{trip ? '집에 가는 카드' : '내 카드'}</h2>
      <ol className={`mycard ${simple ? 'is-simple' : ''}`}>
        {cells.map(({ id, pic, label, sub, text }) => (
          <li key={id}>
            <button type="button" className={at === id ? 'is-now' : ''} aria-label={text} onClick={() => say?.(text, { force: true })}>{pic}<b className={String(label).split(' ').some((w) => w.length > 5) ? 'is-long' : undefined}>{label}</b><span>{sub}</span></button>
          </li>
        ))}
      </ol>
    </>
  );
}
