import { avatarUrl } from '../../ui/avatarArt.js';
import { tripCompany } from '../../engine/homeTrip.js';
import { useEffect, useMemo, useReducer, useRef, useState } from 'react';
import { initBusStop, busStopReducer, currentBus, shouldBoard, upcomingBuses, busStopSummary, isBusStopSavePoint, restoreBusStop } from '../../engine/sceneMachines/busStop.js';
import { queueAfterMiss } from '../../engine/runBuilder.js';
import { makeIndex, routesAtStop, formatArsId, towardLabel } from '../../engine/routes.js';
import { useSceneTimer } from '../../ui/useSceneTimer.js';
import { helpDelay, IDLE_MS, MIN_AFTER_SPEECH } from '../../engine/sceneTimer.js';
import { useSpeech } from '../../ui/useSpeech.jsx';
import TimerGauge from '../../ui/TimerGauge.jsx';
import BigButton from '../../ui/BigButton.jsx';
import CutScene from '../../ui/CutScene.jsx';
import { guardInput } from '../../ui/inputGuard.js';
import { preload } from '../../ui/preload.js';
import CardTap from '../../ui/CardTap.jsx';
import TurnCards from '../../ui/TurnCards.jsx';
import Plates, { MyNumber } from '../../ui/Plates.jsx';
import BusDoor from '../busRide/BusDoor.jsx';
import BusStage, { APPROACH_MS as COME_MS, LED_BOX, LED_BOX_TOWN } from '../bus3d/BusStage.jsx';
import { townGoal } from '../street3d/townStore.js';
import { stopMapOf } from '../walk/runMap.js';
import { stopPicture } from '../../engine/busView.js';
import { DEPART_MS as GO_MS } from '../bus3d/road.js';
import { LOW_BALANCE_CHOICES, evaluateLowBalanceChoice, evaluateRainChoice, getRainChoices } from '../../engine/incidents.js';
import { CardPic } from '../../ui/Haebot.jsx';
import { WeatherArt } from '../home/RoomKit.jsx';
import WeatherFall from '../../ui/WeatherFall.jsx';
import { useLoop } from '../../ui/sfx.js';
import './busStop.css';

// 정류장 장면 (기획서 9장 절충안: 판단하는 순간은 1인칭, 결과는 캐릭터 컷)
// - 고르기는 그림 카드 [타요] [보내요] (선생님 2026-12-24: 글 대신 플레이로, 내 차례마다 고르기). 앞문이 열리면 단말기 앞으로 다가가 카드를 찍음
// - paused = 시간·누름이 모두 멈춤(해봇이 말하는 동안 포함) / hold = 학생이 고를 때까지 시간만 기다려 줌
// - RunSpec의 버스 큐가 이 장면의 진실 (도착 안내 전광판도 같은 큐를 보여 줌)
// - 전광판: 번호 + 종점, 버스 몸통 앞부분에 노선 종류 색
// - 버스는 블렌더로 만든 3D 모형이 길을 따라 굴러옴 (bus3d/, 선생님 2026-12-25). 3D를 못 쓰는 컴퓨터에서는 예전 그림 버스(flat)
// - 가나다: 가=강조 없음 / 나=번호판 강조·되묻기 / 다=내 버스 번호판을 늘 보여 줌·천천히 안내
const URL0 = import.meta.env.BASE_URL;
const APPROACH_MS = 2700;    // 그림 버스일 때 (3D는 road.js)
const LOAD_MS = 5000;        // 3D 버스를 이만큼 기다려 보고 안 되면 그림 버스로
const WAIT_MS = 2400;  // 버스가 올 때까지 시계가 흘러가는 시간 (아무리 멀어도 이만큼)
const DEPART_MS = 900;
const NEAR_MS = 950;   // 문이 열리는 것을 보고 → 단말기 앞으로
const READY_MS = 1750; // 다 다가서면 카드가 나옴
const WRONG_BUS_RETURN_MIN = 15;
const CHOICE_CARDS = [
  { id: 'board', img: 'board', label: '타요', aria: '이 버스 타기', spot: 'btn-board' },
  { id: 'pass', img: 'leave', label: '보내요', aria: '이 버스 보내기', spot: 'btn-pass' },
];
// 돌발 사건 고르기 그림 (긴 설명은 스피커로)
/** 만원 버스: 앞 유리 너머로 꽉 찬 사람들 (버스 그림 784×674의 앞 유리 자리에만 보임) */
const Crowd = () => (
  <svg className="bus-stop__crowd" viewBox="0 0 784 674" role="img" aria-label="사람이 가득 찬 버스 안">
    <clipPath id="bus-glass"><path d="M172 142q268-14 536-2 9 122 14 236-12 10-30 11-250 10-512-4-14-1-16-14-6-118 8-227z" /></clipPath>
    <image href={`${URL0}images/scenes/v4/bus-crowd.webp`} x="150" y="122" width="590" height="280" preserveAspectRatio="xMidYMid slice" clipPath="url(#bus-glass)" />
  </svg>
);
const LOW_PIC = { getOffCharge: { img: 'charge', label: '충전하기' }, cash: { img: 'cash', label: '현금 내기' }, sneak: { img: 'sneak', label: '그냥 타기' } };
const RAIN_PIC = { openUmbrella: { img: 'openumbrella', label: '우산 쓰기' }, waitUnderShelter: { img: 'shelter', label: '지붕 아래' }, walkInRain: { img: 'wet', label: '걸어가기' }, goHome: { img: 'backhome', label: '집에 가기' } };
// 돌발 사건에서 틀렸을 때 안내 (탓하지 않는 말투)
const INCIDENT_MSG = {
  lowBalance_sneak: '돈을 안 내고 타면 안 돼요. 다른 방법을 골라 봐요.',
  lowBalance_cash: '요즘은 현금을 안 받는 버스가 많아요. 다른 방법을 골라 봐요.',
  rain_walkInRain: '비를 맞으면 옷이 젖고 감기에 걸려요. 다른 방법을 골라 봐요.',
  rain_goHome: '집에 가면 회사에 늦어요. 다른 방법을 골라 봐요.',
  rain_openUmbrella: '오늘은 우산을 안 챙겼어요. 다른 방법을 골라 봐요.',
  rain_waitUnderShelter: '챙겨 온 우산이 있어요! 다른 방법을 골라 봐요.',
};

