import { useRef, useState } from 'react';
import AIHintCharacter from '../components/AIHintCharacter.jsx';
import ActionFeedback from '../components/ActionFeedback.jsx';
import GameTimeHUD from '../components/GameTimeHUD.jsx';
import NavigationStage from '../components/NavigationStage.jsx';
import SafeImage from '../components/SafeImage.jsx';
import SceneFrame from '../components/SceneFrame.jsx';
import { GAME_ACTIONS } from '../context/gameActions.js';
import { useGame } from '../context/GameContext.jsx';
import { imageAssets } from '../data/imageAssets.js';
import { getScreenHint } from '../data/hints.js';
import { destinationNavigationMap } from '../data/navigationMaps.js';
import { bonHighleeScenario } from '../data/scenarios/bonHighlee.js';
import { SCREEN_IDS } from '../data/screenIds.js';
import { getSupportProfile } from '../data/supportProfiles.js';

export default function DestinationMap() {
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

  const showFeedback = (message, timeDelta, tone) =>
    setFeedback((previous) => ({
      message,
      timeDelta,
      tone,
      nonce: previous.nonce + 1,
    }));

  const handleDetour = (node) => {
    detourCount.current += 1;
    const timeDelta =
      bonHighleeScenario.commute.durations.wrongDestinationWalk;
    const previousAttempts = state.studentChoices?.destinationAttempts ?? [];
    dispatch({
      type: GAME_ACTIONS.SAVE_DESTINATION_ARRIVAL,
      payload: {
        destinationAttempts: [
          ...previousAttempts,
          {
            destinationId: node.id,
            destinationName: node.label,
            isTargetDestination: false,
            moved: true,
            timeDelta,
          },
        ],
      },
    });
    dispatch({
      type: GAME_ACTIONS.COMMIT_ACTION,
      payload: {
        taskId: 'destination',
        actionType: 'walk-to-wrong-destination',
        label: node.label,
        value: node.id,
        correct: false,
        timeDelta,
        idempotencyKey: `destination-detour-${node.id}-${detourCount.current}`,
      },
    });
    showFeedback(`${node.label}까지 실제로 걸어왔어요. 본앤하이리 간판을 다시 찾아요.`, timeDelta, 'orange');
  };

  const handleComplete = () => {
    if (completed.current) return;
    completed.current = true;
    const timeDelta =
      bonHighleeScenario.commute.durations.walkToDestination;
    const previousAttempts = state.studentChoices?.destinationAttempts ?? [];
    dispatch({
      type: GAME_ACTIONS.SAVE_DESTINATION_ARRIVAL,
      payload: {
        hasReachedDestinationArea: true,
        selectedDestinationId: 'company',
        selectedDestinationName: '본앤하이리',
        destinationAttempts: [
          ...previousAttempts,
          {
            destinationId: 'company',
            destinationName: '본앤하이리',
            isTargetDestination: true,
            moved: true,
            timeDelta,
          },
        ],
      },
    });
    dispatch({
      type: GAME_ACTIONS.COMMIT_ACTION,
      payload: {
        taskId: 'destination',
        actionType: 'walk-to-company',
        label: '본앤하이리까지 걷기',
        value: 'company',
        correct: true,
        timeDelta,
        idempotencyKey: 'walk-to-company',
      },
    });
    dispatch({
      type: GAME_ACTIONS.SET_CLOCK,
      payload: {
        actualArrivalMinutes:
          Number(state.clock?.currentMinutes ?? 0) + timeDelta,
      },
    });
    dispatch({
      type: GAME_ACTIONS.SET_NAVIGATION,
      payload: {
        mapId: destinationNavigationMap.id,
        position: {
          x: destinationNavigationMap.goal.x,
          y: destinationNavigationMap.goal.y,
        },
        completed: true,
      },
    });
    dispatch({
      type: GAME_ACTIONS.UPDATE_GAME_STATE,
      payload: {
        commuteProgress: {
          ...state.commuteProgress,
          reachedDestination: true,
        },
      },
    });
    dispatch({
      type: GAME_ACTIONS.COMPLETE_TASK,
      payload: {
        taskId: 'destination',
        actionType: 'complete-destination',
        correct: true,
      },
    });
    showFeedback('본앤하이리에 도착했어요.', timeDelta, 'green');
    window.setTimeout(() => goToScreen(SCREEN_IDS.resultCutscene), 850);
  };

  return (
    <SceneFrame tone="commute" testId="destination-map">
      <SafeImage
        src={imageAssets.scenes.destination}
        decorative
        className="pointer-events-none absolute inset-0 h-full w-full object-cover"
        fallbackClassName="absolute inset-0 bg-gradient-to-br from-sky-200 via-emerald-100 to-amber-100"
      />
      <div className="absolute inset-0 bg-gradient-to-t from-slate-950/25 via-transparent to-sky-950/10" />

      <header className="absolute left-[3%] right-[3%] top-[2.5%] z-30 flex items-center justify-between rounded-[2rem] border-[3px] border-white/85 bg-white/90 px-[2%] py-[1%] shadow-xl backdrop-blur">
        <div>
          <p className="mini-label">
            {bonHighleeScenario.commute.destinationStop.name} 정류장
          </p>
          <h1 className="screen-title mt-1">본앤하이리까지 마지막 길을 찾아요</h1>
        </div>
        <GameTimeHUD
          currentTime={state.currentTime}
          targetTime={state.aiPlanInput?.arrivalTime}
          compact
        />
      </header>

      <div className="absolute bottom-[3%] left-[3%] right-[3%] top-[17%] z-20 overflow-hidden rounded-[2.2rem] border-[4px] border-white/85 bg-white/28 shadow-2xl backdrop-blur-[1px]">
        <NavigationStage
          map={destinationNavigationMap}
          student={state.selectedStudent}
          supportProfileId={profile.id}
          hintActive={hintOpen}
          onMove={(position, movement) =>
            dispatch({
              type: GAME_ACTIONS.SET_NAVIGATION,
              payload: {
                mapId: destinationNavigationMap.id,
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
        message={getScreenHint('destination')}
        tts={profile.ttsCore}
        onOpen={() => {
          setHintOpen(true);
          dispatch({
            type: GAME_ACTIONS.RECORD_INTERACTION,
            payload: {
              taskId: 'destination',
              actionType: 'open-destination-hint',
              hintLevel: 1,
            },
          });
        }}
        onClose={() => setHintOpen(false)}
      />
      <ActionFeedback {...feedback} className="bottom-[15%] left-[34%]" />
    </SceneFrame>
  );
}
