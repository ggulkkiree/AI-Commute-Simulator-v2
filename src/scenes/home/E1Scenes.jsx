import { useEffect, useReducer, useRef, useState } from 'react';
import { sfx } from '../../ui/sfx.js';
import {
  initCard, cardReducer, cardSummary, fmt,
  initAlarm, alarmReducer, alarmSummary,
  initBag, bagReducer, bagSummary, bagNext, blockNext,
} from '../../engine/homeE1.js';
import { placeOf } from '../../data/briefing.js';
import BigButton from '../../ui/BigButton.jsx';
import TurnCards from '../../ui/TurnCards.jsx';
import { CardPic } from '../../ui/Haebot.jsx';
import { Room, useSceneShell, ClockFace, AlarmClock, clockPic, minutesPic, PlanStop, Sign, ItemTile, OpenBag, itemLabel } from './RoomKit.jsx';

// E1 전날 준비 장면 (M7 → 2026-12-24 그림으로 다시): 출근 계획(방식 A·B·C) → 알람 맞추기 → 가방 챙기기
// 엔진: src/engine/homeE1.js (Antigravity 작성, Claude 검토·테스트) — 화면은 상태를 그리고 액션만 보냄
// 화면의 글은 숫자와 한두 낱말만. 설명은 말과 아래 자막으로 (선생님: '애들은 글씨를 하나도 안 읽으니까')

/** 계획표: 일어나기 → 준비 → 나가기 → 버스 → 회사 (왼쪽에서 오른쪽으로 하루가 흐름) */
function PlanBoard({ company, children }) {
  return (
    <section className="plan" aria-label="나의 출근 안내 카드">
      <h2 className="plan__name">{company.name}</h2>
      <ol className="plan__row">{children}</ol>
    </section>
  );
}
const Leg = ({ pics, items, text, glow }) => (
  <li className={`plan__leg ${glow ? 'is-glow' : ''}`}><span>{items?.map((id) => <CardPic key={id} item={id} />)}{pics?.map((p) => <CardPic key={p} img={p} />)}</span>{text && <b>{text}</b>}</li>
);

/** 출근 계획 A: 계획표를 보고 일어날 시계 고르기. 나·다 = 계획표와 같은 시계 찾기, 가 = 나갈 시각에서 준비 시간 빼기 (선생님 확정 2026-12-09) */
export function CardScene({ plan, routine, company, level, seed, hintSignal, onFinish, onSceneState }) {
  const [s, dispatch] = useReducer(cardReducer, null, () => initCard({ plan, routine, method: 'A', level, seed }));
  const speech = useSceneShell(s, dispatch, { hintSignal, summary: cardSummary, onFinish, onSceneState, text: s.feedback, sayKey: s.wrongAttempts,
    hintText: (st) => (st.revealed ? '반짝이는 시계를 눌러요.' // 도움 사다리: 볼 곳 → 구체적으로 → 정답(세 번째)
      : st.asks <= 1 ? (st.matchMode ? '위에서 일어나는 시계를 봐요.' : '나가는 시계와 준비 시간을 봐요.')
        : st.matchMode ? `${fmt(st.correctWake)} 시계를 찾아요.` : `나가는 시각에서 ${st.prepMinutes}분을 빼요.`) });
  useEffect(() => { speech.say(s.matchMode ? '일어나는 시계와 같은 시계를 골라요.' : '몇 시에 일어나야 할까요?'); }, []); // eslint-disable-line react-hooks/exhaustive-deps
  const clue = Boolean(s.hintTarget);
  return (
    <Room bg="room-evening" label="출근 계획 세우기" className="room--card">
      <PlanBoard company={company}>
        <PlanStop pic="wakeup" name="일어나기" min={s.matchMode || s.done ? s.correctWake : null} glow={s.matchMode && clue} ask={!s.done} data-testid="card-wake" />
        <Leg items={routine.slice(0, 3).map((r) => r.activityId)} text={`준비 ${s.prepMinutes}분`} glow={!s.matchMode && clue} />
        <PlanStop pic="door" name="나가기" min={s.leaveHome} glow={!s.matchMode && clue} />
        <Leg pics={['bus']} />
        <PlanStop pic={placeOf(company?.id)} name="회사" min={plan.startTime} />
      </PlanBoard>
      <TurnCards label="일어날 시각 고르기" glow={s.revealed ? s.correctWake : null} disabled={s.done}
        cards={s.options.map((t) => ({ id: t, node: clockPic(t), label: fmt(t), aria: `${fmt(t)}에 일어나기` }))}
        onPick={(t) => { dispatch({ type: 'SUBMIT', wake: t }); return t === s.correctWake; }} />
    </Room>
  );
}

