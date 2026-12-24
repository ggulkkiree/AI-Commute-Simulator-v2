import { useEffect, useReducer, useState } from 'react';
import { sfx } from '../../ui/sfx.js';
import {
  initMorning, morningReducer, morningSummary, fmt,
  initWeatherApp, weatherAppReducer, weatherAppSummary, weatherNext,
  initEntryItems, entryItemsReducer, entryItemsSummary, entryNext,
} from '../../engine/homeE2.js';
import BigButton from '../../ui/BigButton.jsx';
import TurnCards, { SpeakerIcon } from '../../ui/TurnCards.jsx';
import { CardPic } from '../../ui/Haebot.jsx';
import { avatarUrl } from '../../ui/avatarArt.js';
import { preload } from '../../ui/preload.js';
import { usePaused } from '../../ui/pausedContext.js';
import { josa } from '../../engine/korean.js';
import { placeOf } from '../../data/briefing.js';
import { useAppState } from '../../storage/useAppState.jsx';
import { Room, useSceneShell, ClockFace, AlarmClock, Sign, WeatherArt, ItemTile, OpenBag, SendIcon, itemLabel, minutesPic } from './RoomKit.jsx';

// E2 아침 준비 장면 (M7 → 2026-12-24 그림으로 다시): 일어나기·아침 준비(늦잠 날 대처 포함) → 날씨 → 현관 준비물
// 엔진: src/engine/homeE2.js (Antigravity 작성, 테스트 16개) — feedback은 { tone, text }
const ROUTINE = { // 이름 · 하는 곳 그림 · 어디에 있나(%) · 세면대 뒤에 서면 cut, 식탁에 앉으면 sit
  wash: { name: '세수·양치', bg: 'do-wash', x: 41, cut: true }, shower: { name: '샤워', bg: 'do-shower', x: null }, dress: { name: '옷 입기', bg: 'do-dress', x: 44 },
  breakfast: { name: '아침 먹기', bg: 'do-breakfast', x: 46.2, sit: true }, medicine: { name: '약 먹기', bg: 'do-breakfast', x: 46.2, sit: true }, bag: { name: '가방 챙기기', bg: 'room-morning', x: 46 }, hair: { name: '머리 정리', bg: 'do-dress', x: 44 },
};
const nameOf = (id) => ROUTINE[id]?.name ?? id;
const DO_MS = 1700;
const fbKey = (s) => `${s.wrongAttempts}:${s.asks}`;

const STRATEGY = { rush: { img: 'late', label: '빨리 준비해요' }, normal: { img: 'mug', label: '천천히 해요' }, notify: { img: 'phone', label: '회사에 알려요' }, ignore: { img: 'walk', label: '그냥 가요' }, absent: { img: 'stay-home', label: '안 가요' } };

// 회사에 보낼 말을 그림으로 (빠진 것은 ?): 왜 · 얼마나 늦는지
const MESSAGE = {
  proper: (min) => [[<CardPic img="wakeup" />, '늦잠'], [minutesPic(min), `${min}분 늦게`]],
  incomplete: () => [[<CardPic img="late" />, '늦어요'], [<span className="card-pic is-hole"><i>?</i></span>, '몇 분?']],
  absent: () => [[<CardPic img="stay-home" />, '안 가요']],
};

