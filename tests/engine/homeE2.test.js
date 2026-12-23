import test from 'node:test';
import assert from 'node:assert/strict';
import {
  fmt,
  requiredForDay,
  initMorning,
  morningReducer,
  morningSummary,
  initWeatherApp,
  weatherAppReducer,
  weatherAppSummary,
  initEntryItems,
  entryItemsReducer,
  entryItemsSummary,
  fromMorning,
  fromWeatherApp,
  fromEntryItems,
} from '../../src/engine/homeE2.js';

const PLAN = { wakeUp: 420, leaveHome: 480, startTime: 540 };
const COMPANY = { id: 'bakery', name: '행복제과', requiredItems: ['uniform'] };

const ROUTINE_FLEX = [
  { activityId: 'medicine', name: '약 먹기', minutes: 5 },
  { activityId: 'wash', name: '세수하기', minutes: 10 },
  { activityId: 'dress', name: '옷 입기', minutes: 10 },
  { activityId: 'breakfast', name: '아침 식사', minutes: 10 },
  { activityId: 'stretch', name: '스트레칭', minutes: 10 },
];

const ROUTINE_TIGHT = [
  { activityId: 'medicine', name: '약 먹기', minutes: 5 },
  { activityId: 'wash', name: '세수하기', minutes: 10 },
  { activityId: 'dress', name: '옷 입기', minutes: 10 },
  { activityId: 'stretch', name: '스트레칭', minutes: 5 },
];

const ITEMS = [
  { id: 'transit-card', name: '교통카드' },
  { id: 'phone', name: '휴대폰' },
  { id: 'uniform', name: '작업복' },
  { id: 'umbrella', name: '우산' },
  { id: 'mask', name: '마스크' },
  { id: 'coat', name: '외투' },
  { id: 'fan', name: '손선풍기' },
  { id: 'water', name: '물병' },
  { id: 'boots', name: '장화', neutral: true },
  { id: 'game', name: '게임기', distractor: true },
  { id: 'comic', name: '만화책', distractor: true },
];

const WEATHER_SUNNY = { id: 'sunny', effects: [] };
const WEATHER_RAIN = {
  id: 'rain',
  effects: [{ type: 'requireItem', itemIds: ['umbrella'], mode: 'all' }],
};
const WEATHER_SNOW = {
  id: 'snow',
  effects: [{ type: 'requireItem', itemIds: ['coat', 'umbrella'], mode: 'all' }],
};
const WEATHER_HEAT = {
  id: 'heat',
  effects: [{ type: 'requireItem', itemIds: ['fan', 'water'], mode: 'any' }],
};

test('fmt 시간 포맷 및 requiredForDay 필수·회사·날씨(all/any) 계산', () => {
  assert.equal(fmt(420), '7:00');
  assert.equal(fmt(485), '8:05');
  assert.equal(fmt(-15), '23:45');
  assert.equal(fmt(1440), '0:00');

  const req = requiredForDay({
    company: { requiredItems: ['uniform', 'uniform', 'apron'] },
    weather: {
      id: 'mixed',
      effects: [
        { type: 'requireItem', itemIds: ['coat', 'umbrella'], mode: 'all' },
        { type: 'requireItem', itemIds: ['fan', 'water'], mode: 'any' },
        { type: 'otherEffect', itemIds: ['ignored'] },
      ],
    },
  });

  assert.deepEqual(req.essential, ['transit-card', 'phone']);
  assert.deepEqual(req.company, ['uniform', 'apron']);
  assert.deepEqual(req.weatherAll, ['coat', 'umbrella']);
  assert.deepEqual(req.weatherAny, [['fan', 'water']]);
  assert.deepEqual(req.weatherCandidateIds, ['coat', 'umbrella', 'fan', 'water']);
  assert.deepEqual(req.allIds, ['transit-card', 'phone', 'uniform', 'apron', 'coat', 'umbrella']);
});

