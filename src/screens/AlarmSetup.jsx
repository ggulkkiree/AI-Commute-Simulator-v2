import { useMemo, useState } from 'react';
import ActionDock from '../components/ActionDock.jsx';
import AIHintCharacter from '../components/AIHintCharacter.jsx';
import IllustrationIcon from '../components/IllustrationIcon.jsx';
import MissionBar from '../components/MissionBar.jsx';
import PrimaryButton from '../components/PrimaryButton.jsx';
import SceneFrame from '../components/SceneFrame.jsx';
import { GAME_ACTIONS } from '../context/gameActions.js';
import { useGame } from '../context/GameContext.jsx';
import { imageAssets } from '../data/imageAssets.js';
import { getScreenHint } from '../data/hints.js';
import { SCREEN_IDS } from '../data/screenIds.js';
import { getSupportProfile } from '../data/supportProfiles.js';
import {
  addMinutesToTime,
  formatMinutesAsTime,
  parseTimeToMinutes,
} from '../utils/time.js';

export default function AlarmSetup() {
  const { state, dispatch, goToScreen } = useGame();
  const recommended = state.aiPlanResult?.recommendedWakeUpTime;
  const profile = getSupportProfile(state.studentLevel);
  const alarmSupport = profile.alarm;
  const [selected, setSelected] = useState(
    state.studentChoices?.selectedAlarmTime ?? '',
  );
  const [feedback, setFeedback] = useState('');
  const candidateOptions = useMemo(
    () =>
      recommended
        ? (alarmSupport.candidateOffsets ?? [-10, 0, 10]).map((offset) =>
            addMinutesToTime(recommended, offset),
          )
        : [],
    [alarmSupport.candidateOffsets, recommended],
  );
  const recommendedMinutes = parseTimeToMinutes(recommended);
  const minMinutes =
    recommendedMinutes - alarmSupport.rangeBeforeMinutes;
  const maxMinutes =
    recommendedMinutes + alarmSupport.rangeAfterMinutes;

  const adjust = (delta) => {
    const current = selected
      ? parseTimeToMinutes(selected)
      : recommendedMinutes;
    const next = Math.min(maxMinutes, Math.max(minMinutes, current + delta));
    setSelected(formatMinutesAsTime(next));
    setFeedback('');
  };

  const confirm = () => {
    const selectedMinutes = parseTimeToMinutes(selected, Number.NaN);
    const isFiveMinuteValue =
      Number.isFinite(selectedMinutes) &&
      selectedMinutes % alarmSupport.stepMinutes === 0;
    const correct =
      isFiveMinuteValue &&
      selectedMinutes <= recommendedMinutes &&
      selectedMinutes >=
        recommendedMinutes - alarmSupport.allowedEarlyMinutes;
    dispatch({
      type: GAME_ACTIONS.RECORD_INTERACTION,
      payload: {
        taskId: 'alarm',
        actionType: 'choose-alarm',
        value: selected,
        correct,
      },
    });
    if (!correct) {
      if (!Number.isFinite(selectedMinutes)) {
        setFeedback('알람 시각을 먼저 선택해 주세요.');
      } else if (!isFiveMinuteValue) {
        setFeedback('알람은 5분 단위의 실제 시각으로 맞춰 주세요.');
      } else if (
        selectedMinutes <
        recommendedMinutes - alarmSupport.allowedEarlyMinutes
      ) {
        setFeedback(
          '너무 이른 시각이에요. 추천 시각보다 5분 또는 10분 일찍 맞춰 보세요.',
        );
      } else {
        setFeedback(
          '이 시각에는 준비 시간이 부족해요. 추천 시각이나 더 이른 시각으로 다시 맞춰 보세요.',
        );
      }
      return;
    }
    dispatch({
      type: GAME_ACTIONS.SAVE_ALARM_SETUP,
      payload: {
        plannedWakeUpTime: selected,
        alarmChecked: true,
        selectedAlarmTime: selected,
      },
    });
    dispatch({
      type: GAME_ACTIONS.COMPLETE_TASK,
      payload: { taskId: 'alarm', actionType: 'complete-alarm', correct: true },
    });
    goToScreen(SCREEN_IDS.sleepScene);
  };

  return (
    <SceneFrame background={imageAssets.scenes.evening} tone="evening" testId="alarm-setup">
      <MissionBar
        studentName={state.selectedStudent?.name}
        eyebrow="알람 설정"
        title="몇 시에 일어나야 할까요?"
        description="AI 추천 시간과 집에서 출발할 시간을 비교해 알람을 선택해요."
        targetTime={state.aiPlanInput?.arrivalTime}
        className="absolute left-[3.5%] right-[3.5%] top-[3%] z-30"
      />

      <div className="ui-panel absolute bottom-[16%] left-[4%] top-[22%] z-20 flex w-[31%] flex-col items-center justify-center text-center">
        <IllustrationIcon name="alarm" size="xl" decorative className="!h-32 !w-32" />
        <p className="mt-5 text-lg font-black text-slate-600">AI 추천 기상 시간</p>
        <p className="mt-2 text-[clamp(54px,5vw,82px)] font-black tracking-tight text-blue-700">
          {recommended ?? '--:--'}
        </p>
        <p className="mt-4 text-lg font-bold text-slate-700">
          집에서 {state.aiPlanResult?.recommendedLeaveHomeTime ?? '--:--'} 출발
        </p>
      </div>

      <div className="ui-panel absolute bottom-[16%] left-[37%] right-[4%] top-[22%] z-20 p-[2%]">
        <p className="mini-label">알람 시각 설정</p>
        {alarmSupport.mode === 'candidates' ? (
          <div className="mt-[4%] grid h-[57%] grid-cols-3 gap-[2%]">
          {candidateOptions.map((time, index) => (
            <button
              key={time}
              type="button"
              aria-pressed={selected === time}
              onClick={() => {
                setSelected(time);
                setFeedback('');
              }}
              className={`flex flex-col items-center justify-center rounded-[1.8rem] border-[4px] shadow-lg transition hover:-translate-y-1 focus-visible:outline-none focus-visible:ring-4 ${
                selected === time
                  ? 'border-blue-500 bg-sky-50 ring-4 ring-sky-100'
                  : 'border-amber-200 bg-white hover:border-sky-300'
              }`}
            >
              <span className="text-[clamp(34px,3.2vw,54px)] font-black text-slate-950">{time}</span>
              <span className="mt-4 rounded-full bg-slate-100 px-4 py-1 text-sm font-black text-slate-600">
                {index === 0 ? '조금 일찍' : index === 1 ? '추천 시각' : '다시 생각해요'}
              </span>
            </button>
          ))}
          </div>
        ) : (
          <div className="mt-[6%] flex h-[53%] flex-col items-center justify-center rounded-[1.8rem] border-[3px] border-sky-200 bg-sky-50">
            <p className="text-base font-black text-sky-800">
              {formatMinutesAsTime(minMinutes)}부터 {formatMinutesAsTime(maxMinutes)}까지 5분 단위
            </p>
            <div className="mt-6 flex items-center gap-5">
              <button type="button" className="h-16 w-16 rounded-full bg-blue-700 text-3xl font-black text-white shadow-lg" onClick={() => adjust(-alarmSupport.stepMinutes)} aria-label="알람 5분 앞당기기">−</button>
              <input
                type="time"
                step="300"
                min={formatMinutesAsTime(minMinutes)}
                max={formatMinutesAsTime(maxMinutes)}
                value={selected}
                onChange={(event) => {
                  setSelected(event.target.value);
                  setFeedback('');
                }}
                className="min-h-24 rounded-2xl border-[4px] border-white bg-white px-7 text-[clamp(38px,4vw,66px)] font-black text-slate-950 shadow-xl outline-none focus:border-blue-500"
                aria-label="알람 시각"
              />
              <button type="button" className="h-16 w-16 rounded-full bg-blue-700 text-3xl font-black text-white shadow-lg" onClick={() => adjust(alarmSupport.stepMinutes)} aria-label="알람 5분 늦추기">＋</button>
            </div>
            <p className="mt-5 font-bold text-slate-600">
              실제 시각을 직접 맞춰 보세요.
            </p>
          </div>
        )}
        <p className={`mt-[3%] rounded-2xl px-5 py-3 text-center font-black ${feedback ? 'bg-rose-100 text-rose-800' : 'bg-indigo-50 text-indigo-900'}`} role="status">
          {feedback || `추천 시각 ${recommended} 또는 5·10분 이른 시각으로 맞춰요.`}
        </p>
      </div>

      <ActionDock floating className="absolute bottom-[3%] left-[3.5%] right-[3.5%] z-30" align="end">
        <PrimaryButton disabled={!selected} className="min-w-[20rem]" onClick={confirm}>
          이 시간으로 알람 켜기
        </PrimaryButton>
      </ActionDock>
      <AIHintCharacter
        className="bottom-[2.5%] left-[2.8%]"
        message={getScreenHint('alarm', { recommended })}
        tts={profile.ttsCore}
      />
    </SceneFrame>
  );
}
