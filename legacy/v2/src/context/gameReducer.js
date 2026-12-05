import { GAME_ACTIONS } from './gameActions.js';
import { initialGameState } from './initialGameState.js';
import { SCREEN_IDS } from '../data/screenIds.js';
import { getSupportProfile } from '../data/supportProfiles.js';
import { formatMinutesAsTime } from '../utils/time.js';

function toNonNegativeMinutes(value) {
  const minutes = Number(value);
  return Number.isFinite(minutes) ? Math.max(0, minutes) : 0;
}

function appendEvent(state, payload, kind, timeDelta = 0) {
  const idempotencyKey = payload?.idempotencyKey ?? null;
  if (
    idempotencyKey &&
    (state.actionLog ?? []).some(
      (event) => event.idempotencyKey === idempotencyKey,
    )
  ) {
    return state;
  }

  const safeDelta =
    kind === 'committedAction' ? toNonNegativeMinutes(timeDelta) : 0;
  const currentMinutes = toNonNegativeMinutes(state.clock?.currentMinutes);
  const nextMinutes = currentMinutes + safeDelta;
  const taskId = payload?.taskId ?? 'general';
  const isIncorrect = payload?.correct === false;
  const nextAttemptCount =
    Number(state.attemptCounts?.[taskId] ?? 0) + (isIncorrect ? 1 : 0);
  const event = {
    id: `event-${(state.actionLog?.length ?? 0) + 1}`,
    kind,
    screenId: state.currentScreen,
    taskId,
    actionType: payload?.actionType ?? kind,
    label: payload?.label ?? null,
    value: payload?.value ?? null,
    correct: payload?.correct ?? null,
    hintLevel: Number(payload?.hintLevel ?? 0),
    timeDelta: safeDelta,
    occurredAtMinutes: currentMinutes,
    metadata: payload?.metadata ?? {},
    idempotencyKey,
  };

  return {
    ...state,
    currentTime: formatMinutesAsTime(nextMinutes),
    clock: {
      ...state.clock,
      currentMinutes: nextMinutes,
    },
    actionLog: [...(state.actionLog ?? []), event],
    attemptCounts: isIncorrect
      ? {
          ...state.attemptCounts,
          [taskId]: nextAttemptCount,
        }
      : state.attemptCounts,
    hintLevels:
      event.hintLevel > Number(state.hintLevels?.[taskId] ?? 0)
        ? {
            ...state.hintLevels,
            [taskId]: event.hintLevel,
          }
        : state.hintLevels,
  };
}

