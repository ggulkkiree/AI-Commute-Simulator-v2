# 작업 요청: `tests/engine/homeE2.test.js`만 써 주세요 (테스트 12개 이상)

아래 엔진 `src/engine/homeE2.js`(당신이 쓴 것)의 테스트 파일입니다. 이전 답이 길어 테스트가 잘렸어요. `node:test`·`node:assert/strict`, import `../../src/engine/homeE2.js`. 장면마다 정상·오답·되묻기 후 수정·다 수준·늦잠 흐름·시드 재현·채점 어댑터(fromMorning/fromWeatherApp/fromEntryItems) 결과를 검사하세요. 답에는 `### tests/engine/homeE2.test.js` 한 줄 다음 ```js 블록 하나만.

```js
import { createRng, pick, shuffle, sample } from './random.js';

const ESSENTIAL_IDS = ['transit-card', 'phone'];
const WEATHER_POOL = ['umbrella', 'mask', 'coat', 'fan', 'water'];
const MANDATORY_ROUTINES = new Set(['medicine', 'dress', 'bag', 'wash']);

// 자정부터 분 → 'H:MM'
export function fmt(min) {
  const m = ((Math.round(min) % 1440) + 1440) % 1440;
  return `${Math.floor(m / 60)}:${String(m % 60).padStart(2, '0')}`;
}

// 오늘 필요한 물건 규칙 계산 (공통 + 회사 + 날씨)
export function requiredForDay({ company, weather } = {}) {
  const companyIds = [...new Set(company?.requiredItems ?? [])];
  const weatherGroups = (weather?.effects ?? [])
    .filter((e) => e.type === 'requireItem' && Array.isArray(e.itemIds) && e.itemIds.length > 0)
    .map((e) => ({ itemIds: [...e.itemIds], mode: e.mode === 'any' ? 'any' : 'all' }));
  const weatherAll = [...new Set(weatherGroups.filter((g) => g.mode === 'all').flatMap((g) => g.itemIds))];
  const weatherAny = weatherGroups.filter((g) => g.mode === 'any').map((g) => [...g.itemIds]);
  const weatherCandidateIds = [...new Set(weatherGroups.flatMap((g) => g.itemIds))];
  const allIds = [...new Set([...ESSENTIAL_IDS, ...companyIds, ...weatherAll])];
  return {
    essential: [...ESSENTIAL_IDS],
    company: companyIds,
    weatherAll,
    weatherAny,
    weatherGroups,
    weatherCandidateIds,
    allIds,
  };
}

// 공통: 지원 수준(ga/na/da) 오답 처리
function applyWrong(s, text, reason, highlight = null) {
  const wrongAttempts = s.wrongAttempts + 1;
  const guided = s.level === 'na' || s.level === 'da';
  let { hints, revealed } = s;
  const helpReasons = [...s.helpReasons];
  if (guided) {
    if (hints === 0) {
      hints += 1;
      helpReasons.push(`되묻기:${reason}`);
    } else {
      revealed = true;
      helpReasons.push(`정답강조:${reason}`);
    }
  }
  return {
    ...s,
    wrongAttempts,
    hints,
    revealed,
    helpReasons,
    feedback: { tone: 'error', text, highlight: guided ? highlight : null },
  };
}

// 공통: 학생이 직접 도움 요청
function applyAskHint(s, text, highlight) {
  return {
    ...s,
    asks: s.asks + 1,
    helpReasons: [...s.helpReasons, '도움요청'],
    feedback: { tone: 'warn', text, highlight },
  };
}

// 공통: 장면 완료 처리
function finish(s, text, extra = {}) {
  const selfCorrected = s.wrongAttempts > 0 && s.asks === 0 && s.hints === 0 && !s.revealed;
  return { ...s, ...extra, done: true, selfCorrected, feedback: { tone: 'ok', text, highlight: null } };
}

const uniq = (a, b) => [...new Set([...a, ...b])];

