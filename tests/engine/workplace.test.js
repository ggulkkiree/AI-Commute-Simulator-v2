import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  TIDY_STEPS,
  initClockIn,
  stepClockIn,
  clockInSummary,
  fromClockIn,
  initClockOut,
  stepClockOut,
  clockOutSummary,
  fromClockOut,
  fromWork,
} from '../../src/engine/workplace.js';

const BAKERY = {
  id: 'sunshine-bakery',
  name: '햇살 베이커리',
  job: '제빵 보조',
  requiredItems: ['apron', 'cap'],
  extraItems: ['name-tag', 'gloves'],
};

const ITEMS = [
  { id: 'apron', name: '앞치마' },
  { id: 'cap', name: '위생모' },
  { id: 'name-tag', name: '사원증' },
  { id: 'gloves', name: '장갑' },
  { id: 'game', name: '게임기' },
];

const findCorrectGreet = (state) => state.greetOptions.find((o) => o.correct);
const findWrongGreet = (state) => state.greetOptions.find((o) => !o.correct);

test('1. 같은 seed면 initClockIn과 initClockOut이 같은 상태를 반환한다', () => {
  const a1 = initClockIn({ company: BAKERY, items: ITEMS, level: 'ga', seed: 42, missingItem: true });
  const a2 = initClockIn({ company: BAKERY, items: ITEMS, level: 'ga', seed: 42, missingItem: true });
  assert.deepEqual(a1, a2);

  const b1 = initClockOut({ company: BAKERY, level: 'ga', seed: 99 });
  const b2 = initClockOut({ company: BAKERY, level: 'ga', seed: 99 });
  assert.deepEqual(b1, b2);
});

test('2. clockIn 정답 흐름이 stamp -> items -> greet -> done까지 이어진다', () => {
  let s = initClockIn({ company: BAKERY, items: ITEMS, level: 'na', seed: 7 });
  assert.equal(s.phase, 'stamp');

  s = stepClockIn(s, { type: 'STAMP_CARD' });
  assert.equal(s.phase, 'items');
  assert.equal(s.stamped, true);
  assert.match(s.feedback.text, /출근 도장/); // 고정 시각은 뺌 (회사마다 출근 시각이 다름)

  for (const id of s.neededItemIds) {
    s = stepClockIn(s, { type: 'CHECK_ITEM', itemId: id });
  }
  s = stepClockIn(s, { type: 'ITEMS_DONE' });
  assert.equal(s.phase, 'greet');

  s = stepClockIn(s, { type: 'GREET', optionId: findCorrectGreet(s).id });
  assert.equal(s.done, true);

  const graded = fromClockIn(clockInSummary(s));
  assert.deepEqual(graded.errors, []);
  assert.equal(graded.help.hints, 0);
});

test('3. clockIn TAP_WRONG은 가·나 수준에서 allowed wrong_tap으로 기록된다', () => {
  let s = initClockIn({ company: BAKERY, items: ITEMS, level: 'ga', seed: 3 });
  s = stepClockIn(s, { type: 'TAP_WRONG' });
  s = stepClockIn(s, { type: 'TAP_WRONG' });
  const graded = fromClockIn(clockInSummary(s));
  assert.deepEqual(graded.errors, [{ grade: 'allowed', code: 'wrong_tap', n: 2 }]);
});

test('4. clockIn TAP_WRONG은 다 수준에서 오류가 아니다', () => {
  let s = initClockIn({ company: BAKERY, items: ITEMS, level: 'da', seed: 3 });
  s = stepClockIn(s, { type: 'TAP_WRONG' });
  const graded = fromClockIn(clockInSummary(s));
  assert.deepEqual(graded.errors, []);
});