test('morning 정상 기상 흐름, 오후 출근 문구 및 fromMorning 무감점', () => {
  let s = initMorning({ plan: PLAN, routine: ROUTINE_FLEX, company: COMPANY, level: 'ga', seed: 1 });
  assert.equal(s.phase, 'wake');
  assert.equal(s.isOverslept, false);
  assert.equal(s.resolutionPath, 'normal');
  assert.equal(s.feedback.text, '아침이에요. 알람을 끄고 일어나요.');

  s = morningReducer(s, { type: 'WAKE_UP' });
  assert.equal(s.phase, 'routine');

  s = morningReducer(s, { type: 'FINISH_ROUTINE' });
  assert.equal(s.done, true);
  assert.equal(s.phase, 'done');
  assert.equal(s.currentMin, PLAN.leaveHome);
  assert.equal(s.selfCorrected, false);

  // 완료 후 액션 무시
  assert.equal(morningReducer(s, { type: 'SNOOZE' }), s);

  const scored = fromMorning(morningSummary(s));
  assert.deepEqual(scored, { errors: [], help: { hints: 0, revealed: false, reasons: [] } });

  // 오후 출근 문구 확인
  const afternoon = initMorning({ plan: { wakeUp: 660, leaveHome: 720, startTime: 780 }, routine: ROUTINE_FLEX });
  assert.equal(afternoon.feedback.text, '일어날 시간이에요. 알람을 끄고 일어나요.');
});

test('morning 오답(더 자기) — 가 수준 자가수정 vs 나 수준 되묻기·정답강조 후 수정', () => {
  // 가 수준: 힌트 없이 스스로 수정
  let ga = initMorning({ plan: PLAN, routine: ROUTINE_FLEX, level: 'ga', seed: 2 });
  ga = morningReducer(ga, { type: 'SNOOZE' });
  assert.equal(ga.snoozeAttempts, 1);
  assert.equal(ga.hints, 0);
  assert.equal(ga.revealed, false);
  assert.equal(ga.feedback.highlight, null);

  ga = morningReducer(ga, { type: 'WAKE_UP' });
  ga = morningReducer(ga, { type: 'FINISH_ROUTINE' });
  assert.equal(ga.done, true);
  assert.equal(ga.selfCorrected, true);
  assert.deepEqual(fromMorning(morningSummary(ga)), {
    errors: [{ grade: 'task', code: 'MORNING_SNOOZE', n: 1 }], // 혼자 고쳤어도 누른 것은 누른 것
    help: { hints: 0, revealed: false, reasons: [] },
  });

  // 나 수준: 1회 되묻기 → 2회 정답강조 → 수정 완료
  let na = initMorning({ plan: PLAN, routine: ROUTINE_FLEX, level: 'na', seed: 2 });
  na = morningReducer(na, { type: 'SNOOZE' });
  assert.equal(na.hints, 1);
  assert.equal(na.revealed, false);
  assert.equal(na.feedback.highlight, 'WAKE_UP');
  assert.deepEqual(na.helpReasons, ['되묻기:더자기']);

  na = morningReducer(na, { type: 'SNOOZE' });
  assert.equal(na.hints, 1);
  assert.equal(na.revealed, true);
  assert.deepEqual(na.helpReasons, ['되묻기:더자기', '정답강조:더자기']);

  na = morningReducer(na, { type: 'WAKE_UP' });
  na = morningReducer(na, { type: 'FINISH_ROUTINE' });
  assert.equal(na.done, true);
  assert.equal(na.selfCorrected, false);
  assert.deepEqual(fromMorning(morningSummary(na)), {
    errors: [{ grade: 'task', code: 'MORNING_SNOOZE', n: 2 }],
    help: { hints: 1, revealed: true, reasons: ['되묻기:더자기', '정답강조:더자기'] },
  });
});

