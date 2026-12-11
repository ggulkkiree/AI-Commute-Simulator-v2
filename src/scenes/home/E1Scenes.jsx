import { useEffect, useReducer, useRef, useState } from 'react';
import {
  initCard, cardReducer, cardSummary, fmt,
  initAlarm, alarmReducer, alarmSummary,
  initBag, bagReducer, bagSummary,
} from '../../engine/homeE1.js';
import BigButton from '../../ui/BigButton.jsx';
import { useSpeech } from '../../ui/useSpeech.jsx';
import { josa } from '../../engine/korean.js';
import './home.css';

// E1 전날 준비 장면 (M7): 출근 안내 카드(방식 A) → 알람 맞추기 → 가방 챙기기
// 엔진: src/engine/homeE1.js (Antigravity 작성, Claude 검토·테스트) — 화면은 상태를 그리고 액션만 보냄
// 화면에도 글자로 (음소거·청각 지원 — M7 결과 검토)
export const FeedbackNote = ({ text }) => (text ? <p className="home-note is-info" role="status">{text}</p> : null);
export const WEATHER_ICON = { sunny: '☀️', rain: '🌧️', hot: '🥵', cold: '🥶', dust: '😷', snow: '❄️' };
export const ITEM_EMOJI = {
  'transit-card': '💳', phone: '📱', umbrella: '☂️', mask: '😷', coat: '🧥', fan: '🪭', water: '💧', boots: '👢',
  'name-tag': '🪪', apron: '🧑‍🍳', 'work-gloves': '🧤', game: '🎮', snack: '🍪', pillow: '🛏️', doll: '🧸',
};

// 공통: 피드백 음성, 힌트 버튼, 끝나면 잠깐 뒤 onFinish
// hintText(state): 힌트를 누를 때마다 '지금 무엇을 볼지·누를지'를 말함 (학생 검토 2026-12-09: 첫 힌트가 조용하던 문제)
function useSceneShell(state, dispatch, { hintSignal, summary, onFinish, speechKey, onSceneState, hintText }) {
  const speech = useSpeech();
  // 장면 상태를 앱에 알림 → '지금 할 일' 목록이 ✓ (선생님 요청 2026-12-08)
  useEffect(() => { onSceneState?.(state); }, [state]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { if (state.feedback) speech.say(state.feedback, { force: true }); }, [state.feedback, state.wrongAttempts]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    if (!state.asks) return;
    const text = hintText?.(state) ?? state.feedback;
    if (text) speech.say(text, { force: true });
  }, [state.asks]); // eslint-disable-line react-hooks/exhaustive-deps
  const lastHint = useRef(hintSignal);
  useEffect(() => {
    if (hintSignal === lastHint.current) return;
    lastHint.current = hintSignal;
    dispatch({ type: 'ASK_HINT' });
  }, [hintSignal, dispatch]);
  const finished = useRef(false);
  useEffect(() => {
    if (!state.done || finished.current) return undefined;
    finished.current = true;
    const t = setTimeout(() => onFinish?.(summary(state)), 1100);
    return () => clearTimeout(t);
  }, [state.done]); // eslint-disable-line react-hooks/exhaustive-deps
  return speech;
}

