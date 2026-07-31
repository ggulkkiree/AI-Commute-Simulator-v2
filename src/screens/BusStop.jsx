import { useMemo, useState } from 'react';
import AIHintCharacter from '../components/AIHintCharacter.jsx';
import ActionFeedback from '../components/ActionFeedback.jsx';
import GameTimeHUD from '../components/GameTimeHUD.jsx';
import IllustrationIcon from '../components/IllustrationIcon.jsx';
import PrimaryButton from '../components/PrimaryButton.jsx';
import SafeImage from '../components/SafeImage.jsx';
import SceneFrame from '../components/SceneFrame.jsx';
import StudentVisual from '../components/StudentVisual.jsx';
import { GAME_ACTIONS } from '../context/gameActions.js';
import { useGame } from '../context/GameContext.jsx';
import { busOptions } from '../data/busOptions.js';
import { imageAssets } from '../data/imageAssets.js';
import { getScreenHint } from '../data/hints.js';
import { bonHighleeScenario } from '../data/scenarios/bonHighlee.js';
import { SCREEN_IDS } from '../data/screenIds.js';
import {
  getHintLevel,
  getSupportProfile,
} from '../data/supportProfiles.js';

function normalizeBusNumber(value) {
  return String(value ?? '').replace('번', '').trim();
}

