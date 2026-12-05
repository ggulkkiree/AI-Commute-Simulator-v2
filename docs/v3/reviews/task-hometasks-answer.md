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