/** 아침: 알람 끄고 일어나기 → 준비를 하나씩 / 늦잠 날: 줄일 준비 고르기 또는 회사에 연락 */
export function MorningScene({ plan, routine, company, weather, level, overslept, seed, hintSignal, onFinish, onSceneState }) {
  const [s, dispatch] = useReducer(morningReducer, null, () => initMorning({ plan, routine, company, level, overslept, seed }));
  const speech = useSceneShell(s, dispatch, { hintSignal, summary: morningSummary, onFinish, onSceneState, text: s.feedback?.text, sayKey: fbKey(s) });
  const { active } = useAppState();
  // 힌트·오답 때 엔진이 정한 정답(highlight: 행동 id·선택지 id·활동 id 목록)을 강조 (M7 결과 검토)
  const hl = s.feedback?.highlight;
  const isHl = (id) => hl === id || (Array.isArray(hl) && hl.includes(id));
  const enough = s.phase === 'cut' && s.savedMinutes >= s.oversleptMin; // 도움이 켜졌을 때: 모자라면 줄일 준비가, 다 줄였으면 '이렇게 해요'가 반짝

  // 아침 준비: 나의 순서대로 하나씩 누름. 누르면 그곳으로 가서 하고, 시계가 그만큼 감 (채점은 하지 않음 — 순서가 다르면 먼저 할 일을 알려 줌)
  const acts = s.activities;
  const [did, setDid] = useState([]);
  const [now, setNow] = useState(null);
  const [slips, setSlips] = useState(0); // 지금 할 준비를 두고 다른 것을 고른 횟수
  const next = acts.find((a) => !did.includes(a.activityId));
  const [going, setGoing] = useState(null); // 방금 고른 것 (곧 그곳으로 감)
  const paused = usePaused();
  useEffect(() => { preload(...new Set(acts.map((a) => `images/scenes/v4/${ROUTINE[a.activityId]?.bg ?? 'room-morning'}.webp`)), 'images/scenes/v4/do-breakfast-front.webp'); }, []); // eslint-disable-line react-hooks/exhaustive-deps
  const doIt = (id) => {
    if (id !== next?.activityId) { speech.say(`먼저 ${josa(nameOf(next.activityId), '을/를')} 해요.`, { force: true }); setSlips((n) => n + 1); return false; }
    speech.say(nameOf(id), { force: true }); setSlips(0);
    setGoing(id);
    return true;
  };
  useEffect(() => { // 가서 → 하고 → 다음 (쉬는 동안에는 멈춤)
    if (paused || (!going && !now)) return undefined;
    const t = setTimeout(() => {
      if (now) { setDid((d) => [...d, now]); setNow(null); } else { setNow(going); setGoing(null); }
    }, now ? DO_MS : 350);
    return () => clearTimeout(t);
  }, [going, now, paused]);
  useEffect(() => { if (s.phase === 'routine' && !next && !now) dispatch({ type: 'FINISH_ROUTINE' }); }, [s.phase, next, now]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { if (now) sfx.play({ wash: 'wash', shower: 'shower', dress: 'dress', breakfast: 'eat', medicine: 'drop', bag: 'zip' }[now] ?? 'whoosh'); }, [now]);
  useEffect(() => { // 자명종: 일어날 때까지 따르릉
    if (s.phase !== 'wake' || paused) return undefined;
    sfx.play('alarm'); const t = setInterval(() => sfx.play('alarm'), 1700); return () => clearInterval(t);
  }, [s.phase, paused]);
  const spent = acts.filter((a) => did.includes(a.activityId) || now === a.activityId).reduce((n, a) => n + a.minutes, 0);
  const clock = s.phase === 'routine' || s.phase === 'done' ? Math.min(s.currentMin + (s.phase === 'routine' ? spent : 0), Math.max(s.currentMin, s.leaveMin)) : s.currentMin;
  const rest = acts.filter((a) => !did.includes(a.activityId));
  const show = rest.length <= 3 || level === 'ga' ? rest.slice(0, 4) : [rest[0], ...rest.slice(1, 3)]; // 한 번에 세 장까지 (가는 네 장)
  const cards = [...show].sort((a, b) => a.activityId.localeCompare(b.activityId)); // 정답이 늘 맨 왼쪽이 되지 않게 고른 차례와 다르게

  const [cutTry, setCutTry] = useState(0);
  const [heard, setHeard] = useState(null);
  const place = now ? ROUTINE[now] : null;
  const dressed = !acts.some((a) => a.activityId === 'dress') || did.includes('dress') || now === 'dress' || s.phase === 'done'; // 옷 입기 전에는 잠옷
  const bg = place?.bg ?? (s.phase === 'wake' ? 'room-wake' : 'room-morning');
  return (
    <Room key={bg} bg={bg} sky={weather?.id} label="아침 준비" className={`room--morning ${now ? 'is-doing' : ''}`}>
      {!['wake', 'cut', 'contact'].includes(s.phase) && !(place && place.x == null) && <img className={`room__me ${place?.cut ? 'is-cut' : place?.sit ? 'is-sit' : ''}`} style={{ left: `${place?.x ?? 91}%` }} src={avatarUrl(active?.avatar, dressed ? 'work' : 'sleep')} alt="나" draggable="false" />}
      {place?.sit && <img className="room__front" src={`${import.meta.env.BASE_URL}images/scenes/v4/do-breakfast-front.webp`} alt="" draggable="false" />}
      {s.phase === 'wake'
        ? <div className="room-wake" role="img" aria-label={`알람이 울려요. 지금 ${fmt(clock)}`}><AlarmClock min={clock} ringing /></div>
        : (
          <div className="room-clock" aria-label={`지금 ${fmt(clock)}, 나갈 시각 ${fmt(s.leaveMin)}`}>
            <ClockFace min={clock} smooth /><b>{fmt(clock)}</b><span><CardPic img="door" /><b>{fmt(s.leaveMin)}</b></span>
          </div>
        )}
      {s.phase === 'routine' && <ol className="room-did" aria-label="아침 준비 순서">{acts.map((a) => <li key={a.activityId} className={did.includes(a.activityId) ? 'is-done' : now === a.activityId ? 'is-now' : ''} aria-label={nameOf(a.activityId)}><CardPic item={a.activityId} />{did.includes(a.activityId) && <i aria-hidden="true">✓</i>}</li>)}</ol>}
      {now && <div className="room-do"><CardPic item={now} /><b>{nameOf(now)}</b></div>}

      {s.phase === 'wake' && <TurnCards label="알람이 울려요" glow={isHl('WAKE_UP') ? 'up' : null} cards={[{ id: 'more', item: 'pillow', label: '더 자요', aria: '알람 5분 더 자기' }, { id: 'up', img: 'wakeup', label: '일어나요', aria: '알람 끄고 일어나기' }]}
        onPick={(id) => { dispatch({ type: id === 'up' ? 'WAKE_UP' : 'SNOOZE' }); return id === 'up'; }} />}
      {s.phase === 'routine' && !now && rest.length > 0 && <TurnCards label="다음에 할 준비" glow={isHl('FINISH_ROUTINE') || level === 'da' || slips >= (level === 'na' ? 2 : 3) ? next?.activityId : null} cards={cards.map((a) => ({ id: a.activityId, item: a.activityId, label: nameOf(a.activityId) }))} onPick={doIt} />}
      {(s.phase === 'decide' || s.phase === 'decide_late') && <TurnCards key={s.phase} label="어떻게 할까요?" glow={s.strategyChoices.find((c) => isHl(c.id))?.id ?? null} cards={s.strategyChoices.map((c) => ({ id: c.id, ...STRATEGY[c.id], aria: c.label }))}
        onPick={(id) => { dispatch({ type: 'CHOOSE_STRATEGY', choiceId: id }); return id === (s.phase === 'decide' ? 'rush' : 'notify'); }} />}
      {s.phase === 'cut' && (
        <>
          <div className="cut-gauge" role="status" aria-label={`줄인 시간 ${s.savedMinutes}분, 필요한 시간 ${s.oversleptMin}분`}><CardPic img="late" /><span><i style={{ width: `${Math.min(100, (s.savedMinutes / s.oversleptMin) * 100)}%` }} /></span><b>{s.savedMinutes}/{s.oversleptMin}분</b></div>
          <section key={cutTry} className="shelf shelf--wide" aria-label="줄일 준비 고르기">
            {acts.map((a) => <ItemTile key={a.activityId} id={a.activityId} name={<>{nameOf(a.activityId)}<em>{a.minutes}분</em></>} on={s.cutIds.includes(a.activityId)} mark="✕" glow={!enough && isHl(a.activityId) && !s.cutIds.includes(a.activityId)} off={a.locked} disabled={a.locked} aria-pressed={s.cutIds.includes(a.activityId)} onClick={() => dispatch({ type: 'TOGGLE_CUT', activityId: a.activityId })} />)}
          </section>
          <div className="room__go"><BigButton ariaLabel="이렇게 준비해요" reveal={enough && Array.isArray(hl)} onPress={() => { dispatch({ type: 'CONFIRM_CUT' }); setCutTry((n) => n + 1); }}>이렇게 해요</BigButton></div>
        </>
      )}
      {s.phase === 'contact' && (
        <section className="say-list" aria-label={`${company?.name ?? '회사'}에 보낼 말`}>
          {s.messageChoices.map((m) => (
            <button key={m.id} type="button" className={`say-line is-pics ${heard === m.id ? 'is-on' : ''} ${isHl(m.id) && heard !== m.id ? 'is-glow' : ''}`} aria-pressed={heard === m.id} aria-label={m.label} onClick={() => { setHeard(m.id); speech.say(m.label, { force: true }); }}>
              <i className="say-line__say" aria-hidden="true"><SpeakerIcon /></i>
              {MESSAGE[m.id](s.lateMin).map(([pic, name]) => <span key={name}>{pic}<b>{name}</b></span>)}
            </button>
          ))}
          <div className="room__go is-inline"><BigButton ariaLabel="보내기" disabled={!heard} reveal={Boolean(heard) && isHl(heard)} onPress={() => dispatch({ type: 'SEND_MESSAGE', messageId: heard })}>보내기<SendIcon /></BigButton></div>
        </section>
      )}
    </Room>
  );
}