test('5. clockIn 필요 없는 물건 선택 시 task wrong_item_check가 기록된다', () => {
  let s = initClockIn({
    company: BAKERY,
    items: ITEMS,
    packedItemIds: ['apron', 'cap', 'name-tag', 'gloves', 'game'],
    level: 'na',
    seed: 5,
  });
  s = stepClockIn(s, { type: 'STAMP_CARD' });
  s = stepClockIn(s, { type: 'CHECK_ITEM', itemId: 'game' });
  const graded = fromClockIn(clockInSummary(s));
  assert.deepEqual(graded.errors, [{ grade: 'task', code: 'wrong_item_check', n: 1 }]);
});

test('6. clockIn missingItem=true이면 회사 extraItems 중 하나가 가방에서 빠진다', () => {
  for (let seed = 1; seed <= 10; seed += 1) {
    const s = initClockIn({ company: BAKERY, items: ITEMS, level: 'ga', seed, missingItem: true });
    assert.ok(BAKERY.extraItems.includes(s.missingItemId));
    assert.ok(!s.bagItemIds.includes(s.missingItemId));
  }
});

test('7. clockIn 빠진 물건을 REPORT_MISSING으로 말씀드리면 오류 없이 다음 단계로 간다', () => {
  let s = initClockIn({ company: BAKERY, items: ITEMS, level: 'na', seed: 11, missingItem: true });
  s = stepClockIn(s, { type: 'STAMP_CARD' });
  for (const id of s.bagItemIds) {
    s = stepClockIn(s, { type: 'CHECK_ITEM', itemId: id });
  }
  s = stepClockIn(s, { type: 'ITEMS_DONE' });
  assert.equal(s.phase, 'items');
  assert.equal(s.awaitingMissingChoice, true);

  s = stepClockIn(s, { type: 'REPORT_MISSING' });
  assert.equal(s.phase, 'greet');
  assert.equal(s.reportedMissing, true);
  assert.deepEqual(fromClockIn(clockInSummary(s)).errors, []);
});

test('8. clockIn 빠진 물건을 IGNORE_MISSING하면 task missing_item_unreported가 기록된다', () => {
  let s = initClockIn({ company: BAKERY, items: ITEMS, level: 'ga', seed: 12, missingItem: true });
  s = stepClockIn(s, { type: 'STAMP_CARD' });
  for (const id of s.bagItemIds) {
    s = stepClockIn(s, { type: 'CHECK_ITEM', itemId: id });
  }
  s = stepClockIn(s, { type: 'IGNORE_MISSING' });
  assert.equal(s.phase, 'greet');
  assert.equal(s.reportedMissing, false);
  const graded = fromClockIn(clockInSummary(s));
  assert.deepEqual(graded.errors, [{ grade: 'task', code: 'missing_item_unreported', n: 1 }]);
});

test('9. clockIn 출근 인사 오답 후 정답을 골라도 task wrong_greeting이 남는다', () => {
  let s = initClockIn({ company: BAKERY, items: ITEMS, level: 'ga', seed: 13 });
  s = stepClockIn(s, { type: 'STAMP_CARD' });
  for (const id of s.neededItemIds) s = stepClockIn(s, { type: 'CHECK_ITEM', itemId: id });
  s = stepClockIn(s, { type: 'ITEMS_DONE' });

  s = stepClockIn(s, { type: 'GREET', optionId: findWrongGreet(s).id });
  assert.equal(s.done, false);
  assert.equal(s.phase, 'greet');

  s = stepClockIn(s, { type: 'GREET', optionId: findCorrectGreet(s).id });
  assert.equal(s.done, true);
  assert.deepEqual(fromClockIn(clockInSummary(s)).errors, [
    { grade: 'task', code: 'wrong_greeting', n: 1 },
  ]);
});

