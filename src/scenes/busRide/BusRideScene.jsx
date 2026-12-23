import { avatarUrl } from '../../ui/avatarArt.js';
import { tripCompany } from '../../engine/homeTrip.js';
import { useEffect, useMemo, useReducer, useRef } from 'react';
import { initBusRide, busRideReducer, OVERSHOOT_LIMIT, rideDisplay, upcomingStopId, busRideSummary, isBusRideSavePoint, restoreBusRide } from '../../engine/sceneMachines/busRide.js';
import { useSceneTimer } from '../../ui/useSceneTimer.js';
import { useSpeech } from '../../ui/useSpeech.jsx';
import TimerGauge from '../../ui/TimerGauge.jsx';
import BigButton from '../../ui/BigButton.jsx';
import CutScene from '../../ui/CutScene.jsx';
import CardTap from '../../ui/CardTap.jsx';
import BusCabin from './BusCabin.jsx';
import BusDoor from './BusDoor.jsx';
import { useStreet } from './useStreet.js';
import { outsideOf } from '../../engine/busView.js';
import { guardInput } from '../../ui/inputGuard.js';
import { josa, countWord } from '../../engine/korean.js';
import './busRide.css';

// 버스 안 장면 (1인칭: 버스 안 시야)
// - 앞 정류장을 떠나면 전광판·방송: "이번 정류장 ○○ / 다음 정류장 △△"
// - 이번 정류장이 내릴 곳이면 도착 전에 하차벨 → "띵동" + 정차 표시등
// - 버스가 감속(내리기 꺼짐) → 완전히 서면 문 열림 → 뒷문 카드 "삑, 하차입니다" → 내림
// - 제한 없음 타이밍이면 '다음 정류장으로' 버튼으로 진행
const DECEL_MS = 1800;
const EARLY_WALK_MIN = 6;
const OVERSHOT_WALK_MIN = 8;