/** 날씨 앱: 오늘 날씨 그림을 보고 챙길 물건 고르기. 하나만 고르면 될 때는 카드를 누르는 것이 곧 답 */
export function WeatherAppScene({ weather, items, level, seed, hintSignal, onFinish, onSceneState }) {
  const [s, dispatch] = useReducer(weatherAppReducer, null, () => initWeatherApp({ weather, items, level, seed }));
  useSceneShell(s, dispatch, { hintSignal, summary: weatherAppSummary, onFinish, onSceneState, text: s.feedback?.text, sayKey: fbKey(s) });
  const glow = (id) => s.feedback?.highlight?.includes?.(id) || (s.revealed && s.correctOptionIds.includes(id));
  const help = s.multiSelect && !s.done && (s.revealed || s.feedback?.highlight) ? weatherNext(s) : null; // 여러 개 고르기: 뺄 것 → 더 고를 것 → 다 골랐어요
  const pic = (o) => (o.itemIds.length > 1 ? { node: <span className="card-pic is-pair">{o.itemIds.map((id) => <CardPic key={id} item={id} />)}</span> } : o.itemIds.length ? { item: o.itemIds[0] } : { node: <span className="card-pic is-empty" /> });
  const name = (o) => (o.itemIds.length ? o.itemIds.map((id) => itemLabel(items.find((x) => x.id === id) ?? { id, name: id })).join(' + ') : '없어도 돼요');
  const pickOne = (id) => {
    const act = { type: 'SELECT_OPTION', optionId: id };
    dispatch(act); dispatch({ type: 'SUBMIT' });
    return weatherAppReducer(weatherAppReducer(s, act), { type: 'SUBMIT' }).done;
  };
  return (
    <Room bg="room-morning" sky={weather?.id} label="오늘 날씨" className="room--weather">
      <section className={`handy handy--sky is-${weather?.id ?? 'sunny'}`} aria-label={`날씨 앱: ${weather?.name ?? '맑음'}`}><WeatherArt id={weather?.id} /><b>{weather?.name ?? '맑음'}</b></section>
      {s.multiSelect ? (
        <>
          <section className="shelf shelf--low" aria-label="챙길 물건 고르기">{s.options.map((o) => <ItemTile key={o.id} name={name(o)} on={s.selected.includes(o.id)} glow={help?.out.includes(o.id) || help?.put.includes(o.id)} aria-pressed={s.selected.includes(o.id)} onClick={() => dispatch({ type: 'TOGGLE_OPTION', optionId: o.id })}>{o.itemIds.length ? <CardPic item={o.itemIds[0]} /> : <span className="card-pic is-empty" />}</ItemTile>)}</section>
          <div className="room__go is-corner"><BigButton ariaLabel="다 골랐어요" reveal={help?.ok} onPress={() => dispatch({ type: 'SUBMIT' })}>다 골랐어요 ✓</BigButton></div>
        </>
      ) : <TurnCards label="무엇을 챙길까요?" disabled={s.done} glow={s.options.find((o) => glow(o.id))?.id ?? null} cards={s.options.map((o) => ({ id: o.id, ...pic(o), label: name(o) }))} onPick={pickOne} />}
    </Room>
  );
}

