import { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react';
import { world } from './data/index.js';
import { supportLevels, speechRateOf } from './data/supportLevels.js';
import { IMPLEMENTED_SCENES } from './data/practice.js';
import { goalOf, briefOf, briefStrip, ownPic } from './data/briefing.js';
import { missionsOf, missionAdvance, missionAdvanceState, missionAgain, unsureOf } from './data/missions.js';
import { coachOf } from './data/orientationCoach.js';
import { OW_STAGE, JOB_TYPES } from './data/openWorld.js';
import { WALK_MAPS } from './data/world/maps/ids.js';
import { cardTimes } from './engine/cardTimes.js';
import { initCoach, currentStep, coachEvent, coachNames, stepMessage, stepTarget, ladderDelay, coachEscalate } from './engine/coach.js';
import { tryPlanCommute } from './engine/commutePlan.js';
import { sceneClock, afterWalk, lateAtWork } from './engine/dayClock.js';
import { homeTripOf, buildHomeRun, tripCompany, evaluateHomeTrip } from './engine/homeTrip.js';
import { lateFromIncidents } from './engine/lateWhy.js';
import { owDayScenes, evaluateDay, applyDayResult, recordWork } from './engine/openWorld.js';
import { resolvePractice, runnableSequence } from './engine/practice.js';
import { newSeed } from './engine/random.js';
import { loadCheckpoint, routineTotal, choiceAllowed } from './engine/records.js';
import { buildRun, dataVersionOf } from './engine/runBuilder.js';
import { workAccuracy } from './engine/workLog.js';
import { AppStateProvider, useAppState } from './storage/useAppState.jsx';
import { PlayScene, WorldScreens, Settings, scoreRun } from './parts.js';
import StudentSelect from './scenes/StudentSelect.jsx';
import ResumeScreen from './scenes/ResumeScreen.jsx';
import StartScreen from './scenes/start/StartScreen.jsx';
import PracticeHome from './scenes/home/PracticeHome.jsx';
import ResultScreen from './scenes/result/ResultScreen.jsx';
import TeacherGate from './teacher/TeacherGate.jsx';
import Stage from './ui/Stage.jsx';
import Hud from './ui/Hud.jsx';
import PauseOverlay from './ui/PauseOverlay.jsx';
import Subtitle from './ui/Subtitle.jsx';
import Modal from './ui/Modal.jsx';
import CutScene from './ui/CutScene.jsx';
import CoachGuide, { Praise } from './ui/CoachGuide.jsx';
import QuestTimeline from './ui/QuestTimeline.jsx';
import MyCard from './ui/MyCard.jsx';
import TownBackdrop from './ui/TownBackdrop.jsx';
import { SpeechProvider, useSpeech } from './ui/useSpeech.jsx';
import { sfx } from './ui/sfx.js';
import { useGuide } from './ui/useGuide.js';
import { useIdleClose } from './ui/useIdleClose.js';
import { usePageHidden } from './ui/usePageHidden.js';
import { PausedContext } from './ui/pausedContext.js';
import { guardInput } from './ui/inputGuard.js';
import { preload } from './ui/preload.js';
import { onPaint, paintVersion } from './ui/avatarPaint.js';
import { avatarUrl } from './ui/avatarArt.js'; // 학생이 꾸민 캐릭터 (2026-12-11)

// 화면 묶음
const ROOMS = ['card', 'alarm', 'bag', 'morning', 'weatherApp', 'entryItems', 'contact', 'clockIn', 'work', 'clockOut', 'homeSide'];
const GUIDE_SCREENS = ['leaveHome', 'walk', 'busStop', 'busRide'];                  // 처음 배우기에서 해봇이 나오는 장면
const SCENES = [...GUIDE_SCREENS, ...ROOMS];                                        // 연습·출근 장면 (그리는 곳: scenes/PlayScene.jsx)
const QUEST_SCREENS = ['brief', 'walk', 'busStop', 'busRide', ...ROOMS];            // 왼쪽에 할 일 타임라인을 보여 줄 장면 (시작 그림에서는 전체 줄만)
const WORLD_SCREENS = ['openWorld', 'owTry', 'owInterview', 'owResult'];            // 오픈월드 (그리는 곳: scenes/openWorld/WorldScreens.jsx)

// 정류장 임시 이동 사건이 이 판의 타는 정류장을 옮기는가 (M8) → { fromStopId, toStopId, notice } | null
function relocationOf(run, company) {
  if (!run?.incidents?.length || !company) return null;
  for (const id of run.incidents) {
    const fx = world.incidents.find((x) => x.id === id)?.effects?.find((f) => f.type === 'relocateStop');
    if (fx && fx.stopId === company.boardStopId) return { fromStopId: fx.stopId, toStopId: fx.toStopId, notice: fx.notice };
  }
  return null;
}
/** 처음 배우기: 이 판·이 장면의 해봇 대본 */
const coachFor = (r, scene) => initCoach(coachOf(coachNames(world, r))[scene] ?? []);
/** 'H:MM' → 분 */
const minutesOf = (text) => { const [h, m] = text.split(':').map(Number); return h * 60 + m; };

// v3 뼈대: 화면 전환은 라우터 없이 상태로 한다 (ARCHITECTURE.md).
// 여기서는 무엇을 언제 보여 줄지만 정하고, 장면을 그리는 일은 PlayScene·WorldScreens가 함.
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

const timesText = (n) => `${['한', '두', '세', '네'][n - 1] ?? n} 번`; // 라운드 카드: 몇 번 했는지

function Shell() {
  const speech = useSpeech();
  const { state, active, saveCheckpoint, clearCheckpoint, selectStudent, finishRun, updateOpenWorld, dataEpoch } = useAppState();
  const [screen, setScreen] = useState('start');
  const [paused, setPaused] = useState(false);
  const [cardOpen, setCardOpen] = useState(false);
  const [cardRead, setCardRead] = useState(false); // 처음 배우기: 카드를 다 읽어 줬나 → '확인했어요'가 반짝
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [gateOpen, setGateOpen] = useState(false);
  const [run, setRun] = useState(null);
  const [gameClock, setGameClock] = useState(null);
  const [hintSignal, setHintSignal] = useState(0);
  const [boardClock, setBoardClock] = useState(null);
  const [restore, setRestore] = useState(null);
  const [resumeCp, setResumeCp] = useState(null);
  // 연습 실행기: { stageId, companyId, seed, scenes[], index, summaries[], skipped[], isFullSequence, startedAt }
  const [practice, setPractice] = useState(null);
  const [homeSeed, setHomeSeed] = useState(() => newSeed()); // 학생 홈에서 보여 준 회사 = 실제로 시작할 회사
  const [lastResult, setLastResult] = useState(null);
  const [owResult, setOwResult] = useState(null); // 오픈월드 하루 정산 (OW3)
  const [coach, setCoach] = useState(null); // 오리엔테이션 코치 (장면마다 새로)
  const [roundCut, setRoundCut] = useState(null); // 라운드 전환 카드
  const [cutHelp, setCutHelp] = useState(null); // 단추가 하나뿐인 화면(장면 안내·한 번 더)에서 힌트를 누름 → 그 단추가 반짝
  const [brief, setBrief] = useState(null); // 장면 시작 전 안내 카드 { p, r }
  const [mission, setMission] = useState(null); // '지금 할 일' 목록 { list, index } — 걷기·정류장·버스 안
  const inScene = SCENES.includes(screen) && run;

  const go = (next) => { guardInput(400); setCutHelp(null); if (SCENES.includes(next) || next === 'brief' || next === 'result') sfx.play('whoosh'); setScreen(next); };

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
  // 효과음: 처음 누를 때 켜고(브라우저 규칙), 단추를 누를 때마다 톡. 선생님 설정 화면에서는 나지 않음
  useEffect(() => {
    const press = (e) => {
      sfx.unlock(); const b = e.target.closest?.('button, [role="button"]');
      if (b && !b.disabled && b.getAttribute('aria-disabled') !== 'true' && !b.closest('.settings, .gate')) sfx.play('tap');
    };
    const key = (e) => { if (e.key === 'Enter' || e.key === ' ') press(e); };
    window.addEventListener('pointerdown', press, true); window.addEventListener('keydown', key, true);
    return () => { window.removeEventListener('pointerdown', press, true); window.removeEventListener('keydown', key, true); };
  }, []);
  const sfxVolume = (active?.sensory.sfxVolume ?? .7) * (state?.device.maxVolume ?? 1);
  useEffect(() => { sfx.set({ volume: sfxVolume, duck: speech.speaking, hold: paused || settingsOpen }); }, [sfxVolume, speech.speaking, paused, settingsOpen]);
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
    const again = (s.wrongAttempts ?? 0) > (s0.wrongAttempts ?? 0); // 방금 '다시 해 봐요'를 들음 → 그 할 일로 되돌아감
    const index = again ? missionAgain(m.list, m.index, s) : missionAdvanceState(m.list, m.index, s, s0);
    const unsure = unsureOf(m.list, s);
    return !again && m.s0 && index === m.index && String(unsure) === String(m.unsure) ? m : { ...m, s0: again ? s : s0, index, unsure };
  }), []);
  // 판 정보 → 안내 카드·할 일 목록에 쓰는 이름들
  // 오픈월드 취업센터 훈련: 할 일·안내 카드에 '배우는 일' 이름 (센터의 '직무 훈련' 대신)
  const runCtx = (r, step = null, p = null) => {
    const trainCo = step?.params?.training ? world.companies.find((x) => x.id === p?.ow?.quest?.trainingCompanyId) : null;
    const co = trainCo ? { ...trainCo, job: JOB_TYPES[step.params.training]?.name ?? trainCo.job } : tripCompany(world, r); // 퇴근길이면 집 가는 길 (OW8)
    return {
      plan: r?.plan, company: co, level: active?.level, weather: world.weather.find((x) => x.id === r?.weatherId),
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
    if (screen === 'home') preload('images/scenes/v4/room-evening.webp', 'images/scenes/v4/room-wake.webp', 'images/scenes/v4/stop-home.webp', 'images/scenes/v4/home-hall.webp', 'images/scenes/v4/home-door.webp', 'images/scenes/v4/bus-aisle.webp', 'images/scenes/v4/office.webp', 'town/haessal-dong.webp');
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

  const runCompany = run ? world.companies.find((c) => c.id === run.companyId) : null;
  const relocation = relocationOf(run, runCompany);

  // ── 연습 실행기 ──
  const stageOfRun = run ? (run.stageId === OW_STAGE.id ? OW_STAGE : world.stages.find((s) => s.id === run.stageId)) : null;
  const sceneStep = practice ? practice.scenes[practice.index] : null;
  const stopSeen = practice?.summaries?.find((x) => x.scene === 'busStop' && (x.round ?? 1) === (sceneStep?.round ?? 1))?.summary ?? null; // 이번 판 정류장에서 겪은 일
  // 지금 바깥 날씨 (그림에만 씀): 그날 날씨. 정류장에서 갑자기 온 비는 버스에서 내릴 때까지 옴. 처음 배우기는 늘 맑음
  const sky = guided || !run ? null : stopSeen?.rain && ['contact', 'busRide'].includes(sceneStep?.scene) ? 'rain' : run.weatherId ?? null;
  /** 퇴근 시각 = 출근 시간 + 하루 근무 */
  const homeLeave = (quest) => minutesOf(quest.startTime) + (quest.workHours ?? 4) * 60;
  function enterScene(p, r0) {
    const step = p.scenes[p.index];
    if (!step) { setCoach(null); finishPractice(p); return; }
    // 새 라운드: 새 시드로 판을 다시 만듦 (출근 시간·버스 순서가 바뀜 — 외우기 방지)
    let r = r0;
    // 퇴근길 버스 (OW8): 첫 퇴근길 장면에서 집 가는 판으로 바꿈 (퇴근 시각 = 출근 시간 + 하루 근무)
    if (step.params?.home && !r?.trip && p.ow) {
      const q = p.ow.quest;
      const hr = buildHomeRun(world, r, { leaveMin: homeLeave(q) });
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
      go('roundCut'); sfx.play('star'); speech.say(`${timesText(step.round - 1)} 했어요. 한 번 더 해요.`);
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
    setCoach(st?.guided ? coachFor(r, step.scene) : null);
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
  }
  // ── 오픈월드 하루 (OW3): 퀘스트 → 연습 실행기로 집 준비·출근·훈련/근무 → 정산 (연습 기록에는 넣지 않음) ──
  function startOwDay(quest) {
    const company = world.companies.find((c) => c.id === quest.companyId);
    const alightWalk = WALK_MAPS.includes(world.stops.find((s) => s.id === company?.alightStopId)?.map?.mapId); // 내린 곳 동네 지도가 있나
    let r;
    try { r = buildRun(world, { stageId: OW_STAGE.id, stage: OW_STAGE, student: active, seed: quest.seed, companyId: quest.companyId, startTimeText: quest.startTime }); } catch (e) { cannotStart(e); return; }
    const p = {
      stageId: OW_STAGE.id, targetId: 'OW', level: 1, companyId: quest.companyId, seed: quest.seed, assignedCompanyId: quest.companyId,
      cbm: false, index: 0, summaries: [], rounds: 1, scenes: owDayScenes(quest, { alightWalk, homeTrip: quest.kind === 'work' ? homeTripOf(world, quest.companyId) : null }),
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
  /** 장면이 끝남: 흐른 시각을 옮겨 적고 다음으로 */
  function finishScene(summary) {
    if (screen === 'busStop') setBoardClock(summary.clock);
    if (['busRide', 'walk'].includes(screen)) setGameClock(summary.clock);
    setRestore(null);
    sceneDone(summary);
  }
  /** 정류장·버스 안의 안전한 지점마다 저장 (이어하기) */
  const saveProgress = (st) => saveCheckpoint(active.id, {
    runSpec: run, scene: screen, sceneIndex: practice.index, sceneState: st, clock: st.clock, ...(screen === 'busRide' ? { boardClock } : {}),
    practice: { ...practice, sceneTurns: turnsRef.current },
  });
  /** 이어서 하기 */
  function resume(cp) {
    const p = cp.practice;
    const step = p?.scenes?.[cp.sceneIndex];
    const q = p?.ow?.quest;
    // 퇴근길 장면에서 멈췄는데 저장된 판이 출근길이면 집 가는 판으로 (OW8)
    const cpRun = step?.params?.home && !cp.runSpec?.trip && q ? buildHomeRun(world, cp.runSpec, { leaveMin: homeLeave(q) }) ?? cp.runSpec : cp.runSpec;
    setRun(cpRun);
    if (p) {
      // 오리엔테이션이면 그 장면의 코치를, 아니면 '지금 할 일'을 처음부터 다시
      if (world.stages.find((x) => x.id === p.stageId)?.guided) setCoach(coachFor(cpRun, cp.scene));
      else { const list = missionsOf(step, runCtx(cpRun, step, p)); setMission(list ? { list, index: 0 } : null); }
      // 걸린 시간에는 쉬었던 시간(저장 후 다시 열기까지)을 넣지 않음
      setPractice({ ...p, sceneTurns: undefined, startedAt: Date.now() - Math.max(0, (cp.savedAt ?? Date.now()) - p.startedAt) });
    }
    turnsRef.current = p?.sceneTurns ?? [];
    // 버스 안 장면에 들어가기 전에 나갔으면 저장된 시각이 없음 → 정류장에서 탄 시각
    const boarded = [...(p?.summaries ?? [])].reverse().find((x) => x.scene === 'busStop')?.summary?.clock;
    setBoardClock(cp.boardClock ?? boarded ?? cpRun?.plan?.busArrival ?? null);
    // 장면 중간이면 저장된 시각, 장면 처음이면 그 장면이 시작하는 시각
    const at = p ? sceneClock({ ...p, index: cp.sceneIndex }, cpRun) : null;
    setGameClock(cp.sceneState ? cp.clock ?? at : at ?? cp.clock ?? null);
    setRestore(cp.sceneState);
    setResumeCp(null);
    go(cp.scene);
    setPaused(true); // 복원은 잠시 쉬기 화면에서 시작 (M3 검토)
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
    finishRun(record); // 오늘 연습을 끝냈으면 홈에는 다음 연습이 나옴
    // 한 번 더: 방금 한 연습을, 선생님이 정한 회사 그대로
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
    return tryPlanCommute(world, { companyId: homeCompanyId, startTime: minutesOf(c.startTimes[0]), routineMinutes: routineTotal(active.routine) });
  }, [active, homeCompanyId, state?.custom]);
  const plan = run && practice ? run.plan : planResult?.ok ? planResult.plan : null;
  const cardCompany = world.companies.find((c) => c.id === (run && practice ? run.companyId : homeCompanyId));
  const stopName = (id) => world.stops.find((s) => s.id === id)?.name ?? '';

  // 처음 배우기의 내 카드: 세 칸만 크게 보여 주고, 확인하러 열었을 때는 읽어 줌 (홈 = 세 칸 모두, 정류장 = 내 버스 번호)
  const lessonCard = guided || (screen === 'home' && active?.assignment.targetId === 'ORI');
  const readCells = !lessonCard ? null : screen === 'home' ? ['bus', 'off', 'company'] : coachStep?.id === 'stop-1' ? ['bus'] : null;
  const openCard = () => { setCardRead(false); setCardOpen(true); };
  const closeCard = () => { setCardOpen(false); if (inScene) onCoachEvent('card:close'); };

  const inGame = !['start', 'select'].includes(screen);
  const showPlan = plan && screen !== 'result' && !WORLD_SCREENS.includes(screen) && !(practice?.ow && screen === 'brief'); // 상단 시계에 계획한 시각을 보여 줄 때
  // 안내 카드·라운드 카드의 시계 = 곧 시작할 장면의 시각 (카드 7:30 → 걷기 8:20으로 갑자기 바뀌지 않게, 3자 검토 2026-12-10)
  const soon = screen === 'brief' ? brief : screen === 'roundCut' ? roundCut : null;
  const soonScene = soon?.p.scenes[soon.p.index]?.scene;
  const briefClock = soon?.r && !practice?.ow ? sceneClock(soon.p, soon.r) : null;
  // 집 밖 장면만 연습할 때는 집에서 일어난 시각을, 전날 저녁에는 내일 일어날 시각을 '지금'으로 보여 주지 않음 (밤인데 '지금 7:30'이던 것, 사람 눈 QA 2026-12-25)
  const awayBrief = ['card', 'alarm', 'bag', 'contact', 'clockIn', 'work', 'clockOut', 'homeSide'].includes(soonScene);
  const afterWork = Boolean(run?.trip) || ['clockOut', 'homeSide'].includes(soonScene ?? screen); // 일이 끝난 뒤에는 '출근 9:00'을 보여 주지 않음

  const inGameRef = useRef(inGame);
  inGameRef.current = inGame;
  const settingsBusy = useRef(false); // 설정 화면이 알려 줌: 확인 창·편집 화면이 열려 있음
  const onSettingsBusy = useCallback((busy) => { settingsBusy.current = busy; }, []);
  useIdleClose(settingsOpen, settingsBusy, () => {
    setSettingsOpen(false);
    if (inGameRef.current) setPaused(true); // 장면 중이었으면 쉬기 화면으로 (시계가 혼자 흐르지 않게)
  });

  // 하던 판을 모두 내려놓음 (이어하기 저장은 남음)
  const dropRun = () => {
    turnsRef.current = [];
    setPractice(null); setRun(null); setCoach(null); setMission(null); setBrief(null); setRoundCut(null);
    setRestore(null); setResumeCp(null); setLastResult(null); setOwResult(null);
    setCardOpen(false); setPaused(false); setBoardClock(null); setGameClock(null);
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
          clock={briefClock ?? (inScene ? gameClock : showPlan && !awayBrief ? cardTimes(plan).wake : null)}
          startTime={inScene ? run.plan.wakeUp : showPlan ? plan.wakeUp : null}
          targetTime={afterWork ? null : inScene ? run.startTime : showPlan ? plan.startTime : null}
          timing={active?.timing}
          arrived={['clockIn', 'work'].includes(soonScene ?? screen)}
          speaking={speech.speaking}
          onRepeat={speech.repeat}
          onHint={() => (guided && GUIDE_SCREENS.includes(screen) ? (guide.phase === 'turn' && coachStep?.ladder ? setCoach((c) => (c ? coachEscalate(c) : c)) : speech.repeat()) : inScene || ['home', 'openWorld', 'owInterview', 'owTry', 'owResult'].includes(screen) ? setHintSignal((n) => n + 1) : soon ? (setCutHelp(soon), speech.say(`'${screen === 'brief' ? '시작하기' : '한 번 더'}'를 눌러요.`, { force: true })) 
            : ['resume', 'result'].includes(screen) ? (setCutHelp(screen), speech.say(`'${screen === 'resume' ? '이어서 하기' : '홈으로'}'를 눌러요.`, { force: true })) : speech.say('지금은 힌트가 없어요.', { force: true }))}
          onCard={openCard}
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
        <ResumeScreen student={active} scene={resumeCp.scene} reveal={cutHelp === 'resume'}
          onFresh={() => { clearCheckpoint(active.id); setResumeCp(null); go('home'); }} onResume={() => resume(resumeCp)} />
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
          onCard={openCard} cardOpen={cardOpen} last={lastResult?.record.studentId === active.id ? lastResult.record : null}
          onOpenWorld={() => go('openWorld')}
        />
      )}

      {WORLD_SCREENS.includes(screen) && active && (
        <WorldScreens key={active.id} screen={screen} student={active} result={owResult} hintSignal={hintSignal} frozen={frozen} say={speech.say} go={go}
          change={(fn) => updateOpenWorld(active.id, fn)} logWork={logWork} onHome={() => go('home')} onDepart={startOwDay}
          onDayDone={() => { setOwResult(null); setRun(null); go('openWorld'); }} />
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

      {(inScene || (screen === 'brief' && brief && run)) && active && (
        <PlayScene
          screen={screen} run={run} practice={practice} student={active} step={sceneStep} stage={stageOfRun} relocation={relocation} sky={sky}
          guided={guided} frozen={frozen} paused={sceneStop} hold={turnHold} clock={gameClock} boardClock={boardClock} restore={restore} hintSignal={hintSignal} say={speech.say}
          onClock={setGameClock} onSceneState={onSceneState} onCoachEvent={onCoachEvent} onProgress={saveProgress} onFinish={finishScene}
          brief={brief} briefCtx={brief && runCtx(brief.r, brief.p.scenes[brief.p.index], brief.p)} briefReveal={cutHelp === brief} onStart={() => enterScene(brief.p, brief.r)}
        />
      )}

      {screen === 'roundCut' && roundCut && (
        <CutScene
          bg="/images/scenes/v4/stop-home.webp"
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

      <Modal open={cardOpen} label={run?.trip ? '집에 가는 카드' : '나의 출근 카드'} width={lessonCard ? '70%' : '88%'} onClose={closeCard} reveal={Boolean(readCells) && cardRead}>
        <MyCard plan={run?.trip ? run.plan : plan} company={cardCompany} trip={run?.trip ?? null} stopName={stopName} say={(t, o) => speech.say(t, o)}
          simple={lessonCard} read={readCells} now={speech.speaking ? speech.subtitle : ''} onRead={() => setCardRead(true)} />
      </Modal>

      {!guided && practice && QUEST_SCREENS.includes(screen) && (() => {
        const strip = briefStrip(practice.scenes, practice.index);
        const own = (x) => ({ ...x, pic: ownPic(x.pic, runCompany?.id, practice.ow?.quest?.trainingCompanyId ?? runCompany?.id) }); // 회사 건물과 일은 그 회사 그림으로
        return <QuestTimeline strip={strip.map(own)} goal={own(goalOf(strip, Boolean(run?.trip)))} missions={screen === 'brief' ? [] : (mission?.list ?? []).map(own)} index={mission?.index ?? 0} unsure={mission?.unsure} onSay={(t) => speech.say(t, { force: true })} />;
      })()}
      {guided && coachStep && GUIDE_SCREENS.includes(screen) && !paused && !cardOpen && (
        <CoachGuide step={coachStep} phase={guide.phase} message={coachMsg} target={stepTarget(coachStep, active?.level)}
          onSkip={guide.skip} onEvent={onCoachEvent} reduceMotion={Boolean(active?.sensory.reduceMotion)} />
      )}
      {guided && GUIDE_SCREENS.includes(screen) && <Praise {...cheer} />}

      {!(guided && guide.talking) && <Subtitle text={speech.subtitle} speaking={speech.speaking} />}

      <PauseOverlay
        open={paused}
        onResume={() => { guardInput(400); setPaused(false); }}
        onSwitchStudent={() => { dropRun(); selectStudent(null); go('select'); speech.say('내 이름을 골라요.'); }}
        onTeacher={() => { speech.hush(); setPaused(false); setGateOpen(true); }} // 학생 자막이 선생님 화면을 가리지 않게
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
