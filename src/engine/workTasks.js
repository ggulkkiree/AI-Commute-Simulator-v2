import { createRng, pick, shuffle, randInt, sample } from './random.js';
import { SLOW_FACTOR } from './sceneTimer.js';

/**
 * 학생 시간 여유(students[].timing)를 직무 제한 시간에 적용 (DESIGN.md 9장: '제한 없음'이 직무에 안 먹던 빈틈)
 * - 'unlimited': 제한 없음(null) — 남은 시간 막대도, 시간 끝 종료도 없음
 * - 'slow': 버스 장면과 같은 배수(SLOW_FACTOR 1.6)로 늘림
 * - 'normal'·모르는 값: 수준 기본값 그대로. 수준 자체가 제한 없음(null)이면 그대로 null
 */
export function timeLimitFor(baseSec, timing = 'normal') {
  if (baseSec == null || timing === 'unlimited') return null;
  return timing === 'slow' ? Math.round(baseSec * SLOW_FACTOR) : baseSec;
}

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
  // 3D 마을에서 더한 일터 (2026-12-22)
  'haessal-mart': Object.freeze({
    kind: 'sortByType',
    title: '마트 물건 진열',
    levels: Object.freeze({
      ga: Object.freeze({ rounds: 2, variety: 4, itemCount: 8, timeLimitSec: 50, inputMode: 'dragOrTap', maxHints: 0 }),
      na: Object.freeze({ rounds: 2, variety: 3, itemCount: 6, timeLimitSec: 60, inputMode: 'dragOrTap', maxHints: 1 }),
      da: Object.freeze({ rounds: 2, variety: 2, itemCount: 4, timeLimitSec: null, inputMode: 'tapOnly', maxHints: Infinity }),
    }),
  }),
  'pogeun-laundry': Object.freeze({
    kind: 'sortByType',
    title: '세탁물 정리',
    levels: Object.freeze({
      ga: Object.freeze({ rounds: 2, variety: 4, itemCount: 8, timeLimitSec: 50, inputMode: 'dragOrTap', maxHints: 0 }),
      na: Object.freeze({ rounds: 2, variety: 3, itemCount: 6, timeLimitSec: 60, inputMode: 'dragOrTap', maxHints: 1 }),
      da: Object.freeze({ rounds: 2, variety: 2, itemCount: 4, timeLimitSec: null, inputMode: 'tapOnly', maxHints: Infinity }),
    }),
  }),
  'banjjak-clean': Object.freeze({
    kind: 'sequence',
    title: '건물 청소',
    levels: Object.freeze({
      ga: Object.freeze({ rounds: 3, variety: 6, timeLimitSec: 45, inputMode: 'dragOrTap', maxHints: 0 }),
      na: Object.freeze({ rounds: 3, variety: 5, timeLimitSec: 60, inputMode: 'dragOrTap', maxHints: 1 }),
      da: Object.freeze({ rounds: 3, variety: 4, timeLimitSec: null, inputMode: 'tapOnly', maxHints: Infinity }),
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

// 청소 순서 (반짝 청소) — 음료 순서와 같은 방식, 재료 대신 할 일
const CLEAN_ACTIONS = Object.freeze({
  sign: { id: 'sign', label: '안내판 세우기', icon: '⚠️' },
  pick: { id: 'pick', label: '쓰레기 줍기', icon: '🗑️' },
  sweep: { id: 'sweep', label: '빗자루로 쓸기', icon: '🧹' },
  mop: { id: 'mop', label: '걸레로 닦기', icon: '🧽' },
  spray: { id: 'spray', label: '세제 뿌리기', icon: '🧴' },
  wipe: { id: 'wipe', label: '마른 수건으로 닦기', icon: '🧻' },
  rest: { id: 'rest', label: '의자에서 쉬기', icon: '🪑' },
});
const CLEAN_RECIPES = Object.freeze([
  { id: 'hallway', name: '복도 청소', steps: ['sign', 'pick', 'sweep', 'mop'] },
  { id: 'window', name: '유리창 청소', steps: ['sign', 'spray', 'mop', 'wipe'] },
  { id: 'lobby', name: '현관 청소', steps: ['pick', 'sweep', 'mop', 'wipe'] },
]);
const SEQUENCE_SETS = Object.freeze({
  'byeolbit-cafe': { parts: INGREDIENTS, recipes: RECIPES },
  'banjjak-clean': { parts: CLEAN_ACTIONS, recipes: CLEAN_RECIPES },
});

// 종류대로 정리 (마트 진열·세탁물): 칸마다 물건 이름 + 그림
const TYPE_SETS = Object.freeze({
  'haessal-mart': [
    { id: 'fruit', label: '과일', icon: '🍎', goods: [['사과', '🍎'], ['바나나', '🍌'], ['포도', '🍇'], ['귤', '🍊']] },
    { id: 'drink', label: '음료', icon: '🥤', goods: [['우유', '🥛'], ['주스', '🧃'], ['콜라', '🥤'], ['생수', '💧']] },
    { id: 'snack', label: '과자', icon: '🍪', goods: [['쿠키', '🍪'], ['사탕', '🍬'], ['초콜릿', '🍫'], ['팝콘', '🍿']] },
    { id: 'veggie', label: '채소', icon: '🥕', goods: [['당근', '🥕'], ['오이', '🥒'], ['감자', '🥔'], ['양파', '🧅']] },
  ],
  'pogeun-laundry': [
    { id: 'shirt', label: '윗옷', icon: '👕', goods: [['티셔츠', '👕'], ['셔츠', '👔'], ['블라우스', '👚']] },
    { id: 'pants', label: '바지', icon: '👖', goods: [['청바지', '👖'], ['반바지', '🩳']] },
    { id: 'socks', label: '양말', icon: '🧦', goods: [['긴 양말', '🧦'], ['짧은 양말', '🧦']] },
    { id: 'outer', label: '겉옷', icon: '🧥', goods: [['코트', '🧥'], ['가운', '🥼']] },
  ],
});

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
function buildSequenceRound(level, rng, round, companyId) {
  const { variety } = TASKS[companyId].levels[level];
  const { parts: INGREDIENTS, recipes: RECIPES } = SEQUENCE_SETS[companyId];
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
          { id: 'normal', label: '괜찮아요' },
          { id: 'check', label: '이상해요', isReject: true },
        ]
      : [
          ...REGIONS.map((r) => ({ id: r.id, label: r.label })),
          { id: 'check', label: '이상해요', isReject: true },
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

// 5) sortByType 라운드 생성 (마트 진열·세탁물 정리): 종류가 같은 칸에
function buildSortByTypeRound(level, rng, round, companyId) {
  const { variety, itemCount } = TASKS[companyId].levels[level];
  const types = sample(rng, TYPE_SETS[companyId], variety);
  const raw = [];
  for (let i = 0; i < itemCount; i += 1) {
    const type = types[i % types.length]; // 칸마다 고르게
    const [name, icon] = pick(rng, type.goods);
    raw.push({ name, icon, expectedSlotId: type.id });
  }
  return {
    items: shuffle(rng, raw).map((x, idx) => ({ id: `goods-r${round}-${idx}`, ...x })),
    slots: types.map((t) => ({ id: t.id, label: t.label, icon: t.icon })),
    target: { total: itemCount },
    activeHint: null,
  };
}

function buildRound(companyId, level, seed, round) {
  const rng = createRng(deriveRoundSeed(seed, round));
  const { kind } = TASKS[companyId];

  if (kind === 'countPack') return buildCountPackRound(level, rng, round);
  if (kind === 'sortByLabel') return buildSortByLabelRound(level, rng, round);
  if (kind === 'sequence') return buildSequenceRound(level, rng, round, companyId);
  if (kind === 'sortByType') return buildSortByTypeRound(level, rng, round, companyId);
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

  const { level = 'na', seed = 1, rounds, autoAdvance = true, timing = 'normal' } = options;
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
    timeLimitSec: timeLimitFor(levelCfg.timeLimitSec, timing),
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
        : state.kind === 'sortByType'
          ? 'WRONG_TYPE'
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

// 힌트 — 도움 사다리 (선생님 QA 2026-12-09: 정답부터 알려 주지 않기)
//   같은 할 일에서 누를 때마다 1칸 볼 곳(말로만) → 2칸 구체적으로(고를 것만 반짝) → 3칸 정답(놓을 곳까지 반짝)
//   빵 담기는 2칸 = 주문서에서 볼 줄(look), 3칸 = 담을 빵. 다 담았으면 2칸부터 '다 담았어요'
//   할 일이 바뀌면(맞게 놓음·다음 라운드) 다시 1칸부터. 힌트 횟수 제한(maxHints)은 3칸(정답)에만 씀
//   1·2칸은 hintAsks로 따로 세어 채점의 도움 횟수에 넣음. 가 수준(maxHints 0)은 힌트 없음
function handleHint(state) {
  if (state.phase !== 'working') return state;
  const limitHit = (s, hint = null) => ({ ...s, events: [...s.events, { type: 'hintLimit', hint }] });
  if (state.maxHints === 0) return limitHit(state);

  const hint = currentHint(state);
  const key = JSON.stringify(hint);
  const rung = key === state.hintKey ? Math.min((state.hintRung ?? 0) + 1, 3) : 1;
  // 2칸에서 보여 줄 것: 정답이 아니라 볼 곳
  const clue = state.kind === 'sequence' ? { slotId: hint?.slotId }
    : state.kind === 'countPack' ? (hint?.typeId ? { typeId: hint.typeId, required: hint.required, actual: hint.actual, look: true } : hint)
      : hint ? { itemId: hint.itemId } : null;
  if (rung === 3 && state.hintsUsed >= state.maxHints) return { ...limitHit(state, hint), activeHint: state.target?.alwaysShowHint ? hint : clue }; // 정답 힌트를 다 썼으면 2칸을 다시 (도움으로 또 세지 않음)
  const partial = rung === 1 ? null : rung === 2 ? clue : hint;
  return {
    ...state,
    hintKey: key,
    hintRung: rung,
    hintsUsed: rung === 3 ? state.hintsUsed + 1 : state.hintsUsed,
    hintAsks: rung < 3 ? (state.hintAsks ?? 0) + 1 : (state.hintAsks ?? 0),
    activeHint: state.target?.alwaysShowHint ? hint : partial, // 다 수준 음료 순서는 늘 보이는 단서를 끄지 않음
    events: [...state.events, { type: 'hint', rung, hint }],
  };
}

function currentHint(state) {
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

  return hint;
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
    hintAsks: state.hintAsks ?? 0, // 도움 사다리 1·2칸(볼 곳·구체적으로)
    revealed: state.revealed,
    timedOut: state.timedOut,
    durationSec: state.elapsedSec,
  };
}
