### src/engine/workTasks.js
```js
import { createRng, pick, shuffle, randInt, sample } from './random.js';

// 회사별 근무 과제 정의 및 지원 수준(가/나/다) 설정
export const TASKS = Object.freeze({
  'sunshine-bakery': Object.freeze({
    kind: 'countPack',
    title: '빵 주문 포장',
    levels: Object.freeze({
      ga: Object.freeze({ rounds: 3, variety: 3, timeLimitSec: 50, inputMode: 'dragOrTap', maxHints: 0 }),
      na: Object.freeze({ rounds: 2, variety: 2, timeLimitSec: 60, inputMode: 'dragOrTap', maxHints: 1 }),
      da: Object.freeze({ rounds: 2, variety: 1, timeLimitSec: null, inputMode: 'tapOnly', maxHints: Infinity }),
    }),
  }),
  'blue-library': Object.freeze({
    kind: 'sortByLabel',
    title: '도서 분류 정리',
    levels: Object.freeze({
      ga: Object.freeze({ rounds: 2, variety: 3, timeLimitSec: 50, inputMode: 'dragOrTap', maxHints: 0 }),
      na: Object.freeze({ rounds: 2, variety: 3, timeLimitSec: 60, inputMode: 'dragOrTap', maxHints: 1 }),
      da: Object.freeze({ rounds: 2, variety: 2, timeLimitSec: null, inputMode: 'tapOnly', maxHints: Infinity }),
    }),
  }),
  'byeolbit-cafe': Object.freeze({
    kind: 'sequence',
    title: '음료 레시피 만들기',
    levels: Object.freeze({
      ga: Object.freeze({ rounds: 3, variety: 6, timeLimitSec: 45, inputMode: 'dragOrTap', maxHints: 0 }),
      na: Object.freeze({ rounds: 3, variety: 5, timeLimitSec: 60, inputMode: 'dragOrTap', maxHints: 1 }),
      da: Object.freeze({ rounds: 3, variety: 4, timeLimitSec: null, inputMode: 'tapOnly', maxHints: Infinity }),
    }),
  }),
  'green-logistics': Object.freeze({
    kind: 'sortWithReject',
    title: '배송 상자 분류',
    levels: Object.freeze({
      ga: Object.freeze({ rounds: 2, variety: 4, damagedCount: 2, timeLimitSec: 50, inputMode: 'dragOrTap', maxHints: 0 }),
      na: Object.freeze({ rounds: 2, variety: 4, damagedCount: 1, timeLimitSec: 60, inputMode: 'dragOrTap', maxHints: 1 }),
      da: Object.freeze({ rounds: 2, variety: 2, damagedCount: 1, timeLimitSec: null, inputMode: 'tapOnly', maxHints: Infinity }),
    }),
  }),
});

const BREAD_TYPES = Object.freeze([
  { typeId: 'white-bread', label: '식빵' },
  { typeId: 'croissant', label: '크루아상' },
  { typeId: 'bagel', label: '베이글' },
  { typeId: 'muffin', label: '머핀' },
  { typeId: 'scone', label: '스콘' },
]);

const SHELF_CATALOG = Object.freeze([
  { key: '100', color: 'red', colorLabel: '빨강', range: [100, 199] },
  { key: '200', color: 'blue', colorLabel: '파랑', range: [200, 299] },
  { key: '300', color: 'green', colorLabel: '초록', range: [300, 399] },
]);

const INGREDIENTS = Object.freeze({
  cup: { id: 'cup', label: '컵' },
  ice: { id: 'ice', label: '얼음' },
  coffee: { id: 'coffee', label: '커피' },
  water: { id: 'water', label: '물' },
  milk: { id: 'milk', label: '우유' },
  soyMilk: { id: 'soyMilk', label: '두유' },
  syrup: { id: 'syrup', label: '시럽' },
});

const RECIPES = Object.freeze([
  { id: 'iced-americano', name: '아이스 아메리카노', steps: ['cup', 'ice', 'coffee', 'water'] },
  { id: 'iced-latte', name: '아이스 카페라떼', steps: ['cup', 'ice', 'coffee', 'milk'] },
  { id: 'iced-soy-latte', name: '아이스 두유라떼', steps: ['cup', 'ice', 'coffee', 'soyMilk'] },
]);

const REGIONS = Object.freeze([
  { id: 'sunshine', label: '햇살' },
  { id: 'byeolbit', label: '별빛' },
  { id: 'jungang', label: '중앙' },
]);

// 시드와 라운드 번호로 매 라운드 고유한 결정적 시드 계산
function deriveRoundSeed(seed, round) {
  if (typeof seed === 'number' && Number.isFinite(seed)) {
    return (Math.imul(seed | 0, 2654435761) ^ Math.imul(round | 0, 1013904223)) >>> 0;
  }
  const text = `${String(seed)}:${round}`;
  let h = 2166136261;
  for (let i = 0; i < text.length; i += 1) {
    h ^= text.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

// 1) countPack 라운드 생성
function buildCountPackRound(level, rng, round) {
  const { variety } = TASKS['sunshine-bakery'].levels[level];
  const chosen = sample(rng, BREAD_TYPES, variety);
  const order = {};
  const rawItems = [];

  for (const bread of chosen) {
    const qty = 1 + randInt(rng, 3); // 1~3개
    order[bread.typeId] = qty;
    // 수량 초과 실수도 가능하도록 여유분 2개 포함
    const trayCount = qty + 2;
    for (let i = 0; i < trayCount; i += 1) {
      rawItems.push({ typeId: bread.typeId, label: bread.label });
    }
  }

  // 나/가 수준에는 주문에 없는 빵 1개 섞기
  if (level !== 'da') {
    const extras = BREAD_TYPES.filter((b) => !(b.typeId in order));
    if (extras.length > 0) {
      const decoy = pick(rng, extras);
      rawItems.push({ typeId: decoy.typeId, label: decoy.label });
    }
  }

  const items = shuffle(rng, rawItems).map((item, idx) => ({
    id: `bread-r${round}-${idx}`,
    ...item,
  }));

  return {
    items,
    slots: [{ id: 'box', label: '포장 상자' }],
    target: {
      order,
      cards: chosen.map((b) => ({ typeId: b.typeId, label: b.label, count: order[b.typeId] })),
    },
    activeHint: null,
  };
}

// 2) sortByLabel 라운드 생성
function buildSortByLabelRound(level, rng, round) {
  const shelfCount = level === 'da' ? 2 : 3;
  const chosenShelves = shuffle(rng, sample(rng, SHELF_CATALOG, shelfCount));
  const matchBy = level === 'da' ? 'color' : level === 'na' ? 'colorAndNumber' : 'number';

  const slots = chosenShelves.map((s) => ({
    id: `shelf-${s.key}`,
    color: level === 'ga' ? null : s.color,
    range: level === 'da' ? null : [...s.range],
    matchBy,
    label:
      level === 'da'
        ? `${s.colorLabel} 칸`
        : level === 'na'
          ? `${s.colorLabel} ${s.range[0]}~${s.range[1]}`
          : `${s.range[0]}~${s.range[1]}`,
  }));

  const perShelf = 6 / shelfCount; // 책은 항상 6권
  const colors = SHELF_CATALOG.map((s) => s.color);
  const rawBooks = [];

  for (const s of chosenShelves) {
    for (let i = 0; i < perShelf; i += 1) {
      const number = s.range[0] + randInt(rng, s.range[1] - s.range[0] + 1);
      // 가 수준은 색을 무작위로 넣어 번호만 보고 분류하도록 구성
      const color = level === 'ga' ? pick(rng, colors) : s.color;
      rawBooks.push({
        label: { color, number },
        expectedSlotId: `shelf-${s.key}`,
      });
    }
  }

  const items = shuffle(rng, rawBooks).map((book, idx) => ({
    id: `book-r${round}-${idx}`,
    ...book,
  }));

  return {
    items,
    slots,
    target: { matchBy, totalBooks: items.length },
    activeHint: null,
  };
}

// 3) sequence 라운드 생성
function buildSequenceRound(level, rng, round) {
  const { variety } = TASKS['byeolbit-cafe'].levels[level];
  const pool = level === 'da' ? RECIPES.slice(0, 2) : RECIPES;
  const recipe = pick(rng, pool);
  const requiredSet = new Set(recipe.steps);
  const extras = Object.keys(INGREDIENTS).filter((id) => !requiredSet.has(id));
  const distractors = sample(rng, extras, Math.max(0, variety - recipe.steps.length));
  const buttonIds = shuffle(rng, [...recipe.steps, ...distractors]);

  const items = buttonIds.map((id) => ({ ...INGREDIENTS[id] }));
  const slots = recipe.steps.map((_, idx) => ({
    id: `step-${idx}`,
    index: idx,
    label: `${idx + 1}단계`,
  }));

  const target = {
    drinkId: recipe.id,
    drinkName: recipe.name,
    steps: [...recipe.steps],
    stepIndex: 0,
    nextStepId: recipe.steps[0],
    recipeCardOpen: level !== 'ga',
    alwaysShowHint: level === 'da',
  };

  return {
    items,
    slots,
    target,
    activeHint: level === 'da' ? { stepId: recipe.steps[0], slotId: 'step-0' } : null,
  };
}

// 4) sortWithReject 라운드 생성
function buildSortWithRejectRound(level, rng, round) {
  const { damagedCount } = TASKS['green-logistics'].levels[level];
  const totalBoxes = 8;
  const normalCount = totalBoxes - damagedCount;

  const slots =
    level === 'da'
      ? [
          { id: 'normal', label: '정상' },
          { id: 'check', label: '확인 필요', isReject: true },
        ]
      : [
          ...REGIONS.map((r) => ({ id: r.id, label: r.label })),
          { id: 'check', label: '확인 필요', isReject: true },
        ];

  const rawBoxes = [];
  for (let i = 0; i < normalCount; i += 1) {
    // 지역 스티커가 고르게 섞이도록 배정
    const region = i < REGIONS.length * 2 ? REGIONS[i % REGIONS.length] : pick(rng, REGIONS);
    rawBoxes.push({
      region: region.id,
      regionLabel: region.label,
      damaged: false,
      expectedSlotId: level === 'da' ? 'normal' : region.id,
    });
  }

  for (let i = 0; i < damagedCount; i += 1) {
    const region = pick(rng, REGIONS);
    rawBoxes.push({
      region: region.id,
      regionLabel: region.label,
      damaged: true,
      expectedSlotId: 'check',
    });
  }

  const items = shuffle(rng, rawBoxes).map((box, idx) => ({
    id: `box-r${round}-${idx}`,
    ...box,
  }));

  return {
    items,
    slots,
    target: { totalBoxes, damagedCount },
    activeHint: null,
  };
}

function buildRound(companyId, level, seed, round) {
  const rng = createRng(deriveRoundSeed(seed, round));
  const { kind } = TASKS[companyId];

  if (kind === 'countPack') return buildCountPackRound(level, rng, round);
  if (kind === 'sortByLabel') return buildSortByLabelRound(level, rng, round);
  if (kind === 'sequence') return buildSequenceRound(level, rng, round);
  return buildSortWithRejectRound(level, rng, round);
}

function matchesShelf(book, slot) {
  if (slot.matchBy === 'color') return book.label.color === slot.color;
  if (slot.matchBy === 'number') {
    return book.label.number >= slot.range[0] && book.label.number <= slot.range[1];
  }
  return (
    book.label.color === slot.color &&
    book.label.number >= slot.range[0] &&
    book.label.number <= slot.range[1]
  );
}

function countPackedByType(state) {
  const counts = {};
  for (const item of state.items) {
    if (state.placed[item.id] === 'box') {
      counts[item.typeId] = (counts[item.typeId] ?? 0) + 1;
    }
  }
  return counts;
}

function recordFailure(state, code, itemId, revealHint) {
  const errors = [...state.errors, { code, itemId }];
  const events = [...state.events, { type: 'error', code, itemId }];

  if (state.level === 'da') {
    return {
      ...state,
      errors,
      revealed: state.revealed + 1,
      activeHint: revealHint ?? state.activeHint,
      events: revealHint ? [...events, { type: 'reveal', ...revealHint }] : events,
    };
  }
  return { ...state, errors, events };
}

function completeRound(state, updates) {
  const completedRounds = state.completedRounds + 1;
  const events = [...(updates.events ?? state.events), { type: 'roundDone', round: state.round }];

  if (completedRounds >= state.rounds) {
    return {
      ...state,
      ...updates,
      completedRounds,
      phase: 'done',
      activeHint: null,
      events: [...events, { type: 'done' }],
    };
  }

  if (!state.autoAdvance) {
    return {
      ...state,
      ...updates,
      completedRounds,
      phase: 'roundDone',
      activeHint: null,
      events,
    };
  }

  const nextRound = state.round + 1;
  const nextData = buildRound(state.companyId, state.level, state.seed, nextRound);
  return {
    ...state,
    ...updates,
    ...nextData,
    round: nextRound,
    completedRounds,
    placed: {},
    phase: 'working',
    events,
  };
}

// 초기 근무 과제 상태 생성
export function createWorkTask(companyId, options = {}) {
  const taskDef = TASKS[companyId];
  if (!taskDef) throw new Error(`알 수 없는 회사입니다: ${companyId}`);

  const { level = 'na', seed = 1, rounds, autoAdvance = true } = options;
  const levelCfg = taskDef.levels[level];
  if (!levelCfg) throw new Error(`알 수 없는 지원 수준입니다: ${level}`);

  const totalRounds = rounds ?? levelCfg.rounds;
  if (!Number.isInteger(totalRounds) || totalRounds < 1) {
    throw new Error(`라운드 수는 1 이상의 정수여야 합니다: ${totalRounds}`);
  }

  const roundData = buildRound(companyId, level, seed, 1);

  return {
    kind: taskDef.kind,
    companyId,
    level,
    seed,
    round: 1,
    rounds: totalRounds,
    completedRounds: 0,
    items: roundData.items,
    slots: roundData.slots,
    target: roundData.target,
    placed: {},
    events: [],
    phase: 'working',
    hintsUsed: 0,
    errors: [],
    correct: 0,
    revealed: 0,
    timedOut: false,
    elapsedSec: 0,
    timeLimitSec: levelCfg.timeLimitSec,
    inputMode: levelCfg.inputMode,
    maxHints: levelCfg.maxHints,
    activeHint: roundData.activeHint,
    autoAdvance,
  };
}

function handlePlace(state, { itemId, slotId }) {
  if (state.phase !== 'working' || state.kind === 'sequence') return state;

  const item = state.items.find((it) => it.id === itemId);
  if (!item || state.placed[itemId] !== undefined) return state;

  const slot = state.slots.find((s) => s.id === slotId);
  if (!slot) {
    const revealSlotId = state.kind === 'countPack' ? 'box' : item.expectedSlotId;
    return recordFailure(state, 'WRONG_SLOT', itemId, { itemId, slotId: revealSlotId });
  }

  if (state.kind === 'countPack') {
    if (!(item.typeId in state.target.order)) {
      return recordFailure(state, 'UNORDERED_ITEM', itemId, null);
    }
    return {
      ...state,
      placed: { ...state.placed, [itemId]: slotId },
      events: [...state.events, { type: 'place', itemId, slotId, ok: true }],
    };
  }

  const isCorrect =
    state.kind === 'sortByLabel' ? matchesShelf(item, slot) : slot.id === item.expectedSlotId;

  if (!isCorrect) {
    const code =
      state.kind === 'sortByLabel'
        ? 'WRONG_SHELF'
        : item.damaged
          ? 'MISSED_DAMAGED'
          : 'WRONG_BASKET';
    return recordFailure(state, code, itemId, { itemId, slotId: item.expectedSlotId });
  }

  const placed = { ...state.placed, [itemId]: slotId };
  const correct = state.correct + 1;
  const events = [...state.events, { type: 'place', itemId, slotId, ok: true }];
  const activeHint = state.activeHint?.itemId === itemId ? null : state.activeHint;

  if (Object.keys(placed).length === state.items.length) {
    return completeRound(state, { placed, correct, events, activeHint: null });
  }
  return { ...state, placed, correct, events, activeHint };
}

function handleRemove(state, { itemId }) {
  if (state.phase !== 'working' || state.kind !== 'countPack') return state;
  if (state.placed[itemId] === undefined) return state;

  const placed = { ...state.placed };
  delete placed[itemId];
  return {
    ...state,
    placed,
    events: [...state.events, { type: 'remove', itemId }],
  };
}

function handlePressStep(state, { stepId }) {
  if (state.phase !== 'working' || state.kind !== 'sequence') return state;

  const { steps, stepIndex } = state.target;
  const expected = steps[stepIndex];

  if (stepId !== expected) {
    return recordFailure(state, 'WRONG_STEP', stepId, {
      stepId: expected,
      slotId: `step-${stepIndex}`,
    });
  }

  const nextIndex = stepIndex + 1;
  const placed = { ...state.placed, [`step-${stepIndex}`]: stepId };
  const correct = state.correct + 1;
  const events = [...state.events, { type: 'pressStep', stepId, ok: true }];

  if (nextIndex >= steps.length) {
    return completeRound(state, {
      placed,
      correct,
      events,
      target: { ...state.target, stepIndex: nextIndex, nextStepId: null },
    });
  }

  const nextStepId = steps[nextIndex];
  return {
    ...state,
    placed,
    correct,
    events,
    target: { ...state.target, stepIndex: nextIndex, nextStepId },
    activeHint: state.target.alwaysShowHint
      ? { stepId: nextStepId, slotId: `step-${nextIndex}` }
      : null,
  };
}

function handleSubmitRound(state) {
  if (state.phase !== 'working' || state.kind !== 'countPack') return state;

  const counts = countPackedByType(state);
  const newErrors = [];

  for (const [typeId, required] of Object.entries(state.target.order)) {
    const actual = counts[typeId] ?? 0;
    if (actual < required) newErrors.push({ code: 'COUNT_UNDER', itemId: typeId });
    else if (actual > required) newErrors.push({ code: 'COUNT_OVER', itemId: typeId });
  }

  if (newErrors.length > 0) {
    const errors = [...state.errors, ...newErrors];
    const events = [...state.events, { type: 'submitRound', ok: false, errors: newErrors }];
    if (state.level === 'da') {
      const first = newErrors[0];
      const activeHint = {
        typeId: first.itemId,
        required: state.target.order[first.itemId],
        actual: counts[first.itemId] ?? 0,
        slotId: 'box',
      };
      return {
        ...state,
        errors,
        revealed: state.revealed + 1,
        activeHint,
        events: [...events, { type: 'reveal', ...activeHint }],
      };
    }
    return { ...state, errors, events };
  }

  const roundCorrect = Object.values(state.target.order).reduce((acc, n) => acc + n, 0);
  return completeRound(state, {
    correct: state.correct + roundCorrect,
    events: [...state.events, { type: 'submitRound', ok: true }],
  });
}

function handleHint(state) {
  if (state.phase !== 'working' || state.hintsUsed >= state.maxHints) return state;

  let hint = null;
  if (state.kind === 'sequence') {
    hint = { stepId: state.target.nextStepId, slotId: `step-${state.target.stepIndex}` };
  } else if (state.kind === 'countPack') {
    const counts = countPackedByType(state);
    const mismatch = Object.entries(state.target.order).find(
      ([typeId, req]) => (counts[typeId] ?? 0) !== req,
    );
    hint = mismatch
      ? { typeId: mismatch[0], required: mismatch[1], actual: counts[mismatch[0]] ?? 0, slotId: 'box' }
      : { action: 'submitRound', slotId: 'box' };
  } else {
    const nextItem = state.items.find((it) => state.placed[it.id] === undefined);
    if (nextItem) hint = { itemId: nextItem.id, slotId: nextItem.expectedSlotId };
  }

  return {
    ...state,
    hintsUsed: state.hintsUsed + 1,
    activeHint: hint,
    events: [...state.events, { type: 'hint', hint }],
  };
}

function handleTick(state, { seconds }) {
  // 다 수준(제한 시간 없음)은 시간 경과 무시
  if (state.phase !== 'working' || state.timeLimitSec === null) return state;
  if (typeof seconds !== 'number' || !Number.isFinite(seconds) || seconds <= 0) return state;

  const elapsedSec = state.elapsedSec + seconds;
  if (elapsedSec >= state.timeLimitSec) {
    return {
      ...state,
      elapsedSec: state.timeLimitSec,
      phase: 'done',
      timedOut: true,
      activeHint: null,
      events: [...state.events, { type: 'timeUp' }],
    };
  }
  return { ...state, elapsedSec };
}

function handleTimeUp(state) {
  if (state.phase === 'done' || state.timeLimitSec === null) return state;
  return {
    ...state,
    phase: 'done',
    timedOut: true,
    activeHint: null,
    events: [...state.events, { type: 'timeUp' }],
  };
}

function handleNextRound(state) {
  if (state.phase !== 'roundDone') return state;
  const nextRound = state.round + 1;
  const nextData = buildRound(state.companyId, state.level, state.seed, nextRound);
  return {
    ...state,
    ...nextData,
    round: nextRound,
    placed: {},
    phase: 'working',
  };
}

// 순수 상태 전이 리듀서
export function workReducer(state, action) {
  if (!action || typeof action.type !== 'string') return state;

  switch (action.type) {
    case 'place':
      return handlePlace(state, action);
    case 'remove':
      return handleRemove(state, action);
    case 'pressStep':
      return handlePressStep(state, action);
    case 'submitRound':
      return handleSubmitRound(state);
    case 'hint':
      return handleHint(state);
    case 'tick':
      return handleTick(state, action);
    case 'timeUp':
      return handleTimeUp(state);
    case 'nextRound':
      return handleNextRound(state);
    default:
      return state;
  }
}

// 채점 어댑터용 결과 요약
export function workSummary(state) {
  return {
    companyId: state.companyId,
    kind: state.kind,
    completedRounds: state.completedRounds,
    rounds: state.rounds,
    correct: state.correct,
    wrongPlacements: state.errors.length,
    hintsUsed: state.hintsUsed,
    revealed: state.revealed,
    timedOut: state.timedOut,
    durationSec: state.elapsedSec,
  };
}
```