// ============================================================
// 1. morning — 기상 및 아침 준비 (Lv.3 늦잠 흐름 포함)
// ============================================================
export function initMorning({ plan, routine = [], company = null, level = 'ga', overslept = false, stage = 1, seed = 1 }) {
  const rng = createRng(seed);
  const isOverslept = Boolean(overslept || stage === 3);
  const oversleptMin = isOverslept ? 15 : 0;
  const activities = routine.map((r) => {
    const mandatory = MANDATORY_ROUTINES.has(r.activityId);
    return { ...r, mandatory, locked: level === 'da' && mandatory };
  });
  const reducibleMin = activities.filter((a) => !a.mandatory).reduce((sum, a) => sum + a.minutes, 0);
  const canRush = reducibleMin >= oversleptMin;
  const lateMin = isOverslept && !canRush ? Math.max(5, oversleptMin - reducibleMin) : 0;
  const resolutionPath = !isOverslept ? 'normal' : canRush ? 'rush_cut' : 'notify_company';
  const phase = !isOverslept ? 'wake' : canRush ? 'decide' : 'decide_late';

  // 선택지 구성 (다 수준은 보기 2개)
  let strategyChoices = [];
  if (phase === 'decide') {
    const base = [
      { id: 'rush', label: '덜 급한 준비 줄이기' },
      { id: 'normal', label: '평소대로 천천히 하기' },
    ];
    if (level !== 'da') base.push({ id: 'notify', label: '바로 회사에 늦는다고 연락하기' });
    strategyChoices = shuffle(rng, base);
  } else if (phase === 'decide_late') {
    const base = [
      { id: 'notify', label: '회사에 먼저 연락하기' },
      { id: 'ignore', label: '연락 없이 그냥 가기' },
    ];
    if (level !== 'da') base.push({ id: 'absent', label: '오늘 출근 안 하기' });
    strategyChoices = shuffle(rng, base);
  }

  const msgBase = [
    { id: 'proper', label: `늦잠을 자서 ${lateMin || 10}분 정도 늦을 것 같아요. 죄송합니다.` },
    { id: 'incomplete', label: '저 늦어요.' },
  ];
  if (level !== 'da') msgBase.push({ id: 'absent', label: '오늘 그냥 쉴게요.' });
  const messageChoices = shuffle(rng, msgBase);

  const isAfternoon = (plan?.startTime ?? 540) >= 720;
  const initText = !isOverslept
    ? (isAfternoon ? '일어날 시간이에요. 알람을 끄고 일어나요.' : '아침이에요. 알람을 끄고 일어나요.')
    : canRush
      ? '어머, 15분이나 늦게 일어났어요!'
      : '서둘러도 조금 늦을 것 같아요. 어떻게 할까요?';

  return {
    sceneId: 'morning',
    level,
    companyName: company?.name ?? '',
    plan,
    phase,
    done: false,
    isOverslept,
    oversleptMin,
    currentMin: (plan?.wakeUp ?? 420) + oversleptMin,
    leaveMin: plan?.leaveHome ?? 480,
    resolutionPath,
    activities,
    reducibleMin,
    lateMin,
    strategyChoices,
    messageChoices,
    cutIds: [],
    savedMinutes: 0,
    snoozeAttempts: 0,
    triedSkipMandatory: false,
    skippedMedAttempt: false,
    cutShortAttempts: 0,
    noContactAttempts: 0,
    improperMsgAttempts: 0,
    contactedCompany: false,
    contactMessageQuality: null,
    leavingLateMin: 0,
    asks: 0,
    hints: 0,
    revealed: false,
    selfCorrected: false,
    wrongAttempts: 0,
    helpReasons: [],
    feedback: { tone: isOverslept ? 'warn' : 'info', text: initText, highlight: null },
  };
}

