### src/engine/homeTasks.js
```js
import { createRng, pick, shuffle, randInt, sample } from './random.js';

// 상수 정의
const ESSENTIAL_IDS = ['transit-card', 'phone'];
const WEATHER_ITEM_IDS = ['umbrella', 'mask', 'coat', 'fan', 'water'];
const COMPANY_ITEM_IDS = ['name-tag', 'apron', 'work-gloves'];
const OPTIONAL_CUT_IDS = new Set(['shower', 'breakfast', 'hair']);
const MANDATORY_ROUTINE_IDS = new Set(['medicine', 'dress', 'wash', 'bag']);
const BUS_POOL = ['100', '200', '302', '405', '512', '701', '820'];
const LEVEL_OPTION_COUNT = { ga: 4, na: 3, da: 2 };

// 자정부터 분 → 'H:MM'
export function fmt(min) {
  const m = ((Math.floor(min) % 1440) + 1440) % 1440;
  return `${Math.floor(m / 60)}:${String(m % 60).padStart(2, '0')}`;
}

// 5분 단위 내림
function floor5(min) {
  return Math.floor(min / 5) * 5;
}

// 중복 없는 배열 병합
function mergeUnique(prev, next) {
  const set = new Set(prev);
  for (const v of next) set.add(v);
  return [...set];
}

// 24시간 분 ↔ 12시간 오전/오후 변환
function toClock12(min) {
  const m = ((Math.floor(min) % 1440) + 1440) % 1440;
  const h24 = Math.floor(m / 60);
  return {
    ampm: h24 < 12 ? 'AM' : 'PM',
    hour12: (h24 % 12) || 12,
    minute: m % 60,
  };
}

function fromClock12(ampm, hour12, minute) {
  return ((ampm === 'PM' ? 12 : 0) + (hour12 % 12)) * 60 + minute;
}

// 공통 장면 베이스 상태
function baseState(sceneId, level) {
  return {
    sceneId,
    level,
    done: false,
    asks: 0,
    hints: 0,
    revealed: false,
    helpReasons: [],
    wrongAttempts: 0,
    selfCorrected: false,
    stepWrongCount: 0,
    hintCue: null,
    feedback: null,
  };
}

// 가/나/다 지원 수준별 오답 처리
function applyWrong(state, { code, message, hintMessage, revealMessage, hintCue, revealCue }) {
  const wrongAttempts = state.wrongAttempts + 1;
  const stepWrongCount = state.stepWrongCount + 1;

  if (state.level === 'ga') {
    return {
      ...state,
      wrongAttempts,
      stepWrongCount,
      feedback: { type: 'error', code, message },
    };
  }

  // 나·다: 1차 오답 되묻기(hints++), 2차 이상 정답 강조(revealed)
  if (stepWrongCount === 1) {
    return {
      ...state,
      wrongAttempts,
      stepWrongCount,
      hints: state.hints + 1,
      helpReasons: [...state.helpReasons, code],
      hintCue: hintCue || code,
      feedback: { type: 'hint', code, message: hintMessage || message },
    };
  }

  return {
    ...state,
    wrongAttempts,
    stepWrongCount,
    revealed: true,
    helpReasons: [...state.helpReasons, `reveal:${code}`],
    hintCue: revealCue || hintCue || code,
    feedback: { type: 'reveal', code, message: revealMessage || hintMessage || message },
  };
}

// 학생이 직접 도움 버튼 요청
function applyAskHint(state, cue, message) {
  return {
    ...state,
    asks: state.asks + 1,
    helpReasons: [...state.helpReasons, 'student_ask'],
    hintCue: cue,
    feedback: { type: 'hint', code: 'ASK_HINT', message },
  };
}

// 통과 완료 처리 (도움 없이 수정했으면 selfCorrected)
function markDone(state, message, extra = {}) {
  const noHelp = state.asks === 0 && state.hints === 0 && !state.revealed;
  const selfCorrected = state.wrongAttempts > 0 && noHelp;
  return {
    ...state,
    ...extra,
    done: true,
    selfCorrected,
    stepWrongCount: 0,
    feedback: { type: 'ok', code: 'OK', message },
  };
}

// 날씨 필수 규칙 평가 (all / any 모두 지원)
function evaluateWeather(selectedSet, weatherRules) {
  const missingIds = [];
  let missedSecond = false;
  let satisfied = true;

  for (const rule of weatherRules) {
    if (rule.mode === 'any') {
      const ok = rule.itemIds.some((id) => selectedSet.has(id));
      if (!ok) {
        satisfied = false;
        missingIds.push(...rule.itemIds);
      }
    } else {
      const miss = rule.itemIds.filter((id) => !selectedSet.has(id));
      if (miss.length > 0) {
        satisfied = false;
        missingIds.push(...miss);
        if (miss.length < rule.itemIds.length) missedSecond = true;
      }
    }
  }

  return { satisfied, missingIds: mergeUnique([], missingIds), missedSecond };
}

// 오늘 필수 물건 규칙 계산
export function requiredForDay({ company, weather } = {}) {
  const companyItems = [...(company?.requiredItems ?? [])];
  const weatherRules = (weather?.effects ?? [])
    .filter((e) => e.type === 'requireItem' && Array.isArray(e.itemIds) && e.itemIds.length > 0)
    .map((e) => ({ itemIds: [...e.itemIds], mode: e.mode || 'all' }));

  const weatherAllIds = mergeUnique([], weatherRules.flatMap((r) => r.itemIds));
  const strictWeatherIds = mergeUnique(
    [],
    weatherRules.filter((r) => r.mode !== 'any').flatMap((r) => r.itemIds),
  );

  return {
    essential: [...ESSENTIAL_IDS],
    company: companyItems,
    weatherRules,
    weatherAllIds,
    allRequired: mergeUnique([...ESSENTIAL_IDS, ...companyItems], strictWeatherIds),
    neutralWeatherAllowed: weather?.id === 'rain' || weather?.id === 'snow',
  };
}

// ---------------------------------------------------------------------------
// 1. E1 card — 출근 안내 카드 (방식 A / B / C)
// ---------------------------------------------------------------------------

export function makeWakeOptions({ plan, level = 'ga', seed = 1, rng } = {}) {
  const r = rng || createRng(seed);
  const prep = plan.routineMinutes ?? Math.max(0, plan.leaveHome - (plan.wakeUp ?? plan.leaveHome));
  const correctWake = floor5(plan.wakeUp ?? (plan.leaveHome - prep));
  const count = LEVEL_OPTION_COUNT[level] ?? 4;

  const chosen = [{ minutes: correctWake, label: fmt(correctWake), reason: 'correct' }];
  const used = new Set([correctWake]);

  const canUse = (m) => m >= 240 && m < 1440 && Math.abs(m - correctWake) > 5 && !used.has(m);

  // 유형 1: 준비 시간 누락, 유형 2: 출근 시각 그대로, 유형 3: 준비 절반 누락 또는 1시간 이름
  const thirdMinutes = randInt(r, 2) === 0
    ? floor5(plan.leaveHome - floor5(prep / 2))
    : (correctWake - 60 >= 240 ? correctWake - 60 : correctWake + 30);

  const candidates = [
    { minutes: floor5(plan.leaveHome), reason: 'no_prep' },
    { minutes: floor5(plan.startTime), reason: 'start_time' },
    { minutes: thirdMinutes, reason: thirdMinutes < correctWake ? 'too_early' : 'half_prep' },
  ];

  for (const c of candidates) {
    if (chosen.length >= count) break;
    if (canUse(c.minutes)) {
      used.add(c.minutes);
      chosen.push({ minutes: c.minutes, label: fmt(c.minutes), reason: c.reason });
    }
  }

  // 충돌 시 폴백 오프셋 적용
  const fallbacks = [30, -45, 60, 15, -30, 90, 45, -15];
  for (const offset of fallbacks) {
    if (chosen.length >= count) break;
    const m = floor5(correctWake + offset);
    if (canUse(m)) {
      used.add(m);
      chosen.push({ minutes: m, label: fmt(m), reason: 'fallback' });
    }
  }

  return shuffle(r, chosen);
}

export function initCard({ plan, company, level = 'ga', method = 'A', seed = 1 } = {}) {
  const r = createRng(seed);
  const prep = plan.routineMinutes ?? Math.max(0, plan.leaveHome - (plan.wakeUp ?? plan.leaveHome));
  const correctWake = floor5(plan.wakeUp ?? (plan.leaveHome - prep));
  const correctLeave = floor5(plan.leaveHome);
  const buffer = plan.arrivalBuffer ?? 10;
  const totalTravel = Math.max(5, plan.startTime - buffer - plan.leaveHome);
  const walkHome = company?.walkMinutes?.homeToStop ?? Math.max(0, (plan.atStop ?? plan.leaveHome) - plan.leaveHome);
  const walkCompany = company?.walkMinutes?.stopToCompany ?? 5;
  const walkMinutes = walkHome + walkCompany;
  const busMinutes = Math.max(5, totalTravel - walkMinutes);
  const optCount = LEVEL_OPTION_COUNT[level] ?? 4;

  const state = {
    ...baseState('card', level),
    method,
    isAfternoon: plan.startTime >= 720,
    correctWake,
    correctLeave,
    chosenWake: null,
    firstChosenWake: null,
    selectedWake: null,
    wakeErrorType: 'none',
    lateWakeCount: 0,
    earlyWakeCount: 0,
    options: method === 'B' ? [] : makeWakeOptions({ plan, level, rng: r }),
  };

  if (method === 'B') {
    const isDa = level === 'da';
    const blocks = isDa
      ? [
          { id: 'prep', kind: 'prep', label: '내 준비', minutes: prep },
          { id: 'travel', kind: 'travel', label: '버스·걷기', minutes: totalTravel },
          { id: 'buffer', kind: 'buffer', label: '여유 시간', minutes: buffer },
        ]
      : [
          { id: 'prep', kind: 'prep', label: '내 준비', minutes: prep },
          { id: 'walk', kind: 'walk', label: '정류장 걷기', minutes: walkMinutes },
          { id: 'bus', kind: 'bus', label: '버스 타기', minutes: busMinutes },
          { id: 'buffer', kind: 'buffer', label: '여유 시간', minutes: buffer },
        ];
    if (level === 'ga') {
      blocks.push({ id: 'tv', kind: 'distractor', label: 'TV 보기', minutes: 30, distractor: true });
    }
    const slotKinds = isDa ? ['prep', 'travel', 'buffer'] : ['prep', 'walk', 'bus', 'buffer'];
    return {
      ...state,
      phase: 'place',
      blocks,
      tray: shuffle(r, blocks).map((b) => b.id),
      slots: slotKinds.map((expected, index) => ({ index, expected, blockId: null })),
      timelineRange: { min: Math.max(0, correctWake - 30), max: plan.startTime },
      calculatedWake: null,
      blockMisplacements: 0,
    };
  }

  if (method === 'C') {
    const fakeBuses = sample(
      r,
      BUS_POOL.filter((b) => b !== String(plan.busNumber)),
      optCount - 1,
    );
    const busOptions = shuffle(r, [String(plan.busNumber), ...fakeBuses]);

    const travelSet = new Set([totalTravel]);
    for (const d of [10, -10, 20, 15, -5]) {
      if (travelSet.size >= optCount) break;
      const v = totalTravel + d;
      if (v >= 5) travelSet.add(v);
    }
    const travelOptions = shuffle(r, [...travelSet]);

    const leaveSet = new Set([correctLeave]);
    for (const cand of [floor5(plan.startTime), correctLeave + 15, correctLeave - 20, correctLeave + 30]) {
      if (leaveSet.size >= optCount) break;
      if (cand >= 240 && cand < 1440) leaveSet.add(cand);
    }
    const leaveOptions = shuffle(r, [...leaveSet]).map((m) => ({ minutes: m, label: fmt(m) }));

    return {
      ...state,
      phase: 'readMap',
      mapInfo: {
        walkMinutes,
        busMinutes,
        totalTravel,
        busNumber: String(plan.busNumber),
        headsign: plan.headsign,
      },
      busOptions,
      travelOptions,
      leaveOptions,
      selectedBus: null,
      selectedTravel: null,
      selectedLeave: null,
      chosenLeave: null,
      mapBusCorrect: false,
      mapTravelCorrect: false,
      mapReadErrors: 0,
      leaveErrors: 0,
    };
  }

  return { ...state, phase: 'chooseWake' };
}

// 기상 시각 제출 공통 판정
function judgeWakeChoice(state, chosen) {
  if (chosen == null) return state;
  const firstChosenWake = state.firstChosenWake ?? chosen;
  const next = { ...state, selectedWake: chosen, chosenWake: chosen, firstChosenWake };

  if (chosen === state.correctWake) {
    return markDone(next, '맞아요! 내일 기상 시각을 정했어요.');
  }

  const isLate = chosen > state.correctWake;
  const updated = {
    ...next,
    wakeErrorType: isLate ? 'late' : 'too_early',
    lateWakeCount: state.lateWakeCount + (isLate ? 1 : 0),
    earlyWakeCount: state.earlyWakeCount + (isLate ? 0 : 1),
  };

  return applyWrong(updated, {
    code: isLate ? 'CARD_WAKE_LATE' : 'CARD_WAKE_EARLY',
    message: isLate ? '그때 일어나면 출근이 늦어요.' : '조금 너무 일찍 일어나는 거예요.',
    hintMessage: '나갈 시각에서 준비 시간을 빼 봐요.',
    revealMessage: `정답은 ${fmt(state.correctWake)}이에요.`,
    hintCue: 'leave_and_prep',
    revealCue: `wake:${state.correctWake}`,
  });
}

// 방식 B 슬롯 유효성 확인 (4블록에서 걷기·버스 교환 허용)
function isValidSlot(slot, block, slotCount) {
  if (block.distractor) return false;
  if (slot.expected === block.kind) return true;
  if (slotCount === 4) {
    const swapKinds = new Set(['walk', 'bus']);
    return swapKinds.has(slot.expected) && swapKinds.has(block.kind);
  }
  return false;
}

export function cardReducer(state, action) {
  if (state.done) return state;

  if (action.type === 'ASK_HINT') {
    const msg = state.method === 'B'
      ? '출근 시각 바로 앞에 여유 시간을 놓아요.'
      : state.method === 'C' && state.phase === 'readMap'
        ? '지도 앱의 버스 번호와 소요 시간을 봐요.'
        : '나갈 시각에서 준비 시간을 빼 봐요.';
    return applyAskHint(state, 'card_hint', msg);
  }

  // 방식 A 또는 방식 C 기상 선택 단계
  if (action.type === 'SELECT_WAKE') {
    return { ...state, selectedWake: action.minutes };
  }
  if (action.type === 'SUBMIT_WAKE') {
    return judgeWakeChoice(state, action.minutes ?? state.selectedWake);
  }

  // 방식 B: 블록 놓기·제거·확정
  if (state.method === 'B') {
    if (action.type === 'PLACE_BLOCK') {
      const block = state.blocks.find((b) => b.id === action.blockId);
      if (!block) return state;
      const targetIndex = action.slotIndex ?? state.slots.findIndex((s) => s.blockId === null);
      const slot = state.slots[targetIndex];
      if (!slot) return state;

      if (!isValidSlot(slot, block, state.slots.length)) {
        const next = { ...state, blockMisplacements: state.blockMisplacements + 1 };
        return applyWrong(next, {
          code: block.distractor ? 'CARD_TIMELINE_DISTRACTOR' : 'CARD_TIMELINE_ORDER',
          message: block.distractor ? '출근 준비에 필요한 블록만 놓아요.' : '준비와 이동 순서를 다시 봐요.',
          hintMessage: '집에서 준비하고, 이동하고, 여유 시간을 둬요.',
          revealMessage: '표시된 빈칸에 알맞은 블록을 놓아요.',
          hintCue: `slot:${slot.expected}`,
          revealCue: `match:${slot.expected}`,
        });
      }

      const slots = state.slots.map((s) => {
        if (s.index === targetIndex) return { ...s, blockId: block.id };
        if (s.blockId === block.id) return { ...s, blockId: null };
        return s;
      });
      const placedIds = new Set(slots.map((s) => s.blockId).filter(Boolean));
      const tray = state.blocks.map((b) => b.id).filter((id) => !placedIds.has(id));
      const allFilled = slots.every((s) => s.blockId !== null);

      return {
        ...state,
        slots,
        tray,
        phase: allFilled ? 'confirm' : 'place',
        calculatedWake: allFilled ? state.correctWake : null,
        stepWrongCount: 0,
        feedback: null,
      };
    }

    if (action.type === 'REMOVE_BLOCK') {
      const slot = state.slots[action.slotIndex];
      if (!slot || !slot.blockId) return state;
      const slots = state.slots.map((s) => (s.index === action.slotIndex ? { ...s, blockId: null } : s));
      return {
        ...state,
        slots,
        tray: [...state.tray, slot.blockId],
        phase: 'place',
        calculatedWake: null,
      };
    }

    if (action.type === 'CONFIRM_TIMELINE' || action.type === 'SUBMIT') {
      const allFilled = state.slots.every((s) => s.blockId !== null);
      if (!allFilled) {
        return applyWrong(
          { ...state, blockMisplacements: state.blockMisplacements + 1 },
          {
            code: 'CARD_TIMELINE_ORDER',
            message: '빈칸에 시간 블록을 모두 채워요.',
            hintCue: 'empty_slot',
          },
        );
      }
      return judgeWakeChoice(state, action.minutes ?? state.calculatedWake);
    }
  }

  // 방식 C: 지도 읽기 → 출발 시각 → 기상 시각
  if (state.method === 'C') {
    if (action.type === 'SELECT_MAP') {
      return {
        ...state,
        selectedBus: action.busNumber !== undefined ? String(action.busNumber) : state.selectedBus,
        selectedTravel: action.travelMinutes !== undefined ? action.travelMinutes : state.selectedTravel,
      };
    }

    if (action.type === 'SELECT_LEAVE') {
      return { ...state, selectedLeave: action.minutes };
    }

    if (action.type === 'SUBMIT_MAP' || (action.type === 'SUBMIT' && state.phase === 'readMap')) {
      const busOk = state.selectedBus === state.mapInfo.busNumber;
      const travelOk = state.selectedTravel === state.mapInfo.totalTravel;
      if (busOk && travelOk) {
        return {
          ...state,
          mapBusCorrect: true,
          mapTravelCorrect: true,
          phase: 'chooseLeave',
          stepWrongCount: 0,
          hintCue: null,
          feedback: { type: 'ok', code: 'MAP_OK', message: '잘 찾았어요! 이제 나갈 시각을 골라요.' },
        };
      }
      return applyWrong(
        {
          ...state,
          mapBusCorrect: busOk,
          mapTravelCorrect: travelOk,
          mapReadErrors: state.mapReadErrors + 1,
        },
        {
          code: 'CARD_MAP_READ_FAIL',
          message: '지도 앱의 버스 번호와 시간을 다시 봐요.',
          hintMessage: '지도 화면에 적힌 숫자를 확인해요.',
          revealMessage: `${state.mapInfo.busNumber}번, ${state.mapInfo.totalTravel}분이에요.`,
          hintCue: !busOk ? 'map_bus' : 'map_travel',
          revealCue: 'map_both',
        },
      );
    }

    if (action.type === 'SUBMIT_LEAVE' || (action.type === 'SUBMIT' && state.phase === 'chooseLeave')) {
      if (state.selectedLeave == null) return state;
      if (state.selectedLeave === state.correctLeave) {
        return {
          ...state,
          chosenLeave: state.selectedLeave,
          phase: 'chooseWake',
          stepWrongCount: 0,
          hintCue: null,
          feedback: { type: 'ok', code: 'LEAVE_OK', message: '맞아요! 이제 일어날 시각을 골라요.' },
        };
      }
      return applyWrong(
        { ...state, chosenLeave: state.selectedLeave, leaveErrors: state.leaveErrors + 1 },
        {
          code: 'CARD_LEAVE_WRONG',
          message: '출근 시각에서 이동 시간과 여유 10분을 빼 봐요.',
          hintMessage: '지도에서 본 이동 시간을 빼 봐요.',
          revealMessage: `나갈 시각은 ${fmt(state.correctLeave)}이에요.`,
          hintCue: 'leave_calc',
          revealCue: `leave:${state.correctLeave}`,
        },
      );
    }
  }

  if (action.type === 'SUBMIT') {
    return judgeWakeChoice(state, state.selectedWake);
  }

  return state;
}

export function cardSummary(state) {
  return {
    sceneId: 'card',
    level: state.level,
    method: state.method,
    done: state.done,
    asks: state.asks,
    hints: state.hints,
    revealed: state.revealed,
    helpReasons: [...state.helpReasons],
    selfCorrected: state.selfCorrected,
    wrongAttempts: state.wrongAttempts,
    correctWake: state.correctWake,
    correctWakeText: fmt(state.correctWake),
    chosenWake: state.chosenWake,
    chosenWakeText: state.chosenWake != null ? fmt(state.chosenWake) : null,
    firstChosenWake: state.firstChosenWake,
    wakeErrorType: state.wakeErrorType,
    lateWakeCount: state.lateWakeCount,
    earlyWakeCount: state.earlyWakeCount,
    placedBlocksCount: state.method === 'B' ? state.slots.filter((s) => s.blockId).length : undefined,
    blockMisplacements: state.method === 'B' ? state.blockMisplacements : undefined,
    mapBusCorrect: state.method === 'C' ? state.mapBusCorrect : undefined,
    mapTravelCorrect: state.method === 'C' ? state.mapTravelCorrect : undefined,
    mapReadErrors: state.method === 'C' ? state.mapReadErrors : undefined,
    correctLeave: state.method === 'C' ? state.correctLeave : undefined,
    chosenLeave: state.method === 'C' ? state.chosenLeave : undefined,
    leaveErrors: state.method === 'C' ? state.leaveErrors : undefined,
  };
}

export function fromCard(summary) {
  const help = {
    hints: summary.asks + summary.hints,
    revealed: summary.revealed,
    reasons: [...(summary.helpReasons || [])],
  };
  const errors = [];

  if (summary.done && help.hints === 0 && !help.revealed) {
    if (summary.wrongAttempts > 0 && summary.selfCorrected) {
      errors.push({ grade: 'allowed', code: 'CARD_SELF_FIXED', n: summary.wrongAttempts });
    }
    return { errors, help };
  }

  if (summary.lateWakeCount > 0) errors.push({ grade: 'critical', code: 'CARD_WAKE_LATE', n: summary.lateWakeCount });
  if (summary.earlyWakeCount > 0) errors.push({ grade: 'task', code: 'CARD_WAKE_EARLY', n: summary.earlyWakeCount });
  if ((summary.blockMisplacements || 0) > 0) {
    errors.push({ grade: 'task', code: 'CARD_TIMELINE_ORDER', n: summary.blockMisplacements });
  }
  if ((summary.mapReadErrors || 0) > 0) {
    errors.push({ grade: 'task', code: 'CARD_MAP_READ_FAIL', n: summary.mapReadErrors });
  }
  if ((summary.leaveErrors || 0) > 0) {
    errors.push({ grade: 'task', code: 'CARD_LEAVE_WRONG', n: summary.leaveErrors });
  }
  return { errors, help };
}

// ---------------------------------------------------------------------------
// 2. E1 alarm — 알람 맞추기
// ---------------------------------------------------------------------------

export function initAlarm({ plan, targetWake, level = 'ga', seed = 1 } = {}) {
  const r = createRng(seed);
  const prep = plan?.routineMinutes ?? 0;
  const correctWake = floor5(targetWake ?? plan.wakeUp ?? (plan.leaveHome - prep));

  // 초기 알람: 정답에서 ±35~95분 오프셋 (5분 단위)
  const offsetSteps = 7 + randInt(r, 13);
  const sign = randInt(r, 2) === 0 ? 1 : -1;
  let initialMin = correctWake + sign * offsetSteps * 5;
  if (initialMin < 0 || initialMin >= 1440) {
    initialMin = correctWake - sign * offsetSteps * 5;
  }
  initialMin = Math.max(0, Math.min(1435, floor5(initialMin)));
  const clock = toClock12(initialMin);

  return {
    ...baseState('alarm', level),
    correctWake,
    ampm: clock.ampm,
    hour12: clock.hour12,
    minute: clock.minute,
    enabled: r() >= 0.5,
    showTarget: level !== 'ga',
    savedAlarm: null,
    alarmEnabledOnSave: false,
    savedWhileOffCount: 0,
    wrongAmPmCount: 0,
    wrongTimeCount: 0,
    wrongTimeLateCount: 0,
    wrongTimeEarlyCount: 0,
    earlyMarginAccepted: false,
  };
}

export function alarmReducer(state, action) {
  if (state.done) return state;

  if (action.type === 'ASK_HINT') {
    return applyAskHint(state, 'target_time', `목표 시각 ${fmt(state.correctWake)}에 맞춰요.`);
  }
  if (action.type === 'TOGGLE_TARGET') {
    return { ...state, showTarget: !state.showTarget };
  }
  if (action.type === 'TOGGLE_AMPM') {
    return { ...state, ampm: state.ampm === 'AM' ? 'PM' : 'AM' };
  }
  if (action.type === 'SET_AMPM') {
    return { ...state, ampm: action.ampm === 'PM' ? 'PM' : 'AM' };
  }
  if (action.type === 'STEP_HOUR') {
    // 1~12 순환, 오전/오후는 자동 전환하지 않음
    const delta = action.delta ?? 1;
    const hour12 = ((((state.hour12 - 1 + delta) % 12) + 12) % 12) + 1;
    return { ...state, hour12 };
  }
  if (action.type === 'STEP_MINUTE') {
    // 5분 단위 0~55 순환
    const delta = action.delta ?? 5;
    const minute = ((((state.minute + delta) % 60) + 60) % 60);
    return { ...state, minute };
  }
  if (action.type === 'SET_TIME') {
    const c = toClock12(floor5(action.minutes));
    return { ...state, ampm: c.ampm, hour12: c.hour12, minute: c.minute };
  }
  if (action.type === 'TOGGLE_ENABLED') {
    return { ...state, enabled: !state.enabled };
  }
  if (action.type === 'SET_ENABLED') {
    return { ...state, enabled: Boolean(action.enabled) };
  }

  if (action.type === 'SAVE' || action.type === 'SUBMIT') {
    const currentMin = fromClock12(state.ampm, state.hour12, state.minute);
    const targetClock = toClock12(state.correctWake);

    if (!state.enabled) {
      return applyWrong(
        { ...state, savedWhileOffCount: state.savedWhileOffCount + 1 },
        {
          code: 'ALARM_SAVED_OFF',
          message: '알람 스위치가 꺼져 있어요.',
          hintMessage: '알람 스위치를 켜고 저장해요.',
          revealMessage: '켜짐(ON) 스위치를 눌러 주세요.',
          hintCue: 'switch',
          revealCue: 'switch_on',
        },
      );
    }

    if (
      state.hour12 === targetClock.hour12 &&
      state.minute === targetClock.minute &&
      state.ampm !== targetClock.ampm
    ) {
      return applyWrong(
        { ...state, wrongAmPmCount: state.wrongAmPmCount + 1 },
        {
          code: 'ALARM_WRONG_AMPM',
          message: '오전인지 오후인지 다시 봐요.',
          hintMessage: `${targetClock.ampm === 'AM' ? '오전' : '오후'} 버튼을 확인해요.`,
          revealMessage: `${targetClock.ampm === 'AM' ? '오전' : '오후'}으로 바꿔 주세요.`,
          hintCue: 'ampm',
          revealCue: `ampm:${targetClock.ampm}`,
        },
      );
    }

    const diff = currentMin - state.correctWake;
    if (diff === 0 || diff === -5) {
      const earlyMarginAccepted = diff === -5;
      return markDone(
        state,
        earlyMarginAccepted ? '5분 일찍 맞췄어요, 좋아요!' : '좋아요! 알람을 잘 맞췄어요.',
        {
          savedAlarm: currentMin,
          alarmEnabledOnSave: true,
          earlyMarginAccepted,
        },
      );
    }

    const isLate = diff > 0;
    return applyWrong(
      {
        ...state,
        wrongTimeCount: state.wrongTimeCount + 1,
        wrongTimeLateCount: state.wrongTimeLateCount + (isLate ? 1 : 0),
        wrongTimeEarlyCount: state.wrongTimeEarlyCount + (isLate ? 0 : 1),
      },
      {
        code: isLate ? 'ALARM_TIME_LATE' : 'ALARM_TIME_EARLY',
        message: isLate ? '목표 시각보다 늦게 맞췄어요.' : '목표 시각보다 너무 빨라요.',
        hintMessage: '위에 적힌 시각과 똑같이 맞춰요.',
        revealMessage: `목표 시각은 ${fmt(state.correctWake)}이에요.`,
        hintCue: 'time',
        revealCue: `time:${state.correctWake}`,
      },
    );
  }

  return state;
}

export function alarmSummary(state) {
  return {
    sceneId: 'alarm',
    level: state.level,
    done: state.done,
    asks: state.asks,
    hints: state.hints,
    revealed: state.revealed,
    helpReasons: [...state.helpReasons],
    selfCorrected: state.selfCorrected,
    wrongAttempts: state.wrongAttempts,
    correctWake: state.correctWake,
    correctWakeText: fmt(state.correctWake),
    savedAlarm: state.savedAlarm,
    savedAlarmText: state.savedAlarm != null ? fmt(state.savedAlarm) : null,
    alarmEnabledOnSave: state.alarmEnabledOnSave,
    savedWhileOffCount: state.savedWhileOffCount,
    wrongAmPmCount: state.wrongAmPmCount,
    wrongTimeCount: state.wrongTimeCount,
    wrongTimeLateCount: state.wrongTimeLateCount,
    wrongTimeEarlyCount: state.wrongTimeEarlyCount,
    earlyMarginAccepted: state.earlyMarginAccepted,
  };
}

export function fromAlarm(summary) {
  const help = {
    hints: summary.asks + summary.hints,
    revealed: summary.revealed,
    reasons: [...(summary.helpReasons || [])],
  };
  const errors = [];

  if (summary.done && help.hints === 0 && !help.revealed) {
    if (summary.earlyMarginAccepted) errors.push({ grade: 'allowed', code: 'ALARM_EARLY_5M', n: 1 });
    if (summary.wrongAttempts > 0 && summary.selfCorrected) {
      errors.push({ grade: 'allowed', code: 'ALARM_SELF_FIXED', n: summary.wrongAttempts });
    }
    return { errors, help };
  }

  if (summary.savedWhileOffCount > 0) {
    errors.push({ grade: 'critical', code: 'ALARM_SAVED_OFF', n: summary.savedWhileOffCount });
  }
  if (summary.wrongAmPmCount > 0) {
    errors.push({ grade: 'critical', code: 'ALARM_WRONG_AMPM', n: summary.wrongAmPmCount });
  }
  if (summary.wrongTimeLateCount > 0) {
    errors.push({ grade: 'critical', code: 'ALARM_TIME_LATE', n: summary.wrongTimeLateCount });
  }
  if (summary.wrongTimeEarlyCount > 0) {
    errors.push({ grade: 'task', code: 'ALARM_TIME_EARLY', n: summary.wrongTimeEarlyCount });
  }
  if (summary.earlyMarginAccepted) errors.push({ grade: 'allowed', code: 'ALARM_EARLY_5M', n: 1 });
  return { errors, help };
}

// ---------------------------------------------------------------------------
// 3. E1 bag — 전날 가방 챙기기
// ---------------------------------------------------------------------------

export function makeBagItems({ items = [], company, weather, level = 'ga', seed = 1, rng } = {}) {
  const r = rng || createRng(seed);
  const req = requiredForDay({ company, weather });
  const targetSize = level === 'da' ? 8 : level === 'na' ? 9 : 10;
  const byId = new Map(items.map((it) => [it.id, it]));

  const chosenIds = new Set();
  const addId = (id) => {
    if (byId.has(id)) chosenIds.add(id);
  };

  for (const id of req.essential) addId(id);
  for (const id of req.company) addId(id);
  for (const id of req.weatherAllIds) addId(id);

  // 비·눈 예보일 때만 중립 물건(장화) 노출
  if (req.neutralWeatherAllowed) {
    for (const it of items) {
      if (it.neutral) addId(it.id);
    }
  }

  // 다른 회사 준비물은 혼동 방지를 위해 제외
  const otherCompanySet = new Set(COMPANY_ITEM_IDS.filter((id) => !req.company.includes(id)));
  const distractors = items.filter((it) => it.distractor && !chosenIds.has(it.id));
  const wrongWeathers = items.filter(
    (it) => WEATHER_ITEM_IDS.includes(it.id) && !req.weatherAllIds.includes(it.id) && !chosenIds.has(it.id),
  );

  const wantDistractors = Math.min(level === 'da' ? 2 : 3, distractors.length, Math.max(0, targetSize - chosenIds.size));
  for (const it of sample(r, distractors, wantDistractors)) addId(it.id);

  const remainAfterDist = Math.max(0, targetSize - chosenIds.size);
  for (const it of sample(r, wrongWeathers, Math.min(remainAfterDist, wrongWeathers.length))) addId(it.id);

  // 남은 칸은 나머지 방해 물건 등으로 채움
  if (chosenIds.size < targetSize) {
    const rest = items.filter((it) => !chosenIds.has(it.id) && !otherCompanySet.has(it.id) && !it.neutral);
    for (const it of sample(r, rest, Math.min(targetSize - chosenIds.size, rest.length))) addId(it.id);
  }

  return shuffle(r, [...chosenIds].map((id) => byId.get(id)));
}

export function initBag({ items = [], company, weather, level = 'ga', seed = 1 } = {}) {
  const r = createRng(seed);
  const req = requiredForDay({ company, weather });
  const pool = makeBagItems({ items, company, weather, level, rng: r });

  return {
    ...baseState('bag', level),
    forecastWeather: weather?.id ?? 'sunny',
    companyName: company?.name ?? '',
    requirements: req,
    pool,
    packed: [],
    missingEssential: [],
    missingCompany: [],
    missingWeather: [],
    packedDistractors: [],
    packedWrongWeather: [],
    packedNeutral: [],
    errorCounts: { essential: 0, company: 0, weather: 0, distractor: 0, wrongWeather: 0 },
  };
}

export function bagReducer(state, action) {
  if (state.done) return state;

  if (action.type === 'ASK_HINT') {
    return applyAskHint(state, 'banner', '위 안내를 보고 빠진 물건을 찾아봐요.');
  }

  if (action.type === 'TOGGLE_ITEM' || action.type === 'PACK_ITEM' || action.type === 'UNPACK_ITEM') {
    const item = state.pool.find((it) => it.id === action.itemId);
    if (!item) return state;
    const isPacked = state.packed.includes(item.id);

    if (action.type === 'UNPACK_ITEM' || (action.type === 'TOGGLE_ITEM' && isPacked)) {
      return { ...state, packed: state.packed.filter((id) => id !== item.id) };
    }
    if (isPacked) return state;

    // 다 수준은 방해 물건 탭 시 즉시 거부 안내
    if (state.level === 'da' && item.distractor) {
      const next = {
        ...state,
        packedDistractors: mergeUnique(state.packedDistractors, [item.id]),
        errorCounts: { ...state.errorCounts, distractor: state.errorCounts.distractor + 1 },
      };
      return applyWrong(next, {
        code: 'BAG_DISTRACTOR',
        message: '이건 집에 두고 가요.',
        hintMessage: '회사에 가져갈 물건만 골라요.',
        revealMessage: '꼭 필요한 물건만 챙겨요.',
        hintCue: `distractor:${item.id}`,
      });
    }

    const packed = [...state.packed, item.id];
    if (item.neutral) {
      const msg = state.requirements.neutralWeatherAllowed
        ? '장화도 좋아요. 편한 걸로 신어요.'
        : '오늘은 비가 안 와서 운동화가 편해요.';
      return {
        ...state,
        packed,
        packedNeutral: mergeUnique(state.packedNeutral, [item.id]),
        feedback: { type: 'neutral', code: 'BAG_NEUTRAL_BOOTS', message: msg },
      };
    }

    return { ...state, packed, feedback: null };
  }

  if (action.type === 'SUBMIT') {
    const byId = new Map(state.pool.map((it) => [it.id, it]));
    const packedSet = new Set(state.packed);
    const req = state.requirements;

    const missEss = req.essential.filter((id) => !packedSet.has(id));
    const missComp = req.company.filter((id) => !packedSet.has(id));
    const weatherEval = evaluateWeather(packedSet, req.weatherRules);
    const missWeather = weatherEval.missingIds;
    const distractors = state.packed.filter((id) => byId.get(id)?.distractor);
    const wrongWeather = state.packed.filter(
      (id) => WEATHER_ITEM_IDS.includes(id) && !req.weatherAllIds.includes(id),
    );
    const neutrals = state.packed.filter((id) => byId.get(id)?.neutral);

    if (
      missEss.length === 0 &&
      missComp.length === 0 &&
      weatherEval.satisfied &&
      distractors.length === 0 &&
      wrongWeather.length === 0
    ) {
      return markDone(state, '잘 챙겼어요! 이제 푹 주무세요.', { packedNeutral: neutrals });
    }

    const errorCounts = {
      essential: state.errorCounts.essential + (missEss.length > 0 ? 1 : 0),
      company: state.errorCounts.company + (missComp.length > 0 ? 1 : 0),
      weather: state.errorCounts.weather + (missWeather.length > 0 ? 1 : 0),
      distractor: state.errorCounts.distractor + (distractors.length > 0 ? 1 : 0),
      wrongWeather: state.errorCounts.wrongWeather + (wrongWeather.length > 0 ? 1 : 0),
    };

    const next = {
      ...state,
      missingEssential: mergeUnique(state.missingEssential, missEss),
      missingCompany: mergeUnique(state.missingCompany, missComp),
      missingWeather: mergeUnique(state.missingWeather, missWeather),
      packedDistractors: mergeUnique(state.packedDistractors, distractors),
      packedWrongWeather: mergeUnique(state.packedWrongWeather, wrongWeather),
      packedNeutral: mergeUnique(state.packedNeutral, neutrals),
      errorCounts,
    };

    const hasUnneeded = distractors.length > 0 || wrongWeather.length > 0;
    const primary = hasUnneeded
      ? { code: 'BAG_DISTRACTOR', message: '회사에 안 가져가는 물건이 있어요.', cue: 'unneeded' }
      : missEss.length > 0
        ? { code: 'BAG_MISS_ESSENTIAL', message: '꼭 필요한 물건이 빠졌어요.', cue: 'essential' }
        : missComp.length > 0
          ? { code: 'BAG_MISS_COMPANY', message: '회사 준비물이 빠졌어요.', cue: 'company' }
          : { code: 'BAG_MISS_WEATHER', message: '내일 날씨에 맞는 물건을 챙겨요.', cue: 'weather' };

    return applyWrong(next, {
      code: primary.code,
      message: primary.message,
      hintMessage: '위 안내를 보고 빠진 걸 찾아봐요.',
      revealMessage: '표시된 물건을 챙기고 불필요한 물건은 빼요.',
      hintCue: primary.cue,
      revealCue: 'bag_reveal',
    });
  }

  return state;
}

export function bagSummary(state) {
  return {
    sceneId: 'bag',
    level: state.level,
    done: state.done,
    asks: state.asks,
    hints: state.hints,
    revealed: state.revealed,
    helpReasons: [...state.helpReasons],
    selfCorrected: state.selfCorrected,
    wrongAttempts: state.wrongAttempts,
    forecastWeather: state.forecastWeather,
    requiredItems: [...state.requirements.allRequired],
    packedItems: [...state.packed],
    missingEssential: [...state.missingEssential],
    missingCompany: [...state.missingCompany],
    missingWeather: [...state.missingWeather],
    packedDistractors: [...state.packedDistractors],
    packedWrongWeather: [...state.packedWrongWeather],
    packedNeutral: [...state.packedNeutral],
    errorCounts: { ...state.errorCounts },
  };
}

export function fromBag(summary) {
  const help = {
    hints: summary.asks + summary.hints,
    revealed: summary.revealed,
    reasons: [...(summary.helpReasons || [])],
  };
  const errors = [];

  if (summary.done && help.hints === 0 && !help.revealed) {
    if (summary.packedNeutral.length > 0) {
      errors.push({ grade: 'allowed', code: 'BAG_NEUTRAL_BOOTS', n: summary.packedNeutral.length });
    }
    if (summary.wrongAttempts > 0 && summary.selfCorrected) {
      errors.push({ grade: 'allowed', code: 'BAG_SELF_FIXED', n: summary.wrongAttempts });
    }
    return { errors, help };
  }

  const c = summary.errorCounts;
  if (c.essential > 0) errors.push({ grade: 'critical', code: 'BAG_MISS_ESSENTIAL', n: c.essential });
  if (c.company > 0) errors.push({ grade: 'task', code: 'BAG_MISS_COMPANY', n: c.company });
  if (c.weather > 0) errors.push({ grade: 'task', code: 'BAG_MISS_WEATHER', n: c.weather });
  if (c.distractor + c.wrongWeather > 0) {
    errors.push({ grade: 'task', code: 'BAG_DISTRACTOR', n: c.distractor + c.wrongWeather });
  }
  if (summary.packedNeutral.length > 0) {
    errors.push({ grade: 'allowed', code: 'BAG_NEUTRAL_BOOTS', n: summary.packedNeutral.length });
  }
  return { errors, help };
}

// ---------------------------------------------------------------------------
// 4. E2 morning — 기상 및 아침 준비 (Lv.3 늦잠 분기 포함)
// ---------------------------------------------------------------------------

export function initMorning({
  plan,
  routine = [],
  company,
  level = 'ga',
  overslept = false,
  oversleptMin,
  seed = 1,
} = {}) {
  const r = createRng(seed);
  const isOverslept = Boolean(overslept);
  const delay = isOverslept ? (oversleptMin ?? 15) : 0;
  const prep = plan.routineMinutes ?? routine.reduce((s, x) => s + x.minutes, 0);
  const wakeMin = floor5(plan.wakeUp ?? (plan.leaveHome - prep));
  const currentTime = wakeMin + delay;
  const reducibleMin = routine
    .filter((it) => OPTIONAL_CUT_IDS.has(it.activityId))
    .reduce((s, it) => s + it.minutes, 0);

  const canMakeOnTime = !isOverslept || reducibleMin >= delay;
  const resolutionPath = !isOverslept ? 'normal' : canMakeOnTime ? 'rush_cut' : 'notify_company';
  const expectedLateMin = resolutionPath === 'notify_company' ? Math.max(1, delay - reducibleMin) : 0;

  // Lv.3 연락 문구 보기 (다 2개, 가·나 3개)
  const rawMessages = [
    {
      id: 'proper',
      quality: 'proper',
      text: `늦잠을 자서 ${expectedLateMin}분 정도 늦을 것 같아요. 죄송합니다.`,
    },
    { id: 'incomplete', quality: 'incomplete', text: '저 늦어요.' },
  ];
  if (level !== 'da') {
    rawMessages.push({ id: 'absent', quality: 'absent', text: '오늘 그냥 쉴게요.' });
  }
  const messageOptions = shuffle(r, rawMessages);

  // 상황 판단 보기
  const decisionOptions = resolutionPath === 'rush_cut'
    ? (level === 'da' ? ['rush', 'normal'] : ['rush', 'normal', 'contact'])
    : resolutionPath === 'notify_company'
      ? (level === 'da' ? ['contact', 'go_silent'] : ['contact', 'go_silent', 'absent'])
      : [];

  return {
    ...baseState('morning', level),
    isAfternoon: plan.startTime >= 720,
    companyName: company?.name ?? '',
    leaveHome: plan.leaveHome,
    wakeMin,
    currentTime,
    isOverslept,
    oversleptMin: delay,
    reducibleMin,
    routine: routine.map((it) => ({
      ...it,
      mandatory: MANDATORY_ROUTINE_IDS.has(it.activityId),
    })),
    resolutionPath,
    phase: isOverslept ? 'decide' : 'alarm',
    decisionOptions,
    messageOptions,
    snoozeAttempts: 0,
    cutActivities: [],
    savedMinutes: 0,
    triedSkipMandatory: false,
    skippedMedAttempt: false,
    skipMedCount: 0,
    skipMandatoryCount: 0,
    cutShortCount: 0,
    wrongDecideCount: 0,
    noContactAttempts: 0,
    improperMsgCount: 0,
    contactedCompany: false,
    contactMessageQuality: undefined,
    selectedMessageId: null,
    leavingLateMin: expectedLateMin,
  };
}

export function morningReducer(state, action) {
  if (state.done) return state;

  if (action.type === 'ASK_HINT') {
    const msg = !state.isOverslept
      ? '알람을 끄고 바로 일어나요.'
      : state.resolutionPath === 'rush_cut'
        ? '약과 옷 입기는 빼지 말고 다른 준비를 줄여요.'
        : '늦을 때는 회사에 먼저 이유와 시간을 알려요.';
    return applyAskHint(state, `morning_${state.phase}`, msg);
  }

  // 정상 기상 흐름
  if (!state.isOverslept) {
    if (action.type === 'CHOOSE_ALARM') {
      if (action.choice === 'snooze') {
        return applyWrong(
          { ...state, snoozeAttempts: state.snoozeAttempts + 1 },
          {
            code: 'MORNING_SNOOZE',
            message: '더 자면 출근 시간이 늦어져요.',
            hintMessage: '일어나기 버튼을 눌러 봐요.',
            revealMessage: '지금 바로 일어나야 제시간에 가요.',
            hintCue: 'wake_btn',
            revealCue: 'wake_only',
          },
        );
      }
      if (action.choice === 'wake') {
        return {
          ...state,
          phase: 'routine',
          stepWrongCount: 0,
          hintCue: null,
          feedback: { type: 'ok', code: 'WOKE_UP', message: '좋아요! 출근 준비를 시작해요.' },
        };
      }
    }

    if ((action.type === 'COMPLETE_ROUTINE' || action.type === 'SUBMIT') && state.phase === 'routine') {
      return markDone(state, '준비를 마쳤어요! 날씨를 확인해요.', {
        currentTime: state.leaveHome,
        leavingLateMin: 0,
      });
    }
    return state;
  }

  // Lv.3 늦잠 흐름 — 1단계 상황 판단
  if (action.type === 'CHOOSE_DECISION' && state.phase === 'decide') {
    if (state.resolutionPath === 'rush_cut') {
      if (action.choice === 'rush') {
        return {
          ...state,
          phase: 'cutRoutine',
          stepWrongCount: 0,
          hintCue: null,
          feedback: { type: 'ok', code: 'DECIDE_RUSH', message: '늦지 않게 줄일 준비를 골라 봐요.' },
        };
      }
      const isContact = action.choice === 'contact';
      return applyWrong(
        { ...state, wrongDecideCount: state.wrongDecideCount + 1 },
        {
          code: 'MORNING_DECIDE_WRONG',
          message: isContact ? '먼저 준비를 줄여볼 수 있어요.' : '평소대로 하면 출근이 늦어요.',
          hintMessage: '덜 급한 준비를 줄여서 서둘러 봐요.',
          revealMessage: '서두르기를 선택해요.',
          hintCue: 'choice_rush',
        },
      );
    }

    // 경로 ②: 지각 확정 → 회사 연락
    if (action.choice === 'contact') {
      return {
        ...state,
        phase: 'contactMessage',
        stepWrongCount: 0,
        hintCue: null,
        feedback: { type: 'ok', code: 'DECIDE_CONTACT', message: '회사에 보낼 알맞은 말을 골라요.' },
      };
    }
    return applyWrong(
      { ...state, noContactAttempts: state.noContactAttempts + 1 },
      {
        code: 'MORNING_NO_CONTACT',
        message: '늦을 때는 회사에 먼저 연락해요.',
        hintMessage: '담당자님께 먼저 알려 드려요.',
        revealMessage: '회사에 연락하기를 선택해요.',
        hintCue: 'choice_contact',
      },
    );
  }

  // 경로 ① — 2단계 생략 활동 선택
  if (state.phase === 'cutRoutine') {
    if (action.type === 'TOGGLE_CUT') {
      const item = state.routine.find((it) => it.activityId === action.activityId);
      if (!item) return state;

      if (item.activityId === 'medicine') {
        return applyWrong(
          {
            ...state,
            triedSkipMandatory: true,
            skippedMedAttempt: true,
            skipMedCount: state.skipMedCount + 1,
          },
          {
            code: 'MORNING_SKIP_MEDS',
            message: '약은 건강을 위해 꼭 먹어야 해요.',
            hintMessage: '약 말고 다른 준비를 줄여 봐요.',
            revealMessage: '샤워나 아침처럼 줄일 수 있는 준비를 골라요.',
            hintCue: 'optional_cards',
          },
        );
      }

      if (item.mandatory) {
        return applyWrong(
          {
            ...state,
            triedSkipMandatory: true,
            skipMandatoryCount: state.skipMandatoryCount + 1,
          },
          {
            code: 'MORNING_SKIP_MANDATORY',
            message: '약과 옷 입기는 빼면 안 돼요.',
            hintMessage: '줄일 수 있는 준비를 다시 골라 봐요.',
            revealMessage: '표시된 준비 카드를 눌러 줄여요.',
            hintCue: 'optional_cards',
          },
        );
      }

      const exists = state.cutActivities.includes(item.activityId);
      const cutActivities = exists
        ? state.cutActivities.filter((id) => id !== item.activityId)
        : [...state.cutActivities, item.activityId];
      const savedMinutes = state.routine
        .filter((it) => cutActivities.includes(it.activityId))
        .reduce((s, it) => s + it.minutes, 0);

      return { ...state, cutActivities, savedMinutes, feedback: null };
    }

    if (action.type === 'SUBMIT') {
      if (state.savedMinutes < state.oversleptMin) {
        return applyWrong(
          { ...state, cutShortCount: state.cutShortCount + 1 },
          {
            code: 'MORNING_CUT_SHORT',
            message: '조금 더 줄여야 제시간에 가요.',
            hintMessage: `${state.oversleptMin}분 이상 줄여야 해요.`,
            revealMessage: '표시된 준비를 더 줄여 주세요.',
            hintCue: 'optional_cards',
          },
        );
      }
      return markDone(state, '잘 대처했어요! 날씨를 확인해요.', {
        currentTime: state.leaveHome,
        leavingLateMin: 0,
      });
    }
  }

  // 경로 ② — 2단계 회사 연락 문구 선택
  if (state.phase === 'contactMessage') {
    if (action.type === 'SELECT_MESSAGE') {
      return { ...state, selectedMessageId: action.messageId };
    }
    if (action.type === 'SEND_MESSAGE' || action.type === 'SUBMIT') {
      const msgId = action.messageId ?? state.selectedMessageId;
      const opt = state.messageOptions.find((m) => m.id === msgId);
      if (!opt) return state;

      if (opt.quality === 'proper') {
        return markDone(state, '잘 대처했어요! 날씨를 확인해요.', {
          selectedMessageId: opt.id,
          contactedCompany: true,
          contactMessageQuality: 'proper',
        });
      }

      return applyWrong(
        {
          ...state,
          selectedMessageId: opt.id,
          contactMessageQuality: opt.quality,
          improperMsgCount: state.improperMsgCount + 1,
        },
        {
          code: 'MORNING_MSG_IMPROPER',
          message: '늦는 이유와 예상 시간을 예의 있게 알려요.',
          hintMessage: '죄송하다는 말과 몇 분 늦는지 적힌 말을 골라요.',
          revealMessage: '사유와 시간이 담긴 문구를 선택해요.',
          hintCue: 'msg_proper',
        },
      );
    }
  }

  return state;
}

export function morningSummary(state) {
  return {
    sceneId: 'morning',
    level: state.level,
    done: state.done,
    asks: state.asks,
    hints: state.hints,
    revealed: state.revealed,
    helpReasons: [...state.helpReasons],
    selfCorrected: state.selfCorrected,
    wrongAttempts: state.wrongAttempts,
    isOverslept: state.isOverslept,
    oversleptMin: state.oversleptMin,
    snoozeAttempts: state.snoozeAttempts,
    resolutionPath: state.resolutionPath,
    cutActivities: [...state.cutActivities],
    savedMinutes: state.savedMinutes,
    triedSkipMandatory: state.triedSkipMandatory,
    skippedMedAttempt: state.skippedMedAttempt,
    skipMedCount: state.skipMedCount,
    skipMandatoryCount: state.skipMandatoryCount,
    cutShortCount: state.cutShortCount,
    wrongDecideCount: state.wrongDecideCount,
    noContactAttempts: state.noContactAttempts,
    improperMsgCount: state.improperMsgCount,
    contactedCompany: state.contactedCompany,
    contactMessageQuality: state.contactMessageQuality,
    leavingLateMin: state.leavingLateMin,
  };
}

export function fromMorning(summary) {
  const help = {
    hints: summary.asks + summary.hints,
    revealed: summary.revealed,
    reasons: [...(summary.helpReasons || [])],
  };
  const errors = [];

  if (summary.done && help.hints === 0 && !help.revealed) {
    if (summary.wrongAttempts > 0 && summary.selfCorrected) {
      errors.push({ grade: 'allowed', code: 'MORNING_SELF_FIXED', n: summary.wrongAttempts });
    }
    return { errors, help };
  }

  if (summary.snoozeAttempts > 0) errors.push({ grade: 'task', code: 'MORNING_SNOOZE', n: summary.snoozeAttempts });
  if (summary.skipMedCount > 0) errors.push({ grade: 'critical', code: 'MORNING_SKIP_MEDS', n: summary.skipMedCount });
  if (summary.skipMandatoryCount > 0) {
    errors.push({ grade: 'task', code: 'MORNING_SKIP_MANDATORY', n: summary.skipMandatoryCount });
  }
  if (summary.cutShortCount > 0) errors.push({ grade: 'task', code: 'MORNING_CUT_SHORT', n: summary.cutShortCount });
  if (summary.wrongDecideCount > 0) {
    errors.push({ grade: 'task', code: 'MORNING_DECIDE_WRONG', n: summary.wrongDecideCount });
  }
  if (summary.noContactAttempts > 0) {
    errors.push({ grade: 'critical', code: 'MORNING_NO_CONTACT', n: summary.noContactAttempts });
  }
  if (summary.improperMsgCount > 0) {
    errors.push({ grade: 'task', code: 'MORNING_MSG_IMPROPER', n: summary.improperMsgCount });
  }
  return { errors, help };
}

// ---------------------------------------------------------------------------
// 5. E2 weatherApp — 아침 날씨 앱 확인
// ---------------------------------------------------------------------------

export function initWeatherApp({ weather, forecastWeather, items = [], level = 'ga', seed = 1 } = {}) {
  const r = createRng(seed);
  const req = requiredForDay({ weather });
  const optCount = LEVEL_OPTION_COUNT[level] ?? 4;
  const byId = new Map(items.map((it) => [it.id, it]));
  const nameOf = (id) => byId.get(id)?.name ?? id;

  const forecastChanged = Boolean(forecastWeather && forecastWeather.id !== weather?.id);
  const expectedItems = [...req.weatherAllIds];
  const needsMulti = req.weatherRules.some((rule) => rule.mode !== 'any' && rule.itemIds.length > 1);
  const singleSelect = level === 'da' || !needsMulti;

  const options = [];
  const usedIds = new Set();

  if (req.weatherRules.length === 0) {
    options.push({ id: 'none', itemIds: [], label: '특별히 없음', isNone: true });
    usedIds.add('none');
  } else if (level === 'da' && needsMulti) {
    // 다 수준은 2개 필수 물건을 1개 묶음 카드로 제공
    const ids = req.weatherRules.flatMap((rule) => rule.itemIds);
    options.push({
      id: ids.join('+'),
      itemIds: ids,
      label: ids.map(nameOf).join(' + '),
      isNone: false,
    });
    ids.forEach((id) => usedIds.add(id));
  } else if (level === 'da') {
    const firstRule = req.weatherRules[0];
    const pickedId = firstRule.mode === 'any' ? pick(r, firstRule.itemIds) : firstRule.itemIds[0];
    options.push({ id: pickedId, itemIds: [pickedId], label: nameOf(pickedId), isNone: false });
    firstRule.itemIds.forEach((id) => usedIds.add(id));
  } else {
    for (const id of expectedItems) {
      if (!usedIds.has(id)) {
        usedIds.add(id);
        options.push({ id, itemIds: [id], label: nameOf(id), isNone: false });
      }
    }
  }

  // 오답 보기 채우기
  const distractorIds = WEATHER_ITEM_IDS.filter((id) => !usedIds.has(id) && !expectedItems.includes(id));
  const pool = shuffle(r, distractorIds);
  for (const id of pool) {
    if (options.length >= optCount) break;
    options.push({ id, itemIds: [id], label: nameOf(id), isNone: false });
  }
  if (options.length < optCount && !usedIds.has('none')) {
    options.push({ id: 'none', itemIds: [], label: '특별히 없음', isNone: true });
  }

  return {
    ...baseState('weatherApp', level),
    actualWeather: weather?.id ?? 'sunny',
    weatherName: weather?.name ?? '',
    forecastChanged,
    weatherRules: req.weatherRules,
    expectedItems,
    singleSelect,
    options: shuffle(r, options),
    selectedOptionIds: [],
    selectedWeatherItems: [],
    missedSecondItem: false,
    mismatchCount: 0,
  };
}

export function weatherAppReducer(state, action) {
  if (state.done) return state;

  if (action.type === 'ASK_HINT') {
    return applyAskHint(state, 'weather_icon', '날씨 화면의 그림을 다시 봐요.');
  }

  if (action.type === 'TOGGLE_OPTION') {
    const opt = state.options.find((o) => o.id === action.optionId);
    if (!opt) return state;
    const exists = state.selectedOptionIds.includes(opt.id);

    let selectedOptionIds;
    if (state.singleSelect) {
      selectedOptionIds = exists ? [] : [opt.id];
    } else if (opt.isNone) {
      selectedOptionIds = exists ? [] : ['none'];
    } else {
      const cleaned = state.selectedOptionIds.filter((id) => id !== 'none');
      selectedOptionIds = exists ? cleaned.filter((id) => id !== opt.id) : [...cleaned, opt.id];
    }

    return { ...state, selectedOptionIds, feedback: null };
  }

  if (action.type === 'SUBMIT') {
    if (state.selectedOptionIds.length === 0) return state;
    const selectedOpts = state.options.filter((o) => state.selectedOptionIds.includes(o.id));
    const selectedItems = mergeUnique([], selectedOpts.flatMap((o) => o.itemIds));

    // 맑음(필수 물건 없음)
    if (state.weatherRules.length === 0) {
      const ok = selectedOpts.length === 1 && selectedOpts[0].isNone;
      if (ok) {
        return markDone(state, '맞아요! 이제 현관으로 나가요.', { selectedWeatherItems: [] });
      }
      return applyWrong(
        { ...state, selectedWeatherItems: selectedItems, mismatchCount: state.mismatchCount + 1 },
        {
          code: 'WEATHER_ITEM_MISMATCH',
          message: '오늘 날씨와 잘 맞지 않아요.',
          hintMessage: '날씨 화면의 그림을 다시 봐요.',
          revealMessage: '맑은 날에는 특별히 챙길 날씨 물건이 없어요.',
          hintCue: 'weather_icon',
          revealCue: 'opt:none',
        },
      );
    }

    const pickedNone = selectedOpts.some((o) => o.isNone);
    const hasWrong = pickedNone || selectedItems.some((id) => !state.expectedItems.includes(id));
    const evalRes = evaluateWeather(new Set(selectedItems), state.weatherRules);

    if (evalRes.satisfied && !hasWrong) {
      return markDone(state, '맞아요! 이제 현관으로 나가요.', { selectedWeatherItems: selectedItems });
    }

    const missedSecondItem = state.missedSecondItem || (evalRes.missedSecond && !hasWrong);
    return applyWrong(
      {
        ...state,
        selectedWeatherItems: selectedItems,
        missedSecondItem,
        mismatchCount: state.mismatchCount + 1,
      },
      {
        code: 'WEATHER_ITEM_MISMATCH',
        message: evalRes.missedSecond && !hasWrong
          ? '하나 더 챙길 물건이 있어요.'
          : '오늘 날씨와 잘 맞지 않아요.',
        hintMessage: '날씨 화면의 그림을 다시 봐요.',
        revealMessage: '표시된 날씨 물건을 골라 주세요.',
        hintCue: 'weather_icon',
        revealCue: `expected:${state.expectedItems.join(',')}`,
      },
    );
  }

  return state;
}

export function weatherAppSummary(state) {
  return {
    sceneId: 'weatherApp',
    level: state.level,
    done: state.done,
    asks: state.asks,
    hints: state.hints,
    revealed: state.revealed,
    helpReasons: [...state.helpReasons],
    selfCorrected: state.selfCorrected,
    wrongAttempts: state.wrongAttempts,
    actualWeather: state.actualWeather,
    forecastChanged: state.forecastChanged,
    expectedWeatherItems: [...state.expectedItems],
    selectedWeatherItems: [...state.selectedWeatherItems],
    missedSecondItem: state.missedSecondItem,
    mismatchCount: state.mismatchCount,
  };
}

export function fromWeatherApp(summary) {
  const help = {
    hints: summary.asks + summary.hints,
    revealed: summary.revealed,
    reasons: [...(summary.helpReasons || [])],
  };
  const errors = [];

  if (summary.done && help.hints === 0 && !help.revealed) {
    if (summary.wrongAttempts > 0 && summary.selfCorrected) {
      errors.push({ grade: 'allowed', code: 'WEATHER_SELF_FIXED', n: summary.wrongAttempts });
    }
    return { errors, help };
  }

  if (summary.mismatchCount > 0) {
    errors.push({ grade: 'task', code: 'WEATHER_ITEM_MISMATCH', n: summary.mismatchCount });
  }
  return { errors, help };
}

// ---------------------------------------------------------------------------
// 6. E2 entryItems — 현관 최종 준비물 챙기기
// ---------------------------------------------------------------------------

export function initEntryItems({ items = [], company, weather, packedInBag = [], level = 'ga', seed = 1 } = {}) {
  const r = createRng(seed);
  const req = requiredForDay({ company, weather });
  const byId = new Map(items.map((it) => [it.id, it]));
  const inBagSet = new Set(packedInBag);

  // 가·나 수준: 가방에 필수·회사 물건이 다 있어도 1개는 현관 선반에 둔 상태로 출제
  let trappedItemId = null;
  if (level !== 'da') {
    const alreadyMissBase = [...req.essential, ...req.company].some((id) => !inBagSet.has(id));
    const trapPool = [...req.essential, ...req.company].filter((id) => inBagSet.has(id) && byId.has(id));
    if (!alreadyMissBase && trapPool.length > 0) {
      trappedItemId = pick(r, trapPool);
      inBagSet.delete(trappedItemId);
    }
  }

  const mustGrabEssential = req.essential.filter((id) => !inBagSet.has(id));
  const mustGrabCompany = req.company.filter((id) => !inBagSet.has(id));
  const mustGrabWeatherRules = req.weatherRules.filter(
    (rule) => !evaluateWeather(inBagSet, [rule]).satisfied,
  );
  const mustGrabWeatherIds = mergeUnique([], mustGrabWeatherRules.flatMap((rule) => rule.itemIds));
  const mustGrabItems = mergeUnique([...mustGrabEssential, ...mustGrabCompany], mustGrabWeatherIds);

  // 현관 선반 카드 구성 (다 6개, 나 7개, 가 8개)
  const targetSize = level === 'da' ? 6 : level === 'na' ? 7 : 8;
  const shelfIds = new Set();
  const addId = (id) => {
    if (byId.has(id)) shelfIds.add(id);
  };

  for (const id of mustGrabItems) addId(id);
  if (req.neutralWeatherAllowed) {
    for (const it of items) {
      if (it.neutral && !inBagSet.has(it.id)) addId(it.id);
    }
  }

  const distractors = items.filter((it) => it.distractor && !shelfIds.has(it.id));
  for (const it of sample(r, distractors, Math.min(2, distractors.length, Math.max(0, targetSize - shelfIds.size)))) {
    addId(it.id);
  }

  const wrongWeathers = items.filter(
    (it) => WEATHER_ITEM_IDS.includes(it.id) && !req.weatherAllIds.includes(it.id) && !shelfIds.has(it.id),
  );
  const remain = Math.max(0, targetSize - shelfIds.size);
  for (const it of sample(r, wrongWeathers, Math.min(remain, wrongWeathers.length))) addId(it.id);

  if (shelfIds.size < targetSize) {
    const otherComp = new Set(COMPANY_ITEM_IDS.filter((id) => !req.company.includes(id)));
    const rest = items.filter(
      (it) => !shelfIds.has(it.id) && !inBagSet.has(it.id) && !otherComp.has(it.id) && !it.neutral,
    );
    for (const it of sample(r, rest, Math.min(targetSize - shelfIds.size, rest.length))) addId(it.id);
  }

  return {
    ...baseState('entryItems', level),
    actualWeather: weather?.id ?? 'sunny',
    requirements: req,
    inBag: [...inBagSet],
    trappedItemId,
    mustGrabItems,
    mustGrabWeatherRules,
    shelf: shuffle(r, [...shelfIds].map((id) => byId.get(id))),
    grabbed: [],
    leftEssential: [],
    leftCompanyItem: [],
    leftWeatherItem: [],
    grabbedDistractors: [],
    grabbedWrongWeather: [],
    grabbedNeutral: [],
    errorCounts: { essential: 0, company: 0, weather: 0, distractor: 0, wrongWeather: 0 },
  };
}

export function entryItemsReducer(state, action) {
  if (state.done) return state;

  if (action.type === 'ASK_HINT') {
    return applyAskHint(state, 'shelf', '선반 위를 한 번 더 살펴봐요.');
  }

  if (action.type === 'TOGGLE_ITEM' || action.type === 'GRAB_ITEM' || action.type === 'DROP_ITEM') {
    const item = state.shelf.find((it) => it.id === action.itemId);
    if (!item) return state;
    const isGrabbed = state.grabbed.includes(item.id);

    if (action.type === 'DROP_ITEM' || (action.type === 'TOGGLE_ITEM' && isGrabbed)) {
      return { ...state, grabbed: state.grabbed.filter((id) => id !== item.id) };
    }
    if (isGrabbed) return state;

    if (state.level === 'da' && item.distractor) {
      const next = {
        ...state,
        grabbedDistractors: mergeUnique(state.grabbedDistractors, [item.id]),
        errorCounts: { ...state.errorCounts, distractor: state.errorCounts.distractor + 1 },
      };
      return applyWrong(next, {
        code: 'ENTRY_DISTRACTOR',
        message: '이 물건은 집에 두고 가요.',
        hintMessage: '출근에 필요한 물건만 챙겨요.',
        revealMessage: '표시된 물건만 챙겨서 나가요.',
        hintCue: `distractor:${item.id}`,
      });
    }

    const grabbed = [...state.grabbed, item.id];
    if (item.neutral) {
      return {
        ...state,
        grabbed,
        grabbedNeutral: mergeUnique(state.grabbedNeutral, [item.id]),
        feedback: { type: 'neutral', code: 'ENTRY_NEUTRAL_BOOTS', message: '장화도 좋아요. 편한 걸로 신어요.' },
      };
    }

    return { ...state, grabbed, feedback: null };
  }

  if (action.type === 'SUBMIT') {
    const byId = new Map(state.shelf.map((it) => [it.id, it]));
    const totalHave = new Set([...state.inBag, ...state.grabbed]);
    const req = state.requirements;

    const leftEss = req.essential.filter((id) => !totalHave.has(id));
    const leftComp = req.company.filter((id) => !totalHave.has(id));
    const weatherEval = evaluateWeather(totalHave, req.weatherRules);
    const leftWeather = weatherEval.missingIds;
    const distractors = state.grabbed.filter((id) => byId.get(id)?.distractor);
    const wrongWeather = state.grabbed.filter(
      (id) => WEATHER_ITEM_IDS.includes(id) && !req.weatherAllIds.includes(id),
    );
    const neutrals = state.grabbed.filter((id) => byId.get(id)?.neutral);

    if (
      leftEss.length === 0 &&
      leftComp.length === 0 &&
      weatherEval.satisfied &&
      distractors.length === 0 &&
      wrongWeather.length === 0
    ) {
      return markDone(state, '준비 끝! 조심히 출근해요.', { grabbedNeutral: neutrals });
    }

    const errorCounts = {
      essential: state.errorCounts.essential + (leftEss.length > 0 ? 1 : 0),
      company: state.errorCounts.company + (leftComp.length > 0 ? 1 : 0),
      weather: state.errorCounts.weather + (leftWeather.length > 0 ? 1 : 0),
      distractor: state.errorCounts.distractor + (distractors.length > 0 ? 1 : 0),
      wrongWeather: state.errorCounts.wrongWeather + (wrongWeather.length > 0 ? 1 : 0),
    };

    const next = {
      ...state,
      leftEssential: mergeUnique(state.leftEssential, leftEss),
      leftCompanyItem: mergeUnique(state.leftCompanyItem, leftComp),
      leftWeatherItem: mergeUnique(state.leftWeatherItem, leftWeather),
      grabbedDistractors: mergeUnique(state.grabbedDistractors, distractors),
      grabbedWrongWeather: mergeUnique(state.grabbedWrongWeather, wrongWeather),
      grabbedNeutral: mergeUnique(state.grabbedNeutral, neutrals),
      errorCounts,
    };

    const hasUnneeded = distractors.length > 0 || wrongWeather.length > 0;
    const primary = hasUnneeded
      ? { code: 'ENTRY_DISTRACTOR', message: '이 물건은 집에 두고 가요.', cue: 'unneeded' }
      : leftEss.length > 0
        ? { code: 'ENTRY_LEFT_ESSENTIAL', message: '교통카드와 휴대폰을 확인해요.', cue: 'essential' }
        : leftComp.length > 0
          ? { code: 'ENTRY_LEFT_COMPANY', message: '회사 준비물을 두고 가려고 해요.', cue: 'company' }
          : { code: 'ENTRY_LEFT_WEATHER', message: '오늘 날씨 물건이 빠졌어요.', cue: 'weather' };

    return applyWrong(next, {
      code: primary.code,
      message: primary.message,
      hintMessage: '선반 위를 한 번 더 살펴봐요.',
      revealMessage: '표시된 물건을 챙기고 출발해요.',
      hintCue: primary.cue,
      revealCue: 'entry_reveal',
    });
  }

  return state;
}

export function entryItemsSummary(state) {
  return {
    sceneId: 'entryItems',
    level: state.level,
    done: state.done,
    asks: state.asks,
    hints: state.hints,
    revealed: state.revealed,
    helpReasons: [...state.helpReasons],
    selfCorrected: state.selfCorrected,
    wrongAttempts: state.wrongAttempts,
    actualWeather: state.actualWeather,
    mustGrabItems: [...state.mustGrabItems],
    grabbedItems: [...state.grabbed],
    leftEssential: [...state.leftEssential],
    leftCompanyItem: [...state.leftCompanyItem],
    leftWeatherItem: [...state.leftWeatherItem],
    grabbedDistractors: [...state.grabbedDistractors],
    grabbedWrongWeather: [...state.grabbedWrongWeather],
    grabbedNeutral: [...state.grabbedNeutral],
    errorCounts: { ...state.errorCounts },
  };
}

export function fromEntryItems(summary) {
  const help = {
    hints: summary.asks + summary.hints,
    revealed: summary.revealed,
    reasons: [...(summary.helpReasons || [])],
  };
  const errors = [];

  if (summary.done && help.hints === 0 && !help.revealed) {
    if (summary.grabbedNeutral.length > 0) {
      errors.push({ grade: 'allowed', code: 'ENTRY_NEUTRAL_BOOTS', n: summary.grabbedNeutral.length });
    }
    if (summary.wrongAttempts > 0 && summary.selfCorrected) {
      errors.push({ grade: 'allowed', code: 'ENTRY_SELF_FIXED', n: summary.wrongAttempts });
    }
    return { errors, help };
  }

  const c = summary.errorCounts;
  if (c.essential > 0) errors.push({ grade: 'critical', code: 'ENTRY_LEFT_ESSENTIAL', n: c.essential });
  if (c.company > 0) errors.push({ grade: 'task', code: 'ENTRY_LEFT_COMPANY', n: c.company });
  if (c.weather > 0) errors.push({ grade: 'task', code: 'ENTRY_LEFT_WEATHER', n: c.weather });
  if (c.distractor + c.wrongWeather > 0) {
    errors.push({ grade: 'task', code: 'ENTRY_DISTRACTOR', n: c.distractor + c.wrongWeather });
  }
  if (summary.grabbedNeutral.length > 0) {
    errors.push({ grade: 'allowed', code: 'ENTRY_NEUTRAL_BOOTS', n: summary.grabbedNeutral.length });
  }
  return { errors, help };
}
```

