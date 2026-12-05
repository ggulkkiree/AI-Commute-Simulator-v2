import { formatMinutesAsTime, parseTimeToMinutes } from './time.js';
import { getIncidentMeta as getRegisteredIncidentMeta } from '../data/incidentVisuals.js';
import { calculateCommutePlan } from '../data/scenarios/bonHighlee.js';

const INCIDENT_PRIORITY = [
  'wrongBus',
  'missedBus',
  'earlyAlight',
  'missedStop',
  'wrongDestination',
  'wrongDirection',
  'late',
  'bagSupplement',
  'success',
];

function hasEvent(state, actionType) {
  return (state.actionLog ?? []).some((event) => event.actionType === actionType);
}

function getMissingItems(requiredItems, selectedItems) {
  const selected = new Set(selectedItems ?? []);
  return (requiredItems ?? []).filter((item) => !selected.has(item));
}

function sumActionMinutes(state, actionTypes) {
  const allowed = new Set(actionTypes);
  return (state.actionLog ?? [])
    .filter(
      (event) =>
        event.kind === 'committedAction' &&
        allowed.has(event.actionType),
    )
    .reduce((total, event) => total + Number(event.timeDelta ?? 0), 0);
}

export function getFinalCompletion(state) {
  const morningTasks = ['shower', 'breakfast', 'brushTeeth', 'changeClothes'];
  const completedMorning = new Set(
    state.studentChoices?.completedMorningTasks ?? [],
  );
  const requiredItems = state.aiPlanResult?.requiredItems ?? [];
  const missingItems = getMissingItems(
    requiredItems,
    state.studentChoices?.selectedItems,
  );
  const targetMinutes = parseTimeToMinutes(
    state.aiPlanInput?.arrivalTime ?? state.targetArrivalTime,
    Number.NaN,
  );
  const checks = {
    aiPlan:
      Number.isFinite(targetMinutes) &&
      (Boolean(state.completedTasks?.['ai-plan-input']) ||
        Boolean(state.planValidation?.completed)),
    morning: morningTasks.every((taskId) => completedMorning.has(taskId)),
    bag:
      missingItems.length === 0 &&
      (Boolean(state.completedTasks?.['morning-bag']) ||
        Boolean(state.studentChoices?.hasStartedCommute)),
    bus:
      Boolean(state.completedTasks?.['bus-selection']) ||
      Boolean(state.commuteProgress?.boardedCorrectBus),
    stop:
      Boolean(state.completedTasks?.['get-off-stop']) ||
      Boolean(state.commuteProgress?.gotOffAtTarget),
    destination:
      Boolean(state.completedTasks?.destination) ||
      Boolean(state.commuteProgress?.reachedDestination),
  };

  return {
    checks,
    isComplete: Object.values(checks).every(Boolean),
    missingItems,
  };
}

export function selectRepresentativeIncident(state, isLate = false) {
  const detected = {
    wrongBus: (state.actionLog ?? []).some(
      (event) =>
        event.actionType === 'try-board-wrong-bus',
    ),
    missedBus: hasEvent(state, 'miss-target-bus'),
    earlyAlight: hasEvent(state, 'alight-wrong-stop'),
    missedStop: hasEvent(state, 'pass-target-stop'),
    wrongDestination: hasEvent(state, 'walk-to-wrong-destination'),
    wrongDirection: hasEvent(state, 'walk-wrong-direction'),
    late: isLate,
    bagSupplement: hasEvent(state, 'fetch-missing-items'),
    success: true,
  };
  return INCIDENT_PRIORITY.find((incidentId) => detected[incidentId]) ?? 'success';
}