export function morningReducer(state, action) {
  if (state.done) return state;

  if (action.type === 'ASK_HINT') {
    const optIds = state.activities.filter((a) => !a.mandatory).map((a) => a.activityId);
    const map = {
      wake: ['알람을 끄고 바로 일어나요.', 'WAKE_UP'],
      routine: ['준비하기를 눌러 출발해요.', 'FINISH_ROUTINE'],
      decide: ['덜 급한 준비를 줄이면 제시간에 가요.', 'rush'],
      cut: ['덜 급한 활동을 눌러 시간을 줄여 봐요.', optIds],
      decide_late: ['늦을 때는 회사에 먼저 알려요.', 'notify'],
      contact: ['이유와 늦는 시간을 공손히 적어요.', 'proper'],
    };
    const [text, hl] = map[state.phase] ?? ['안내를 다시 확인해요.', null];
    return applyAskHint(state, text, hl);
  }

  // 정상 기상 흐름
  if (state.phase === 'wake') {
    if (action.type === 'WAKE_UP') {
      return { ...state, phase: 'routine', feedback: { tone: 'info', text: '아침 준비를 시작해요.', highlight: null } };
    }
    if (action.type === 'SNOOZE') {
      const next = applyWrong(state, '더 자면 출근 시간이 늦어져요.', '더자기', 'WAKE_UP');
      return { ...next, snoozeAttempts: state.snoozeAttempts + 1 };
    }
    return state;
  }

  if (state.phase === 'routine' && action.type === 'FINISH_ROUTINE') {
    return finish(state, '잘 준비했어요! 날씨를 확인해요.', { phase: 'done', currentMin: state.leaveMin });
  }

  // Lv.3 늦잠 — 경로 ① 상황 판단
  if (state.phase === 'decide' && action.type === 'CHOOSE_STRATEGY') {
    if (action.choiceId === 'rush') {
      return { ...state, phase: 'cut', feedback: { tone: 'info', text: '늦지 않게 줄일 준비를 골라 봐요.', highlight: null } };
    }
    const text = action.choiceId === 'notify' ? '먼저 준비를 줄여볼 수 있어요.' : '평소대로 하면 출근이 늦어요.';
    return applyWrong(state, text, '늦잠대처오답', 'rush');
  }

  // Lv.3 늦잠 — 경로 ① 활동 줄이기
  if (state.phase === 'cut') {
    if (action.type === 'TOGGLE_CUT') {
      const act = state.activities.find((a) => a.activityId === action.activityId);
      if (!act) return state;
      if (act.mandatory) {
        const isMed = act.activityId === 'medicine';
        const optIds = state.activities.filter((a) => !a.mandatory).map((a) => a.activityId);
        const text = isMed ? '약은 꼭 먹어야 해요.' : '약과 옷 입기 등 필수 준비는 빼면 안 돼요.';
        const next = applyWrong(state, text, isMed ? '약생략시도' : '필수준비생략시도', optIds);
        return { ...next, triedSkipMandatory: true, skippedMedAttempt: state.skippedMedAttempt || isMed };
      }
      const has = state.cutIds.includes(act.activityId);
      const cutIds = has ? state.cutIds.filter((id) => id !== act.activityId) : [...state.cutIds, act.activityId];
      const savedMinutes = state.activities
        .filter((a) => cutIds.includes(a.activityId))
        .reduce((sum, a) => sum + a.minutes, 0);
      return { ...state, cutIds, savedMinutes };
    }
    if (action.type === 'CONFIRM_CUT') {
      if (state.savedMinutes >= state.oversleptMin) {
        return finish(state, '잘 대처했어요! 날씨를 확인해요.', {
          phase: 'done',
          currentMin: state.leaveMin,
          leavingLateMin: 0,
        });
      }
      const optIds = state.activities.filter((a) => !a.mandatory && !state.cutIds.includes(a.activityId)).map((a) => a.activityId);
      const next = applyWrong(state, '조금 더 줄여야 제시간에 가요.', '시간줄이기부족', optIds);
      return { ...next, cutShortAttempts: state.cutShortAttempts + 1 };
    }
    return state;
  }

  // Lv.3 늦잠 — 경로 ② 지각 확정
  if (state.phase === 'decide_late' && action.type === 'CHOOSE_STRATEGY') {
    if (action.choiceId === 'notify') {
      return { ...state, phase: 'contact', feedback: { tone: 'info', text: '회사에 보낼 알맞은 말을 골라요.', highlight: null } };
    }
    const next = applyWrong(state, '늦을 때는 회사에 먼저 알려야 해요.', '지각미보고시도', 'notify');
    return { ...next, noContactAttempts: state.noContactAttempts + 1 };
  }

  if (state.phase === 'contact' && action.type === 'SEND_MESSAGE') {
    if (action.messageId === 'proper') {
      return finish(state, '잘 대처했어요! 날씨를 확인해요.', {
        phase: 'done',
        contactedCompany: true,
        contactMessageQuality: 'proper',
        leavingLateMin: state.lateMin,
        currentMin: state.leaveMin + state.lateMin,
      });
    }
    const isAbsent = action.messageId === 'absent';
    const next = applyWrong(
      state,
      isAbsent ? '지각이라도 회사에 이유를 알리고 출근해요.' : '늦는 이유와 시간을 공손히 알려요.',
      isAbsent ? '무단결근선택' : '연락문구미흡',
      'proper',
    );
    return {
      ...next,
      improperMsgAttempts: state.improperMsgAttempts + 1,
      noContactAttempts: state.noContactAttempts + (isAbsent ? 1 : 0),
      contactMessageQuality: action.messageId,
    };
  }

  return state;
}

