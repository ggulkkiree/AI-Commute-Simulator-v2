import { useEffect, useMemo, useState } from 'react';
import Stage from './ui/Stage.jsx';
import Hud from './ui/Hud.jsx';
import PauseOverlay from './ui/PauseOverlay.jsx';
import BigButton from './ui/BigButton.jsx';
import Subtitle from './ui/Subtitle.jsx';
import Modal from './ui/Modal.jsx';
import CutScene from './ui/CutScene.jsx';
import Spotlight from './ui/Spotlight.jsx';
import { SpeechProvider, useSpeech } from './ui/useSpeech.jsx';
import { guardInput } from './ui/inputGuard.js';
import { AppStateProvider, useAppState } from './storage/useAppState.jsx';
import StudentSelect from './scenes/StudentSelect.jsx';
import Settings from './teacher/Settings.jsx';
import TeacherGate from './teacher/TeacherGate.jsx';
import { useSceneTimer } from './ui/useSceneTimer.js';
import TimerGauge from './ui/TimerGauge.jsx';
import BusStopScene from './scenes/busStop/BusStopScene.jsx';
import BusRideScene from './scenes/busRide/BusRideScene.jsx';
import MapView from './scenes/walk/MapView.jsx';
import WalkScene from './scenes/walk/WalkScene.jsx';
import { haessalDong } from './data/world/maps/haessalDong.js';
import { signalModeFor } from './engine/signals.js';

// 개발 확인용: 주소 뒤에 ?signal=self 를 붙이면 신호 스스로 지키기 모드로 걷기 (배포 빌드에서는 무시)
const DEV_SIGNAL = import.meta.env.DEV ? new URLSearchParams(location.search).get('signal') : null;
import { buildRun, dataVersionOf } from './engine/runBuilder.js';
import { loadCheckpoint } from './engine/records.js';
import { newSeed } from './engine/random.js';
import { world } from './data/index.js';
import { routineTotal } from './engine/records.js';
import { tryPlanCommute } from './engine/commutePlan.js';
import { formatClock } from './engine/clock.js';
import { supportLevels } from './data/supportLevels.js';

