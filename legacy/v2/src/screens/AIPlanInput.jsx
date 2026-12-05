import { useMemo, useState } from 'react';
import ActionDock from '../components/ActionDock.jsx';
import AIHintCharacter from '../components/AIHintCharacter.jsx';
import IllustrationIcon from '../components/IllustrationIcon.jsx';
import HintSpotlight from '../components/HintSpotlight.jsx';
import PrimaryButton from '../components/PrimaryButton.jsx';
import MissionBar from '../components/MissionBar.jsx';
import SceneFrame from '../components/SceneFrame.jsx';
import SpeakButton from '../components/SpeakButton.jsx';
import { GAME_ACTIONS } from '../context/gameActions.js';
import { useGame } from '../context/GameContext.jsx';
import { commuteConfig } from '../data/commute.js';
import {
  bonHighleeScenario,
  calculateCommutePlan,
} from '../data/scenarios/bonHighlee.js';
import {
  getHintLevel,
  getSupportProfile,
} from '../data/supportProfiles.js';
import { SCREEN_IDS } from '../data/screenIds.js';
import { imageAssets } from '../data/imageAssets.js';
import { getScreenHint } from '../data/hints.js';
import {
  formatMinutesAsTime,
  parseTimeToMinutes,
} from '../utils/time.js';

const FIELD_META = {
  arrivalTime: {
    label: '출근 시간',
    prompt: '본앤하이리에 몇 시까지 도착해야 하나요?',
  },
  startStopId: {
    label: '출발 정류장',
    prompt: '어느 정류장에서 버스를 타나요?',
  },
  destinationStopId: {
    label: '하차 정류장',
    prompt: '어느 정류장에서 내려야 하나요?',
  },
  busNumber: {
    label: '버스 번호',
    prompt: '몇 번 버스를 타나요?',
  },
  travelMinutes: {
    label: '출근길에 필요한 시간',
    prompt: '버스를 기다리는 시간까지 모두 몇 분인가요?',
  },
  boardingTime: {
    label: '버스 탑승 시각',
    prompt: '몇 시쯤 버스를 타야 하나요?',
  },
};

function normalizeValue(fieldId, value) {
  if (fieldId === 'busNumber') return String(value ?? '').replace('번', '').trim();
  if (fieldId === 'travelMinutes') {
    return String(value ?? '').replace(/[^0-9]/g, '');
  }
  return String(value ?? '').trim();
}

function makeFieldOptions(fieldId, answers, profile) {
  const options = {
    arrivalTime: commuteConfig.targetArrivalTimes,
    startStopId: [
      answers.startStopId,
      'market',
      answers.destinationStopId,
      'next',
    ],
    destinationStopId: [
      answers.destinationStopId,
      'market',
      'next',
      answers.startStopId,
    ],
    busNumber: [answers.busNumber, '119', '999', '300'],
    travelMinutes: [
      String(answers.travelMinutes),
      String(answers.travelMinutes - 10),
      String(answers.travelMinutes + 10),
      String(answers.travelMinutes + 20),
    ],
    boardingTime: [
      answers.boardingTime,
      answers.recommendedLeaveHomeTime,
      answers.expectedArrivalTime,
      answers.recommendedWakeUpTime,
    ],
  };

  return [...new Set(options[fieldId] ?? [])].slice(0, profile.choiceLimit);
}

function displayOption(fieldId, value) {
  if (fieldId === 'startStopId' || fieldId === 'destinationStopId') {
    return (
      bonHighleeScenario.commute.stops.find((stop) => stop.id === value)?.name ??
      value
    );
  }
  if (fieldId === 'busNumber') return `${value}번`;
  if (fieldId === 'travelMinutes') return `${value}분`;
  return value;
}

const DEFAULT_TIME_VALUES = {
  arrivalTime: '09:00',
  boardingTime: '08:00',
};