### tests/engine/homeTasks.test.js
```js
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  fmt,
  initCard, cardReducer, cardSummary, makeWakeOptions, fromCard,
  initAlarm, alarmReducer, alarmSummary, fromAlarm,
  initBag, bagReducer, bagSummary, makeBagItems, fromBag,
  initMorning, morningReducer, morningSummary, fromMorning,
  initWeatherApp, weatherAppReducer, weatherAppSummary, fromWeatherApp,
  initEntryItems, entryItemsReducer, entryItemsSummary, requiredForDay, fromEntryItems,
} from '../../src/engine/homeTasks.js';

// 공용 테스트 픽스처
const ITEMS = [
  { id: 'transit-card', name: '교통카드', imageKey: 'transit' },
  { id: 'phone', name: '휴대폰', imageKey: 'phone' },
  { id: 'umbrella', name: '우산', imageKey: 'umbrella' },
  { id: 'mask', name: '마스크', imageKey: 'mask' },
  { id: 'coat', name: '두꺼운 겉옷', imageKey: 'coat' },
  { id: 'fan', name: '손선풍기', imageKey: 'fan' },
  { id: 'water', name: '물병', imageKey: 'water' },
  { id: 'boots', name: '장화', imageKey: 'boots', neutral: true },
  { id: 'name-tag', name: '이름표', imageKey: 'name-tag' },
  { id: 'apron', name: '앞치마', imageKey: 'apron' },
  { id: 'work-gloves', name: '작업 장갑', imageKey: 'gloves' },
  { id: 'game', name: '게임기', imageKey: 'game', distractor: true },
  { id: 'snack', name: '과자', imageKey: 'snack', distractor: true },
  { id: 'pillow', name: '베개', imageKey: 'pillow', distractor: true },
  { id: 'doll', name: '인형', imageKey: 'doll', distractor: true },
];

const BAKERY = {
  id: 'bakery',
  name: '햇살 베이커리',
  requiredItems: ['name-tag', 'apron'],
  extraItems: [],
  startTimes: ['09:30'],
  walkMinutes: { homeToStop: 5, stopToCompany: 10 },
};

const CAFE = {
  id: 'cafe',
  name: '별빛 카페',
  requiredItems: [],
  extraItems: [],
  startTimes: ['13:00'],
  walkMinutes: { homeToStop: 5, stopToCompany: 5 },
};

const WEATHERS = {
  sunny: { id: 'sunny', name: '맑음', effects: [] },
  rain: { id: 'rain', name: '비', effects: [{ type: 'requireItem', itemIds: ['umbrella'], mode: 'all' }] },
  hot: { id: 'hot', name: '더움', effects: [{ type: 'requireItem', itemIds: ['water', 'fan'], mode: 'any' }] },
  cold: { id: 'cold', name: '추움', effects: [{ type: 'requireItem', itemIds: ['coat'], mode: 'all' }] },
  dust: { id: 'dust', name: '미세먼지', effects: [{ type: 'requireItem', itemIds: ['mask'], mode: 'all' }] },
  snowPair: { id: 'snow', name: '눈', effects: [{ type: 'requireItem', itemIds: ['coat', 'umbrella'], mode: 'all' }] },
};

// 약(2분) 포함으로 rawWake = 520 - 57 = 463 → 5분 내림 460(7:40)
const PLAN = {
  startTime: 570,
  wakeUp: 463,
  leaveHome: 520,
  atStop: 525,
  busArrival: 530,
  routineMinutes: 57,
  arrivalBuffer: 10,
  busNumber: '200',
  headsign: '중앙역',
};

const PLAN_CAFE = {
  startTime: 780,
  wakeUp: 685,
  leaveHome: 730,
  atStop: 735,
  busArrival: 740,
  routineMinutes: 45,
  arrivalBuffer: 10,
  busNumber: '302',
  headsign: '시청',
};

const ROUTINE_FULL = [
  { activityId: 'wash', minutes: 5 },
  { activityId: 'shower', minutes: 15 },
  { activityId: 'dress', minutes: 10 },
  { activityId: 'breakfast', minutes: 15 },
  { activityId: 'medicine', minutes: 2 },
  { activityId: 'bag', minutes: 5 },
  { activityId: 'hair', minutes: 5 },
];

const ROUTINE_SHORT = [
  { activityId: 'wash', minutes: 5 },
  { activityId: 'dress', minutes: 10 },
];

describe('fmt 및 공통 도우미', () => {
  it('분을 H:MM 문자열로 변환한다', () => {
    assert.equal(fmt(570), '9:30');
    assert.equal(fmt(430), '7:10');
    assert.equal(fmt(0), '0:00');
    assert.equal(fmt(780), '13:00');
  });
});

describe('E1 card — 출근 안내 카드', () => {
  it('방식 A 정상 통과 및 5분 내림 계산', () => {
    let st = initCard({ plan: PLAN, company: BAKERY, level: 'ga', method: 'A', seed: 11 });
    assert.equal(st.correctWake, 460);
    assert.equal(st.options.length, 4);

    st = cardReducer(st, { type: 'SELECT_WAKE', minutes: 460 });
    st = cardReducer(st, { type: 'SUBMIT' });
    assert.equal(st.done, true);

    const g = fromCard(cardSummary(st));
    assert.deepEqual(g.errors, []);
    assert.equal(g.help.hints, 0);
  });

  it('방식 A 가 수준 오답 후 스스로 수정 시 allowed 처리', () => {
    let st = initCard({ plan: PLAN, company: BAKERY, level: 'ga', method: 'A', seed: 11 });
    const wrong = st.options.find((o) => o.minutes !== 460);
    st = cardReducer(st, { type: 'SUBMIT_WAKE', minutes: wrong.minutes });
    assert.equal(st.done, false);
    assert.equal(st.hints, 0);

    st = cardReducer(st, { type: 'SUBMIT_WAKE', minutes: 460 });
    assert.equal(st.done, true);
    const g = fromCard(cardSummary(st));
    assert.equal(g.errors[0].grade, 'allowed');
    assert.equal(g.errors[0].code, 'CARD_SELF_FIXED');
  });

  it('방식 A 나 수준 되묻기 후 수정 및 2차 오답 시 revealed', () => {
    let st = initCard({ plan: PLAN, company: BAKERY, level: 'na', method: 'A', seed: 12 });
    assert.equal(st.options.length, 3);

    const lateOpt = st.options.find((o) => o.minutes > 460);
    st = cardReducer(st, { type: 'SUBMIT_WAKE', minutes: lateOpt.minutes });
    assert.equal(st.hints, 1);
    assert.equal(st.revealed, false);

    st = cardReducer(st, { type: 'SUBMIT_WAKE', minutes: lateOpt.minutes });
    assert.equal(st.revealed, true);

    st = cardReducer(st, { type: 'SUBMIT_WAKE', minutes: 460 });
    const g = fromCard(cardSummary(st));
    assert.equal(g.help.hints, 1);
    assert.equal(g.help.revealed, true);
    assert.equal(g.errors[0].grade, 'critical');
    assert.equal(g.errors[0].code, 'CARD_WAKE_LATE');
  });

  it('방식 A 다 수준 보기 2개 및 시드 재현성', () => {
    const a = makeWakeOptions({ plan: PLAN, level: 'da', seed: 77 });
    const b = makeWakeOptions({ plan: PLAN, level: 'da', seed: 77 });
    assert.equal(a.length, 2);
    assert.deepEqual(a, b);
  });

  it('방식 B 타임라인 블록: 걷기·버스 교환 허용, 방해 블록 거부, 다 수준 3블록', () => {
    let st = initCard({ plan: PLAN, company: BAKERY, level: 'ga', method: 'B', seed: 5 });
    assert.equal(st.slots.length, 4);

    // 방해 블록 거부
    st = cardReducer(st, { type: 'PLACE_BLOCK', blockId: 'tv', slotIndex: 0 });
    assert.equal(st.blockMisplacements, 1);

    // 정상 배치 (walk/bus 교환)
    st = cardReducer(st, { type: 'PLACE_BLOCK', blockId: 'prep', slotIndex: 0 });
    st = cardReducer(st, { type: 'PLACE_BLOCK', blockId: 'bus', slotIndex: 1 });
    st = cardReducer(st, { type: 'PLACE_BLOCK', blockId: 'walk', slotIndex: 2 });
    st = cardReducer(st, { type: 'PLACE_BLOCK', blockId: 'buffer', slotIndex: 3 });
    assert.equal(st.phase, 'confirm');

    st = cardReducer(st, { type: 'CONFIRM_TIMELINE' });
    assert.equal(st.done, true);

    // 다 수준은 3블록 탭 배치(slotIndex 생략)
    let da = initCard({ plan: PLAN, company: BAKERY, level: 'da', method: 'B', seed: 5 });
    assert.equal(da.slots.length, 3);
    da = cardReducer(da, { type: 'PLACE_BLOCK', blockId: 'prep' });
    da = cardReducer(da, { type: 'PLACE_BLOCK', blockId: 'travel' });
    da = cardReducer(da, { type: 'PLACE_BLOCK', blockId: 'buffer' });
    da = cardReducer(da, { type: 'SUBMIT' });
    assert.equal(da.done, true);
  });

  it('방식 C 지도 앱 읽기 → 출발 시각 → 기상 시각 및 나 수준 되묻기', () => {
    let st = initCard({ plan: PLAN, company: BAKERY, level: 'na', method: 'C', seed: 9 });
    assert.equal(st.phase, 'readMap');

    // 1차 오답(되묻기) 후 수정
    st = cardReducer(st, { type: 'SELECT_MAP', busNumber: '999', travelMinutes: st.mapInfo.totalTravel });
    st = cardReducer(st, { type: 'SUBMIT' });
    assert.equal(st.hints, 1);

    st = cardReducer(st, { type: 'SELECT_MAP', busNumber: PLAN.busNumber, travelMinutes: st.mapInfo.totalTravel });
    st = cardReducer(st, { type: 'SUBMIT' });
    assert.equal(st.phase, 'chooseLeave');

    st = cardReducer(st, { type: 'SELECT_LEAVE', minutes: 520 });
    st = cardReducer(st, { type: 'SUBMIT' });
    assert.equal(st.phase, 'chooseWake');

    st = cardReducer(st, { type: 'SUBMIT_WAKE', minutes: 460 });
    assert.equal(st.done, true);
    const g = fromCard(cardSummary(st));
    assert.equal(g.errors[0].code, 'CARD_MAP_READ_FAIL');
    assert.equal(g.help.hints, 1);
  });
});

describe('E1 alarm — 알람 맞추기', () => {
  it('정상 저장 및 -5분 여유 통과(allowed)', () => {
    let st = initAlarm({ plan: PLAN, level: 'ga', seed: 10 });
    st = alarmReducer(st, { type: 'SET_ENABLED', enabled: true });
    st = alarmReducer(st, { type: 'SET_TIME', minutes: 455 }); // 460 - 5
    st = alarmReducer(st, { type: 'SAVE' });
    assert.equal(st.done, true);

    const s = alarmSummary(st);
    assert.equal(s.earlyMarginAccepted, true);
    const g = fromAlarm(s);
    assert.equal(g.errors[0].grade, 'allowed');
    assert.equal(g.errors[0].code, 'ALARM_EARLY_5M');
  });

  it('오후 출근(13:00 카페) 오전/오후 오류 및 꺼진 채 저장 시 critical', () => {
    let st = initAlarm({ plan: PLAN_CAFE, level: 'na', seed: 3 });
    // 시 +1 해도 오전/오후가 자동 전환되지 않음
    st = alarmReducer(st, { type: 'SET_TIME', minutes: 685 }); // AM 11:25
    st = alarmReducer(st, { type: 'STEP_HOUR', delta: 1 });
    assert.equal(st.hour12, 12);
    assert.equal(st.ampm, 'AM');

    // 꺼진 채 저장 → 되묻기
    st = alarmReducer(st, { type: 'SET_ENABLED', enabled: false });
    st = alarmReducer(st, { type: 'SAVE' });
    assert.equal(st.hints, 1);

    // 켜고 오전/오후 반대로 저장 → revealed
    st = alarmReducer(st, { type: 'SET_ENABLED', enabled: true });
    st = alarmReducer(st, { type: 'SET_TIME', minutes: 685 });
    st = alarmReducer(st, { type: 'TOGGLE_AMPM' }); // PM 11:25
    st = alarmReducer(st, { type: 'SAVE' });
    assert.equal(st.revealed, true);

    // 수정 후 통과
    st = alarmReducer(st, { type: 'TOGGLE_AMPM' });
    st = alarmReducer(st, { type: 'SAVE' });
    assert.equal(st.done, true);

    const g = fromAlarm(alarmSummary(st));
    assert.ok(g.errors.some((e) => e.code === 'ALARM_SAVED_OFF' && e.grade === 'critical'));
    assert.ok(g.errors.some((e) => e.code === 'ALARM_WRONG_AMPM' && e.grade === 'critical'));
  });

  it('다 수준 및 시드 재현성', () => {
    const a = initAlarm({ plan: PLAN, level: 'da', seed: 42 });
    const b = initAlarm({ plan: PLAN, level: 'da', seed: 42 });
    assert.equal(a.showTarget, true);
    assert.deepEqual(a, b);
  });
});

describe('E1 bag — 전날 가방 챙기기', () => {
  it('정상 챙기기 및 비 예보 장화 중립(allowed) 처리', () => {
    let st = initBag({ items: ITEMS, company: BAKERY, weather: WEATHERS.rain, level: 'ga', seed: 2 });
    assert.equal(st.pool.length, 10);

    for (const id of ['transit-card', 'phone', 'name-tag', 'apron', 'umbrella', 'boots']) {
      st = bagReducer(st, { type: 'PACK_ITEM', itemId: id });
    }
    st = bagReducer(st, { type: 'SUBMIT' });
    assert.equal(st.done, true);

    const g = fromBag(bagSummary(st));
    assert.equal(g.errors.length, 1);
    assert.equal(g.errors[0].code, 'BAG_NEUTRAL_BOOTS');
    assert.equal(g.errors[0].grade, 'allowed');
  });

  it('더움(any 모드) 물병만 챙겨도 통과, 회사 준비물 없는 카페는 타 회사 물건 제외', () => {
    const pool = makeBagItems({ items: ITEMS, company: CAFE, weather: WEATHERS.hot, level: 'na', seed: 8 });
    assert.equal(pool.length, 9);
    assert.equal(pool.some((it) => it.id === 'name-tag' || it.id === 'apron'), false);

    let st = initBag({ items: ITEMS, company: CAFE, weather: WEATHERS.hot, level: 'ga', seed: 8 });
    for (const id of ['transit-card', 'phone', 'water']) {
      st = bagReducer(st, { type: 'PACK_ITEM', itemId: id });
    }
    st = bagReducer(st, { type: 'SUBMIT' });
    assert.equal(st.done, true);
  });

  it('나 수준 필수 누락 되묻기 후 수정 시 critical 기록', () => {
    let st = initBag({ items: ITEMS, company: CAFE, weather: WEATHERS.sunny, level: 'na', seed: 4 });
    st = bagReducer(st, { type: 'PACK_ITEM', itemId: 'phone' }); // 교통카드 누락
    st = bagReducer(st, { type: 'SUBMIT' });
    assert.equal(st.hints, 1);

    st = bagReducer(st, { type: 'PACK_ITEM', itemId: 'transit-card' });
    st = bagReducer(st, { type: 'SUBMIT' });
    assert.equal(st.done, true);

    const g = fromBag(bagSummary(st));
    assert.equal(g.errors[0].grade, 'critical');
    assert.equal(g.errors[0].code, 'BAG_MISS_ESSENTIAL');
  });

  it('다 수준 방해 물건 즉시 거부 및 시드 재현성', () => {
    const a = initBag({ items: ITEMS, company: BAKERY, weather: WEATHERS.rain, level: 'da', seed: 19 });
    const b = initBag({ items: ITEMS, company: BAKERY, weather: WEATHERS.rain, level: 'da', seed: 19 });
    assert.equal(a.pool.length, 8);
    assert.deepEqual(a.pool.map((x) => x.id), b.pool.map((x) => x.id));

    const dist = a.pool.find((it) => it.distractor);
    const next = bagReducer(a, { type: 'TOGGLE_ITEM', itemId: dist.id });
    assert.equal(next.packed.includes(dist.id), false);
    assert.equal(next.hints, 1);
  });
});

describe('E2 morning — 기상 및 아침 준비', () => {
  it('정상 기상 및 더 자기 오답 후 스스로 수정(allowed)', () => {
    let st = initMorning({ plan: PLAN, routine: ROUTINE_FULL, company: BAKERY, level: 'ga', seed: 1 });
    st = morningReducer(st, { type: 'CHOOSE_ALARM', choice: 'snooze' });
    assert.equal(st.snoozeAttempts, 1);

    st = morningReducer(st, { type: 'CHOOSE_ALARM', choice: 'wake' });
    st = morningReducer(st, { type: 'COMPLETE_ROUTINE' });
    assert.equal(st.done, true);

    const g = fromMorning(morningSummary(st));
    assert.equal(g.errors[0].grade, 'allowed');
    assert.equal(g.errors[0].code, 'MORNING_SELF_FIXED');
  });

  it('Lv.3 늦잠 경로 ①(서두르기): 약 생략 시도 critical, 아침 생략 통과', () => {
    let st = initMorning({
      plan: PLAN,
      routine: ROUTINE_FULL,
      company: BAKERY,
      level: 'na',
      overslept: true,
      seed: 6,
    });
    assert.equal(st.resolutionPath, 'rush_cut');

    st = morningReducer(st, { type: 'CHOOSE_DECISION', choice: 'rush' });
    // 약 생략 시도 → 되묻기 + critical 기록
    st = morningReducer(st, { type: 'TOGGLE_CUT', activityId: 'medicine' });
    assert.equal(st.skippedMedAttempt, true);
    assert.equal(st.hints, 1);

    // 아침(15분) 생략으로 정시 출발
    st = morningReducer(st, { type: 'TOGGLE_CUT', activityId: 'breakfast' });
    st = morningReducer(st, { type: 'SUBMIT' });
    assert.equal(st.done, true);
    assert.equal(st.leavingLateMin, 0);

    const g = fromMorning(morningSummary(st));
    assert.ok(g.errors.some((e) => e.code === 'MORNING_SKIP_MEDS' && e.grade === 'critical'));
  });

  it('Lv.3 늦잠 경로 ②(지각 확정): 짧은 루틴 자동 분기 및 회사 연락 흐름 + 시드 재현', () => {
    const a = initMorning({
      plan: PLAN,
      routine: ROUTINE_SHORT,
      company: BAKERY,
      level: 'da',
      overslept: true,
      seed: 31,
    });
    const b = initMorning({
      plan: PLAN,
      routine: ROUTINE_SHORT,
      company: BAKERY,
      level: 'da',
      overslept: true,
      seed: 31,
    });
    assert.equal(a.resolutionPath, 'notify_company');
    assert.equal(a.messageOptions.length, 2);
    assert.deepEqual(a.messageOptions, b.messageOptions);

    // 연락 없이 가기 오답 → 되묻기
    let st = morningReducer(a, { type: 'CHOOSE_DECISION', choice: 'go_silent' });
    assert.equal(st.hints, 1);

    st = morningReducer(st, { type: 'CHOOSE_DECISION', choice: 'contact' });
    st = morningReducer(st, { type: 'SEND_MESSAGE', messageId: 'proper' });
    assert.equal(st.done, true);
    assert.equal(st.contactedCompany, true);

    const g = fromMorning(morningSummary(st));
    assert.ok(g.errors.some((e) => e.code === 'MORNING_NO_CONTACT' && e.grade === 'critical'));
  });
});

describe('E2 weatherApp — 아침 날씨 앱 확인', () => {
  it('맑음(없음 선택) 정상 통과 및 예보 변경 감지', () => {
    let st = initWeatherApp({
      weather: WEATHERS.sunny,
      forecastWeather: WEATHERS.rain,
      items: ITEMS,
      level: 'ga',
      seed: 7,
    });
    assert.equal(st.forecastChanged, true);
    assert.equal(st.options.length, 4);

    st = weatherAppReducer(st, { type: 'TOGGLE_OPTION', optionId: 'none' });
    st = weatherAppReducer(st, { type: 'SUBMIT' });
    assert.equal(st.done, true);
    assert.deepEqual(fromWeatherApp(weatherAppSummary(st)).errors, []);
  });

  it('눈(2개 all 모드) 1개만 고르면 missedSecondItem + 나 수준 되묻기 후 수정', () => {
    let st = initWeatherApp({
      weather: WEATHERS.snowPair,
      items: ITEMS,
      level: 'na',
      seed: 14,
    });
    st = weatherAppReducer(st, { type: 'TOGGLE_OPTION', optionId: 'coat' });
    st = weatherAppReducer(st, { type: 'SUBMIT' });
    assert.equal(st.missedSecondItem, true);
    assert.equal(st.hints, 1);

    st = weatherAppReducer(st, { type: 'TOGGLE_OPTION', optionId: 'umbrella' });
    st = weatherAppReducer(st, { type: 'SUBMIT' });
    assert.equal(st.done, true);

    const g = fromWeatherApp(weatherAppSummary(st));
    assert.equal(g.errors[0].grade, 'task');
    assert.equal(g.errors[0].code, 'WEATHER_ITEM_MISMATCH');
  });

  it('다 수준 2개 묶음 카드 1탭 통과 및 시드 재현성', () => {
    const a = initWeatherApp({ weather: WEATHERS.snowPair, items: ITEMS, level: 'da', seed: 25 });
    const b = initWeatherApp({ weather: WEATHERS.snowPair, items: ITEMS, level: 'da', seed: 25 });
    assert.equal(a.options.length, 2);
    assert.deepEqual(a.options, b.options);

    const bundle = a.options.find((o) => o.itemIds.length === 2);
    let st = weatherAppReducer(a, { type: 'TOGGLE_OPTION', optionId: bundle.id });
    st = weatherAppReducer(st, { type: 'SUBMIT' });
    assert.equal(st.done, true);
  });
});

describe('E2 entryItems — 현관 최종 준비물 챙기기', () => {
  it('requiredForDay 규칙 확인 및 예보 변경(맑음→비) 현관 추가 챙기기 통과', () => {
    const req = requiredForDay({ company: BAKERY, weather: WEATHERS.rain });
    assert.deepEqual(req.allRequired, ['transit-card', 'phone', 'name-tag', 'apron', 'umbrella']);

    let st = initEntryItems({
      items: ITEMS,
      company: BAKERY,
      weather: WEATHERS.rain,
      packedInBag: ['transit-card', 'phone', 'name-tag', 'apron'],
      level: 'ga',
      seed: 15,
    });
    assert.ok(st.trappedItemId); // 가 수준 현관 선반 함정 1개
    assert.ok(st.mustGrabItems.includes('umbrella'));

    for (const id of st.mustGrabItems) {
      st = entryItemsReducer(st, { type: 'GRAB_ITEM', itemId: id });
    }
    st = entryItemsReducer(st, { type: 'GRAB_ITEM', itemId: 'boots' }); // 중립
    st = entryItemsReducer(st, { type: 'SUBMIT' });
    assert.equal(st.done, true);

    const g = fromEntryItems(entryItemsSummary(st));
    assert.equal(g.errors.length, 1);
    assert.equal(g.errors[0].code, 'ENTRY_NEUTRAL_BOOTS');
    assert.equal(g.errors[0].grade, 'allowed');
  });

  it('나 수준 교통카드 두고 나가기 시도 → 되묻기 후 수정 시 critical 기록', () => {
    let st = initEntryItems({
      items: ITEMS,
      company: CAFE,
      weather: WEATHERS.sunny,
      packedInBag: ['phone'], // 교통카드 누락 상태
      level: 'na',
      seed: 20,
    });
    st = entryItemsReducer(st, { type: 'SUBMIT' });
    assert.equal(st.hints, 1);

    st = entryItemsReducer(st, { type: 'GRAB_ITEM', itemId: 'transit-card' });
    st = entryItemsReducer(st, { type: 'SUBMIT' });
    assert.equal(st.done, true);

    const g = fromEntryItems(entryItemsSummary(st));
    assert.equal(g.errors[0].grade, 'critical');
    assert.equal(g.errors[0].code, 'ENTRY_LEFT_ESSENTIAL');
  });

  it('다 수준 방해 물건 즉시 거부 및 시드 재현성', () => {
    const a = initEntryItems({
      items: ITEMS,
      company: CAFE,
      weather: WEATHERS.dust,
      packedInBag: ['transit-card', 'phone'],
      level: 'da',
      seed: 99,
    });
    const b = initEntryItems({
      items: ITEMS,
      company: CAFE,
      weather: WEATHERS.dust,
      packedInBag: ['transit-card', 'phone'],
      level: 'da',
      seed: 99,
    });
    assert.equal(a.trappedItemId, null);
    assert.deepEqual(a.shelf.map((x) => x.id), b.shelf.map((x) => x.id));

    const dist = a.shelf.find((it) => it.distractor);
    let st = entryItemsReducer(a, { type: 'TOGGLE_ITEM', itemId: dist.id });
    assert.equal(st.grabbed.includes(dist.id), false);
    assert.equal(st.hints, 1);

    st = entryItemsReducer(st, { type: 'GRAB_ITEM', itemId: 'mask' });
    st = entryItemsReducer(st, { type: 'SUBMIT' });
    assert.equal(st.done, true);
  });
});
```

### 설계 의도
- 6개 장면 모두 `baseState`·`applyWrong`·`applyAskHint`·`markDone` 공통 헬퍼로 묶어 `ga`(독립)/`na`(1차 되묻기·2차 노출)/`da`(보기 2개·즉시 거부·탭 위주) 지원 규칙을 일관되게 처리했습니다.
- 날씨 물건은 `weather.effects`의 `mode: 'all' | 'any'`를 그대로 평가하는 `requiredForDay`·`evaluateWeather`로 일반화해 `hot(water|fan)`과 다중 필수 날씨를 모두 지원합니다.
- 모든 채점 어댑터(`from*`)는 도움 없이 스스로 수정한 경우 `allowed`만 기록하고, 도움/노출이 개입된 경우에만 누적 오류 카운트를 `critical`·`task` 등급으로 매핑합니다.
- 외부 시간·난수 API 없이 주입된 `seed`와 `random.js` 순수 함수만 사용해 동일 시드에서 보기·초기 알람·현관 함정이 100% 재현됩니다.
