import test from 'node:test';
import assert from 'node:assert/strict';

import { GAME_ACTIONS } from '../src/context/gameActions.js';
import { initialGameState } from '../src/context/initialGameState.js';
import { gameReducer } from '../src/context/gameReducer.js';
import {
  calculateCommutePlan,
} from '../src/data/scenarios/bonHighlee.js';
import {
  getHintLevel,
  getSupportProfile,
} from '../src/data/supportProfiles.js';
import { calculateResult } from '../src/utils/results.js';

function makeState(overrides = {}) {
  return {
    ...structuredClone(initialGameState),
    ...overrides,
  };
}

function makeCompletedState({
  actualArrivalMinutes = 600,
  actionLog = [],
} = {}) {
  return makeState({
    targetArrivalTime: '10:00',
    aiPlanInput: {
      ...structuredClone(initialGameState.aiPlanInput),
      arrivalTime: '10:00',
    },
    aiPlanResult: {
      ...structuredClone(initialGameState.aiPlanResult),
      expectedArrivalTime: '09:55',
      requiredItems: ['교통카드'],
    },
    completedTasks: {
      'ai-plan-input': true,
      'morning-bag': true,
      'bus-selection': true,
      'get-off-stop': true,
      destination: true,
    },
    studentChoices: {
      ...structuredClone(initialGameState.studentChoices),
      completedMorningTasks: [
        'shower',
        'breakfast',
        'brushTeeth',
        'changeClothes',
      ],
      selectedItems: ['교통카드'],
    },
    commuteProgress: {
      directionConfirmed: true,
      reachedBusStop: true,
      boardedCorrectBus: true,
      gotOffAtTarget: true,
      reachedDestination: true,
    },
    clock: {
      ...structuredClone(initialGameState.clock),
      currentMinutes: actualArrivalMinutes,
      actualArrivalMinutes,
    },
    actionLog,
  });
}

test('단순 상호작용은 timeDelta가 있어도 시간을 늘리지 않는다', () => {
  const state = makeState({
    currentTime: '09:00',
    clock: {
      ...structuredClone(initialGameState.clock),
      currentMinutes: 540,
    },
  });
  const next = gameReducer(state, {
    type: GAME_ACTIONS.RECORD_INTERACTION,
    payload: {
      taskId: 'direction',
      correct: false,
      timeDelta: 99,
    },
  });

  assert.equal(next.clock.currentMinutes, 540);
  assert.equal(next.actionLog[0].timeDelta, 0);
});

test('실제 행동만 시간을 늘리고 같은 idempotencyKey는 한 번만 적용한다', () => {
  const state = makeState({
    currentTime: '09:00',
    clock: {
      ...structuredClone(initialGameState.clock),
      currentMinutes: 540,
    },
  });
  const action = {
    type: GAME_ACTIONS.COMMIT_ACTION,
    payload: {
      taskId: 'direction',
      actionType: 'walk-wrong-direction',
      correct: false,
      timeDelta: 5,
      idempotencyKey: 'walk-once',
    },
  };
  const once = gameReducer(state, action);
  const twice = gameReducer(once, action);

  assert.equal(once.clock.currentMinutes, 545);
  assert.equal(twice.clock.currentMinutes, 545);
  assert.equal(twice.actionLog.length, 1);
});

test('잘못된 시간 값은 시계를 NaN으로 만들지 않는다', () => {
  const state = makeState({
    clock: {
      ...structuredClone(initialGameState.clock),
      currentMinutes: 540,
    },
  });
  const next = gameReducer(state, {
    type: GAME_ACTIONS.COMMIT_ACTION,
    payload: {
      taskId: 'invalid',
      timeDelta: 'not-a-number',
    },
  });

  assert.equal(next.clock.currentMinutes, 540);
  assert.equal(next.actionLog[0].timeDelta, 0);
});

test('오답과 힌트가 있어도 정시 도착과 최종 완료면 success다', () => {
  const result = calculateResult(
    makeCompletedState({
      actualArrivalMinutes: 600,
      actionLog: [
        {
          kind: 'interaction',
          taskId: 'bus-selection',
          actionType: 'try-board-wrong-bus',
          correct: false,
          hintLevel: 2,
          timeDelta: 0,
        },
      ],
    }),
  );

  assert.equal(result.resultType, 'success');
  assert.equal(result.incorrectCount, 1);
  assert.equal(result.hintCount, 1);
});

test('최종 행동을 완료하고 1분 늦으면 late다', () => {
  const result = calculateResult(
    makeCompletedState({ actualArrivalMinutes: 601 }),
  );

  assert.equal(result.resultType, 'late');
  assert.equal(result.timePenaltyMinutes, 1);
});

test('목표 버스를 실제로 놓친 사건은 잘못 탄 버스와 구분한다', () => {
  const result = calculateResult(
    makeCompletedState({
      actionLog: [
        {
          kind: 'committedAction',
          taskId: 'bus-selection',
          actionType: 'miss-target-bus',
          correct: false,
          hintLevel: 0,
          timeDelta: 10,
        },
      ],
    }),
  );

  assert.equal(result.representativeIncident, 'missedBus');
  assert.match(result.reviewPoints[0], /바로 탑승/);
});

