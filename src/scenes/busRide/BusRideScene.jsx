import { avatarUrl } from '../../ui/avatarArt.js';
import { tripCompany } from '../../engine/homeTrip.js';
import { useEffect, useMemo, useReducer, useRef, useState } from 'react';
import { sfx } from '../../ui/sfx.js';
import { initBusRide, busRideReducer, OVERSHOOT_LIMIT, rideDisplay, upcomingStopId, busRideSummary, isBusRideSavePoint, restoreBusRide } from '../../engine/sceneMachines/busRide.js';
import { useSceneTimer } from '../../ui/useSceneTimer.js';
import { remainingMs, helpDelay, IDLE_MS, MIN_AFTER_SPEECH } from '../../engine/sceneTimer.js';
import { useSpeech } from '../../ui/useSpeech.jsx';
import TimerGauge from '../../ui/TimerGauge.jsx';
import BigButton from '../../ui/BigButton.jsx';
import CutScene from '../../ui/CutScene.jsx';
import CardTap from '../../ui/CardTap.jsx';
import TurnCards from '../../ui/TurnCards.jsx';
import BusCabin from './BusCabin.jsx';
import PlaceChoice from './PlaceChoice.jsx';
import BusDoor from './BusDoor.jsx';
import { useStreet } from './useStreet.js';
import { arrivedAt, FRONTS, markOf, outPicture } from '../../engine/busView.js';
import { guardInput } from '../../ui/inputGuard.js';
import { preload } from '../../ui/preload.js';
import { josa } from '../../engine/korean.js';
import './busRide.css';

// 버스 안 장면 (1인칭: 버스 안 시야)
// - 내 차례(그림 카드, 선생님 2026-12-24): 자리 고르기 → 하차벨 누를 때 정하기 → 멈출 때까지 기다리기 → 내리기 / 계속 타기
// - 앞 정류장을 떠나면 전광판·방송: "이번 정류장 ○○ / 다음 정류장 △△"
// - 이번 정류장이 내릴 곳이면 도착 전에 하차벨 → 딩동 소리 + 정차 표시등
// - 버스가 감속(내리기 꺼짐) → 완전히 서면 문 열림 → 뒷문 카드 삑 소리, "하차입니다" → 내림
// - 제한 없음 타이밍이면 '다음 정류장으로' 버튼으로 진행
// - paused = 다 멈춤(해봇이 말하는 동안 포함) / hold = 버스는 달리지만 학생이 할 때까지 시간만 기다려 줌
const URL0 = import.meta.env.BASE_URL;
const ARRIVE_MAX_MS = 9000; // 창밖 그림이 멈춰 버린 컴퓨터에서도 이만큼 지나면 넘어감
const SOON_MS = 1200; // 지나갈 정류장이 이만큼 전부터 창밖에 보임
const EARLY_WALK_MIN = 6;
const OVERSHOT_WALK_MIN = 8;
const DOOR_MS = 950;       // 문이 다 열린 다음에 묻기
const WAIT_TURN_MS = 8000; // 실전: 못 고르면 버스가 그냥 섬
const NEAR_MS = 1000;
const WAIT_CARDS = {
  seat: [{ id: 'stand', img: 'stand', label: '일어나요', mark: 'go' }, { id: 'stay', img: 'sit', label: '기다려요', aria: '앉아서 기다리기', spot: 'ride-sit', mark: 'wait' }],
  strap: [{ id: 'stand', img: 'nohold', label: '걸어가요', mark: 'go' }, { id: 'stay', img: 'strap', label: '기다려요', aria: '손잡이를 잡고 기다리기', spot: 'ride-sit', mark: 'wait' }],
};

/** 정류장 그림 + 이름 (내릴 곳과 이번 정류장을 그림으로도 짝 맞춤) */
function StopMark({ id, name, className = '', label = null }) {
  return (
    <div className={`stop-mark ${className}`} role="img" aria-label={`${label ?? ''} ${name}`.trim()}>
      {label && <small>{label}</small>}
      <img src={`${URL0}town/map/${markOf(id)}.webp`} alt="" draggable="false" /><b>{name}</b>
    </div>
  );
}