test('morning Lv.3 늦잠 경로 ①(rush_cut) — 전략 오답·약 생략 시도·시간 부족 후 수정 및 채점', () => {
  let s = initMorning({ plan: PLAN, routine: ROUTINE_FLEX, company: COMPANY, level: 'na', stage: 3, seed: 3 });
  assert.equal(s.isOverslept, true);
  assert.equal(s.oversleptMin, 15);
  assert.equal(s.resolutionPath, 'rush_cut');
  assert.equal(s.phase, 'decide');
  assert.equal(s.strategyChoices.length, 3);

  // 전략 오답(되묻기)
  s = morningReducer(s, { type: 'CHOOSE_STRATEGY', choiceId: 'normal' });
  assert.equal(s.hints, 1);
  assert.equal(s.feedback.highlight, 'rush');

  // 올바른 전략 선택 → 활동 줄이기 단계
  s = morningReducer(s, { type: 'CHOOSE_STRATEGY', choiceId: 'rush' });
  assert.equal(s.phase, 'cut');

  // 필수 활동(약 먹기) 생략 시도(정답강조)
  s = morningReducer(s, { type: 'TOGGLE_CUT', activityId: 'medicine' });
  assert.equal(s.skippedMedAttempt, true);
  assert.equal(s.triedSkipMandatory, true);
  assert.equal(s.revealed, true);

  // 10분만 줄이고 확정 → 시간 부족 오답
  s = morningReducer(s, { type: 'TOGGLE_CUT', activityId: 'breakfast' });
  assert.equal(s.savedMinutes, 10);
  s = morningReducer(s, { type: 'CONFIRM_CUT' });
  assert.equal(s.cutShortAttempts, 1);
  assert.deepEqual(s.feedback.highlight, ['stretch']);

  // 추가 10분 줄이고 확정 → 완료
  s = morningReducer(s, { type: 'TOGGLE_CUT', activityId: 'stretch' });
  assert.equal(s.savedMinutes, 20);
  s = morningReducer(s, { type: 'CONFIRM_CUT' });
  assert.equal(s.done, true);
  assert.equal(s.leavingLateMin, 0);
  assert.equal(s.currentMin, PLAN.leaveHome);

  const scored = fromMorning(morningSummary(s));
  assert.deepEqual(scored.errors, [
    { grade: 'critical', code: 'MORNING_SKIP_MEDS', n: 1 },
    { grade: 'task', code: 'MORNING_CUT_SHORT', n: 1 },
  ]);
  assert.equal(scored.help.hints, 1);
  assert.equal(scored.help.revealed, true);
});

test('morning Lv.3 늦잠 경로 ① — 약 외 필수 준비(옷 입기) 생략 시도 시 MORNING_SKIP_MANDATORY', () => {
  let s = initMorning({ plan: PLAN, routine: ROUTINE_FLEX, level: 'na', overslept: true, seed: 4 });
  s = morningReducer(s, { type: 'CHOOSE_STRATEGY', choiceId: 'rush' });
  s = morningReducer(s, { type: 'TOGGLE_CUT', activityId: 'dress' });
  assert.equal(s.triedSkipMandatory, true);
  assert.equal(s.skippedMedAttempt, false);

  s = morningReducer(s, { type: 'TOGGLE_CUT', activityId: 'breakfast' });
  s = morningReducer(s, { type: 'TOGGLE_CUT', activityId: 'stretch' });
  s = morningReducer(s, { type: 'CONFIRM_CUT' });
  assert.equal(s.done, true);

  const scored = fromMorning(morningSummary(s));
  assert.deepEqual(scored.errors, [{ grade: 'task', code: 'MORNING_SKIP_MANDATORY', n: 1 }]);
});

