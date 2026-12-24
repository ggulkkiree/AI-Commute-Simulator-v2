import { createRng, pick, shuffle, randInt, sample } from './random.js';

const ESSENTIAL_IDS = ['transit-card', 'phone'];
const WEATHER_ITEM_IDS = ['umbrella', 'mask', 'coat', 'fan', 'water'];
const BUS_DECOYS = ['102', '200', '305', '410', '520', '701'];

// 자정 기준 분 → 'H:MM'
export function fmt(min) {
  const m = ((Math.round(min) % 1440) + 1440) % 1440;
  return `${Math.floor(m / 60)}:${String(m % 60).padStart(2, '0')}`;
}

const floor5 = (m) => Math.floor(m / 5) * 5;
/** 학생에게 보이는 일어날 시각·나갈 시각 (5분 단위): 계획 카드·알람·내 카드가 모두 이것을 씀 */
export function cardTimes(plan) {
  const leave = floor5(plan.leaveHome);
  return { leave, wake: plan.routineMinutes == null ? floor5(plan.wakeUp) : floor5(leave - plan.routineMinutes) };
}
const uniq = (arr) => [...new Set(arr)];
const optCount = (level) => (level === 'da' ? 2 : level === 'na' ? 3 : 4);

// 지원 수준별 오답 처리(가: 독립, 나/다: 되묻기 → 정답 강조)
function applyWrong(s, hintTarget) {
  const wrongAttempts = s.wrongAttempts + 1;
  if (s.level === 'ga') {
    return { wrongAttempts, hints: s.hints, revealed: s.revealed, hintTarget: null };
  }
  const second = wrongAttempts >= (s.level === 'da' ? 2 : 3); // 도움 사다리: 나는 세 번째 틀릴 때, 다는 두 번째에 정답 강조 (선생님 QA 2026-12-09)
  return {
    wrongAttempts,
    hints: second ? s.hints : s.hints + 1,
    revealed: s.revealed || second,
    hintTarget: second ? 'answer' : hintTarget,
  };
}

/** 늦는 시각을 한 번이라도 골랐으면 그 기록을 지우지 않음 (뒤에 이른 시각을 골라도) */
const keepLate = (s, type) => (s.wakeErrorType === 'late' ? 'late' : type);

function makeHelp(s) {
  const reasons = [];
  if (s.asks > 0) reasons.push(`도움 요청 ${s.asks}회`);
  if (s.hints > 0) reasons.push(`되묻기·강조 ${s.hints}회`);
  if (s.revealed) reasons.push('정답 강조');
  return { hints: (s.asks || 0) + (s.hints || 0), revealed: !!s.revealed, reasons };
}

function pickTimeChoices(target, extras, count, rng) {
  const opts = [target];
  const fb = [target + 30, target - 45, target + 60, target + 15, target - 30, target + 45];
  for (const raw of [...extras, ...fb]) {
    if (opts.length >= count) break;
    const v = floor5(raw);
    if (v >= 240 && v < 1440 && Math.abs(v - target) > 5 && !opts.includes(v)) opts.push(v);
  }
  return shuffle(rng, opts);
}

// ---------- 1. card (출근 안내 카드: 방식 A / B / C) ----------

export function makeWakeOptions({
  correctWake, leaveHome, startTime, routineMinutes, level = 'ga', seed = 1, rng,
}) {
  const r = rng || createRng(seed);
  const w = floor5(correctWake);
  const l = floor5(leaveHome);
  const s = floor5(startTime);
  const p = routineMinutes ?? Math.max(10, l - w);
  const half = floor5(l - Math.floor(p / 2));
  const thirdPool = w - 60 >= 240 ? [half, w - 60] : [half];
  return pickTimeChoices(w, [l, s, pick(r, thirdPool)], optCount(level), r);
}