const BLOCK = { prep: { item: 'wash', name: '준비' }, walk: { img: 'walk', name: '걷기' }, bus: { img: 'bus', name: '버스' }, move: { img: 'bus', name: '버스' }, buffer: { img: 'wait', name: '여유' }, tv: { emoji: '📺', name: 'TV' } };

/** 출근 계획 B (E1 Lv.2·통합 Lv.2): 다음에 할 일을 하나씩 골라 계획표를 채움 → 일어날 시각이 나옴 */
export function CardBScene({ plan, routine, company, level, seed, hintSignal, onFinish, onSceneState }) {
  const [s, dispatch] = useReducer(cardReducer, null, () => initCard({ plan, routine, method: 'B', level, seed }));
  const cur = s.placed.findIndex((x) => x == null);
  const speech = useSceneShell(s, dispatch, { hintSignal, summary: cardSummary, onFinish, onSceneState, text: s.feedback, sayKey: s.wrongAttempts,
    hintText: (st) => (st.timelineReady ? "'좋아요'를 눌러요." : st.revealed ? '반짝이는 그림을 눌러요.' : '일어난 다음 할 일을 차례로 골라요.') });
  useEffect(() => { speech.say('일어나서 무엇부터 할까요?'); }, []); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { if (s.timelineReady && !s.done) speech.say(`${fmt(s.correctWake)}에 일어나요.`, { force: true }); }, [s.timelineReady]); // eslint-disable-line react-hooks/exhaustive-deps
  const minutes = (id) => s.blocks.find((b) => b.id === id)?.minutes;
  const put = (id) => { // 채점은 엔진이 (걷기·버스는 자리를 바꿔도 됨)
    const act = { type: 'PLACE_BLOCK', blockId: id, slotIndex: cur };
    dispatch(act);
    return cardReducer(s, act).placed[cur] === id;
  };
  const left = s.blocks.filter((b) => !s.placed.includes(b.id));
  const answer = s.timelineReady ? null : blockNext(s);
  return (
    <Room bg="room-evening" label="출근 계획 세우기" className="room--card">
      <PlanBoard company={company}>
        <PlanStop pic="wakeup" name="일어나기" min={s.timelineReady ? s.correctWake : null} ask={s.timelineReady} />
        {s.slotOrder.map((slot, i) => {
          const id = s.placed[i];
          return (
            <li key={slot} className={`plan__slot ${id ? 'is-filled' : ''} ${i === cur ? 'is-now' : ''}`} aria-label={id ? `${BLOCK[id].name} ${minutes(id)}분` : `${i + 1}번째 빈 칸`}>
              {id ? <CardPic {...BLOCK[id]} /> : <span className="plan__hole">{s.revealed && i === cur ? <CardPic {...BLOCK[answer]} /> : i + 1}</span>}<b>{id ? `${minutes(id)}분` : ' '}</b>
            </li>
          );
        })}
        <PlanStop pic={placeOf(company?.id)} name="회사" min={plan.startTime} />
      </PlanBoard>
      {s.timelineReady
        ? <div className="room__go"><BigButton ariaLabel="시간표 확인" reveal={Boolean(s.hintTarget)} onPress={() => dispatch({ type: 'CONFIRM_TIMELINE' })}>좋아요!</BigButton></div>
        : <TurnCards label="다음 할 일 고르기" glow={s.revealed ? answer : null} cards={left.map((b) => ({ id: b.id, ...BLOCK[b.id], label: `${BLOCK[b.id].name} ${b.minutes}분` }))} onPick={put} />}
    </Room>
  );
}