// 오늘 생긴 일: 글을 안 읽어도 알게 그림과 말로 먼저 알려 주고, 학생이 알았다고 누르면 버스가 옴 (2026-12-24)
const BIT_OFF = ( // 꺼진 전광판 + 빨간 ✕
  <span className="card-pic is-drawn" aria-hidden="true"><svg viewBox="0 0 48 48"><rect width="48" height="48" fill="#cfe3ee" /><path d="M24 33v12" stroke="#5c6672" strokeWidth="4" /><rect x="4" y="11" width="40" height="23" rx="3" fill="#15191f" /><path d="M10 18h9M23 18h7M10 24h9M23 24h5M10 30h9" stroke="#ffb020" strokeWidth="2.6" opacity=".5" /><circle cx="32" cy="31" r="9.500" fill="#e0383e" stroke="#fff" strokeWidth="2" /><path d="M28.300 27.300l7.400 7.400M35.700 27.300l-7.400 7.400" stroke="#fff" strokeWidth="3.200" strokeLinecap="round" /></svg></span>
);
const NEWS = {
  oversleep: { pic: { img: 'wakeup' }, title: '늦잠을 잤어요', card: { img: 'nextbus', label: '버스 기다리기', mark: 'wait' }, say: (num, min) => `늦잠을 자서 ${min}분 늦게 나왔어요.` },
  delay: { pic: { img: 'late' }, title: '버스가 늦어요', card: { img: 'nextbus', label: '기다려요', mark: 'wait' }, say: (num) => `오늘은 ${num}번 버스가 늦게 와요.` },
  bit: { node: BIT_OFF, title: '전광판 고장', card: { img: 'number', label: '앞 번호 보기' }, say: () => '전광판이 고장 났어요.\n버스 앞 번호를 봐요.' },
};