export function initCard({ plan, routine = [], method = 'A', level = 'ga', seed = 1, mapInfo }) {
  const rng = createRng(seed);
  const prepMinutes = plan.routineMinutes ?? routine.reduce((a, x) => a + (x.minutes || 0), 0);
  const buffer = plan.arrivalBuffer ?? 10;
  const startTime = plan.startTime;
  const rawTravel = Math.max(5, startTime - buffer - plan.leaveHome);
  const map = mapInfo || {
    walkMinutes: Math.min(10, Math.max(5, Math.floor(rawTravel / 3))),
    busMinutes: Math.max(5, rawTravel - Math.min(10, Math.max(5, Math.floor(rawTravel / 3)))),
    busNumber: plan.busNumber || '200',
    headsign: plan.headsign || '',
  };
  const correctTravel = mapInfo ? (map.walkMinutes || 0) + (map.busMinutes || 0) : rawTravel;
  // 카드에 보이는 나갈 시각도 5분 단위로 (Claude 수정: 8:22로 보이는데 정답이 7:50이면 학생 계산 7:52와 어긋남)
  const leaveHome = floor5(mapInfo ? startTime - buffer - correctTravel : plan.leaveHome);
  const correctWake = floor5(leaveHome != null ? leaveHome - prepMinutes : plan.wakeUp);
  const count = optCount(level);

  const base = {
    sceneId: 'card', method, level, seed, correctWake, leaveHome, startTime, prepMinutes,
    // 나·다: 카드에 정답 시각을 보여 주고 '같은 시각 고르기' (시간 빼기 계산은 가만, 선생님 확정 2026-12-09)
    matchMode: level !== 'ga',
    done: false, asks: 0, hints: 0, revealed: false, wrongAttempts: 0, hintTarget: null,
    feedback: '', firstChosenWake: null, chosenWake: null, wakeErrorType: 'none',
  };

  if (method === 'B') {
    const isDa = level === 'da';
    const slotOrder = isDa ? ['prep', 'move', 'buffer'] : ['prep', 'walk', 'bus', 'buffer'];
    const blocks = isDa
      ? [
        { id: 'prep', label: '내 준비', minutes: prepMinutes },
        { id: 'move', label: '버스·걷기', minutes: rawTravel },
        { id: 'buffer', label: '여유 시간', minutes: buffer },
      ]
      : [
        { id: 'prep', label: '내 준비', minutes: prepMinutes },
        { id: 'walk', label: '정류장 걷기', minutes: map.walkMinutes },
        { id: 'bus', label: '버스 타기', minutes: map.busMinutes },
        { id: 'buffer', label: '여유 시간', minutes: buffer },
      ];
    if (level === 'ga') blocks.push({ id: 'tv', label: 'TV 보기', minutes: 30, distractor: true });
    return {
      ...base, slotOrder, blocks: shuffle(rng, blocks), placed: slotOrder.map(() => null),
      placedBlocksCount: 0, blockMisplacements: 0, timelineReady: false,
    };
  }

  if (method === 'C') {
    const busDecoys = shuffle(rng, BUS_DECOYS.filter((b) => b !== String(map.busNumber)));
    const busOptions = shuffle(rng, [String(map.busNumber), ...busDecoys.slice(0, count - 1)]);
    const travelCands = uniq([correctTravel, correctTravel + 10, Math.max(10, correctTravel - 10), correctTravel + 20]);
    const travelOptions = shuffle(rng, travelCands.slice(0, count));
    const leaveOptions = pickTimeChoices(leaveHome, [startTime, leaveHome + buffer, leaveHome - 20], count, rng);
    const wakeOptions = makeWakeOptions({ correctWake, leaveHome, startTime, routineMinutes: prepMinutes, level, rng });
    return {
      ...base, map, step: 'read', correctTravel, correctLeave: leaveHome,
      busOptions, travelOptions, leaveOptions, wakeOptions,
      selectedBus: null, selectedTravel: null, selectedLeave: null, selectedWake: null,
      mapBusCorrect: false, mapTravelCorrect: false, mapReadFailed: false, chosenLeave: null,
    };
  }

  const options = makeWakeOptions({ correctWake, leaveHome, startTime, routineMinutes: prepMinutes, level, rng });
  return { ...base, options, selectedWake: null };
}

