import { useCallback, useState } from 'react';
import ActionDock from '../components/ActionDock.jsx';
import SceneSequence from '../components/SceneSequence.jsx';
import MissionBar from '../components/MissionBar.jsx';
import PrimaryButton from '../components/PrimaryButton.jsx';
import SceneFrame from '../components/SceneFrame.jsx';
import StudentVisual from '../components/StudentVisual.jsx';
import StatusPill from '../components/StatusPill.jsx';
import { useGame } from '../context/GameContext.jsx';
import { GAME_ACTIONS } from '../context/gameActions.js';
import { imageAssets } from '../data/imageAssets.js';
import { sleepSequence } from '../data/sceneSequences.js';
import { SCREEN_IDS } from '../data/screenIds.js';
import { parseTimeToMinutes } from '../utils/time.js';

export default function SleepScene() {
  const { state, dispatch, goToScreen } = useGame();
  const [sleeping, setSleeping] = useState(false);
  const alarm =
    state.studentChoices?.plannedWakeUpTime ??
    state.aiPlanResult?.recommendedWakeUpTime;
  const ready = Boolean(
    state.aiPlanInput?.arrivalTime &&
      state.aiPlanResult?.recommendedWakeUpTime,
  );
  const finishSleep = useCallback(() => {
    dispatch({
      type: GAME_ACTIONS.SET_CLOCK,
      payload: { currentMinutes: parseTimeToMinutes(alarm) },
    });
    dispatch({
      type: GAME_ACTIONS.SET_SCENE_SEQUENCE,
      payload: { active: false, sequenceId: null, frameIndex: 0 },
    });
    goToScreen(SCREEN_IDS.wakeUpScene);
  }, [alarm, dispatch, goToScreen]);

  return (
    <SceneFrame background={imageAssets.scenes.sleep} tone="evening" testId="sleep-scene">
      <MissionBar
        studentName={state.selectedStudent?.name}
        eyebrow="밤"
        title="전날 준비를 마치고 잠을 자요"
        description="알람이 울리면 아침 준비가 시작돼요."
        className="sleep-scene__mission absolute left-[4%] right-[4%] top-[3%] z-30"
        trailing={<StatusPill label="알람" value={alarm ?? '--:--'} icon="alarm" tone="blue" />}
      />

      <div className="sleep-scene__student-stage absolute bottom-[12%] left-[23%] z-10 h-[58%] w-[48%] overflow-hidden rounded-[4rem]">
        <StudentVisual
          student={state.selectedStudent}
          outfit="sleepwear"
          expression="calm"
          className="sleep-scene__student absolute bottom-[-18%] left-[10%] h-[115%] w-[55%] rotate-6"
          decorative
        />
      </div>

      <div className="sleep-scene__plan ui-panel absolute bottom-[18%] right-[4%] top-[24%] z-20 flex w-[29%] flex-col justify-center p-[2%]">
        <p className="mini-label">내일 아침 계획</p>
        {[
          ['알람', alarm],
          ['집에서 출발', state.aiPlanResult?.recommendedLeaveHomeTime],
          ['본앤하이리 출근', state.aiPlanInput?.arrivalTime],
        ].map(([label, value]) => (
          <div key={label} className="mt-4 flex items-center justify-between rounded-[1.3rem] bg-white/92 px-5 py-4 shadow-sm">
            <span className="font-bold text-slate-600">{label}</span>
            <strong className="text-[clamp(22px,1.9vw,34px)] font-black text-slate-950">{value ?? '--:--'}</strong>
          </div>
        ))}
      </div>

      <ActionDock floating className="absolute bottom-[3%] left-[4%] right-[4%] z-30" align="end">
        <PrimaryButton
          disabled={!ready}
          className="min-w-[20rem]"
          onClick={() => {
            setSleeping(true);
            dispatch({
              type: GAME_ACTIONS.SET_SCENE_SEQUENCE,
              payload: { active: true, sequenceId: 'sleep-to-morning', frameIndex: 0 },
            });
          }}
        >
          잠자기
        </PrimaryButton>
      </ActionDock>
      <SceneSequence
        active={sleeping}
        frames={sleepSequence}
        frameDuration={1600}
        student={state.selectedStudent}
        onComplete={finishSleep}
      />
    </SceneFrame>
  );
}
