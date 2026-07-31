import { useRef, useState } from 'react';
import AIHintCharacter from '../components/AIHintCharacter.jsx';
import ActionFeedback from '../components/ActionFeedback.jsx';
import GameTimeHUD from '../components/GameTimeHUD.jsx';
import MissionBar from '../components/MissionBar.jsx';
import NavigationStage from '../components/NavigationStage.jsx';
import SceneFrame from '../components/SceneFrame.jsx';
import { GAME_ACTIONS } from '../context/gameActions.js';
import { useGame } from '../context/GameContext.jsx';
import { imageAssets } from '../data/imageAssets.js';
import { getScreenHint } from '../data/hints.js';
import { commuteNavigationMap } from '../data/navigationMaps.js';
import { bonHighleeScenario } from '../data/scenarios/bonHighlee.js';
import { SCREEN_IDS } from '../data/screenIds.js';
import { getSupportProfile } from '../data/supportProfiles.js';

export default function CommuteScreen() {
  const { state, dispatch, goToScreen } = useGame();
  const profile = getSupportProfile(state.studentLevel);
  const [feedback, setFeedback] = useState({
    message: '',
    timeDelta: 0,
    tone: 'blue',
    nonce: 0,
  });
  const [hintOpen, setHintOpen] = useState(false);
  const detourCount = useRef(0);
  const completed = useRef(false);

  const showFeedback = (message, timeDelta, tone) => {
    setFeedback((previous) => ({
      message,
      timeDelta,
      tone,
      nonce: previous.nonce + 1,
    }));
  };

  const handleDetour = (node) => {
    detourCount.current += 1;
    const timeDelta =
      bonHighleeScenario.commute.durations.wrongDirectionWalk;
    dispatch({
      type: GAME_ACTIONS.COMMIT_ACTION,
      payload: {
        taskId: 'stop-direction',
        actionType: 'walk-wrong-direction',
        label: node.label,
        value: node.id,
        correct: false,
        timeDelta,
        idempotencyKey: `walk-detour-${node.id}-${detourCount.current}`,
      },
    });
    dispatch({
      type: GAME_ACTIONS.SET_NAVIGATION,
      payload: {
        mapId: commuteNavigationMap.id,
        position: {
          x: node.x + node.width / 2,
          y: node.y + node.height / 2,
        },
        detourEntries: detourCount.current,
      },
    });
    showFeedback('다른 길로 실제로 걸었어요. 정류장 표지를 다시 찾아요.', timeDelta, 'orange');
  };

  const handleComplete = () => {
    if (completed.current) return;
    completed.current = true;
    const timeDelta = bonHighleeScenario.commute.durations.walkToStop;
    const departureMinutes =
      state.clock?.actualDepartureMinutes ?? state.clock?.currentMinutes;

    dispatch({
      type: GAME_ACTIONS.COMMIT_ACTION,
      payload: {
        taskId: 'walk-to-stop',
        actionType: 'walk-to-bus-stop',
        label: bonHighleeScenario.commute.startStop.name,
        correct: true,
        timeDelta,
        idempotencyKey: 'walk-to-bus-stop',
      },
    });
    dispatch({
      type: GAME_ACTIONS.SAVE_COMMUTE_START,
      payload: { hasStartedCommute: true },
    });
    dispatch({
      type: GAME_ACTIONS.SET_CLOCK,
      payload: { actualDepartureMinutes: departureMinutes },
    });
    dispatch({
      type: GAME_ACTIONS.SET_NAVIGATION,
      payload: {
        mapId: commuteNavigationMap.id,
        position: {
          x: commuteNavigationMap.goal.x,
          y: commuteNavigationMap.goal.y,
        },
        completed: true,
      },
    });
    dispatch({
      type: GAME_ACTIONS.UPDATE_GAME_STATE,
      payload: {
        commuteProgress: {
          ...state.commuteProgress,
          directionConfirmed: true,
          reachedBusStop: true,
        },
      },
    });
    dispatch({
      type: GAME_ACTIONS.COMPLETE_TASK,
      payload: {
        taskId: 'walk-to-stop',
        actionType: 'arrive-bus-stop',
        correct: true,
      },
    });
    showFeedback('버스 정류장에 도착했어요.', timeDelta, 'green');
    window.setTimeout(() => goToScreen(SCREEN_IDS.busStop), 850);
  };

  return (
    <SceneFrame
      background={imageAssets.scenes.commuteStart}
      tone="commute"
      testId="commute-screen"
    >
      <MissionBar
        eyebrow="집에서 출발"
        title="버스 정류장까지 걸어가요"
        description="길을 직접 움직이며 정류장 표지를 찾아요."
        studentName={state.selectedStudent?.name}
        targetTime={state.aiPlanInput?.arrivalTime}
        className="absolute left-[3%] right-[3%] top-[2.5%] z-30"
      />
      <GameTimeHUD
        currentTime={state.currentTime}
        targetTime={state.aiPlanInput?.arrivalTime}
        compact
        className="absolute right-[4%] top-[17%] z-40"
      />

      <div className="absolute bottom-[3%] left-[3%] right-[3%] top-[17%] z-20 overflow-hidden rounded-[2.2rem] border-[4px] border-white/85 bg-white/32 shadow-2xl backdrop-blur-[1px]">
        <NavigationStage
          map={commuteNavigationMap}
          student={state.selectedStudent}
          supportProfileId={profile.id}
          hintActive={hintOpen}
          onMove={(position, movement) =>
            dispatch({
              type: GAME_ACTIONS.SET_NAVIGATION,
              payload: {
                mapId: commuteNavigationMap.id,
                position,
                facing: movement.facing,
              },
            })
          }
          onDetour={handleDetour}
          onComplete={handleComplete}
        />
      </div>

      <AIHintCharacter
        className="bottom-[2%] left-[2%]"
        message={getScreenHint('commute')}
        tts={profile.ttsCore}
        onOpen={() => {
          setHintOpen(true);
          dispatch({
            type: GAME_ACTIONS.RECORD_INTERACTION,
            payload: {
              taskId: 'stop-direction',
              actionType: 'open-direction-hint',
              hintLevel: 1,
            },
          });
        }}
        onClose={() => setHintOpen(false)}
      />
      <ActionFeedback {...feedback} className="bottom-[15%] left-[37%]" />
    </SceneFrame>
  );
}