/** 출근 안내 카드: 내일 출근 시각·집에서 나갈 시각·내 준비 시간 → 일어날 시각 고르기 (방식 A) */
export function CardScene({ plan, routine, company, level, seed, hintSignal, onFinish, onSceneState }) {
  const [s, dispatch] = useReducer(cardReducer, null, () => initCard({ plan, routine, method: 'A', level, seed }));
  const speech = useSceneShell(s, dispatch, { hintSignal, summary: cardSummary, onFinish, onSceneState,
    hintText: (st) => (st.revealed ? '밝게 빛나는 시각을 눌러요.'
      : st.asks <= 1 ? (st.matchMode ? "카드를 봐요. '일어날 시각'이 어디 있어요?" : "카드에서 '집에서 나갈 시각'과 '나의 준비 시간'을 찾아봐요.")
        : st.matchMode ? `카드의 일어날 시각은 ${fmt(st.correctWake)}이에요. 아래에서 같은 시각을 찾아요.`
          : `집에서 나갈 시각 ${fmt(st.leaveHome)}에서 준비 시간 ${st.prepMinutes}분을 빼요.`) }); // 도움 사다리: 볼 곳 → 구체적으로 → 정답(세 번째)
  useEffect(() => {
    // 나·다 = 같은 시각 고르기 (선생님 확정 2026-12-09)
    if (s.matchMode) speech.say(`내일 ${josa(company.name, '은/는')} ${fmt(plan.startTime)} 출근이에요. 카드에서 일어날 시각을 찾아요. 아래에서 같은 시각을 눌러요.`, { id: 'card.start' });
    else speech.say(`내일 ${josa(company.name, '은/는')} ${fmt(plan.startTime)} 출근이에요. 몇 시에 일어나야 할까요?`, { id: 'card.start' });
  }, []); // eslint-disable-line react-hooks/exhaustive-deps
  return (
    <main className="home-scene home-scene--card">
      <section className="work-card" aria-label="나의 출근 안내 카드">
        <p className="work-card__kicker">나의 출근 안내 카드 · 내일</p>
        <h2 className="work-card__title">🏢 {company.name}</h2>
        <ul className="work-card__rows">
          <li><span>출근 시각</span><b>{fmt(plan.startTime)}</b></li>
          <li className={s.hintTarget ? 'is-clue' : ''}><span>집에서 나갈 시각</span><b>{fmt(s.leaveHome)}</b></li>
          <li className={s.hintTarget ? 'is-clue' : ''}><span>나의 준비 시간</span><b>{s.prepMinutes}분</b></li>
          {s.matchMode && <li className={`work-card__wake ${s.hintTarget ? 'is-clue' : ''}`} data-testid="card-wake"><span>⏰ 일어날 시각</span><b>{fmt(s.correctWake)}</b></li>}
        </ul>
        {s.matchMode && <p className="work-card__tip">아래에서 같은 시각을 눌러요.</p>}
        <FeedbackNote text={s.feedback} />
      </section>
      <section className="home-choices" aria-label="일어날 시각 고르기">
        <p className="home-choices__q">⏰ 몇 시에 일어날까요?</p>
        <div className="home-choices__row">
          {s.options.map((t) => (
            <BigButton key={t} variant="ghost" ariaLabel={`${fmt(t)}에 일어나기`} reveal={s.revealed && t === s.correctWake}
              onPress={() => dispatch({ type: 'SUBMIT', wake: t })}>
              {fmt(t)}
            </BigButton>
          ))}
        </div>
      </section>
    </main>
  );
}

/** 출근 안내 카드 방식 B (E1 Lv.2·통합 Lv.2): 준비·이동·여유 블록을 출근 시각에서 거꾸로 타임라인에 놓기
 *  블록을 누른 뒤 칸을 누름(끌기 대신 누르기 — 태블릿·다 수준 공통). 다 놓으면 일어날 시각이 계산돼 보임 → 확인 */
