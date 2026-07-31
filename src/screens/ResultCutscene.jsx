import ActionDock from '../components/ActionDock.jsx';
import IncidentVisualStage from '../components/IncidentVisualStage.jsx';
import PrimaryButton from '../components/PrimaryButton.jsx';
import SceneFrame from '../components/SceneFrame.jsx';
import SpeakButton from '../components/SpeakButton.jsx';
import { useGame } from '../context/GameContext.jsx';
import { GAME_ACTIONS } from '../context/gameActions.js';
import { resolveIncidentVisual } from '../data/incidentVisuals.js';
import { getSupportProfile } from '../data/supportProfiles.js';
import { SCREEN_IDS } from '../data/screenIds.js';
import { calculateResult } from '../utils/results.js';

export default function ResultCutscene() {
  const { state, dispatch, goToScreen } = useGame();
  const summary = calculateResult(state);
  const profile = getSupportProfile(state.studentLevel);
  const visual = resolveIncidentVisual(
    summary.resultType,
    summary.representativeIncident,
  );
  const narration = `${visual.tts} 실제 도착 시각은 ${summary.actualArrivalTime ?? '확인 중'}입니다.`;

  const handleContinue = () => {
    dispatch({
      type: GAME_ACTIONS.UPDATE_GAME_STATE,
      payload: { representativeIncident: summary.representativeIncident },
    });
    dispatch({
      type: GAME_ACTIONS.SAVE_RESULT_CUTSCENE,
      payload: { hasSeenResultCutscene: true },
    });
    dispatch({
      type: GAME_ACTIONS.SAVE_RESULT_SUMMARY,
      payload: summary,
    });
    goToScreen(SCREEN_IDS.resultScreen);
  };

  return (
    <SceneFrame
      background={visual.baseScene}
      tone="result"
      testId="result-cutscene"
    >
      <IncidentVisualStage
        visual={visual}
        student={state.selectedStudent}
        summary={summary}
      />

      {profile.ttsCore ? (
        <SpeakButton
          className="absolute right-[4%] top-[19%] z-40 !min-h-12 !px-4 !py-2 !text-sm"
          text={narration}
          label="장면 듣기"
        />
      ) : null}

      <ActionDock
        floating
        className="absolute bottom-[14.5%] right-[4%] z-40 w-auto"
      >
        <PrimaryButton className="min-w-[270px]" onClick={handleContinue}>
          결과 확인하기
        </PrimaryButton>
      </ActionDock>
    </SceneFrame>
  );
}