export function calculateResult(state) {
  const targetMinutes = parseTimeToMinutes(
    state.aiPlanInput?.arrivalTime ?? state.targetArrivalTime,
    Number.NaN,
  );
  const actualArrivalMinutes =
    state.clock?.actualArrivalMinutes ??
    (state.commuteProgress?.reachedDestination
      ? state.clock?.currentMinutes
      : null);
  const finalCompletion = getFinalCompletion(state);
  const isLate =
    Number.isFinite(targetMinutes) &&
    actualArrivalMinutes !== null &&
    actualArrivalMinutes > targetMinutes;
  const resultType = !finalCompletion.isComplete
    ? 'needsPractice'
    : isLate
      ? 'late'
      : 'success';
  const representativeIncident = selectRepresentativeIncident(state, isLate);
  const incorrectEvents = (state.actionLog ?? []).filter(
    (event) => event.correct === false,
  );
  const hintEvents = (state.actionLog ?? []).filter(
    (event) => Number(event.hintLevel ?? 0) > 0,
  );
  const committedDelayMinutes = (state.actionLog ?? [])
    .filter(
      (event) =>
        event.kind === 'committedAction' &&
        event.correct === false,
    )
    .reduce((total, event) => total + Number(event.timeDelta ?? 0), 0);
  const fallbackPlan = calculateCommutePlan({
    arrivalTime:
      state.aiPlanInput?.arrivalTime ?? state.targetArrivalTime ?? undefined,
    weather: state.weather ?? state.aiPlanInput?.weather ?? undefined,
  });
  const travelBreakdown = {
    plannedBaseTravelMinutes:
      state.aiPlanResult?.baseTravelMinutes ??
      fallbackPlan.baseTravelMinutes,
    plannedWaitMinutes:
      state.aiPlanResult?.learningWaitMinutes ??
      fallbackPlan.learningWaitMinutes,
    plannedScenarioMinutes:
      state.aiPlanResult?.scenarioTravelMinutes ??
      fallbackPlan.scenarioTravelMinutes,
    actualWaitMinutes: sumActionMinutes(state, [
      'wait-for-next-bus',
      'miss-target-bus',
    ]),
    actualBaseTravelMinutes: sumActionMinutes(state, [
      'walk-to-bus-stop',
      'travel-bus-segment',
      'walk-to-company',
    ]),
    correctiveTravelMinutes: sumActionMinutes(state, [
      'walk-wrong-direction',
      'alight-wrong-stop',
      'pass-target-stop',
      'walk-to-wrong-destination',
    ]),
  };
  const strengths = [];
  const reviewPoints = [];
  const targetBusLabel = state.aiPlanResult?.busNumber
    ? `${state.aiPlanResult.busNumber}번 버스`
    : '목표 버스';

  if (finalCompletion.checks.aiPlan) {
    strengths.push('출근 정보를 입력해 AI 계획을 완성했어요.');
  }
  if (finalCompletion.checks.bus && finalCompletion.checks.stop) {
    strengths.push('올바른 버스와 내릴 정류장을 최종 확인했어요.');
  }
  if (finalCompletion.checks.destination) {
    strengths.push('지도를 확인하고 본앤하이리까지 도착했어요.');
  }
  if (
    incorrectEvents.some(
      (event) => event.actionType === 'try-board-wrong-bus',
    )
  ) {
    reviewPoints.push('버스 번호를 선택하기 전에 한 번 더 비교해 보세요.');
  }
  if (hasEvent(state, 'miss-target-bus')) {
    reviewPoints.push(
      `${targetBusLabel}가 도착하면 번호를 확인하고 바로 탑승해 보세요.`,
    );
  }
  if (incorrectEvents.some((event) => event.taskId === 'get-off-stop')) {
    reviewPoints.push('현재 정류장과 목표 정류장 이름을 비교해 보세요.');
  }
  if (incorrectEvents.some((event) => event.taskId === 'destination')) {
    reviewPoints.push('장소 이름과 본앤하이리 간판을 확인하는 연습을 해 보세요.');
  }
  if (hintEvents.length > 0) {
    reviewPoints.push(`오늘 힌트를 ${hintEvents.length}번 사용했어요.`);
  }
  if (isLate) {
    reviewPoints.push('실제 행동에 걸린 시간을 보고 다음 출발 시각을 조정해 보세요.');
  }

  return {
    resultType,
    displayTitle:
      resultType === 'success'
        ? '출근 성공!'
        : resultType === 'late'
          ? '조금 늦었어요'
          : '아직 완료할 행동이 있어요',
    displayMessage:
      resultType === 'success'
        ? '출근 시간 안에 필요한 행동을 모두 완료했어요.'
        : resultType === 'late'
          ? '필요한 행동은 모두 완료했고 실제 도착 시간이 목표보다 늦었어요.'
          : '최종 필수 행동이 모두 완료됐는지 다시 확인해요.',
    targetArrivalTime: Number.isFinite(targetMinutes)
      ? formatMinutesAsTime(targetMinutes)
      : null,
    actualArrivalTime:
      actualArrivalMinutes === null
        ? null
        : formatMinutesAsTime(actualArrivalMinutes),
    expectedArrivalTime: state.aiPlanResult?.expectedArrivalTime ?? null,
    isLate,
    finalCompletion,
    representativeIncident,
    incident: getRegisteredIncidentMeta(representativeIncident),
    incorrectCount: incorrectEvents.length,
    hintCount: hintEvents.length,
    committedDelayMinutes,
    travelBreakdown,
    timePenaltyMinutes: Math.max(
      0,
      Number.isFinite(targetMinutes)
        ? Number(actualArrivalMinutes ?? targetMinutes) - targetMinutes
        : 0,
    ),
    reasonTags: [
      ...(isLate ? ['delay'] : []),
      ...(incorrectEvents.length > 0 ? ['correctedErrors'] : []),
      ...(finalCompletion.missingItems.length > 0 ? ['missingItems'] : []),
    ],
    missingItems: finalCompletion.missingItems,
    busOk: finalCompletion.checks.bus,
    stopOk: finalCompletion.checks.stop,
    destinationOk: finalCompletion.checks.destination,
    strengths,
    reviewPoints,
  };
}

export function getIncidentMeta(incidentId) {
  return getRegisteredIncidentMeta(incidentId);
}