export function cardReducer(state, action) {
  if (state.done) return state;
  if (action.type === 'ASK_HINT') {
    const asks = state.asks + 1;
    return { ...state, asks, revealed: state.revealed || asks >= 3, hintTarget: asks >= 3 ? 'answer' : 'clue' };
  }

  // 방식 A
  if (state.method === 'A') {
    if (action.type === 'SELECT_WAKE') return { ...state, selectedWake: action.wake };
    if (action.type === 'SUBMIT') {
      const wake = action.wake ?? state.selectedWake;
      if (wake == null) return state;
      const firstChosenWake = state.firstChosenWake ?? wake;
      if (wake === state.correctWake) {
        return { ...state, done: true, chosenWake: wake, firstChosenWake, feedback: '맞아요! 시간을 정했어요.' };
      }
      const wakeErrorType = wake > state.correctWake ? 'late' : 'too_early';
      return {
        ...state, firstChosenWake, wakeErrorType: keepLate(state, wakeErrorType), ...applyWrong(state, 'card_clue'),
        feedback: state.matchMode ? '달라요. 같은 시각을 찾아요.' : wakeErrorType === 'late' ? '그때 일어나면 출근이 늦어요.' : '너무 일찍 일어나요.',
      };
    }
    return state;
  }

  // 방식 B (타임라인 블록)
  if (state.method === 'B') {
    if (action.type === 'PLACE_BLOCK') {
      const { blockId, slotIndex } = action;
      const block = state.blocks.find((b) => b.id === blockId);
      if (!block || slotIndex < 0 || slotIndex >= state.slotOrder.length) return state;
      if (block.distractor) {
        return {
          ...state, blockMisplacements: state.blockMisplacements + 1, ...applyWrong(state, 'tray'),
          feedback: '출근 준비가 아니에요.',
        };
      }
      const expected = state.slotOrder[slotIndex];
      const swapOk = state.slotOrder.length === 4
        && (blockId === 'walk' || blockId === 'bus')
        && (expected === 'walk' || expected === 'bus');
      if (blockId !== expected && !swapOk) {
        return {
          ...state, blockMisplacements: state.blockMisplacements + 1, ...applyWrong(state, 'slot'),
          feedback: '먼저 할 일이 있어요.',
        };
      }
      const placed = state.placed.map((x) => (x === blockId ? null : x));
      placed[slotIndex] = blockId;
      const placedBlocksCount = placed.filter(Boolean).length;
      return { ...state, placed, placedBlocksCount, timelineReady: placedBlocksCount === state.slotOrder.length, feedback: '' };
    }
    if (action.type === 'CONFIRM_TIMELINE' || action.type === 'SUBMIT') {
      if (!state.timelineReady) return { ...state, feedback: '블록을 모두 놓아 주세요.' };
      const wake = action.wake ?? state.correctWake;
      const firstChosenWake = state.firstChosenWake ?? wake;
      if (wake !== state.correctWake) {
        const wakeErrorType = wake > state.correctWake ? 'late' : 'too_early';
        return { ...state, firstChosenWake, wakeErrorType: keepLate(state, wakeErrorType), ...applyWrong(state, 'wake'), feedback: '일어날 시각을 다시 확인해요.' };
      }
      return { ...state, done: true, chosenWake: wake, firstChosenWake, feedback: '맞아요! 시간을 정했어요.' };
    }
    return state;
  }

  // 방식 C (지도 앱 읽기 → 출발·기상 시각 고르기)
  if (action.type === 'SELECT_BUS') return { ...state, selectedBus: String(action.busNumber) };
  if (action.type === 'SELECT_TRAVEL') return { ...state, selectedTravel: action.minutes };
  if (action.type === 'SUBMIT_READ') {
    const bus = action.busNumber != null ? String(action.busNumber) : state.selectedBus;
    const travel = action.minutes ?? state.selectedTravel;
    const busOk = bus === String(state.map.busNumber);
    const travelOk = travel === state.correctTravel;
    if (busOk && travelOk) {
      return { ...state, step: 'time', mapBusCorrect: true, mapTravelCorrect: true, feedback: '잘 찾았어요!' };
    }
    return {
      ...state, mapBusCorrect: busOk, mapTravelCorrect: travelOk, mapReadFailed: true,
      ...applyWrong(state, 'map'), feedback: '휴대폰을 다시 봐요.',
    };
  }
  if (action.type === 'SELECT_LEAVE') return { ...state, selectedLeave: action.leave };
  if (action.type === 'SELECT_WAKE') return { ...state, selectedWake: action.wake };
  if (action.type === 'SUBMIT') {
    if (state.step === 'read') return cardReducer(state, { type: 'SUBMIT_READ', ...action });
    const leave = action.leave ?? state.selectedLeave;
    if (leave == null) return state;
    const wake = action.wake ?? state.selectedWake ?? (leave === state.correctLeave ? state.correctWake : floor5(leave - state.prepMinutes));
    const firstChosenWake = state.firstChosenWake ?? wake;
    if (leave === state.correctLeave && wake === state.correctWake) {
      return { ...state, done: true, chosenLeave: leave, chosenWake: wake, firstChosenWake, feedback: '맞아요! 시간을 정했어요.' };
    }
    const wakeErrorType = (leave > state.correctLeave || wake > state.correctWake) ? 'late' : 'too_early';
    return {
      ...state, chosenLeave: leave, firstChosenWake, wakeErrorType: keepLate(state, wakeErrorType), ...applyWrong(state, 'map_calc'),
      feedback: state.matchMode ? '달라요. 같은 시각을 찾아요.' : wakeErrorType === 'late' ? '그때 나가면 출근이 늦어요.' : '너무 일찍 나가요.',
    };
  }
  return state;
}

