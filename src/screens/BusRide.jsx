import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import AIHintCharacter from '../components/AIHintCharacter.jsx';
import ActionFeedback from '../components/ActionFeedback.jsx';
import GameTimeHUD from '../components/GameTimeHUD.jsx';
import IllustrationIcon from '../components/IllustrationIcon.jsx';
import PrimaryButton from '../components/PrimaryButton.jsx';
import SafeImage from '../components/SafeImage.jsx';
import SceneFrame from '../components/SceneFrame.jsx';
import SceneSequence from '../components/SceneSequence.jsx';
import StudentVisual from '../components/StudentVisual.jsx';
import { GAME_ACTIONS } from '../context/gameActions.js';
import { useGame } from '../context/GameContext.jsx';
import { imageAssets } from '../data/imageAssets.js';
import { getScreenHint } from '../data/hints.js';
import { createBusCorrectionSequence } from '../data/sceneSequences.js';
import {
  bonHighleeScenario,
  getBusJourneyMinutes,
  getBusSegmentMinutes,
} from '../data/scenarios/bonHighlee.js';
import { SCREEN_IDS } from '../data/screenIds.js';
import { getSupportProfile } from '../data/supportProfiles.js';
import { speakKorean, stopKoreanSpeech } from '../utils/speech.js';

