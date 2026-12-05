# M7(집 준비 + 회사 찾아가기) 결과 검토 요청

배경: 특수교육대상 전공과(성인) 학생용 출근 시뮬레이터 v3, 태블릿 터치, 가/나/다. M7에서 만든 것: E1 전날 준비(출근 카드 방식 A 보기 고르기·B 시간 블록 누르기로 놓기·C 지도 앱 읽기 → 알람 → 가방), E2 아침 준비(기상·늦잠 대처·날씨 앱·현관 준비물), E6 회사 찾아가기(회사 동네 지도 2개: 햇살베이커리 앞·별빛동, 함정 간판). 엔진(homeE1/E2.js)은 당신이 썼고 Claude가 테스트·화면·연결을 함. Claude가 찾아 고친 것: 카드의 나갈 시각이 5분 단위가 아니어서 보기와 어긋남, 회사 준비물(extraItems)이 가방에 안 나옴. 아래 화면 코드를 보고 '반드시 고칠 것 / 고치면 좋은 것 / 그대로 둘 것'으로: 전공과 학생에게 어려운 화면·문구, 터치 크기·조작, 엔진과 화면의 어긋남(액션 이름·상태 필드), 현실과 다른 점.

## src/scenes/home/E1Scenes.jsx
```jsx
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
export const ITEM_EMOJI = {
  'transit-card': '💳', phone: '📱', umbrella: '☂️', mask: '😷', coat: '🧥', fan: '🪭', water: '💧', boots: '👢',
  'name-tag': '🪪', apron: '🧑‍🍳', 'work-gloves': '🧤', game: '🎮', snack: '🍪', pillow: '🛏️', doll: '🧸',
};

// 공통: 피드백 음성, 힌트 버튼, 끝나면 잠깐 뒤 onFinish
function useSceneShell(state, dispatch, { hintSignal, summary, onFinish, speechKey }) {
  const speech = useSpeech();
  useEffect(() => { if (state.feedback) speech.say(state.feedback, { force: true }); }, [state.feedback, state.wrongAttempts]); // eslint-disable-line react-hooks/exhaustive-deps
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
export function CardScene({ plan, routine, company, level, seed, hintSignal, onFinish }) {
  const [s, dispatch] = useReducer(cardReducer, null, () => initCard({ plan, routine, method: 'A', level, seed }));
  const speech = useSceneShell(s, dispatch, { hintSignal, summary: cardSummary, onFinish });
  useEffect(() => {
    speech.say(`내일 ${josa(company.name, '은/는')} ${fmt(plan.startTime)} 출근이에요. 몇 시에 일어나야 할까요?`, { id: 'card.start' });
  }, []); // eslint-disable-line react-hooks/exhaustive-deps
  return (
    <main className="home-scene home-scene--card">
      <section className="work-card" aria-label="나의 출근 안내 카드">
        <p className="work-card__kicker">나의 출근 안내 카드 · 내일</p>
        <h2 className="work-card__title">🏢 {company.name}</h2>
        <ul className="work-card__rows">
          <li className={s.hintTarget ? 'is-clue' : ''}><span>출근 시각</span><b>{fmt(plan.startTime)}</b></li>
          <li className={s.hintTarget ? 'is-clue' : ''}><span>집에서 나갈 시각</span><b>{fmt(s.leaveHome)}</b></li>
          <li className={s.hintTarget ? 'is-clue' : ''}><span>나의 준비 시간</span><b>{s.prepMinutes}분</b></li>
        </ul>
        {level !== 'ga' && <p className="work-card__tip">나갈 시각에서 준비 시간만큼 빼요.</p>}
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
export function CardBScene({ plan, routine, company, level, seed, hintSignal, onFinish }) {
  const [s, dispatch] = useReducer(cardReducer, null, () => initCard({ plan, routine, method: 'B', level, seed }));
  const speech = useSceneShell(s, dispatch, { hintSignal, summary: cardSummary, onFinish });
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
                onClick={() => { if (picked) { dispatch({ type: 'PLACE_BLOCK', blockId: picked, slotIndex: i }); setPicked(null); } }}>
                {b ? <><b>{b.label}</b><span>{b.minutes}분</span></> : <span>{s.revealed ? SLOT_NAME[slotId] : '여기'}</span>}
              </button>
            );
          })}
          <div className="timeline__end">🏢<br />{fmt(plan.startTime)}</div>
        </div>
        {s.timelineReady && <p className="timeline__wake">⏰ 일어날 시각은 <b>{fmt(s.correctWake)}</b>이에요.</p>}
      </section>
      <section className="home-choices">
        <div className="timeline__blocks">
          {s.blocks.filter((b) => !s.placed.includes(b.id)).map((b) => (
            <button key={b.id} type="button" className={`item-card ${picked === b.id ? 'is-packed' : ''}`} aria-pressed={picked === b.id} onClick={() => setPicked(b.id)}>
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
export function CardCScene({ plan, routine, company, level, seed, hintSignal, onFinish }) {
  const [s, dispatch] = useReducer(cardReducer, null, () => initCard({ plan, routine, method: 'C', level, seed }));
  const speech = useSceneShell(s, dispatch, { hintSignal, summary: cardSummary, onFinish });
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
        <p className="mapapp__route">🏠 우리 집 → 🏢 {company.name}</p>
        <ul className="mapapp__legs">
          <li>🚶 걷기 <b>{m.walkMinutes}분</b></li>
          <li>🚌 <b>{m.busNumber}번</b> {m.headsign} 방면 <b>{m.busMinutes}분</b></li>
          <li className="mapapp__total">모두 <b>{m.walkMinutes + m.busMinutes}분</b></li>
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
            <p className="home-choices__q">🚪 출근 {fmt(plan.startTime)}, 여유 10분 — 집에서 몇 시에 나가요?</p>
            <div className="home-choices__row">{s.leaveOptions.map((t) => pickBtn(t, false, fmt(t), () => dispatch({ type: 'SUBMIT', leave: t }), t === s.correctLeave))}</div>
          </>
        )}
      </section>
    </main>
  );
}

/** 알람 맞추기: 오전/오후·시·분(5분)·켜짐 스위치·저장 */
export function AlarmScene({ plan, correctWake, level, seed, hintSignal, onFinish }) {
  const [s, dispatch] = useReducer(alarmReducer, null, () => initAlarm({ correctWake, plan, level, seed }));
  const speech = useSceneShell(s, dispatch, { hintSignal, summary: alarmSummary, onFinish });
  useEffect(() => { speech.say(`휴대폰 알람을 ${fmt(s.correctWake)}에 맞춰요. 켜짐도 확인해요.`, { id: 'alarm.start' }); }, []); // eslint-disable-line react-hooks/exhaustive-deps
  const btn = (label, type) => (
    <button type="button" className="phone__step" aria-label={label} onClick={() => dispatch({ type })}>{label.includes('올리') ? '▲' : '▼'}</button>
  );
  return (
    <main className="home-scene home-scene--alarm">
      <section className="phone" aria-label="휴대폰 알람">
        <p className="phone__app">⏰ 알람</p>
        {(s.showTargetBadge || s.revealed) && <p className={`phone__target ${s.revealed ? 'is-reveal' : ''}`}>맞출 시각 {fmt(s.correctWake)}</p>}
        <div className="phone__time">
          <button type="button" className={`phone__ampm ${s.isPM ? '' : 'is-on'}`} onClick={() => dispatch({ type: 'SET_AMPM', isPM: false })} aria-pressed={!s.isPM}>오전</button>
          <button type="button" className={`phone__ampm ${s.isPM ? 'is-on' : ''}`} onClick={() => dispatch({ type: 'SET_AMPM', isPM: true })} aria-pressed={s.isPM}>오후</button>
          <div className="phone__col">{btn('시 올리기', 'INC_HOUR')}<b aria-live="polite">{s.hour12}</b>{btn('시 내리기', 'DEC_HOUR')}</div>
          <span className="phone__colon">:</span>
          <div className="phone__col">{btn('분 올리기', 'INC_MIN')}<b aria-live="polite">{String(s.minute).padStart(2, '0')}</b>{btn('분 내리기', 'DEC_MIN')}</div>
        </div>
        <button type="button" className={`phone__switch ${s.enabled ? 'is-on' : ''}`} role="switch" aria-checked={s.enabled} onClick={() => dispatch({ type: 'TOGGLE_ENABLED' })}>
          <span className="phone__knob" /> {s.enabled ? '켜짐' : '꺼짐'}
        </button>
        <BigButton ariaLabel="알람 저장" onPress={() => dispatch({ type: 'SAVE' })}>저장</BigButton>
      </section>
    </main>
  );
}

/** 가방 챙기기: 물건을 눌러 가방에 넣고 빼기 → 다 챙겼어요 */
export function BagScene({ items, company, weather, level, seed, hintSignal, onFinish }) {
  const [s, dispatch] = useReducer(bagReducer, null, () => initBag({ items, company, weather, level, seed }));
  const speech = useSceneShell(s, dispatch, { hintSignal, summary: bagSummary, onFinish });
  useEffect(() => { speech.say(`내일 날씨는 ${weather?.name ?? '맑음'}이에요. 회사에 가져갈 것만 가방에 넣어요.`, { id: 'bag.start' }); }, []); // eslint-disable-line react-hooks/exhaustive-deps
  const required = new Set([...s.essentialIds, ...s.companyIds, ...s.weatherReqIds]);
  return (
    <main className="home-scene home-scene--bag">
      <p className="home-banner">🌤️ 내일 날씨: <b>{weather?.name ?? '맑음'}</b> · 🏢 {company.name}{s.hintTarget ? ` · 준비물: ${company.requiredItems.map((id) => items.find((x) => x.id === id)?.name).join(', ')}` : ''}</p>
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

```