export function CardBScene({ plan, routine, company, level, seed, hintSignal, onFinish, onSceneState }) {
  const [s, dispatch] = useReducer(cardReducer, null, () => initCard({ plan, routine, method: 'B', level, seed }));
  const speech = useSceneShell(s, dispatch, { hintSignal, summary: cardSummary, onFinish, onSceneState,
    hintText: (st) => (st.revealed ? '칸에 이름이 나왔어요. 같은 이름의 블록을 놓아요.' : '아래 블록을 하나 눌러요. 그다음 위의 빈 칸을 눌러요.') });
  const [picked, setPicked] = useState(null);
  useEffect(() => {
    speech.say(`내일 ${fmt(plan.startTime)} 출근이에요. 블록을 눌러 시간표 칸에 놓아요.`, { id: 'cardB.start' });
  }, []); // eslint-disable-line react-hooks/exhaustive-deps
  const label = (id) => s.blocks.find((b) => b.id === id);
  const SLOT_NAME = { prep: '내 준비', walk: '정류장 걷기', bus: '버스 타기', move: '버스·걷기', buffer: '여유 시간' };
  return (
    <main className="home-scene home-scene--cardb">
      <section className="timeline" aria-label="출근 시간표">
        <p className="work-card__kicker">🏢 {company.name} · 출근 {fmt(plan.startTime)}</p>
        <div className="timeline__row">
          <div className="timeline__end">⏰<br />{s.timelineReady ? fmt(s.correctWake) : '?'}</div>
          {s.slotOrder.map((slotId, i) => {
            const b = s.placed[i] ? label(s.placed[i]) : null;
            return (
              <button key={slotId} type="button" className={`timeline__slot ${b ? 'is-filled' : ''} ${s.revealed && !b ? 'is-reveal' : ''}`}
                aria-label={b ? `${b.label} ${b.minutes}분 놓음` : `${i + 1}번째 칸${s.revealed ? `: ${SLOT_NAME[slotId]}` : ''}`}
                onClick={() => {
                  if (picked) { dispatch({ type: 'PLACE_BLOCK', blockId: picked, slotIndex: i }); setPicked(null); return; }
                  if (b) { setPicked(b.id); return; } // 놓은 블록을 다시 집어 다른 칸에 놓기
                  speech.say('먼저 아래 블록을 눌러요.', { force: true });
                }}>
                {b ? <><b>{b.label}</b><span>{b.minutes}분</span></> : <span>{s.revealed ? SLOT_NAME[slotId] : '여기'}</span>}
              </button>
            );
          })}
          <div className="timeline__end">🏢<br />{fmt(plan.startTime)}</div>
        </div>
        <FeedbackNote text={s.feedback} />
        {s.timelineReady && <p className="timeline__wake">⏰ 일어날 시각은 <b>{fmt(s.correctWake)}</b>이에요.</p>}
      </section>
      <section className="home-choices">
        <div className="timeline__blocks">
          {s.blocks.filter((b) => !s.placed.includes(b.id)).map((b) => (
            <button key={b.id} type="button" className={`item-card ${picked === b.id ? 'is-packed' : ''}`} aria-pressed={picked === b.id} onClick={() => setPicked((cur) => (cur === b.id ? null : b.id))}>
              <b>{b.label}</b><span>{b.minutes}분</span>
            </button>
          ))}
        </div>
        <BigButton ariaLabel="시간표 확인" disabled={!s.timelineReady} onPress={() => dispatch({ type: 'CONFIRM_TIMELINE' })}>이렇게 정했어요</BigButton>
      </section>
    </main>
  );
}

/** 출근 카드 방식 C (E1 Lv.3·통합 Lv.3): 휴대폰 지도 앱에서 버스 번호·걸리는 시간을 읽고 → 집에서 나갈 시각 고르기 */
export function CardCScene({ plan, routine, company, level, seed, hintSignal, onFinish, onSceneState }) {
  const [s, dispatch] = useReducer(cardReducer, null, () => initCard({ plan, routine, method: 'C', level, seed }));
  const speech = useSceneShell(s, dispatch, { hintSignal, summary: cardSummary, onFinish, onSceneState,
    hintText: (st) => (st.revealed ? '밝게 빛나는 답을 눌러요.' : `휴대폰 지도에서 버스 번호와 '모두 몇 분'을 봐요.`) });
  useEffect(() => { speech.say('휴대폰 지도 앱에서 버스 번호와 걸리는 시간을 찾아요.', { id: 'cardC.start' }); }, []); // eslint-disable-line react-hooks/exhaustive-deps
  const m = s.map;
  const pickBtn = (val, sel, label, onPress, correct) => (
    <BigButton key={String(val)} variant="ghost" ariaLabel={label} reveal={s.revealed && correct} onPress={onPress}>
      {sel ? '✔ ' : ''}{label}
    </BigButton>
  );
  return (
    <main className="home-scene home-scene--cardc">
      <section className="phone phone--map" aria-label="지도 앱">
        <p className="phone__app">🗺️ 지도 · 길찾기</p>
        <FeedbackNote text={s.feedback} />
        <p className="mapapp__route">🏠 우리 집 → 🏢 {company.name}</p>
        <ul className="mapapp__legs">
          <li>🚶 걷기 <b>{m.walkMinutes}분</b></li>
          <li>🚌 <b>{m.busNumber}번</b> {m.headsign} 방면 <b>{m.busMinutes}분</b></li>
          <li className="mapapp__total">모두 <b>{s.correctTravel}분</b></li>
          {s.matchMode && s.step !== 'read' && <li className="mapapp__total" data-testid="map-leave">🚪 나갈 시각 <b>{fmt(s.correctLeave)}</b></li>}
        </ul>
      </section>
      <section className="home-choices">
        {s.step === 'read' ? (
          <>
            <p className="home-choices__q">🚌 몇 번 버스를 타요?</p>
            <div className="home-choices__row">{s.busOptions.map((b) => pickBtn(b, s.selectedBus === b, `${b}번`, () => dispatch({ type: 'SELECT_BUS', busNumber: b }), String(b) === String(m.busNumber)))}</div>
            <p className="home-choices__q">⏱️ 모두 몇 분 걸려요?</p>
            <div className="home-choices__row">{s.travelOptions.map((t) => pickBtn(t, s.selectedTravel === t, `${t}분`, () => dispatch({ type: 'SELECT_TRAVEL', minutes: t }), t === s.correctTravel))}</div>
            <BigButton ariaLabel="다 찾았어요" disabled={s.selectedBus == null || s.selectedTravel == null} onPress={() => dispatch({ type: 'SUBMIT_READ' })}>다 찾았어요</BigButton>
          </>
        ) : (
          <>
            <p className="home-choices__q">{s.matchMode ? "🚪 지도 앱의 '나갈 시각'과 같은 시각을 눌러요" : `🚪 출근 ${fmt(plan.startTime)}, 여유 ${plan.arrivalBuffer ?? 10}분 — 집에서 몇 시에 나가요?`}</p>
            <div className="home-choices__row">{s.leaveOptions.map((t) => pickBtn(t, false, fmt(t), () => dispatch({ type: 'SUBMIT', leave: t }), t === s.correctLeave))}</div>
          </>
        )}
      </section>
    </main>
  );
}