### tests/engine/workTasks.test.js
```js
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
  assert.strictEqual(workReducer(ga, { type: 'hint' }), ga);

  const na = createWorkTask('blue-library', { level: 'na', seed: 88, rounds: 2 });
  const hinted1 = workReducer(na, { type: 'hint' });
  assert.equal(hinted1.hintsUsed, 1);
  assert.ok(hinted1.activeHint?.slotId);
  const hinted2 = workReducer(hinted1, { type: 'hint' });
  assert.strictEqual(hinted2, hinted1);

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
```

### 설계 의도
- 가변 RNG 클로저를 상태에 두지 않고 `seed + round`를 정수 시드로 파생해 매 라운드 생성하므로, 리듀서가 완전한 순수·불변 함수로 동작하며 시드 재현성과 라운드 다양성을 동시에 보장합니다.
- `countPack`은 상자에 여유 수량을 담을 수 있게 두어 `submitRound` 시 부족(`COUNT_UNDER`)·초과(`COUNT_OVER`)를 판정하고, `remove` 액션으로 초과분을 꺼내 재도전할 수 있게 했습니다.
- `da` 수준은 제한 시간 `null`(tick 무시), `tapOnly`, 적은 선택지, 오류 시 즉시 `revealed` + `activeHint` 표출로 집중 지원을 엔진 수준에서 일관되게 강제합니다.
- 기본값 `autoAdvance: true`로 액션 흐름만으로 마지막 라운드까지 자연스럽게 완수되며, UI 전환 연출이 필요할 때는 `autoAdvance: false`와 `roundDone` → `nextRound` 전이를 선택할 수 있습니다.
- `workSummary`는 4종 과제 모두 동일한 스키마(완수 라운드, 정답 수, 오배치 수, 힌트/즉시공개 수, 시간초과 여부)를 반환해 E7과 오픈월드 채점 어댑터에서 그대로 재사용할 수 있습니다.
