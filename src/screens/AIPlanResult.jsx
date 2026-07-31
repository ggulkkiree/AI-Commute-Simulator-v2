import ActionDock from '../components/ActionDock.jsx';
import AIHintCharacter from '../components/AIHintCharacter.jsx';
import IllustrationIcon from '../components/IllustrationIcon.jsx';
import MissionBar from '../components/MissionBar.jsx';
import PrimaryButton from '../components/PrimaryButton.jsx';
import SceneFrame from '../components/SceneFrame.jsx';
import SpeakButton from '../components/SpeakButton.jsx';
import { GAME_ACTIONS } from '../context/gameActions.js';
import { useGame } from '../context/GameContext.jsx';
import { imageAssets } from '../data/imageAssets.js';
import { getScreenHint } from '../data/hints.js';
import {
  bonHighleeScenario,
  calculateCommutePlan,
} from '../data/scenarios/bonHighlee.js';
import { getSupportProfile } from '../data/supportProfiles.js';
import { SCREEN_IDS } from '../data/screenIds.js';

export default function AIPlanResult() {
  const { state, dispatch, goToScreen } = useGame();
  const profile = getSupportProfile(state.studentLevel);
  const input = state.aiPlanInput;
  const plan = input?.arrivalTime ? calculateCommutePlan(input) : null;

  if (!plan) {
    return (
      <SceneFrame background={imageAssets.scenes.plan} tone="sky">
        <div className="ui-panel absolute left-[24%] right-[24%] top-[27%] p-[4%] text-center">
          <IllustrationIcon name="warning" size="xl" decorative />
          <h1 className="screen-title mt-4">계산할 출근 정보가 없어요</h1>
          <PrimaryButton className="mt-7" onClick={() => goToScreen(SCREEN_IDS.aiPlanInput)}>
            입력 화면으로 돌아가기
          </PrimaryButton>
        </div>
      </SceneFrame>
    );
  }

  const narration = `출근 시간은 ${input.arrivalTime}입니다. ${plan.recommendedWakeUpTime}에 일어나고, ${plan.recommendedLeaveHomeTime}에 출발해 ${plan.recommendedBoardingTime}에 ${plan.busNumber}번 버스를 탑니다. 본앤하이리 도착은 ${plan.expectedArrivalTime}입니다.`;
  const milestones = [
    ['alarm', '기상', plan.recommendedWakeUpTime],
    ['home', '집에서 출발', plan.recommendedLeaveHomeTime],
    ['bus', `${plan.busNumber}번 탑승`, plan.recommendedBoardingTime],
    ['office', '본앤하이리 도착', plan.expectedArrivalTime],
  ];
  const calculation = [
    ['walk', '집→정류장', bonHighleeScenario.commute.durations.walkToStop],
    ['clock', '버스 기다리기', plan.learningWaitMinutes],
    ['bus', '버스 이동', plan.busMinutes],
    ['walk', '본앤하이리까지', bonHighleeScenario.commute.durations.walkToDestination],
  ];

  const continueFlow = () => {
    dispatch({ type: GAME_ACTIONS.SAVE_AI_PLAN_RESULT, payload: plan });
    dispatch({
      type: GAME_ACTIONS.UPDATE_GAME_STATE,
      payload: { planValidation: { completed: true, requiredFields: profile.aiFields } },
    });
    goToScreen(SCREEN_IDS.eveningPreparation);
  };

  return (
    <SceneFrame
      background={imageAssets.scenes.plan}
      tone="sky"
      testId="ai-plan-result"
    >
      <MissionBar
        studentName={state.selectedStudent?.name}
        eyebrow="나의 출근 계획"
        title="시간에 맞춘 출근 계획이 완성됐어요"
        description="기상부터 본앤하이리 도착까지 시간의 순서를 확인해요."
        targetTime={input.arrivalTime}
        className="ai-plan-result__mission absolute left-[3.5%] right-[3.5%] top-[3%] z-30"
      />

      <div className="ai-plan-result__board ui-panel absolute bottom-[16%] left-[3.5%] right-[3.5%] top-[20%] z-20 p-[1.7%]">
        <div className="flex h-[48%] items-center rounded-[1.8rem] border-[3px] border-sky-200 bg-sky-50/94 px-[3%]">
          {milestones.map(([icon, label, value], index) => (
            <div key={label} className="contents">
              <div className="flex min-w-[18%] flex-col items-center text-center">
                <IllustrationIcon name={icon} size="xl" decorative />
                <strong className="mt-2 text-[clamp(14px,1.05vw,19px)] font-black text-slate-950">
                  {label}
                </strong>
                <span className="mt-1 rounded-full bg-white px-4 py-1 text-[clamp(18px,1.45vw,26px)] font-black text-blue-800 shadow-sm">
                  {value}
                </span>
                <SpeakButton
                  text={`${label} ${value}`}
                  label="듣기"
                  className="mt-2 !min-h-9 !px-3 !py-1 !text-xs"
                />
              </div>
              {index < milestones.length - 1 ? (
                <div className="relative h-1 flex-1 bg-blue-300">
                  <span className="absolute -right-1 -top-1.5 h-4 w-4 rotate-45 border-r-4 border-t-4 border-blue-500" />
                </div>
              ) : null}
            </div>
          ))}
        </div>

        <div className="mt-[2%] grid h-[25%] grid-cols-4 gap-[1.2%]">
          {calculation.map(([icon, label, minutes]) => (
            <div
              key={label}
              className="flex items-center gap-3 rounded-[1.25rem] border-2 border-amber-200 bg-amber-50 p-[5%]"
            >
              <IllustrationIcon name={icon} size="sm" decorative />
              <div>
                <p className="text-[clamp(11px,.8vw,14px)] font-bold text-slate-600">{label}</p>
                <p className="text-[clamp(17px,1.25vw,23px)] font-black">{minutes}분</p>
              </div>
            </div>
          ))}
        </div>

        <div className="mt-[2%] flex h-[21%] items-center gap-[1.2%] rounded-[1.4rem] border-2 border-emerald-200 bg-emerald-50 px-[2%]">
          <p className="mini-label text-emerald-800">출근 준비물</p>
          {plan.requiredItems.map((item) => (
            <div
              key={item}
              className="flex items-center gap-2 rounded-full bg-white px-4 py-2 font-black shadow-sm"
            >
              <IllustrationIcon name={imageAssets.items[item] ?? 'bag'} size="sm" decorative />
              {item}
              <SpeakButton
                text={item}
                label="듣기"
                className="!min-h-8 !border-0 !px-2 !py-1 !text-xs !shadow-none"
              />
            </div>
          ))}
          <div className="ml-auto grid gap-1 text-right text-[clamp(12px,.85vw,15px)] font-black">
            <span>기본 이동 {plan.baseTravelMinutes}분</span>
            <span>버스 기다리기 {plan.learningWaitMinutes}분</span>
            <strong className="text-[clamp(17px,1.2vw,22px)] text-emerald-900">출근길 {plan.scenarioTravelMinutes}분</strong>
          </div>
        </div>
      </div>

      <ActionDock
        floating
        className="absolute bottom-[3%] left-[3.5%] right-[3.5%] z-30"
        align="end"
      >
        <PrimaryButton className="min-w-[24rem]" onClick={continueFlow}>
          이 계획으로 준비하기
        </PrimaryButton>
      </ActionDock>
      <AIHintCharacter
        className="bottom-[2.5%] left-[2.8%]"
        message={getScreenHint('aiPlanResult', {
          targetTime: input.arrivalTime,
          expectedArrivalTime: plan.expectedArrivalTime,
        })}
        tts={profile.ttsCore}
      />
    </SceneFrame>
  );
}
