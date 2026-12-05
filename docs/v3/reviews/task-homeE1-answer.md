### src/engine/homeE1.js
```js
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
const uniq = (arr) => [...new Set(arr)];
const optCount = (level) => (level === 'da' ? 2 : level === 'na' ? 3 : 4);

// 지원 수준별 오답 처리(가: 독립, 나/다: 1차 되묻기·2차 정답 강조)
function applyWrong(s, hintTarget) {
  const wrongAttempts = s.wrongAttempts + 1;
  if (s.level === 'ga') {
    return { wrongAttempts, hints: s.hints, revealed: s.revealed, hintTarget: null };
  }
  const second = wrongAttempts >= 2;
  return {
    wrongAttempts,
    hints: second ? s.hints : s.hints + 1,
    revealed: s.revealed || second,
    hintTarget: second ? 'answer' : hintTarget,
  };
}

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
  const leaveHome = mapInfo ? floor5(startTime - buffer - correctTravel) : plan.leaveHome;
  const correctWake = floor5(leaveHome != null ? leaveHome - prepMinutes : plan.wakeUp);
  const count = optCount(level);

  const base = {
    sceneId: 'card', method, level, seed, correctWake, leaveHome, startTime, prepMinutes,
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
    return { ...state, asks, revealed: state.revealed || asks >= 2, hintTarget: asks >= 2 ? 'answer' : 'clue' };
  }

  // 방식 A
  if (state.method === 'A') {
    if (action.type === 'SELECT_WAKE') return { ...state, selectedWake: action.wake };
    if (action.type === 'SUBMIT') {
      const wake = action.wake ?? state.selectedWake;
      if (wake == null) return state;
      const firstChosenWake = state.firstChosenWake ?? wake;
      if (wake === state.correctWake) {
        return { ...state, done: true, chosenWake: wake, firstChosenWake, feedback: '맞아요! 내일 기상 시각을 정했어요.' };
      }
      const wakeErrorType = wake > state.correctWake ? 'late' : 'too_early';
      return {
        ...state, firstChosenWake, wakeErrorType, ...applyWrong(state, 'card_clue'),
        feedback: wakeErrorType === 'late' ? '그때 일어나면 출근이 늦어요.' : '조금 너무 일찍 일어나는 거예요.',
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
          feedback: '출근 준비에 필요 없는 블록이에요.',
        };
      }
      const expected = state.slotOrder[slotIndex];
      const swapOk = state.slotOrder.length === 4
        && (blockId === 'walk' || blockId === 'bus')
        && (expected === 'walk' || expected === 'bus');
      if (blockId !== expected && !swapOk) {
        return {
          ...state, blockMisplacements: state.blockMisplacements + 1, ...applyWrong(state, 'slot'),
          feedback: '준비와 이동 순서를 다시 봐요.',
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
        return { ...state, firstChosenWake, wakeErrorType, ...applyWrong(state, 'wake'), feedback: '일어날 시각을 다시 확인해요.' };
      }
      return { ...state, done: true, chosenWake: wake, firstChosenWake, feedback: '맞아요! 내일 기상 시각을 정했어요.' };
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
      return { ...state, step: 'time', mapBusCorrect: true, mapTravelCorrect: true, feedback: '잘 읽었어요! 이제 출발 시각을 골라요.' };
    }
    return {
      ...state, mapBusCorrect: busOk, mapTravelCorrect: travelOk, mapReadFailed: true,
      ...applyWrong(state, 'map'), feedback: '지도 앱을 다시 봐요.',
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
      return { ...state, done: true, chosenLeave: leave, chosenWake: wake, firstChosenWake, feedback: '맞아요! 내일 기상 시각을 정했어요.' };
    }
    const wakeErrorType = (leave > state.correctLeave || wake > state.correctWake) ? 'late' : 'too_early';
    return {
      ...state, chosenLeave: leave, firstChosenWake, wakeErrorType, ...applyWrong(state, 'map_calc'),
      feedback: wakeErrorType === 'late' ? '그때 나가면 출근이 늦어요.' : '조금 너무 일찍 나가는 거예요.',
    };
  }
  return state;
}

export function cardSummary(s) {
  const selfCorrected = s.done && s.wrongAttempts > 0 && s.hints === 0 && s.asks === 0 && !s.revealed;
  return {
    sceneId: 'card', method: s.method, level: s.level, done: s.done,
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

export function fromCard(s) {
  const help = makeHelp(s);
  const errors = [];
  if (s.selfCorrected) {
    errors.push({ grade: 'allowed', code: 'CARD_SELF_FIXED', n: s.wrongAttempts });
  } else if (s.wrongAttempts > 0 || !s.done) {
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

export function initAlarm({ correctWake, plan, level = 'ga', seed = 1 }) {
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
    enabled: rng() >= 0.5, showTargetBadge: level !== 'ga',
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
      return { ...state, asks, revealed: state.revealed || asks >= 2, hintTarget: asks >= 2 ? 'answer' : 'badge' };
    }
    case 'SAVE': {
      const cur = toAlarmMin(state.isPM, state.hour12, state.minute);
      if (!state.enabled) {
        return {
          ...state, savedWhileOffCount: state.savedWhileOffCount + 1,
          ...applyWrong(state, 'switch'), feedback: '알람 스위치가 꺼져 있어요.',
        };
      }
      if (cur === state.correctWake) {
        return { ...state, done: true, savedAlarm: cur, feedback: '좋아요! 알람을 잘 맞췄어요.' };
      }
      if (cur === state.correctWake - 5) {
        return { ...state, done: true, savedAlarm: cur, earlyMarginAccepted: true, feedback: '5분 일찍 맞췄네요, 좋아요!' };
      }
      if (cur % 720 === state.correctWake % 720) {
        return {
          ...state, wrongAmPmCount: state.wrongAmPmCount + 1,
          ...applyWrong(state, 'ampm'), feedback: '오전인지 오후인지 다시 봐요.',
        };
      }
      if (cur > state.correctWake) {
        return {
          ...state, wrongLateCount: state.wrongLateCount + 1,
          ...applyWrong(state, 'time'), feedback: '목표 시각보다 늦게 맞췄어요.',
        };
      }
      return {
        ...state, wrongEarlyCount: state.wrongEarlyCount + 1,
        ...applyWrong(state, 'time'), feedback: '목표 시각보다 너무 빨라요.',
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
  };
}

export function fromAlarm(s) {
  const help = makeHelp(s);
  const errors = [];
  if (s.selfCorrected) {
    errors.push({ grade: 'allowed', code: 'ALARM_SELF_FIXED', n: s.wrongAttempts });
  } else if (s.wrongAttempts > 0 || !s.done) {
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
    ? (isWet ? '장화도 좋아요. 편한 걸로 신어요.' : '오늘은 비가 안 와서 운동화가 편해요.')
    : '';
  return { ...state, packed: [...state.packed, itemId], feedback };
}

export function bagReducer(state, action) {
  if (state.done) return state;
  if (action.type === 'ASK_HINT') {
    const asks = state.asks + 1;
    return { ...state, asks, revealed: state.revealed || asks >= 2, hintTarget: asks >= 2 ? 'answer' : 'banner' };
  }
  if (action.type === 'PACK') return packItem(state, action.itemId);
  if (action.type === 'UNPACK') return { ...state, packed: state.packed.filter((id) => id !== action.itemId), feedback: '' };
  if (action.type === 'TOGGLE_ITEM') {
    return state.packed.includes(action.itemId)
      ? { ...state, packed: state.packed.filter((id) => id !== action.itemId), feedback: '' }
      : packItem(state, action.itemId);
  }
  if (action.type === 'SUBMIT') {
    const set = new Set(state.packed);
    const missingEssential = state.essentialIds.filter((id) => !set.has(id));
    const missingCompany = state.companyIds.filter((id) => !set.has(id));
    const missingWeather = [];
    for (const rule of state.weatherRules) {
      if (rule.mode === 'any') {
        if (!rule.itemIds.some((id) => set.has(id))) missingWeather.push(...rule.itemIds);
      } else {
        missingWeather.push(...rule.itemIds.filter((id) => !set.has(id)));
      }
    }
    const packedDistractors = state.packed.filter((id) => state.distractorIds.includes(id));
    const packedWrongWeather = state.packed.filter((id) => state.wrongWeatherIds.includes(id));

    const everMissingEssential = uniq([...state.everMissingEssential, ...missingEssential]);
    const everMissingCompany = uniq([...state.everMissingCompany, ...missingCompany]);
    const everMissingWeather = uniq([...state.everMissingWeather, ...missingWeather]);
    const everPackedDistractors = uniq([...state.everPackedDistractors, ...packedDistractors]);
    const everPackedWrongWeather = uniq([...state.everPackedWrongWeather, ...packedWrongWeather]);

    const ok = missingEssential.length === 0 && missingCompany.length === 0
      && missingWeather.length === 0 && packedDistractors.length === 0 && packedWrongWeather.length === 0;
    if (ok) {
      return {
        ...state, done: true, feedback: '잘 챙겼어요! 이제 푹 주무세요.',
        everMissingEssential, everMissingCompany, everMissingWeather, everPackedDistractors, everPackedWrongWeather,
      };
    }
    const feedback = packedDistractors.length || packedWrongWeather.length
      ? '회사에 안 가져가는 물건이 있어요.'
      : missingEssential.length || missingCompany.length
        ? '꼭 필요한 물건이 빠졌어요.'
        : '내일 날씨에 맞는 물건을 챙겨요.';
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
  if (s.selfCorrected) {
    errors.push({ grade: 'allowed', code: 'BAG_SELF_FIXED', n: s.wrongAttempts });
  } else if (s.wrongAttempts > 0 || !s.done) {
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
```