/** 출근 계획 C (E1 Lv.3·통합 Lv.3): 휴대폰 지도에서 버스 번호 → 걸리는 시간을 하나씩 찾고 → 나갈 시계 고르기 */
export function CardCScene({ plan, routine, company, level, seed, hintSignal, onFinish, onSceneState }) {
  const [s, dispatch] = useReducer(cardReducer, null, () => initCard({ plan, routine, method: 'C', level, seed }));
  const [ask, setAsk] = useState('bus');
  const turning = useRef(0); // 다음 물음으로 넘어가는 시계 (하나만)
  const askLater = (next, ms) => { clearTimeout(turning.current); turning.current = setTimeout(() => setAsk(next), ms); };
  useEffect(() => () => clearTimeout(turning.current), []);
  const speech = useSceneShell(s, dispatch, { hintSignal, summary: cardSummary, onFinish, onSceneState, text: s.feedback, sayKey: s.wrongAttempts,
    hintText: (st) => (st.revealed ? '반짝이는 그림을 눌러요.' : st.step !== 'read' ? (st.matchMode ? '휴대폰에서 나가는 시계를 봐요.' : `회사는 ${fmt(plan.startTime)}, 가는 데 ${st.correctTravel}분이에요. ${plan.arrivalBuffer ?? 10}분 일찍 도착해요.`) : ask === 'bus' ? '휴대폰에서 버스 번호를 찾아요.' : "휴대폰에서 '모두 몇 분'을 찾아요.") });
  const m = s.map;
  const q = s.step !== 'read' ? 'leave' : ask;
  const Q = { bus: '몇 번 버스예요?', travel: '모두 몇 분 걸려요?', leave: '몇 시에 나갈까요?' };
  useEffect(() => { speech.say(Q[q], { force: q !== 'bus' }); }, [q]); // eslint-disable-line react-hooks/exhaustive-deps
  const TURN = {
    bus: { cards: s.busOptions.map((b) => ({ id: b, num: b, label: `${b}번` })), glow: String(m.busNumber),
      onPick: (b) => { dispatch({ type: 'SELECT_BUS', busNumber: b }); askLater('travel', 450); return true; } },
    travel: { cards: s.travelOptions.map((t) => ({ id: t, node: minutesPic(t), label: `${t}분` })), glow: s.correctTravel,
      onPick: (t) => { // 두 가지를 다 찾았으면 엔진이 확인. 틀린 쪽만 다시 물음
        const act = { type: 'SUBMIT_READ', minutes: t };
        const next = cardReducer(s, act);
        dispatch({ type: 'SELECT_TRAVEL', minutes: t }); dispatch(act);
        if (next.step === 'read' && !next.mapBusCorrect) askLater('bus', 600);
        return next.step !== 'read';
      } },
    leave: { cards: s.leaveOptions.map((t) => ({ id: t, node: clockPic(t), label: fmt(t), aria: `${fmt(t)}에 나가기` })), glow: s.correctLeave,
      onPick: (t) => { dispatch({ type: 'SUBMIT', leave: t }); return t === s.correctLeave; } },
  }[q];
  return (
    <Room bg="room-evening" label="지도 앱 보기" className="room--split">
      <section className="handy" aria-label="휴대폰 지도 앱">
        <ol className="route">
          <li><CardPic img="home" /><b>우리 집</b></li>
          <li className="route__leg"><CardPic img="walk" /><b>{m.walkMinutes}분</b></li>
          <li className={`route__leg ${q === 'bus' && s.hintTarget ? 'is-glow' : ''}`}><CardPic num={m.busNumber} /><b>{m.busMinutes}분</b></li>
          <li><CardPic img={placeOf(company.id)} /><b>{company.name}</b></li>
        </ol>
        <p className={`route__sum ${q === 'travel' && s.hintTarget ? 'is-glow' : ''}`}><span>모두</span> <b>{s.correctTravel}분</b></p>
        {s.matchMode && s.step !== 'read' && <p className="route__sum is-leave" data-testid="map-leave"><CardPic img="door" /><ClockFace min={s.correctLeave} /><b>{fmt(s.correctLeave)}</b></p>}
      </section>
      <TurnCards key={`${q}-${q === 'bus' ? s.wrongAttempts : ''}`} className="is-side" label={Q[q]} disabled={s.done} {...TURN} glow={s.revealed ? TURN.glow : null} />
    </Room>
  );
}