export default function BusStop() {
  const { state, dispatch, goToScreen } = useGame();
  const targetBus = normalizeBusNumber(
    state.aiPlanResult?.busNumber ?? bonHighleeScenario.commute.busNumber,
  );
  const profile = getSupportProfile(state.studentLevel);
  const arrivalSequence = useMemo(
    () =>
      bonHighleeScenario.commute.arrivingBuses.map((busNumber) => ({
        busNumber,
        description:
          busOptions.find(
            (item) => normalizeBusNumber(item.busNumber) === busNumber,
          )?.description ?? '도착한 버스',
      })),
    [],
  );
  const savedIndex =
    Number(state.studentChoices?.currentArrivingBusIndex ?? 0) %
    arrivalSequence.length;
  const [index, setIndex] = useState(savedIndex);
  const [decisions, setDecisions] = useState(
    state.studentChoices?.busStopDecisions ?? [],
  );
  const [wrongRideCount, setWrongRideCount] = useState(0);
  const [feedback, setFeedback] = useState({
    message: '',
    timeDelta: 0,
    tone: 'blue',
    nonce: 0,
  });
  const currentBus = arrivalSequence[index];
  const isTarget = currentBus.busNumber === targetBus;

  const showFeedback = (message, timeDelta = 0, tone = 'blue') =>
    setFeedback((previous) => ({
      message,
      timeDelta,
      tone,
      nonce: previous.nonce + 1,
    }));

  const saveProgress = (nextDecisions, nextIndex) => {
    dispatch({
      type: GAME_ACTIONS.SAVE_BUS_SELECTION,
      payload: {
        busStopDecisions: nextDecisions,
        currentArrivingBusIndex: nextIndex,
      },
    });
  };

  const wait = () => {
    const timeDelta = isTarget
      ? bonHighleeScenario.commute.durations.missedTargetBusWait
      : bonHighleeScenario.commute.durations.wrongBusWait;
    const nextIndex = isTarget ? index : Math.min(index + 1, arrivalSequence.length - 1);
    const decision = {
      busNumber: currentBus.busNumber,
      action: 'wait',
      isTargetBus: isTarget,
      wasCommitted: true,
      timeDelta,
    };
    const nextDecisions = [...decisions, decision];
    setDecisions(nextDecisions);
    setIndex(nextIndex);
    saveProgress(nextDecisions, nextIndex);
    dispatch({
      type: GAME_ACTIONS.COMMIT_ACTION,
      payload: {
        taskId: 'bus-selection',
        actionType: isTarget ? 'miss-target-bus' : 'wait-for-next-bus',
        label: `${currentBus.busNumber}번 보내기`,
        value: currentBus.busNumber,
        correct: !isTarget,
        timeDelta,
        idempotencyKey: `bus-wait-${decisions.length}-${currentBus.busNumber}`,
      },
    });
    showFeedback(
      isTarget
        ? `${targetBus}번을 놓쳐 다음 ${targetBus}번이 올 때까지 기다렸어요.`
        : `${currentBus.busNumber}번을 보내고 다음 버스를 기다렸어요.`,
      timeDelta,
      isTarget ? 'orange' : 'blue',
    );
  };

  const ride = () => {
    const decision = {
      busNumber: currentBus.busNumber,
      action: 'ride',
      isTargetBus: isTarget,
    };
    const nextDecisions = [...decisions, decision];

    if (!isTarget) {
      const nextWrongCount = wrongRideCount + 1;
      const hintLevel = getHintLevel(profile, nextWrongCount);
      setWrongRideCount(nextWrongCount);
      setDecisions(nextDecisions);
      saveProgress(nextDecisions, index);
      dispatch({
        type: GAME_ACTIONS.RECORD_INTERACTION,
        payload: {
          taskId: 'bus-selection',
          actionType: 'try-board-wrong-bus',
          value: currentBus.busNumber,
          correct: false,
          hintLevel,
        },
      });
      showFeedback(
        hintLevel >= 2
          ? `${targetBus}번 버스를 타야 해요. 번호를 다시 확인해요.`
          : `지금 버스는 ${currentBus.busNumber}번이에요. 출근 계획과 비교해요.`,
        0,
        'rose',
      );
      return;
    }

    dispatch({
      type: GAME_ACTIONS.SAVE_BUS_SELECTION,
      payload: {
        selectedBusNumber: targetBus,
        busStopDecisions: nextDecisions,
        currentArrivingBusIndex: index,
      },
    });
    dispatch({
      type: GAME_ACTIONS.COMMIT_ACTION,
      payload: {
        taskId: 'bus-selection',
        actionType: 'board-correct-bus',
        value: targetBus,
        correct: true,
        timeDelta: 0,
        idempotencyKey: 'board-correct-bus',
      },
    });
    dispatch({
      type: GAME_ACTIONS.UPDATE_GAME_STATE,
      payload: {
        commuteProgress: {
          ...state.commuteProgress,
          boardedCorrectBus: true,
        },
      },
    });
    dispatch({
      type: GAME_ACTIONS.COMPLETE_TASK,
      payload: {
        taskId: 'bus-selection',
        actionType: 'complete-bus-selection',
        correct: true,
      },
    });
    goToScreen(SCREEN_IDS.busRide);
  };

  return (
    <SceneFrame tone="commute" testId="bus-stop">
      <SafeImage
        src={imageAssets.scenes.busStop}
        decorative
        className="pointer-events-none absolute inset-0 h-full w-full object-cover"
        fallbackClassName="absolute inset-0 bg-gradient-to-br from-sky-200 via-amber-50 to-emerald-200"
      />
      <div className="absolute inset-0 bg-gradient-to-t from-slate-950/30 via-transparent to-sky-950/10" />

      <header className="absolute left-[4%] right-[4%] top-[3%] z-30 flex items-center justify-between rounded-[2rem] border-[3px] border-white/80 bg-white/90 px-[2%] py-[1.2%] shadow-xl backdrop-blur">
        <div>
          <p className="mini-label">버스 정류장</p>
          <h1 className="screen-title mt-1">도착한 버스 번호를 확인해요</h1>
        </div>
        <GameTimeHUD
          currentTime={state.currentTime}
          targetTime={state.aiPlanInput?.arrivalTime}
          compact
        />
      </header>

      <StudentVisual
        student={state.selectedStudent}
        pose="standing"
        outfit="workwear"
        decorative
        className="absolute bottom-[13%] left-[5%] z-20 h-[58%] w-[22%]"
      />

      <div className="absolute left-[35%] top-[27%] z-30 flex h-[33%] w-[30%] flex-col items-center justify-center rounded-[2.2rem] border-[5px] border-white bg-slate-950/82 text-white shadow-2xl backdrop-blur">
        <p className="text-lg font-black text-sky-200">지금 도착한 버스</p>
        <strong className="mt-2 text-[clamp(76px,8vw,132px)] font-black leading-none tracking-tight">
          {currentBus.busNumber}
        </strong>
        <span className="mt-3 rounded-full bg-white/12 px-5 py-2 font-black">
          {currentBus.description}
        </span>
      </div>

      <div className="absolute right-[5%] top-[27%] z-30 flex h-[33%] w-[23%] flex-col items-center justify-center rounded-[2rem] border-[4px] border-amber-300 bg-amber-50/94 text-center shadow-xl">
        <IllustrationIcon name="bus" size="xl" decorative />
        <p className="mt-3 font-bold text-slate-600">내가 탈 버스</p>
        <strong className="text-[clamp(42px,4vw,68px)] font-black text-blue-800">
          {targetBus}번
        </strong>
      </div>

      <div className="absolute bottom-[3%] left-[29%] right-[5%] z-40 grid h-[12%] grid-cols-2 gap-[2%] rounded-[1.8rem] border-[3px] border-white/80 bg-white/88 p-[0.7%] shadow-2xl backdrop-blur">
        <PrimaryButton variant="secondary" className="h-full" onClick={wait}>
          다음 버스 기다리기
        </PrimaryButton>
        <PrimaryButton className="h-full" onClick={ride}>
          이 버스 타기
        </PrimaryButton>
      </div>

      <AIHintCharacter
        className="bottom-[2.5%] left-[2.2%]"
        message={getScreenHint('busStop', {
          currentBus: currentBus.busNumber,
          targetBus,
        })}
        tts={profile.ttsCore}
        onOpen={() =>
          dispatch({
            type: GAME_ACTIONS.RECORD_INTERACTION,
            payload: {
              taskId: 'bus-selection',
              actionType: 'open-bus-hint',
              hintLevel: 1,
            },
          })
        }
      />
      <ActionFeedback {...feedback} className="bottom-[17%] left-[35%]" />
    </SceneFrame>
  );
}