export default function BusRideScene({ world, run, level, timing, paused, avatar, boardClock, hintSignal = 0, onClock, onFinish, initialState = null, onProgress, onCoachEvent, boardStopId = null }) {
  const speech = useSpeech();
  const support = world.supportLevels[level] ?? world.supportLevels.na;
  const coachRef = useRef(onCoachEvent); coachRef.current = onCoachEvent;
  const company = tripCompany(world, run); // 퇴근길이면 반대 방향 길 (OW8)
  const stopName = (id) => world.stops.find((x) => x.id === id)?.name ?? '';
  const [s, dispatch] = useReducer(busRideReducer, null, () => restoreBusRide(initialState) ?? initBusRide(world, {
    routeId: company.routeId, direction: company.direction, boardStopId: boardStopId ?? company.boardStopId, // 임시 정류장에서 타면 한 정류장 더 감 (M8)
    targetStopId: company.alightStopId, trapStopId: run.trapStopId, clock: boardClock,
  }));

  // 이어하기 저장 지점: 정류장을 떠나 달리기 시작할 때
  useEffect(() => { if (isBusRideSavePoint(s)) onProgress?.(s); }, [s.phase, s.departedStopId]); // eslint-disable-line react-hooks/exhaustive-deps
  const display = useMemo(() => rideDisplay(world, s), [world, s]);
  const thisStopId = upcomingStopId(s);
  const segKey = `${s.departedStopId}`;

  useEffect(() => { onClock?.(s.clock); }, [s.clock, onClock]);

  // 오리엔테이션 코치에게 알리는 장면 이벤트 (M6)
  useEffect(() => {
    const emit = (ev) => coachRef.current?.(ev);
    if (s.phase === 'riding') {
      emit('busRide:riding');
      if (thisStopId === company.alightStopId) emit('busRide:thisIsTarget');
      else if (display?.display?.nextStopId === company.alightStopId || display?.display?.nextStop === stopName(company.alightStopId)) emit('busRide:nextIsTarget');
    }
    if (s.phase === 'doorsOpen') emit('busRide:stopped');
    if (s.phase === 'alighted') emit('busRide:alighted');
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [s.phase, segKey]);

  // '지금 할 일' 목록용 (선생님 요청 2026-12-08): 하차벨을 눌렀는지
  useEffect(() => { if (s.bell) coachRef.current?.('busRide:bellPressed'); }, [s.bell]);

  // 구간 시작: 안내 방송 (실제 말투). 잠시 쉬기 중에는 기다렸다가 다시 시작할 때 처음부터 (M3 결과 검토)
  const spokenSeg = useRef(null);
  useEffect(() => {
    if (paused || s.phase !== 'riding' || !display) return;
    if (spokenSeg.current === segKey) return;
    spokenSeg.current = segKey;
    // 방송(실제 정보)과 코치 안내(학습 도움)를 분리: 내릴 곳 이름을 다시 짚어 준다
    const coach = support.compareCard && thisStopId === company.alightStopId
      ? ` 내릴 곳인 ${josa(stopName(thisStopId), '이에요/예요')}. 지금 하차벨을 눌러요.` : '';
    speech.say(display.speech + coach, { id: `ride.${thisStopId}` });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [segKey, s.phase === 'riding', paused]);
  // 잠시 쉬기에서 돌아오면 지금 구간 방송을 다시
  useEffect(() => { if (paused) spokenSeg.current = null; }, [paused]);

  // 정류장 사이 진행 (잠시 쉬기·감속·문 열림 중에는 멈춤)
  const { timer } = useSceneTimer({
    kind: 'betweenStops', timing, paused: paused || s.phase !== 'riding',
    runKey: segKey, onDone: () => dispatch({ type: 'segmentDone' }),
  });

  // 창밖 거리: 달리면 지나가고, 서야 하면 정류장 앞에서 부드럽게 섬 (2026-12-23)
  const rootRef = useRef(null);
  const atIndex = s.stopIds.indexOf(s.atStopId);
  const cabinRef = useStreet({
    rootRef, startName: stopName(s.departedStopId), running: s.phase === 'riding', arriving: s.phase === 'arriving',
    stops: s.bell || atIndex === s.stopIds.length - 1 || atIndex - s.stopIds.indexOf(company.alightStopId) >= OVERSHOOT_LIMIT,
    atName: stopName(s.atStopId), atGoal: s.atStopId === company.alightStopId, sceneryId: thisStopId ?? '', legKey: segKey, paused, stopSec: DECEL_MS / 1000,
  });
  const inCabin = s.phase === 'riding' || s.phase === 'arriving';

  // 감속 → 완전 정차
  useEffect(() => {
    if (s.phase !== 'arriving' || paused) return undefined;
    const passingTarget = !s.bell && s.atStopId === company.alightStopId;
    speech.say(
      s.bell ? '버스가 서고 있어요. 완전히 멈출 때까지 앉아 있어요.'
        : passingTarget ? `${stopName(s.atStopId)}. 하차벨을 누르지 않아서 그냥 지나가요.`
          : `${stopName(s.atStopId)}. 내리는 사람이 없어서 지나가요.`,
      { force: s.bell || passingTarget },
    );
    const t = setTimeout(() => dispatch({ type: 'stopped' }), DECEL_MS);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [s.phase, s.atStopId, paused]);

  useEffect(() => {
    if (s.phase !== 'doorsOpen' || paused) return;
    if (s.forced === 'terminal') speech.say('종점이에요. 모두 내려 주세요.', { force: true });
    else if (s.forced === 'overshoot') speech.say('내릴 곳을 지나쳤어요. 여기서 내려서 걸어서 돌아가요.', { force: true });
    else speech.say(`문이 열렸어요. ${josa(stopName(s.atStopId), '이에요/예요')}. 뒷문에서 카드를 찍고 내릴까요?`);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [s.phase === 'doorsOpen', paused]);

  // 힌트 — 도움 사다리 (선생님 QA 2026-12-09: 정답부터 알려 주지 않기). 정류장 구간이 바뀌면 처음 칸부터
  //   1칸 볼 곳(전광판) → 2칸 비교(내 카드와 같아요?) → 3칸 정답(벨 누르기 / 기다리기)
  const lastHint = useRef(hintSignal);
  const hintRung = useRef({ seg: null, rung: 0 });
  useEffect(() => {
    if (hintSignal === lastHint.current) return;
    lastHint.current = hintSignal;
    dispatch({ type: 'hint' });
    if (hintRung.current.seg !== segKey) hintRung.current = { seg: segKey, rung: 0 };
    const rung = Math.min(hintRung.current.rung + 1, 3);
    hintRung.current.rung = rung;
    const mine = stopName(company.alightStopId);
    const here = stopName(thisStopId);
    const isTarget = thisStopId === company.alightStopId;
    const text = rung === 1 ? '전광판을 봐요. 이번 정류장은 어디예요?'
      : rung === 2 ? `내 카드의 내리는 곳은 ${josa(mine, '이에요/예요')}. 이번 정류장은 ${josa(here, '이에요/예요')}. 같아요?`
        : s.phase === 'doorsOpen' ? (s.atStopId === company.alightStopId ? '내릴 곳이에요. 카드를 찍고 내려요.' : '내릴 곳이 아니에요. 그대로 앉아 있어요.')
          : isTarget ? (s.bell ? '하차벨을 눌렀어요. 버스가 설 때까지 기다려요.' : '같아요. 지금 하차벨을 눌러요.') : '달라요. 아직 내리지 않아요. 기다려요.';
    speech.say(text, { force: true });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [hintSignal]);

  // 결과 컷
  if (s.phase === 'alighted') {
    const st = s.result.status;
    const summary = busRideSummary(s);
    const gap = Math.abs(summary.stopsFromTarget ?? 0);
    // M4(지도 걷기) 전까지는 정거장 차이만큼 걷는 시간을 더한다. M4에서는 alightedStopId에서 실제로 걷는다.
    const add = st === 'early' ? EARLY_WALK_MIN * gap : st === 'overshot' ? OVERSHOT_WALK_MIN * gap : 0;
    const finish = () => { guardInput(400); onFinish?.({ ...summary, walkMinutes: add, clock: s.clock + add }); };
    const target = stopName(company.alightStopId);
    const here = stopName(s.atStopId);
    const goal = run.trip ? '집' : company.name; // 퇴근길이면 집으로 (OW8)
    if (st === 'arrived') {
      return (
        <CutScene
          bg={`/${outsideOf(s.atStopId).src}`} bgPosition={`${Math.round((outsideOf(s.atStopId).x ?? .5) * 100)}% 60%`}
          character={avatarUrl(avatar, 'work')}
          tag={here} title={run.trip ? '집 앞 정류장에서 내렸어요' : '내릴 곳에서 내렸어요'}
          body={s.bellStop
            ? `전광판의 '이번 정류장'을 보고 하차벨을 눌렀어요. 이제 ${josa(goal, '으로/로')} 걸어가요.${run.trip ? ' 오늘 하루 수고했어요!' : ''}`
            : `${josa(here, '이에요/예요')}. 다음에는 '이번 정류장'에 내릴 곳이 뜨면 하차벨을 눌러요. 이제 ${josa(goal, '으로/로')} 걸어가요.`}
          actionLabel="다음" onAction={finish}
        />
      );
    }
    return (
      <CutScene
        bg={`/${outsideOf(s.atStopId).src}`} bgPosition={`${Math.round((outsideOf(s.atStopId).x ?? .5) * 100)}% 60%`}
        character={avatarUrl(avatar, 'work')}
        tag={here}
        title={st === 'early' ? `여기는 ${josa(here, '이에요/예요')}` : '내릴 곳을 지나쳤어요'}
        body={st === 'early'
          ? `내 카드의 내리는 곳은 ${josa(target, '이에요/예요')}.${s.result.trap ? ' 이름 앞부분이 비슷했어요.' : ''} ${countWord(gap)} 정거장을 걸어가요. (${add}분)`
          : `${josa(target, '을/를')} 지나 ${here}에서 내렸어요. ${countWord(gap)} 정거장을 걸어서 돌아가요. (${add}분)`}
        actionLabel="걸어가기" onAction={finish}
      />
    );
  }

  const canBell = s.phase === 'riding' && !s.bell && !paused;
  return (
    <section ref={rootRef} className={`bus-ride bus-ride--${s.phase}`} aria-label="버스 안">
      {inCabin ? <BusCabin viewRef={cabinRef} moving={s.phase === 'riding' && !paused} /> : <BusDoor mode="alight" near={s.phase === 'alightingCard'} outside={outsideOf(s.atStopId)} />}

      {/* 버스 안 전광판 */}
      <div className="bus-ride__board" aria-live="polite" data-spot="ride-led">
        {s.phase === 'riding' && display ? (
          <>
            <p className="bus-ride__row"><span className="bus-ride__label">이번 정류장</span><b className="bus-ride__this">{display.display.thisStop}</b></p>
            <p className="bus-ride__row bus-ride__row--next"><span className="bus-ride__label">다음 정류장</span><span>{display.display.nextStop ?? '종점'}</span></p>
          </>
        ) : (
          <p className="bus-ride__row"><span className="bus-ride__label">{s.phase === 'arriving' ? '도착 중' : '정차 중'}</span><b className="bus-ride__this">{stopName(s.atStopId)}</b></p>
        )}
      </div>

      {/* 정차 표시등 */}
      <div className={`bus-ride__stoplamp ${s.bell ? 'is-on' : ''}`} aria-label={s.bell ? '하차 표시등 켜짐' : '하차 표시등 꺼짐'}>하차</div>

      {/* 다 수준: 내 카드의 내리는 곳 */}
      {support.compareCard && (
        <div className="bus-ride__card-hint">내 카드 · 내리는 곳 <b>{stopName(company.alightStopId)}</b></div>
      )}

      <div className="bus-ride__controls">
        {s.phase === 'riding' && <TimerGauge timer={timer} label="이번 정류장 도착까지" />}
        {s.phase === 'arriving' && s.bell && <p className="bus-ride__wait">잠깐! 버스가 멈춘 뒤 내려요</p>}
        <div className="bus-ride__buttons">
          {s.phase === 'riding' && timing === 'unlimited' && (
            <BigButton variant="ghost" ariaLabel="다음 정류장으로" onPress={() => dispatch({ type: 'segmentDone' })}>다음 정류장으로 ▶</BigButton>
          )}
          {s.phase === 'doorsOpen' && !s.forced && (
            <BigButton variant="ghost" ariaLabel="계속 타기" onPress={() => dispatch({ type: 'stayOn' })}>계속 타기</BigButton>
          )}
          {s.phase === 'doorsOpen' && (
            <BigButton ariaLabel="카드 찍고 내리기" data-spot="door-card" onPress={() => dispatch({ type: 'alight' })}>💳 카드 찍고 내리기</BigButton>
          )}
        </div>
      </div>

      {/* 하차벨 (오른쪽 기둥) — 문이 열리면 문 앞 장면이라 없음 */}
      {inCabin && <button
        type="button"
        className={`bus-ride__bell ${s.bell ? 'is-pressed' : ''}`}
        data-spot="bell"
        aria-label={s.bell ? '하차벨 눌림' : '하차벨 누르기'}
        disabled={!canBell}
        onClick={() => { if (canBell) { dispatch({ type: 'bell' }); coachRef.current?.('busRide:bellPressed'); speech.say('띵동. 이번 정류장에 서요.', { force: true }); } }}
      >
        <span className="bus-ride__bell-dot" aria-hidden="true" />
        <span>하차벨</span>
      </button>}

      {s.phase === 'alightingCard' && (
        <div className="bus-ride__card-spot"><CardTap
          mode="alight"
          spot="door-card"
          tapMode={Boolean(support.tapMode)}
          onBeep={(t) => speech.say(t, { force: true })}
          onMiss={(msg) => speech.say(msg, { force: true })}
          onDone={() => { coachRef.current?.('busRide:cardTap'); dispatch({ type: 'cardTapped' }); }}
        /></div>
      )}
    </section>
  );
}