/** 알람 맞추기: 오전/오후·시·분(5분)·켜짐 스위치·저장 */
// owQuest(오픈월드): 맞출 시각을 말해 주지 않고 오늘의 퀘스트만 보여 줌 — 출근 카드(위 '내 카드')의 일어날 시각을 보고 스스로 맞춤
export function AlarmScene({ plan, correctWake, level, seed, hintSignal, onFinish, onSceneState, owQuest = null }) {
  const [s, dispatch] = useReducer(alarmReducer, null, () => initAlarm({ correctWake, plan, level, seed, ow: Boolean(owQuest) }));
  const speech = useSceneShell(s, dispatch, { hintSignal, summary: alarmSummary, onFinish, onSceneState,
    hintText: (st) => (st.asks <= 1 && !st.revealed // 도움 사다리: 볼 곳 → 구체적으로 → 정답(세 번째)
      ? (owQuest ? "위의 '내 카드'를 눌러 일어날 시각을 봐요." : '휴대폰 위에 맞출 시각이 나왔어요. 봐요.')
      : `${fmt(st.correctWake)}에 맞춰요. 위아래 화살표로 시와 분을 맞추고, 켜짐을 보고 '저장'을 눌러요.`) });
  useEffect(() => {
    if (owQuest) speech.say(`오늘의 퀘스트는 ${owQuest.placeName}에 ${owQuest.timeText}까지예요. 출근 카드의 일어날 시각을 보고 알람을 맞춰요.`, { id: 'alarm.start' });
    else speech.say(`휴대폰 알람을 ${fmt(s.correctWake)}에 맞춰요. 켜짐도 확인해요.`, { id: 'alarm.start' });
  }, []); // eslint-disable-line react-hooks/exhaustive-deps
  const btn = (label, type) => (
    <button type="button" className="phone__step" aria-label={label} onClick={() => dispatch({ type })}>{label.includes('올리') ? '▲' : '▼'}</button>
  );
  return (
    <main className="home-scene home-scene--alarm">
      {owQuest && (
        <p className={`home-banner ${s.wrongAttempts > 0 && !s.done ? 'is-recheck' : ''}`} data-testid="alarm-quest"><span>
          📜 오늘의 퀘스트: <b>{owQuest.placeName}</b> · <b>{owQuest.timeText}</b>까지 {owQuest.afternoon ? '🌇 오후 출근' : ''} · 일어날 시각은 출근 카드(위 &apos;내 카드&apos;)에
        </span></p>
      )}
      <section className="phone" aria-label="휴대폰 알람">
        <p className="phone__app">⏰ 알람</p>
        {(s.showTargetBadge || s.revealed || (s.hintTarget === 'badge' && !owQuest)) &&<p className={`phone__target ${s.revealed ? 'is-reveal' : ''}`}>맞출 시각 {fmt(s.correctWake)}</p>}
        <div className="phone__time">
          <button type="button" className={`phone__ampm ${s.isPM ? '' : 'is-on'}`} onClick={() => dispatch({ type: 'SET_AMPM', isPM: false })} aria-pressed={!s.isPM}>오전</button>
          <button type="button" className={`phone__ampm ${s.isPM ? 'is-on' : ''}`} onClick={() => dispatch({ type: 'SET_AMPM', isPM: true })} aria-pressed={s.isPM}>오후</button>
          <div className="phone__col">{btn('시 올리기', 'INC_HOUR')}<b aria-live="polite">{s.hour12}</b>{btn('시 내리기', 'DEC_HOUR')}</div>
          <span className="phone__colon">:</span>
          <div className="phone__col">{btn('분 올리기', 'INC_MIN')}<b aria-live="polite">{String(s.minute).padStart(2, '0')}</b>{btn('분 내리기', 'DEC_MIN')}</div>
        </div>
        <button type="button" className={`phone__switch ${s.enabled ? 'is-on' : ''}`} role="switch" aria-checked={s.enabled} onClick={() => dispatch({ type: 'TOGGLE_ENABLED' })}>
          <span className="phone__knob" /> <span className="phone__switch-label">{s.enabled ? '켜짐' : '꺼짐'}</span>
        </button>
        <FeedbackNote text={s.feedback} />
        <BigButton ariaLabel="알람 저장" onPress={() => dispatch({ type: 'SAVE' })}>저장</BigButton>
      </section>
    </main>
  );
}