/** 현관 준비물: 가방 속을 보고, 빠진 물건을 집어 들고 나가기 */
export function EntryItemsScene({ company, weather, items, bagItems = null, level, seed, hintSignal, onFinish, onSceneState }) {
  const [s, dispatch] = useReducer(entryItemsReducer, null, () => initEntryItems({ company, weather, items, bagItems, level, seed }));
  const speech = useSceneShell(s, dispatch, { hintSignal, summary: entryItemsSummary, onFinish, onSceneState, text: s.feedback?.text, sayKey: fbKey(s) });
  const byId = (id) => items.find((x) => x.id === id) ?? { id, name: id };
  const worn = (id) => s.neutralIds.includes(id); // 장화: 가방에 넣지 않고 신음 → 고르면 그 자리에서 ✓
  const toggle = (id) => { if (!s.grabbed.includes(id)) speech.say(byId(id).name, { force: true }); sfx.play(s.grabbed.includes(id) ? 'drop' : 'pop'); dispatch({ type: 'TOGGLE_ITEM', itemId: id }); };
  const help = !s.done && (s.revealed || s.feedback?.highlight) ? entryNext(s) : null; // 도로 꺼낼 물건 → 챙길 물건 → 나가요
  return (
    <Room bg="home-hall" label="현관에서 챙기기" className="room--bag room--entry">
      {/* 가방 안에 든 물건을 보여 줌 — 보이지 않는 가방으로 판단시키던 문제 (학생 검토 2026-12-09) */}
      <OpenBag items={[...s.bagItems, ...s.grabbed.filter((id) => !worn(id))].map(byId)} locked={s.bagItems} onTake={toggle} glow={help?.out} label="가방 안" data-testid="entry-bag" />
      <div className="room-signs">
        <Sign weather={weather?.id ?? 'sunny'} name={weather?.name ?? '맑음'} aria-label={`오늘 날씨 ${weather?.name ?? '맑음'}`} />
        <Sign pic={placeOf(company?.id)} name={company?.name ?? '회사'} />
      </div>
      <section className="shelf" aria-label="현관에 있는 물건">
        {s.shelfItems.filter((it) => worn(it.id) || !s.grabbed.includes(it.id)).map((it) => <ItemTile key={it.id} id={it.id} name={itemLabel(it)} on={s.grabbed.includes(it.id)} glow={help?.put.includes(it.id)} aria-label={worn(it.id) ? `${it.name} 신기` : `${it.name} 챙기기`} aria-pressed={worn(it.id) ? s.grabbed.includes(it.id) : undefined} onClick={() => toggle(it.id)} />)}
      </section>
      <div className="room__go is-right"><BigButton ariaLabel="집에서 나가기" reveal={help?.ok} onPress={() => dispatch({ type: 'LEAVE_HOME' })}><CardPic img="door" />나가요</BigButton></div>
    </Room>
  );
}