// v3 뼈대: 화면 전환은 라우터 없이 상태로 한다 (ARCHITECTURE.md).
// M2 진행 중: 시작 → 학생 선택 → (부품 확인 화면). 장면들은 이후 마일스톤에서 붙는다.
export default function App() {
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
      rate={sensory?.speechRate ?? 1}
      volume={sensory?.voiceVolume ?? 1}
      maxVolume={state?.device.maxVolume ?? 1}
      auto={level ? level.tts !== 'onDemand' : true}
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

function Shell() {
  const speech = useSpeech();
  const { state, active, saveCheckpoint, clearCheckpoint } = useAppState();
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
  const inBus = (screen === 'busStop' || screen === 'busRide' || screen === 'walk') && run;

  const go = (next) => { guardInput(400); setScreen(next); };

  // 이 학생의 출근 카드 미리보기 (방식 A, 출근 9:00 예시)
  const planResult = useMemo(() => (
    active ? tryPlanCommute(world, { companyId: 'sunshine-bakery', startTime: 9 * 60, routineMinutes: routineTotal(active.routine) }) : null
  ), [active]);
  const plan = planResult?.ok ? planResult.plan : null;

  const inGame = !['start', 'select'].includes(screen);

  // 백업 복원 등으로 선택된 학생이 사라지면 학생 선택으로 (빈 화면 방지)
  useEffect(() => {
    if (inGame && state && !active && !settingsOpen) { guardInput(400); setScreen('select'); }
  }, [inGame, state, active, settingsOpen]);

  return (
    <Stage reduceMotion={active?.sensory.reduceMotion} highContrast={active?.sensory.highContrast}>
      {inGame && (
        <Hud
          clock={inBus ? gameClock : plan ? plan.wakeUp : null}
          startTime={inBus ? run.plan.wakeUp : plan ? plan.wakeUp : null}
          targetTime={inBus ? run.startTime : plan ? plan.startTime : null}
          timing={active?.timing}
          speaking={speech.speaking}
          onRepeat={speech.repeat}
          onHint={() => (inBus ? setHintSignal((n) => n + 1) : speech.say('지금은 힌트가 없어요.', { force: true }))}
          onCard={() => setCardOpen(true)}
          onPause={() => { speech.stop(); setPaused(true); }}
        />
      )}

      {screen === 'start' && (
        <main className="title-screen">
          <p className="title-screen__kicker">햇살시 출근 시뮬레이터</p>
          <h1 className="title-screen__title">출근 연습을 시작해요</h1>
          <p className="title-screen__body" style={{ marginBottom: '1.6em' }}>버튼을 누르면 소리가 함께 나와요.</p>
          <BigButton
            ariaLabel="시작하기"
            pressOn="click"
            disabled={!state}
            onPress={() => {
              speech.unlock(); // iOS: 이 동기 핸들러 안에서 음성·오디오 잠금 해제
              go('select');
              speech.say('내 이름을 골라요.');
            }}
          >
            시작하기
          </BigButton>
        </main>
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
        <main className="title-screen">
          <p className="title-screen__kicker">{active?.nickname}</p>
          <h1 className="title-screen__title">이어서 할까요?</h1>
          <p className="title-screen__body" style={{ marginBottom: '1.4em' }}>
            지난번에 {resumeCp.scene === 'busRide' ? '버스 안' : '정류장'}에서 멈췄어요.
          </p>
          <div style={{ display: 'flex', gap: '1.25em' }}>
            <BigButton variant="ghost" ariaLabel="처음부터 하기" onPress={() => { clearCheckpoint(active.id); setResumeCp(null); go('home'); }}>처음부터</BigButton>
            <BigButton
              ariaLabel="이어서 하기"
              onPress={() => {
                setRun(resumeCp.runSpec);
                setBoardClock(resumeCp.boardClock ?? null);
                setGameClock(resumeCp.clock);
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
        <main className="title-screen">
          <p className="title-screen__kicker">{active.nickname} · 지원 수준 {supportLevels[active.level].name}</p>
          <h1 className="title-screen__title">오늘도 출근해요</h1>
          <p className="title-screen__body" style={{ marginBottom: '1.4em' }}>
            {plan ? `내 준비 시간은 ${plan.routineMinutes}분이에요. ${formatClock(plan.wakeUp)}에 일어나요.` : '오늘 출근 계획은 선생님이 확인하고 있어요.'}
          </p>
          <div style={{ display: 'flex', gap: '1.25em' }}>
            <BigButton variant="ghost" ariaLabel="내 출근 카드 보기" onPress={() => setCardOpen(true)}>내 카드 보기</BigButton>
            <BigButton variant="ghost" ariaLabel="부품 확인으로" onPress={() => { go('cut'); speech.say('정류장에 도착했어요.'); }}>부품 확인</BigButton>
            <BigButton
              variant="ghost"
              ariaLabel="정류장까지 걷기 연습"
              onPress={() => {
                const r = buildRun(world, { stageId: 'stage1', student: active, seed: newSeed() });
                setRestore(null);
                setRun(r);
                setGameClock(r.plan.leaveHome);
                go('walk');
              }}
            >
              걷기 연습
            </BigButton>
            <BigButton
              ariaLabel="정류장 연습 시작"
              onPress={() => {
                const r = buildRun(world, { stageId: 'stage1', student: active, seed: newSeed() });
                setRestore(null);
                setRun(r);
                setGameClock(r.plan.atStop);
                go('busStop');
              }}
            >
              정류장 연습
            </BigButton>
          </div>
        </main>
      )}

      {screen === 'busStop' && run && active && (
        <BusStopScene
          world={world}
          run={run}
          level={active.level}
          timing={active.timing}
          paused={paused || cardOpen || gateOpen || settingsOpen}
          characterId={active.characterId}
          hintSignal={hintSignal}
          onClock={setGameClock}
          initialState={restore}
          onProgress={(st) => saveCheckpoint(active.id, { runSpec: run, scene: 'busStop', sceneIndex: 0, sceneState: st, clock: st.clock })}
          onFinish={(summary) => {
            setLastSummary({ busStop: summary });
            setBoardClock(summary.clock);
            setRestore(null);
            go('busRide');
          }}
        />
      )}

      {screen === 'busRide' && run && active && boardClock !== null && (
        <BusRideScene
          world={world}
          run={run}
          level={active.level}
          timing={active.timing}
          paused={paused || cardOpen || gateOpen || settingsOpen}
          characterId={active.characterId}
          boardClock={boardClock}
          hintSignal={hintSignal}
          onClock={setGameClock}
          initialState={restore}
          onProgress={(st) => saveCheckpoint(active.id, { runSpec: run, scene: 'busRide', sceneIndex: 1, sceneState: st, clock: st.clock, boardClock })}
          onFinish={(summary) => {
            clearCheckpoint(active.id); // 판이 끝나면 이어하기 삭제
            setRestore(null);
            setLastSummary((x) => ({ ...x, busRide: summary }));
            go('home');
            speech.say(summary.status === 'arrived' ? '버스에서 잘 내렸어요.' : '다음에는 전광판의 이번 정류장을 잘 봐요.');
          }}
        />
      )}

      {screen === 'walk' && run && active && (
        <WalkScene
          map={haessalDong}
          stops={world.stops}
          support={supportLevels[active.level]}
          startClock={run.plan.leaveHome}
          paused={paused || cardOpen || gateOpen || settingsOpen}
          characterImg={`/images/characters/poses/${active.characterId ?? 'student01'}-portrait-v2.png`}
          hintSignal={hintSignal}
          targetStopId={world.companies.find((c) => c.id === run.companyId).boardStopId}
          signalMode={DEV_SIGNAL ?? signalModeFor(world.stages.find((s) => s.id === run.stageId)?.street?.level)}
          onClock={setGameClock}
          onFinish={(summary) => {
            setLastSummary({ walk: summary });
            setGameClock(summary.clock);
            go('busStop');
          }}
        />
      )}

      {screen === 'mapPreview' && (
        <MapView
          map={haessalDong}
          stops={world.stops}
          character={{ x: 1000, y: 250 }}
          characterImg={`/images/characters/poses/${active?.characterId ?? 'student01'}-portrait-v2.png`}
          targetNodeId="stopA"
          signalState={{ 'sig-main': { phase: 'red' }, 'sig-side-n': { phase: 'green' }, 'sig-side-s': { phase: 'flash' }, 'sig-west': { phase: 'red' } }}
        />
      )}

      {screen === 'cut' && (
        <CutScene
          bg="/images/scenes/bus-stop-clean-v1.png"
          bgPosition="8% 60%"
          character={`/images/characters/poses/${active?.characterId ?? 'student01'}-standing-workwear-v2.png`}
          tag="M2 부품 확인 · 캐릭터 컷"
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

      <Modal open={cardOpen} label="나의 출근 카드" onClose={() => setCardOpen(false)}>
        <p style={{ margin: 0, color: 'var(--brand-deep)', fontWeight: 800 }}>나의 출근 카드 · {active?.nickname}</p>
        <h2 style={{ margin: '.3em 0 .6em', fontSize: '2em' }}>햇살 베이커리 · 출근 9:00</h2>
        {plan && (
          <ul style={{ listStyle: 'none', padding: 0, margin: 0, fontSize: '1.2em', lineHeight: 1.9 }}>
            <li>⏰ <b>{formatClock(plan.wakeUp)}</b>에 일어나요 (나의 준비 시간 {plan.routineMinutes}분)</li>
            <li>🚪 <b>{formatClock(plan.leaveHome)}</b>에 집에서 나와요</li>
            <li>🚏 우리 집 앞 정류장: <b>햇살아파트</b></li>
            <li>🚌 <b>{plan.busNumber}번 · {plan.headsign} 방향</b> ({formatClock(plan.busArrival)} 도착)</li>
            <li>🏢 햇살베이커리 앞에서 내려요 · 여유 {plan.arrivalBuffer}분 포함</li>
          </ul>
        )}
      </Modal>

      <Subtitle text={speech.lastText} speaking={speech.speaking} />

      <PauseOverlay
        open={paused}
        onResume={() => { guardInput(400); setPaused(false); }}
        onSwitchStudent={() => { setPaused(false); go('select'); speech.say('내 이름을 골라요.'); }}
        onTeacher={() => { setPaused(false); setGateOpen(true); }}
      />
      {gateOpen && (
        <TeacherGate
          onUnlock={() => { guardInput(400); setGateOpen(false); setSettingsOpen(true); }}
          onCancel={() => { guardInput(400); setGateOpen(false); }}
        />
      )}
      {settingsOpen && <Settings onClose={() => { guardInput(400); setSettingsOpen(false); }} />}
    </Stage>
  );
}