test('morning Lv.3 늦잠 경로 ②(notify_company) — 지각 확정·미보고/부적절 문구 오답 후 보고 및 채점', () => {
  let s = initMorning({ plan: PLAN, routine: ROUTINE_TIGHT, company: COMPANY, level: 'na', overslept: true, seed: 5 });
  assert.equal(s.resolutionPath, 'notify_company');
  assert.equal(s.phase, 'decide_late');
  assert.equal(s.lateMin, 10);

  // 미보고 오답(되묻기)
  s = morningReducer(s, { type: 'CHOOSE_STRATEGY', choiceId: 'ignore' });
  assert.equal(s.noContactAttempts, 1);
  assert.equal(s.hints, 1);
  assert.equal(s.feedback.highlight, 'notify');

  // 회사 연락 선택 → 문구 선택 단계
  s = morningReducer(s, { type: 'CHOOSE_STRATEGY', choiceId: 'notify' });
  assert.equal(s.phase, 'contact');

  // 미흡 문구 오답(정답강조)
  s = morningReducer(s, { type: 'SEND_MESSAGE', messageId: 'incomplete' });
  assert.equal(s.improperMsgAttempts, 1);
  assert.equal(s.contactMessageQuality, 'incomplete');
  assert.equal(s.revealed, true);
  assert.equal(s.feedback.highlight, 'proper');

  // 공손한 문구 전송 → 완료
  s = morningReducer(s, { type: 'SEND_MESSAGE', messageId: 'proper' });
  assert.equal(s.done, true);
  assert.equal(s.contactedCompany, true);
  assert.equal(s.contactMessageQuality, 'proper');
  assert.equal(s.leavingLateMin, 10);
  assert.equal(s.currentMin, PLAN.leaveHome + 10);

  const scored = fromMorning(morningSummary(s));
  assert.deepEqual(scored.errors, [
    { grade: 'critical', code: 'MORNING_NO_CONTACT', n: 1 },
    { grade: 'task', code: 'MORNING_MSG_IMPROPER', n: 1 },
  ]);
  assert.equal(scored.help.hints, 1);
  assert.equal(scored.help.revealed, true);
});

test('morning 다 수준(da) 제약(보기 2개·필수 잠금), ASK_HINT 및 전략 오답·미완료 채점', () => {
  let s = initMorning({ plan: PLAN, routine: ROUTINE_FLEX, level: 'da', overslept: true, seed: 6 });
  assert.equal(s.strategyChoices.length, 2);
  assert.equal(s.messageChoices.length, 2);
  assert.equal(s.activities.find((a) => a.activityId === 'medicine').locked, true);
  assert.equal(s.activities.find((a) => a.activityId === 'breakfast').locked, false);

  // 도움 요청 및 전략 오답 후 정상 완료 → MORNING_STRATEGY_WRONG
  s = morningReducer(s, { type: 'ASK_HINT' });
  assert.equal(s.asks, 1);
  assert.equal(s.feedback.highlight, null); // 도움 사다리: 첫 요청은 말로만 (두 번째부터 반짝)
  assert.equal(morningReducer(s, { type: 'ASK_HINT' }).feedback.highlight, 'rush');

  s = morningReducer(s, { type: 'CHOOSE_STRATEGY', choiceId: 'normal' });
  s = morningReducer(s, { type: 'CHOOSE_STRATEGY', choiceId: 'rush' });
  s = morningReducer(s, { type: 'TOGGLE_CUT', activityId: 'breakfast' });
  s = morningReducer(s, { type: 'TOGGLE_CUT', activityId: 'stretch' });
  s = morningReducer(s, { type: 'CONFIRM_CUT' });

  const scored = fromMorning(morningSummary(s));
  assert.deepEqual(scored.errors, [{ grade: 'task', code: 'MORNING_STRATEGY_WRONG', n: 1 }]);
  assert.equal(scored.help.hints, 2);

  // 다 수준 지각 확정 경로 미완료 채점
  const lateDa = initMorning({ plan: PLAN, routine: ROUTINE_TIGHT, level: 'da', overslept: true, seed: 6 });
  assert.equal(lateDa.strategyChoices.length, 2);
  assert.deepEqual(fromMorning(morningSummary(lateDa)).errors, [
    { grade: 'critical', code: 'MORNING_NO_CONTACT', n: 1 },
  ]);
});

