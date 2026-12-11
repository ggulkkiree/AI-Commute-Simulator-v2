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

function useShell(state, dispatch, { hintSignal, summary, onFinish, onSceneState }) {
  const speech = useSpeech();
  useEffect(() => { onSceneState?.(state); }, [state]); // eslint-disable-line react-hooks/exhaustive-deps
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
export function MorningScene({ plan, routine, company, level, overslept, seed, hintSignal, onFinish, onSceneState }) {
  const [s, dispatch] = useReducer(morningReducer, null, () => initMorning({ plan, routine, company, level, overslept, seed }));
  useShell(s, dispatch, { hintSignal, summary: morningSummary, onFinish, onSceneState });
  // 힌트·오답 때 엔진이 정한 정답(highlight: 행동 id·선택지 id·활동 id 목록)을 강조 (M7 결과 검토)
  const hl = s.feedback?.highlight;
  const isHl = (id) => hl === id || (Array.isArray(hl) && hl.includes(id));
  return (
    <main className="home-scene home-scene--morning">
      <section className="morning">
        <p className="morning__clock">⏰ {fmt(s.currentMin)} <small>· 나갈 시각 {fmt(s.leaveMin)}</small></p>
        <Note fb={s.feedback} />
        {s.phase === 'wake' && (
          <div className="home-choices__row">
            <BigButton variant="ghost" ariaLabel="알람 5분 더 자기" reveal={isHl('SNOOZE')} onPress={() => dispatch({ type: 'SNOOZE' })}>😴 5분만 더</BigButton>
            <BigButton ariaLabel="알람 끄고 일어나기" reveal={isHl('WAKE_UP')} onPress={() => dispatch({ type: 'WAKE_UP' })}>☀️ 일어나기</BigButton>
          </div>
        )}
        {s.phase === 'routine' && (
          <>
            <ul className="morning__routine">{s.activities.map((a) => <li key={a.activityId}>{ROUTINE_NAME[a.activityId] ?? a.activityId} {a.minutes}분</li>)}</ul>
            <BigButton ariaLabel="준비 다 했어요" reveal={isHl('FINISH_ROUTINE')} onPress={() => dispatch({ type: 'FINISH_ROUTINE' })}>준비 다 했어요</BigButton>
          </>
        )}
        {(s.phase === 'decide' || s.phase === 'decide_late') && (
          <div className="morning__choices">
            {s.strategyChoices.map((c) => <BigButton key={c.id} variant="ghost" ariaLabel={c.label} reveal={isHl(c.id)} onPress={() => dispatch({ type: 'CHOOSE_STRATEGY', choiceId: c.id })}>{c.label}</BigButton>)}
          </div>
        )}
        {s.phase === 'cut' && (
          <>
            <p className="morning__saved">줄인 시간 <b>{s.savedMinutes}분</b> / 필요한 시간 {s.oversleptMin}분</p>
            <div className="morning__cuts">
              {s.activities.map((a) => (
                <button key={a.activityId} type="button" className={`item-card ${s.cutIds.includes(a.activityId) ? 'is-packed' : ''} ${isHl(a.activityId) ? 'is-reveal' : ''}`} disabled={a.locked}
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
            {s.messageChoices.map((m) => <BigButton key={m.id} variant="ghost" ariaLabel={m.label} reveal={isHl(m.id)} onPress={() => dispatch({ type: 'SEND_MESSAGE', messageId: m.id })}>{m.label}</BigButton>)}
          </div>
        )}
      </section>
    </main>
  );
}

/** 날씨 앱: 오늘 날씨를 보고 챙길 물건 고르기 */
export function WeatherAppScene({ weather, items, level, seed, hintSignal, onFinish, onSceneState }) {
  const [s, dispatch] = useReducer(weatherAppReducer, null, () => initWeatherApp({ weather, items, level, seed }));
  useShell(s, dispatch, { hintSignal, summary: weatherAppSummary, onFinish, onSceneState });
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
export function EntryItemsScene({ company, weather, items, bagItems = null, level, seed, hintSignal, onFinish, onSceneState }) {
  const [s, dispatch] = useReducer(entryItemsReducer, null, () => initEntryItems({ company, weather, items, bagItems, level, seed }));
  useShell(s, dispatch, { hintSignal, summary: entryItemsSummary, onFinish, onSceneState });
  const itemName = (id) => items.find((x) => x.id === id)?.name ?? id;
  return (
    <main className="home-scene home-scene--entry">
      <p className="home-banner"><span>🚪 현관 · 오늘 날씨 {WEATHER_ICON[weather?.id] ?? '☀️'} {weather?.name ?? '맑음'} · 🏢 {company?.name}</span></p>
      {/* 가방 안에 든 물건을 보여 줌 — 보이지 않는 가방으로 판단시키던 문제 (학생 검토 2026-12-09) */}
      <p className="home-banner entry__bag" data-testid="entry-bag"><span>🎒 가방 안: {s.bagItems.length ? s.bagItems.map((id) => `${ITEM_EMOJI[id] ?? ''}${itemName(id)}`).join(' · ') : '비어 있어요'}</span></p>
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