export default function BusStopScene({ world, run, level, timing, paused, hold = false, avatar, hintSignal = 0, onFinish, onClock, initialState = null, onProgress, onCoachEvent, guided = false, boardStopId = null, near = null, overslept = false }) {
  const speech = useSpeech();
  // 오리엔테이션(guided): 대본에 없는 되묻기 창이 끼어들지 않게 되묻기·정답 강조 끔
  const baseSupport = world.supportLevels[level] ?? world.supportLevels.na;
  const support = guided ? { ...baseSupport, askAgain: false, revealAfterErrors: null } : baseSupport;
  // 이어하기: 저장된 상태가 안전하면 그대로, 가나다는 최신 설정 반영(M3 검토)
  const [s, dispatch] = useReducer(busStopReducer, null, () => {
    const r = restoreBusStop(initialState);
    return r ? { ...r, support: initBusStop(run, support).support } : initBusStop(run, support);
  });

  // 이어하기 저장 지점
  useEffect(() => { if (isBusStopSavePoint(s)) onProgress?.(s); }, [s.phase, s.index, s.restarts]); // eslint-disable-line react-hooks/exhaustive-deps
  const bus = currentBus(s);
  const company = tripCompany(world, run); // 퇴근길이면 반대 방향 길 (OW8)
  const idx = useMemo(() => makeIndex(world), [world]);
  const stop = world.stops.find((x) => x.id === (boardStopId ?? company.boardStopId)); // 정류장 임시 이동이면 임시 정류장 (M8)
  const stopRoutes = useMemo(() => routesAtStop(idx, stop.id), [idx, stop.id]);
  const bitBroken = run.incidents?.includes('bit-broken');

  // 오리엔테이션 코치에게 알리는 장면 이벤트 (M6)
  const coachRef = useRef(onCoachEvent); coachRef.current = onCoachEvent;
  useEffect(() => {
    coachRef.current?.('busStop:sign');
    preload('images/scenes/v4/bus-front.webp', 'images/scenes/v4/bus-front-glass.webp', 'images/scenes/v4/bus-aisle.webp', 'images/scenes/v4/bus-aisle-glass.webp', 'images/scenes/v4/bus-seat.webp', 'images/scenes/v4/bus-cabin.webp'); // 곧 나올 앞문·버스 안
  }, []);
  useEffect(() => {
    const emit = (ev) => coachRef.current?.(ev);
    if (s.phase === 'approaching') emit('busStop:approaching');
    if (s.phase === 'dwelling') { emit('busStop:dwelling'); emit(bus?.target ? 'busStop:targetBusDwelling' : 'busStop:wrongBusDwelling'); }
    if (s.phase === 'departing') emit('busStop:passed');
    if (s.phase === 'boardingCard') emit('busStop:boarding');
    if (s.phase === 'boarded') emit('busStop:boarded');
    if (s.phase === 'wrongBus') emit('busStop:wrongBus');
    if (s.phase === 'missed') emit('busStop:missed');
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [s.phase, s.index, s.restarts]);

  const [news, setNews] = useState(() => (guided || s.index > 0 || s.restarts > 0 ? [] : [overslept && 'oversleep', run.busQueue.some((b) => b.target && b.delayed) && 'delay', bitBroken && 'bit'].filter(Boolean)));
  const tell = news[0] ?? null;
  const sayNews = () => speech.say(NEWS[tell].say(world.routes.find((r) => r.id === company.routeId)?.number ?? '', run.lateStartMin), { force: true });
  useEffect(() => { if (tell && !paused) sayNews(); }, [tell, paused]); // eslint-disable-line react-hooks/exhaustive-deps
  // 도움 사다리(hintRung)가 없는 차례(오늘 생긴 일·만원 버스·잔액 부족·비·카드 찍기)에서 힌트를 누른 횟수
  const turnKey = `${s.restarts}-${s.index}-${s.phase}-${tell}`;
  const [nudge, setNudge] = useState({ key: null, n: 0 });
  const nudged = nudge.key === turnKey ? nudge.n : 0;

  // 버스가 다가오기 → 도착 (잠시 쉬기·해봇 차례·오늘 생긴 일을 듣는 동안에는 기다림)
  const [flat, setFlat] = useState(null); // null 받는 중 / false 3D 버스 / true 그림 버스
  // 이 정류장이 있는 3D 동네 (near = 방금 걸어온 동네). 지도가 없는 정류장이면 정류장 그림
  const town = useMemo(() => { const map = stopMapOf(world, stop?.id, near?.map); return map ? { map, stops: world.stops, stopId: stop.id, goal: near && map === near.map ? near.goal : townGoal({ map, stopId: stop.id }) } : null; }, []); // eslint-disable-line react-hooks/exhaustive-deps
  const [inTown, setInTown] = useState(false);
  useEffect(() => { const t = setTimeout(() => setFlat((x) => x ?? true), LOAD_MS); return () => clearTimeout(t); }, []);
  const waiting = paused || hold || tell != null || flat === null;
  // 아직 몇 분 남았으면 먼저 시계와 도착 안내가 흘러가고(12분 후 → 11분 후 …), 그다음 버스가 보임. 처음 배우기는 바로 옴
  const gap = bus ? bus.arrivalMinute - s.clock : 0;
  const far = s.phase === 'approaching' && !guided && gap > 1;
  useEffect(() => {
    if (!far || waiting) return undefined;
    if (gap >= 5) speech.say('버스를 기다려요.');
    const t = setInterval(() => dispatch({ type: 'tick' }), Math.min(170, WAIT_MS / gap));
    return () => clearInterval(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [far, waiting, s.index, s.restarts]);
  useEffect(() => {
    if (s.phase !== 'approaching' || waiting || far) return undefined;
    const say = () => speech.say(guided ? '버스가 와요!' : '버스가 와요. 번호판을 봐요.');
    const early = guided ? setTimeout(say, 200) : say(); // 처음 배우기: 해봇이 막 들어오려는 참이면 말하지 않음
    const t = setTimeout(() => dispatch({ type: 'arrived' }), flat ? APPROACH_MS : COME_MS);
    return () => { clearTimeout(early); clearTimeout(t); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [s.phase, s.index, s.restarts, waiting, far]);

  // 도착 안내 (처음 배우기에서는 해봇이 물음)
  useEffect(() => {
    if (s.phase !== 'dwelling' || guided) return;
    // 설명 틀(학생 검토 2026-12-09): 첫 버스에서는 누를 카드 이름을 그대로 말함
    // 처음엔 스스로 고르게 묻기만 (선생님 QA 2026-12-09: 번호를 먼저 읽어 주지 않음 — 도움 사다리가 필요할 때 한 칸씩)
    speech.say('버스가 섰어요. 내 버스일까요?');
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [s.phase === 'dwelling', s.index, s.restarts]);
  useEffect(() => { if (s.phase === 'confirming') speech.say(s.confirmFor ? '정말 탈까요? 숫자를 다시 봐요.' : '정말 보낼까요? 숫자를 다시 봐요.', { force: true }); }, [s.phase]); // eslint-disable-line react-hooks/exhaustive-deps

  // 앞문: 열리는 것을 보고 → 단말기 앞으로 → 카드가 나옴
  const [reader, setReader] = useState(0); // 0 문 앞 / 1 다가섬 / 2 카드 찍기
  useEffect(() => {
    if (['boarded', 'wrongBus'].includes(s.phase)) return undefined;
    if (s.phase !== 'boardingCard') { setReader(0); return undefined; }
    if (paused || reader === 2) return undefined;
    const timers = [
      setTimeout(() => setReader((x) => Math.max(x, 1)), NEAR_MS),
      setTimeout(() => { setReader(2); coachRef.current?.('busStop:cardReady'); }, READY_MS),
    ];
    return () => timers.forEach(clearTimeout);
  }, [s.phase, paused]); // eslint-disable-line react-hooks/exhaustive-deps

  // 처음 배우기: '내 버스' 번호판은 처음에 ? → 내 카드에서 확인하면 내 번호로
  const [known, setKnown] = useState(false);
  const asked = useRef(false);
  useEffect(() => { if (hold) asked.current = true; else if (asked.current && !paused) setKnown(true); }, [hold, paused]);

  // 돌발 사건 안내 음성 (M8)
  const sayFull = () => speech.say(`사람이 너무 많아 못 타요. 다음 ${world.routes.find((r) => r.id === company.routeId)?.number ?? ''}번 버스를 기다려요.`, { force: true });
  useEffect(() => {
    if (s.phase === 'crowdedFull') sayFull();
    if (s.phase === 'lowBalance') speech.say('교통카드에 돈이 모자라요. 어떻게 할까요?', { force: true });
    if (s.phase === 'rainStart') speech.say('갑자기 비가 와요! 어떻게 할까요?', { force: true });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [s.phase]);
  useEffect(() => {
    const x = s.phase === 'lowBalance' ? s.lowBalance : s.phase === 'rainStart' ? s.rain : null;
    if (x?.choice && !x.ok) speech.say(INCIDENT_MSG[`${s.phase === 'lowBalance' ? 'lowBalance' : 'rain'}_${x.choice}`] ?? '다른 방법을 골라 봐요.', { force: true });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [s.lowBalance?.wrongTries, s.rain?.wrongTries]);

  // 떠나기 → 다음 버스
  useEffect(() => {
    if (s.phase !== 'departing' || paused) return undefined;
    const t = setTimeout(() => dispatch({ type: 'departed' }), flat ? DEPART_MS : GO_MS);
    return () => clearTimeout(t);
  }, [s.phase, paused]);

  // 게임 시계를 상단 바에 알림
  useEffect(() => { onClock?.(s.clock); }, [s.clock, onClock]);

  // 탔으면 장면 끝
  const live = useRef({}); live.current = { onFinish, s };
  const finished = useRef(false);
  useEffect(() => { // 쉬는 동안·장면을 떠난 뒤에는 넘어가지 않음
    if (s.phase !== 'boarded' || paused || finished.current) return undefined;
    const t = setTimeout(() => { finished.current = true; live.current.onFinish?.(busStopSummary(live.current.s), live.current.s); }, 900);
    return () => clearTimeout(t);
  }, [s.phase, paused]);

  // 힌트 (상단 바): 누를 때마다 지금 할 일에 맞는 말. 마지막 칸은 그것이 반짝임
  const lastHint = useRef(hintSignal);
  useEffect(() => {
    if (hintSignal === lastHint.current) return;
    lastHint.current = hintSignal;
    const n = nudged + 1;
    setNudge({ key: turnKey, n });
    const say = (text) => speech.say(text, { force: true });
    if (tell) sayNews();
    else if (s.phase === 'crowdedFull') sayFull();
    else if (s.phase === 'boardingCard') say('카드를 눌러요.');
    else if (s.phase === 'wrongBus') say("'돌아가요'를 눌러요.");
    else if (s.phase === 'missed') say("'기다려요'를 눌러요.");
    else if (s.phase === 'lowBalance' || s.phase === 'rainStart') { // 볼 곳 → 구체적으로 → 정답
      dispatch({ type: 'hint', rung: n });
      say(n >= 3 ? '반짝이는 그림을 눌러요.'
        : s.phase === 'lowBalance' ? (n === 1 ? '카드에 돈이 모자라요. 어떻게 할까요?' : '카드에 돈을 더 넣어야 해요.')
          : n === 1 ? '비를 안 맞으려면 어떻게 할까요?' : s.hasUmbrella ? '가방에 우산이 있어요.' : '우산이 없어요. 지붕을 찾아요.');
    } else {
      dispatch({ type: 'hint' });
      // 정차 중이면 사다리 칸 말은 아래 효과가 함 (마지막 칸에서 또 누르면 같은 말을 다시). 버스가 오는 중이면 기다리는 법만
      if (s.phase === 'approaching') say(far ? '버스를 기다려요.' : '버스 앞의 번호를 봐요.');
      else if (['dwelling', 'confirming'].includes(s.phase) && (s.hintRung ?? 0) >= 3) sayRung(3);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [hintSignal]);

  // 정차 시간 (되묻기·카드 찍기·잠시 쉬기 중에는 멈춤)
  const { timer, guaranteeAtLeast } = useSceneTimer({
    kind: 'dwell', timing, paused: waiting || s.phase !== 'dwelling',
    runKey: `${s.restarts}-${s.index}`, onDone: () => dispatch({ type: 'timeout' }),
  });

  // ── 도움 사다리 (최소→최대 촉구, 선생님 QA 2026-12-09: "정답 알려 주면 애들이 뭘 배우겠어") ──
  // 한 칸 올라가면 그 칸의 말을 하고, 말을 다 들은 다음에도 고를 시간을 남겨 둠
  const redo = s.phase === 'confirming' && Boolean(s.confirmFor) !== shouldBoard(bus); // 되묻기 창에서 아닌 것을 골랐음 → '다시 봐요'
  const sayRung = (r) => {
    const mine = world.routes.find((x) => x.id === company.routeId)?.number;
    const same = Boolean(bus.target);
    const text = bus.crowded ? ['버스 안을 봐요. 탈 수 있을까요?', '사람이 가득 찼어요. 탈 수 있을까요?', "가득 차서 못 타요. '보내요'를 눌러요."][r - 1] // 내 버스여도 만원이면 보내는 것이 정답
      : r === 1 ? '버스 앞 숫자를 봐요. 몇 번이에요?'
      : r === 2 ? `내 버스는 ${mine}번이에요. 이 버스는 ${bus.number}번이에요. 같아요?`
        : `${same ? '같아요.' : '달라요.'} '${redo ? '다시 봐요' : same ? '타요' : '보내요'}'를 눌러요.`;
    speech.say(text, { force: true });
    guaranteeAtLeast?.(speech.lengthOf(text) + MIN_AFTER_SPEECH);
  };
  useEffect(() => {
    const r = s.hintRung ?? 0;
    if (guided || !bus || r === 0 || !['dwelling', 'confirming'].includes(s.phase)) return;
    sayRung(r);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [s.hintRung, s.index, s.restarts]);
  // 나·다: 기다려도 못 고르면 저절로 한 칸씩 (나 = 비교까지, 다 = 정답까지). 가 = 힌트 버튼을 눌러야만
  const autoTop = guided ? 0 : level === 'da' ? 3 : level === 'na' ? 2 : 0;
  // 시간 제한 없음에서는 먼저 할 수 있는 일 두 가지만 말해 줌 (답이 아니라서 도움으로 세지 않음)
  const busKey = `${s.restarts}-${s.index}`;
  const [toldTwo, setToldTwo] = useState(null);
  useEffect(() => {
    const r = s.hintRung ?? 0;
    if (paused || speech.speaking || s.phase !== 'dwelling' || r >= autoTop) return undefined;
    const told = toldTwo === busKey;
    const plain = timing === 'unlimited' && r === 0 && !told;
    const t = setTimeout(() => {
      if (!plain) { dispatch({ type: 'hint', auto: true }); return; }
      setToldTwo(busKey);
      speech.say("내 버스면 '타요', 아니면 '보내요'를 눌러요.", { force: true });
    }, plain ? IDLE_MS : helpDelay(level, timing, told ? 1 : r));
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [s.phase, s.hintRung, busKey, toldTwo, paused, autoTop, speech.speaking]);

  // 처음 배우기(guided): 스스로 고르게 두 카드를 다 열어 두고, 틀리게 고르면 카드가 한 번 흔들리고 다시 보게 함 + 해봇이 한 칸 더 도와줌 (선생님 QA 2026-12-09)
  const choose = (board) => {
    if (guided && bus && board !== Boolean(bus.target)) {
      // 말은 해봇이 한 칸 올라가며 함 (말소리는 겹치면 앞 말이 끊김)
      coachRef.current?.('busStop:wrongChoice');
      return false;
    }
    dispatch({ type: 'choose', board });
    return true;
  };
  const companyRoute = world.routes.find((r) => r.id === company.routeId);
  const noMoney = s.cardLowBalance && !s.lowBalanceResolved && !s.boardingWrong; // 카드를 찍으면 '잔액 부족'
  const showCards = s.phase === 'dwelling' && !paused;
  const sky = s.phase === 'rainStart' || s.rain?.choice ? 'rain' : guided ? null : run.weatherId; // 바깥 날씨 (갑자기 온 비가 먼저)
  const outside = !paused && !['boardingCard', 'boarded'].includes(s.phase); useLoop('birds', outside && sky !== 'rain' ? 1 : 0); useLoop('road', outside ? .2 : 0); useLoop('rain', outside && sky === 'rain' ? 1 : 0);
  const rung = s.hintRung ?? 0; // 도움 사다리 칸 (0 스스로 / 1 번호 보기 / 2 비교 / 3 정답)
  const emphasize = (support.emphasize || rung >= 1) && !guided && (s.phase === 'dwelling' || s.phase === 'confirming');
  const showMine = (guided || support.compareCard || rung >= 2) && ['approaching', 'dwelling', 'departing'].includes(s.phase);

  // 결과 컷: 잘못 탄 버스 / 놓침
  if (s.phase === 'wrongBus' || s.phase === 'missed') {
    const wrong = s.phase === 'wrongBus';
    const missedBus = bus;
    return (
      <CutScene
        bg={stopPicture(stop.id)} bgPosition="8% 60%"
        backdrop={wrong ? <div className="bus-stop__inside"><img src={`${URL0}town/haessal-dong.webp`} alt="" draggable="false" /><WeatherFall id={sky} glass /><img src={`${URL0}images/scenes/v4/bus-cabin.webp`} alt="다른 버스 안" draggable="false" /></div> : null}
        character={avatarUrl(avatar, 'work')} sky={sky}
        title={wrong ? '다른 버스를 탔어요' : '내 버스가 갔어요'}
        actionLabel={wrong ? '돌아가요' : '기다려요'} reveal={nudged > 0}
        onAction={() => {
          guardInput(400);
          const add = wrong ? WRONG_BUS_RETURN_MIN : 0;
          const base = wrong ? s.clock + add : missedBus.arrivalMinute;
          dispatch({ type: 'restartQueue', queue: queueAfterMiss(world, run, base), addMinutes: add });
        }}
      >
        {wrong ? <Plates mine={companyRoute.number} other={missedBus.number} same={false} className="is-cut" /> : <MyNumber num={companyRoute.number} label="또 와요" />}
      </CutScene>
    );
  }

  return (
    <section className={`bus-stop bus-stop--${s.phase}`} aria-label="정류장">
      <div className={`bus-stop__pov ${town ? 'is-town' : ''} ${s.phase === 'rainStart' || (s.phase === 'approaching' && (waiting || far)) ? 'is-waiting' : s.phase === 'approaching' ? 'is-approaching' : ''} ${s.phase === 'departing' ? 'is-departing' : ''}`} key={`${s.restarts}-${s.index}`}>
        {/* 빈 정류장 길 + 멀리서 다가오는 버스 (노선 종류마다 색이 다름, 2026-12-23) */}
        <img className="bus-stop__bg" src={`${URL0}${(town ? stopPicture(stop.id) : stopPicture()).slice(1)}`} alt="" draggable="false" />
        <WeatherFall id={sky} part="tint" />
        {bus && flat && <div className="bus-stop__bus">
        <img src={`${URL0}images/scenes/v4/${town ? 'town-' : ''}bus-${bus.busType}${town && bus.crowded ? '-full' : ''}.webp`} alt="정류장으로 들어오는 버스" draggable="false" />
        {bus.crowded && !town && <Crowd />}
        <div data-spot="bus-led" className={`bus-stop__led ${emphasize ? 'is-emphasized' : ''}`} style={town ? LED_BOX_TOWN : undefined} aria-live="polite" aria-label={bus ? `버스 전광판: ${bus.number}번, ${bus.headsign}` : ''}>
          <span className="bus-stop__led-num">{bus?.number}</span>
          <span className="bus-stop__led-dest">{bus?.headsign}</span>
        </div>
        </div>}
      </div>
      {flat !== true && <BusStage bus={bus} act={s.phase === 'rainStart' || (s.phase === 'approaching' && (waiting || far)) ? 'hide' : s.phase === 'approaching' ? 'come' : s.phase === 'departing' ? 'go' : 'stand'} actKey={`${s.restarts}-${s.index}`} sky={sky} town={town} onFlat={(x, t) => { setInTown(Boolean(t)); setFlat((now) => (now === true ? now : x)); }} />}
      {inTown && flat === false && <i className={`street-light is-${sky}`} aria-hidden="true" />}
      {flat === false && bus && ['dwelling', 'confirming', 'crowdedFull'].includes(s.phase) && (
        <div data-spot="bus-led" className={`bus-stop__led is-3d ${emphasize ? 'is-emphasized' : ''}`} style={inTown ? LED_BOX_TOWN : LED_BOX} aria-live="polite" aria-label={`버스 전광판: ${bus.number}번, ${bus.headsign}`}>
          <span className="bus-stop__led-num">{bus.number}</span><span className="bus-stop__led-dest">{bus.headsign}</span>
        </div>
      )}

      {/* 정류장 표지판 */}
      <aside className="bus-stop__sign" aria-label="정류장 표지판" data-spot="stop-sign">
        <p className="bus-stop__sign-name">{stop.name}</p>
        {!guided && <p className="bus-stop__sign-meta">{formatArsId(stop.arsId)} · {stop.toward ?? towardLabel(idx, stop.id, company.routeId, company.direction)}</p>}
        <ul className="bus-stop__sign-routes">
          {stopRoutes.map((r) => <li key={`${r.routeId}-${r.direction}`} className={`route-badge route-badge--${r.busType}`}>{r.number}</li>)}
        </ul>
      </aside>

      {/* 도착 안내 전광판 (처음 배우기에서는 오는 버스만 보게 감춤) */}
      {!guided && <aside className="bus-stop__bit" aria-label="도착 안내 전광판" data-spot="stop-bit">
        <p className="bus-stop__bit-title">도착 안내</p>
        {bitBroken ? <p className="bus-stop__bit-row">점검 중입니다</p> : upcomingBuses(s).map((b, i) => (
          <p className="bus-stop__bit-row" key={`${b.number}-${i}`}>
            <span className={`route-badge route-badge--${b.busType}`}>{b.number}</span>
            <span className="bus-stop__bit-dest">{b.headsign}</span>
            <span className="bus-stop__bit-eta">
              {b.delayed ? <b className="bus-stop__bit-delay">지연 </b> : null}
              {b.etaMinutes <= 1 ? '곧 도착' : `${b.etaMinutes}분 후`}
            </span>
          </p>
        ))}
      </aside>}

      {/* 내 버스 번호판: 다 = 늘 / 나 = 도움 사다리 '비교' 칸부터 / 가 = '내 카드'를 열어 봄. 처음 배우기는 늘 (확인하기 전에는 ?) */}
      {showMine && <MyNumber key={`mine-${known}`} num={guided && !known ? '?' : companyRoute.number} className={`bus-stop__mine ${guided && known ? 'is-new' : rung >= 2 && s.phase === 'dwelling' ? 'is-look' : ''}`} />}

      {showCards && (
        <>
          <div className="bus-stop__gauge"><TimerGauge timer={timer} label="버스가 서 있는 시간" /></div>
          <TurnCards className="is-left" label="내 버스일까요?" cards={CHOICE_CARDS} glow={rung >= 3 ? (shouldBoard(bus) ? 'board' : 'pass') : null} onPick={(id) => choose(id === 'board')} />
        </>
      )}

      {s.phase === 'confirming' && (
        <div className="bus-stop__confirm" role="dialog" aria-label="다시 확인">
          <p className="bus-stop__confirm-title">{s.confirmFor ? '정말 탈까요?' : '정말 보낼까요?'}</p>
          <Plates mine={companyRoute.number} other={bus?.number} />
          <div className="bus-stop__buttons" data-spot="bus-choice">
            <BigButton variant="ghost" ariaLabel="다시 볼래요" reveal={rung >= 3 && redo} onPress={() => { speech.hush(); dispatch({ type: 'confirmAnswer', keep: false }); }}><CardPic img="number" />다시 봐요</BigButton>
            <BigButton variant="ghost" ariaLabel={s.confirmFor ? '네, 타요' : '네, 보내요'} reveal={rung >= 3 && !redo} onPress={() => { speech.hush(); dispatch({ type: 'confirmAnswer', keep: true }); }}><CardPic img={s.confirmFor ? 'board' : 'leave'} />{s.confirmFor ? '타요' : '보내요'}</BigButton>
          </div>
        </div>
      )}

      {tell && (
        <>
          <p className="bus-stop__alert">{NEWS[tell].node ?? <CardPic {...NEWS[tell].pic} />}<b>{NEWS[tell].title}</b></p>
          <TurnCards label={NEWS[tell].title} glow={nudged ? `news-${tell}` : null} cards={[{ id: `news-${tell}`, ...NEWS[tell].card }]} onPick={() => setNews((n) => n.slice(1))} disabled={paused} />
        </>
      )}

      {/* 돌발 사건 (M8, 엔진: incidents.js·busStop.js — Antigravity): 그림 카드로 고름, 스피커로 먼저 들어 볼 수 있음 */}
      <WeatherFall id={sky} part="lines" />
      {s.phase === 'crowdedFull' && (
        <>
          <p className="bus-stop__alert"><CardPic img="full" /><b>사람이 가득 찼어요</b></p>
          <TurnCards label="만원 버스" glow={nudged ? 'next' : null} cards={[{ id: 'next', img: 'nextbus', label: '다음 버스', aria: '다음 버스 기다리기', mark: 'wait' }]} onPick={() => dispatch({ type: 'crowdedOk' })} />
        </>
      )}
      {s.phase === 'lowBalance' && (
        <>
          <p className="bus-stop__alert is-bad"><CardPic item="transit-card" /><b>돈이 모자라요</b></p>
          <TurnCards label="잔액 부족" glow={nudged >= 3 || (s.lowBalance?.wrongTries ?? 0) >= 2 ? 'getOffCharge' : null}
            cards={LOW_BALANCE_CHOICES.map((c) => ({ id: c.id, ...LOW_PIC[c.id], aria: c.label, say: c.label }))}
            onPick={(id) => { dispatch({ type: 'lowBalanceChoice', choice: id }); return evaluateLowBalanceChoice(id).ok; }} />
        </>
      )}
      {s.phase === 'rainStart' && (
        <>
          <p className="bus-stop__alert"><WeatherArt id="rain" /><b>비가 와요</b></p>
          <TurnCards label="갑자기 비" glow={nudged >= 3 || (s.rain?.wrongTries ?? 0) >= 2 ? (s.hasUmbrella ? 'openUmbrella' : 'waitUnderShelter') : null}
            cards={getRainChoices(s.hasUmbrella).map((c) => ({ id: c.id, ...RAIN_PIC[c.id], aria: c.label, say: c.label }))}
            onPick={(id) => { dispatch({ type: 'rainChoice', choice: id }); return evaluateRainChoice(id, s.hasUmbrella).ok; }} />
        </>
      )}

      {['boardingCard', 'lowBalance', 'boarded'].includes(s.phase) && <BusDoor mode="board" busType={bus?.busType} near={reader >= 1} deny={s.phase === 'lowBalance'} sky={sky} />}
      {s.phase === 'boardingCard' && reader === 2 && (
        <CardTap
          mode="board"
          spot="card"
          glow={nudged > 0}
          disabled={paused}
          deny={noMoney}
          onBeep={(t) => speech.say(noMoney ? '삐삐. 잔액이 부족합니다.' : t, { force: true })}
          onMiss={(msg) => speech.say(msg, { force: true })}
          onBusy={() => coachRef.current?.('busStop:cardMove')}
          onDone={() => { coachRef.current?.('busStop:cardTap'); dispatch({ type: 'cardTapped' }); }}
        />
      )}
    </section>
  );
}