test('weatherApp 맑음 정상·오답 자가수정 및 예보 변경 경고', () => {
  let s = initWeatherApp({ weather: WEATHER_SUNNY, items: ITEMS, level: 'ga', seed: 10 });
  assert.equal(s.isSunny, true);
  assert.equal(s.options.length, 4);
  assert.deepEqual(s.correctOptionIds, ['none']);
  assert.equal(s.forecastChanged, false);

  // 오답 제출 후 자가수정
  const wrongOpt = s.options.find((o) => o.id !== 'none');
  s = weatherAppReducer(s, { type: 'SELECT_OPTION', optionId: wrongOpt.id });
  s = weatherAppReducer(s, { type: 'SUBMIT' });
  assert.equal(s.done, false);
  assert.equal(s.wrongAttempts, 1);
  assert.equal(s.hints, 0);

  s = weatherAppReducer(s, { type: 'SELECT_OPTION', optionId: 'none' });
  s = weatherAppReducer(s, { type: 'SUBMIT' });
  assert.equal(s.done, true);
  assert.equal(s.selfCorrected, true);
  assert.deepEqual(fromWeatherApp(weatherAppSummary(s)), {
    errors: [{ grade: 'task', code: 'WEATHER_ITEM_MISMATCH', n: 1 }],
    help: { hints: 0, revealed: false, reasons: [] },
  });

  // 어제 예보와 달라진 경우 경고 톤 확인
  const changed = initWeatherApp({
    weather: WEATHER_RAIN,
    forecastWeather: WEATHER_SUNNY,
    items: ITEMS,
    level: 'ga',
    seed: 10,
  });
  assert.equal(changed.forecastChanged, true);
  assert.equal(changed.feedback.tone, 'warn');
});

test('weatherApp 복합 날씨 나 수준 미선택·일부 누락 되묻기/정답강조 후 수정 및 채점', () => {
  let s = initWeatherApp({ weather: WEATHER_SNOW, items: ITEMS, level: 'na', seed: 11 });
  assert.equal(s.options.length, 3);
  assert.equal(s.multiSelect, true);
  assert.deepEqual(s.correctOptionIds, ['coat', 'umbrella']);

  // 1차 오답: 미선택(되묻기)
  s = weatherAppReducer(s, { type: 'SUBMIT' });
  assert.equal(s.hints, 1);
  assert.equal(s.revealed, false);
  assert.deepEqual(s.helpReasons, ['되묻기:미선택']);

  // 2차 오답: 1개만 선택해 일부 누락(정답강조)
  s = weatherAppReducer(s, { type: 'TOGGLE_OPTION', optionId: 'coat' });
  s = weatherAppReducer(s, { type: 'SUBMIT' });
  assert.equal(s.missedSecondItem, true);
  assert.equal(s.revealed, true);
  assert.deepEqual(s.helpReasons, ['되묻기:미선택', '정답강조:날씨물건일부누락']);
  assert.deepEqual(s.feedback.highlight, ['coat', 'umbrella']);

  // 나머지 1개 추가 선택 후 제출 → 완료
  s = weatherAppReducer(s, { type: 'TOGGLE_OPTION', optionId: 'umbrella' });
  s = weatherAppReducer(s, { type: 'SUBMIT' });
  assert.equal(s.done, true);
  assert.equal(s.selfCorrected, false);

  const summary = weatherAppSummary(s);
  assert.deepEqual(summary.selectedWeatherItems, ['coat', 'umbrella']);
  assert.deepEqual(fromWeatherApp(summary), {
    errors: [{ grade: 'task', code: 'WEATHER_ITEM_MISMATCH', n: 2 }],
    help: { hints: 1, revealed: true, reasons: ['되묻기:미선택', '정답강조:날씨물건일부누락'] },
  });
});

