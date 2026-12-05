import { useMemo, useState } from 'react';
import ActionDock from '../components/ActionDock.jsx';
import AIHintCharacter from '../components/AIHintCharacter.jsx';
import ActionFeedback from '../components/ActionFeedback.jsx';
import IllustrationIcon from '../components/IllustrationIcon.jsx';
import MissionBar from '../components/MissionBar.jsx';
import PrimaryButton from '../components/PrimaryButton.jsx';
import SceneFrame from '../components/SceneFrame.jsx';
import { GAME_ACTIONS } from '../context/gameActions.js';
import { useGame } from '../context/GameContext.jsx';
import { createBagItemOptions } from '../data/bagItems.js';
import { imageAssets } from '../data/imageAssets.js';
import { getScreenHint } from '../data/hints.js';
import { SCREEN_IDS } from '../data/screenIds.js';
import { getSupportProfile } from '../data/supportProfiles.js';

export default function EveningBagCheck() {
  const { state, dispatch, goToScreen } = useGame();
  const required = state.aiPlanResult?.requiredItems ?? [];
  const profile = getSupportProfile(state.studentLevel);
  const saved =
    state.eveningPackedItems?.length > 0
      ? state.eveningPackedItems
      : state.studentChoices?.eveningCheckedItems ?? [];
  const [selected, setSelected] = useState(saved);
  const [feedback, setFeedback] = useState('');
  const [feedbackNonce, setFeedbackNonce] = useState(0);
  const [lastPacked, setLastPacked] = useState('');
  const selectedSet = useMemo(() => new Set(selected), [selected]);
  const options = useMemo(
    () =>
      createBagItemOptions(required).slice(
        0,
        required.length + profile.bagDistractorCount,
      ),
    [profile.bagDistractorCount, required],
  );
  const chosenRequired = required.filter((item) => selectedSet.has(item)).length;

  const choose = (item) => {
    const correct = required.includes(item);
    dispatch({
      type: GAME_ACTIONS.RECORD_INTERACTION,
      payload: {
        taskId: 'evening-bag',
        actionType: 'select-item',
        value: item,
        correct,
      },
    });
    if (!correct) {
      setFeedback(`${item}은 오늘 꼭 필요한 준비물이 아니에요.`);
      setFeedbackNonce((value) => value + 1);
      return;
    }
    setSelected((previous) =>
      previous.includes(item)
        ? previous.filter((candidate) => candidate !== item)
        : [...previous, item],
    );
    setLastPacked(item);
    setFeedback(`${item}을 가방에 넣었어요.`);
    setFeedbackNonce((value) => value + 1);
  };

  const complete = () => {
    if (selected.length === 0) {
      setFeedback('미리 준비할 물건을 한 가지 이상 골라보세요.');
      return;
    }
    required
      .filter((item) => !selectedSet.has(item))
      .forEach((item) =>
        dispatch({
          type: GAME_ACTIONS.RECORD_INTERACTION,
          payload: {
            taskId: 'evening-bag',
            actionType: 'leave-item-for-morning',
            value: item,
            correct: false,
          },
        }),
      );
    dispatch({
      type: GAME_ACTIONS.SAVE_EVENING_BAG_CHECK,
      payload: { eveningBagChecked: true, eveningCheckedItems: selected },
    });
    dispatch({
      type: GAME_ACTIONS.UPDATE_GAME_STATE,
      payload: { eveningPackedItems: selected },
    });
    dispatch({
      type: GAME_ACTIONS.COMPLETE_TASK,
      payload: {
        taskId: 'evening-bag',
        actionType: 'complete-evening-bag',
        correct: true,
      },
    });
    goToScreen(SCREEN_IDS.alarmSetup);
  };

  if (required.length === 0) {
    return (
      <SceneFrame background={imageAssets.scenes.evening} tone="evening">
        <div className="ui-panel absolute left-[24%] right-[24%] top-[28%] p-[4%] text-center">
          <h1 className="screen-title">AI 계획에서 준비물을 먼저 확인해요</h1>
          <PrimaryButton className="mt-7" onClick={() => goToScreen(SCREEN_IDS.aiPlanResult)}>
            AI 계획 보기
          </PrimaryButton>
        </div>
      </SceneFrame>
    );
  }

  return (
    <SceneFrame background={imageAssets.scenes.evening} tone="evening" testId="evening-bag-check">
      <MissionBar
        studentName={state.selectedStudent?.name}
        eyebrow="전날 가방"
        title="내일 필요한 물건을 미리 골라요"
        description="날씨와 출근길을 생각해 가방에 넣을 물건을 판단해요."
        targetTime={state.aiPlanInput?.arrivalTime}
        className="evening-bag__mission absolute left-[3.5%] right-[3.5%] top-[3%] z-30"
      />

      <div className="absolute bottom-[16%] left-[3.5%] top-[21%] z-20 flex w-[24%] flex-col items-center justify-center rounded-[2rem] border-[3px] border-white/75 bg-indigo-950/72 p-[2%] text-center text-white shadow-2xl backdrop-blur">
        <IllustrationIcon name="bag" size="xl" decorative className="!h-32 !w-32" />
        <h2 className="mt-4 text-[clamp(22px,2vw,34px)] font-black">내 출근 가방</h2>
        <p className="mt-2 font-bold text-indigo-100">오늘 날씨는 {state.weather}</p>
        <div className="mt-5 flex min-h-20 flex-wrap justify-center gap-2 rounded-2xl bg-white/12 p-3">
          {selected.map((item) => (
            <span key={item} className={`flex items-center gap-1 rounded-full bg-white px-3 py-2 font-black text-slate-900 ${item === lastPacked ? 'bag-item-fly' : ''}`}>
              <IllustrationIcon name={imageAssets.items[item] ?? 'bag'} size="sm" decorative />
              {item}
            </span>
          ))}
        </div>
        <strong className="mt-5 rounded-full bg-emerald-500 px-5 py-2">
          준비 {chosenRequired} / {required.length}
        </strong>
      </div>

      <div className="evening-bag__choices ui-panel absolute bottom-[16%] left-[29%] right-[3.5%] top-[21%] z-20 p-[1.6%]">
        <div className="grid h-full grid-cols-3 gap-[1.6%]">
          {options.map((item) => {
            const active = selectedSet.has(item);
            return (
              <button
                key={item}
                type="button"
                onClick={() => choose(item)}
                aria-pressed={active}
                className={`relative flex min-h-0 flex-col items-center justify-center rounded-[1.7rem] border-[4px] p-[5%] text-center shadow-md transition hover:-translate-y-1 focus-visible:outline-none focus-visible:ring-4 ${
                  active
                    ? 'border-emerald-500 bg-emerald-50 ring-4 ring-emerald-100'
                    : 'border-amber-200 bg-white/96 hover:border-sky-300'
                }`}
              >
                <IllustrationIcon
                  name={imageAssets.items[item] ?? 'bag'}
                  size="xl"
                  decorative
                />
                <strong className="mt-4 text-[clamp(18px,1.55vw,28px)] font-black text-slate-950">
                  {item}
                </strong>
                <span className={`mt-3 rounded-full px-4 py-1 text-sm font-black ${active ? 'bg-emerald-600 text-white' : 'bg-slate-100 text-slate-600'}`}>
                  {active ? '가방에 준비됨' : '눌러서 고르기'}
                </span>
              </button>
            );
          })}
        </div>
      </div>

      <ActionFeedback
        className="bottom-[13%] left-[38%]"
        message={feedback}
        tone={feedback.includes('아니에요') ? 'rose' : 'green'}
        nonce={feedbackNonce}
      />

      <ActionDock floating className="absolute bottom-[3%] left-[3.5%] right-[3.5%] z-30" align="end">
        <PrimaryButton disabled={selected.length === 0} className="min-w-[22rem]" onClick={complete}>
          전날 가방 준비 완료
        </PrimaryButton>
      </ActionDock>
      <AIHintCharacter
        className="bottom-[2.5%] left-[2.8%]"
        message={getScreenHint('eveningBag', { weather: state.weather })}
        tts={profile.ttsCore}
      />
    </SceneFrame>
  );
}