### tests/engine/homeE1.test.js
```js
import test from 'node:test';
import assert from 'node:assert/strict';
import {
  initCard, cardReducer, cardSummary, makeWakeOptions,
  initAlarm, alarmReducer, alarmSummary,
  initBag, bagReducer, bagSummary, makeBagItems,
  fromCard, fromAlarm, fromBag, fmt,
} from '../../src/engine/homeE1.js';

const PLAN = {
  startTime: 570, leaveHome: 480, atStop: 490, busArrival: 500,
  routineMinutes: 47, arrivalBuffer: 10, busNumber: '200', headsign: '중앙역',
};

const ITEMS = [
  { id: 'transit-card', name: '교통카드', imageKey: 'transit' },
  { id: 'phone', name: '휴대폰', imageKey: 'phone' },
  { id: 'umbrella', name: '우산', imageKey: 'umbrella' },
  { id: 'mask', name: '마스크', imageKey: 'mask' },
  { id: 'coat', name: '겉옷', imageKey: 'coat' },
  { id: 'fan', name: '손선풍기', imageKey: 'fan' },
  { id: 'water', name: '물병', imageKey: 'water' },
  { id: 'boots', name: '장화', imageKey: 'boots', neutral: true },
  { id: 'name-tag', name: '이름표', imageKey: 'nametag' },
  { id: 'apron', name: '앞치마', imageKey: 'apron' },
  { id: 'work-gloves', name: '작업 장갑', imageKey: 'gloves' },
  { id: 'game', name: '게임기', imageKey: 'game', distractor: true },
  { id: 'snack', name: '과자', imageKey: 'snack', distractor: true },
  { id: 'pillow', name: '베개', imageKey: 'pillow', distractor: true },
  { id: 'doll', name: '인형', imageKey: 'doll', distractor: true },
];

const BAKERY = { id: 'bakery', name: '햇살 베이커리', requiredItems: ['name-tag', 'apron'], extraItems: [] };
const CAFE = { id: 'cafe', name: '별빛 카페', requiredItems: [], extraItems: [] };
const RAIN = { id: 'rain', name: '비', effects: [{ type: 'requireItem', itemIds: ['umbrella'], mode: 'all' }] };
const HOT = { id: 'hot', name: '더움', effects: [{ type: 'requireItem', itemIds: ['water', 'fan'], mode: 'any' }] };

test('1. fmt 시각 변환 확인', () => {
  assert.equal(fmt(570), '9:30');
  assert.equal(fmt(430), '7:10');
  assert.equal(fmt(0), '0:00');
  assert.equal(fmt(-5), '23:55');
});

test('2. card 방식 A: 5분 내림 계산 및 정상 통과', () => {
  let s = initCard({ plan: PLAN, method: 'A', level: 'ga', seed: 7 });
  assert.equal(s.correctWake, 430); // 480 - 47 = 433 → 430(7:10)
  s = cardReducer(s, { type: 'SELECT_WAKE', wake: 430 });
  s = cardReducer(s, { type: 'SUBMIT' });
  const sum = cardSummary(s);
  assert.equal(sum.done, true);
  assert.equal(sum.correctWakeText, '7:10');
  assert.deepEqual(fromCard(sum).errors, []);
});

test('3. makeWakeOptions: 지원 수준별 보기 개수와 시드 재현성', () => {
  const ga1 = makeWakeOptions({ correctWake: 430, leaveHome: 480, startTime: 570, routineMinutes: 47, level: 'ga', seed: 42 });
  const ga2 = makeWakeOptions({ correctWake: 430, leaveHome: 480, startTime: 570, routineMinutes: 47, level: 'ga', seed: 42 });
  const na = makeWakeOptions({ correctWake: 430, leaveHome: 480, startTime: 570, routineMinutes: 47, level: 'na', seed: 42 });
  const da = makeWakeOptions({ correctWake: 430, leaveHome: 480, startTime: 570, routineMinutes: 47, level: 'da', seed: 42 });
  assert.deepEqual(ga1, ga2);
  assert.equal(ga1.length, 4);
  assert.equal(na.length, 3);
  assert.equal(da.length, 2);
  assert.ok(da.includes(430) && da.includes(480)); // 다 수준 1순위 오답=나갈 시각
});

test('4. card 방식 A: 가 수준 스스로 수정(allowed) vs 나 수준 되묻기·노출(critical)', () => {
  let ga = initCard({ plan: PLAN, method: 'A', level: 'ga', seed: 1 });
  ga = cardReducer(ga, { type: 'SUBMIT', wake: 480 }); // 오답
  ga = cardReducer(ga, { type: 'SUBMIT', wake: 430 }); // 스스로 수정
  const gaScore = fromCard(cardSummary(ga));
  assert.equal(gaScore.errors[0].grade, 'allowed');
  assert.equal(gaScore.help.hints, 0);

  let na = initCard({ plan: PLAN, method: 'A', level: 'na', seed: 1 });
  na = cardReducer(na, { type: 'SUBMIT', wake: 480 }); // 1차 오답 → hints=1
  assert.equal(na.hints, 1);
  assert.equal(na.revealed, false);
  na = cardReducer(na, { type: 'SUBMIT', wake: 570 }); // 2차 오답 → revealed=true
  assert.equal(na.revealed, true);
  na = cardReducer(na, { type: 'SUBMIT', wake: 430 });
  const naScore = fromCard(cardSummary(na));
  assert.equal(naScore.errors[0].grade, 'critical');
  assert.equal(naScore.errors[0].code, 'CARD_WAKE_LATE');
  assert.equal(naScore.help.revealed, true);
});

test('5. card 방식 B: 타임라인 블록(가 4블록 유연 순서·방해 블록, 다 3블록)', () => {
  let ga = initCard({ plan: PLAN, method: 'B', level: 'ga', seed: 3 });
  ga = cardReducer(ga, { type: 'PLACE_BLOCK', blockId: 'tv', slotIndex: 0 }); // 방해 블록 오답
  assert.equal(ga.blockMisplacements, 1);
  ga = cardReducer(ga, { type: 'PLACE_BLOCK', blockId: 'prep', slotIndex: 0 });
  ga = cardReducer(ga, { type: 'PLACE_BLOCK', blockId: 'bus', slotIndex: 1 }); // walk↔bus 교환 허용
  ga = cardReducer(ga, { type: 'PLACE_BLOCK', blockId: 'walk', slotIndex: 2 });
  ga = cardReducer(ga, { type: 'PLACE_BLOCK', blockId: 'buffer', slotIndex: 3 });
  assert.equal(ga.timelineReady, true);
  ga = cardReducer(ga, { type: 'CONFIRM_TIMELINE' });
  assert.equal(cardSummary(ga).selfCorrected, true);

  let da = initCard({ plan: PLAN, method: 'B', level: 'da', seed: 3 });
  assert.equal(da.slotOrder.length, 3);
  da = cardReducer(da, { type: 'PLACE_BLOCK', blockId: 'prep', slotIndex: 0 });
  da = cardReducer(da, { type: 'PLACE_BLOCK', blockId: 'move', slotIndex: 1 });
  da = cardReducer(da, { type: 'PLACE_BLOCK', blockId: 'buffer', slotIndex: 2 });
  da = cardReducer(da, { type: 'CONFIRM_TIMELINE' });
  assert.equal(da.done, true);
});

test('6. card 방식 C: 지도 앱 정보 읽기 오답 후 수정 및 출발 시각 통과', () => {
  const mapInfo = { walkMinutes: 10, busMinutes: 30, busNumber: '200', headsign: '중앙역' };
  let s = initCard({ plan: PLAN, method: 'C', level: 'na', seed: 5, mapInfo });
  assert.equal(s.correctLeave, 520); // 570 - 10 - 40
  s = cardReducer(s, { type: 'SUBMIT_READ', busNumber: '305', minutes: 40 }); // 1차 오답
  assert.equal(s.hints, 1);
  assert.equal(s.step, 'read');
  s = cardReducer(s, { type: 'SUBMIT_READ', busNumber: '200', minutes: 40 }); // 통과 → time 단계
  assert.equal(s.step, 'time');
  s = cardReducer(s, { type: 'SELECT_LEAVE', leave: 520 });
  s = cardReducer(s, { type: 'SUBMIT' });
  const score = fromCard(cardSummary(s));
  assert.equal(s.done, true);
  assert.equal(score.errors[0].code, 'CARD_MAP_READ_FAIL');
  assert.equal(score.help.hints, 1);
});

test('7. alarm: 정확 일치 및 -5분 허용 통과', () => {
  let s1 = initAlarm({ correctWake: 430, level: 'ga', seed: 10 });
  s1 = alarmReducer(s1, { type: 'SET_ENABLED', enabled: true });
  s1 = alarmReducer(s1, { type: 'SET_TIME', minutes: 430 });
  s1 = alarmReducer(s1, { type: 'SAVE' });
  assert.equal(s1.done, true);
  assert.deepEqual(fromAlarm(alarmSummary(s1)).errors, []);

  let s2 = initAlarm({ correctWake: 430, level: 'ga', seed: 10 });
  s2 = alarmReducer(s2, { type: 'SET_ENABLED', enabled: true });
  s2 = alarmReducer(s2, { type: 'SET_TIME', minutes: 425 }); // -5분 허용
  s2 = alarmReducer(s2, { type: 'SAVE' });
  const score = fromAlarm(alarmSummary(s2));
  assert.equal(s2.done, true);
  assert.equal(score.errors[0].grade, 'allowed');
  assert.equal(score.errors[0].code, 'ALARM_EARLY_5M');
});

test('8. alarm: 11→12시 전환 시 오전/오후 유지 및 꺼짐·오전오후·지각 오답 판정', () => {
  let s = initAlarm({ correctWake: 680, level: 'na', seed: 2 }); // 오전 11:20 (오후 출근)
  s = alarmReducer(s, { type: 'SET_TIME', minutes: 680 }); // 오전 11:20
  const pmBefore = s.isPM;
  s = alarmReducer(s, { type: 'INC_HOUR' }); // 11 → 12
  assert.equal(s.hour12, 12);
  assert.equal(s.isPM, pmBefore); // 자동 전환 금지

  s = alarmReducer(s, { type: 'SET_ENABLED', enabled: false });
  s = alarmReducer(s, { type: 'SAVE' }); // 꺼짐 오류
  s = alarmReducer(s, { type: 'SET_ENABLED', enabled: true });
  s = alarmReducer(s, { type: 'SET_TIME', minutes: 680 + 720 }); // 오후 11:20
  s = alarmReducer(s, { type: 'SAVE' }); // 오전/오후 오류
  s = alarmReducer(s, { type: 'TOGGLE_AMPM' });
  s = alarmReducer(s, { type: 'SAVE' }); // 정답
  const score = fromAlarm(alarmSummary(s));
  const codes = score.errors.map((e) => e.code);
  assert.ok(codes.includes('ALARM_SAVED_OFF'));
  assert.ok(codes.includes('ALARM_WRONG_AMPM'));
  assert.equal(score.help.revealed, true);
});

test('9. alarm: 시드 재현성 및 다 수준 되묻기', () => {
  const a1 = initAlarm({ correctWake: 430, level: 'da', seed: 99 });
  const a2 = initAlarm({ correctWake: 430, level: 'da', seed: 99 });
  assert.deepEqual(a1, a2);
  let s = alarmReducer(a1, { type: 'SET_ENABLED', enabled: true });
  s = alarmReducer(s, { type: 'SET_TIME', minutes: 500 });
  s = alarmReducer(s, { type: 'SAVE' });
  assert.equal(s.hints, 1);
  assert.equal(s.wrongLateCount, 1);
});

test('10. bag: 비 예보 정상 + 장화(중립) 허용 통과', () => {
  let s = initBag({ items: ITEMS, company: BAKERY, weather: RAIN, level: 'ga', seed: 4 });
  for (const id of ['transit-card', 'phone', 'name-tag', 'apron', 'umbrella', 'boots']) {
    s = bagReducer(s, { type: 'PACK', itemId: id });
  }
  s = bagReducer(s, { type: 'SUBMIT' });
  const score = fromBag(bagSummary(s));
  assert.equal(s.done, true);
  assert.equal(score.errors[0].grade, 'allowed');
  assert.equal(score.errors[0].code, 'BAG_NEUTRAL_BOOTS');
});

test('11. bag: 더움(any 모드) 및 회사 준비물 없는 별빛 카페 규칙', () => {
  const pool = makeBagItems({ items: ITEMS, company: CAFE, weather: HOT, level: 'da', seed: 8 });
  assert.equal(pool.length, 8);
  assert.ok(!pool.some((x) => ['name-tag', 'apron', 'work-gloves'].includes(x.id)));

  let s = initBag({ items: ITEMS, company: CAFE, weather: HOT, level: 'da', seed: 8 });
  for (const id of ['transit-card', 'phone', 'water']) { // water 또는 fan 중 1개만 챙겨도 통과
    s = bagReducer(s, { type: 'PACK', itemId: id });
  }
  s = bagReducer(s, { type: 'SUBMIT' });
  assert.equal(s.done, true);
  assert.deepEqual(fromBag(bagSummary(s)).errors, []);
});

test('12. bag: 나 수준 필수 누락 되묻기·수정 및 다 수준 방해 물건 즉시 거절', () => {
  let na = initBag({ items: ITEMS, company: BAKERY, weather: RAIN, level: 'na', seed: 6 });
  na = bagReducer(na, { type: 'PACK', itemId: 'phone' });
  na = bagReducer(na, { type: 'SUBMIT' }); // 교통카드·회사·우산 누락
  assert.equal(na.hints, 1);
  for (const id of ['transit-card', 'name-tag', 'apron', 'umbrella']) {
    na = bagReducer(na, { type: 'PACK', itemId: id });
  }
  na = bagReducer(na, { type: 'SUBMIT' });
  const score = fromBag(bagSummary(na));
  assert.equal(na.done, true);
  assert.ok(score.errors.some((e) => e.grade === 'critical' && e.code === 'BAG_MISS_ESSENTIAL'));
  assert.equal(score.help.hints, 1);

  let da = initBag({ items: ITEMS, company: BAKERY, weather: RAIN, level: 'da', seed: 6 });
  da = bagReducer(da, { type: 'PACK', itemId: 'game' }); // 다 수준 즉시 거절
  assert.ok(!da.packed.includes('game'));
  assert.equal(da.hints, 1);
});

test('13. bag: 시드 재현성과 리듀서 불변성 확인', () => {
  const b1 = initBag({ items: ITEMS, company: BAKERY, weather: RAIN, level: 'ga', seed: 12 });
  const b2 = initBag({ items: ITEMS, company: BAKERY, weather: RAIN, level: 'ga', seed: 12 });
  assert.deepEqual(b1.pool.map((x) => x.id), b2.pool.map((x) => x.id));

  const next = bagReducer(b1, { type: 'TOGGLE_ITEM', itemId: 'phone' });
  assert.equal(b1.packed.length, 0);
  assert.deepEqual(next.packed, ['phone']);
});
```

### 설계 의도
- **공통 지원 수준 상태 기계(`applyWrong`)**: `가`(스스로 수정 시 `allowed`), `나`(1차 되묻기·2차 정답 강조), `다`(보기 2개·방해 물건 즉시 거절)를 한 곳으로 모아 3개 장면의 도움·채점 일관성을 보장했습니다.
- **엣지 케이스 내장**: 기상 시각 5분 내림(`floor5`), 알람 11↔12시 전환 시 오전/오후 비자동 변경, `-5분` 허용 통과, `장화` 중립 및 `any`/`all` 날씨 효과, 회사 준비물 없음(`별빛 카페`) 시 타 회사 물건 제외를 엔진에 직접 반영했습니다.
- **이력 기반 채점 어댑터(`fromCard`/`fromAlarm`/`fromBag`)**: 연습 모드에서 힌트를 받아 수정 완료해도 최초·누적 오류 이력을 유지해 `critical`/`task`/`allowed` 등급과 `help` 구조를 정확히 산출합니다.
- **순수성·결정성**: `createRng(seed)`만 사용해 동일 시드에서 보기·초기 알람·가방 물건 배치가 100% 재현되며 모든 리듀서는 불변 상태를 반환합니다.