test('weatherApp 다 수준(da) 묶음 보기 2개 단일 선택, any 모드 및 ASK_HINT', () => {
  // 다 수준: 복합 필수 물건을 하나의 묶음 보기로 제공하고 전체 보기는 2개
  let da = initWeatherApp({ weather: WEATHER_SNOW, items: ITEMS, level: 'da', seed: 12 });
  assert.equal(da.options.length, 2);
  assert.equal(da.multiSelect, false);
  assert.deepEqual(da.correctOptionIds, ['coat+umbrella']);

  da = weatherAppReducer(da, { type: 'SELECT_OPTION', optionId: 'coat+umbrella' });
  da = weatherAppReducer(da, { type: 'SUBMIT' });
  assert.equal(da.done, true);
  const daSummary = weatherAppSummary(da);
  assert.deepEqual(daSummary.selectedWeatherItems, ['coat', 'umbrella']);
  assert.deepEqual(fromWeatherApp(daSummary), {
    errors: [],
    help: { hints: 0, revealed: false, reasons: [] },
  });

  // any 모드: 후보 중 하나만 골라도 통과 + ASK_HINT 동작 확인
  let heat = initWeatherApp({ weather: WEATHER_HEAT, items: ITEMS, level: 'ga', seed: 12 });
  assert.equal(heat.multiSelect, false);
  heat = weatherAppReducer(heat, { type: 'ASK_HINT' });
  assert.equal(heat.asks, 1);
  assert.equal(heat.feedback.highlight, null); // 도움 사다리: 첫 요청은 말로만 (두 번째부터 반짝)
  assert.deepEqual(weatherAppReducer(heat, { type: 'ASK_HINT' }).feedback.highlight, heat.correctOptionIds);

  heat = weatherAppReducer(heat, { type: 'SELECT_OPTION', optionId: heat.correctOptionIds[0] });
  heat = weatherAppReducer(heat, { type: 'SUBMIT' });
  assert.equal(heat.done, true);
  assert.deepEqual(fromWeatherApp(weatherAppSummary(heat)), {
    errors: [],
    help: { hints: 1, revealed: false, reasons: ['도움요청'] },
  });
});

test('entryItems 정상 완료 및 비 오는 날 중립 물건(장화) 허용 채점', () => {
  let s = initEntryItems({
    company: COMPANY,
    weather: WEATHER_RAIN,
    items: ITEMS,
    bagItems: ['transit-card', 'phone', 'uniform'],
    level: 'ga',
    seed: 20,
  });
  assert.deepEqual(s.mustGrabIds, ['umbrella']);
  assert.equal(s.shelfItems.length, 8);

  s = entryItemsReducer(s, { type: 'TOGGLE_ITEM', itemId: 'boots' });
  assert.equal(s.feedback.text, '장화도 좋아요. 편한 걸로 신어요.');

  s = entryItemsReducer(s, { type: 'TOGGLE_ITEM', itemId: 'umbrella' });
  s = entryItemsReducer(s, { type: 'LEAVE_HOME' });
  assert.equal(s.done, true);

  const summary = entryItemsSummary(s);
  assert.deepEqual(summary.grabbedNeutral, ['boots']);
  assert.deepEqual(fromEntryItems(summary), {
    errors: [{ grade: 'allowed', code: 'ENTRY_NEUTRAL_BOOTS', n: 1 }],
    help: { hints: 0, revealed: false, reasons: [] },
  });
});

