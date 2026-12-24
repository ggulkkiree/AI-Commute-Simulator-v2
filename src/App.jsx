import { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react';
import Stage from './ui/Stage.jsx';
import Hud from './ui/Hud.jsx';
import PauseOverlay from './ui/PauseOverlay.jsx';
import BigButton from './ui/BigButton.jsx';
import Subtitle from './ui/Subtitle.jsx';
import Modal from './ui/Modal.jsx';
import CutScene from './ui/CutScene.jsx';
import Spotlight from './ui/Spotlight.jsx';
import CoachGuide, { Praise } from './ui/CoachGuide.jsx';
import { useGuide } from './ui/useGuide.js';
import { usePageHidden } from './ui/usePageHidden.js';
import { preload } from './ui/preload.js';
import WeatherFall from './ui/WeatherFall.jsx';
import { PausedContext } from './ui/pausedContext.js';
import { SpeechProvider, useSpeech } from './ui/useSpeech.jsx';
import { guardInput } from './ui/inputGuard.js';
import { AppStateProvider, useAppState } from './storage/useAppState.jsx';
import StudentSelect from './scenes/StudentSelect.jsx';
import StartScreen from './scenes/start/StartScreen.jsx';
import TownBackdrop from './ui/TownBackdrop.jsx';
import Settings from './teacher/Settings.jsx';
import TeacherGate from './teacher/TeacherGate.jsx';
import { useSceneTimer } from './ui/useSceneTimer.js';
import TimerGauge from './ui/TimerGauge.jsx';
import LeaveHomeScene from './scenes/leaveHome/LeaveHomeScene.jsx';
import BusStopScene from './scenes/busStop/BusStopScene.jsx';
import BusRideScene from './scenes/busRide/BusRideScene.jsx';
import MapView from './scenes/walk/MapView.jsx';
import WalkScene from './scenes/walk/WalkScene.jsx';
import { haessalDong } from './data/world/maps/haessalDong.js';
import { haessalDongTutorial } from './data/world/maps/haessalDongTutorial.js';
import { haessalDongTraffic } from './data/world/maps/haessalDongTraffic.js';
import { haessalDongRelocated, relocatedMap } from './data/world/maps/haessalDongRelocated.js';
import { applyIncidents } from './engine/incidents.js';
import { bakeryStreet } from './data/world/maps/bakeryStreet.js';
import { libraryStreet } from './data/world/maps/libraryStreet.js';
import PracticeHome from './scenes/home/PracticeHome.jsx';
import ResultScreen from './scenes/result/ResultScreen.jsx';
import { CardScene, CardBScene, CardCScene, AlarmScene, BagScene } from './scenes/home/E1Scenes.jsx';
import { MorningScene, WeatherAppScene, EntryItemsScene } from './scenes/home/E2Scenes.jsx';
import { ContactScene } from './scenes/home/ContactScene.jsx';
import { lateFromIncidents } from './engine/contact.js';
import { sceneClock, afterWalk, lateAtWork } from './engine/dayClock.js';
import { ClockInScene, WorkScene, ClockOutScene } from './scenes/work/WorkplaceScenes.jsx';
import { resolvePractice, runnableSequence, targetsOf } from './engine/practice.js';
import BriefScene from './ui/BriefScene.jsx';
import { briefOf, briefStrip, goalOf, ownPic } from './data/briefing.js';
import { missionsOf, missionAdvance, missionAdvanceState } from './data/missions.js';
import QuestTimeline from './ui/QuestTimeline.jsx';
import MyCard from './ui/MyCard.jsx';
import OpenWorldHub, { OwDayResult } from './scenes/openWorld/OpenWorldHub.jsx';
import { createDailyQuest, owDayScenes, evaluateDay, applyDayResult, acceptOffer, declineOffer, recordInterview, recordWork, timeWords, normalizeOpenWorld } from './engine/openWorld.js';
import { chargeCard } from './engine/workLife.js';
import { homeTripOf, buildHomeRun, tripCompany, evaluateHomeTrip } from './engine/homeTrip.js';
import OwHomeSide from './scenes/openWorld/OwHomeSide.jsx';
import { interviewMode, workAccuracy, ORAL_MAX } from './engine/interview.js';
import OwInterview from './scenes/openWorld/OwInterview.jsx';
import OwTry from './scenes/openWorld/OwTry.jsx';
import { OW_STAGE, JOB_TYPES } from './data/openWorld.js';

// 왼쪽에 할 일 타임라인을 보여 줄 장면 (시작 그림에서는 전체 줄만)
const QUEST_SCREENS = ['brief', 'walk', 'busStop', 'busRide', 'card', 'alarm', 'bag', 'morning', 'weatherApp', 'entryItems', 'contact', 'clockIn', 'work', 'clockOut', 'homeSide'];
import { IMPLEMENTED_SCENES } from './data/practice.js';
import { scoreRun } from './engine/scoring.js';
import { coach as coachScript } from './data/orientationCoach.js';
import { initCoach, currentStep, coachEvent, stepMessage, stepTarget, stepCards, ladderDelay, coachEscalate } from './engine/coach.js';
// 처음 배우기에서 해봇이 나오는 장면
const GUIDE_SCREENS = ['leaveHome', 'walk', 'busStop', 'busRide'];

// 정류장 임시 이동 사건이 이 판의 타는 정류장을 옮기는가 (M8) → { fromStopId, toStopId, notice } | null
function relocationOf(run, company) {
  if (!run?.incidents?.length || !company) return null;
  for (const id of run.incidents) {
    const fx = world.incidents.find((x) => x.id === id)?.effects?.find((f) => f.type === 'relocateStop');
    if (fx && fx.stopId === company.boardStopId) return { fromStopId: fx.stopId, toStopId: fx.toStopId, notice: fx.notice };
  }
  return null;
}
// 공사 사건이 이 지도(또는 같은 동네 변형 지도)의 길을 막는가 (M8)
function blockedEdgeFor(run, map) {
  if (!run?.incidents?.length || !map) return null;
  for (const id of run.incidents) {
    const fx = world.incidents.find((x) => x.id === id)?.effects?.find((f) => f.type === 'blockPath');
    if (fx && (fx.mapId === map.id || fx.mapId === map.variantOf) && map.edges.some((e) => e.id === fx.segmentId)) return fx.segmentId;
  }
  return null;
}
const MAPS = { [haessalDong.id]: haessalDong, [haessalDongTutorial.id]: haessalDongTutorial, [haessalDongTraffic.id]: haessalDongTraffic, [bakeryStreet.id]: bakeryStreet, [libraryStreet.id]: libraryStreet };
// 개발 메뉴(부품 확인·지도 미리보기 등): 개발 서버에서 주소에 ?dev 를 붙였을 때만
const DEV_MENU = import.meta.env.DEV && new URLSearchParams(location.search).has('dev');
import { signalModeFor } from './engine/signals.js';
import { briefMapView } from './engine/walkCam.js';

// 개발 확인용: 주소 뒤에 ?signal=self 를 붙이면 신호 스스로 지키기 모드로 걷기 (배포 빌드에서는 무시)
const DEV_SIGNAL = import.meta.env.DEV ? new URLSearchParams(location.search).get('signal') : null;
import { buildRun, dataVersionOf } from './engine/runBuilder.js';
import { loadCheckpoint } from './engine/records.js';
import { newSeed } from './engine/random.js';
import { world } from './data/index.js';
import { routineTotal, choiceAllowed } from './engine/records.js';
import { tryPlanCommute } from './engine/commutePlan.js';
import { cardTimes } from './engine/homeE1.js';
import { supportLevels, speechRateOf } from './data/supportLevels.js';
import { onPaint, paintVersion } from './ui/avatarPaint.js';
import { avatarUrl } from './ui/avatarArt.js'; // 학생이 꾸민 캐릭터 (2026-12-11)

// v3 뼈대: 화면 전환은 라우터 없이 상태로 한다 (ARCHITECTURE.md).
// M2 진행 중: 시작 → 학생 선택 → (부품 확인 화면). 장면들은 이후 마일스톤에서 붙는다.
export default function App() {
  useSyncExternalStore(onPaint, paintVersion); // 캐릭터 그림을 다 읽으면 다시 그림
  return (
    <AppStateProvider>
      <WithStudentSettings />
    </AppStateProvider>
  );
}

// 학생별 감각 설정을 음성·무대에 적용
function WithStudentSettings() {
  const { active, state } = useAppState();
  const sensory = active?.sensory;
  const level = active ? supportLevels[active.level] : null;
  return (
    <SpeechProvider
      rate={speechRateOf(active)}
      volume={sensory?.voiceVolume ?? 1}
      voiceSetting={sensory?.voice ?? 'ai'}
      maxVolume={state?.device.maxVolume ?? 1}
      auto={level ? level.tts !== 'onDemand' : true}
      textSize={sensory?.textSize ?? 'normal'} // 무대(Stage)와 같은 값: 글자가 크면 자막 조각을 짧게
    >
      <Shell />
    </SpeechProvider>
  );
}

// M3 장면 타이머 확인용: 버스 정차 시간 게이지 (일시정지·카드 보기 중 멈춤)
function DwellDemo({ timing, paused, onDone }) {
  const { timer } = useSceneTimer({ kind: 'dwell', timing, paused, onDone, runKey: 'demo' });
  return (
    <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '.4em', margin: '.6em 0' }}>
      <TimerGauge timer={timer} />
      <span data-testid="timer-elapsed" style={{ fontSize: '.8em', opacity: 0.5 }}>{Math.round(timer.elapsedMs / 100) / 10}s</span>
    </div>
  );
}