export function cardSummary(s) {
  const selfCorrected = s.done && s.wrongAttempts > 0 && s.hints === 0 && s.asks === 0 && !s.revealed;
  return {
    sceneId: 'card', method: s.method, level: s.level, done: s.done, matchMode: !!s.matchMode,
    asks: s.asks, hints: s.hints, revealed: s.revealed, selfCorrected, wrongAttempts: s.wrongAttempts,
    correctWake: s.correctWake, correctWakeText: fmt(s.correctWake),
    chosenWake: s.chosenWake, firstChosenWake: s.firstChosenWake, wakeErrorType: s.wakeErrorType,
    ...(s.method === 'B' ? { placedBlocksCount: s.placedBlocksCount, blockMisplacements: s.blockMisplacements } : {}),
    ...(s.method === 'C' ? {
      mapBusCorrect: s.mapBusCorrect, mapTravelCorrect: s.mapTravelCorrect,
      mapReadFailed: s.mapReadFailed, chosenLeave: s.chosenLeave, correctLeave: s.correctLeave,
    } : {}),
  };
}

// 확정(고르기·저장)한 뒤에 고친 것은 혼자 고쳤어도 실수로 셈: 누르기 전에 바꾼 것만 '스스로 고침' (연습과정 재구성안 3-3, 2026-12-24)
export function fromCard(s) {
  const help = makeHelp(s);
  const errors = [];
  if (s.wrongAttempts > 0 || !s.done) {
    if (s.wakeErrorType === 'late') errors.push({ grade: 'critical', code: 'CARD_WAKE_LATE', n: 1 });
    if (s.wakeErrorType === 'too_early') errors.push({ grade: 'task', code: 'CARD_WAKE_EARLY', n: 1 });
    if (s.method === 'B' && s.blockMisplacements > 0) {
      errors.push({ grade: 'task', code: 'CARD_TIMELINE_ORDER', n: s.blockMisplacements });
    }
    if (s.method === 'C' && (s.mapReadFailed || !s.mapBusCorrect || !s.mapTravelCorrect)) {
      errors.push({ grade: 'task', code: 'CARD_MAP_READ_FAIL', n: 1 });
    }
  }
  return { errors, help };
}

// ---------- 2. alarm (알람 맞추기) ----------

const toAlarmMin = (isPM, hour12, minute) => ((isPM ? 12 : 0) + (hour12 % 12)) * 60 + minute;

