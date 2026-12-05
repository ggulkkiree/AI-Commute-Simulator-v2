import { useCallback, useMemo, useState } from 'react';
import ActionDock from '../components/ActionDock.jsx';
import AIHintCharacter from '../components/AIHintCharacter.jsx';
import GameTimeHUD from '../components/GameTimeHUD.jsx';
import IllustrationIcon from '../components/IllustrationIcon.jsx';
import MissionBar from '../components/MissionBar.jsx';
import PrimaryButton from '../components/PrimaryButton.jsx';
import SceneFrame from '../components/SceneFrame.jsx';
import SceneSequence from '../components/SceneSequence.jsx';
import StudentVisual from '../components/StudentVisual.jsx';
import { GAME_ACTIONS } from '../context/gameActions.js';
import { useGame } from '../context/GameContext.jsx';
import { createBagItemOptions } from '../data/bagItems.js';
import { imageAssets } from '../data/imageAssets.js';
import { getScreenHint } from '../data/hints.js';
import { bonHighleeScenario } from '../data/scenarios/bonHighlee.js';
import { bagDepartureSequence } from '../data/sceneSequences.js';
import { SCREEN_IDS } from '../data/screenIds.js';
import { getSupportProfile } from '../data/supportProfiles.js';

export default function BagPacking() {
  const { state, dispatch, goToScreen } = useGame();
  const required = state.aiPlanResult?.requiredItems ?? [];
  const evening = state.eveningPackedItems ?? [];
  const profile = getSupportProfile(state.studentLevel);
  const [selected, setSelected] = useState(
    state.studentChoices?.selectedItems?.length > 0
      ? state.studentChoices.selectedItems
      : evening,
  );
  const [feedback, setFeedback] = useState('');
  const [leaving, setLeaving] = useState(false);
  const selectedSet = useMemo(() => new Set(selected), [selected]);
  const missing = required.filter((item) => !selectedSet.has(item));
  const options = createBagItemOptions(required).slice(
    0,
    required.length + profile.bagDistractorCount,
  );

  const supplement = (items) => {
    const additions = items.filter((item) => !selectedSet.has(item));
    if (additions.length === 0) return;
    const next = [...selected, ...additions];
    setSelected(next);
    dispatch({
      type: GAME_ACTIONS.SAVE_BAG_ITEMS,
      payload: { selectedItems: next },
    });
    if (!state.completedTasks?.['bag-supplement']) {
      dispatch({
        type: GAME_ACTIONS.COMMIT_ACTION,
        payload: {
          taskId: 'bag-supplement',
          actionType: 'fetch-missing-items',
          label: additions.join(', '),
          correct: true,
          timeDelta: bonHighleeScenario.commute.durations.bagSupplement,
          idempotencyKey: 'bag-supplement',
        },
      });
      dispatch({
        type: GAME_ACTIONS.COMPLETE_TASK,
        payload: {
          taskId: 'bag-supplement',
          actionType: 'complete-bag-supplement',
          correct: true,
        },
      });
    }
    setFeedback(`${additions.join(', ')}을 가져와 가방에 넣었어요.`);
  };

  const choose = (item) => {
    const correct = required.includes(item);
    dispatch({
      type: GAME_ACTIONS.RECORD_INTERACTION,
      payload: {
        taskId: 'morning-bag',
        actionType: 'select-item',
        value: item,
        correct,
      },
    });
    if (!correct) {
      setFeedback(`${item}은 오늘 꼭 필요한 물건이 아니에요.`);
      return;
    }
    supplement([item]);
  };

  const continueFlow = () => {
    if (missing.length > 0) {
      setFeedback('빠진 준비물을 보완한 뒤 출발할 수 있어요.');
      return;
    }
    setLeaving(true);
  };

  const finishLeaving = useCallback(() => {
    dispatch({
      type: GAME_ACTIONS.SAVE_BAG_ITEMS,
      payload: { selectedItems: selected },
    });
    dispatch({
      type: GAME_ACTIONS.COMPLETE_TASK,
      payload: {
        taskId: 'morning-bag',
        actionType: 'complete-morning-bag',
        correct: true,
      },
    });
    goToScreen(SCREEN_IDS.commuteScreen);
  }, [dispatch, goToScreen, selected]);

  return (
    <SceneFrame background={imageAssets.scenes.morning} tone="morning" testId="bag-packing">
      <MissionBar
        studentName={state.selectedStudent?.name}
        eyebrow="아침 가방"
        title="전날 준비한 가방을 확인해요"
        description="같은 물건을 다시 고르지 않고 빠진 물건만 보완해요."
        targetTime={state.aiPlanInput?.arrivalTime}
        currentTime={state.currentTime}
        className="bag-packing__mission absolute left-[3.5%] right-[3.5%] top-[3%] z-30"
      />
      <GameTimeHUD
        currentTime={state.currentTime}
        targetTime={state.aiPlanInput?.arrivalTime}
        compact
        className="absolute right-[4%] top-[17%] z-40"
      />

      <div className="bag-packing__summary ui-panel absolute bottom-[16%] left-[3.5%] top-[21%] z-20 w-[30%] p-[1.6%]">
        <div className="flex items-center gap-4">
          <IllustrationIcon name="bag" size="lg" decorative />
          <div>
            <p className="mini-label">전날 준비한 물건</p>
            <p className="mt-1 text-[clamp(22px,2vw,34px)] font-black">{evening.length}개</p>
          </div>
        </div>
        <div className="mt-[4%] grid grid-cols-2 gap-2">
          {required.map((item) => {
            const ready = selectedSet.has(item);
            return (
              <div key={item} className={`flex min-w-0 items-center gap-2 rounded-[1.1rem] border-2 px-3 py-2 ${ready ? 'border-emerald-200 bg-emerald-50' : 'border-amber-200 bg-amber-50'}`}>
                <IllustrationIcon name={imageAssets.items[item] ?? 'bag'} size="sm" decorative />
                <strong className="min-w-0 truncate text-sm font-black">{item}</strong>
                <span className={`ml-auto shrink-0 rounded-full px-2 py-1 text-[10px] font-black ${ready ? 'bg-emerald-600 text-white' : 'bg-amber-200 text-amber-900'}`}>
                  {ready ? '준비됨' : '빠짐'}
                </span>
              </div>
            );
          })}
        </div>
        <div className="relative mt-[4%] h-[36%] rounded-[1.5rem] bg-sky-50">
          <StudentVisual
            student={state.selectedStudent}
            pose="standing"
            outfit="workwear"
            decorative
            className="absolute bottom-0 left-[5%] h-[112%] w-[54%]"
          />
          <IllustrationIcon
            name="bag"
            size="xl"
            decorative
            className="absolute bottom-[12%] right-[8%] !h-24 !w-24"
          />
        </div>
      </div>

      <div className="bag-packing__choices ui-panel absolute bottom-[16%] left-[35.5%] right-[3.5%] top-[21%] z-20 p-[1.6%]">
        {missing.length === 0 ? (
          <div className="flex h-full flex-col items-center justify-center rounded-[1.8rem] border-[4px] border-emerald-300 bg-emerald-50 text-center">
            <IllustrationIcon name="check" size="xl" decorative className="!h-28 !w-28 !text-emerald-700" />
            <h2 className="mt-5 text-[clamp(28px,2.6vw,46px)] font-black text-emerald-900">가방 준비 완료</h2>
            <p className="mt-3 text-lg font-bold text-slate-600">전날의 준비가 아침까지 잘 이어졌어요.</p>
          </div>
        ) : (
          <>
            <p className="mini-label">가져올 물건을 선택해요</p>
            <div className="mt-[2%] grid h-[78%] grid-cols-3 gap-[2%]">
              {options.map((item) => (
                <button
                  key={item}
                  type="button"
                  onClick={() => choose(item)}
                  className="flex min-h-0 flex-col items-center justify-center rounded-[1.6rem] border-[4px] border-amber-200 bg-white p-[5%] shadow-md transition hover:-translate-y-1 hover:border-sky-300"
                >
                  <IllustrationIcon name={imageAssets.items[item] ?? 'bag'} size="xl" decorative />
                  <strong className="mt-3 text-[clamp(17px,1.4vw,25px)] font-black">{item}</strong>
                </button>
              ))}
            </div>
            {profile.autoCompleteBag ? (
              <PrimaryButton variant="blue" className="mt-3 w-full" onClick={() => supplement(missing)}>
                안내 받고 빠진 물건 챙기기
              </PrimaryButton>
            ) : null}
          </>
        )}
      </div>

      {feedback ? (
        <p className="ui-panel absolute bottom-[13%] left-[38%] right-[6%] z-40 px-5 py-3 text-center font-black text-amber-900" role="status">
          {feedback}
        </p>
      ) : null}

      <ActionDock floating className="absolute bottom-[3%] left-[3.5%] right-[3.5%] z-30" align="end">
        <PrimaryButton disabled={missing.length > 0} className="min-w-[20rem]" onClick={continueFlow}>
          출근하러 가기
        </PrimaryButton>
      </ActionDock>
      <AIHintCharacter
        className="bottom-[2.5%] left-[2.8%]"
        message={getScreenHint('bag', { missingCount: missing.length })}
        tts={profile.ttsCore}
      />
      <SceneSequence
        active={leaving}
        frameDuration={800}
        frames={bagDepartureSequence}
        onComplete={finishLeaving}
      />
    </SceneFrame>
  );
}
