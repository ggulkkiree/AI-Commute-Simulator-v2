import { useEffect, useMemo, useReducer, useRef } from 'react';
import { initBusRide, busRideReducer, rideDisplay, upcomingStopId, busRideSummary, isBusRideSavePoint, restoreBusRide } from '../../engine/sceneMachines/busRide.js';
import { useSceneTimer } from '../../ui/useSceneTimer.js';
import { useSpeech } from '../../ui/useSpeech.jsx';
import TimerGauge from '../../ui/TimerGauge.jsx';
import BigButton from '../../ui/BigButton.jsx';
import CutScene from '../../ui/CutScene.jsx';
import CardTap from '../../ui/CardTap.jsx';
import { guardInput } from '../../ui/inputGuard.js';
import './busRide.css';

// 버스 안 장면 (1인칭: 버스 안 시야)
// - 앞 정류장을 떠나면 전광판·방송: "이번 정류장 ○○ / 다음 정류장 △△"
// - 이번 정류장이 내릴 곳이면 도착 전에 하차벨 → "띵동" + 정차 표시등
// - 버스가 감속(내리기 꺼짐) → 완전히 서면 문 열림 → 뒷문 카드 "삑, 하차입니다" → 내림
// - 제한 없음 타이밍이면 '다음 정류장으로' 버튼으로 진행
const DECEL_MS = 1800;
const EARLY_WALK_MIN = 6;
const OVERSHOT_WALK_MIN = 8;