const SunMoon = ({ pm }) => (
  <svg viewBox="0 0 60 60" aria-hidden="true">{pm
    ? <><path d="M6 44h48" stroke="currentColor" strokeWidth="5" strokeLinecap="round" /><path d="M14 44a16 16 0 0 1 32 0z" fill="#ff8a3d" /><path d="M30 8v12m-6-5 6 6 6-6" fill="none" stroke="currentColor" strokeWidth="4.500" strokeLinecap="round" strokeLinejoin="round" /></>
    : <><path d="M6 44h48" stroke="currentColor" strokeWidth="5" strokeLinecap="round" /><path d="M14 44a16 16 0 0 1 32 0z" fill="#ffc233" /><path d="M30 21V9m-6 5 6-6 6 6" fill="none" stroke="currentColor" strokeWidth="4.500" strokeLinecap="round" strokeLinejoin="round" /></>}
  </svg>
);
const Bell = ({ on }) => (
  <svg viewBox="0 0 60 60" aria-hidden="true"><path d="M30 8a15 15 0 0 1 15 15c0 14 5 16 5 20H10c0-4 5-6 5-20A15 15 0 0 1 30 8zM24 47a6 6 0 0 0 12 0z" fill="currentColor" />{on
    ? <path d="M7 14a20 20 0 0 0-4 11M53 14a20 20 0 0 1 4 11" fill="none" stroke="currentColor" strokeWidth="4" strokeLinecap="round" />
    : <path d="M9 9 51 51" stroke="#e5484d" strokeWidth="7" strokeLinecap="round" />}</svg>
);

