import ActionDock from '../components/ActionDock.jsx';
import IllustrationIcon from '../components/IllustrationIcon.jsx';
import PrimaryButton from '../components/PrimaryButton.jsx';
import SceneFrame from '../components/SceneFrame.jsx';
import { GAME_ACTIONS } from '../context/gameActions.js';
import { useGame } from '../context/GameContext.jsx';
import { SCREEN_IDS } from '../data/screenIds.js';
import { calculateResult } from '../utils/results.js';
import { formatMinutesAsTime } from '../utils/time.js';

const LEVEL_LABELS = {
  ga: '가',
  na: '나',
  da: '다',
};

const TASK_LABELS = {
  'ai-plan-input': 'AI 출근 정보 입력',
  'evening-bag': '전날 준비물',
  alarm: '알람 설정',
  'wake-up': '기상',
  'morning-shower': '샤워',
  'morning-breakfast': '아침 식사',
  'morning-brushTeeth': '양치',
  'morning-changeClothes': '옷 입기',
  'morning-bag': '아침 가방',
  'bag-supplement': '준비물 보완',
  'stop-direction': '정류장 방향',
  'walk-to-stop': '정류장 걷기',
  'bus-selection': '버스 판단',
  'bus-ride': '버스 이동',
  'get-off-stop': '하차 판단',
  destination: '목적지 찾기',
};

const ACTION_LABELS = {
  'submit-answer': '정보 입력',
  'select-item': '물건 선택',
  'choose-alarm': '알람 선택',
  'sleep-more': '10분 더 자기',
  'wake-now': '바로 일어나기',
  'perform-morning-activity': '활동 수행',
  'fetch-missing-items': '빠진 물건 가져오기',
  'select-direction': '방향 선택',
  'walk-wrong-direction': '잘못된 방향 걷기',
  'walk-to-bus-stop': '정류장까지 걷기',
  'arrive-bus-stop': '정류장 도착 완료',
  'try-board-wrong-bus': '다른 버스 탑승 시도',
  'wait-for-next-bus': '다음 버스 기다리기',
  'miss-target-bus': '목표 버스 놓치기',
  'board-correct-bus': '목표 버스 탑승',
  'complete-bus-selection': '버스 탑승 완료',
  'travel-bus-segment': '버스 정류장 구간 이동',
  'press-stop-bell': '하차벨 누르기',
  'press-bell-at-wrong-stop': '다른 정류장에서 벨',
  'miss-target-warning': '목표 정류장 하차 안내',
  'alight-wrong-stop': '이른 정류장 하차 후 복귀',
  'pass-target-stop': '목표 정류장 통과',
  'complete-target-alight': '목표 정류장 하차',
  'select-destination': '장소 선택',
  'walk-to-wrong-destination': '다른 장소로 이동',
  'walk-to-company': '본앤하이리까지 걷기',
  'complete-destination': '목적지 도착 완료',
  'open-ai-hint': 'AI 입력 힌트 열기',
  'open-direction-hint': '방향 힌트 열기',
  'open-bus-hint': '버스 힌트 열기',
  'open-stop-hint': '하차 힌트 열기',
  'open-destination-hint': '목적지 힌트 열기',
  'complete-ai-input': '출근 정보 입력 완료',
  'complete-alarm': '알람 설정 완료',
  'complete-wake-up': '기상 선택 완료',
  'complete-morning-activity': '아침 활동 완료',
  'complete-bag-supplement': '준비물 보완 완료',
  'complete-morning-bag': '가방 준비 완료',
};

function statusStyle(correct) {
  if (correct === true) return 'bg-emerald-100 text-emerald-900';
  if (correct === false) return 'bg-rose-100 text-rose-900';
  return 'bg-slate-100 text-slate-700';
}

function createCoaching(summary, state) {
  const next = [];
  if (
    (state.actionLog ?? []).some(
      (event) => event.taskId === 'bus-selection' && event.correct === false,
    )
  ) {
    next.push('버스 앞면 번호를 소리 내어 읽고 목표 번호와 비교합니다.');
  }
  if (
    (state.actionLog ?? []).some(
      (event) => event.taskId === 'get-off-stop' && event.correct === false,
    )
  ) {
    next.push('현재 정류장과 목표 정류장 이름을 나란히 비교합니다.');
  }
  if (
    (state.actionLog ?? []).some(
      (event) => event.taskId === 'destination' && event.correct === false,
    )
  ) {
    next.push('본앤하이리 간판과 주변 시설 그림을 구분하는 활동을 합니다.');
  }
  if (summary.isLate) {
    next.push('활동별 실제 소요 시간으로 출발 시각을 다시 계산합니다.');
  }
  if (next.length === 0) {
    next.push('같은 출근 흐름을 말로 설명하며 한 번 더 연습합니다.');
  }
  return next;
}

