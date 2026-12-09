import test from 'node:test';
import assert from 'node:assert/strict';
import { TASKS, createWorkTask, workReducer, workSummary } from '../../src/engine/workTasks.js';

// countPack 한 라운드를 주문대로 포장 완료하는 도우미
function solveCountPackRound(state) {
  let next = state;
  for (const [typeId, required] of Object.entries(next.target.order)) {
    const candidates = next.items.filter((it) => it.typeId === typeId);
    for (let i = 0; i < required; i += 1) {
      next = workReducer(next, { type: 'place', itemId: candidates[i].id, slotId: 'box' });
    }
  }
  return workReducer(next, { type: 'submitRound' });
}

test('sunshine-bakery(countPack): 주문 수량대로 담아 전 라운드 완수', () => {
  let state = createWorkTask('sunshine-bakery', { level: 'na', seed: 101 });
  assert.equal(state.kind, 'countPack');
  assert.equal(Object.keys(state.target.order).length, 2);

  let expectedTotal = 0;
  while (state.phase === 'working') {
    expectedTotal += Object.values(state.target.order).reduce((a, b) => a + b, 0);
    state = solveCountPackRound(state);
  }

  assert.equal(state.phase, 'done');
  const summary = workSummary(state);
  assert.deepEqual(summary, {
    companyId: 'sunshine-bakery',
    kind: 'countPack',
    completedRounds: 2,
    rounds: 2,
    correct: expectedTotal,
    wrongPlacements: 0,
    hintsUsed: 0,
    hintAsks: 0,
    revealed: 0,
    timedOut: false,
    durationSec: 0,
  });
});

test('blue-library(sortByLabel): 가 수준에서 번호만 보고 6권씩 분류 완수', () => {
  let state = createWorkTask('blue-library', { level: 'ga', seed: 202 });
  assert.equal(state.kind, 'sortByLabel');
  assert.equal(state.items.length, 6);
  assert.equal(state.slots.length, 3);
  assert.ok(state.slots.every((s) => s.color === null && s.matchBy === 'number'));

  while (state.phase === 'working') {
    const books = state.items;
    const shelves = state.slots;
    for (const book of books) {
      const shelf = shelves.find(
        (s) => book.label.number >= s.range[0] && book.label.number <= s.range[1],
      );
      state = workReducer(state, { type: 'place', itemId: book.id, slotId: shelf.id });
    }
  }

  assert.equal(state.phase, 'done');
  const summary = workSummary(state);
  assert.equal(summary.completedRounds, state.rounds);
  assert.equal(summary.correct, state.rounds * 6);
  assert.equal(summary.wrongPlacements, 0);
});

test('byeolbit-cafe(sequence): 음료 3잔 레시피 4단계 순서대로 완수', () => {
  let state = createWorkTask('byeolbit-cafe', { level: 'na', seed: 303 });
  assert.equal(state.kind, 'sequence');
  assert.equal(state.rounds, 3);
  assert.equal(state.target.steps.length, 4);

  while (state.phase === 'working') {
    const steps = [...state.target.steps];
    for (const stepId of steps) {
      state = workReducer(state, { type: 'pressStep', stepId });
    }
  }

  assert.equal(state.phase, 'done');
  const summary = workSummary(state);
  assert.equal(summary.completedRounds, 3);
  assert.equal(summary.correct, 12);
  assert.equal(summary.wrongPlacements, 0);
});

test('green-logistics(sortWithReject): 정상 상자는 지역으로, 찌그러진 상자는 확인 필요로 완수', () => {
  let state = createWorkTask('green-logistics', { level: 'ga', seed: 404 });
  assert.equal(state.kind, 'sortWithReject');
  assert.equal(state.items.length, 8);
  assert.equal(state.slots.length, 4);
  assert.equal(state.items.filter((b) => b.damaged).length, 2);

  while (state.phase === 'working') {
    const boxes = state.items;
    for (const box of boxes) {
      const slotId = box.damaged ? 'check' : box.region;
      state = workReducer(state, { type: 'place', itemId: box.id, slotId });
    }
  }

  assert.equal(state.phase, 'done');
  const summary = workSummary(state);
  assert.equal(summary.completedRounds, state.rounds);
  assert.equal(summary.correct, state.rounds * 8);
  assert.equal(summary.wrongPlacements, 0);
});

