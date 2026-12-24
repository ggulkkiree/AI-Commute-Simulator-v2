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
// 퇴근길이면 집 가는 정보만: 타는 곳 → 버스 번호 → 내릴 곳 → 우리 집 (OW8 리뷰: 회사 하차 정류장을 보여 주지 않음)
const URL0 = import.meta.env?.BASE_URL ?? '/';
const Mark = ({ id }) => <span className="card-pic is-mark"><img src={`${URL0}town/map/${markOf(id)}.webp`} alt="" draggable="false" decoding="sync" /></span>;
const Clock = ({ min, img }) => <span className="mycard__clock"><ClockFace min={min} /><CardPic img={img} /></span>;

function Cell({ pic, label, sub, text, say, ...rest }) {
  return (
    <li>
      <button type="button" aria-label={text} onClick={() => say?.(text, { force: true })} {...rest}>{pic}<b className={String(label).split(' ').some((w) => w.length > 5) ? 'is-long' : undefined}>{label}</b><span>{sub}</span></button>
    </li>
  );
}

export default function MyCard({ plan, company, trip = null, stopName, say }) {
  if (!plan) return <h2 className="mycard__title">아직 카드가 없어요</h2>;
  const { wake, leave } = cardTimes(plan);
  const board = trip?.boardStopId ?? company?.boardStopId;
  const off = trip?.alightStopId ?? company?.alightStopId;
  const bus = `${plan.busNumber}번`;
  return (
    <>
      <h2 className="mycard__title">{trip ? '집에 가는 카드' : '내 카드'}</h2>
      <ol className="mycard">
        {!trip && <Cell pic={<Clock min={wake} img="wakeup" />} label={formatClock(wake)} sub="일어나기" say={say} text={`${formatClock(wake)}에 일어나요.`} />}
        {!trip && <Cell pic={<Clock min={leave} img="door" />} label={formatClock(leave)} sub="나가기" say={say} text={`${formatClock(leave)}에 집에서 나가요.`} />}
        <Cell pic={<Mark id={board} />} label={stopName(board)} sub="타는 곳" say={say} text={`${stopName(board)} 정류장에서 타요.`} />
        <Cell pic={<CardPic num={plan.busNumber} />} label={bus} sub="내 버스" say={say} text={`${josa(`${bus} 버스`, '을/를')} 타요.`} />
        <Cell pic={<Mark id={off} />} label={stopName(off)} sub="내릴 곳" say={say} text={`${stopName(off)}에서 내려요.`} />
        {trip
          ? <Cell pic={<CardPic img="place-home" />} label="우리 집" sub="도착" say={say} text="우리 집에 가요." />
          : <Cell pic={<CardPic img={placeOf(company?.id)} />} label={formatClock(plan.startTime)} sub={company?.name} say={say} text={`${company?.name ?? '회사'}에 ${formatClock(plan.startTime)}까지 가요.`} />}
      </ol>
    </>
  );
}