/** 가방 챙기기: 물건을 눌러 가방에 넣고 빼기 → 다 챙겼어요 */
export function BagScene({ items, company, weather, level, seed, hintSignal, onFinish, onSceneState }) {
  const [s, dispatch] = useReducer(bagReducer, null, () => initBag({ items, company, weather, level, seed }));
  const speech = useSceneShell(s, dispatch, { hintSignal, summary: bagSummary, onFinish, onSceneState,
    hintText: (st) => (st.revealed ? '밝게 빛나는 물건을 눌러 가방에 넣어요.' : st.asks <= 1 ? '위에 회사 준비물이 나왔어요. 봐요.' : '그 물건을 아래에서 찾아 눌러요. 날씨에 필요한 것도 챙겨요.') }); // 도움 사다리
  useEffect(() => { speech.say(`내일 날씨는 ${weather?.name ?? '맑음'}이에요. 회사에 가져갈 것만 가방에 넣어요.`, { id: 'bag.start' }); }, []); // eslint-disable-line react-hooks/exhaustive-deps
  const required = new Set([...s.essentialIds, ...s.companyIds, ...s.weatherReqIds]);
  return (
    <main className="home-scene home-scene--bag">
      <p className="home-banner"><span>{WEATHER_ICON[weather?.id] ?? '☀️'} 내일 날씨: <b>{weather?.name ?? '맑음'}</b> · 🏢 {company.name}{s.hintTarget ? ` · 준비물: ${s.companyIds.map((id) => items.find((x) => x.id === id)?.name ?? id).join(', ')}` : ''}</span></p>
      <div className="bag">
        <section className="bag__shelf" aria-label="방에 있는 물건">
          {s.pool.filter((it) => !s.packed.includes(it.id)).map((it) => (
            <button key={it.id} type="button" className={`item-card ${s.revealed && required.has(it.id) ? 'is-reveal' : ''}`} onClick={() => dispatch({ type: 'TOGGLE_ITEM', itemId: it.id })} aria-label={`${it.name} 가방에 넣기`}>
              <span className="item-card__icon">{ITEM_EMOJI[it.id] ?? '📦'}</span><span>{it.name}</span>
            </button>
          ))}
        </section>
        <section className="bag__bag" aria-label="가방">
          <p className="bag__title">🎒 가방</p>
          <FeedbackNote text={s.feedback} />
          <div className="bag__items">
            {s.packed.map((id) => {
              const it = s.pool.find((x) => x.id === id);
              return (
                <button key={id} type="button" className="item-card is-packed" onClick={() => dispatch({ type: 'TOGGLE_ITEM', itemId: id })} aria-label={`${it?.name} 빼기`}>
                  <span className="item-card__icon">{ITEM_EMOJI[id] ?? '📦'}</span><span>{it?.name}</span>
                </button>
              );
            })}
          </div>
          <BigButton ariaLabel="다 챙겼어요" onPress={() => dispatch({ type: 'SUBMIT' })}>다 챙겼어요</BigButton>
        </section>
      </div>
    </main>
  );
}