// ow(오픈월드, 선생님 확정 2026-12-08): 퀘스트 시간과 다르게 맞추면 한 번만 "퀘스트를 다시 확인해요" → 그래도 다르면 그대로 저장하고 출발해서 결과를 겪음.
//   맞출 시각을 미리 보여 주거나 말해 주지 않음(학생이 출근 카드·퀘스트를 보고 스스로). 힌트를 두 번 누르면 보여 줌.
export function initAlarm({ correctWake, plan, level = 'ga', seed = 1, ow = false }) {
  const rng = createRng(seed);
  const target = floor5(correctWake ?? (plan.leaveHome - (plan.routineMinutes || 0)));
  const delta = (7 + randInt(rng, 13)) * 5; // 35~95분
  const sign = pick(rng, [-1, 1]);
  let initMin = target + sign * delta;
  if (initMin < 0 || initMin >= 1440) initMin = target - sign * delta;
  const isPM = initMin >= 720;
  const hour12 = Math.floor(initMin / 60) % 12 || 12;
  const minute = initMin % 60;
  return {
    sceneId: 'alarm', level, seed, correctWake: target, isPM, hour12, minute,
    enabled: rng() >= 0.5, showTargetBadge: !ow && level !== 'ga', ow: Boolean(ow), owAsked: false, acceptedWrong: false,
    done: false, asks: 0, hints: 0, revealed: false, wrongAttempts: 0, hintTarget: null, feedback: '',
    savedAlarm: null, savedWhileOffCount: 0, wrongAmPmCount: 0, wrongLateCount: 0, wrongEarlyCount: 0,
    earlyMarginAccepted: false,
  };
}

export function alarmReducer(state, action) {
  if (state.done) return state;
  switch (action.type) {
    case 'TOGGLE_AMPM': return { ...state, isPM: !state.isPM };
    case 'SET_AMPM': return { ...state, isPM: !!action.isPM };
    case 'INC_HOUR': return { ...state, hour12: state.hour12 === 12 ? 1 : state.hour12 + 1 };
    case 'DEC_HOUR': return { ...state, hour12: state.hour12 === 1 ? 12 : state.hour12 - 1 };
    case 'INC_MIN': return { ...state, minute: (state.minute + 5) % 60 };
    case 'DEC_MIN': return { ...state, minute: (state.minute + 55) % 60 };
    case 'TOGGLE_ENABLED': return { ...state, enabled: !state.enabled };
    case 'SET_ENABLED': return { ...state, enabled: !!action.enabled };
    case 'TOGGLE_TARGET_BADGE': return { ...state, showTargetBadge: !state.showTargetBadge };
    case 'SET_TIME': {
      const m = floor5(((action.minutes % 1440) + 1440) % 1440);
      return { ...state, isPM: m >= 720, hour12: Math.floor(m / 60) % 12 || 12, minute: m % 60 };
    }
    case 'ASK_HINT': {
      const asks = state.asks + 1;
      return { ...state, asks, revealed: state.revealed || asks >= 3, hintTarget: asks >= 3 ? 'answer' : 'badge' };
    }
    case 'SAVE': {
      const cur = toAlarmMin(state.isPM, state.hour12, state.minute);
      if (!state.enabled) {
        return {
          ...state, savedWhileOffCount: state.savedWhileOffCount + 1,
          ...applyWrong(state, 'switch'), feedback: '알람이 꺼져 있어요.',
          ...(state.ow ? { revealed: state.revealed } : {}), // 오픈월드: 꺼짐 때문에 맞출 시각까지 보여 주지는 않음
        };
      }
      if (cur === state.correctWake) {
        return { ...state, done: true, savedAlarm: cur, feedback: '좋아요! 알람을 잘 맞췄어요.' };
      }
      if (cur === state.correctWake - 5) {
        return { ...state, done: true, savedAlarm: cur, earlyMarginAccepted: true, feedback: '5분 일찍 맞췄네요, 좋아요!' };
      }
      if (state.ow) {
        // 오픈월드: 맞았는지 말하지 않고, 처음 한 번만 다시 확인하게. 두 번째는 그대로 저장
        if (state.owAsked) {
          const late = cur > state.correctWake;
          return { ...state, done: true, savedAlarm: cur, acceptedWrong: true, wrongAttempts: state.wrongAttempts + 1,
            wrongLateCount: state.wrongLateCount + (late ? 1 : 0), wrongEarlyCount: state.wrongEarlyCount + (late ? 0 : 1), feedback: '알람을 저장했어요.' };
        }
        return { ...state, owAsked: true, wrongAttempts: state.wrongAttempts + 1, feedback: '오늘의 퀘스트를 한 번 더 봐요.' };
      }
      if (cur % 720 === state.correctWake % 720) {
        return {
          ...state, wrongAmPmCount: state.wrongAmPmCount + 1,
          ...applyWrong(state, 'ampm'), feedback: '오전, 오후를 다시 봐요.',
        };
      }
      if (cur > state.correctWake) {
        return {
          ...state, wrongLateCount: state.wrongLateCount + 1,
          ...applyWrong(state, 'time'), feedback: '너무 늦어요.',
        };
      }
      return {
        ...state, wrongEarlyCount: state.wrongEarlyCount + 1,
        ...applyWrong(state, 'time'), feedback: '너무 빨라요.',
      };
    }
    default: return state;
  }
}