export function morningSummary(s) {
  return {
    sceneId: 'morning',
    level: s.level,
    done: s.done,
    asks: s.asks,
    hints: s.hints,
    revealed: s.revealed,
    selfCorrected: s.selfCorrected,
    wrongAttempts: s.wrongAttempts,
    isOverslept: s.isOverslept,
    oversleptMin: s.oversleptMin,
    snoozeAttempts: s.snoozeAttempts,
    resolutionPath: s.resolutionPath,
    cutActivities: [...s.cutIds],
    savedMinutes: s.savedMinutes,
    triedSkipMandatory: s.triedSkipMandatory,
    skippedMedAttempt: s.skippedMedAttempt,
    cutShortAttempts: s.cutShortAttempts,
    noContactAttempts: s.noContactAttempts,
    improperMsgAttempts: s.improperMsgAttempts,
    contactedCompany: s.contactedCompany,
    contactMessageQuality: s.contactMessageQuality,
    leavingLateMin: s.leavingLateMin,
    helpReasons: [...s.helpReasons],
  };
}

// ============================================================
// 2. weatherApp — 아침 날씨 앱 확인
// ============================================================
export function initWeatherApp({ weather, forecastWeather = null, items = [], level = 'ga', seed = 1, nowMin = 480 }) {
  const rng = createRng(seed);
  const req = requiredForDay({ weather });
  const itemMap = new Map(items.map((i) => [i.id, i]));
  const toOpt = (id) => ({ id, name: itemMap.get(id)?.name ?? id, itemIds: [id] });
  const noneOpt = { id: 'none', name: '특별히 없음', itemIds: [] };
  const isSunny = req.weatherGroups.length === 0;
  const maxOpts = level === 'da' ? 2 : level === 'na' ? 3 : 4;

  // 정답 보기 구성
  const correctOpts = [];
  if (isSunny) {
    correctOpts.push(noneOpt);
  } else if (level === 'da') {
    if (req.weatherAll.length >= 2) {
      correctOpts.push({
        id: req.weatherAll.join('+'),
        name: req.weatherAll.map((id) => itemMap.get(id)?.name ?? id).join(' + '),
        itemIds: [...req.weatherAll],
      });
    } else if (req.weatherAll.length === 1) {
      correctOpts.push(toOpt(req.weatherAll[0]));
    } else {
      correctOpts.push(toOpt(pick(rng, req.weatherAny[0])));
    }
  } else {
    req.weatherAll.forEach((id) => correctOpts.push(toOpt(id)));
    for (const grp of req.weatherAny) {
      if (correctOpts.length + grp.length < maxOpts) {
        grp.forEach((id) => correctOpts.push(toOpt(id)));
      } else {
        correctOpts.push(toOpt(pick(rng, grp)));
      }
    }
  }

  // 오답 보기 채우기 (장화 제외)
  const validSet = new Set(req.weatherCandidateIds);
  const wrongPool = WEATHER_POOL.filter((id) => !validSet.has(id)).map(toOpt);
  if (!isSunny) wrongPool.push(noneOpt);
  const need = Math.max(0, maxOpts - correctOpts.length);
  const options = shuffle(rng, [...correctOpts, ...sample(rng, wrongPool, Math.min(need, wrongPool.length))]);

  const forecastChanged = Boolean(forecastWeather && forecastWeather.id !== weather.id);
  const multiSelect = level !== 'da' && (req.weatherAll.length >= 2 || (req.weatherAll.length >= 1 && req.weatherAny.length >= 1));

  return {
    sceneId: 'weatherApp',
    level,
    weather,
    forecastChanged,
    nowMin,
    nowText: fmt(nowMin),
    isSunny,
    weatherGroups: req.weatherGroups,
    validItemIds: req.weatherCandidateIds,
    correctOptionIds: correctOpts.map((o) => o.id),
    multiSelect,
    options,
    selected: [],
    missedSecondItem: false,
    done: false,
    asks: 0,
    hints: 0,
    revealed: false,
    selfCorrected: false,
    wrongAttempts: 0,
    helpReasons: [],
    feedback: {
      tone: forecastChanged ? 'warn' : 'info',
      text: forecastChanged ? '어제와 날씨가 달라졌어요! 챙길 물건을 골라요.' : '나가기 전에 오늘 날씨를 보고 물건을 골라요.',
      highlight: null,
    },
  };
}

