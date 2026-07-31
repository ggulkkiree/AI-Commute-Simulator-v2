import { useRef } from 'react';
import ActionDock from '../components/ActionDock.jsx';
import AIHintCharacter from '../components/AIHintCharacter.jsx';
import ActionFeedback from '../components/ActionFeedback.jsx';
import MissionBar from '../components/MissionBar.jsx';
import PrimaryButton from '../components/PrimaryButton.jsx';
import SceneFrame from '../components/SceneFrame.jsx';
import StudentVisual from '../components/StudentVisual.jsx';
import { GAME_ACTIONS } from '../context/gameActions.js';
import { useGame } from '../context/GameContext.jsx';
import { imageAssets } from '../data/imageAssets.js';
import { getScreenHint } from '../data/hints.js';
import { SCREEN_IDS } from '../data/screenIds.js';
import { parseTimeToMinutes } from '../utils/time.js';

export default function WakeUpScene() {
  const { state, dispatch, goToScreen } = useGame();
  const choosing = useRef(false);
  const ready = Boolean(
    state.aiPlanInput?.arrivalTime &&
      state.aiPlanResult?.recommendedWakeUpTime,
  );
  const alarmTime =
    state.studentChoices?.selectedAlarmTime ??
    state.aiPlanResult?.recommendedWakeUpTime;

  const choose = ({ choice, delayMinutes }) => {
    if (choosing.current) return;
    choosing.current = true;
    dispatch({
      type: GAME_ACTIONS.SET_CLOCK,
      payload: { currentMinutes: parseTimeToMinutes(alarmTime) },
    });
    dispatch({
      type:
        delayMinutes > 0
          ? GAME_ACTIONS.COMMIT_ACTION
          : GAME_ACTIONS.RECORD_INTERACTION,
      payload: {
        taskId: 'wake-up',
        actionType: delayMinutes > 0 ? 'sleep-more' : 'wake-now',
        label: delayMinutes > 0 ? '10분 더 자기' : '바로 일어나기',
        correct: true,
        ...(delayMinutes > 0
          ? { timeDelta: delayMinutes, idempotencyKey: 'wake-up-delay' }
          : {}),
      },
    });
    dispatch({
      type: GAME_ACTIONS.SAVE_WAKE_UP_CHOICE,
      payload: {
        selectedAlarmTime: alarmTime,
        wakeUpChoice: choice,
        wakeUpDelayMinutes: delayMinutes,
      },
    });
    dispatch({
      type: GAME_ACTIONS.SET_FEEDBACK,
      payload: {
        message: delayMinutes > 0 ? '10분 더 잤어요.' : '바로 일어났어요.',
        timeDelta: delayMinutes,
        tone: delayMinutes > 0 ? 'orange' : 'green',
      },
    });
    dispatch({
      type: GAME_ACTIONS.COMPLETE_TASK,
      payload: { taskId: 'wake-up', actionType: 'complete-wake-up', correct: true },
    });
    goToScreen(SCREEN_IDS.morningPrep);
  };

  return (
    <SceneFrame background={imageAssets.scenes.wake} tone="morning" testId="wake-up-scene">
      <MissionBar
        studentName={state.selectedStudent?.name}
        eyebrow="아침 시작"
        title="알람이 울렸어요"
        description="지금 일어나거나 10분 더 자는 선택을 해요."
        targetTime={state.aiPlanInput?.arrivalTime}
        currentTime={state.currentTime}
        className="wake-scene__mission absolute left-[4%] right-[4%] top-[3%] z-30"
      />

      <StudentVisual
        student={state.selectedStudent}
        outfit="sleepwear"
        expression="surprised"
        className="wake-scene__student absolute bottom-[8%] left-[18%] z-10 h-[55%] w-[34%] rotate-[-5deg]"
      />

      <div className="wake-scene__choices ui-panel absolute bottom-[18%] right-[4%] top-[24%] z-20 w-[36%] p-[2%]">
        <p className="mini-label">현재 선택</p>
        <p className="mt-2 text-[clamp(30px,3vw,50px)] font-black text-slate-950">
          {alarmTime ?? '--:--'}
        </p>
        <div className="mt-[6%] grid gap-4">
          <PrimaryButton
            variant="success"
            className="w-full"
            disabled={!ready}
            onClick={() => choose({ choice: 'wake-up-now', delayMinutes: 0 })}
          >
            지금 일어나서 준비하기
          </PrimaryButton>
          <PrimaryButton
            variant="secondary"
            className="w-full !border-amber-300 !bg-amber-50 !text-amber-900"
            disabled={!ready}
            onClick={() => choose({ choice: 'sleep-10-more', delayMinutes: 10 })}
          >
            10분 더 자기
          </PrimaryButton>
        </div>
        <p className="mt-5 rounded-xl bg-sky-50 p-4 text-center font-bold text-sky-900">
          출발 계획 {state.aiPlanResult?.recommendedLeaveHomeTime ?? '--:--'}
        </p>
      </div>

      <AIHintCharacter
        className="bottom-[3%] left-[3%]"
        message={getScreenHint('wake')}
        tts
      />
      <ActionFeedback
        className="bottom-[12%] left-[42%]"
        message={state.feedback?.message}
        timeDelta={state.feedback?.timeDelta}
        tone={state.feedback?.tone}
        nonce={state.feedback?.nonce}
      />
    </SceneFrame>
  );
}