function TimeButtonInput({ fieldId, value, label, onChange }) {
  const displayValue = value || '--:--';
  const adjust = (minutes) => {
    const currentMinutes = parseTimeToMinutes(
      value,
      parseTimeToMinutes(DEFAULT_TIME_VALUES[fieldId]),
    );
    onChange(formatMinutesAsTime(currentMinutes + minutes));
  };

  return (
    <div
      className="mt-3 rounded-xl border-[3px] border-sky-200 bg-sky-50 p-3"
      aria-label={`${label} 버튼 입력`}
    >
      <output
        className="mx-auto block w-fit min-w-[7.4rem] rounded-xl bg-blue-700 px-4 py-2 text-center text-[clamp(21px,1.65vw,29px)] font-black text-white shadow-md"
        aria-live="polite"
      >
        {displayValue}
      </output>
      <div className="mt-2 grid grid-cols-4 gap-1.5">
        <button
          type="button"
          className="min-h-11 rounded-xl border-2 border-white bg-white px-2 text-xs font-black text-blue-800 shadow-sm"
          onClick={() => adjust(-60)}
          aria-label={`${label} 한 시간 앞당기기`}
        >
          −1시간
        </button>
        <button
          type="button"
          className="min-h-11 rounded-xl border-2 border-white bg-white px-2 text-xs font-black text-blue-800 shadow-sm"
          onClick={() => adjust(-5)}
          aria-label={`${label} 5분 앞당기기`}
        >
          −5분
        </button>
        <button
          type="button"
          className="min-h-11 rounded-xl border-2 border-white bg-white px-2 text-xs font-black text-blue-800 shadow-sm"
          onClick={() => adjust(5)}
          aria-label={`${label} 5분 늦추기`}
        >
          +5분
        </button>
        <button
          type="button"
          className="min-h-11 rounded-xl border-2 border-white bg-white px-2 text-xs font-black text-blue-800 shadow-sm"
          onClick={() => adjust(60)}
          aria-label={`${label} 한 시간 늦추기`}
        >
          +1시간
        </button>
      </div>
      {!value ? (
        <p className="mt-2 text-center text-xs font-bold text-slate-600">
          버튼을 누르면 {DEFAULT_TIME_VALUES[fieldId]}부터 5분 단위로 설정해요.
        </p>
      ) : null}
    </div>
  );
}

function FieldCard({
  fieldId,
  value,
  answer,
  profile,
  error,
  attempts,
  onChange,
  active,
}) {
  const meta = FIELD_META[fieldId];
  const hintLevel = getHintLevel(profile, attempts);
  const isDirectInput = profile.directAiFields?.includes(fieldId);
  const options = makeFieldOptions(fieldId, answer, profile);
  const inputType =
    fieldId === 'arrivalTime' || fieldId === 'boardingTime'
      ? 'time'
      : fieldId === 'travelMinutes'
        ? 'number'
        : 'text';

  return (
    <article className={`rounded-[1.45rem] border-[3px] p-[clamp(10px,1vw,17px)] shadow-md transition ${error ? 'border-rose-400 bg-rose-50' : active ? 'border-sky-500 bg-sky-50 ring-4 ring-sky-200' : 'border-amber-200 bg-white/96'}`}>
      <p className="text-[clamp(11px,.78vw,14px)] font-black text-sky-700">{meta.label}</p>
      <p className="mt-1 text-[clamp(14px,1.05vw,19px)] font-black leading-snug text-slate-950">{meta.prompt}</p>

      {isDirectInput && inputType === 'time' ? (
        <TimeButtonInput
          fieldId={fieldId}
          value={value}
          label={meta.label}
          onChange={onChange}
        />
      ) : isDirectInput ? (
        <input
          type={inputType}
          value={value}
          min={fieldId === 'travelMinutes' ? 1 : undefined}
          onChange={(event) => onChange(event.target.value)}
          className="mt-3 min-h-16 w-full rounded-xl border-[3px] border-sky-200 bg-white px-4 text-[clamp(17px,1.25vw,22px)] font-black text-slate-900 outline-none focus:border-blue-500 focus:ring-4 focus:ring-blue-100"
          aria-label={meta.label}
        />
      ) : (
        <div className="mt-3 grid grid-cols-2 gap-2">
          {options.map((option) => {
            const selected = normalizeValue(fieldId, value) === String(option);
            const isAnswer =
              hintLevel >= 2 &&
              normalizeValue(fieldId, option) ===
                normalizeValue(fieldId, answer[fieldId]);
            return (
              <button
                key={option}
                type="button"
                onClick={() => onChange(String(option))}
                className={[
                  'min-h-16 rounded-xl border-[3px] px-3 py-2 text-[clamp(13px,.9vw,17px)] font-black shadow-sm transition focus-visible:outline-none focus-visible:ring-4',
                  selected
                    ? 'border-blue-500 bg-blue-50 text-blue-800 ring-4 ring-blue-100'
                    : isAnswer
                      ? 'border-emerald-500 bg-emerald-50 text-emerald-900 ring-4 ring-emerald-100'
                      : 'border-slate-200 bg-white text-slate-800 hover:border-sky-300',
                ].join(' ')}
              >
                {displayOption(fieldId, option)}
              </button>
            );
          })}
        </div>
      )}

      {error ? (
        <div className="mt-2 rounded-xl bg-white px-3 py-2 text-[clamp(11px,.8vw,14px)] font-bold text-rose-800">
          다시 확인해 보세요.
          {hintLevel >= 1 ? (
            <span className="mt-1 block text-slate-700">
              힌트: 출근 정보 브리핑에서 같은 항목을 찾아보세요.
            </span>
          ) : null}
          {hintLevel >= 2 ? (
            <span className="mt-1 block font-black text-emerald-800">
              정답: {displayOption(fieldId, answer[fieldId])}
            </span>
          ) : null}
        </div>
      ) : null}
    </article>
  );
}