export default function BusRideScene({ world, run, level, timing, paused, characterId, boardClock, hintSignal = 0, onClock, onFinish, initialState = null, onProgress }) {
  const speech = useSpeech();
  const support = world.supportLevels[level] ?? world.supportLevels.na;
  const company = world.companies.find((c) => c.id === run.companyId);
  const stopName = (id) => world.stops.find((x) => x.id === id)?.name ?? '';
  const [s, dispatch] = useReducer(busRideReducer, null, () => restoreBusRide(initialState) ?? initBusRide(world, {
    routeId: company.routeId, direction: company.direction, boardStopId: company.boardStopId,
    targetStopId: company.alightStopId, trapStopId: run.trapStopId, clock: boardClock,
  }));

  // 이어하기 저장 지점: 정류장을 떠나 달리기 시작할 때
  useEffect(() => { if (isBusRideSavePoint(s)) onProgress?.(s); }, [s.phase, s.departedStopId]); // eslint-disable-line react-hooks/exhaustive-deps
  const display = useMemo(() => rideDisplay(world, s), [world, s]);
  const thisStopId = upcomingStopId(s);
  const segKey = `${s.departedStopId}`;

  useEffect(() => { onClock?.(s.clock); }, [s.clock, onClock]);

  // 구간 시작: 안내 방송 (실제 말투)
  useEffect(() => {
    if (s.phase !== 'riding' || !display) return;
    const extra = support.compareCard && thisStopId === company.alightStopId ? ' 내릴 곳이에요. 하차벨을 눌러요.' : '';
    speech.say(display.speech + extra, { id: `ride.${thisStopId}` });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [segKey, s.phase === 'riding']);

  // 정류장 사이 진행 (잠시 쉬기·감속·문 열림 중에는 멈춤)
  const { timer } = useSceneTimer({
    kind: 'betweenStops', timing, paused: paused || s.phase !== 'riding',
    runKey: segKey, onDone: () => dispatch({ type: 'segmentDone' }),
  });

  // 감속 → 완전 정차
  useEffect(() => {
    if (s.phase !== 'arriving' || paused) return undefined;
    speech.say(s.bell ? '버스가 서고 있어요. 완전히 멈출 때까지 앉아 있어요.' : `${stopName(s.atStopId)}. 이번 정류장은 서지 않고 지나가요.`, { force: s.bell });
    const t = setTimeout(() => dispatch({ type: 'stopped' }), DECEL_MS);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [s.phase, s.atStopId, paused]);

  useEffect(() => {
    if (s.phase !== 'doorsOpen') return;
    if (s.forced === 'terminal') speech.say('종점이에요. 모두 내려 주세요.', { force: true });
    else if (s.forced === 'overshoot') speech.say('내릴 곳을 지나쳤어요. 여기서 내려서 걸어서 돌아가요.', { force: true });
    else speech.say(`문이 열렸어요. ${stopName(s.atStopId)}이에요. 내릴까요?`);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [s.phase === 'doorsOpen']);

  // 힌트
  const lastHint = useRef(hintSignal);
  useEffect(() => {
    if (hintSignal === lastHint.current) return;
    lastHint.current = hintSignal;
    dispatch({ type: 'hint' });
    speech.say(`전광판의 이번 정류장을 봐요. 내 카드의 내리는 곳은 ${stopName(company.alightStopId)}이에요.`, { force: true });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [hintSignal]);

  // 결과 컷
  if (s.phase === 'alighted') {
    const st = s.result.status;
    const add = st === 'early' ? EARLY_WALK_MIN : st === 'overshot' ? OVERSHOT_WALK_MIN : 0;
    const finish = () => { guardInput(400); onFinish?.({ ...busRideSummary(s), walkMinutes: add, clock: s.clock + add }); };
    if (st === 'arrived') {
      return (
        <CutScene
          bg="/images/scenes/v3/bon-highlee-arrival-clean-v3.png" bgPosition="center"
          character={`/images/characters/poses/${characterId}-standing-workwear-v2.png`}
          tag={stopName(s.atStopId)} title="내릴 곳에서 내렸어요"
          body={`전광판의 '이번 정류장'을 보고 하차벨을 눌렀어요. 이제 ${company.name}까지 걸어가요.`}
          actionLabel="다음" onAction={finish}
        />
      );
    }
    return (
      <CutScene
        bg="/images/scenes/bus-stop-clean-v1.png" bgPosition="8% 60%"
        character={`/images/characters/poses/${characterId}-standing-workwear-v2.png`}
        tag={stopName(s.atStopId)}
        title={st === 'early' ? `여기는 ${stopName(s.atStopId)}이에요` : '내릴 곳을 지나쳤어요'}
        body={st === 'early'
          ? `내 카드의 내리는 곳은 ${stopName(company.alightStopId)}이에요. 이름 앞부분이 비슷했어요. 한 정거장을 걸어가요. (${add}분)`
          : `${stopName(company.alightStopId)}을 지나 ${stopName(s.atStopId)}에서 내렸어요. 걸어서 돌아가요. (${add}분)`}
        actionLabel="걸어가기" onAction={finish}
      />
    );
  }

  const canBell = s.phase === 'riding' && !s.bell;
  return (
    <section className={`bus-ride bus-ride--${s.phase}`} aria-label="버스 안">
      <div className={`bus-ride__view ${s.phase === 'riding' ? 'is-moving' : ''}`}>
        <img src="/images/scenes/bus-ride-clean-v1.png" alt="버스 안. 앞쪽 창으로 도로가 보여요" draggable="false" />
      </div>

      {/* 버스 안 전광판 */}
      <div className="bus-ride__board" aria-live="polite">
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
        {s.phase === 'riding' && <TimerGauge timer={timer} label="다음 정류장까지" />}
        <div className="bus-ride__buttons">
          {s.phase === 'riding' && timing === 'unlimited' && (
            <BigButton variant="ghost" ariaLabel="다음 정류장으로" onPress={() => dispatch({ type: 'segmentDone' })}>다음 정류장으로 ▶</BigButton>
          )}
          {s.phase === 'doorsOpen' && !s.forced && (
            <BigButton variant="ghost" ariaLabel="계속 타기" onPress={() => dispatch({ type: 'stayOn' })}>계속 타기</BigButton>
          )}
          {s.phase === 'doorsOpen' && (
            <BigButton ariaLabel="뒷문으로 내리기" onPress={() => dispatch({ type: 'alight' })}>🚪 내리기</BigButton>
          )}
          {s.phase === 'arriving' && s.bell && <BigButton ariaLabel="내리기 (버스가 아직 움직여요)" disabled onPress={() => {}}>🚪 내리기</BigButton>}
        </div>
      </div>

      {/* 하차벨 (오른쪽 기둥) */}
      <button
        type="button"
        className={`bus-ride__bell ${s.bell ? 'is-pressed' : ''}`}
        aria-label={s.bell ? '하차벨 눌림' : '하차벨 누르기'}
        disabled={!canBell}
        onClick={() => { if (canBell) { dispatch({ type: 'bell' }); speech.say('띵동. 잠시 후 하차합니다.', { force: true }); } }}
      >
        <span className="bus-ride__bell-dot" aria-hidden="true" />
        <span>하차벨</span>
      </button>

      {s.phase === 'alightingCard' && (
        <CardTap
          mode="alight"
          tapMode={Boolean(support.walk?.tapMode)}
          onBeep={(t) => speech.say(t, { force: true })}
          onMiss={() => speech.say('뒷문 단말기에 카드를 대 주세요.', { force: true })}
          onDone={() => dispatch({ type: 'cardTapped' })}
        />
      )}
    </section>
  );
}