export function gameReducer(state, action) {
  switch (action.type) {
    case GAME_ACTIONS.GO_TO_SCREEN:
      return {
        ...state,
        currentScreen: action.payload,
      };

    case GAME_ACTIONS.ADD_STUDENT:
      return {
        ...state,
        studentList: [...(state.studentList ?? []), action.payload],
      };

    case GAME_ACTIONS.UPDATE_STUDENT: {
      const updatedStudent = action.payload;

      if (!updatedStudent?.id) {
        return state;
      }

      const isSelectedStudent = state.selectedStudent?.id === updatedStudent.id;

      return {
        ...state,
        studentList: (state.studentList ?? []).map((student) =>
          student.id === updatedStudent.id
            ? { ...student, ...updatedStudent }
            : student,
        ),
        selectedStudent: isSelectedStudent
          ? { ...state.selectedStudent, ...updatedStudent }
          : state.selectedStudent,
        studentLevel: isSelectedStudent
          ? (updatedStudent.level ?? null)
          : state.studentLevel,
        supportProfileId: isSelectedStudent
          ? getSupportProfile(updatedStudent.level).id
          : state.supportProfileId,
      };
    }

    case GAME_ACTIONS.DELETE_STUDENT:
      return {
        ...state,
        studentList: (state.studentList ?? []).filter(
          (student) => student.id !== action.payload,
        ),
        selectedStudent:
          state.selectedStudent?.id === action.payload
            ? null
            : state.selectedStudent,
        studentLevel:
          state.selectedStudent?.id === action.payload ? null : state.studentLevel,
        supportProfileId:
          state.selectedStudent?.id === action.payload
            ? getSupportProfile(null).id
            : state.supportProfileId,
      };

    case GAME_ACTIONS.SET_SELECTED_STUDENT:
      return {
        ...state,
        selectedStudent: action.payload,
        studentLevel: action.payload?.level ?? null,
        supportProfileId: getSupportProfile(action.payload?.level).id,
      };

    case GAME_ACTIONS.LOAD_SAVED_STUDENT:
      return {
        ...state,
        selectedStudent: action.payload,
        studentLevel: action.payload?.level ?? null,
        supportProfileId: getSupportProfile(action.payload?.level).id,
        currentScreen: state.currentScreen,
      };

    case GAME_ACTIONS.CLEAR_SELECTED_STUDENT:
      return {
        ...state,
        selectedStudent: null,
        studentLevel: null,
        supportProfileId: getSupportProfile(null).id,
      };

    case GAME_ACTIONS.SAVE_AI_PLAN_INPUT:
      return {
        ...state,
        aiPlanInput: {
          ...state.aiPlanInput,
          arrivalTime: action.payload?.arrivalTime ?? null,
          weather: action.payload?.weather ?? null,
          transport: action.payload?.transport ?? 'bus',
          startStopId: action.payload?.startStopId ?? null,
          destinationStopId: action.payload?.destinationStopId ?? null,
          busNumber: action.payload?.busNumber ?? null,
          travelMinutes: action.payload?.travelMinutes ?? null,
          baseTravelMinutes: action.payload?.baseTravelMinutes ?? null,
          learningWaitMinutes: action.payload?.learningWaitMinutes ?? null,
          scenarioTravelMinutes: action.payload?.scenarioTravelMinutes ?? null,
          boardingTime: action.payload?.boardingTime ?? null,
        },
        targetArrivalTime: action.payload?.arrivalTime ?? state.targetArrivalTime,
        weather: action.payload?.weather ?? state.weather,
      };

    case GAME_ACTIONS.SAVE_AI_PLAN_RESULT:
      return {
        ...state,
        aiPlanResult: {
          ...state.aiPlanResult,
          recommendedWakeUpTime:
            action.payload?.recommendedWakeUpTime ?? null,
          recommendedLeaveHomeTime:
            action.payload?.recommendedLeaveHomeTime ?? null,
          busNumber: action.payload?.busNumber ?? null,
          expectedArrivalTime: action.payload?.expectedArrivalTime ?? null,
          recommendedBoardingTime:
            action.payload?.recommendedBoardingTime ?? null,
          baseTravelMinutes: action.payload?.baseTravelMinutes ?? null,
          learningWaitMinutes: action.payload?.learningWaitMinutes ?? null,
          scenarioTravelMinutes: action.payload?.scenarioTravelMinutes ?? null,
          travelMinutes: action.payload?.travelMinutes ?? null,
          startStopId: action.payload?.startStopId ?? null,
          startStopName: action.payload?.startStopName ?? null,
          destinationStopId: action.payload?.destinationStopId ?? null,
          destinationStopName: action.payload?.destinationStopName ?? null,
          requiredItems: action.payload?.requiredItems ?? [],
          weather: action.payload?.weather ?? state.weather,
        },
      };

    case GAME_ACTIONS.RECORD_INTERACTION:
      return appendEvent(state, action.payload, 'interaction', 0);

    case GAME_ACTIONS.COMMIT_ACTION:
      return appendEvent(
        state,
        action.payload,
        'committedAction',
        action.payload?.timeDelta,
      );

    case GAME_ACTIONS.COMPLETE_TASK: {
      const taskId = action.payload?.taskId ?? 'general';
      if (state.completedTasks?.[taskId]) {
        return state;
      }
      const nextState = appendEvent(state, action.payload, 'completion', 0);
      return {
        ...nextState,
        completedTasks: {
          ...nextState.completedTasks,
          [taskId]: true,
        },
      };
    }

    case GAME_ACTIONS.SET_CLOCK: {
      const requestedCurrentMinutes = Number(
        action.payload?.currentMinutes ?? state.clock?.currentMinutes ?? 0,
      );
      const currentMinutes = Number.isFinite(requestedCurrentMinutes)
        ? Math.max(0, requestedCurrentMinutes)
        : toNonNegativeMinutes(state.clock?.currentMinutes);
      const actualDepartureMinutes = Number(
        action.payload?.actualDepartureMinutes,
      );
      const actualArrivalMinutes = Number(action.payload?.actualArrivalMinutes);
      return {
        ...state,
        currentTime: formatMinutesAsTime(currentMinutes),
        clock: {
          ...state.clock,
          ...action.payload,
          currentMinutes,
          ...(action.payload?.actualDepartureMinutes !== undefined
            ? {
                actualDepartureMinutes: Number.isFinite(actualDepartureMinutes)
                  ? Math.max(0, actualDepartureMinutes)
                  : state.clock?.actualDepartureMinutes ?? null,
              }
            : {}),
          ...(action.payload?.actualArrivalMinutes !== undefined
            ? {
                actualArrivalMinutes: Number.isFinite(actualArrivalMinutes)
                  ? Math.max(0, actualArrivalMinutes)
                  : state.clock?.actualArrivalMinutes ?? null,
              }
            : {}),
        },
      };
    }

    case GAME_ACTIONS.SET_HINT:
      return {
        ...state,
        ui: {
          ...state.ui,
          hint: {
            ...state.ui?.hint,
            ...action.payload,
          },
        },
      };

    case GAME_ACTIONS.SET_SCENE_SEQUENCE:
      return {
        ...state,
        ui: {
          ...state.ui,
          sceneSequence: {
            ...state.ui?.sceneSequence,
            ...action.payload,
          },
        },
      };

    case GAME_ACTIONS.SET_NAVIGATION:
      return {
        ...state,
        navigation: {
          ...state.navigation,
          ...action.payload,
        },
      };

    case GAME_ACTIONS.SET_BUS_JOURNEY:
      return {
        ...state,
        busJourney: {
          ...state.busJourney,
          ...action.payload,
        },
      };

    case GAME_ACTIONS.SET_FEEDBACK:
      return {
        ...state,
        feedback: {
          ...state.feedback,
          ...action.payload,
          nonce: Number(state.feedback?.nonce ?? 0) + 1,
        },
      };

    case GAME_ACTIONS.SAVE_EVENING_BAG_CHECK:
      return {
        ...state,
        studentChoices: {
          ...state.studentChoices,
          eveningBagChecked: action.payload?.eveningBagChecked ?? false,
          eveningCheckedItems: action.payload?.eveningCheckedItems ?? [],
        },
      };

    case GAME_ACTIONS.SAVE_ALARM_SETUP:
      return {
        ...state,
        studentChoices: {
          ...state.studentChoices,
          plannedWakeUpTime: action.payload?.plannedWakeUpTime ?? null,
          alarmChecked: action.payload?.alarmChecked ?? false,
          selectedAlarmTime:
            action.payload?.selectedAlarmTime ??
            state.studentChoices?.selectedAlarmTime ??
            null,
        },
      };

    case GAME_ACTIONS.SAVE_WAKE_UP_CHOICE:
      return {
        ...state,
        studentChoices: {
          ...state.studentChoices,
          selectedAlarmTime: action.payload?.selectedAlarmTime ?? null,
          wakeUpDelayMinutes: action.payload?.wakeUpDelayMinutes ?? 0,
          wakeUpChoice: action.payload?.wakeUpChoice ?? null,
        },
      };

    case GAME_ACTIONS.SAVE_MORNING_PREP:
      return {
        ...state,
        studentChoices: {
          ...state.studentChoices,
          completedMorningTasks: action.payload?.completedMorningTasks ?? [],
        },
      };

    case GAME_ACTIONS.SAVE_BAG_ITEMS:
      return {
        ...state,
        studentChoices: {
          ...state.studentChoices,
          selectedItems: action.payload?.selectedItems ?? [],
        },
      };

    case GAME_ACTIONS.SAVE_COMMUTE_START:
      return {
        ...state,
        studentChoices: {
          ...state.studentChoices,
          hasStartedCommute: action.payload?.hasStartedCommute ?? false,
        },
      };

    case GAME_ACTIONS.SAVE_BUS_SELECTION:
      return {
        ...state,
        studentChoices: {
          ...state.studentChoices,
          selectedBusNumber:
            action.payload?.selectedBusNumber ??
            state.studentChoices?.selectedBusNumber ??
            null,
          currentArrivingBusIndex:
            action.payload?.currentArrivingBusIndex ??
            state.studentChoices?.currentArrivingBusIndex ??
            0,
          busStopDecisions:
            action.payload?.busStopDecisions ??
            state.studentChoices?.busStopDecisions ??
            [],
        },
      };

    case GAME_ACTIONS.SAVE_BUS_RIDE:
      return {
        ...state,
        studentChoices: {
          ...state.studentChoices,
          hasCompletedBusRide:
            action.payload?.hasCompletedBusRide ??
            state.studentChoices?.hasCompletedBusRide ??
            false,
          currentStopIndex:
            action.payload?.currentStopIndex ??
            state.studentChoices?.currentStopIndex ??
            0,
          busRideDecisions:
            action.payload?.busRideDecisions ??
            state.studentChoices?.busRideDecisions ??
            [],
          gotOffAtStopId:
            action.payload?.gotOffAtStopId ??
            state.studentChoices?.gotOffAtStopId ??
            null,
          gotOffAtStopName:
            action.payload?.gotOffAtStopName ??
            state.studentChoices?.gotOffAtStopName ??
            null,
        },
      };

    case GAME_ACTIONS.SAVE_DESTINATION_ARRIVAL:
      return {
        ...state,
        studentChoices: {
          ...state.studentChoices,
          hasReachedDestinationArea:
            action.payload?.hasReachedDestinationArea ??
            state.studentChoices?.hasReachedDestinationArea ??
            false,
          selectedDestinationId:
            action.payload?.selectedDestinationId ??
            state.studentChoices?.selectedDestinationId ??
            null,
          selectedDestinationName:
            action.payload?.selectedDestinationName ??
            state.studentChoices?.selectedDestinationName ??
            null,
          destinationAttempts:
            action.payload?.destinationAttempts ??
            state.studentChoices?.destinationAttempts ??
            [],
        },
      };

    case GAME_ACTIONS.SAVE_RESULT_CUTSCENE:
      return {
        ...state,
        studentChoices: {
          ...state.studentChoices,
          hasSeenResultCutscene:
            action.payload?.hasSeenResultCutscene ?? false,
        },
      };

    case GAME_ACTIONS.SAVE_RESULT_SUMMARY:
      return {
        ...state,
        resultSummary: action.payload ?? null,
      };

    case GAME_ACTIONS.RESET_GAME_SESSION:
      return {
        ...state,
        currentScreen: SCREEN_IDS.studentSelect,
        targetArrivalTime: initialGameState.targetArrivalTime,
        weather: initialGameState.weather,
        aiPlanInput: initialGameState.aiPlanInput,
        aiPlanResult: initialGameState.aiPlanResult,
        studentChoices: initialGameState.studentChoices,
        resultSummary: initialGameState.resultSummary,
        reportData: initialGameState.reportData,
        clock: initialGameState.clock,
        ui: initialGameState.ui,
        navigation: initialGameState.navigation,
        busJourney: initialGameState.busJourney,
        feedback: initialGameState.feedback,
        currentTime: initialGameState.currentTime,
        actionLog: [],
        attemptCounts: {},
        hintLevels: {},
        completedTasks: {},
        clothingState: initialGameState.clothingState,
        commuteProgress: initialGameState.commuteProgress,
        representativeIncident: null,
        planValidation: {},
        eveningPackedItems: [],
        morningActivities: initialGameState.morningActivities,
        bagItems: [],
        bagChecked: false,
        selectedBus: null,
        currentStop: null,
        wokeUpEarly: null,
        rawJudgment: null,
        displayJudgment: null,
        feedbackTags: [],
      };

    case GAME_ACTIONS.UPDATE_GAME_STATE:
      return {
        ...state,
        ...action.payload,
      };

    case GAME_ACTIONS.RESET_GAME:
      return initialGameState;

    default:
      return state;
  }
}