test('entryItems 가 수준 기본 누락 함정 배치 및 자가수정 채점', () => {
  let s = initEntryItems({
    company: COMPANY,
    weather: WEATHER_RAIN,
    items: ITEMS,
    bagItems: null,
    level: 'ga',
    seed: 21,
  });
  // 기본 필수(2)+회사(1) 중 1개가 함정으로 빠져 2개만 가방에 들어 있음
  assert.equal(s.bagItems.length, 2);
  assert.equal(s.mustGrabIds.length, 2);

  // 빈 손으로 출발 시도 → 가 수준은 힌트 없음
  s = entryItemsReducer(s, { type: 'LEAVE_HOME' });
  assert.equal(s.done, false);
  assert.equal(s.wrongAttempts, 1);
  assert.equal(s.hints, 0);

  // 필요한 물건 모두 챙겨 재출발 → 자가수정
  for (const id of s.mustGrabIds) {
    s = entryItemsReducer(s, { type: 'TOGGLE_ITEM', itemId: id });
  }
  s = entryItemsReducer(s, { type: 'LEAVE_HOME' });
  assert.equal(s.done, true);
  assert.equal(s.selfCorrected, true);
  assert.deepEqual(fromEntryItems(entryItemsSummary(s)), {
    errors: [{ grade: 'task', code: 'ENTRY_LEFT_COMPANY', n: 1 }, { grade: 'task', code: 'ENTRY_LEFT_WEATHER', n: 1 }],
    help: { hints: 0, revealed: false, reasons: [] },
  });
});

test('entryItems 나 수준 필수·회사·날씨 누락 되묻기 및 방해 물건 선택 정답강조 후 수정 + 채점', () => {
  let s = initEntryItems({
    company: COMPANY,
    weather: WEATHER_RAIN,
    items: ITEMS,
    bagItems: ['phone'],
    level: 'na',
    seed: 22,
  });
  assert.equal(s.shelfItems.length, 7);
  assert.deepEqual(s.mustGrabIds, ['transit-card', 'uniform', 'umbrella']);

  // 1차 오답: 필수/회사/날씨 동시 누락 → 되묻기
  s = entryItemsReducer(s, { type: 'LEAVE_HOME' });
  assert.equal(s.hints, 1);
  assert.equal(s.revealed, false);
  assert.deepEqual(s.helpReasons, ['되묻기:필수물건누락']);
  assert.deepEqual(s.feedback.highlight, ['transit-card', 'uniform', 'umbrella']);

  // 필수·회사·날씨 챙기고 방해 물건(game)까지 챙겨 출발 → 정답강조
  for (const id of ['transit-card', 'uniform', 'umbrella', 'game']) {
    s = entryItemsReducer(s, { type: 'TOGGLE_ITEM', itemId: id });
  }
  s = entryItemsReducer(s, { type: 'LEAVE_HOME' });
  assert.equal(s.done, false);
  assert.equal(s.revealed, true);
  assert.deepEqual(s.helpReasons, ['되묻기:필수물건누락', '정답강조:불필요물건선택']);

  // 방해 물건 해제 후 완료
  s = entryItemsReducer(s, { type: 'TOGGLE_ITEM', itemId: 'game' });
  s = entryItemsReducer(s, { type: 'LEAVE_HOME' });
  assert.equal(s.done, true);
  assert.equal(s.selfCorrected, false);

  assert.deepEqual(fromEntryItems(entryItemsSummary(s)), {
    errors: [
      { grade: 'critical', code: 'ENTRY_LEFT_ESSENTIAL', n: 1 },
      { grade: 'task', code: 'ENTRY_LEFT_COMPANY', n: 1 },
      { grade: 'task', code: 'ENTRY_LEFT_WEATHER', n: 1 },
      { grade: 'task', code: 'ENTRY_DISTRACTOR', n: 1 },
    ],
    help: { hints: 1, revealed: true, reasons: ['되묻기:필수물건누락', '정답강조:불필요물건선택'] },
  });
});