export default function BusRide() {
  const { state, dispatch, goToScreen } = useGame();
  const profile = getSupportProfile(state.studentLevel);
  const stops = bonHighleeScenario.commute.stops;
  const targetIndex = stops.findIndex(
    (stop) => stop.id === bonHighleeScenario.commute.destinationStop.id,
  );
  const targetStopName = bonHighleeScenario.commute.destinationStop.name;
  const targetBusNumber = bonHighleeScenario.commute.busNumber;
  const initialIndex = Math.min(
    Number(state.studentChoices?.currentStopIndex ?? 0),
    targetIndex,
  );
  const [currentIndex, setCurrentIndex] = useState(initialIndex);
  const [secondsRemaining, setSecondsRemaining] = useState(
    bonHighleeScenario.commute.busStopIntervalSeconds,
  );
  const [manualPaused, setManualPaused] = useState(false);
  const [pageHidden, setPageHidden] = useState(
    () => (typeof document !== 'undefined' ? document.hidden : false),
  );
  const [hintOpen, setHintOpen] = useState(false);
  const [autoSpeaking, setAutoSpeaking] = useState(false);
  const [confirmationOpen, setConfirmationOpen] = useState(false);
  const [bellPressed, setBellPressed] = useState(false);
  const [correction, setCorrection] = useState(null);
  const [decisions, setDecisions] = useState(
    state.studentChoices?.busRideDecisions ?? [],
  );
  const [feedback, setFeedback] = useState({
    message: '',
    timeDelta: 0,
    tone: 'blue',
    nonce: 0,
  });
  const correctionCount = useRef(0);
  const handledZero = useRef(false);
  const currentStop = stops[currentIndex];
  const nextStop = stops[Math.min(currentIndex + 1, stops.length - 1)];
  const atTarget = currentIndex === targetIndex;
  const supportPause = hintOpen && profile.bus.pauseOnHint;
  const paused =
    manualPaused ||
    pageHidden ||
    supportPause ||
    autoSpeaking ||
    confirmationOpen ||
    Boolean(correction);

  const showFeedback = (message, timeDelta = 0, tone = 'blue') =>
    setFeedback((previous) => ({
      message,
      timeDelta,
      tone,
      nonce: previous.nonce + 1,
    }));

  useEffect(() => {
    const onVisibility = () => setPageHidden(document.hidden);
    document.addEventListener('visibilitychange', onVisibility);
    return () => document.removeEventListener('visibilitychange', onVisibility);
  }, []);

  useEffect(() => {
    if (!profile.bus.autoTts || correction || confirmationOpen) return undefined;
    const message = atTarget
      ? `${targetStopName} 정류장입니다. 하차벨을 누르고 내려요.`
      : `현재 정류장은 ${currentStop.name}입니다. 다음 정류장은 ${nextStop.name}입니다.`;
    setAutoSpeaking(true);
    const started = speakKorean(message, {
      onEnd: () => setAutoSpeaking(false),
      onError: () => setAutoSpeaking(false),
    });
    if (!started) setAutoSpeaking(false);
    return () => {
      stopKoreanSpeech();
      setAutoSpeaking(false);
    };
  }, [
    atTarget,
    confirmationOpen,
    correction,
    currentIndex,
    currentStop.name,
    nextStop.name,
    profile.bus.autoTts,
  ]);

  const saveRide = useCallback(
    (nextDecisions, nextIndex, extra = {}) => {
      dispatch({
        type: GAME_ACTIONS.SAVE_BUS_RIDE,
        payload: {
          busRideDecisions: nextDecisions,
          currentStopIndex: nextIndex,
          ...extra,
        },
      });
      dispatch({
        type: GAME_ACTIONS.SET_BUS_JOURNEY,
        payload: {
          phase: correction ? 'correction' : 'riding',
          currentStopIndex: nextIndex,
          nextStopIndex: Math.min(nextIndex + 1, stops.length - 1),
          bellPressed,
          confirmationOpen,
          paused,
          correction,
        },
      });
    },
    [bellPressed, confirmationOpen, correction, dispatch, paused, stops.length],
  );

  const beginCorrection = useCallback(
    (type, stop = currentStop) => {
      correctionCount.current += 1;
      setConfirmationOpen(false);
      setBellPressed(false);
      setCorrection({
        type,
        stop,
        sequence: correctionCount.current,
      });
    },
    [currentStop],
  );

  const advanceBus = useCallback(() => {
    if (atTarget) {
      const decision = {
        stopId: currentStop.id,
        stopName: currentStop.name,
        action: 'pass',
        correct: false,
        moved: true,
      };
      const nextDecisions = [...decisions, decision];
      setDecisions(nextDecisions);
      saveRide(nextDecisions, currentIndex);
      dispatch({
        type: GAME_ACTIONS.RECORD_INTERACTION,
        payload: {
          taskId: 'get-off-stop',
          actionType: 'miss-target-warning',
          value: currentStop.id,
          correct: false,
          hintLevel: 1,
        },
      });
      beginCorrection('missedStop', currentStop);
      return;
    }

    const nextIndex = Math.min(currentIndex + 1, stops.length - 1);
    const destination = stops[nextIndex];
    const timeDelta = getBusSegmentMinutes(currentStop.id, destination.id);
    const decision = {
      stopId: currentStop.id,
      stopName: currentStop.name,
      action: 'continue',
      nextStopId: destination.id,
      correct: true,
      moved: true,
      timeDelta,
    };
    const nextDecisions = [...decisions, decision];
    setDecisions(nextDecisions);
    setCurrentIndex(nextIndex);
    setSecondsRemaining(bonHighleeScenario.commute.busStopIntervalSeconds);
    setBellPressed(false);
    saveRide(nextDecisions, nextIndex);
    dispatch({
      type: GAME_ACTIONS.COMMIT_ACTION,
      payload: {
        taskId: 'bus-ride',
        actionType: 'travel-bus-segment',
        label: `${currentStop.name} → ${destination.name}`,
        value: destination.id,
        correct: true,
        timeDelta,
        idempotencyKey: `bus-segment-${currentStop.id}-${destination.id}`,
      },
    });
    showFeedback(`${destination.name}에 도착했어요.`, timeDelta, 'blue');
  }, [
    atTarget,
    beginCorrection,
    currentIndex,
    currentStop,
    decisions,
    dispatch,
    saveRide,
    stops,
  ]);

  useEffect(() => {
    if (paused) return undefined;
    const timer = window.setInterval(
      () => setSecondsRemaining((seconds) => Math.max(0, seconds - 1)),
      1000,
    );
    return () => window.clearInterval(timer);
  }, [paused, currentIndex]);

  useEffect(() => {
    if (secondsRemaining > 0) {
      handledZero.current = false;
      return;
    }
    if (paused || handledZero.current) return;
    handledZero.current = true;
    advanceBus();
  }, [advanceBus, paused, secondsRemaining]);

  const pressBell = () => {
    setBellPressed(true);
    setConfirmationOpen(true);
    dispatch({
      type: GAME_ACTIONS.RECORD_INTERACTION,
      payload: {
        taskId: 'get-off-stop',
        actionType: 'press-stop-bell',
        value: currentStop.id,
        correct: atTarget,
        hintLevel: atTarget ? 0 : 1,
      },
    });
  };

  const confirmAlight = () => {
    const decision = {
      stopId: currentStop.id,
      stopName: currentStop.name,
      action: 'alight',
      correct: atTarget,
      moved: true,
    };
    const nextDecisions = [...decisions, decision];
    setDecisions(nextDecisions);

    if (!atTarget) {
      saveRide(nextDecisions, currentIndex);
      beginCorrection('earlyAlight', currentStop);
      return;
    }

    saveRide(nextDecisions, currentIndex, {
      hasCompletedBusRide: true,
      gotOffAtStopId: currentStop.id,
      gotOffAtStopName: currentStop.name,
    });
    dispatch({
      type: GAME_ACTIONS.UPDATE_GAME_STATE,
      payload: {
        commuteProgress: {
          ...state.commuteProgress,
          gotOffAtTarget: true,
        },
      },
    });
    dispatch({
      type: GAME_ACTIONS.COMPLETE_TASK,
      payload: {
        taskId: 'get-off-stop',
        actionType: 'complete-target-alight',
        correct: true,
      },
    });
    goToScreen(SCREEN_IDS.destinationMap);
  };

  const finishCorrection = () => {
    if (!correction) return;
    const isEarly = correction.type === 'earlyAlight';
    const recoveryMinutes = isEarly
      ? bonHighleeScenario.commute.durations.earlyAlightRecovery
      : bonHighleeScenario.commute.durations.missedTargetRecovery;
    const actionType = isEarly ? 'alight-wrong-stop' : 'pass-target-stop';
    const remainingBaseMinutes = isEarly
      ? getBusJourneyMinutes(
          correction.stop.id,
          bonHighleeScenario.commute.destinationStop.id,
        )
      : 0;

    if (remainingBaseMinutes > 0) {
      dispatch({
        type: GAME_ACTIONS.COMMIT_ACTION,
        payload: {
          taskId: 'bus-ride',
          actionType: 'travel-bus-segment',
          label: `${correction.stop.name} → ${targetStopName} 경로 복귀`,
          value: bonHighleeScenario.commute.destinationStop.id,
          correct: true,
          timeDelta: remainingBaseMinutes,
          idempotencyKey: `bus-rejoin-base-travel-${correction.sequence}`,
          metadata: {
            correctionType: correction.type,
            isBaseTravel: true,
          },
        },
      });
    }

    dispatch({
      type: GAME_ACTIONS.COMMIT_ACTION,
      payload: {
        taskId: 'get-off-stop',
        actionType,
        label: isEarly
          ? `${correction.stop.name}에서 잘못 하차`
          : '목표 정류장 통과',
        value: correction.stop.id,
        correct: false,
        timeDelta: recoveryMinutes,
        idempotencyKey: `${actionType}-${correction.sequence}`,
      },
    });
    setCorrection(null);
    setCurrentIndex(targetIndex);
    setSecondsRemaining(bonHighleeScenario.commute.busStopIntervalSeconds);
    setBellPressed(false);
    saveRide(decisions, targetIndex);
    dispatch({
      type: GAME_ACTIONS.SET_BUS_JOURNEY,
      payload: {
        phase: 'riding',
        currentStopIndex: targetIndex,
        nextStopIndex: Math.min(targetIndex + 1, stops.length - 1),
        bellPressed: false,
        confirmationOpen: false,
        paused: false,
        correction: null,
      },
    });
    showFeedback(
      isEarly
        ? `목표까지 ${remainingBaseMinutes}분 이동하고, 교정에 ${recoveryMinutes}분이 더 걸렸어요.`
        : `${targetStopName} 정류장으로 돌아왔어요.`,
      remainingBaseMinutes + recoveryMinutes,
      'orange',
    );
  };

  const progress = useMemo(
    () =>
      ((bonHighleeScenario.commute.busStopIntervalSeconds - secondsRemaining) /
        bonHighleeScenario.commute.busStopIntervalSeconds) *
      100,
    [secondsRemaining],
  );

  return (
    <SceneFrame tone="commute" testId="bus-ride">
      <SafeImage
        src={imageAssets.scenes.busRide}
        decorative
        className="pointer-events-none absolute inset-0 h-full w-full object-cover"
        fallbackClassName="absolute inset-0 bg-gradient-to-br from-sky-100 via-blue-50 to-amber-100"
      />
      <div className="absolute inset-0 bg-gradient-to-t from-slate-950/30 via-transparent to-slate-950/12" />

      <header className="absolute left-[3%] right-[3%] top-[2.5%] z-30 flex items-center justify-between rounded-[2rem] border-[3px] border-white/85 bg-white/90 px-[2%] py-[1%] shadow-xl backdrop-blur">
        <div>
          <p className="mini-label">{targetBusNumber}번 버스 안</p>
          <h1 className="screen-title mt-1">내릴 정류장을 잘 들어요</h1>
        </div>
        <GameTimeHUD
          currentTime={state.currentTime}
          targetTime={state.aiPlanInput?.arrivalTime}
          compact
        />
      </header>

      <StudentVisual
        student={state.selectedStudent}
        pose="seated"
        outfit="workwear"
        decorative
        className="absolute bottom-[8%] left-[6%] z-20 h-[55%] w-[25%]"
      />

      <div className="absolute left-[30%] right-[5%] top-[21%] z-30 rounded-[2rem] border-[4px] border-white/80 bg-slate-950/82 p-[2%] text-white shadow-2xl backdrop-blur">
        <div className="grid grid-cols-[1fr_auto_1fr] items-center gap-5">
          <div className="text-center">
            <p className="font-bold text-sky-200">현재 정류장</p>
            <strong className="mt-2 block text-[clamp(27px,2.7vw,46px)] font-black">
              {currentStop.name}
            </strong>
          </div>
          <IllustrationIcon name="arrow" size="lg" decorative className="!border-0 !bg-transparent !text-white !shadow-none" />
          <div className={`text-center ${profile.bus.emphasizeNextStop ? 'rounded-2xl bg-white/10 p-3 ring-2 ring-amber-300' : ''}`}>
            <p className="font-bold text-amber-200">다음 정류장</p>
            <strong className="mt-2 block text-[clamp(24px,2.2vw,40px)] font-black">
              {atTarget ? '하차 준비' : nextStop.name}
            </strong>
          </div>
        </div>
        <div className="mt-5 h-4 overflow-hidden rounded-full bg-white/20">
          <div
            className="h-full rounded-full bg-gradient-to-r from-sky-400 to-amber-400 transition-[width] duration-1000"
            style={{ width: `${progress}%` }}
          />
        </div>
        <div className="mt-3 flex items-center justify-between font-black">
          <span>
            {paused
              ? '진행이 잠시 멈췄어요'
              : atTarget
                ? `${secondsRemaining}초 안에 하차를 결정해요`
                : `${secondsRemaining}초 뒤 다음 정류장`}
          </span>
          <button
            type="button"
            className="flex items-center gap-2 rounded-full bg-white px-4 py-2 text-slate-900"
            onClick={() => setManualPaused((value) => !value)}
          >
            <IllustrationIcon name={manualPaused ? 'play' : 'pause'} size="sm" decorative className="!border-0 !bg-transparent !p-0 !shadow-none" />
            {manualPaused ? '계속 가기' : '잠시 멈추기'}
          </button>
        </div>
      </div>

      <button
        type="button"
        className={`absolute bottom-[5%] right-[7%] z-40 flex h-[22%] w-[18%] flex-col items-center justify-center rounded-[2.4rem] border-[6px] shadow-2xl transition ${
          bellPressed
            ? 'border-yellow-200 bg-yellow-400 text-slate-950 ring-8 ring-yellow-200/60'
            : 'border-white bg-gradient-to-b from-red-500 to-red-700 text-white'
        }`}
        onClick={pressBell}
      >
        <IllustrationIcon name="bell" size="xl" decorative className="!border-0 !bg-transparent !text-current !shadow-none" />
        <strong className="mt-2 text-[clamp(18px,1.7vw,30px)] font-black">
          하차벨
        </strong>
      </button>

      <AIHintCharacter
        className="bottom-[2%] left-[2%]"
        message={getScreenHint('busRide', {
          currentStop: currentStop.name,
          targetStop: targetStopName,
        })}
        tts={profile.ttsCore}
        onOpen={() => {
          setHintOpen(true);
          dispatch({
            type: GAME_ACTIONS.RECORD_INTERACTION,
            payload: {
              taskId: 'get-off-stop',
              actionType: 'open-stop-hint',
              hintLevel: 1,
            },
          });
        }}
        onClose={() => setHintOpen(false)}
      />
      <ActionFeedback {...feedback} className="bottom-[28%] left-[36%]" />

      {confirmationOpen ? (
        <div className="absolute inset-0 z-[110] flex items-center justify-center bg-slate-950/55 p-[5%]" role="dialog" aria-modal="true">
          <div className="ui-panel w-full max-w-2xl p-[4%] text-center">
            <IllustrationIcon name="bell" size="xl" decorative />
            <h2 className="screen-title mt-4">이번 정류장에서 내리시겠습니까?</h2>
            <p className="mt-3 text-xl font-black text-blue-800">
              {currentStop.name}
            </p>
            <div className="mt-7 grid grid-cols-2 gap-4">
              <PrimaryButton variant="secondary" onClick={() => {
                setConfirmationOpen(false);
                setBellPressed(false);
              }}>
                계속 타기
              </PrimaryButton>
              <PrimaryButton onClick={confirmAlight}>내리기</PrimaryButton>
            </div>
          </div>
        </div>
      ) : null}

      <SceneSequence
        active={Boolean(correction)}
        frames={
          correction
            ? createBusCorrectionSequence(
                correction.type,
                correction.stop.name,
              )
            : []
        }
        frameDuration={1150}
        allowSkip
        onComplete={finishCorrection}
      />
    </SceneFrame>
  );
}