function expandWeatherSelected(state) {
  const byId = new Map(state.options.map((o) => [o.id, o]));
  return [...new Set(state.selected.flatMap((id) => byId.get(id)?.itemIds ?? []))];
}

export function weatherAppReducer(state, action) {
  if (state.done) return state;

  if (action.type === 'ASK_HINT') {
    return applyAskHint(state, '날씨 화면의 그림을 다시 봐요.', state.correctOptionIds);
  }

  if (action.type === 'TOGGLE_OPTION' || action.type === 'SELECT_OPTION') {
    const id = action.optionId;
    if (!state.options.some((o) => o.id === id)) return state;
    let selected;
    if (id === 'none' || !state.multiSelect) {
      selected = state.selected.includes(id) && action.type === 'TOGGLE_OPTION' ? [] : [id];
    } else {
      const cleaned = state.selected.filter((x) => x !== 'none');
      selected = cleaned.includes(id) ? cleaned.filter((x) => x !== id) : [...cleaned, id];
    }
    return { ...state, selected };
  }

  if (action.type === 'SUBMIT') {
    if (state.selected.length === 0) {
      return applyWrong(state, '오늘 날씨에 챙길 물건을 골라요.', '미선택', state.correctOptionIds);
    }
    const picked = expandWeatherSelected(state);
    if (state.isSunny) {
      return state.selected.length === 1 && state.selected[0] === 'none'
        ? finish(state, '맞아요! 이제 현관으로 나가요.')
        : applyWrong(state, '오늘은 맑아서 따로 챙길 물건이 없어요.', '날씨물건오답', state.correctOptionIds);
    }
    const hasNone = state.selected.includes('none');
    const hasWrong = picked.some((id) => !state.validItemIds.includes(id));
    const satisfied = state.weatherGroups.every((g) =>
      g.mode === 'any' ? g.itemIds.some((id) => picked.includes(id)) : g.itemIds.every((id) => picked.includes(id)),
    );
    if (!hasNone && !hasWrong && satisfied) {
      return finish(state, '맞아요! 이제 현관으로 나가요.');
    }
    const partial = !hasNone && !hasWrong && picked.length > 0 && !satisfied;
    const text = partial ? '하나 더 챙길 물건이 있어요.' : '오늘 날씨와 잘 맞지 않아요.';
    const next = applyWrong(state, text, partial ? '날씨물건일부누락' : '날씨물건오답', state.correctOptionIds);
    return { ...next, missedSecondItem: state.missedSecondItem || partial };
  }

  return state;
}