test('10. 다 수준 선택지 개수(인사 2개, 정리 3개)와 가 수준 정리 4개를 확인한다', () => {
  const inDa = initClockIn({ company: BAKERY, items: ITEMS, level: 'da', seed: 2 });
  const inGa = initClockIn({ company: BAKERY, items: ITEMS, level: 'ga', seed: 2 });
  const inNa = initClockIn({ company: BAKERY, items: ITEMS, level: 'na', seed: 2 });
  assert.equal(inDa.greetOptions.length, 2);
  assert.equal(inGa.greetOptions.length, 3);
  assert.equal(inNa.greetOptions.length, 3);

  const outDa = initClockOut({ company: BAKERY, level: 'da', seed: 2 });
  const outNa = initClockOut({ company: BAKERY, level: 'na', seed: 2 });
  const outGa = initClockOut({ company: BAKERY, level: 'ga', seed: 2 });
  assert.equal(outDa.greetOptions.length, 2);
  assert.equal(outDa.tidyOptions.length, 3);
  assert.equal(outNa.tidyOptions.length, 4); // 나 수준도 '정리 안 하고 가기' 보기 (선생님 결정 2026-12-06)
  assert.equal(outGa.tidyOptions.length, 4);
  // 무오류 학습(E7 Lv.1): 틀릴 보기 없이 정리 순서대로
  const outEl = initClockOut({ company: BAKERY, level: 'ga', seed: 2, errorless: true });
  assert.equal(outEl.tidyOptions.some((o) => o.distractor), false);
  assert.deepEqual(outEl.tidyOptions.map((o) => o.id), outEl.tidyOrder);
});

test('11. ASK_HINT 3번째 호출에서 revealed 증가와 revealTarget이 설정된다', () => {
  let s = initClockIn({ company: BAKERY, items: ITEMS, level: 'na', seed: 4 });
  s = stepClockIn(s, { type: 'ASK_HINT' });
  assert.equal(s.help.hints, 1);
  assert.equal(s.help.revealed, 0);
  assert.equal(s.revealTarget, null);

  s = stepClockIn(s, { type: 'ASK_HINT' });
  assert.equal(s.help.hints, 2);
  assert.equal(s.revealTarget, null);

  s = stepClockIn(s, { type: 'ASK_HINT' });
  assert.equal(s.help.hints, 3);
  assert.equal(s.help.revealed, 1);
  assert.equal(s.revealTarget, 'stamp-card');

  let out = initClockOut({ company: BAKERY, level: 'na', seed: 4 });
  out = stepClockOut(out, { type: 'ASK_HINT' });
  out = stepClockOut(out, { type: 'ASK_HINT' });
  out = stepClockOut(out, { type: 'ASK_HINT' });
  assert.equal(out.help.revealed, 1);
  assert.equal(out.revealTarget, TIDY_STEPS['sunshine-bakery'][0].id);
});

test('12. clockOut 정답 흐름이 tidy -> stamp -> greet -> done까지 이어진다', () => {
  let s = initClockOut({ company: BAKERY, level: 'na', seed: 8 });
  for (const step of TIDY_STEPS['sunshine-bakery']) {
    s = stepClockOut(s, { type: 'TIDY_STEP', stepId: step.id });
  }
  assert.equal(s.phase, 'stamp');

  s = stepClockOut(s, { type: 'STAMP_CARD' });
  assert.equal(s.phase, 'greet');
  assert.equal(s.stamped, true);

  s = stepClockOut(s, { type: 'GREET', optionId: findCorrectGreet(s).id });
  assert.equal(s.done, true);
  assert.deepEqual(fromClockOut(clockOutSummary(s)).errors, []);
});

test('13. clockOut 정리 순서를 틀리면 task wrong_tidy_order가 기록된다', () => {
  let s = initClockOut({ company: BAKERY, level: 'na', seed: 8 });
  const secondId = TIDY_STEPS['sunshine-bakery'][1].id;
  s = stepClockOut(s, { type: 'TIDY_STEP', stepId: secondId });
  assert.equal(s.phase, 'tidy');
  assert.deepEqual(fromClockOut(clockOutSummary(s)).errors, [
    { grade: 'task', code: 'wrong_tidy_order', n: 1 },
  ]);
});

