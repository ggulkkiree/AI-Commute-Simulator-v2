import ActionDock from '../components/ActionDock.jsx';
import IllustrationIcon from '../components/IllustrationIcon.jsx';
import MissionBar from '../components/MissionBar.jsx';
import PrimaryButton from '../components/PrimaryButton.jsx';
import SceneFrame from '../components/SceneFrame.jsx';
import StudentVisual from '../components/StudentVisual.jsx';
import { useGame } from '../context/GameContext.jsx';
import { GAME_ACTIONS } from '../context/gameActions.js';
import { imageAssets } from '../data/imageAssets.js';
import { SCREEN_IDS } from '../data/screenIds.js';
import { calculateResult } from '../utils/results.js';

const RESULT_STYLES = {
  success: {
    icon: 'sparkles',
    panel: 'border-emerald-300 bg-emerald-50/95',
    label: '정시 도착',
    scene: imageAssets.scenes.arrival,
  },
  late: {
    icon: 'clock',
    panel: 'border-amber-300 bg-amber-50/95',
    label: '도착 완료',
    scene: imageAssets.scenes.resultLate,
  },
  needsPractice: {
    icon: 'hint',
    panel: 'border-rose-300 bg-rose-50/95',
    label: '다시 확인',
    scene: imageAssets.scenes.resultNeedsPractice,
  },
};

function TimeCard({ icon, label, value, emphasis = false }) {
  return (
    <div
      className={`flex min-w-0 items-center gap-3 rounded-[1.3rem] border-2 px-4 py-3 shadow-sm ${
        emphasis
          ? 'border-orange-300 bg-orange-50'
          : 'border-sky-200 bg-white/95'
      }`}
    >
      <IllustrationIcon name={icon} size="sm" decorative />
      <div className="min-w-0">
        <p className="text-[clamp(10px,.72vw,13px)] font-black text-slate-500">
          {label}
        </p>
        <p className="truncate text-[clamp(18px,1.4vw,25px)] font-black text-slate-950">
          {value ?? '미완료'}
        </p>
      </div>
    </div>
  );
}

function ReviewList({ title, icon, items, tone = 'blue' }) {
  const toneClass =
    tone === 'green'
      ? 'border-emerald-200 bg-emerald-50/95'
      : tone === 'amber'
        ? 'border-amber-200 bg-amber-50/95'
        : 'border-sky-200 bg-sky-50/95';
  const visibleItems =
    items.length > 0 ? items.slice(0, 3) : ['오늘 출근 이야기를 끝까지 확인했어요.'];

  return (
    <section className={`rounded-[1.5rem] border-2 p-[4%] shadow-md ${toneClass}`}>
      <div className="flex items-center gap-3">
        <IllustrationIcon name={icon} size="sm" decorative />
        <h2 className="text-[clamp(18px,1.35vw,24px)] font-black text-slate-950">
          {title}
        </h2>
      </div>
      <ul className="mt-3 space-y-2">
        {visibleItems.map((item) => (
          <li
            key={item}
            className="rounded-xl bg-white/90 px-3 py-2 text-[clamp(12px,.87vw,15px)] font-bold leading-snug text-slate-700"
          >
            {item}
          </li>
        ))}
      </ul>
    </section>
  );
}

export default function ResultScreen() {
  const { state, dispatch, goToScreen } = useGame();
  const summary = calculateResult(state);
  const style = RESULT_STYLES[summary.resultType] ?? RESULT_STYLES.success;

  const goToReport = () => {
    dispatch({
      type: GAME_ACTIONS.SAVE_RESULT_SUMMARY,
      payload: summary,
    });
    goToScreen(SCREEN_IDS.teacherReport);
  };

  return (
    <SceneFrame background={style.scene} tone="result" testId="result-screen">
      <MissionBar
        eyebrow="출근 연습 결과"
        title="오늘의 출근길 결과"
        description="실제 도착 시각과 최종 행동 완료 여부를 기준으로 확인해요."
        studentName={state.selectedStudent?.name}
        targetTime={summary.targetArrivalTime}
        currentTime={summary.actualArrivalTime}
        className="absolute left-[3%] right-[3%] top-[2.5%] z-30"
      />

      <section
        className={`absolute bottom-[14%] left-[3%] top-[21%] z-20 w-[37%] overflow-hidden rounded-[2rem] border-[3px] p-[2%] shadow-xl ${style.panel}`}
      >
        <div className="relative h-full">
          <span className="absolute left-0 top-0 rounded-full bg-slate-950 px-4 py-2 text-sm font-black text-white">
            {style.label}
          </span>
          <IllustrationIcon
            name={style.icon}
            size="xl"
            className="absolute right-0 top-0"
            decorative
          />
          <StudentVisual
            student={state.selectedStudent}
            pose="standing"
            outfit="workwear"
            expression={summary.resultType === 'success' ? 'joyful' : 'calm'}
            className="absolute bottom-[-5%] left-[-4%] h-[66%] w-[48%]"
          />
          <div className="absolute bottom-[8%] left-[42%] right-[2%]">
            <h2 className="text-[clamp(30px,2.7vw,48px)] font-black leading-tight text-slate-950">
              {summary.displayTitle}
            </h2>
            <p className="mt-3 text-[clamp(14px,1.05vw,19px)] font-bold leading-relaxed text-slate-700">
              {summary.displayMessage}
            </p>
            <div className="mt-4 rounded-xl bg-white/80 px-3 py-2 text-sm font-black text-slate-600">
              오답 {summary.incorrectCount}회 · 힌트 {summary.hintCount}회는 복습
              기록에만 반영했어요.
            </div>
          </div>
        </div>
      </section>

      <section className="absolute bottom-[14%] right-[3%] top-[21%] z-20 grid w-[55%] grid-rows-[auto_1fr] gap-[2.5%]">
        <div className="grid grid-cols-3 gap-3">
          <TimeCard icon="target" label="출근 시각" value={summary.targetArrivalTime} />
          <TimeCard icon="clock" label="계획 도착" value={summary.expectedArrivalTime} />
          <TimeCard
            icon="office"
            label="실제 도착"
            value={summary.actualArrivalTime}
            emphasis
          />
        </div>
        <div className="grid min-h-0 grid-cols-3 gap-3">
          <ReviewList
            title="잘한 점"
            icon="check"
            items={summary.strengths}
            tone="green"
          />
          <ReviewList
            title="복습할 점"
            icon="hint"
            items={summary.reviewPoints}
            tone="amber"
          />
          <ReviewList
            title="다음 연습"
            icon="arrow"
            items={[
              '오늘 기록된 복습 항목을 한 가지씩 다시 연습해요.',
              '힌트를 사용해도 결과 판정은 낮아지지 않아요.',
            ]}
          />
        </div>
      </section>

      <ActionDock
        floating
        align="between"
        className="absolute bottom-[2%] left-[3%] right-[3%] z-30"
      >
        <PrimaryButton
          variant="secondary"
          className="min-w-[250px]"
          onClick={() => goToScreen(SCREEN_IDS.resultCutscene)}
        >
          대표 장면 다시 보기
        </PrimaryButton>
        <PrimaryButton className="min-w-[300px]" onClick={goToReport}>
          선생님 리포트 보기
        </PrimaryButton>
      </ActionDock>
    </SceneFrame>
  );
}