test('entryItems 다 수준(da) 함정 없음·선반 6개·방해 물건 즉시 차단 및 ASK_HINT', () => {
  let s = initEntryItems({
    company: COMPANY,
    weather: WEATHER_RAIN,
    items: ITEMS,
    bagItems: null,
    level: 'da',
    seed: 23,
  });
  assert.deepEqual(s.bagItems, ['transit-card', 'phone', 'uniform']);
  assert.deepEqual(s.mustGrabIds, ['umbrella']);
  assert.equal(s.shelfItems.length, 6);

  // 방해 물건 클릭 시 즉시 차단되어 grabbed에 추가되지 않음
  const distractor = s.shelfItems.find((i) => i.distractor);
  s = entryItemsReducer(s, { type: 'TOGGLE_ITEM', itemId: distractor.id });
  assert.deepEqual(s.grabbed, []);
  assert.equal(s.hints, 1);
  assert.deepEqual(s.distractorHist, [distractor.id]);
  assert.deepEqual(s.feedback.highlight, ['umbrella']);

  // 도움 요청 후 우산 챙겨 완료
  s = entryItemsReducer(s, { type: 'ASK_HINT' });
  assert.equal(s.asks, 1);
  assert.equal(s.feedback.highlight, null); // 도움 사다리: 첫 요청은 말로만 (두 번째부터 반짝)
  assert.deepEqual(entryItemsReducer(s, { type: 'ASK_HINT' }).feedback.highlight, ['umbrella']);

  s = entryItemsReducer(s, { type: 'TOGGLE_ITEM', itemId: 'umbrella' });
  s = entryItemsReducer(s, { type: 'SUBMIT' });
  assert.equal(s.done, true);

  assert.deepEqual(fromEntryItems(entryItemsSummary(s)), {
    errors: [{ grade: 'task', code: 'ENTRY_DISTRACTOR', n: 1 }],
    help: { hints: 2, revealed: false, reasons: ['되묻기:방해물건선택', '도움요청'] },
  });
});

test('entryItems 미완료 상태 채점(ENTRY_INCOMPLETE)', () => {
  const s = initEntryItems({
    company: COMPANY,
    weather: WEATHER_SUNNY,
    items: ITEMS,
    bagItems: ['transit-card', 'phone', 'uniform'],
    level: 'ga',
    seed: 24,
  });
  assert.deepEqual(fromEntryItems(entryItemsSummary(s)), {
    errors: [{ grade: 'task', code: 'ENTRY_INCOMPLETE', n: 1 }],
    help: { hints: 0, revealed: false, reasons: [] },
  });
});

test('시드 재현성 — 동일 시드로 세 장면 초기 상태와 보기·선반 순서 완전 일치', () => {
  const m1 = initMorning({ plan: PLAN, routine: ROUTINE_FLEX, level: 'ga', overslept: true, seed: 42 });
  const m2 = initMorning({ plan: PLAN, routine: ROUTINE_FLEX, level: 'ga', overslept: true, seed: 42 });
  assert.deepEqual(m1, m2);

  const w1 = initWeatherApp({ weather: WEATHER_RAIN, items: ITEMS, level: 'ga', seed: 42 });
  const w2 = initWeatherApp({ weather: WEATHER_RAIN, items: ITEMS, level: 'ga', seed: 42 });
  assert.deepEqual(w1, w2);

  const e1 = initEntryItems({ company: COMPANY, weather: WEATHER_RAIN, items: ITEMS, level: 'ga', seed: 42 });
  const e2 = initEntryItems({ company: COMPANY, weather: WEATHER_RAIN, items: ITEMS, level: 'ga', seed: 42 });
  assert.deepEqual(e1, e2);

  // 서로 다른 시드에서는 배치가 다양하게 변함
  const orders = new Set();
  for (let seed = 1; seed <= 20; seed += 1) {
    const e = initEntryItems({ company: COMPANY, weather: WEATHER_RAIN, items: ITEMS, level: 'ga', seed });
    orders.add(e.shelfItems.map((i) => i.id).join(','));
  }
  assert.ok(orders.size > 1);
});
