import { useCallback, useMemo, useState } from 'react';
import ActionDock from '../components/ActionDock.jsx';
import AIHintCharacter from '../components/AIHintCharacter.jsx';
import ActionFeedback from '../components/ActionFeedback.jsx';
import GameTimeHUD from '../components/GameTimeHUD.jsx';
import IllustrationIcon from '../components/IllustrationIcon.jsx';
import MissionBar from '../components/MissionBar.jsx';
import PrimaryButton from '../components/PrimaryButton.jsx';
import SceneFrame from '../components/SceneFrame.jsx';
import SceneSequence from '../components/SceneSequence.jsx';
import StudentVisual from '../components/StudentVisual.jsx';
import { GAME_ACTIONS } from '../context/gameActions.js';
import { useGame } from '../context/GameContext.jsx';
import { imageAssets } from '../data/imageAssets.js';
import { getScreenHint } from '../data/hints.js';
import { morningActivities } from '../data/morningActivities.js';
import { morningSceneFrames } from '../data/sceneSequences.js';
import { SCREEN_IDS } from '../data/screenIds.js';
import { getSupportProfile } from '../data/supportProfiles.js';

const tasks = morningActivities.filter((activity) => activity.id !== 'packBag');
const taskCopy = {
  shower: '상쾌하게 하루를 시작해요.',
  breakfast: '든든하게 힘을 채워요.',
  brushTeeth: '깨끗하게 준비해요.',
  changeClothes: '출근할 옷으로 갈아입어요.',
};

export default function MorningPrep() {
  const { state, dispatch, goToScreen } = useGame();
  const profile = getSupportProfile(state.studentLevel);
  const [completed, setCompleted] = useState(
    state.studentChoices?.completedMorningTasks ?? [],
  );
  const [activeTask, setActiveTask] = useState(null);
  const [pendingTask, setPendingTask] = useState(null);
  const [feedbackNonce, setFeedbackNonce] = useState(0);
  const completedSet = useMemo(() => new Set(completed), [completed]);
  const allComplete = tasks.every((task) => completedSet.has(task.id));

  const perform = (task) => {
    if (completedSet.has(task.id)) return;
    setActiveTask(task);
    setPendingTask(task);
  };

  const finishActivity = useCallback(() => {
    const task = pendingTask;
    if (!task || completed.includes(task.id)) {
      setPendingTask(null);
      return;
    }
    const next = [...completed, task.id];
    setCompleted(next);
    dispatch({
      type: GAME_ACTIONS.SAVE_MORNING_PREP,
      payload: { completedMorningTasks: next },
    });
    dispatch({
      type: GAME_ACTIONS.COMMIT_ACTION,
      payload: {
        taskId: `morning-${task.id}`,
        actionType: 'perform-morning-activity',
        label: task.label,
        correct: true,
        timeDelta: task.minutes,
        idempotencyKey: `morning-activity-${task.id}`,
      },
    });
    dispatch({
      type: GAME_ACTIONS.COMPLETE_TASK,
      payload: {
        taskId: `morning-${task.id}`,
        actionType: 'complete-morning-activity',
        correct: true,
      },
    });
    if (task.id === 'changeClothes') {
      dispatch({
        type: GAME_ACTIONS.UPDATE_GAME_STATE,
        payload: { clothingState: 'workwear' },
      });
    }
    setPendingTask(null);
    setFeedbackNonce((value) => value + 1);
  }, [completed, dispatch, pendingTask]);

  const continueFlow = () => {
    if (!allComplete) return;
    dispatch({
      type: GAME_ACTIONS.SAVE_MORNING_PREP,
      payload: { completedMorningTasks: completed },
    });
    goToScreen(SCREEN_IDS.bagPacking);
  };

  return (
    <SceneFrame background={imageAssets.scenes.morning} tone="morning" testId="morning-prep">
      <MissionBar
        studentName={state.selectedStudent?.name}
        eyebrow="아침 준비"
        title="출근 전에 해야 할 일을 완료해요"
        description="활동을 누르면 실제 소요 시간이 현재 시각에 반영돼요."
        targetTime={state.aiPlanInput?.arrivalTime}
        className="morning-prep__mission absolute left-[3%] right-[3%] top-[2.5%] z-30"
      />
      <GameTimeHUD
        currentTime={state.currentTime}
        targetTime={state.aiPlanInput?.arrivalTime}
        timeDelta={activeTask && !pendingTask ? activeTask.minutes : 0}
        compact
        className="absolute right-[4%] top-[17%] z-40"
      />

      <StudentVisual
        student={state.selectedStudent}
        outfit={state.clothingState === 'workwear' ? 'workwear' : 'sleepwear'}
        expression={allComplete ? 'joyful' : 'calm'}
        className="absolute bottom-[2%] left-[15%] z-10 h-[72%] w-[28%]"
      />

      <div className="morning-prep__tasks ui-panel ui-panel--blue absolute bottom-[15%] left-[47%] right-[3%] top-[27%] z-20 grid grid-cols-2 gap-[2%] p-[1.7%]">
        {tasks.map((task) => {
          const done = completedSet.has(task.id);
          return (
            <button
              key={task.id}
              type="button"
              disabled={done}
              onClick={() => perform(task)}
              className={`relative flex min-h-0 flex-col items-center justify-center rounded-[1.6rem] border-[4px] p-[4%] text-center shadow-md transition focus-visible:outline-none focus-visible:ring-4 ${
                done
                  ? 'border-emerald-500 bg-emerald-50'
                  : 'border-white bg-white/96 hover:-translate-y-1 hover:border-sky-300'
              }`}
            >
              <IllustrationIcon
                name={imageAssets.activities[task.id]}
                size="xl"
                decorative
              />
              <strong className="mt-3 text-[clamp(18px,1.55vw,28px)] font-black text-slate-950">
                {task.label}
              </strong>
              <span className="mt-1 text-sm font-bold text-slate-600">{taskCopy[task.id]}</span>
              <span className={`mt-3 rounded-full px-4 py-1 text-sm font-black ${done ? 'bg-emerald-600 text-white' : 'bg-blue-100 text-blue-800'}`}>
                {done ? '완료' : `${task.minutes}분`}
              </span>
            </button>
          );
        })}
      </div>

      <ActionDock floating className="absolute bottom-[2.5%] left-[47%] right-[3%] z-30" align="end">
        <PrimaryButton disabled={!allComplete} className="min-w-[19rem]" onClick={continueFlow}>
          가방 확인하기
        </PrimaryButton>
      </ActionDock>
      <AIHintCharacter
        className="bottom-[2.5%] left-[2.8%]"
        message={getScreenHint('morning', { complete: allComplete })}
        tts={profile.ttsCore}
      />
      <ActionFeedback
        className="bottom-[14%] left-[28%]"
        message={
          activeTask && !pendingTask
            ? `${activeTask.label} 완료! 현재 ${state.currentTime}`
            : ''
        }
        timeDelta={activeTask && !pendingTask ? activeTask.minutes : 0}
        tone="green"
        nonce={feedbackNonce}
      />
      <SceneSequence
        active={Boolean(pendingTask)}
        frames={pendingTask ? [morningSceneFrames[pendingTask.id]] : []}
        frameDuration={2400}
        student={state.selectedStudent}
        onComplete={finishActivity}
      />
    </SceneFrame>
  );
}
