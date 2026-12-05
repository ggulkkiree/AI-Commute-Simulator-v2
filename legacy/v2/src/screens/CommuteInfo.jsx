import { useEffect, useMemo } from 'react';
import ActionDock from '../components/ActionDock.jsx';
import AIHintCharacter from '../components/AIHintCharacter.jsx';
import IllustrationIcon from '../components/IllustrationIcon.jsx';
import MissionBar from '../components/MissionBar.jsx';
import PrimaryButton from '../components/PrimaryButton.jsx';
import SceneFrame from '../components/SceneFrame.jsx';
import { GAME_ACTIONS } from '../context/gameActions.js';
import { useGame } from '../context/GameContext.jsx';
import { commuteConfig } from '../data/commute.js';
import { imageAssets } from '../data/imageAssets.js';
import { getScreenHint } from '../data/hints.js';
import { SCREEN_IDS } from '../data/screenIds.js';
import {
  calculateCommutePlan,
  getRequiredItemsForWeather,
} from '../data/scenarios/bonHighlee.js';

const WEATHER_OPTIONS = ['맑음', '비', '더움', '추움'];
function randomWeather() {
  return WEATHER_OPTIONS[Math.floor(Math.random() * WEATHER_OPTIONS.length)];
}

export default function CommuteInfo() {
  const { state, dispatch, goToScreen } = useGame();
  const target =
    state.targetArrivalTime ?? commuteConfig.defaultTargetArrivalTime;
  const weather = WEATHER_OPTIONS.includes(state.weather) ? state.weather : '맑음';
  const plan = useMemo(
    () => calculateCommutePlan({ arrivalTime: target, weather }),
    [target, weather],
  );
  const requiredItems = getRequiredItemsForWeather(weather);
  const route = [
    ['home', '우리 집', plan.walkToStopMinutes],
    ['stop', commuteConfig.startStop, plan.learningWaitMinutes],
    ['bus', `${commuteConfig.busNumber}번`, plan.busMinutes],
    ['office', '본앤하이리', plan.walkToDestinationMinutes],
  ];
  const narration = getScreenHint('commuteInfo', {
    targetTime: target,
    baseMinutes: plan.baseTravelMinutes,
    waitMinutes: plan.learningWaitMinutes,
    scenarioMinutes: plan.scenarioTravelMinutes,
  });

  useEffect(() => {
    if (WEATHER_OPTIONS.includes(state.weather)) return;
    dispatch({
      type: GAME_ACTIONS.UPDATE_GAME_STATE,
      payload: { weather: randomWeather() },
    });
  }, [dispatch, state.weather]);

  const continueToPlan = () => {
    dispatch({
      type: GAME_ACTIONS.UPDATE_GAME_STATE,
      payload: { targetArrivalTime: target, weather },
    });
    goToScreen(SCREEN_IDS.aiPlanInput);
  };

  return (
    <SceneFrame
      background={imageAssets.scenes.commuteInfo}
      tone="commute"
      testId="commute-info"
    >
      <MissionBar
        studentName={state.selectedStudent?.name}
        eyebrow="오늘의 출근 정보"
        title="오늘의 출근 정보를 확인해요"
        description="곧 AI에게 알려 줄 출근 시간, 정류장, 버스 번호를 기억해요."
        targetTime={target}
        className="commute-info__mission absolute left-[3.5%] right-[3.5%] top-[3%] z-30"
      />

      <div className="commute-info__board ui-panel absolute bottom-[16%] left-[3.5%] right-[3.5%] top-[20%] z-20 p-[1.7%]">
        <div className="grid h-[27%] grid-cols-3 gap-[1.3%]">
          {[
            ['office', '출근 시간', target, 'bg-orange-50 border-orange-200'],
            ['weather', '오늘 날씨', weather, 'bg-sky-50 border-sky-200'],
            ['bus', '탈 버스', `${commuteConfig.busNumber}번`, 'bg-violet-50 border-violet-200'],
          ].map(([icon, label, value, tone]) => (
            <div
              key={label}
              className={`flex items-center gap-[6%] rounded-[1.5rem] border-[3px] p-[6%] ${tone}`}
            >
              <IllustrationIcon name={icon} size="lg" decorative />
              <div>
                <p className="text-[clamp(12px,.9vw,16px)] font-extrabold text-slate-600">
                  {label}
                </p>
                <p className="mt-1 text-[clamp(22px,2vw,36px)] font-black text-slate-950">
                  {value}
                </p>
              </div>
            </div>
          ))}
        </div>

        <div className="mt-[1.4%] h-[42%] rounded-[1.7rem] border-[3px] border-sky-200 bg-sky-50/94 p-[1.6%]">
          <div className="flex items-center justify-between">
            <p className="mini-label">출근 경로와 시간</p>
            <div className="flex gap-2 text-[clamp(11px,.8vw,15px)] font-black">
              <span className="rounded-full bg-white px-3 py-1 text-sky-800">기본 이동 {plan.baseTravelMinutes}분</span>
              <span className="rounded-full bg-amber-100 px-3 py-1 text-amber-900">버스 기다리기 {plan.learningWaitMinutes}분</span>
              <span className="rounded-full bg-blue-700 px-3 py-1 text-white">출근길 {plan.scenarioTravelMinutes}분</span>
            </div>
          </div>
          <div className="mt-[1.5%] flex items-center justify-between">
            {route.map(([icon, label, minutes], index) => (
              <div key={label} className="contents">
                <div className="flex min-w-0 flex-col items-center text-center">
                  <IllustrationIcon name={icon} size="lg" decorative />
                  <strong className="mt-2 max-w-[9rem] truncate text-[clamp(13px,1vw,18px)] font-black text-slate-900">
                    {label}
                  </strong>
                  <span className={`mt-1 rounded-full px-3 py-1 text-xs font-black ${index === 1 ? 'bg-amber-100 text-amber-900' : 'bg-white text-sky-800'}`}>
                    {index === 1 ? `대기 ${minutes}분` : `${minutes}분`}
                  </span>
                </div>
                {index < route.length - 1 ? (
                  <div className="mx-[1%] h-1 flex-1 rounded-full bg-blue-300">
                    <span className="block h-full w-2/3 rounded-full bg-blue-600" />
                  </div>
                ) : null}
              </div>
            ))}
          </div>
        </div>

        <div className="mt-[1.4%] flex h-[25%] items-center gap-[2%] rounded-[1.6rem] border-[3px] border-amber-200 bg-amber-50 p-[1.3%]">
          <div className="shrink-0">
            <p className="mini-label text-amber-700">출근 준비물</p>
            <p className="mt-1 text-[clamp(13px,1vw,18px)] font-bold text-slate-600">
              오늘 날씨에 맞게 챙겨요
            </p>
          </div>
          <div className="grid flex-1 grid-cols-4 gap-[1%]">
            {requiredItems.map((item) => (
              <div
                key={item}
                className="flex min-w-0 items-center gap-2 rounded-xl bg-white px-3 py-2 shadow-sm"
              >
                <IllustrationIcon
                  name={imageAssets.items[item] ?? 'bag'}
                  size="sm"
                  decorative
                />
                <strong className="truncate text-[clamp(12px,.9vw,16px)] font-black">
                  {item}
                </strong>
              </div>
            ))}
          </div>
        </div>
      </div>

      <ActionDock
        floating
        className="absolute bottom-[3%] left-[3.5%] right-[3.5%] z-30"
        align="end"
      >
        <PrimaryButton className="min-w-[24rem]" onClick={continueToPlan}>
          출근 계획하기
        </PrimaryButton>
      </ActionDock>
      <AIHintCharacter
        className="bottom-[2.5%] left-[3%]"
        message={narration}
        tts
      />
    </SceneFrame>
  );
}