test('14. clockOut 가 수준에서 방해 항목을 누르면 task skip_tidy가 기록된다', () => {
  let s = initClockOut({ company: BAKERY, level: 'ga', seed: 8 });
  const distractor = s.tidyOptions.find((o) => o.distractor);
  assert.ok(distractor);
  s = stepClockOut(s, { type: 'TIDY_STEP', stepId: distractor.id });
  assert.deepEqual(fromClockOut(clockOutSummary(s)).errors, [
    { grade: 'task', code: 'skip_tidy', n: 1 },
  ]);
});

test('15. clockOut 퇴근 도장 없이 LEAVE를 누르면 task missed_clock_out 후 stamp에 머문다', () => {
  let s = initClockOut({ company: BAKERY, level: 'na', seed: 8 });
  for (const step of TIDY_STEPS['sunshine-bakery']) {
    s = stepClockOut(s, { type: 'TIDY_STEP', stepId: step.id });
  }
  s = stepClockOut(s, { type: 'LEAVE' });
  assert.equal(s.phase, 'stamp');
  assert.match(s.feedback.text, /퇴근 도장을 찍어요/);
  assert.deepEqual(fromClockOut(clockOutSummary(s)).errors, [
    { grade: 'task', code: 'missed_clock_out', n: 1 },
  ]);
});

test('16. clockOut 퇴근 인사 오답은 task wrong_greeting으로 기록되고 다시 고르게 한다', () => {
  let s = initClockOut({ company: BAKERY, level: 'ga', seed: 10 });
  for (const step of TIDY_STEPS['sunshine-bakery']) {
    s = stepClockOut(s, { type: 'TIDY_STEP', stepId: step.id });
  }
  s = stepClockOut(s, { type: 'STAMP_CARD' });
  s = stepClockOut(s, { type: 'GREET', optionId: findWrongGreet(s).id });
  assert.equal(s.done, false);
  assert.equal(s.phase, 'greet');
  assert.deepEqual(fromClockOut(clockOutSummary(s)).errors, [
    { grade: 'task', code: 'wrong_greeting', n: 1 },
  ]);
});

test('17. 회사 4곳과 모르는 회사의 기본 정리 세트를 확인한다', () => {
  for (const id of ['sunshine-bakery', 'blue-library', 'byeolbit-cafe', 'green-logistics']) {
    assert.equal(TIDY_STEPS[id].length, 3);
  }
  const s = initClockOut({ company: { id: 'unknown-co', name: '새 회사' }, level: 'da', seed: 1 });
  assert.deepEqual(
    s.tidyOrder,
    TIDY_STEPS.default.map((step) => step.id),
  );
});

test('18. fromWork는 실수 1회를 allowed로, 2회 이상·시간초과·미완료를 task로 변환한다', () => {
  const once = fromWork({
    companyId: 'sunshine-bakery',
    kind: 'sort',
    completedRounds: 3,
    rounds: 3,
    correct: 9,
    wrongPlacements: 1,
    hintsUsed: 1,
    revealed: 0,
    timedOut: false,
    durationSec: 45,
  });
  assert.deepEqual(once, {
    errors: [{ grade: 'allowed', code: 'work_wrong_placement', n: 1 }],
    help: { hints: 1, revealed: 0, reasons: [] },
  });

  const many = fromWork({
    companyId: 'sunshine-bakery',
    kind: 'sort',
    completedRounds: 2,
    rounds: 3,
    correct: 5,
    wrongPlacements: 3,
    hintsUsed: 2,
    revealed: 1,
    timedOut: true,
    durationSec: 120,
  });
  assert.deepEqual(many, {
    errors: [
      { grade: 'task', code: 'work_wrong_placement', n: 3 },
      { grade: 'task', code: 'work_timeout', n: 1 },
      { grade: 'task', code: 'work_incomplete', n: 1 },
    ],
    help: { hints: 2, revealed: 1, reasons: [] },
  });
});