export function alarmSummary(s) {
  const selfCorrected = s.done && s.wrongAttempts > 0 && s.hints === 0 && s.asks === 0 && !s.revealed;
  return {
    sceneId: 'alarm', level: s.level, done: s.done,
    asks: s.asks, hints: s.hints, revealed: s.revealed, selfCorrected, wrongAttempts: s.wrongAttempts,
    correctWake: s.correctWake, correctWakeText: fmt(s.correctWake),
    savedAlarm: s.savedAlarm, savedAlarmText: s.savedAlarm != null ? fmt(s.savedAlarm) : null,
    alarmEnabledOnSave: s.done ? s.enabled : false,
    savedWhileOffCount: s.savedWhileOffCount, wrongAmPmCount: s.wrongAmPmCount,
    wrongLateCount: s.wrongLateCount, wrongEarlyCount: s.wrongEarlyCount,
    wrongTimeCount: s.wrongLateCount + s.wrongEarlyCount, earlyMarginAccepted: s.earlyMarginAccepted,
    acceptedWrong: Boolean(s.acceptedWrong), alarmOffset: s.savedAlarm != null ? s.savedAlarm - s.correctWake : 0,
  };
}

export function fromAlarm(s) {
  const help = makeHelp(s);
  const errors = [];
  if (s.wrongAttempts > 0 || !s.done) {
    if (s.savedWhileOffCount > 0) errors.push({ grade: 'critical', code: 'ALARM_SAVED_OFF', n: s.savedWhileOffCount });
    if (s.wrongAmPmCount > 0) errors.push({ grade: 'critical', code: 'ALARM_WRONG_AMPM', n: s.wrongAmPmCount });
    if (s.wrongLateCount > 0) errors.push({ grade: 'critical', code: 'ALARM_TIME_LATE', n: s.wrongLateCount });
    if (s.wrongEarlyCount > 0) errors.push({ grade: 'task', code: 'ALARM_TIME_EARLY', n: s.wrongEarlyCount });
  } else if (s.earlyMarginAccepted) {
    errors.push({ grade: 'allowed', code: 'ALARM_EARLY_5M', n: 1 });
  }
  return { errors, help };
}

// ---------- 3. bag (전날 가방 챙기기) ----------

function getWeatherRules(weather) {
  return (weather?.effects || [])
    .filter((e) => e.type === 'requireItem')
    .map((e) => ({ itemIds: [...e.itemIds], mode: e.mode || 'all' }));
}

export function makeBagItems({ items, company, weather, level = 'ga', seed = 1, rng }) {
  const r = rng || createRng(seed);
  const byId = new Map(items.map((it) => [it.id, it]));
  const weatherRules = getWeatherRules(weather);
  const weatherReq = uniq(weatherRules.flatMap((x) => x.itemIds));
  const companyReq = company?.requiredItems || [];
  const isWet = weather?.id === 'rain' || weather?.id === 'snow';
  const neutralIds = isWet ? items.filter((it) => it.neutral).map((it) => it.id) : [];

  const core = uniq([...ESSENTIAL_IDS, ...companyReq, ...weatherReq, ...neutralIds]).filter((id) => byId.has(id));
  const targetCount = level === 'da' ? 8 : level === 'na' ? 9 : 10;
  const distractors = items.filter((it) => it.distractor && !core.includes(it.id));
  const wrongWeather = items.filter((it) => WEATHER_ITEM_IDS.includes(it.id) && !core.includes(it.id));

  const picked = [...core];
  const dWant = Math.min(Math.max(0, targetCount - picked.length), level === 'da' ? 2 : 3, distractors.length);
  picked.push(...sample(r, distractors, dWant).map((x) => x.id));
  const wWant = Math.min(Math.max(0, targetCount - picked.length), wrongWeather.length);
  picked.push(...sample(r, wrongWeather, wWant).map((x) => x.id));
  // 부족분은 남은 방해 물건으로 보충
  const rest = distractors.filter((x) => !picked.includes(x.id));
  if (picked.length < targetCount && rest.length > 0) {
    picked.push(...sample(r, rest, Math.min(targetCount - picked.length, rest.length)).map((x) => x.id));
  }
  return shuffle(r, picked.map((id) => byId.get(id)));
}