/** 알람 맞추기: 화살표로 시계를 돌리고, 종을 켜고, 저장 */
// owQuest(오픈월드): 맞출 시각을 말해 주지 않고 오늘의 퀘스트만 보여 줌 — 출근 카드(위 '내 카드')의 일어날 시각을 보고 스스로 맞춤
export function AlarmScene({ plan, correctWake, level, seed, hintSignal, onFinish, onSceneState, owQuest = null }) {
  const [s, dispatch] = useReducer(alarmReducer, null, () => initAlarm({ correctWake, plan, level, seed, ow: Boolean(owQuest) }));
  const speech = useSceneShell(s, dispatch, { hintSignal, summary: alarmSummary, onFinish, onSceneState, text: s.feedback, sayKey: s.wrongAttempts,
    hintText: (st) => (st.asks <= 1 && !st.revealed // 도움 사다리: 볼 곳 → 구체적으로 → 정답(세 번째)
      ? (owQuest ? "위의 '내 카드'를 눌러 일어날 시각을 봐요." : '왼쪽 시계를 봐요.')
      : `반짝이는 단추를 눌러요. 알람을 ${fmt(st.correctWake)}에 맞춰요.`) });
  useEffect(() => { speech.say(owQuest ? '내일 일어날 시각에 알람을 맞춰요.' : `알람을 ${fmt(s.correctWake)}에 맞춰요.`); }, []); // eslint-disable-line react-hooks/exhaustive-deps
  const now = ((s.isPM ? 12 : 0) + (s.hour12 % 12)) * 60 + s.minute;
  const showTarget = s.showTargetBadge || s.revealed || (s.hintTarget === 'badge' && !owQuest);
  // 도움의 마지막 칸: 지금 누를 단추 하나만 반짝 (오전·오후 → 시 → 분 → 켜기 → 저장)
  const goal = { pm: s.correctWake >= 720, h: Math.floor(s.correctWake / 60) % 12 || 12, m: s.correctWake % 60 };
  const press = s.done || !(s.revealed || s.asks >= 2) ? null
    : s.isPM !== goal.pm ? 'HALF'
      : s.hour12 !== goal.h ? ((goal.h - s.hour12 + 12) % 12 <= 6 ? 'INC_HOUR' : 'DEC_HOUR')
        : s.minute !== goal.m ? ((goal.m - s.minute + 60) % 60 <= 30 ? 'INC_MIN' : 'DEC_MIN')
          : s.enabled ? 'SAVE' : 'BELL';
  const step = (label, type) => (
    <button type="button" className={`alarm__step ${type.startsWith('INC') ? 'is-up' : 'is-down'} ${press === type ? 'is-glow' : ''}`} aria-label={label} onClick={() => dispatch({ type })}><svg viewBox="0 0 40 40" aria-hidden="true"><path d="M20 8 35 30H5z" fill="currentColor" stroke="currentColor" strokeWidth="5" strokeLinejoin="round" /></svg></button>
  );
  const half = (pm, name) => (
    <button type="button" className={`alarm__half ${s.isPM === pm ? 'is-on' : ''} ${press === 'HALF' && goal.pm === pm ? 'is-glow' : ''}`} onClick={() => dispatch({ type: 'SET_AMPM', isPM: pm })} aria-pressed={s.isPM === pm}><SunMoon pm={pm} /><b>{name}</b></button>
  );
  return (
    <Room bg="room-evening" label="알람 맞추기" className="room--alarm">
      {(showTarget || owQuest) && (
        <aside className="alarm__goal">
          {owQuest && <div className={`plan__stop ${s.wrongAttempts > 0 && !s.done ? 'is-glow' : ''}`} data-testid="alarm-quest" aria-label={`오늘의 퀘스트: ${owQuest.placeName}에 ${owQuest.timeText}까지`}><ClockFace min={plan.startTime} /><div><CardPic img={placeOf(owQuest.placeId)} /><b>{owQuest.timeText}</b><span>{owQuest.placeName}</span></div></div>}
          {showTarget && <div className={`plan__stop ${s.revealed || s.hintTarget === 'badge' ? 'is-glow' : ''}`} aria-label={`맞출 시각 ${fmt(s.correctWake)}`}><ClockFace min={s.correctWake} /><div><CardPic img="wakeup" /><b>{fmt(s.correctWake)}</b><span>일어나기</span></div></div>}
        </aside>
      )}
      <section className="handy handy--wide" aria-label="휴대폰 알람">
        <div className="alarm__left">
          <AlarmClock min={now} on={s.enabled} ringing={s.done} />
          <div className="alarm__halves">{half(false, '오전')}{half(true, '오후')}</div>
        </div>
        <div className="alarm__set">
          <div className="alarm__digits">
            <div>{step('시 올리기', 'INC_HOUR')}<b aria-live="polite">{s.hour12}</b>{step('시 내리기', 'DEC_HOUR')}</div>
            <i aria-hidden="true">:</i>
            <div>{step('분 올리기', 'INC_MIN')}<b aria-live="polite">{String(s.minute).padStart(2, '0')}</b>{step('분 내리기', 'DEC_MIN')}</div>
          </div>
          <div className="alarm__end">
            <button type="button" className={`alarm__bell ${s.enabled ? 'is-on' : ''} ${press === 'BELL' || (!s.enabled && s.hintTarget === 'switch') ? 'is-glow' : ''}`} role="switch" aria-checked={s.enabled} aria-label="알람 켜기" onClick={() => dispatch({ type: 'TOGGLE_ENABLED' })}><Bell on={s.enabled} /><b>{s.enabled ? '켜짐' : '꺼짐'}</b></button>
            <BigButton ariaLabel="알람 저장" variant={s.enabled ? 'primary' : 'ghost'} reveal={press === 'SAVE'} onPress={() => dispatch({ type: 'SAVE' })}>저장 ✓</BigButton>
          </div>
        </div>
      </section>
    </Room>
  );
}