function SummaryStat({ label, value, tone = 'slate' }) {
  const toneClass =
    tone === 'green'
      ? 'border-emerald-300 bg-emerald-50'
      : tone === 'orange'
        ? 'border-amber-300 bg-amber-50'
        : tone === 'blue'
          ? 'border-sky-300 bg-sky-50'
          : 'border-slate-200 bg-white';
  return (
    <div className={`min-w-0 rounded-xl border-2 px-4 py-2 ${toneClass}`}>
      <p className="text-[11px] font-black tracking-wide text-slate-500">{label}</p>
      <p className="truncate text-[clamp(15px,1.1vw,20px)] font-black text-slate-950">
        {value ?? '확인 중'}
      </p>
    </div>
  );
}

function BulletBlock({ title, icon, items, tone = 'blue' }) {
  const toneClass =
    tone === 'green'
      ? 'border-emerald-200 bg-emerald-50'
      : tone === 'amber'
        ? 'border-amber-200 bg-amber-50'
        : 'border-sky-200 bg-sky-50';
  return (
    <section className={`rounded-[1.35rem] border-2 p-4 ${toneClass}`}>
      <div className="flex items-center gap-2">
        <IllustrationIcon name={icon} size="sm" decorative />
        <h2 className="text-lg font-black text-slate-950">{title}</h2>
      </div>
      <ul className="mt-2 space-y-1.5">
        {(items.length > 0 ? items : ['추가 항목이 없습니다.']).slice(0, 4).map((item) => (
          <li
            key={item}
            className="rounded-lg bg-white/85 px-3 py-2 text-[clamp(11px,.78vw,14px)] font-bold leading-snug text-slate-700"
          >
            {item}
          </li>
        ))}
      </ul>
    </section>
  );
}