export default function BusRideScene({ world, run, level, timing, paused, hold = false, guided = false, avatar, boardClock, hintSignal = 0, onClock, onFinish, initialState = null, onProgress, onCoachEvent, boardStopId = null, startPlace = null, startUnsafe = 0, sky = null }) {
  const speech = useSpeech();
  const support = world.supportLevels[level] ?? world.supportLevels.na;
  const coachRef = useRef(onCoachEvent); coachRef.current = onCoachEvent;
  const emit = (ev) => coachRef.current?.(ev);
  const company = tripCompany(world, run); // 퇴근길이면 반대 방향 길 (OW8)
  const targetId = company.alightStopId;
  const stopName = (id) => world.stops.find((x) => x.id === id)?.name ?? '';
  const [s, dispatch] = useReducer(busRideReducer, null, () => {
    const saved = restoreBusRide(initialState);
    if (saved) return saved;
    const fresh = initBusRide(world, {
      routeId: company.routeId, direction: company.direction, boardStopId: boardStopId ?? company.boardStopId, // 임시 정류장에서 타면 한 정류장 더 감 (M8)
      targetStopId: targetId, trapStopId: run.trapStopId, clock: boardClock,
    });
    // 버스에서 회사에 연락할 때 이미 자리를 골랐으면 그때 고른 것을 이어 적음 (또 묻지 않음)
    return startPlace ? [...Array.from({ length: startUnsafe }, () => ({ type: 'unsafe', what: 'place' })), { type: 'placed', place: startPlace }].reduce(busRideReducer, fresh) : fresh;
  });

  // ── 내 차례 1: 어디로 갈까요 (버스가 떠나기 전, 이어하기 때도 다시 고름) ──
  const [place, setPlace] = useState(startPlace); // null 고르는 중 | 'seat' 앉음 | 'strap' 손잡이 잡고 섬
  const rolling = Boolean(place);
  useEffect(() => { // 자리·창밖·뒷문·벨 그림을 미리 (앉는 순간 빈 화면이 보이지 않게)
    emit(startPlace ? 'busRide:placed' : 'busRide:place');
    preload('images/scenes/v4/bus-seat.webp', 'images/scenes/v4/bus-cabin.webp', 'images/scenes/v4/bus-cabin-plate.webp', 'images/scenes/v4/bus-cabin-straps.webp', 'images/scenes/v4/bus-rear.webp', ...new Set(s.stopIds.map(outPicture)), 'images/haebot/bell-off.webp', 'images/haebot/bell-on.webp', ...FRONTS.map((name) => `town/front/${name}.webp`), arrivedAt(targetId).bg.slice(1));
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  // 이어하기 저장 지점: 정류장을 떠나 달리기 시작할 때
  useEffect(() => { if (rolling && isBusRideSavePoint(s)) onProgress?.(s); }, [s.phase, s.departedStopId, rolling]); // eslint-disable-line react-hooks/exhaustive-deps
  const display = useMemo(() => rideDisplay(world, s), [world, s]);
  const thisStopId = upcomingStopId(s);
  const onTarget = thisStopId === targetId; // 달리는 중 = 이번 정류장이 내릴 곳 / 서 있으면 = 여기가 내릴 곳
  const segKey = `${s.departedStopId}`;

  useEffect(() => { onClock?.(s.clock); }, [s.clock, onClock]);

  // 문은 스르륵 열림 → 다 열린 다음에 묻고 카드를 보임 (닫힌 문 앞에서 '문이 열렸어요'라고 하지 않게)
  const [doorOpen, setDoorOpen] = useState(false);
  useEffect(() => {
    if (s.phase !== 'doorsOpen') { setDoorOpen(false); return undefined; }
    if (paused || doorOpen) return undefined;
    const t = setTimeout(() => setDoorOpen(true), DOOR_MS);
    return () => clearTimeout(t);
  }, [s.phase, paused]); // eslint-disable-line react-hooks/exhaustive-deps
  const atDoor = s.phase === 'doorsOpen' && doorOpen;

  // 오리엔테이션 코치·'할 일' 목록에 알리는 장면 이벤트 (M6)
  useEffect(() => {
    if (!rolling) return;
    if (s.phase === 'riding') { emit('busRide:riding'); if (onTarget) emit('busRide:thisIsTarget'); }
    if (atDoor) { emit('busRide:stopped'); if (onTarget) emit('busRide:stoppedOnTarget'); }
    if (s.phase === 'alighted') emit('busRide:alighted');
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [s.phase, segKey, rolling, atDoor]);
  useEffect(() => { if (s.bell) { emit('busRide:bellPressed'); if (onTarget) emit('busRide:bellOnTarget'); } }, [s.bell]); // eslint-disable-line react-hooks/exhaustive-deps

  // 구간 시작: 안내 방송 (실제 말투). 잠시 쉬기 중에는 기다렸다가 다시 시작할 때 처음부터 (M3 결과 검토)
  const spokenSeg = useRef(null);
  useEffect(() => {
    if (paused || !rolling || s.phase !== 'riding' || !display) return;
    if (spokenSeg.current === segKey) return;
    spokenSeg.current = segKey;
    speech.say(display.speech, { id: `ride.${thisStopId}` });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [segKey, s.phase === 'riding', paused, rolling]);
  // 잠시 쉬기에서 돌아오면 지금 구간 방송을 다시
  useEffect(() => { if (paused) spokenSeg.current = null; }, [paused]);

  // 정류장 사이 진행 (잠시 쉬기·감속·문 열림 중에는 멈춤)
  const { timer, guaranteeAtLeast } = useSceneTimer({
    kind: 'betweenStops', timing, paused: paused || hold || !rolling || s.phase !== 'riding',
    runKey: segKey, onDone: () => dispatch({ type: 'segmentDone' }),
  });
  useEffect(() => { // 벨을 누르면 오래 기다리지 않게 곧 정류장에 닿음
    if (!s.bell || s.phase !== 'riding' || paused) return undefined;
    const t = setTimeout(() => dispatch({ type: 'segmentDone' }), guided ? 2600 : 4200);
    return () => clearTimeout(t);
  }, [s.bell, s.phase, paused, guided]);

  // ── 내 차례 2: 벨을 누른 뒤 버스가 설 때까지 (일어날까요, 기다릴까요?) ──
  const [stayed, setStayed] = useState(false);
  useEffect(() => { if (s.phase === 'riding') setStayed(false); }, [s.phase]);
  const waitTurn = s.phase === 'arriving' && s.bell && !stayed;
  useEffect(() => {
    if (!waitTurn) return;
    emit('busRide:standTurn');
  }, [waitTurn]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    if (!waitTurn || paused) return undefined;
    speech.say('버스가 곧 서요. 어떻게 할까요?', { force: true });
    if (guided || hold) return undefined;
    const t = setTimeout(() => setStayed(true), WAIT_TURN_MS);
    return () => clearTimeout(t);
  }, [waitTurn, paused]); // eslint-disable-line react-hooks/exhaustive-deps
  const [sitting, setSitting] = useState(false); // '기다려요'를 고름 → 잠깐 뒤 그대로 앉아 있음 (쉬는 동안에는 멈춤)
  useEffect(() => {
    if (!sitting || paused) return undefined;
    const t = setTimeout(() => { setSitting(false); setStayed(true); emit('busRide:sat'); }, 450);
    return () => clearTimeout(t);
  }, [sitting, paused]); // eslint-disable-line react-hooks/exhaustive-deps
  const pickWait = (id) => {
    if (id === 'stand') {
      dispatch({ type: 'unsafe', what: 'stand' }); emit('busRide:stoodUp');
      cabinRef.current?.kick?.(1); // 달리는데 일어나면 휘청 (흔들림 계산이 있을 때)
      if (!guided) speech.say('버스가 아직 움직여요. 넘어질 수 있어요.', { force: true });
      return false;
    }
    emit('busRide:picked');
    setSitting(true);
    return true;
  };

  // 창밖 거리: 달리면 지나가고, 정류장에서는 안내판의 그림과 같은 건물 앞에 부드럽게 섬 (2026-12-23, 건물 맞추기 12-24)
  const rootRef = useRef(null);
  const thisIndex = s.stopIds.indexOf(thisStopId);
  const arriving = s.phase === 'arriving' && !waitTurn;
  const lastLeg = thisIndex === s.stopIds.length - 1 || thisIndex - s.stopIds.indexOf(targetId) >= OVERSHOOT_LIMIT; // 종점이거나 너무 지나쳐서, 벨을 안 눌러도 서는 곳
  const stops = s.bell || lastLeg;
  const { cabinRef, arrived } = useStreet({
    rootRef, start: { id: s.departedStopId, name: stopName(s.departedStopId) }, next: { id: thisStopId, name: stopName(thisStopId), goal: onTarget },
    running: rolling && (s.phase === 'riding' || waitTurn), arriving, stops,
    soon: rolling && s.phase === 'riding' && !stops && (remainingMs(timer) ?? Infinity) < SOON_MS,
    legKey: segKey, paused: paused || !rolling,
  });
  const inCabin = rolling && (s.phase === 'riding' || s.phase === 'arriving');

  // 감속 → 완전 정차 (안 서는 곳은 지나감): 창밖의 버스가 정말 선 다음에 문이 열리게 물어보며 기다림
  useEffect(() => {
    if (!arriving || paused) return undefined;
    if (!s.bell && !arrived()) speech.say(lastLeg ? `${stopName(s.atStopId)}에 서요.` : s.atStopId === targetId ? `${stopName(s.atStopId)}. 벨을 안 눌러서 그냥 지나가요.` : `${stopName(s.atStopId)}, 지나가요.`, { force: lastLeg || s.atStopId === targetId });
    const latest = performance.now() + ARRIVE_MAX_MS;
    const t = setInterval(() => {
      if (!arrived() && performance.now() < latest) return;
      clearInterval(t);
      dispatch({ type: 'stopped' });
    }, 60);
    return () => clearInterval(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [arriving, s.atStopId, paused]);

  // ── 내 차례 3: 문이 열리면 (내릴까요, 계속 탈까요?) ──
  useEffect(() => {
    if (!atDoor || paused) return;
    if (s.forced === 'terminal') speech.say('종점이에요. 모두 내려 주세요.', { force: true });
    else if (s.forced === 'overshoot') speech.say('내릴 곳을 지났어요. 여기서 내려요.', { force: true });
    else speech.say(`문이 열렸어요. ${josa(stopName(s.atStopId), '이에요/예요')}. 내릴까요?`, { force: true });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [atDoor, paused]);
  const pickDoor = (id) => {
    if (id === 'stay') {
      if (guided) { emit('busRide:wrongChoice'); return false; }
      dispatch({ type: 'stayOn' });
      return true;
    }
    emit('busRide:alighting'); dispatch({ type: 'alight' });
    return true;
  };
  const [reader, setReader] = useState(false); // 뒷문 단말기 앞까지 다가섬 → 카드가 나옴
  useEffect(() => {
    if (s.phase !== 'alightingCard') { setReader(false); return undefined; }
    if (paused || reader) return undefined;
    const t = setTimeout(() => { setReader(true); emit('busRide:cardReady'); }, NEAR_MS);
    return () => clearTimeout(t);
  }, [s.phase, paused]); // eslint-disable-line react-hooks/exhaustive-deps

  // ── 도움 사다리 (선생님 QA 2026-12-09: 정답부터 알려 주지 않기): 1칸 볼 곳(전광판) → 2칸 비교(내릴 곳과 같아요?) → 3칸 정답 ──
  // 힌트 버튼 = 한 칸 / 나·다는 내릴 곳인데 못 누르고 있으면 저절로 (나 = 비교까지, 다 = 정답까지). 처음 배우기는 해봇이 함
  const askKey = `${segKey}:${s.phase}`;
  const [help, setHelp] = useState({ key: null, rung: 0 });
  const rung = help.key === askKey ? help.rung : 0;
  const mine = stopName(targetId);
  const here = stopName(thisStopId);
  const climb = (auto, to = rung + 1) => {
    const next = Math.min(to, 3);
    setHelp({ key: askKey, rung: next });
    // 기다리기·카드 찍기·끝난 뒤는 채점하지 않는 차례 → 힌트 횟수에도 넣지 않음
    const just = s.phase === 'arriving' ? '버스가 아직 움직여요. 멈출 때까지 기다려요.'
      : s.phase === 'riding' && s.bell ? '벨을 눌렀어요. 버스가 설 때까지 기다려요.'
        : s.phase === 'alightingCard' ? '카드를 눌러요.' : s.phase === 'alighted' ? '큰 단추를 눌러요.' : null;
    if (just) { speech.say(just, { force: true }); return; }
    dispatch({ type: 'hint', auto, rung: next });
    const text = s.phase === 'doorsOpen' && s.forced ? '여기서 내려요.' // 모두 내리는 곳
      : next === 1 ? '위에 화면을 봐요. 여기는 어디예요?'
      : next === 2 ? `내릴 곳은 ${josa(mine, '이에요/예요')}. 여기는 ${josa(here, '이에요/예요')}. 같아요?`
        : s.phase === 'doorsOpen' ? (onTarget ? '내릴 곳이에요. 내려요.' : '내릴 곳이 아니에요. 계속 타요.')
          : onTarget ? '같아요. 벨을 눌러요.' : timing === 'unlimited' ? "달라요. '다음 정류장으로'를 눌러요." : '달라요. 아직 기다려요.'; // 제한 없음: 학생이 눌러야 버스가 감
    speech.say(text, { force: true });
    // 도움을 다 듣고 나서도 누를 시간. 내릴 곳이 아닌데 마지막 칸을 또 누르면 늘리지 않음: 누를 때마다 늘리면 버스가 영영 안 감 (2026-12-24)
    if (onTarget || next > rung) guaranteeAtLeast?.(speech.lengthOf(text) + MIN_AFTER_SPEECH);
  };
  const lastHint = useRef(hintSignal);
  useEffect(() => {
    if (hintSignal === lastHint.current) return;
    lastHint.current = hintSignal;
    if (rolling) climb(false); // 자리를 고르는 중에는 PlaceChoice가 도와줌
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [hintSignal]);
  const autoTop = guided ? 0 : level === 'da' ? 3 : level === 'na' ? 2 : 0;
  // 시간 제한 없음: 학생이 눌러야 버스가 감 → 오래 가만히 있으면 먼저 할 수 있는 일 두 가지를 말해 줌 (내릴 곳이든 아니든 같은 말)
  // 답이 아니라서 도움으로 세지 않음: 천천히 생각하는 것은 점수를 깎지 않음. 그래도 가만히 있으면 내릴 곳은 도움 사다리, 아닌 곳은 다 수준만 답까지
  const [toldTwo, setToldTwo] = useState(null);
  const told = toldTwo === askKey;
  const free = timing === 'unlimited';
  const idle = rolling && autoTop > 0 && free && s.phase === 'riding' && !s.bell && (told ? !onTarget && autoTop >= 3 && rung < 3 : onTarget ? rung === 0 : rung < 3);
  const needHelp = rolling && rung < autoTop && ((s.phase === 'riding' && onTarget && !s.bell && (!free || told || rung > 0)) || (atDoor && !s.forced));
  useEffect(() => {
    if (!needHelp || paused || speech.speaking) return undefined;
    const t = setTimeout(() => climb(true), helpDelay(level, timing, told ? 1 : rung));
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [needHelp, askKey, rung, paused, speech.speaking]);
  useEffect(() => {
    if (!idle || paused || speech.speaking) return undefined;
    const t = setTimeout(() => {
      if (told) { climb(true, 3); return; }
      setToldTwo(askKey);
      speech.say("내릴 곳이면 벨을 눌러요. 아니면 '다음 정류장으로'를 눌러요.", { force: true });
    }, IDLE_MS);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [idle, askKey, toldTwo, rung, paused, speech.speaking]);

  const canBell = rolling && s.phase === 'riding' && !s.bell && !paused;
  const [early, setEarly] = useState(0);
  const pressBell = () => {
    if (!canBell) return;
    if (guided && !onTarget) { setEarly((n) => n + 1); speech.say(`아직이에요. ${mine}에서 눌러요.`, { force: true }); return; } // 처음 배우기: 잘못 눌러도 서지 않음
    dispatch({ type: 'bell' });
    sfx.play('bell'); speech.say('이번 정류장에 서요.', { force: true });
  };

  // 결과 컷
  if (s.phase === 'alighted') {
    const st = s.result.status;
    const summary = busRideSummary(s);
    const gap = Math.abs(summary.stopsFromTarget ?? 0);
    // M4(지도 걷기) 전까지는 정거장 차이만큼 걷는 시간을 더한다. M4에서는 alightedStopId에서 실제로 걷는다.
    const add = st === 'early' ? EARLY_WALK_MIN * gap : st === 'overshot' ? OVERSHOT_WALK_MIN * gap : 0;
    const finish = () => { guardInput(400); onFinish?.({ ...summary, walkMinutes: add, clock: s.clock + add }); };
    const at = stopName(s.atStopId);
      const ok = st === 'arrived';
    return (
      <CutScene
        {...arrivedAt(s.atStopId)}
        character={avatarUrl(avatar, 'work')} sky={sky}
        title={ok ? (summary.forced ? '여기서 내렸어요' : '잘 내렸어요!') : st === 'early' ? '조금 일찍 내렸어요' : '내릴 곳을 지났어요'}
        actionLabel={ok ? '다음' : '걸어가요'} onAction={finish} reveal={rung > 0}
      >
        <div className="stop-marks">
          {!ok && <StopMark id={targetId} name={mine} label="내릴 곳" />}
          <StopMark id={s.atStopId} name={at} label="내린 곳" className={ok ? 'is-ok' : 'is-off'} />
        </div>
      </CutScene>
    );
  }

  const showGoal = guided || support.compareCard || (rolling && rung >= 2); // 내릴 곳 그림: 다 = 늘 / 나 = 비교 칸부터 / 가 = '내 카드'를 열어 봄
  return (
    <section ref={rootRef} className={`bus-ride bus-ride--${s.phase} ${rolling ? `is-${place}` : 'is-choosing'}`} aria-label="버스 안">
      {inCabin || !rolling // 자리를 고르는 동안 뒤에서 창밖 3D를 미리 세움 → 앉자마자 거리가 보임 (그림 거리에서 바뀌는 것이 보이지 않게)
        ? <BusCabin viewRef={cabinRef} moving={rolling && (s.phase === 'riding' || waitTurn) && !paused} seat={place === 'strap' ? 'stand' : 'sit'} sky={sky} />
        : <BusDoor mode="alight" near={s.phase === 'alightingCard'} stopId={s.atStopId} sky={sky} />}
      {!rolling && (
        <PlaceChoice level={level} paused={paused} guided={guided} hintSignal={hintSignal} sky={sky}
          onUnsafe={() => { dispatch({ type: 'unsafe', what: 'place' }); emit('busRide:unsafePlace'); }} onPicked={() => emit('busRide:picked')}
          onPlaced={(p) => { setPlace(p); dispatch({ type: 'placed', place: p }); emit('busRide:placed'); }} />
      )}

      {/* 버스 안 전광판 */}
      {rolling && (
        <div className={`bus-ride__board ${rung >= 1 && s.phase === 'riding' ? 'is-look' : ''}`} aria-live="polite" data-spot="ride-led">
          <p className="bus-ride__row"><span className="bus-ride__label">{s.phase === 'riding' ? '이번 정류장' : s.phase !== 'arriving' ? '도착' : s.bell || lastLeg ? '곧 서요' : '지나가요'}</span></p>
          <p className="bus-ride__row is-this"><img src={`${URL0}town/map/${markOf(thisStopId)}.webp`} alt="" draggable="false" /><b className="bus-ride__this">{here}</b></p>
          {inCabin && s.bell && <p className="bus-ride__row bus-ride__stop" aria-label="하차 표시등 켜짐"><img src={`${URL0}images/haebot/bell-on.webp`} alt="" draggable="false" />서요!</p>}
          {s.phase === 'riding' && !guided && !s.bell && <p className="bus-ride__row bus-ride__row--next">{display?.display.nextStop ? <><span className="bus-ride__label">다음 정류장</span><span>{display.display.nextStop}</span></> : <span className="bus-ride__label">종점이에요</span>}</p>}
        </div>
      )}

      {showGoal && s.phase !== 'alightingCard' && <StopMark id={targetId} name={mine} label="내릴 곳" className={`bus-ride__goal ${rung >= 2 ? 'is-look' : ''}`} />}

      <div className="bus-ride__controls">
        {rolling && !guided && s.phase === 'riding' && !s.bell && <TimerGauge timer={timer} label="이번 정류장 도착까지" />}
        {rolling && !guided && s.phase === 'riding' && timing === 'unlimited' && !s.bell && !paused && (
          <BigButton variant="ghost" ariaLabel="다음 정류장으로" reveal={rung >= 3 && !onTarget} onPress={() => dispatch({ type: 'segmentDone' })}>다음 정류장으로 ▶</BigButton>
        )}
      </div>
      {waitTurn && !paused && <TurnCards label="어떻게 할까요?" cards={WAIT_CARDS[place === 'strap' ? 'strap' : 'seat']} onPick={pickWait} glow={rung >= 2 ? 'stay' : null} />}
      {atDoor && !paused && (
        <TurnCards
          className="is-right" label="내릴까요?" onPick={pickDoor} glow={s.forced ? (rung >= 1 ? 'off' : null) : rung >= 3 ? (onTarget ? 'off' : 'stay') : null}
          cards={[...(s.forced ? [] : [{ id: 'stay', img: 'sit', label: '계속 타요', spot: 'btn-stay' }]), { id: 'off', img: 'getoff', label: '내려요', spot: 'btn-alight' }]}
        />
      )}

      {/* 하차벨: 창틀·기둥에 달린 벨 — 문이 열리면 문 앞 장면이라 없음 */}
      {inCabin && <button
        type="button"
        className={`bus-ride__bell is-real ${s.bell ? 'is-pressed' : ''} ${early ? `is-early-${early % 2}` : ''} ${rung >= 3 && onTarget && !s.bell ? 'is-call' : ''}`}
        data-spot="bell"
        aria-label={s.bell ? '하차벨 눌림' : '하차벨 누르기'}
        disabled={!canBell}
        onClick={pressBell}
      >
        <img src={`${URL0}images/haebot/${s.bell ? 'bell-on' : 'bell-off'}.webp`} alt="" draggable="false" />
      </button>}

      {s.phase === 'alightingCard' && reader && (
        <CardTap
          mode="alight"
          spot="door-card"
          glow={rung >= 1}
          disabled={paused}
          onBeep={(t) => speech.say(t, { force: true })}
          onMiss={(msg) => speech.say(msg, { force: true })}
          onBusy={() => emit('busRide:cardMove')}
          onDone={() => { emit('busRide:cardTap'); dispatch({ type: 'cardTapped' }); }}
        />
      )}
    </section>
  );
}