export default function AIPlanInput() {
  const { state, dispatch, goToScreen } = useGame();
  const profile = getSupportProfile(state.studentLevel);
  const targetArrivalTime =
    state.targetArrivalTime ?? commuteConfig.defaultTargetArrivalTime;
  const weather = state.weather ?? '맑음';
  const calculatedPlan = useMemo(
    () => calculateCommutePlan({ arrivalTime: targetArrivalTime, weather }),
    [targetArrivalTime, weather],
  );
  const answers = useMemo(
    () => ({
      arrivalTime: targetArrivalTime,
      startStopId: calculatedPlan.startStopId,
      destinationStopId: calculatedPlan.destinationStopId,
      busNumber: calculatedPlan.busNumber,
      travelMinutes: calculatedPlan.travelMinutes,
      boardingTime: calculatedPlan.recommendedBoardingTime,
      recommendedLeaveHomeTime: calculatedPlan.recommendedLeaveHomeTime,
      recommendedWakeUpTime: calculatedPlan.recommendedWakeUpTime,
      expectedArrivalTime: calculatedPlan.expectedArrivalTime,
    }),
    [calculatedPlan, targetArrivalTime],
  );
  const [values, setValues] = useState(() => ({
    arrivalTime: state.aiPlanInput?.arrivalTime ?? '',
    startStopId: state.aiPlanInput?.startStopId ?? '',
    destinationStopId: state.aiPlanInput?.destinationStopId ?? '',
    busNumber: state.aiPlanInput?.busNumber ?? '',
    travelMinutes: state.aiPlanInput?.travelMinutes ?? '',
    boardingTime: state.aiPlanInput?.boardingTime ?? '',
  }));
  const [errors, setErrors] = useState({});
  const [localAttempts, setLocalAttempts] = useState({});
  const [briefingOpen, setBriefingOpen] = useState(false);
  const [spotlightOpen, setSpotlightOpen] = useState(false);
  const requiredFields = profile.aiFields;
  const activeField =
    requiredFields.find((fieldId) => errors[fieldId]) ??
    requiredFields.find((fieldId) => !String(values[fieldId] ?? '').trim()) ??
    requiredFields[requiredFields.length - 1];
  const guidance =
    '출근 정보를 기억해서 AI에게 알려 주세요. 어려우면 출근 정보 화면을 다시 볼 수 있어요.';

  const handleSubmit = () => {
    const nextErrors = {};
    const nextAttempts = { ...localAttempts };

    requiredFields.forEach((fieldId) => {
      const isCorrect =
        normalizeValue(fieldId, values[fieldId]) ===
        normalizeValue(fieldId, answers[fieldId]);

      if (!isCorrect) {
        nextErrors[fieldId] = true;
        nextAttempts[fieldId] = Number(nextAttempts[fieldId] ?? 0) + 1;
        const nextHintLevel = getHintLevel(
          profile,
          nextAttempts[fieldId],
        );
        dispatch({
          type: GAME_ACTIONS.RECORD_INTERACTION,
          payload: {
            taskId: `ai-plan-${fieldId}`,
            actionType: 'submit-answer',
            value: values[fieldId],
            correct: false,
            hintLevel: nextHintLevel,
          },
        });
      }
    });

    setErrors(nextErrors);
    setLocalAttempts(nextAttempts);
    if (Object.keys(nextErrors).length > 0) return;

    const completedInput = {
      arrivalTime: targetArrivalTime,
      weather,
      transport: 'bus',
      startStopId: answers.startStopId,
      destinationStopId: answers.destinationStopId,
      busNumber: answers.busNumber,
      travelMinutes: answers.travelMinutes,
      boardingTime: answers.boardingTime,
    };
    dispatch({
      type: GAME_ACTIONS.SAVE_AI_PLAN_INPUT,
      payload: completedInput,
    });
    dispatch({
      type: GAME_ACTIONS.COMPLETE_TASK,
      payload: {
        taskId: 'ai-plan-input',
        actionType: 'complete-ai-input',
        correct: true,
      },
    });
    goToScreen(SCREEN_IDS.aiPlanResult);
  };

  const recordHint = () => {
    dispatch({
      type: GAME_ACTIONS.RECORD_INTERACTION,
      payload: {
        taskId: `ai-plan-${activeField}`,
        actionType: 'open-ai-hint',
        correct: null,
        hintLevel: Math.max(1, getHintLevel(profile, localAttempts[activeField] ?? 0)),
      },
    });
  };

  return (
    <SceneFrame
      background={imageAssets.scenes.plan}
      tone="sky"
      testId="ai-plan-input"
    >
      <MissionBar
        studentName={state.selectedStudent?.name}
        eyebrow="AI에게 알려주기"
        title="AI에게 출근 정보를 알려줘요"
        description="기억한 정보를 하나씩 입력해 출근 계획을 완성해요."
        targetTime={targetArrivalTime}
        className="ai-plan-input__mission absolute left-[3.5%] right-[3.5%] top-[3%] z-30"
      />

      <div className="ai-plan-input__tasks ui-panel absolute bottom-[14%] left-[3.5%] right-[3.5%] top-[20.5%] z-20 grid grid-cols-3 gap-[1.2%] p-[1.3%]">
        {requiredFields.map((fieldId) => (
          <HintSpotlight
            key={fieldId}
            open={spotlightOpen && fieldId === activeField}
            label={`${FIELD_META[fieldId]?.label ?? '현재 항목'} 입력 위치를 강조했어요.`}
          >
            <FieldCard
              fieldId={fieldId}
              value={values[fieldId]}
              answer={answers}
              profile={profile}
              error={Boolean(errors[fieldId])}
              attempts={localAttempts[fieldId] ?? 0}
              active={fieldId === activeField}
              onChange={(value) => {
                setValues((previous) => ({ ...previous, [fieldId]: value }));
                setErrors((previous) => ({ ...previous, [fieldId]: false }));
              }}
            />
          </HintSpotlight>
        ))}
      </div>

      <ActionDock
        floating
        className="absolute bottom-[3%] left-[3.5%] right-[3.5%] z-30"
        align="between"
      >
        <PrimaryButton
          variant="secondary"
          onClick={() => setBriefingOpen(true)}
        >
          출근 정보 다시 보기
        </PrimaryButton>
        <PrimaryButton className="min-w-[25rem]" onClick={handleSubmit}>
          입력 완료하고 AI 계산하기
        </PrimaryButton>
      </ActionDock>
      <AIHintCharacter
        className="bottom-[2.5%] left-[2.8%]"
        message={getScreenHint('aiPlanInput', {
          fieldLabel: FIELD_META[activeField]?.label,
        })}
        tts={profile.ttsCore}
        onOpen={() => {
          setSpotlightOpen(true);
          recordHint();
        }}
        onClose={() => setSpotlightOpen(false)}
      />

      {briefingOpen ? (
        <div className="absolute inset-0 z-[120] flex items-center justify-center bg-slate-950/55 p-[5%]" role="dialog" aria-modal="true" aria-label="출근 정보 다시 보기">
          <div className="ui-panel w-full max-w-5xl p-[3%]">
            <div className="flex items-start justify-between gap-5">
              <div>
                <p className="mini-label">출근 정보</p>
                <h2 className="screen-title mt-2">필요한 정보를 다시 확인해요</h2>
              </div>
              <button
                type="button"
                className="rounded-full bg-slate-900 px-5 py-3 font-black text-white"
                onClick={() => setBriefingOpen(false)}
              >
                닫기
              </button>
            </div>
            <div className="mt-6 grid grid-cols-3 gap-4">
              {[
                ['office', '출근 시간', targetArrivalTime],
                ['stop', '출발 정류장', calculatedPlan.startStopName],
                ['stop', '하차 정류장', calculatedPlan.destinationStopName],
                ['bus', '버스 번호', `${calculatedPlan.busNumber}번`],
                ['clock', '출근길에 필요한 시간', `${calculatedPlan.scenarioTravelMinutes}분`],
                ['clock', '버스 탑승 시각', calculatedPlan.recommendedBoardingTime],
              ].map(([icon, label, value]) => (
                <div key={label} className="rounded-2xl border-2 border-sky-200 bg-sky-50 p-5">
                  <IllustrationIcon name={icon} size="md" decorative />
                  <p className="mt-3 text-sm font-bold text-slate-600">{label}</p>
                  <strong className="mt-1 block text-xl font-black">{value}</strong>
                </div>
              ))}
            </div>
            {profile.ttsCore ? <SpeakButton className="mt-5" text={guidance} /> : null}
          </div>
        </div>
      ) : null}
    </SceneFrame>
  );
}