export default function TeacherReport() {
  const { state, dispatch, goToScreen } = useGame();
  const summary = calculateResult(state);
  const events = state.actionLog ?? [];
  const committedEvents = events.filter((event) => event.kind === 'committedAction');
  const coaching = createCoaching(summary, state);
  const resultLabel =
    summary.resultType === 'success'
      ? '출근 성공'
      : summary.resultType === 'late'
        ? '지각'
        : '미완료';

  return (
    <SceneFrame tone="teacher" testId="teacher-report">
      <header className="teacher-report__header absolute left-[2.5%] right-[2.5%] top-[2.2%] z-20 rounded-[1.5rem] border-2 border-slate-200 bg-white px-[2%] py-[1.05%] shadow-lg">
        <div className="flex items-start justify-between gap-8">
          <div className="min-w-0">
            <p className="text-xs font-black tracking-[.12em] text-blue-700">
              교사용 출근 연습 리포트
            </p>
            <h1 className="mt-1 text-[clamp(25px,2vw,36px)] font-black text-slate-950">
              {state.selectedStudent?.name ?? '학생'} · {resultLabel}
            </h1>
            <p className="mt-1 text-[clamp(11px,.82vw,15px)] font-bold text-slate-600">
              결과 판정은 실제 도착 시각과 최종 행동 완료 여부를 사용합니다.
              오답과 힌트는 지도 기록으로 분리했습니다.
            </p>
          </div>
          <div className="grid w-[58%] grid-cols-5 gap-2">
            <SummaryStat label="학생" value={state.selectedStudent?.name} />
            <SummaryStat
              label="결과"
              value={resultLabel}
              tone={summary.resultType === 'success' ? 'green' : 'orange'}
            />
            <SummaryStat label="출근 시각" value={summary.targetArrivalTime} tone="blue" />
            <SummaryStat label="실제 도착" value={summary.actualArrivalTime ?? '미완료'} tone="orange" />
            <SummaryStat label="대표 사건" value={summary.incident.title} />
          </div>
        </div>
        <div className="mt-3 grid grid-cols-4 gap-2 border-t border-slate-100 pt-3">
          <SummaryStat
            label="기본 이동"
            value={`${summary.travelBreakdown.plannedBaseTravelMinutes}분`}
            tone="blue"
          />
          <SummaryStat
            label="계획 대기"
            value={`${summary.travelBreakdown.plannedWaitMinutes}분`}
          />
          <SummaryStat
            label="실제 대기"
            value={`${summary.travelBreakdown.actualWaitMinutes}분`}
            tone="orange"
          />
          <SummaryStat
            label="교정 이동"
            value={`${summary.travelBreakdown.correctiveTravelMinutes}분`}
            tone="orange"
          />
        </div>
      </header>

      <main className="teacher-report__content absolute bottom-[12.5%] left-[2.5%] right-[2.5%] top-[29.5%] grid min-h-0 grid-cols-[1.55fr_.95fr] gap-[1.5%]">
        <section className="flex min-h-0 flex-col rounded-[1.5rem] border-2 border-slate-200 bg-white p-[2%] shadow-lg">
          <div className="flex items-center justify-between gap-4 border-b-2 border-slate-100 pb-3">
            <div>
              <h2 className="text-[clamp(20px,1.55vw,28px)] font-black text-slate-950">
                시간 흐름과 행동 기록
              </h2>
              <p className="mt-1 text-sm font-bold text-slate-600">
                단순 선택은 0분, 실제 행동만 시간 변화로 표시됩니다.
              </p>
            </div>
            <div className="flex gap-2">
              <SummaryStat label="전체 기록" value={`${events.length}건`} />
              <SummaryStat label="실제 행동" value={`${committedEvents.length}건`} tone="blue" />
            </div>
          </div>

          <div
            className="mt-3 min-h-0 flex-1 overflow-y-auto pr-2"
            aria-label="상세 행동 로그"
          >
            <div className="space-y-2">
              {events.map((event, index) => (
                <article
                  key={event.id ?? `${event.taskId}-${event.actionType}-${index}`}
                  className="grid grid-cols-[92px_1fr_auto] items-center gap-3 rounded-xl border border-slate-200 bg-slate-50 px-3 py-2"
                >
                  <div className="text-center">
                    <p className="text-xs font-black text-slate-400">#{index + 1}</p>
                    <p className="text-sm font-black text-slate-800">
                      {formatMinutesAsTime(event.occurredAtMinutes)}
                    </p>
                  </div>
                  <div className="min-w-0">
                    <p className="truncate text-sm font-black text-slate-950">
                      {TASK_LABELS[event.taskId] ?? event.taskId}
                    </p>
                    <p className="truncate text-xs font-bold text-slate-600">
                      {ACTION_LABELS[event.actionType] ?? event.actionType}
                      {event.value ? ` · ${event.value}` : ''}
                    </p>
                  </div>
                  <div className="flex flex-wrap justify-end gap-1.5 text-[11px] font-black">
                    <span className={`rounded-full px-2.5 py-1 ${statusStyle(event.correct)}`}>
                      {event.correct === true
                        ? '완료'
                        : event.correct === false
                          ? '교정'
                          : '기록'}
                    </span>
                    <span className="rounded-full bg-white px-2.5 py-1 text-slate-600">
                      {event.timeDelta > 0 ? `+${event.timeDelta}분` : '0분'}
                    </span>
                    {event.hintLevel > 0 ? (
                      <span className="rounded-full bg-violet-100 px-2.5 py-1 text-violet-900">
                        힌트 {event.hintLevel}
                      </span>
                    ) : null}
                  </div>
                </article>
              ))}
              {events.length === 0 ? (
                <p className="rounded-xl bg-slate-50 p-6 text-center font-bold text-slate-600">
                  아직 행동 기록이 없습니다.
                </p>
              ) : null}
            </div>
          </div>
        </section>

        <aside className="grid min-h-0 grid-rows-[auto_1fr_1fr_1fr] gap-3">
          <section className="grid grid-cols-4 gap-2 rounded-[1.35rem] border-2 border-slate-200 bg-white p-3 shadow-md">
            <SummaryStat label="지원 수준" value={LEVEL_LABELS[state.studentLevel] ?? '나'} />
            <SummaryStat label="오답" value={`${summary.incorrectCount}회`} />
            <SummaryStat label="힌트" value={`${summary.hintCount}회`} />
            <SummaryStat label="행동 지연" value={`+${summary.committedDelayMinutes}분`} />
          </section>
          <BulletBlock
            title="잘한 점"
            icon="check"
            items={summary.strengths}
            tone="green"
          />
          <BulletBlock
            title="복습할 점"
            icon="hint"
            items={summary.reviewPoints}
            tone="amber"
          />
          <BulletBlock
            title="다음 지도 제안"
            icon="arrow"
            items={coaching}
          />
        </aside>
      </main>

      <ActionDock
        floating
        align="between"
        className="absolute bottom-[2%] left-[2.5%] right-[2.5%] z-20"
      >
        <p className="text-sm font-black text-slate-600">
          버스 {state.studentChoices?.busStopDecisions?.length ?? 0}건 · 하차{' '}
          {state.studentChoices?.busRideDecisions?.length ?? 0}건 · 목적지 이동{' '}
          {state.studentChoices?.destinationAttempts?.length ?? 0}건
        </p>
        <div className="flex gap-3">
          <PrimaryButton
            variant="secondary"
            className="!min-h-14 !px-6 !text-base"
            onClick={() => goToScreen(SCREEN_IDS.resultScreen)}
          >
            결과 화면으로
          </PrimaryButton>
          <PrimaryButton
            className="!min-h-14 !px-6 !text-base"
            onClick={() => dispatch({ type: GAME_ACTIONS.RESET_GAME_SESSION })}
          >
            새로 시작하기
          </PrimaryButton>
        </div>
      </ActionDock>
    </SceneFrame>
  );
}