const timesText = (n) => `${['한', '두', '세', '네'][n - 1] ?? n} 번`; // 라운드 카드: 몇 번 했는지
const SETTINGS_IDLE_MS = 5 * 60 * 1000; // 선생님 설정 자동 잠금
// 지우기·복원 확인, 편집 화면처럼 하던 일이 열려 있으면 바로 닫지 않음. 그래도 끝없이 열어 두지는 않게 더 긴 한도
const SETTINGS_BUSY_IDLE_MS = 30 * 60 * 1000;

function Shell() {
  const speech = useSpeech();
  const { state, active, saveCheckpoint, clearCheckpoint, selectStudent, addRecord, setAssignment, updateOpenWorld, dataEpoch } = useAppState();
  const [screen, setScreen] = useState('start');
  const [paused, setPaused] = useState(false);
  const [cardOpen, setCardOpen] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [gateOpen, setGateOpen] = useState(false);
  const [run, setRun] = useState(null);
  const [gameClock, setGameClock] = useState(null);
  const [hintSignal, setHintSignal] = useState(0);
  const [lastSummary, setLastSummary] = useState(null);
  const [boardClock, setBoardClock] = useState(null);
  const [restore, setRestore] = useState(null);
  const [resumeCp, setResumeCp] = useState(null);
  // 연습 실행기: { stageId, companyId, seed, scenes[], index, summaries[], skipped[], isFullSequence, startedAt }
  const [practice, setPractice] = useState(null);
  const [homeSeed, setHomeSeed] = useState(() => newSeed()); // 학생 홈에서 보여 준 회사 = 실제로 시작할 회사
  const [lastResult, setLastResult] = useState(null);
  const [owResult, setOwResult] = useState(null); // 오픈월드 하루 정산 (OW3)
  const [owInterview, setOwInterview] = useState(null); // 면접 중인 제안 { offerId, seed } (OW5)
  const [owTry, setOwTry] = useState(null); // 마을에서 '일 해 보기' 중인 회사 { companyId, seed }
  const [owAt, setOwAt] = useState(null); // 일 해 보고 돌아오면 그 일터 앞에서
  const [hubNotice, setHubNotice] = useState(null); // 허브로 돌아갈 때 읽을 말 (면접 결과)
  const [coach, setCoach] = useState(null); // 오리엔테이션 코치 (장면마다 새로)
  const [roundCut, setRoundCut] = useState(null); // 라운드 전환 카드
  const [cutHelp, setCutHelp] = useState(null); // 단추가 하나뿐인 화면(장면 안내·한 번 더)에서 힌트를 누름 → 그 단추가 반짝
  const [brief, setBrief] = useState(null); // 장면 시작 전 안내 카드 { p, r }
  const [mission, setMission] = useState(null); // '지금 할 일' 목록 { list, index } — 걷기·정류장·버스 안
  const inBus = ['leaveHome', 'busStop', 'busRide', 'walk', 'card', 'alarm', 'bag', 'morning', 'weatherApp', 'entryItems', 'contact', 'clockIn', 'work', 'clockOut', 'homeSide'].includes(screen) && run;

  const go = (next) => { guardInput(400); setCutHelp(null); setScreen(next); };

  // ── 처음 배우기: 해봇이 들어와 한마디 → 나감 → (처음 해 보는 동작이면 손이 눌러 보임) → 내 차례 (선생님 2026-12-24) ──
  const guided = Boolean(practice && world.stages.find((x) => x.id === practice.stageId)?.guided);
  const coachStep = coach ? currentStep(coach) : null;
  const coachMsg = coachStep ? stepMessage(coachStep, active?.level) : null;
  const pageHidden = usePageHidden(); // 화면이 꺼져 있으면 해봇·도움 시계도 멈춤
  const frozen = paused || cardOpen || gateOpen || settingsOpen || pageHidden;
  const guide = useGuide({ step: guided ? coachStep : null, message: coachMsg, level: active?.level, speech, frozen });
  const sceneStop = frozen || guide.busy;                                          // 장면이 모두 멈춤
  const turnHold = Boolean(guided && coachStep?.hold && guide.phase === 'turn');   // 학생이 할 때까지 장면 시간만 기다려 줌
  const [pulse, setPulse] = useState(0); // 학생이 무엇이든 하고 있으면 도움 사다리 시계를 다시 셈
  const onCoachEvent = (ev) => {
    setCoach((c) => (c ? coachEvent(c, ev) : c));
    setMission((m) => (m ? { ...m, index: missionAdvance(m.list, m.index, ev) } : m));
    setPulse((n) => n + 1);
  };
  // 해낸 단계마다: 반짝(혼자 해내면 크게) + 기록 { 무엇을, 어떤 도움으로, 틀린 횟수, 몇 초 } → 판 기록의 turns (과제분석표)
  const [cheer, setCheer] = useState({ n: 0, strong: false });
  const turnsRef = useRef([]);
  const turnTime = useRef({ id: null, ms: 0 }); // 내 차례였던 시간만 (해봇이 말하는 동안·쉬는 동안은 빼고)
  useEffect(() => {
    const did = coach?.last;
    if (!did?.skill) return;
    setCheer((c) => ({ n: c.n + 1, strong: did.help === 'alone' && !did.wrong }));
    if (turnsRef.current.some((x) => x.id === did.id)) return; // 이어하기로 다시 한 단계는 처음 것을 남김
    turnsRef.current.push({ id: did.id, skill: did.skill, help: did.help, wrong: did.wrong, sec: turnTime.current.id === did.id ? Math.round(turnTime.current.ms / 1000) : 0 });
  }, [coach?.last]);
  const myTurn = guided && guide.phase === 'turn' && !frozen ? coachStep?.id ?? null : null;
  useEffect(() => { // 위의 기록보다 뒤에 두어야 함 (끝난 단계의 시간을 먼저 적고 새 단계를 셈)
    if (!myTurn) return undefined;
    const t = turnTime.current; const from = performance.now();
    if (t.id !== myTurn) { t.id = myTurn; t.ms = 0; }
    return () => { t.ms += performance.now() - from; };
  }, [myTurn]);
  useEffect(() => { // 해봇 차례에는 키보드·스위치로도 뒤의 장면을 누르지 못함 (손가락은 막이 막음)
    if (!guide.busy || frozen) return undefined;
    const stop = (e) => {
      if (e.type === 'keydown' ? !['Enter', ' '].includes(e.key) : e.detail !== 0) return;
      if (e.target.closest?.('.leave-home, .walk-scene, .bus-stop, .bus-ride')) { e.preventDefault(); e.stopPropagation(); }
    };
    window.addEventListener('keydown', stop, true); window.addEventListener('click', stop, true);
    return () => { window.removeEventListener('keydown', stop, true); window.removeEventListener('click', stop, true); };
  }, [guide.busy, frozen]);
  // 선택 장면(집 준비·연락·회사): 장면 상태를 보고 '지금 할 일' ✓ (s0 = 장면 첫 상태)
  // 읽기 단계(after): 그 할 일이 떠 있고 시간이 지나면 다음으로 (잠시 쉬기 중에는 멈춤)
  useEffect(() => {
    const step = mission?.list?.[mission.index];
    if (!step?.after || paused) return undefined;
    const at = mission.index;
    const t = setTimeout(() => setMission((m) => (m && m.index === at ? { ...m, index: at + 1 } : m)), step.after);
    return () => clearTimeout(t);
  }, [mission?.index, mission?.list, paused]); // eslint-disable-line react-hooks/exhaustive-deps
  const onSceneState = useCallback((s) => setMission((m) => {
    if (!m || !s) return m;
    const s0 = m.s0 ?? s;
    const index = missionAdvanceState(m.list, m.index, s, s0);
    return index === m.index && m.s0 ? m : { ...m, s0, index };
  }), []);
  // 판 정보 → 안내 카드·할 일 목록에 쓰는 이름들
  // 오픈월드 취업센터 훈련: 할 일·안내 카드에 '배우는 일' 이름 (센터의 '직무 훈련' 대신)
  const runCtx = (r, step = null, p = null) => {
    const trainCo = step?.params?.training ? world.companies.find((x) => x.id === p?.ow?.quest?.trainingCompanyId) : null;
    const co = trainCo ? { ...trainCo, job: JOB_TYPES[step.params.training]?.name ?? trainCo.job } : tripCompany(world, r); // 퇴근길이면 집 가는 길 (OW8)
    return {
      plan: r?.plan, company: co, level: active?.level,
      boardStop: world.stops.find((x) => x.id === co?.boardStopId),
      alightStop: world.stops.find((x) => x.id === co?.alightStopId),
      person: world.people.find((x) => x.id === co?.contactPersonId),
      onBus: Boolean(p?.summaries?.some((x) => x.scene === 'busStop' && (x.round ?? 1) === (step?.round ?? 1))), // 이번 판에서 이미 버스를 탔는지 (연락하기의 배경)
      placed: Boolean(p?.summaries?.some((x) => x.scene === 'contact' && x.summary?.place && (x.round ?? 1) === (step?.round ?? 1))), // 연락하면서 이미 앉았는지
    };
  };
  // 다음 안내 카드의 배경을 미리 불러 둠 (빈 초록 화면이 잠깐 보이지 않게)
  const nextStep = practice && run && !guided ? practice.scenes?.[practice.index + 1] ?? null : null;
  useEffect(() => {
    if (screen === 'home') preload('images/scenes/v4/room-evening.webp', 'images/scenes/v4/room-wake.webp', 'images/scenes/v4/stop-empty.webp');
    if (!nextStep || nextStep.scene === 'walk') return; // 걷기는 그림 대신 지도
    const { bg } = briefOf(nextStep, runCtx(run, nextStep, practice));
    if (bg) preload(bg.replace(/^\//, ''));
  }, [screen, practice?.index]); // eslint-disable-line react-hooks/exhaustive-deps
  // 도움 사다리: 내 차례에 스스로 못 하고 시간이 지나면 한 칸 더 도와줌 (잠시 쉬기·해봇이 말하는 동안에는 세지 않음)
  const ladderWait = guided && coach && guide.phase === 'turn' ? ladderDelay(coach, active?.level) : null;
  useEffect(() => {
    if (ladderWait == null || frozen) return undefined;
    const t = setTimeout(() => setCoach((c) => (c ? coachEscalate(c) : c)), ladderWait * 1000);
    return () => clearTimeout(t);
  }, [coachStep?.id, coachStep?.rung, ladderWait, frozen, pulse]); // eslint-disable-line react-hooks/exhaustive-deps

  // 걷기 장면의 지도: 집→정류장은 햇살동(또는 오리엔테이션 지도), 내린 정류장→회사(E6)는 회사 정류장의 동네 지도
  const runCompany = run ? world.companies.find((c) => c.id === run.companyId) : null;
  const curStep = practice ? practice.scenes[practice.index] : null;
  const walkToCompany = curStep?.scene === 'walk' && curStep?.params?.from === 'alight';
  const relocation = relocationOf(run, runCompany);
  // 정류장 장면용 run: 사건(지연·만원·잔액 부족·갑자기 비)을 버스 큐에 반영 + 이번 판에 챙긴 물건(우산 여부) — M8
  const stopRun = useMemo(() => {
    if (!run) return run;
    const round = curStep?.round ?? 1;
    const entry = practice?.summaries?.find((x) => x.scene === 'entryItems' && (x.round ?? 1) === round)?.summary;
    return applyIncidents(world, { ...run, packedItemIds: entry?.grabbedItems ?? [] });
  }, [run, practice?.summaries, curStep?.round]); // eslint-disable-line react-hooks/exhaustive-deps
  const baseWalkMap = walkToCompany
    ? MAPS[world.stops.find((s) => s.id === runCompany?.alightStopId)?.map?.mapId] ?? haessalDong
    : relocation && !curStep?.params?.map ? haessalDongRelocated : MAPS[curStep?.params?.map] ?? haessalDong;
  // 선생님이 회사 이름을 바꿨으면(M9 편집) 회사 동네 지도의 회사 간판도 같은 이름으로
  const companySign = walkToCompany ? runCompany?.name : null;
  const movedTo = baseWalkMap === haessalDongRelocated ? world.stops.find((s) => s.id === relocation.toStopId)?.name : null; // 임시 정류장의 이름도 (안내문·건물)
  const walkMap = useMemo(() => (companySign && baseWalkMap.buildings?.some((b) => b.company && b.name !== companySign)
    ? { ...baseWalkMap, buildings: baseWalkMap.buildings.map((b) => (b.company ? { ...b, name: companySign } : b)) }
    : movedTo ? relocatedMap(movedTo) : baseWalkMap), [baseWalkMap, companySign, movedTo]);

  // 회사 준비물 = 늘 챙길 것(requiredItems) + 이 회사만 필요한 것(extraItems: 이름표·앞치마·작업 장갑) — 집 준비 엔진은 requiredItems만 보므로 합쳐서 넘김
  const withCompanyItems = (c) => (c ? { ...c, requiredItems: [...new Set([...(c.requiredItems ?? []), ...(c.extraItems ?? [])])] } : c);

  // ── 연습 실행기 ──
  const stageOfRun = run ? (run.stageId === OW_STAGE.id ? OW_STAGE : world.stages.find((s) => s.id === run.stageId)) : null;
  const sceneStep = practice ? practice.scenes[practice.index] : null;
  const stopSeen = practice?.summaries?.find((x) => x.scene === 'busStop' && (x.round ?? 1) === (sceneStep?.round ?? 1))?.summary ?? null; // 이번 판 정류장에서 겪은 일
  const morningSeen = practice?.summaries?.find((x) => x.scene === 'morning' && (x.round ?? 1) === (sceneStep?.round ?? 1))?.summary ?? null; // 이번 판 아침 준비 (서둘러서 안 늦었는지)
  const seatSeen = practice?.summaries?.find((x) => x.scene === 'contact' && x.summary?.place && (x.round ?? 1) === (sceneStep?.round ?? 1))?.summary ?? null; // 버스에서 연락할 때 고른 자리
  // 지금 바깥 날씨 (그림에만 씀): 그날 날씨. 정류장에서 갑자기 온 비는 버스에서 내릴 때까지 옴. 처음 배우기는 늘 맑음
  const sky = guided || !run ? null : stopSeen?.rain && ['contact', 'busRide'].includes(sceneStep?.scene) ? 'rain' : run.weatherId ?? null;
  function enterScene(p, r0) {
    const step = p.scenes[p.index];
    if (!step) { setCoach(null); finishPractice(p); return; }
    // 새 라운드: 새 시드로 판을 다시 만듦 (출근 시간·버스 순서가 바뀜 — 외우기 방지)
    let r = r0;
    // 퇴근길 버스 (OW8): 첫 퇴근길 장면에서 집 가는 판으로 바꿈 (퇴근 시각 = 출근 시간 + 하루 근무)
    if (step.params?.home && !r?.trip && p.ow) {
      const q = p.ow.quest;
      const [hh, mm] = q.startTime.split(':').map(Number);
      const hr = buildHomeRun(world, r, { leaveMin: hh * 60 + mm + (q.workHours ?? 4) * 60 });
      if (hr) { r = hr; setRun(hr); }
    }
    const prev = p.scenes[p.index - 1];
    if (prev && step.round !== prev.round && !p.roundCutShown?.includes(step.round)) {
      try { r = buildRun(world, { stageId: p.stageId, student: active, seed: `${p.seed}:r${step.round}`, companyId: p.companyId }); } catch { r = r0; } // 이 출근 시각으로는 계획이 안 되면 앞 라운드 판으로
      setRun(r);
      // 라운드 전환 카드: '틀려서 처음부터'로 오해하지 않게 앞 라운드를 마쳤다고 먼저 알려 줌 (M6 결과 검토)
      const np = { ...p, roundCutShown: [...(p.roundCutShown ?? []), step.round] };
      setPractice(np); setGameClock(null);
      saveCheckpoint(active.id, { runSpec: r, scene: step.scene, sceneIndex: p.index, sceneState: null, clock: sceneClock(np, r), practice: np }); // 여기서 멈춰도 새 라운드의 판으로 이어지게
      setRoundCut({ p: np, r, done: step.round - 1, next: step.round, total: p.rounds });
      go('roundCut'); speech.say(`${timesText(step.round - 1)} 했어요. 한 번 더 해요.`);
      return;
    }
    const st = world.stages.find((x) => x.id === p.stageId);
    // 장면 시작 전 안내 카드 "이번에는 ○○" (선생님 요청 2026-12-08). 첫 라운드만 — 다음 라운드는 라운드 카드가 알려 줌
    // 처음 배우기는 글 카드 대신 해봇이 장면 안으로 들어와 알려 줌 (선생님 2026-12-24)
    if (!st?.guided && (step.round ?? 1) === 1 && !p.briefed?.includes(p.index)) {
      const np = { ...p, briefed: [...(p.briefed ?? []), p.index] };
      setPractice(np); setCoach(null); setBrief({ p: np, r });
      go('brief');
      return;
    }
    setCoach(st?.guided ? initCoach(coachScript[step.scene] ?? []) : null);
    { const list = st?.guided ? null : missionsOf(step, runCtx(r, step, p)); setMission(list ? { list, index: 0 } : null); }
    setRestore(null);
    const at = sceneClock(p, r); // 앞 장면에서 흐른 시각 그대로 (engine/dayClock.js)
    if (at != null) setGameClock(at);
    if (step.scene === 'busRide') setBoardClock(at);
    go(step.scene);
  }
  /** 아침 준비가 너무 길거나 출근이 첫차보다 일러서 계획을 못 만들 때 (까닭은 선생님 설정의 출근 계획에 나옴) */
  function cannotStart(e) {
    console.warn('출근 계획을 만들 수 없음', e);
    speech.say('지금은 시작할 수 없어요. 선생님을 불러요.', { force: true });
  }
  function startPractice(assignment, companyId) {
    const seed = homeSeed;
    let resolved; let r;
    try {
      resolved = resolvePractice(world, companyId ? { ...assignment, companyId } : assignment, seed);
      r = buildRun(world, { stageId: resolved.stage.id, student: active, seed, companyId: resolved.companyId });
    } catch (e) { cannotStart(e); return; }
    const seq = runnableSequence(resolved.stage, IMPLEMENTED_SCENES);
    const p = {
      stageId: resolved.stage.id, targetId: resolved.stage.targetId, level: resolved.stage.level, companyId: resolved.companyId, seed,
      assignedCompanyId: (companyId ?? assignment.companyId) || 'random',
      cbm: Boolean(assignment.cbm), chosen: Boolean(assignment.chosen), index: 0, summaries: [], rounds: resolved.stage.rounds ?? 1,
      // 라운드만큼 장면을 이어 붙임 (환경 판이 너무 짧지 않게 — M6 실측)
      scenes: Array.from({ length: resolved.stage.rounds ?? 1 }, (_, k) => seq.executed.filter((x) => x.scene !== 'result').map((x) => ({ ...x, round: k + 1 }))).flat(),
      skipped: seq.skipped, isFullSequence: seq.isFullSequence, startedAt: Date.now(),
    };
    turnsRef.current = [];
    setGameClock(null); setBoardClock(null);
    setRun(r); setPractice(p); setHomeSeed(newSeed());
    enterScene(p, r);
    // (3자 검토 2026-12-10: '실패 없는 연습이에요' 같은 할 일 없는 설명은 뺌)
    // 통합 단계에서 출근 카드 장면(M7 전)을 건너뛰면: 시작할 때 '나의 출근 카드'를 한 번 보여 주고 확인하면 출발 (M6 검토)
    if (!resolved.stage.guided && resolved.stage.targetId === 'INT' && seq.skipped.includes('card')) { setCardOpen(true); speech.say('오늘의 출근 카드를 확인해요.', { force: true }); }
  }
  // ── 오픈월드 하루 (OW3): 퀘스트 → 연습 실행기로 집 준비·출근·훈련/근무 → 정산 (연습 기록에는 넣지 않음) ──
  function startOwDay(quest) {
    const company = world.companies.find((c) => c.id === quest.companyId);
    const alightMap = MAPS[world.stops.find((s) => s.id === company?.alightStopId)?.map?.mapId];
    let r;
    try { r = buildRun(world, { stageId: OW_STAGE.id, stage: OW_STAGE, student: active, seed: quest.seed, companyId: quest.companyId, startTimeText: quest.startTime }); } catch (e) { cannotStart(e); return; }
    const p = {
      stageId: OW_STAGE.id, targetId: 'OW', level: 1, companyId: quest.companyId, seed: quest.seed, assignedCompanyId: quest.companyId,
      cbm: false, index: 0, summaries: [], rounds: 1, scenes: owDayScenes(quest, { alightWalk: Boolean(alightMap), homeTrip: quest.kind === 'work' ? homeTripOf(world, quest.companyId) : null }),
      skipped: [], isFullSequence: true, startedAt: Date.now(), ow: { quest },
    };
    setGameClock(null); setBoardClock(null);
    setRun(r); setPractice(p);
    enterScene(p, r);
  }
  function finishOwDay(p) {
    clearCheckpoint(active.id);
    const { quest } = p.ow;
    const last = (sc) => [...p.summaries].reverse().find((x) => x.scene === sc && !x.home)?.summary ?? null; // 출근길만
    const lastHome = (sc) => [...p.summaries].reverse().find((x) => x.scene === sc && x.home)?.summary ?? null;
    const homeRan = p.summaries.some((x) => x.home);
    const company = world.companies.find((c) => c.id === quest.companyId);
    const walkIn = [...p.summaries].reverse().find((x) => x.scene === 'walk' && p.scenes.some((s) => s.scene === 'walk' && s.params?.from === 'alight'))?.summary;
    const ride = last('busRide');
    // 회사(취업센터) 문 앞에 닿은 시각: 내린 곳에서 걸었으면 그 시각, 아니면 내린 시각 + 걷는 시간
    const mr = run.morning ?? run; // 퇴근길 판이면 출근길 계획으로
    const arrival = walkIn?.clock ?? ((ride?.clock ?? (mr.plan.busArrival + mr.plan.ride + (mr.lateStartMin ?? 0))) + (company?.walkMinutes?.stopToCompany ?? 3));
    const day = evaluateDay({ quest, arrival, work: last('work') });
    const result = homeRan ? { ...day, home: evaluateHomeTrip({ side: lastHome('homeSide'), stop: lastHome('busStop'), ride: lastHome('busRide') }) } : day;
    const before = active.openWorld;
    const applied = applyDayResult(before, quest, result, { centerOnly: active.level === 'da' });
    updateOpenWorld(active.id, (cur) => ({ ...applied.ow, workLog: cur.workLog })); // 방금 남긴 일 기록이 덮이지 않게
    setOwResult({ quest, result, offers: applied.offers, payday: applied.payday, warning: applied.warning, fired: applied.fired, questsDone: applied.questsDone, newBadges: applied.newBadges, cardBalance: quest.kind === 'work' ? applied.ow.cardBalance : null, levelUp: applied.levelUp, trustBefore: before.trust, trustAfter: applied.ow.trust });
    setPractice(null);
    go('owResult');
  }

  // 일 기록 (선생님 화면): 일을 한 번 할 때마다 바로 저장
  const logWork = (entry) => { const at = Date.now(); updateOpenWorld(active.id, (ow) => recordWork(ow, { at, support: active.level, ...entry })); };
  function sceneDone(summary) {
    if (practice.ow && sceneStep.scene === 'work' && summary) {
      const { quest } = practice.ow;
      logWork({ where: quest.kind === 'work' ? 'work' : 'center', companyId: summary.companyId ?? quest.companyId, summary, acc: workAccuracy(summary) });
    }
    const p = { ...practice, sceneTurns: undefined, summaries: [...practice.summaries, { scene: sceneStep.scene, rubricArea: sceneStep.rubricArea ?? null, round: sceneStep.round ?? 1, summary, ...(sceneStep.params?.home ? { home: true } : {}) }], index: practice.index + 1, turns: [...(practice.turns ?? []), ...turnsRef.current] };
    turnsRef.current = [];
    // 오픈월드: 알람을 퀘스트와 다르게 맞췄으면 그만큼 일찍/늦게 집을 나섬 → 정류장 버스·도착 시각도 그만큼 (선생님 확정: 출발해서 겪기)
    let r = run;
    if (practice.ow && sceneStep.scene === 'alarm' && summary?.acceptedWrong && summary.alarmOffset) {
      const shift = Math.max(-360, Math.min(240, summary.alarmOffset));
      r = { ...run, lateStartMin: (run.lateStartMin ?? 0) + shift, alarmShift: shift, busQueue: run.busQueue.map((b) => ({ ...b, arrivalMinute: b.arrivalMinute + shift })) };
      setRun(r);
    }
    // 걸어서 정류장에 늦게 닿았으면 그 시각부터 (버스도 그만큼 뒤로)
    if (sceneStep.scene === 'walk' && sceneStep.params?.from !== 'alight' && summary?.clock != null && p.scenes[p.index]?.scene === 'busStop') {
      r = afterWalk(r, summary.clock);
      if (r !== run) setRun(r);
    }
    // 회사 연락 규칙 'whenLate'(통합 단계 — '문제 해결'을 채점. 환경 E8은 연락 장면이 순서에 이미 있음): 정류장 장면 뒤에 사건이 있었거나 늦을 것 같으면
    // 회사에 연락하기 장면을 끼워 넣음. 연락이 필요한지는 학생이 판단 (늦지 않으면 '연락 안 해도 돼요'가 정답) — M8
    const st = world.stages.find((x) => x.id === practice.stageId);
    const round = sceneStep.round ?? 1;
    if (sceneStep.scene === 'busStop' && st?.contactRule === 'whenLate' && st.targetId === 'INT'
      && !p.scenes.some((x) => x.scene === 'contact' && (x.round ?? 1) === round)) {
      const clockLate = lateAtWork(world, run, summary?.clock ?? gameClock ?? run.plan.busArrival, relocation?.toStopId);
      if (clockLate > 0 || lateFromIncidents(run.incidents).minutes > 0 || run.incidents?.length) {
        p.scenes = [...p.scenes.slice(0, p.index), { scene: 'contact', rubricArea: 'problem', round, inserted: true }, ...p.scenes.slice(p.index)];
      }
    }
    // 아침 준비에서 이미 회사에 알렸으면 같은 판의 '회사에 연락하기'는 뺌 (같은 일을 두 번 묻지 않게)
    if (sceneStep.scene === 'morning' && summary?.contactedCompany) p.scenes = p.scenes.filter((x, i) => i < p.index || x.scene !== 'contact' || (x.round ?? 1) !== round);
    setPractice(p);
    if (p.index < p.scenes.length) saveCheckpoint(active.id, { runSpec: r, scene: p.scenes[p.index].scene, sceneIndex: p.index, sceneState: null, clock: sceneClock(p, r), practice: p });
    enterScene(p, r);
  }
  function finishPractice(p) {
    if (p.ow) { finishOwDay(p); return; } // 오픈월드 하루는 연습 기록·CBM에 넣지 않음
    clearCheckpoint(active.id); // 판이 끝나면 이어하기 삭제
    const score = scoreRun(p.summaries);
    const record = {
      studentId: active.id, at: Date.now(), targetId: p.targetId, level: p.level, support: active.level,
      companyId: p.companyId, seed: String(p.seed), dataVersion: run?.dataVersion ?? null, cbm: p.cbm, ...(p.chosen ? { chosen: true } : {}),
      isFullSequence: p.isFullSequence, executedScenes: p.scenes.map((x) => x.scene), skippedScenes: p.skipped,
      durationSec: Math.round((Date.now() - p.startedAt) / 1000),
      ...(p.turns?.length ? { turns: p.turns } : {}),
      ...score,
    };
    addRecord(record);
    // 한 번 더: 선생님이 정한 회사는 그대로, CBM 측정은 한 판으로 끝 (같은 판을 반복하면 측정이 아님 — M5 결과 검토)
    if (p.cbm) setAssignment(active.id, { ...active.assignment, cbm: false });
    setLastResult({ record, assignment: { targetId: p.targetId, level: p.level, companyId: p.assignedCompanyId ?? 'random', cbm: false, chosen: p.chosen } });
    setPractice(null);
    go('result');
  }

  // 나의 출근 카드: 판 중이면 그 판의 계획, 홈이면 오늘 연습으로 출근할 회사(홈 예고와 같은 회사 — M5 결과 검토)
  const homeCompanyId = useMemo(() => {
    if (!active) return null;
    for (const a of [active.assignment, { ...active.assignment, level: 1 }]) { // 선생님이 지운 연습이면 홈처럼 1단계로
      try { return resolvePractice(world, a, homeSeed).companyId; } catch { /* 다음 */ }
    }
    return world.companyPool[0];
  }, [active, homeSeed, state?.custom]); // 선생님이 회사·출근 시간을 고치면 다시 셈
  const planResult = useMemo(() => {
    if (!active || !homeCompanyId) return null;
    const c = world.companies.find((x) => x.id === homeCompanyId);
    if (!c?.startTimes?.length) return null;
    const [h, m] = c.startTimes[0].split(':').map(Number);
    return tryPlanCommute(world, { companyId: homeCompanyId, startTime: h * 60 + m, routineMinutes: routineTotal(active.routine) });
  }, [active, homeCompanyId, state?.custom]);
  const plan = run && practice ? run.plan : planResult?.ok ? planResult.plan : null;
  const cardCompany = world.companies.find((c) => c.id === (run && practice ? run.companyId : homeCompanyId));
  const stopName = (id) => world.stops.find((s) => s.id === id)?.name ?? '';

  const inGame = !['start', 'select'].includes(screen);
  // 안내 카드·라운드 카드의 시계 = 곧 시작할 장면의 시각 (카드 7:30 → 걷기 8:20으로 갑자기 바뀌지 않게, 3자 검토 2026-12-10)
  const soon = screen === 'brief' ? brief : screen === 'roundCut' ? roundCut : null;
  const soonScene = soon?.p.scenes[soon.p.index]?.scene;
  const briefClock = soon?.r && !practice?.ow ? sceneClock(soon.p, soon.r) : null;
  const awayBrief = ['contact', 'clockIn', 'work', 'clockOut', 'homeSide'].includes(soonScene); // 집 밖 장면만 연습할 때는 집에서 일어난 시각을 보여 주지 않음
  const afterWork = Boolean(run?.trip) || ['clockOut', 'homeSide'].includes(soonScene ?? screen); // 일이 끝난 뒤에는 '출근 9:00'을 보여 주지 않음

  const inGameRef = useRef(inGame);
  inGameRef.current = inGame;
  const settingsBusy = useRef(false); // 설정 화면이 알려 줌: 확인 창·편집 화면이 열려 있음
  const onSettingsBusy = useCallback((busy) => { settingsBusy.current = busy; }, []);
  // 선생님 설정 자동 잠금: 열어 둔 채 5분 동안 누르기·키·터치가 없으면 조용히 닫음 (학생에게 보이는 말 없음)
  // 다시 들어가면 지금처럼 길게 누르기 → PIN을 거침
  useEffect(() => {
    if (!settingsOpen) return undefined;
    let last = Date.now();
    const touch = () => { last = Date.now(); };
    const events = ['pointerdown', 'pointermove', 'keydown', 'touchstart', 'wheel'];
    for (const ev of events) document.addEventListener(ev, touch, { capture: true, passive: true });
    const check = () => {
      if (Date.now() - last < (settingsBusy.current ? SETTINGS_BUSY_IDLE_MS : SETTINGS_IDLE_MS)) return;
      setSettingsOpen(false);
      if (inGameRef.current) setPaused(true); // 장면 중이었으면 쉬기 화면으로 (시계가 혼자 흐르지 않게)
    };
    const t = setInterval(check, 10_000);
    document.addEventListener('visibilitychange', check); // 숨긴 탭에서 돌아왔을 때도 바로 확인
    return () => {
      for (const ev of events) document.removeEventListener(ev, touch, { capture: true });
      clearInterval(t);
      document.removeEventListener('visibilitychange', check);
    };
  }, [settingsOpen]);

  // 하던 판을 모두 내려놓음 (이어하기 저장은 남음)
  const dropRun = () => {
    turnsRef.current = [];
    setPractice(null); setRun(null); setCoach(null); setMission(null); setBrief(null); setRoundCut(null);
    setRestore(null); setResumeCp(null); setLastResult(null); setOwResult(null); setOwInterview(null); setOwTry(null); setOwAt(null); setHubNotice(null);
    setCardOpen(false); setPaused(false); setLastSummary(null); setBoardClock(null); setGameClock(null);
  };
  // 백업 복원·되돌리기로 데이터가 통째로 바뀌면 진행 중이던 연습을 정리 (화면은 예전 판, 데이터는 새 것으로 어긋나지 않게)
  // 학생 선택은 복원에서 이미 비워짐 → 설정을 닫으면 아래 효과가 학생 선택 화면으로 보냄
  // 선생님이 편집 화면에서 이름·번호를 고쳤을 때도 (판은 옛 번호, 화면은 새 번호로 어긋나지 않게) → 연습 홈으로
  const custom = state?.custom;
  const seen = useRef({ epoch: dataEpoch, custom });
  useEffect(() => {
    const was = seen.current;
    seen.current = { epoch: dataEpoch, custom };
    if (was.epoch !== dataEpoch) {
      dropRun();
      if (inGameRef.current) setScreen('select');
    } else if (was.custom && was.custom !== custom) {
      dropRun();
      setScreen((now) => (['start', 'select', 'home', 'openWorld'].includes(now) ? now : 'home'));
    }
  }, [dataEpoch, custom]);

  // 백업 복원 등으로 선택된 학생이 사라지면 학생 선택으로 (빈 화면 방지)
  useEffect(() => {
    if (inGame && state && !active && !settingsOpen) { guardInput(400); dropRun(); setScreen('select'); } // 하던 판도 내려놓음 (다음 학생에게 섞이지 않게)
  }, [inGame, state, active, settingsOpen]);

  return (
    <Stage reduceMotion={active?.sensory.reduceMotion} highContrast={active?.sensory.highContrast} textSize={active?.sensory.textSize}>
      <PausedContext.Provider value={sceneStop}>
      {['start', 'select', 'resume', 'home', 'result'].includes(screen) && <TownBackdrop view={screen} />}
      {inGame && (
        <Hud
          clock={briefClock ?? (inBus ? gameClock : plan && !awayBrief && !['result', 'openWorld', 'owResult', 'owInterview', 'owTry'].includes(screen) && !(practice?.ow && screen === 'brief') ? cardTimes(plan).wake : null)}
          startTime={inBus ? run.plan.wakeUp : plan && !['result', 'openWorld', 'owResult', 'owInterview', 'owTry'].includes(screen) && !(practice?.ow && screen === 'brief') ? plan.wakeUp : null}
          targetTime={afterWork ? null : inBus ? run.startTime : plan && !['result', 'openWorld', 'owResult', 'owInterview', 'owTry'].includes(screen) && !(practice?.ow && screen === 'brief') ? plan.startTime : null}
          timing={active?.timing}
          arrived={['clockIn', 'work'].includes(soonScene ?? screen)}
          speaking={speech.speaking}
          onRepeat={speech.repeat}
          onHint={() => (guided && GUIDE_SCREENS.includes(screen) ? (guide.phase === 'turn' && coachStep?.ladder ? setCoach((c) => (c ? coachEscalate(c) : c)) : speech.repeat()) : inBus || ['home', 'openWorld', 'owInterview', 'owTry', 'owResult'].includes(screen) ? setHintSignal((n) => n + 1) : soon ? (setCutHelp(soon), speech.say(`'${screen === 'brief' ? '시작하기' : '한 번 더'}'를 눌러요.`, { force: true })) 
            : ['resume', 'result'].includes(screen) ? (setCutHelp(screen), speech.say(`'${screen === 'resume' ? '이어서 하기' : '홈으로'}'를 눌러요.`, { force: true })) : speech.say('지금은 힌트가 없어요.', { force: true }))}
          onCard={() => setCardOpen(true)}
          onPause={() => { speech.stop(); setPaused(true); }}
        />
      )}

      {screen === 'start' && (
        <StartScreen
          students={state?.students}
          onStart={() => {
            speech.unlock(); // iOS: 이 동기 핸들러 안에서 음성·오디오 잠금 해제
            go('select');
            speech.say('내 이름을 골라요.');
          }}
        />
      )}

      {screen === 'select' && (
        <StudentSelect
          onSelected={(st) => {
            const cp = loadCheckpoint(state, st.id, dataVersionOf(world));
            if (cp) { setResumeCp(cp); go('resume'); speech.say('지난번에 하던 출근 연습이 있어요. 이어서 할까요?'); } else go('home');
          }}
        />
      )}

      {screen === 'resume' && resumeCp && (
        <main className="title-screen title-screen--card">
          {active && <img className="title-screen__who" src={avatarUrl(active.avatar, 'portrait')} alt="" draggable="false" />}
          <p className="title-screen__kicker">{active?.nickname}</p>
          <h1 className="title-screen__title">이어서 할까요?</h1>
          <p className="title-screen__body" style={{ marginBottom: '1.4em' }}>
            지난번에 {{ busRide: '버스 안', busStop: '정류장', walk: '동네 길' }[resumeCp.scene] ?? '연습 중간'}에서 멈췄어요.
          </p>
          <div style={{ display: 'flex', gap: '1.25em' }}>
            <BigButton variant="ghost" ariaLabel="처음부터 하기" onPress={() => { clearCheckpoint(active.id); setResumeCp(null); go('home'); }}>처음부터</BigButton>
            <BigButton
              ariaLabel="이어서 하기" reveal={cutHelp === 'resume'}
              onPress={() => {
                // 퇴근길 장면에서 멈췄는데 저장된 판이 출근길이면 집 가는 판으로 (OW8)
                const cpStep = resumeCp.practice?.scenes?.[resumeCp.sceneIndex];
                const q = resumeCp.practice?.ow?.quest;
                let cpRun = resumeCp.runSpec;
                if (cpStep?.params?.home && !cpRun?.trip && q) {
                  const [hh, mm] = q.startTime.split(':').map(Number);
                  cpRun = buildHomeRun(world, cpRun, { leaveMin: hh * 60 + mm + (q.workHours ?? 4) * 60 }) ?? cpRun;
                }
                setRun(cpRun);
                // 걸린 시간에는 쉬었던 시간(저장 후 다시 열기까지)을 넣지 않음
                // 오리엔테이션이면 그 장면의 코치를 처음부터 다시
                if (resumeCp.practice && world.stages.find((x) => x.id === resumeCp.practice.stageId)?.guided) setCoach(initCoach(coachScript[resumeCp.scene] ?? []));
                // 이어하기: 그 장면의 '지금 할 일'을 처음부터
                else if (resumeCp.practice) { const list = missionsOf(resumeCp.practice.scenes?.[resumeCp.sceneIndex], runCtx(cpRun, resumeCp.practice.scenes?.[resumeCp.sceneIndex], resumeCp.practice)); setMission(list ? { list, index: 0 } : null); }
                turnsRef.current = resumeCp.practice?.sceneTurns ?? [];
                if (resumeCp.practice) setPractice({ ...resumeCp.practice, sceneTurns: undefined, startedAt: Date.now() - Math.max(0, (resumeCp.savedAt ?? Date.now()) - resumeCp.practice.startedAt) });
                // 버스 안 장면에 들어가기 전에 나갔으면 저장된 시각이 없음 → 정류장에서 탄 시각
                const boarded = [...(resumeCp.practice?.summaries ?? [])].reverse().find((x) => x.scene === 'busStop')?.summary?.clock;
                setBoardClock(resumeCp.boardClock ?? boarded ?? cpRun?.plan?.busArrival ?? null);
                // 장면 중간이면 저장된 시각, 장면 처음이면 그 장면이 시작하는 시각
                const cpAt = resumeCp.practice ? sceneClock({ ...resumeCp.practice, index: resumeCp.sceneIndex }, cpRun) : null;
                setGameClock(resumeCp.sceneState ? resumeCp.clock ?? cpAt : cpAt ?? resumeCp.clock ?? null);
                setRestore(resumeCp.sceneState);
                setResumeCp(null);
                go(resumeCp.scene);
                setPaused(true); // 복원은 잠시 쉬기 화면에서 시작 (M3 검토)
              }}
            >
              이어서 하기
            </BigButton>
          </div>
        </main>
      )}

      {screen === 'home' && active && (
        <PracticeHome
          student={active}
          hintSignal={hintSignal}
          history={state.records.filter((r) => r.studentId === active?.id)}
          seed={homeSeed}
          studentChoice={choiceAllowed(active, state.device)}
          onStart={(a, companyId) => startPractice(a, companyId)}
          onSwitchStudent={() => { selectStudent(null); go('select'); speech.say('내 이름을 골라요.'); }}
          onCard={() => setCardOpen(true)}
          onOpenWorld={() => go('openWorld')}
          devButtons={DEV_MENU && (
            <div style={{ display: 'flex', gap: '1em', opacity: 0.8 }}>
              <BigButton size="sub" variant="ghost" ariaLabel="부품 확인으로" onPress={() => { go('cut'); speech.say('정류장에 도착했어요.'); }}>부품 확인</BigButton>
              <BigButton size="sub" variant="ghost" ariaLabel="동네 지도 보기" onPress={() => go('mapPreview')}>동네 지도</BigButton>
            </div>
          )}
        />
      )}

      {screen === 'openWorld' && active && (
        <OpenWorldHub
          key={active.id}
          student={active}
          hintSignal={hintSignal}
          ow={active.openWorld}
          quest={createDailyQuest({ studentId: active.id, ow: active.openWorld, companies: world.companies })}
          companies={world.companies}
          say={speech.say}
          startPlaceId={owAt}
          reduceMotion={Boolean(active.sensory.reduceMotion) || matchMedia('(prefers-reduced-motion: reduce)').matches}
          paused={frozen}
          onTry={(companyId) => { setHubNotice(null); setOwAt(companyId); setOwTry({ companyId, seed: `${newSeed()}:try` }); go('owTry'); }}
          onBack={() => { setHubNotice(null); setOwAt(null); go('home'); }}
          onDepart={(quest) => { setHubNotice(null); setOwAt(null); startOwDay(quest); }}
          onAcceptOffer={(id) => updateOpenWorld(active.id, (ow) => acceptOffer(ow, id))}
          onDeclineOffer={(id) => updateOpenWorld(active.id, (ow) => declineOffer(ow, id))}
          onChargeCard={(amount) => { const r = chargeCard(normalizeOpenWorld(active.openWorld), amount); if (r.ok) updateOpenWorld(active.id, () => r.ow); return r; }}
          onInterview={(offerId) => { setOwAt(active.openWorld.offers.find((x) => x.id === offerId)?.companyId ?? null); setOwInterview({ offerId, seed: `ow-${active.id}-d${active.openWorld.day}-iv-${offerId}` }); setHubNotice(null); go('owInterview'); }}
          initialNotice={hubNotice}
        />
      )}

      {screen === 'owTry' && owTry && active && (
        <OwTry student={active} company={world.companies.find((c) => c.id === owTry.companyId)} seed={owTry.seed} hintSignal={hintSignal}
          paused={frozen}
          onDone={(sm) => { logWork({ where: 'try', companyId: owTry.companyId, summary: sm, acc: workAccuracy(sm) }); setOwTry(null); setHubNotice('잘했어요! 다른 일도 해 볼 수 있어요.'); go('openWorld'); }}
          onQuit={(sm) => { if (sm) logWork({ where: 'try', companyId: owTry.companyId, summary: sm, done: false }); setOwTry(null); setHubNotice('마을로 돌아왔어요.'); go('openWorld'); }} />
      )}

      {screen === 'owInterview' && owInterview && active && (() => {
        const offer = active.openWorld.offers.find((x) => x.id === owInterview.offerId);
        if (!offer) return null;
        const company = world.companies.find((c) => c.id === offer.companyId);
        const backToHub = (notice) => { setHubNotice(notice); setOwInterview(null); go('openWorld'); };
        return (
          <OwInterview student={active} offer={offer} company={company} person={world.people.find((x) => x.id === company?.contactPersonId)}
            mode={interviewMode(active.level)} seed={owInterview.seed} say={speech.say} hintSignal={hintSignal} paused={frozen}
            onRecord={(r) => {
              updateOpenWorld(active.id, (ow) => recordInterview(ow, { companyId: offer.companyId, mode: r.mode, passed: r.passed, total: r.total }));
              logWork({ where: 'interview', companyId: offer.companyId, summary: r.work, acc: r.mode === 'oral' ? Math.round((r.total / ORAL_MAX) * 100) : r.total });
            }}
            onExit={(passed, opt) => {
              if (passed) {
                updateOpenWorld(active.id, (ow) => acceptOffer(ow, offer.id));
                backToHub(`${offer.transfer ? '이직 배지를 받았어요. ' : ''}축하해요! 이제 ${company?.name}에서 일해요. 내일부터 ${timeWords(offer.startTime)}까지 출근해요. 오늘의 출근 퀘스트를 확인해요.`);
              } else backToHub(opt?.cancelled ? null : '제안은 우편함에 그대로 있어요. 연습하고 다시 도전해요. 오늘의 출근 퀘스트를 확인해요.');
            }} />
        );
      })()}

      {screen === 'owResult' && owResult && active && (
        <OwDayResult {...owResult} avatar={active?.avatar} companies={world.companies} say={speech.say} hintSignal={hintSignal} onHub={() => { setOwResult(null); setRun(null); setHubNotice(null); go('openWorld'); }} />
      )}

      {screen === 'result' && lastResult && active && (
        <ResultScreen
          record={lastResult.record}
          reveal={cutHelp === 'result'}
          avatar={active.avatar}
          history={state.records.filter((r) => r.studentId === active?.id)}
          onAgain={() => startPractice(lastResult.assignment, null)}
          onHome={() => go('home')}
        />
      )}

      {screen === 'leaveHome' && run && active && (
        <LeaveHomeScene key={"scene-leave-" + (practice?.index ?? 0)} avatar={active.avatar} level={active.level} clock={gameClock ?? run.plan.leaveHome}
          paused={sceneStop} onCoachEvent={onCoachEvent} onFinish={(sm) => sceneDone(sm)} />
      )}

      {screen === 'busStop' && run && active && (
        <BusStopScene
          guided={guided}
          key={"scene-stop-" + (practice?.index ?? 0)}
          world={world}
          run={stopRun}
          boardStopId={relocation?.toStopId ?? null}
          overslept={Boolean(run.incidents?.includes('oversleep') && run.lateStartMin > 0 && !practice?.scenes?.some((x) => x.scene === 'walk' && x.params?.from !== 'alight'))} /* 걷기부터 하는 판은 걷기에서 이미 알려 줌 */
          level={active.level}
          timing={guided ? 'unlimited' : active.timing}
          paused={sceneStop}
          hold={turnHold}
          onCoachEvent={onCoachEvent}
          avatar={active.avatar}
          hintSignal={hintSignal}
          onClock={setGameClock}
          initialState={restore}
          onProgress={(st) => saveCheckpoint(active.id, { runSpec: run, scene: 'busStop', sceneIndex: practice?.index ?? 0, sceneState: st, clock: st.clock, practice: practice && { ...practice, sceneTurns: turnsRef.current } })}
          onFinish={(summary) => {
            setLastSummary({ busStop: summary });
            setBoardClock(summary.clock);
            setRestore(null);
            if (practice) sceneDone(summary); else go('busRide');
          }}
        />
      )}

      {screen === 'busRide' && run && active && boardClock !== null && (
        <BusRideScene
          key={"scene-ride-" + (practice?.index ?? 0)}
          world={world}
          run={run}
          boardStopId={relocation?.toStopId ?? null}
          level={active.level}
          // 처음 배우기: 버스는 저절로 달리고, 내릴 곳에서는 벨을 누를 때까지 기다려 줌(hold). 해봇이 말하는 동안에는 멈춤
          guided={guided}
          timing={guided ? 'normal' : active.timing}
          paused={sceneStop}
          hold={turnHold}
          onCoachEvent={onCoachEvent}
          avatar={active.avatar}
          boardClock={boardClock}
          startPlace={seatSeen?.place ?? null}
          startUnsafe={seatSeen?.unsafe ?? 0}
          sky={sky}
          hintSignal={hintSignal}
          onClock={setGameClock}
          initialState={restore}
          onProgress={(st) => saveCheckpoint(active.id, { runSpec: run, scene: 'busRide', sceneIndex: practice?.index ?? 1, sceneState: st, clock: st.clock, boardClock, practice: practice && { ...practice, sceneTurns: turnsRef.current } })}
          onFinish={(summary) => {
            setRestore(null);
            setGameClock(summary.clock);
            setLastSummary((x) => ({ ...x, busRide: summary }));
            if (practice) { sceneDone(summary); return; }
            clearCheckpoint(active.id); // 판이 끝나면 이어하기 삭제
            go('home');
            speech.say(summary.status === 'arrived' ? '버스에서 잘 내렸어요.' : '다음에는 전광판의 이번 정류장을 잘 봐요.');
          }}
        />
      )}

      {screen === 'walk' && run && active && (
        <WalkScene
          key={"scene-walk-" + (practice?.index ?? 0)}
          map={walkMap}
          companyGoal={walkToCompany ? { id: runCompany.id, name: runCompany.name, job: runCompany.job } : null}
          chooseSide={Boolean(sceneStep?.params?.chooseSide)}
          quietStart={guided}
          stops={world.stops}
          support={supportLevels[active.level]}
          startClock={sceneClock(practice, run) ?? run.plan.leaveHome}
          startNote={walkToCompany ? null
            : run.alarmShift > 0 ? `알람이 늦어서 ${run.alarmShift}분 늦게 나왔어요.`
              : run.alarmShift < 0 ? `알람이 일러서 ${-run.alarmShift}분 일찍 나왔어요.`
                : run.lateStartMin > 0 ? `늦잠을 자서 ${run.lateStartMin}분 늦게 나왔어요.` : null}
          paused={sceneStop}
          onCoachEvent={onCoachEvent}
          characterImg={avatarUrl(active.avatar, 'portrait')}
          avatar={active.avatar}
          hintSignal={hintSignal}
          targetStopId={relocation && walkMap.id === haessalDongRelocated.id ? relocation.toStopId : world.companies.find((c) => c.id === run.companyId).boardStopId}
          usualStopId={relocation && walkMap.id === haessalDongRelocated.id ? relocation.fromStopId : null}
          signalMode={DEV_SIGNAL ?? signalModeFor(stageOfRun?.street?.level)}
          traffic={Boolean(sceneStep?.params?.vehicles)}
          blockedEdgeId={blockedEdgeFor(run, walkMap)}
          sky={sky}
          seed={`${run.seed}:walk${practice?.index ?? 0}`}
          onClock={setGameClock}
          onFinish={(summary) => {
            setLastSummary({ walk: summary });
            setGameClock(summary.clock);
            if (practice) sceneDone(summary); else go('busStop');
          }}
        />
      )}

      {screen === 'homeSide' && run?.trip && active && (
        <OwHomeSide key={`scene-homeside-${practice?.index ?? 0}`} world={world} run={run} level={active.level} say={speech.say} hintSignal={hintSignal}
          onFinish={(sm) => sceneDone(sm)} />
      )}

      {screen === 'mapPreview' && (
        <MapView
          map={haessalDong}
          stops={world.stops}
          character={{ x: 1000, y: 250 }}
          characterImg={avatarUrl(active?.avatar, 'portrait')}
          targetNodeId="stopA"
          signalState={{ 'sig-main': { phase: 'red' }, 'sig-side-n': { phase: 'green' }, 'sig-side-s': { phase: 'flash' }, 'sig-west': { phase: 'red' } }}
        />
      )}

      {/* E1 전날 준비 장면 (M7) */}
      {screen === 'card' && run && active && sceneStep?.params?.timePlan === 'B' && (
        <CardBScene onSceneState={onSceneState} key={`scene-cardb-${practice?.index ?? 0}`} plan={run.plan} routine={active.routine} company={runCompany} level={active.level} seed={`${run.seed}:card`} hintSignal={hintSignal} onFinish={(sm) => sceneDone(sm)} />
      )}
      {screen === 'card' && run && active && sceneStep?.params?.timePlan === 'C' && (
        <CardCScene onSceneState={onSceneState} key={`scene-cardc-${practice?.index ?? 0}`} plan={run.plan} routine={active.routine} company={runCompany} level={active.level} seed={`${run.seed}:card`} hintSignal={hintSignal} onFinish={(sm) => sceneDone(sm)} />
      )}
      {screen === 'card' && run && active && !['B', 'C'].includes(sceneStep?.params?.timePlan) && (
        <CardScene onSceneState={onSceneState} key={`scene-card-${practice?.index ?? 0}`} plan={run.plan} routine={active.routine} company={runCompany} level={active.level} seed={`${run.seed}:card`} hintSignal={hintSignal} onFinish={(sm) => sceneDone(sm)} />
      )}
      {screen === 'alarm' && run && active && (
        <AlarmScene onSceneState={onSceneState} key={`scene-alarm-${practice?.index ?? 0}`} plan={run.plan} level={active.level} seed={`${run.seed}:alarm`} hintSignal={hintSignal}
          correctWake={[...(practice?.summaries ?? [])].reverse().find((x) => x.scene === 'card')?.summary?.correctWake ?? run.plan.wakeUp}
          owQuest={practice?.ow?.quest ?? null}
          onFinish={(sm) => sceneDone(sm)} />
      )}
      {screen === 'bag' && run && active && (
        <BagScene onSceneState={onSceneState} key={`scene-bag-${practice?.index ?? 0}`} items={world.items} company={withCompanyItems(runCompany)} weather={world.weather.find((w) => w.id === run.weatherId)} level={active.level} seed={`${run.seed}:bag`} hintSignal={hintSignal} onFinish={(sm) => sceneDone(sm)} />
      )}

      {/* E2 아침 준비 장면 (M7) */}
      {screen === 'morning' && run && active && (
        <MorningScene onSceneState={onSceneState} key={`scene-morning-${practice?.index ?? 0}`} plan={run.plan} routine={active.routine} company={runCompany} level={active.level}
          overslept={run.incidents?.includes('oversleep')} seed={`${run.seed}:morning`} hintSignal={hintSignal} onFinish={(sm) => sceneDone(sm)} />
      )}
      {screen === 'weatherApp' && run && active && (
        <WeatherAppScene onSceneState={onSceneState} key={`scene-weather-${practice?.index ?? 0}`} weather={world.weather.find((w) => w.id === run.weatherId)} items={world.items} level={active.level} seed={`${run.seed}:weather`} hintSignal={hintSignal} onFinish={(sm) => sceneDone(sm)} />
      )}
      {screen === 'entryItems' && run && active && (
        <EntryItemsScene onSceneState={onSceneState} key={`scene-entry-${practice?.index ?? 0}`} company={withCompanyItems(runCompany)}
          bagItems={[...(practice?.summaries ?? [])].reverse().find((x) => x.scene === 'bag')?.summary?.packedItems ?? null} /* 앞에서 챙긴 가방을 이어서 (학생 검토 2026-12-09) */ weather={world.weather.find((w) => w.id === run.weatherId)} items={world.items} level={active.level} seed={`${run.seed}:entry`} hintSignal={hintSignal} onFinish={(sm) => sceneDone(sm)} />
      )}

      {/* E8 회사에 연락하기 (M8) */}
      {screen === 'contact' && run && active && (
        <ContactScene stop={stopSeen} sky={sky} boardStop={world.stops.find((x) => x.id === (relocation?.toStopId ?? runCompany?.boardStopId))} paused={sceneStop} onSceneState={onSceneState} key={`scene-contact-${practice?.index ?? 0}`} company={runCompany} person={world.people.find((x) => x.id === runCompany?.contactPersonId)}
          incidents={run.incidents} walkLateMin={run.walkLateMin ?? 0} level={active.level} seed={`${run.seed}:contact`}
          clockLate={stopSeen ? lateAtWork(world, run, stopSeen.clock, relocation?.toStopId) : morningSeen ? morningSeen.leavingLateMin ?? 0 : null} hintSignal={hintSignal} onFinish={(sm) => sceneDone(sm)} />
      )}

      {/* E7 출근해서 일하기 (M8) */}
      {screen === 'clockIn' && run && active && (
        <ClockInScene onSceneState={onSceneState} key={`scene-clockin-${practice?.index ?? 0}`} company={withCompanyItems(runCompany)} person={world.people.find((x) => x.id === runCompany?.contactPersonId)}
          items={world.items} level={active.level} seed={`${run.seed}:clockIn`} missingItem={!!sceneStep?.params?.missingItem}
          packedItemIds={[...new Set([...(runCompany?.requiredItems ?? []), ...(runCompany?.extraItems ?? []), ...world.items.filter((x) => x.distractor).slice((practice?.index ?? 0) % 3, ((practice?.index ?? 0) % 3) + 2).map((x) => x.id)])]}
          hintSignal={hintSignal} onFinish={(sm) => sceneDone(sm)} />
      )}
      {screen === 'work' && run && active && (
        <WorkScene onSceneState={onSceneState} key={`scene-work-${practice?.index ?? 0}`}
          company={sceneStep?.params?.training ? world.companies.find((c) => c.id === practice?.ow?.quest?.trainingCompanyId) ?? runCompany : runCompany} level={active.level} seed={`${run.seed}:work`} rounds={sceneStep?.params?.rounds} hintSignal={hintSignal} paused={frozen} onFinish={(sm) => sceneDone(sm)} />
      )}
      {screen === 'clockOut' && run && active && (
        <ClockOutScene onSceneState={onSceneState} key={`scene-clockout-${practice?.index ?? 0}`} company={runCompany} person={world.people.find((x) => x.id === runCompany?.contactPersonId)} level={active.level} seed={`${run.seed}:clockOut`} errorless={Boolean(sceneStep?.params?.errorless)} hintSignal={hintSignal} onFinish={(sm) => sceneDone(sm)} />
      )}

      {screen === 'roundCut' && roundCut && (
        <CutScene
          bg="/images/scenes/v4/stop-empty.webp"
          bgPosition="8% 60%"
          character={avatarUrl(active?.avatar, 'work')}
          title={`${timesText(roundCut.done)} 했어요!`}
          actionLabel="한 번 더" reveal={cutHelp === roundCut}
          onAction={() => enterScene(roundCut.p, roundCut.r)}
        >
          <ol className="cut__rounds" aria-label={`${roundCut.total}번 중 ${roundCut.done}번을 마쳤어요`}>
            {Array.from({ length: roundCut.total }, (_, i) => <li key={i} className={i < roundCut.done ? 'is-done' : i === roundCut.done ? 'is-now' : ''}>{i < roundCut.done ? '✓' : i + 1}</li>)}
          </ol>
        </CutScene>
      )}

      {screen === 'brief' && brief && active && (() => {
        const { p, r } = brief;
        const step = p.scenes[p.index];
        const ctx = runCtx(r, step, p);
        const b = briefOf(step, ctx);
        // 걷기: 화면 가득한 그림 = 곧 걸을 실제 지도 (나 = 내 얼굴, 갈 곳 = 주황 점선). 길 건너편 고르기는 정답 정류장을 미리 보여 주지 않음
        let map = null;
        if (b.mapPreview && step.scene === 'walk') {
          const toCo = step.params?.from === 'alight';
          const at = (id) => walkMap.nodes.find((n) => n.id === id);
          const me = at(toCo ? walkMap.places.start : walkMap.places.home);
          const goalId = toCo ? walkMap.places.company
            : relocation && walkMap.id === haessalDongRelocated.id ? (walkMap.nodes.find((n) => n.notice)?.id ?? null) // 정류장 임시 이동: 걷기도 늘 가던 정류장(안내문)부터
              : walkMap.places.stops[world.companies.find((c) => c.id === r.companyId)?.boardStopId];
          map = (
            <div className="brief__map" aria-label="걸어갈 지도">
              <MapView map={walkMap} stops={world.stops} character={me} characterImg={avatarUrl(active.avatar, 'portrait')}
                targetNodeId={step.params?.chooseSide ? null : goalId} view={briefMapView(me, at(goalId) ?? me)} />
              <WeatherFall id={sky} />
            </div>
          );
        }
        return (
          <BriefScene
            key={`brief-${p.index}`}
            map={map}
            sky={sky}
            brief={b}
            steps={(missionsOf(step, ctx) ?? []).map((m) => ({ ...m, pic: ownPic(m.pic, r.companyId, practice?.ow?.quest?.trainingCompanyId ?? r.companyId) }))}
            avatar={active.avatar}
            say={(text) => speech.say(text, { force: true })}
            onStart={() => enterScene(p, r)} reveal={cutHelp === brief}
          />
        );
      })()}

      {screen === 'cut' && (        <CutScene
          bg="/images/scenes/v4/stop-empty.webp"
          bgPosition="8% 60%"
          character={avatarUrl(active?.avatar, 'work')}
          title="정류장에 도착했어요"
          body="다음 화면에서 눌러야 할 곳만 밝게 보여 줄게요."
          actionLabel="다음"
          onAction={() => { go('spot'); speech.say('밝게 보이는 버튼을 눌러 보세요.'); }}
        />
      )}

      {screen === 'spot' && (
        <>
          <main className="title-screen">
            <p className="title-screen__kicker">M2 부품 확인 · 스포트라이트 + M3 장면 타이머</p>
            <DwellDemo
              timing={active?.timing ?? 'normal'}
              paused={paused || cardOpen || gateOpen || settingsOpen}
              onDone={() => { go('home'); speech.say('버스가 떠났어요. 다음 버스를 기다려요.'); }}
            />
            <div style={{ display: 'flex', gap: '1.25em', marginTop: '1em' }}>
              <BigButton variant="ghost" ariaLabel="보내요" onPress={() => speech.say('지금은 밝은 버튼만 누를 수 있어요.', { force: true })}>✋ 보내요</BigButton>
              <BigButton ariaLabel="타요" data-spot="board" onPress={() => { go('home'); speech.say('잘했어요.'); }}>🚌 타요</BigButton>
            </div>
          </main>
          <Spotlight
            target='[data-spot="board"]'
            message="이 버튼을 눌러 버스를 타요."
            onOutsidePress={() => speech.say('밝게 보이는 버튼을 눌러 보세요.', { force: true })}
          />
        </>
      )}

      <Modal open={cardOpen} label={run?.trip ? '집에 가는 카드' : '나의 출근 카드'} width="88%" onClose={() => setCardOpen(false)}>
        <MyCard plan={run?.trip ? run.plan : plan} company={cardCompany} trip={run?.trip ?? null} stopName={stopName} say={(t, o) => speech.say(t, o)} />
      </Modal>

      {!guided && practice && QUEST_SCREENS.includes(screen) && (() => {
        const strip = briefStrip(practice.scenes, practice.index);
        const own = (x) => ({ ...x, pic: ownPic(x.pic, runCompany?.id, practice.ow?.quest?.trainingCompanyId ?? runCompany?.id) }); // 회사 건물과 일은 그 회사 그림으로
        return <QuestTimeline strip={strip.map(own)} goal={own(goalOf(strip, Boolean(run?.trip)))} missions={screen === 'brief' ? [] : (mission?.list ?? []).map(own)} index={mission?.index ?? 0} onSay={(t) => speech.say(t, { force: true })} />;
      })()}
      {guided && coachStep && GUIDE_SCREENS.includes(screen) && !paused && (
        <CoachGuide step={coachStep} phase={guide.phase} message={coachMsg} target={stepTarget(coachStep, active?.level)} cards={stepCards(coachStep, active?.level)}
          onSkip={guide.skip} onEvent={onCoachEvent} reduceMotion={Boolean(active?.sensory.reduceMotion)} />
      )}
      {guided && GUIDE_SCREENS.includes(screen) && <Praise {...cheer} />}

      {!(guided && guide.talking) && <Subtitle text={speech.subtitle} speaking={speech.speaking} />}

      <PauseOverlay
        open={paused}
        onResume={() => { guardInput(400); setPaused(false); }}
        onSwitchStudent={() => { dropRun(); selectStudent(null); go('select'); speech.say('내 이름을 골라요.'); }}
        onTeacher={() => { setPaused(false); setGateOpen(true); }}
      />
      {gateOpen && (
        <TeacherGate
          onUnlock={() => { guardInput(400); setGateOpen(false); setSettingsOpen(true); }}
          onCancel={() => { guardInput(400); setGateOpen(false); }}
        />
      )}
      {settingsOpen && <Settings onBusy={onSettingsBusy} onClose={() => { guardInput(400); setSettingsOpen(false); }} />}
      </PausedContext.Provider>
    </Stage>
  );
}