test('틀린 곳에 놓으면 거부하고 물건은 제자리에 유지하며 오류 기록', () => {
  const state = createWorkTask('blue-library', { level: 'na', seed: 505 });
  const book = state.items[0];
  const wrongShelf = state.slots.find((s) => s.id !== book.expectedSlotId);

  const next = workReducer(state, { type: 'place', itemId: book.id, slotId: wrongShelf.id });

  assert.equal(next.placed[book.id], undefined);
  assert.equal(next.errors.length, 1);
  assert.equal(next.errors[0].itemId, book.id);
  assert.equal(next.revealed, 0);
  // 원본 상태 불변성 확인
  assert.equal(state.errors.length, 0);
});

test('다 수준에서 틀리면 오류 기록과 함께 즉시 정답 칸 표시(revealed)', () => {
  const logi = createWorkTask('green-logistics', { level: 'da', seed: 606 });
  const damagedBox = logi.items.find((b) => b.damaged);

  const nextLogi = workReducer(logi, { type: 'place', itemId: damagedBox.id, slotId: 'normal' });
  assert.equal(nextLogi.placed[damagedBox.id], undefined);
  assert.equal(nextLogi.errors.length, 1);
  assert.equal(nextLogi.errors[0].code, 'MISSED_DAMAGED');
  assert.equal(nextLogi.revealed, 1);
  assert.deepEqual(nextLogi.activeHint, { itemId: damagedBox.id, slotId: 'check' });
  assert.equal(workSummary(nextLogi).revealed, 1);

  // sequence 다 수준에서도 틀린 재료 선택 시 다음 단계 표시
  const cafe = createWorkTask('byeolbit-cafe', { level: 'da', seed: 606 });
  assert.equal(cafe.activeHint.stepId, cafe.target.steps[0]);
  const wrongStep = cafe.items.find((it) => it.id !== cafe.target.nextStepId);
  const nextCafe = workReducer(cafe, { type: 'pressStep', stepId: wrongStep.id });
  assert.equal(nextCafe.errors.length, 1);
  assert.equal(nextCafe.revealed, 1);
  assert.equal(nextCafe.target.stepIndex, 0);
});

test('같은 시드는 동일 과제를 재현하고 다른 시드는 다른 배치를 생성', () => {
  for (const companyId of Object.keys(TASKS)) {
    const first = createWorkTask(companyId, { level: 'na', seed: 777 });
    const second = createWorkTask(companyId, { level: 'na', seed: 777 });
    assert.deepEqual(first, second);

    const snapshots = new Set(
      [1, 2, 3, 4, 5].map((seed) => {
        const s = createWorkTask(companyId, { level: 'na', seed });
        return JSON.stringify({ items: s.items, slots: s.slots, target: s.target });
      }),
    );
    assert.ok(snapshots.size > 1, `${companyId}는 시드에 따라 배치가 달라져야 함`);
  }
});

test('가/나 수준은 timeUp 또는 제한 시간 초과 tick 시 done과 timedOut 기록', () => {
  const ga = createWorkTask('blue-library', { level: 'ga', seed: 11 });
  const ticked = workReducer(ga, { type: 'tick', seconds: 15 });
  assert.equal(ticked.phase, 'working');

  const ended = workReducer(ticked, { type: 'timeUp' });
  assert.equal(ended.phase, 'done');
  assert.equal(workSummary(ended).timedOut, true);
  assert.equal(workSummary(ended).durationSec, 15);

  const na = createWorkTask('green-logistics', { level: 'na', seed: 22 });
  const expired = workReducer(na, { type: 'tick', seconds: na.timeLimitSec });
  assert.equal(expired.phase, 'done');
  assert.equal(workSummary(expired).timedOut, true);
  assert.equal(workSummary(expired).durationSec, na.timeLimitSec);
});

test('다 수준은 제한 시간이 없고 tick을 무시', () => {
  const da = createWorkTask('sunshine-bakery', { level: 'da', seed: 33 });
  assert.equal(da.timeLimitSec, null);

  const afterTick = workReducer(da, { type: 'tick', seconds: 999 });
  assert.strictEqual(afterTick, da);
  assert.equal(afterTick.phase, 'working');
  assert.equal(workSummary(afterTick).timedOut, false);
});

