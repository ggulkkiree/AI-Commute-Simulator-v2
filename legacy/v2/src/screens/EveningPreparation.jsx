import ActionDock from '../components/ActionDock.jsx';
import AIHintCharacter from '../components/AIHintCharacter.jsx';
import IllustrationIcon from '../components/IllustrationIcon.jsx';
import MissionBar from '../components/MissionBar.jsx';
import PrimaryButton from '../components/PrimaryButton.jsx';
import SceneFrame from '../components/SceneFrame.jsx';
import StudentVisual from '../components/StudentVisual.jsx';
import { useGame } from '../context/GameContext.jsx';
import { imageAssets } from '../data/imageAssets.js';
import { getScreenHint } from '../data/hints.js';
import { SCREEN_IDS } from '../data/screenIds.js';

const steps = [
  ['bag', '가방 준비', '필요한 물건을 미리 골라요.'],
  ['alarm', '알람 설정', '계획에 맞는 기상 시간을 정해요.'],
  ['moon', '잠자기', '준비를 마치고 아침을 기다려요.'],
];

export default function EveningPreparation() {
  const { state, goToScreen } = useGame();
  const ready = Boolean(
    state.aiPlanResult?.recommendedWakeUpTime &&
      state.aiPlanResult?.requiredItems?.length,
  );

  return (
    <SceneFrame
      background={imageAssets.scenes.evening}
      tone="evening"
      testId="evening-preparation"
    >
      <MissionBar
        studentName={state.selectedStudent?.name}
        eyebrow="전날 준비"
        title="내일 출근을 위해 미리 준비해요"
        description="가방, 알람, 수면이 하나의 저녁 준비 흐름으로 이어져요."
        targetTime={state.aiPlanInput?.arrivalTime}
        className="evening-prep__mission absolute left-[3.5%] right-[3.5%] top-[3%] z-30"
      />

      <StudentVisual
        student={state.selectedStudent}
        outfit="sleepwear"
        className="absolute bottom-[2%] left-[3%] z-10 h-[70%] w-[28%]"
      />

      <div className="evening-prep__flow absolute bottom-[18%] left-[33%] right-[4%] top-[27%] z-20 rounded-[2.2rem] border-[3px] border-white/75 bg-indigo-950/72 p-[2%] text-white shadow-2xl backdrop-blur-[4px]">
        <div className="grid h-full grid-cols-3 gap-[2%]">
          {steps.map(([icon, title, description], index) => (
            <div
              key={title}
              className="relative flex flex-col items-center justify-center rounded-[1.7rem] border-2 border-white/55 bg-white/14 p-[6%] text-center shadow-xl"
            >
              <span className="absolute left-4 top-4 flex h-9 w-9 items-center justify-center rounded-full bg-amber-400 font-black text-slate-950">
                {index + 1}
              </span>
              <IllustrationIcon name={icon} size="xl" decorative />
              <strong className="mt-5 text-[clamp(22px,2vw,35px)] font-black">{title}</strong>
              <p className="mt-3 text-[clamp(13px,1vw,18px)] font-bold leading-relaxed text-indigo-100">{description}</p>
            </div>
          ))}
        </div>
      </div>

      <ActionDock
        floating
        className="absolute bottom-[3%] left-[33%] right-[3.5%] z-30"
        align="end"
      >
        <PrimaryButton
          disabled={!ready}
          className="min-w-[23rem]"
          onClick={() => goToScreen(SCREEN_IDS.eveningBagCheck)}
        >
          가방 준비 시작하기
        </PrimaryButton>
      </ActionDock>
      <AIHintCharacter
        className="bottom-[2.5%] left-[2.8%]"
        message={getScreenHint('eveningPreparation', { ready })}
      />
    </SceneFrame>
  );
}