export function initBag({ items, company, weather, level = 'ga', seed = 1 }) {
  const rng = createRng(seed);
  const pool = makeBagItems({ items, company, weather, level, rng });
  const weatherRules = getWeatherRules(weather);
  const weatherReqIds = uniq(weatherRules.flatMap((x) => x.itemIds));
  const companyIds = [...(company?.requiredItems || [])];
  const neutralIds = items.filter((it) => it.neutral).map((it) => it.id);
  const distractorIds = items.filter((it) => it.distractor).map((it) => it.id);
  const wrongWeatherIds = WEATHER_ITEM_IDS.filter((id) => !weatherReqIds.includes(id));

  return {
    sceneId: 'bag', level, seed, weatherId: weather?.id || 'sunny',
    pool, packed: [], essentialIds: [...ESSENTIAL_IDS], companyIds, weatherRules, weatherReqIds,
    neutralIds, distractorIds, wrongWeatherIds,
    done: false, asks: 0, hints: 0, revealed: false, wrongAttempts: 0, hintTarget: null, feedback: '',
    everMissingEssential: [], everMissingCompany: [], everMissingWeather: [],
    everPackedDistractors: [], everPackedWrongWeather: [],
  };
}

function packItem(state, itemId) {
  if (state.packed.includes(itemId)) return state;
  // 다 수준: 방해 물건 탭 시 즉시 거절
  if (state.level === 'da' && state.distractorIds.includes(itemId)) {
    return {
      ...state, ...applyWrong(state, itemId),
      everPackedDistractors: uniq([...state.everPackedDistractors, itemId]),
      feedback: '이건 집에 두고 가요.',
    };
  }
  const isNeutral = state.neutralIds.includes(itemId);
  const isWet = state.weatherId === 'rain' || state.weatherId === 'snow';
  const feedback = isNeutral
    ? (isWet ? '장화도 좋아요. 편한 걸로 신어요.' : '오늘은 비가 안 와요.')
    : '';
  return { ...state, packed: [...state.packed, itemId], feedback };
}

/** 가방에서 아직 고칠 것: 모자란 물건 · 안 가져갈 물건 (채점과 도움의 반짝임이 같은 셈을 씀) */
function bagCheck(s) {
  const set = new Set(s.packed);
  return {
    missingEssential: s.essentialIds.filter((id) => !set.has(id)),
    missingCompany: s.companyIds.filter((id) => !set.has(id)),
    missingWeather: s.weatherRules.flatMap((rule) => (rule.mode === 'any'
      ? (rule.itemIds.some((id) => set.has(id)) ? [] : rule.itemIds)
      : rule.itemIds.filter((id) => !set.has(id)))),
    packedDistractors: s.packed.filter((id) => s.distractorIds.includes(id)),
    packedWrongWeather: s.packed.filter((id) => s.wrongWeatherIds.includes(id)),
  };
}

/** 계획표 채우기(방식 B)에서 지금 놓을 것. 걷기와 버스는 바꿔 놓아도 되므로, 그 자리 것이 이미 놓였으면 남은 짝. 다 놓았으면 null */
export function blockNext(s) {
  const want = s.slotOrder[s.placed.findIndex((x) => x == null)] ?? null;
  return s.placed.includes(want) ? { walk: 'bus', bus: 'walk' }[want] : want;
}

/** 도움의 마지막 칸에서 지금 누를 것: 뺄 물건 → 넣을 물건 → 다 됐으면(ok) '다 챙겼어요' */
export function bagNext(s) {
  const c = bagCheck(s);
  const out = uniq([...c.packedDistractors, ...c.packedWrongWeather]);
  const put = out.length ? [] : uniq([...c.missingEssential, ...c.missingCompany, ...c.missingWeather]);
  return { out, put, ok: !out.length && !put.length };
}