export function weatherAppSummary(s) {
  return {
    sceneId: 'weatherApp',
    level: s.level,
    done: s.done,
    asks: s.asks,
    hints: s.hints,
    revealed: s.revealed,
    selfCorrected: s.selfCorrected,
    wrongAttempts: s.wrongAttempts,
    actualWeather: s.weather.id,
    forecastChanged: s.forecastChanged,
    expectedWeatherItems: [...s.validItemIds],
    selectedWeatherItems: expandWeatherSelected(s),
    missedSecondItem: s.missedSecondItem,
    helpReasons: [...s.helpReasons],
  };
}

// ============================================================
// 3. entryItems — 현관 최종 준비물 챙기기
// ============================================================
export function initEntryItems({ company, weather, items = [], bagItems = null, level = 'ga', seed = 1 }) {
  const rng = createRng(seed);
  const req = requiredForDay({ company, weather });
  const itemMap = new Map(items.map((i) => [i.id, i]));
  const neutralIds = items.filter((i) => i.neutral).map((i) => i.id);

  // 어제 챙긴 가방 결정 (미지정 시 가/나 수준은 1개 누락 함정 배치)
  let bag;
  if (Array.isArray(bagItems)) {
    bag = [...new Set(bagItems)];
  } else {
    const base = [...new Set([...req.essential, ...req.company])];
    const trap = level !== 'da' && base.length > 0 ? pick(rng, base) : null;
    bag = trap ? base.filter((id) => id !== trap) : base;
  }
  const bagSet = new Set(bag);

  // 현관에서 꼭 챙겨야 할 물건
  const missEss = req.essential.filter((id) => !bagSet.has(id));
  const missComp = req.company.filter((id) => !bagSet.has(id));
  const pendWeather = req.weatherGroups.flatMap((g) => {
    if (g.mode === 'any') return g.itemIds.some((id) => bagSet.has(id)) ? [] : g.itemIds;
    return g.itemIds.filter((id) => !bagSet.has(id));
  });
  const mustGrabIds = [...new Set([...missEss, ...missComp, ...pendWeather])];

  // 현관 선반 카드 구성 (다 6 / 나 7 / 가 8)
  const target = level === 'da' ? 6 : level === 'na' ? 7 : 8;
  const shelfSet = new Set(mustGrabIds);
  if (weather.id === 'rain' || weather.id === 'snow') {
    neutralIds.forEach((id) => { if (!bagSet.has(id)) shelfSet.add(id); });
  }
  const distractors = items.filter((i) => i.distractor && !bagSet.has(i.id) && !shelfSet.has(i.id)).map((i) => i.id);
  sample(rng, distractors, Math.min(2, distractors.length)).forEach((id) => shelfSet.add(id));

  const validWeather = new Set(req.weatherCandidateIds);
  const wrongWeather = WEATHER_POOL.filter((id) => !validWeather.has(id) && !bagSet.has(id) && !shelfSet.has(id));
  const fillNeed = Math.max(0, target - shelfSet.size);
  sample(rng, wrongWeather, Math.min(fillNeed, wrongWeather.length)).forEach((id) => shelfSet.add(id));

  const shelfItems = shuffle(rng, [...shelfSet]).map((id) => itemMap.get(id) ?? { id, name: id });

  return {
    sceneId: 'entryItems',
    level,
    weather,
    req,
    neutralIds,
    bagItems: bag,
    mustGrabIds,
    shelfItems,
    grabbed: [],
    leftEssentialHist: [],
    leftCompanyHist: [],
    leftWeatherHist: [],
    distractorHist: [],
    done: false,
    asks: 0,
    hints: 0,
    revealed: false,
    selfCorrected: false,
    wrongAttempts: 0,
    helpReasons: [],
    feedback: { tone: 'info', text: '나가기 전에 현관에서 챙겨요.', highlight: null },
  };
}