test('이른 정류장 하차는 별도 대표 사건으로 기록한다', () => {
  const result = calculateResult(
    makeCompletedState({
      actionLog: [
        {
          kind: 'committedAction',
          taskId: 'get-off-stop',
          actionType: 'alight-wrong-stop',
          correct: false,
          hintLevel: 0,
          timeDelta: 10,
        },
      ],
    }),
  );

  assert.equal(result.representativeIncident, 'earlyAlight');
  assert.equal(result.committedDelayMinutes, 10);
});

test('선택값만 남은 레거시 복원 데이터는 needsPractice다', () => {
  const state = makeCompletedState();
  state.completedTasks = {
    'ai-plan-input': true,
    'morning-bag': true,
  };
  state.commuteProgress = structuredClone(initialGameState.commuteProgress);
  state.studentChoices.selectedBusNumber = '200';
  state.studentChoices.gotOffAtStopId = 'bon-highlee-front';
  state.studentChoices.selectedDestinationId = 'company';

  const result = calculateResult(state);
  assert.equal(result.resultType, 'needsPractice');
  assert.equal(result.finalCompletion.checks.bus, false);
  assert.equal(result.finalCompletion.checks.stop, false);
  assert.equal(result.finalCompletion.checks.destination, false);
});

test('기준 시나리오 계산과 수준별 지원 강도가 일치한다', () => {
  const plan = calculateCommutePlan({
    arrivalTime: '10:00',
    weather: '비',
  });
  const ga = getSupportProfile('ga');
  const na = getSupportProfile('na');
  const da = getSupportProfile('da');

  assert.equal(plan.baseTravelMinutes, 45);
  assert.equal(plan.learningWaitMinutes, 10);
  assert.equal(plan.scenarioTravelMinutes, 55);
  assert.equal(plan.travelMinutes, 55);
  assert.equal(plan.walkToStopMinutes, 10);
  assert.equal(plan.busMinutes, 25);
  assert.equal(plan.walkToDestinationMinutes, 10);
  assert.equal(plan.recommendedWakeUpTime, '08:30');
  assert.equal(plan.recommendedLeaveHomeTime, '09:00');
  assert.equal(plan.recommendedBoardingTime, '09:20');
  assert.equal(plan.expectedArrivalTime, '09:55');
  assert.deepEqual(
    [ga.aiFields.length, na.aiFields.length, da.aiFields.length],
    [6, 4, 3],
  );
  assert.deepEqual(
    [
      getHintLevel(ga, 1),
      getHintLevel(ga, 2),
      getHintLevel(na, 1),
      getHintLevel(da, 1),
    ],
    [0, 1, 1, 2],
  );
  assert.deepEqual(
    [ga.alarm.mode, na.alarm.mode, da.alarm.mode],
    ['direct', 'direct', 'candidates'],
  );
  assert.deepEqual(
    [
      ga.alarm.rangeBeforeMinutes,
      na.alarm.rangeBeforeMinutes,
      da.alarm.candidateOffsets,
    ],
    [30, 10, [-10, 0, 10]],
  );
  assert.deepEqual(
    [ga.bus.autoTts, na.bus.pauseOnHint, da.bus.autoTts],
    [false, true, true],
  );
});

test('AI 계획 결과 저장 시 기본 이동·대기·시나리오 시간을 모두 보존한다', () => {
  const plan = calculateCommutePlan({
    arrivalTime: '10:00',
    weather: '맑음',
  });
  const next = gameReducer(makeState(), {
    type: GAME_ACTIONS.SAVE_AI_PLAN_RESULT,
    payload: plan,
  });

  assert.equal(next.aiPlanResult.baseTravelMinutes, 45);
  assert.equal(next.aiPlanResult.learningWaitMinutes, 10);
  assert.equal(next.aiPlanResult.scenarioTravelMinutes, 55);
});

test('선택한 이른 알람과 10분 더 자기가 실제 아침 시각으로 이어진다', () => {
  let state = gameReducer(makeState(), {
    type: GAME_ACTIONS.SAVE_ALARM_SETUP,
    payload: {
      plannedWakeUpTime: '08:20',
      selectedAlarmTime: '08:20',
      alarmChecked: true,
    },
  });
  state = gameReducer(state, {
    type: GAME_ACTIONS.SET_CLOCK,
    payload: { currentMinutes: 500 },
  });
  state = gameReducer(state, {
    type: GAME_ACTIONS.COMMIT_ACTION,
    payload: {
      taskId: 'wake-up',
      actionType: 'sleep-more',
      correct: true,
      timeDelta: 10,
      idempotencyKey: 'wake-up-delay',
    },
  });

  assert.equal(state.studentChoices.selectedAlarmTime, '08:20');
  assert.equal(state.currentTime, '08:30');
});