## src/scenes/home/E2Scenes.jsx
```jsx
import { useEffect, useReducer, useRef } from 'react';
import {
  initMorning, morningReducer, morningSummary, fmt,
  initWeatherApp, weatherAppReducer, weatherAppSummary,
  initEntryItems, entryItemsReducer, entryItemsSummary,
} from '../../engine/homeE2.js';
import { ITEM_EMOJI } from './E1Scenes.jsx';
import BigButton from '../../ui/BigButton.jsx';
import { useSpeech } from '../../ui/useSpeech.jsx';
import './home.css';

// E2 아침 준비 장면 (M7): 기상(늦잠 날 대처 포함) → 날씨 앱 → 현관 준비물
// 엔진: src/engine/homeE2.js (Antigravity 작성, 테스트 16개) — feedback은 { tone, text }
const WEATHER_ICON = { sunny: '☀️', rain: '🌧️', hot: '🥵', cold: '🥶', dust: '😷', snow: '❄️' };
const ROUTINE_NAME = { wash: '세수·양치', shower: '샤워', dress: '옷 입기', breakfast: '아침 먹기', medicine: '약 먹기', bag: '가방 챙기기', hair: '머리 정리' };

function useShell(state, dispatch, { hintSignal, summary, onFinish }) {
  const speech = useSpeech();
  const text = state.feedback?.text;
  useEffect(() => { if (text) speech.say(text, { force: true }); }, [text, state.wrongAttempts]); // eslint-disable-line react-hooks/exhaustive-deps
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
}

const Note = ({ fb }) => (fb?.text ? <p className={`home-note is-${fb.tone ?? 'info'}`} role="status">{fb.text}</p> : null);

/** 기상: 알람 끄고 일어나기 → 아침 준비 / 늦잠 날: 줄일 준비 고르기 또는 회사에 연락 */
export function MorningScene({ plan, routine, company, level, overslept, seed, hintSignal, onFinish }) {
  const [s, dispatch] = useReducer(morningReducer, null, () => initMorning({ plan, routine, company, level, overslept, seed }));
  useShell(s, dispatch, { hintSignal, summary: morningSummary, onFinish });
  return (
    <main className="home-scene home-scene--morning">
      <section className="morning">
        <p className="morning__clock">⏰ {fmt(s.currentMin)} <small>· 나갈 시각 {fmt(s.leaveMin)}</small></p>
        <Note fb={s.feedback} />
        {s.phase === 'wake' && (
          <div className="home-choices__row">
            <BigButton variant="ghost" ariaLabel="알람 5분 더 자기" onPress={() => dispatch({ type: 'SNOOZE' })}>😴 5분만 더</BigButton>
            <BigButton ariaLabel="알람 끄고 일어나기" onPress={() => dispatch({ type: 'WAKE_UP' })}>☀️ 일어나기</BigButton>
          </div>
        )}
        {s.phase === 'routine' && (
          <>
            <ul className="morning__routine">{s.activities.map((a) => <li key={a.activityId}>{ROUTINE_NAME[a.activityId] ?? a.activityId} {a.minutes}분</li>)}</ul>
            <BigButton ariaLabel="준비 다 했어요" onPress={() => dispatch({ type: 'FINISH_ROUTINE' })}>준비 다 했어요</BigButton>
          </>
        )}
        {(s.phase === 'decide' || s.phase === 'decide_late') && (
          <div className="morning__choices">
            {s.strategyChoices.map((c) => <BigButton key={c.id} variant="ghost" ariaLabel={c.label} onPress={() => dispatch({ type: 'CHOOSE_STRATEGY', choiceId: c.id })}>{c.label}</BigButton>)}
          </div>
        )}
        {s.phase === 'cut' && (
          <>
            <p className="morning__saved">줄인 시간 <b>{s.savedMinutes}분</b> / 필요한 시간 {s.oversleptMin}분</p>
            <div className="morning__cuts">
              {s.activities.map((a) => (
                <button key={a.activityId} type="button" className={`item-card ${s.cutIds.includes(a.activityId) ? 'is-packed' : ''}`} disabled={a.locked}
                  aria-pressed={s.cutIds.includes(a.activityId)} onClick={() => dispatch({ type: 'TOGGLE_CUT', activityId: a.activityId })}>
                  <span>{s.cutIds.includes(a.activityId) ? '✂️ 줄임' : a.mandatory ? '꼭 해요' : ''}</span><b>{ROUTINE_NAME[a.activityId] ?? a.activityId}</b><span>{a.minutes}분</span>
                </button>
              ))}
            </div>
            <BigButton ariaLabel="이렇게 준비해요" onPress={() => dispatch({ type: 'CONFIRM_CUT' })}>이렇게 준비해요</BigButton>
          </>
        )}
        {s.phase === 'contact' && (
          <div className="morning__choices">
            <p className="home-choices__q">📱 {company?.name} 담당자에게 보낼 말</p>
            {s.messageChoices.map((m) => <BigButton key={m.id} variant="ghost" ariaLabel={m.label} onPress={() => dispatch({ type: 'SEND_MESSAGE', messageId: m.id })}>{m.label}</BigButton>)}
          </div>
        )}
      </section>
    </main>
  );
}

/** 날씨 앱: 오늘 날씨를 보고 챙길 물건 고르기 */
export function WeatherAppScene({ weather, items, level, seed, hintSignal, onFinish }) {
  const [s, dispatch] = useReducer(weatherAppReducer, null, () => initWeatherApp({ weather, items, level, seed }));
  useShell(s, dispatch, { hintSignal, summary: weatherAppSummary, onFinish });
  return (
    <main className="home-scene home-scene--weather">
      <section className="phone phone--weather" aria-label="날씨 앱">
        <p className="phone__app">🌤️ 날씨</p>
        <p className="weather__now"><span className="weather__icon">{WEATHER_ICON[weather?.id] ?? '☀️'}</span><b>{weather?.name ?? '맑음'}</b></p>
        <Note fb={s.feedback} />
      </section>
      <section className="home-choices">
        <p className="home-choices__q">🎒 무엇을 챙길까요?</p>
        <div className="home-choices__row">
          {s.options.map((o) => (
            <button key={o.id} type="button" className={`item-card ${s.selected.includes(o.id) ? 'is-packed' : ''} ${s.revealed && o.correct ? 'is-reveal' : ''}`}
              aria-pressed={s.selected.includes(o.id)} onClick={() => dispatch({ type: 'TOGGLE_OPTION', optionId: o.id })}>
              <span className="item-card__icon">{o.itemIds.length ? o.itemIds.map((id) => ITEM_EMOJI[id] ?? '📦').join('') : '🙆'}</span><span>{o.name}</span>
            </button>
          ))}
        </div>
        <BigButton ariaLabel="이걸로 챙겨요" onPress={() => dispatch({ type: 'SUBMIT' })}>이걸로 챙겨요</BigButton>
      </section>
    </main>
  );
}

/** 현관 준비물: 신발장 위 물건을 집어 들고 나가기 */
export function EntryItemsScene({ company, weather, items, level, seed, hintSignal, onFinish }) {
  const [s, dispatch] = useReducer(entryItemsReducer, null, () => initEntryItems({ company, weather, items, level, seed }));
  useShell(s, dispatch, { hintSignal, summary: entryItemsSummary, onFinish });
  return (
    <main className="home-scene home-scene--entry">
      <p className="home-banner">🚪 현관 · 오늘 날씨 {WEATHER_ICON[weather?.id] ?? '☀️'} {weather?.name ?? '맑음'} · 🏢 {company?.name}</p>
      <div className="bag">
        <section className="bag__shelf" aria-label="현관에 있는 물건">
          {s.shelfItems.filter((it) => !s.grabbed.includes(it.id)).map((it) => (
            <button key={it.id} type="button" className={`item-card ${s.revealed && s.mustGrabIds?.includes(it.id) ? 'is-reveal' : ''}`} onClick={() => dispatch({ type: 'TOGGLE_ITEM', itemId: it.id })} aria-label={`${it.name} 챙기기`}>
              <span className="item-card__icon">{ITEM_EMOJI[it.id] ?? '📦'}</span><span>{it.name}</span>
            </button>
          ))}
        </section>
        <section className="bag__bag" aria-label="챙긴 물건">
          <p className="bag__title">🙌 챙긴 물건</p>
          <Note fb={s.feedback} />
          <div className="bag__items">
            {s.grabbed.map((id) => {
              const it = s.shelfItems.find((x) => x.id === id);
              return (
                <button key={id} type="button" className="item-card is-packed" onClick={() => dispatch({ type: 'TOGGLE_ITEM', itemId: id })} aria-label={`${it?.name} 내려놓기`}>
                  <span className="item-card__icon">{ITEM_EMOJI[id] ?? '📦'}</span><span>{it?.name}</span>
                </button>
              );
            })}
          </div>
          <BigButton ariaLabel="집에서 나가기" onPress={() => dispatch({ type: 'LEAVE_HOME' })}>🚪 나가요</BigButton>
        </section>
      </div>
    </main>
  );
}

```