export function entryItemsReducer(state, action) {
  if (state.done) return state;

  if (action.type === 'ASK_HINT') {
    const missing = state.mustGrabIds.filter((id) => !state.grabbed.includes(id));
    return applyAskHint(state, '선반 위를 한 번 더 살펴봐요.', missing);
  }

  if (action.type === 'TOGGLE_ITEM') {
    const item = state.shelfItems.find((i) => i.id === action.itemId);
    if (!item) return state;
    if (state.grabbed.includes(item.id)) {
      return { ...state, grabbed: state.grabbed.filter((id) => id !== item.id) };
    }
    // 다 수준은 방해 물건 선택 즉시 차단
    if (state.level === 'da' && item.distractor) {
      const next = applyWrong(state, '이 물건은 집에 두고 가요.', '방해물건선택', state.mustGrabIds);
      return { ...next, distractorHist: uniq(state.distractorHist, [item.id]) };
    }
    const grabbed = [...state.grabbed, item.id];
    const feedback = item.neutral
      ? { tone: 'info', text: '장화도 좋아요. 편한 걸로 신어요.', highlight: null }
      : state.feedback;
    return { ...state, grabbed, feedback };
  }

  if (action.type === 'LEAVE_HOME' || action.type === 'SUBMIT') {
    const { req, neutralIds } = state;
    const carried = new Set([...state.bagItems, ...state.grabbed]);
    const leftEss = req.essential.filter((id) => !carried.has(id));
    const leftComp = req.company.filter((id) => !carried.has(id));
    const leftWeather = [];
    for (const g of req.weatherGroups) {
      if (g.mode === 'any') {
        if (!g.itemIds.some((id) => carried.has(id))) leftWeather.push(g.itemIds[0]);
      } else {
        g.itemIds.forEach((id) => { if (!carried.has(id)) leftWeather.push(id); });
      }
    }
    const allowed = new Set([...req.essential, ...req.company, ...req.weatherCandidateIds, ...neutralIds]);
    const bad = state.grabbed.filter((id) => !allowed.has(id));

    if (!leftEss.length && !leftComp.length && !leftWeather.length && !bad.length) {
      return finish(state, '준비 끝! 조심히 출근해요.');
    }

    let text = '이 물건은 집에 두고 가요.';
    let reason = '불필요물건선택';
    if (leftEss.length) { text = '교통카드와 휴대폰을 확인해요.'; reason = '필수물건누락'; }
    else if (leftComp.length) { text = '회사 준비물을 두고 가려고 해요.'; reason = '회사준비물누락'; }
    else if (leftWeather.length) { text = '오늘 날씨 물건이 빠졌어요.'; reason = '날씨물건누락'; }

    const next = applyWrong(state, text, reason, [...leftEss, ...leftComp, ...leftWeather]);
    return {
      ...next,
      leftEssentialHist: uniq(state.leftEssentialHist, leftEss),
      leftCompanyHist: uniq(state.leftCompanyHist, leftComp),
      leftWeatherHist: uniq(state.leftWeatherHist, leftWeather),
      distractorHist: uniq(state.distractorHist, bad),
    };
  }

  return state;
}

export function entryItemsSummary(s) {
  return {
    sceneId: 'entryItems',
    level: s.level,
    done: s.done,
    asks: s.asks,
    hints: s.hints,
    revealed: s.revealed,
    selfCorrected: s.selfCorrected,
    wrongAttempts: s.wrongAttempts,
    actualWeather: s.weather.id,
    mustGrabItems: [...s.mustGrabIds],
    grabbedItems: [...s.grabbed],
    leftEssential: [...s.leftEssentialHist],
    leftCompanyItem: [...s.leftCompanyHist],
    leftWeatherItem: [...s.leftWeatherHist],
    grabbedDistractors: [...s.distractorHist],
    grabbedNeutral: s.grabbed.filter((id) => s.neutralIds.includes(id)),
    helpReasons: [...s.helpReasons],
  };
}

// ============================================================
// 4. 채점 어댑터
// ============================================================
function makeHelp(summary) {
  return {
    hints: (summary.asks ?? 0) + (summary.hints ?? 0),
    revealed: Boolean(summary.revealed),
    reasons: [...(summary.helpReasons ?? [])],
  };
}