export function bagReducer(state, action) {
  if (state.done) return state;
  if (action.type === 'ASK_HINT') {
    const asks = state.asks + 1;
    return { ...state, asks, revealed: state.revealed || asks >= 3, hintTarget: asks >= 3 ? 'answer' : 'banner' };
  }
  if (action.type === 'PACK') return packItem(state, action.itemId);
  if (action.type === 'UNPACK') return { ...state, packed: state.packed.filter((id) => id !== action.itemId), feedback: '' };
  if (action.type === 'TOGGLE_ITEM') {
    return state.packed.includes(action.itemId)
      ? { ...state, packed: state.packed.filter((id) => id !== action.itemId), feedback: '' }
      : packItem(state, action.itemId);
  }
  if (action.type === 'SUBMIT') {
    const { missingEssential, missingCompany, missingWeather, packedDistractors, packedWrongWeather } = bagCheck(state);

    const everMissingEssential = uniq([...state.everMissingEssential, ...missingEssential]);
    const everMissingCompany = uniq([...state.everMissingCompany, ...missingCompany]);
    const everMissingWeather = uniq([...state.everMissingWeather, ...missingWeather]);
    const everPackedDistractors = uniq([...state.everPackedDistractors, ...packedDistractors]);
    const everPackedWrongWeather = uniq([...state.everPackedWrongWeather, ...packedWrongWeather]);

    const ok = missingEssential.length === 0 && missingCompany.length === 0
      && missingWeather.length === 0 && packedDistractors.length === 0 && packedWrongWeather.length === 0;
    if (ok) {
      return {
        ...state, done: true, feedback: '잘 챙겼어요!',
        everMissingEssential, everMissingCompany, everMissingWeather, everPackedDistractors, everPackedWrongWeather,
      };
    }
    const feedback = packedDistractors.length || packedWrongWeather.length
      ? '안 가져가는 물건이 있어요.'
      : missingEssential.length || missingCompany.length
        ? '빠진 물건이 있어요.'
        : '내일 날씨를 봐요.';
    return {
      ...state, ...applyWrong(state, 'banner'), feedback,
      everMissingEssential, everMissingCompany, everMissingWeather, everPackedDistractors, everPackedWrongWeather,
    };
  }
  return state;
}

export function bagSummary(s) {
  const selfCorrected = s.done && s.wrongAttempts > 0 && s.hints === 0 && s.asks === 0 && !s.revealed;
  return {
    sceneId: 'bag', level: s.level, done: s.done,
    asks: s.asks, hints: s.hints, revealed: s.revealed, selfCorrected, wrongAttempts: s.wrongAttempts,
    forecastWeather: s.weatherId,
    requiredItems: uniq([...s.essentialIds, ...s.companyIds, ...s.weatherReqIds]),
    packedItems: [...s.packed],
    missingEssential: [...s.everMissingEssential],
    missingCompany: [...s.everMissingCompany],
    missingWeather: [...s.everMissingWeather],
    packedDistractors: [...s.everPackedDistractors],
    packedWrongWeather: [...s.everPackedWrongWeather],
    packedNeutral: s.packed.filter((id) => s.neutralIds.includes(id)),
  };
}

export function fromBag(s) {
  const help = makeHelp(s);
  const errors = [];
  if (s.wrongAttempts > 0 || !s.done) {
    if (s.missingEssential.length > 0) errors.push({ grade: 'critical', code: 'BAG_MISS_ESSENTIAL', n: s.missingEssential.length });
    if (s.missingCompany.length > 0) errors.push({ grade: 'task', code: 'BAG_MISS_COMPANY', n: s.missingCompany.length });
    if (s.missingWeather.length > 0) errors.push({ grade: 'task', code: 'BAG_MISS_WEATHER', n: s.missingWeather.length });
    const bad = s.packedDistractors.length + s.packedWrongWeather.length;
    if (bad > 0) errors.push({ grade: 'task', code: 'BAG_DISTRACTOR', n: bad });
  } else if (s.packedNeutral.length > 0) {
    errors.push({ grade: 'allowed', code: 'BAG_NEUTRAL_BOOTS', n: s.packedNeutral.length });
  }
  return { errors, help };
}
