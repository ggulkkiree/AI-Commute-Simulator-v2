import test from 'node:test';
import assert from 'node:assert/strict';

import { GAME_ACTIONS } from '../src/context/gameActions.js';
import { gameReducer } from '../src/context/gameReducer.js';
import { initialGameState } from '../src/context/initialGameState.js';
import { calculateCommutePlan } from '../src/data/scenarios/bonHighlee.js';
import { getSupportProfile } from '../src/data/supportProfiles.js';
import { calculateResult } from '../src/utils/results.js';

function reduce(state, type, payload) {
  return gameReducer(state, { type, payload });
}

function commit(
  state,
  actionType,
  timeDelta,
  correct = true,
  idempotencyKey = actionType,
) {
  return reduce(state, GAME_ACTIONS.COMMIT_ACTION, {
    taskId: actionType,
    actionType,
    correct,
    timeDelta,
    idempotencyKey,
  });
}

function complete(state, taskId) {
  return reduce(state, GAME_ACTIONS.COMPLETE_TASK, {
    taskId,
    actionType: `complete-${taskId}`,
    correct: true,
  });
}

function runSuccessfulJourney(level) {
  const plan = calculateCommutePlan({ arrivalTime: '10:00', weather: '맑음' });
  let state = structuredClone(initialGameState);
  state = reduce(state, GAME_ACTIONS.SET_SELECTED_STUDENT, {
    id: `test-${level}`,
    name: `테스트 ${level}`,
    level,
    avatarId: 'student01',
  });
  state = reduce(state, GAME_ACTIONS.SAVE_AI_PLAN_INPUT, {
    arrivalTime: '10:00',
    weather: '맑음',
    transport: 'bus',
    startStopId: plan.startStopId,
    destinationStopId: plan.destinationStopId,
    busNumber: plan.busNumber,
    travelMinutes: plan.scenarioTravelMinutes,
    boardingTime: plan.recommendedBoardingTime,
  });
  state = reduce(state, GAME_ACTIONS.SAVE_AI_PLAN_RESULT, plan);
  state = complete(state, 'ai-plan-input');
  state = reduce(state, GAME_ACTIONS.SET_CLOCK, { currentMinutes: 510 });

  const morning = [
    ['shower', 10],
    ['breakfast', 10],
    ['brushTeeth', 5],
    ['changeClothes', 5],
  ];
  morning.forEach(([taskId, minutes]) => {
    state = commit(state, `morning-${taskId}`, minutes);
    state = complete(state, `morning-${taskId}`);
  });
  state = reduce(state, GAME_ACTIONS.SAVE_MORNING_PREP, {
    completedMorningTasks: morning.map(([taskId]) => taskId),
  });
  state = reduce(state, GAME_ACTIONS.SAVE_BAG_ITEMS, {
    selectedItems: plan.requiredItems,
  });
  state = complete(state, 'morning-bag');

  state = commit(state, 'walk-to-bus-stop', 10);
  state = commit(state, 'wait-for-next-bus', 5, true, 'wait-999');
  state = commit(state, 'wait-for-next-bus', 5, true, 'wait-119');
  state = commit(state, 'board-correct-bus', 0);
  state = complete(state, 'bus-selection');
  state = commit(state, 'travel-bus-segment', 10, true, 'segment-1');
  state = commit(state, 'travel-bus-segment', 15, true, 'segment-2');
  state = complete(state, 'get-off-stop');
  state = commit(state, 'walk-to-company', 10);
  state = complete(state, 'destination');

  state = reduce(state, GAME_ACTIONS.UPDATE_GAME_STATE, {
    commuteProgress: {
      directionConfirmed: true,
      reachedBusStop: true,
      boardedCorrectBus: true,
      gotOffAtTarget: true,
      reachedDestination: true,
    },
    clock: {
      ...state.clock,
      actualDepartureMinutes: 540,
      actualArrivalMinutes: state.clock.currentMinutes,
    },
  });

  return state;
}

for (const level of ['ga', 'na', 'da']) {
  test(`${level} 수준은 같은 이야기와 시간선으로 정시 도착한다`, () => {
    const state = runSuccessfulJourney(level);
    const result = calculateResult(state);

    assert.equal(state.supportProfileId, level);
    assert.equal(result.resultType, 'success');
    assert.equal(result.actualArrivalTime, '09:55');
    assert.equal(result.targetArrivalTime, '10:00');
    assert.equal(result.finalCompletion.isComplete, true);
    assert.equal(result.travelBreakdown.plannedBaseTravelMinutes, 45);
    assert.equal(result.travelBreakdown.plannedWaitMinutes, 10);
    assert.equal(result.travelBreakdown.actualBaseTravelMinutes, 45);
    assert.equal(result.travelBreakdown.actualWaitMinutes, 10);
    assert.ok(getSupportProfile(level).aiFields.length >= 3);
  });
}