export function fromMorning(summary) {
  const help = makeHelp(summary);
  if (summary.done && help.hints === 0 && !help.revealed) {
    const errors = summary.wrongAttempts > 0
      ? [{ grade: 'allowed', code: 'MORNING_SELF_FIXED', n: summary.wrongAttempts }]
      : [];
    return { errors, help };
  }
  const errors = [];
  if (summary.snoozeAttempts > 0) errors.push({ grade: 'task', code: 'MORNING_SNOOZE', n: summary.snoozeAttempts });
  if (summary.skippedMedAttempt) errors.push({ grade: 'critical', code: 'MORNING_SKIP_MEDS', n: 1 });
  else if (summary.triedSkipMandatory) errors.push({ grade: 'task', code: 'MORNING_SKIP_MANDATORY', n: 1 });
  if (summary.cutShortAttempts > 0) errors.push({ grade: 'task', code: 'MORNING_CUT_SHORT', n: summary.cutShortAttempts });
  if (summary.noContactAttempts > 0 || (summary.resolutionPath === 'notify_company' && !summary.contactedCompany)) {
    errors.push({ grade: 'critical', code: 'MORNING_NO_CONTACT', n: Math.max(1, summary.noContactAttempts) });
  }
  if (summary.improperMsgAttempts > 0) errors.push({ grade: 'task', code: 'MORNING_MSG_IMPROPER', n: summary.improperMsgAttempts });
  if (errors.length === 0 && (summary.wrongAttempts > 0 || !summary.done)) {
    errors.push({ grade: 'task', code: 'MORNING_STRATEGY_WRONG', n: Math.max(1, summary.wrongAttempts) });
  }
  return { errors, help };
}

export function fromWeatherApp(summary) {
  const help = makeHelp(summary);
  if (summary.done && help.hints === 0 && !help.revealed) {
    const errors = summary.wrongAttempts > 0
      ? [{ grade: 'allowed', code: 'WEATHER_SELF_FIXED', n: summary.wrongAttempts }]
      : [];
    return { errors, help };
  }
  const errors = summary.wrongAttempts > 0 || !summary.done
    ? [{ grade: 'task', code: 'WEATHER_ITEM_MISMATCH', n: Math.max(1, summary.wrongAttempts) }]
    : [];
  return { errors, help };
}

export function fromEntryItems(summary) {
  const help = makeHelp(summary);
  const errors = [];
  if (summary.done && help.hints === 0 && !help.revealed) {
    if (summary.wrongAttempts > 0) errors.push({ grade: 'allowed', code: 'ENTRY_SELF_FIXED', n: summary.wrongAttempts });
    if (summary.grabbedNeutral?.length > 0) {
      errors.push({ grade: 'allowed', code: 'ENTRY_NEUTRAL_BOOTS', n: summary.grabbedNeutral.length });
    }
    return { errors, help };
  }
  if (summary.leftEssential.length > 0) errors.push({ grade: 'critical', code: 'ENTRY_LEFT_ESSENTIAL', n: summary.leftEssential.length });
  if (summary.leftCompanyItem.length > 0) errors.push({ grade: 'task', code: 'ENTRY_LEFT_COMPANY', n: summary.leftCompanyItem.length });
  if (summary.leftWeatherItem.length > 0) errors.push({ grade: 'task', code: 'ENTRY_LEFT_WEATHER', n: summary.leftWeatherItem.length });
  if (summary.grabbedDistractors.length > 0) errors.push({ grade: 'task', code: 'ENTRY_DISTRACTOR', n: summary.grabbedDistractors.length });
  if (summary.grabbedNeutral?.length > 0) {
    errors.push({ grade: 'allowed', code: 'ENTRY_NEUTRAL_BOOTS', n: summary.grabbedNeutral.length });
  }
  if (errors.length === 0 && !summary.done) errors.push({ grade: 'task', code: 'ENTRY_INCOMPLETE', n: 1 });
  return { errors, help };
}

```