/** 가방 챙기기: 물건 그림을 누르면 가방 주머니로, 가방 속 그림을 누르면 다시 방으로 */
export function BagScene({ items, company, weather, level, seed, hintSignal, onFinish, onSceneState }) {
  const [s, dispatch] = useReducer(bagReducer, null, () => initBag({ items, company, weather, level, seed }));
  const speech = useSceneShell(s, dispatch, { hintSignal, summary: bagSummary, onFinish, onSceneState, text: s.feedback, sayKey: s.wrongAttempts,
    hintText: (st) => { // 도움 사다리: 볼 곳 → 구체적으로 → 지금 누를 것이 반짝임 (잘못 넣은 것부터 빼기)
      const n = bagNext(st);
      if (st.revealed) return n.ok ? '반짝이는 단추를 눌러요.' : '반짝이는 그림을 눌러요.';
      return st.asks <= 1 ? '위의 날씨와 회사를 봐요.' : n.out.length ? '안 가져가는 물건이 있어요.' : '회사 물건과 날씨 물건을 넣어요.';
    } });
  useEffect(() => { speech.say('내일 가져갈 물건을 가방에 넣어요.'); }, []); // eslint-disable-line react-hooks/exhaustive-deps
  const help = s.revealed && !s.done ? bagNext(s) : null;
  const byId = (id) => s.pool.find((x) => x.id === id);
  const worn = (id) => s.neutralIds.includes(id); // 장화: 가방에 넣지 않고 신음 → 고르면 그 자리에서 ✓
  // 넣는 물건의 이름을 말해 줌 (글을 안 읽어도 무엇인지 알게)
  const toggle = (id) => { if (!s.packed.includes(id)) speech.say(byId(id)?.name ?? '', { force: true }); sfx.play(s.packed.includes(id) ? 'drop' : 'pop'); dispatch({ type: 'TOGGLE_ITEM', itemId: id }); };
  return (
    <Room bg="room-evening" label="가방 챙기기" className="room--bag">
      <OpenBag items={s.packed.filter((id) => !worn(id)).map(byId).filter(Boolean)} onTake={toggle} glow={help?.out} />
      <div className="room-signs">
        <Sign weather={weather?.id ?? 'sunny'} name={weather?.name ?? '맑음'} glow={s.hintTarget === 'banner'} aria-label={`내일 날씨 ${weather?.name ?? '맑음'}`} />
        <Sign pic={placeOf(company.id)} name={company.name} glow={s.hintTarget === 'banner'} />
        {s.hintTarget && s.companyIds.map((id) => <span key={id} className="room-sign is-need"><CardPic item={id} /></span>)}
      </div>
      <section className="shelf" aria-label="방에 있는 물건">
        {s.pool.filter((it) => worn(it.id) || !s.packed.includes(it.id)).map((it) => <ItemTile key={it.id} id={it.id} name={itemLabel(it)} on={s.packed.includes(it.id)} glow={help?.put.includes(it.id)} aria-label={worn(it.id) ? `${it.name} 신기` : `${it.name} 가방에 넣기`} aria-pressed={worn(it.id) ? s.packed.includes(it.id) : undefined} onClick={() => toggle(it.id)} />)}
      </section>
      <div className="room__go is-right"><BigButton ariaLabel="다 챙겼어요" reveal={help?.ok} onPress={() => dispatch({ type: 'SUBMIT' })}>다 챙겼어요 ✓</BigButton></div>
    </Room>
  );
}