test('countPack: 수량 부족·초과 상태에서 submitRound 시 오류, 수정 후 제출하면 완수', () => {
  const init = createWorkTask('sunshine-bakery', { level: 'da', seed: 55, rounds: 1 });
  const [[typeId, required]] = Object.entries(init.target.order);

  // 1) 수량 부족 상태
  const under = workReducer(init, { type: 'submitRound' });
  assert.equal(under.phase, 'working');
  assert.equal(under.errors.at(-1).code, 'COUNT_UNDER');

  // 2) 수량 초과 상태 (주문량 + 1개)
  const breads = under.items.filter((it) => it.typeId === typeId);
  let overState = under;
  for (let i = 0; i < required + 1; i += 1) {
    overState = workReducer(overState, { type: 'place', itemId: breads[i].id, slotId: 'box' });
  }
  const overSubmitted = workReducer(overState, { type: 'submitRound' });
  assert.equal(overSubmitted.phase, 'working');
  assert.equal(overSubmitted.errors.at(-1).code, 'COUNT_OVER');

  // 3) 초과분 1개 빼고 다시 제출하면 완수
  const fixed = workReducer(overSubmitted, { type: 'remove', itemId: breads[required].id });
  const done = workReducer(fixed, { type: 'submitRound' });
  assert.equal(done.phase, 'done');
  assert.equal(workSummary(done).completedRounds, 1);
  assert.equal(workSummary(done).wrongPlacements, 2);
});

test('지원 수준별 구성 차이(칸 수·찌그러짐 수·레시피 카드·조작 방식) 확인', () => {
  const libDa = createWorkTask('blue-library', { level: 'da', seed: 1 });
  assert.equal(libDa.slots.length, 2);
  assert.equal(libDa.target.matchBy, 'color');
  assert.equal(libDa.inputMode, 'tapOnly');

  const cafeDa = createWorkTask('byeolbit-cafe', { level: 'da', seed: 1 });
  const cafeGa = createWorkTask('byeolbit-cafe', { level: 'ga', seed: 1 });
  assert.equal(cafeDa.target.alwaysShowHint, true);
  assert.equal(cafeDa.target.recipeCardOpen, true);
  assert.equal(cafeGa.target.recipeCardOpen, false);

  const logiDa = createWorkTask('green-logistics', { level: 'da', seed: 1 });
  const logiNa = createWorkTask('green-logistics', { level: 'na', seed: 1 });
  assert.equal(logiDa.slots.length, 2);
  assert.equal(logiDa.items.filter((b) => b.damaged).length, 1);
  assert.equal(logiNa.slots.length, 4);
  assert.equal(logiNa.items.filter((b) => b.damaged).length, 1);
});

test('힌트 허용 횟수 제한(가=0회, 나=1회)과 다음 라운드 갱신 확인', () => {
  const ga = createWorkTask('blue-library', { level: 'ga', seed: 88 });
  const gaHint = workReducer(ga, { type: 'hint' });
  assert.equal(gaHint.activeHint, ga.activeHint);
  assert.equal(gaHint.events.at(-1).type, 'hintLimit'); // 가: 힌트 없음 → 이유를 말함

  // 도움 사다리: 1칸 말로만 → 2칸 고를 책만 반짝 → 3칸 놓을 칸까지 (정답 칸만 횟수 제한)
  const na = createWorkTask('blue-library', { level: 'na', seed: 88, rounds: 2 });
  const r1 = workReducer(na, { type: 'hint' });
  assert.equal(r1.hintRung, 1);
  assert.equal(r1.activeHint, null);
  assert.equal(r1.hintsUsed, 0);
  const r2 = workReducer(r1, { type: 'hint' });
  assert.ok(r2.activeHint?.itemId);
  assert.equal(r2.activeHint?.slotId, undefined);
  const hinted1 = workReducer(r2, { type: 'hint' });
  assert.equal(hinted1.hintsUsed, 1);
  assert.ok(hinted1.activeHint?.slotId);
  assert.equal(hinted1.hintAsks, 2);
  const hinted2 = workReducer(hinted1, { type: 'hint' });
  assert.equal(hinted2.hintsUsed, 1);
  assert.equal(hinted2.events.at(-1).type, 'hintLimit');

  // 1라운드 완수 시 2라운드가 다른 시드로 자동 생성됨
  const round1Items = na.items;
  let progressed = na;
  for (const book of round1Items) {
    progressed = workReducer(progressed, {
      type: 'place',
      itemId: book.id,
      slotId: book.expectedSlotId,
    });
  }
  assert.equal(progressed.round, 2);
  assert.equal(progressed.phase, 'working');
  assert.deepEqual(progressed.placed, {});
  assert.notDeepEqual(progressed.items, round1Items);
});
