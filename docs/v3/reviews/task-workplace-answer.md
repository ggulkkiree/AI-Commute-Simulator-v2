E7 '출근해서 일하기'의 `clockIn`·`clockOut` 순수 상태 엔진(`init*`, `step*`, `*Summary`)과 세 장면의 채점 어댑터(`fromClockIn`, `fromWork`, `fromClockOut`) 및 단위 테스트입니다.

- 상태 전이는 `stepClockIn(state, action)` / `stepClockOut(state, action)`으로 통일했고, 모든 난수는 `./random.js`만 사용해 같은 `seed`에서 완전히 동일한 상태를 만듭니다.
- `ASK_HINT`는 호출마다 `help.hints`를 늘리고 3번째부터 `help.revealed` 증가와 함께 현재 단계 정답 id를 `state.revealTarget`에 설정합니다.

### src/engine/workplace.js
```js
import { createRng, pick, shuffle, sample } from './random.js';

export const TIDY_STEPS = {
  'sunshine-bakery': [
    { id: 'wash-tools', label: '도구 씻기' },
    { id: 'remove-apron', label: '앞치마 벗기' },
    { id: 'wipe-desk', label: '자리 닦기' },
  ],
  'blue-library': [
    { id: 'return-cart', label: '북카트 제자리에 두기' },
    { id: 'sort-books', label: '책상 위 책 정리하기' },
    { id: 'tidy-seat', label: '의자 넣고 자리 정돈하기' },
  ],
  'byeolbit-cafe': [
    { id: 'wash-cups', label: '컵과 도구 씻기' },
    { id: 'wipe-counter', label: '작업대 닦기' },
    { id: 'remove-apron', label: '앞치마 벗어 걸기' },
  ],
  'green-logistics': [
    { id: 'stack-boxes', label: '남은 상자 정리하기' },
    { id: 'store-scanner', label: '장비 제자리에 두기' },
    { id: 'remove-gloves', label: '작업 장갑 벗기' },
  ],
  default: [
    { id: 'put-away-tools', label: '사용한 도구 정리하기' },
    { id: 'clean-seat', label: '내 자리 깨끗이 닦기' },
    { id: 'check-belongings', label: '개인 물건 챙기기' },
  ],
};

const TIDY_DISTRACTOR = {
  id: 'skip-tidy',
  label: '정리하지 않고 그냥 집에 가기',
  distractor: true,
};

const CLOCK_IN_GREET_CORRECT = {
  id: 'in-polite',
  text: '안녕하세요, 오늘도 잘 부탁드립니다.',
  correct: true,
};
const CLOCK_IN_GREET_WRONGS = [
  { id: 'in-leave', text: '수고하셨습니다, 먼저 가보겠습니다.', correct: false },
  { id: 'in-casual', text: '안녕~ 나 왔어!', correct: false },
  { id: 'in-ignore', text: '(인사하지 않고 바로 일하기)', correct: false },
];

const CLOCK_OUT_GREET_CORRECT = {
  id: 'out-polite',
  text: '수고하셨습니다. 내일 뵙겠습니다.',
  correct: true,
};
const CLOCK_OUT_GREET_WRONGS = [
  { id: 'out-morning', text: '안녕하세요, 오늘도 잘 부탁드립니다.', correct: false },
  { id: 'out-casual', text: '나 먼저 갈게~ 잘 있어!', correct: false },
  { id: 'out-silent', text: '(인사하지 않고 그냥 나가기)', correct: false },
];

const unique = (list) => [...new Set(list)];

const itemName = (items, id) => items.find((it) => it.id === id)?.name ?? id;

const buildGreetOptions = (rng, level, correct, wrongs) => {
  const wrongCount = level === 'da' ? 1 : 2;
  return shuffle(rng, [correct, ...sample(rng, wrongs, wrongCount)]);
};

const applyHint = (state, targetId, clueText, revealText) => {
  const hints = state.help.hints + 1;
  const isReveal = hints >= 3;
  const revealed = state.help.revealed + (isReveal ? 1 : 0);
  const reason = `${state.phase}:${isReveal ? 'reveal' : 'hint'}`;
  return {
    ...state,
    revealTarget: isReveal ? targetId : null,
    help: { hints, revealed, reasons: [...state.help.reasons, reason] },
    feedback: { tone: 'info', text: isReveal ? revealText : clueText },
  };
};

// ── 1) clockIn ───────────────────────────────────────────────────────────────

export function initClockIn({
  company,
  items = [],
  packedItemIds,
  level = 'na',
  seed = 1,
  missingItem = false,
}) {
  const rng = createRng(seed);
  const required = company?.requiredItems ?? [];
  const extra = company?.extraItems ?? [];
  const neededItemIds = unique([...required, ...extra]);

  let bagItemIds = packedItemIds == null ? [...neededItemIds] : unique(packedItemIds);
  let missingItemId = null;
  if (missingItem && extra.length > 0) {
    missingItemId = pick(rng, extra);
    bagItemIds = bagItemIds.filter((id) => id !== missingItemId);
  } else {
    missingItemId = neededItemIds.find((id) => !bagItemIds.includes(id)) ?? null;
  }

  const greetOptions = buildGreetOptions(rng, level, CLOCK_IN_GREET_CORRECT, CLOCK_IN_GREET_WRONGS);

  return {
    scene: 'clockIn',
    companyId: company?.id ?? 'default',
    companyName: company?.name ?? '일터',
    level,
    phase: 'stamp',
    done: false,
    stamped: false,
    items: items.map((it) => ({ id: it.id, name: it.name })),
    neededItemIds,
    bagItemIds,
    checkedItemIds: [],
    missingItemId,
    awaitingMissingChoice: false,
    reportedMissing: false,
    greetOptions,
    greeted: false,
    revealTarget: null,
    counts: { wrongTap: 0, wrongItemCheck: 0, unreported: 0, wrongGreeting: 0 },
    help: { hints: 0, revealed: 0, reasons: [] },
    feedback: { tone: 'info', text: '출근했어요! 단말기에 사원증을 찍어 출근 도장을 남겨 볼까요?' },
  };
}

const clockInHintInfo = (state) => {
  if (state.phase === 'stamp') {
    return [
      'stamp-card',
      '단말기 그림에 사원증을 대고 눌러 보세요.',
      '정답을 알려 드릴게요. 표시된 사원증 찍기 버튼을 눌러 보세요.',
    ];
  }
  if (state.phase === 'items') {
    const nextId = state.neededItemIds.find(
      (id) => state.bagItemIds.includes(id) && !state.checkedItemIds.includes(id),
    );
    if (nextId) {
      const name = itemName(state.items, nextId);
      return [
        nextId,
        '오늘 일할 때 꼭 필요한 물건을 가방에서 찾아 눌러 보세요.',
        `정답을 알려 드릴게요. '${name}' 물건을 눌러 확인해 보세요.`,
      ];
    }
    if (state.missingItemId) {
      return [
        'REPORT_MISSING',
        '물건이 빠졌을 때는 혼자 고민하지 말고 알려 드리면 좋아요.',
        '정답을 알려 드릴게요. 담당자께 말씀드리기를 선택해 보세요.',
      ];
    }
    return [
      'ITEMS_DONE',
      '필요한 물건을 다 확인했어요. 확인 완료를 눌러 보세요.',
      '정답을 알려 드릴게요. 표시된 확인 완료 버튼을 눌러 보세요.',
    ];
  }
  const correct = state.greetOptions.find((o) => o.correct);
  return [
    correct?.id ?? null,
    '아침에 출근했을 때 담당자께 드리는 공손한 인사를 골라 보세요.',
    `정답을 알려 드릴게요. "${correct?.text ?? ''}" 인사를 눌러 보세요.`,
  ];
};

export function stepClockIn(state, action) {
  if (state.done || !action?.type) return state;

  if (action.type === 'ASK_HINT') {
    const [target, clue, reveal] = clockInHintInfo(state);
    return applyHint(state, target, clue, reveal);
  }

  if (state.phase === 'stamp') {
    if (action.type === 'STAMP_CARD') {
      return {
        ...state,
        stamped: true,
        phase: 'items',
        revealTarget: null,
        feedback: {
          tone: 'success',
          text: '출근 도장을 찍었어요! (09:00) 이제 가방 속 필요한 물건을 확인해 볼까요?',
        },
      };
    }
    if (action.type === 'TAP_WRONG') {
      const wrongTap = state.level === 'da' ? state.counts.wrongTap : state.counts.wrongTap + 1;
      return {
        ...state,
        counts: { ...state.counts, wrongTap },
        feedback: { tone: 'info', text: '괜찮아요. 단말기 그림 위에 사원증을 대고 눌러 보세요.' },
      };
    }
    return state;
  }

  if (state.phase === 'items') {
    const checkable = state.neededItemIds.filter((id) => state.bagItemIds.includes(id));

    if (action.type === 'CHECK_ITEM') {
      const { itemId } = action;
      const name = itemName(state.items, itemId);
      if (!state.neededItemIds.includes(itemId)) {
        return {
          ...state,
          counts: { ...state.counts, wrongItemCheck: state.counts.wrongItemCheck + 1 },
          feedback: {
            tone: 'warn',
            text: `'${name}' 물건은 오늘 꼭 필요하지 않아요. 필요한 물건을 찾아 눌러 보세요.`,
          },
        };
      }
      if (!state.bagItemIds.includes(itemId)) {
        return {
          ...state,
          feedback: { tone: 'info', text: `가방에 '${name}' 물건이 없어요. 빠진 물건을 확인해 보세요.` },
        };
      }
      if (state.checkedItemIds.includes(itemId)) {
        return { ...state, feedback: { tone: 'info', text: '이미 확인한 물건이에요.' } };
      }

      const checkedItemIds = [...state.checkedItemIds, itemId];
      const allChecked = checkable.every((id) => checkedItemIds.includes(id));
      const awaitingMissingChoice = allChecked && state.missingItemId != null;

      let feedback = { tone: 'success', text: `'${name}' 물건을 확인했어요!` };
      if (awaitingMissingChoice) {
        const missingName = itemName(state.items, state.missingItemId);
        feedback = {
          tone: 'warn',
          text: `가방에 '${missingName}' 물건이 빠졌어요. 담당자께 말씀드릴까요?`,
        };
      } else if (allChecked) {
        feedback = { tone: 'success', text: '필요한 물건을 모두 확인했어요! 확인 완료를 눌러 보세요.' };
      }

      return { ...state, checkedItemIds, awaitingMissingChoice, revealTarget: null, feedback };
    }

    if (action.type === 'ITEMS_DONE') {
      const allChecked = checkable.every((id) => state.checkedItemIds.includes(id));
      if (!allChecked) {
        return {
          ...state,
          feedback: { tone: 'info', text: '아직 확인하지 않은 필요한 물건이 있어요. 하나씩 눌러 보세요.' },
        };
      }
      if (state.missingItemId != null) {
        const missingName = itemName(state.items, state.missingItemId);
        return {
          ...state,
          awaitingMissingChoice: true,
          feedback: {
            tone: 'warn',
            text: `'${missingName}' 물건이 없어요. 담당자께 말씀드릴지 먼저 골라 보세요.`,
          },
        };
      }
      return {
        ...state,
        phase: 'greet',
        revealTarget: null,
        feedback: { tone: 'success', text: '준비물 점검 완료! 이제 담당자께 출근 인사를 해 볼까요?' },
      };
    }

    if (action.type === 'REPORT_MISSING' && state.missingItemId != null) {
      return {
        ...state,
        reportedMissing: true,
        awaitingMissingChoice: false,
        phase: 'greet',
        revealTarget: null,
        feedback: {
          tone: 'success',
          text: '빠진 물건을 잘 말씀드렸어요! 이제 담당자께 출근 인사를 해 볼까요?',
        },
      };
    }

    if (action.type === 'IGNORE_MISSING' && state.missingItemId != null) {
      return {
        ...state,
        reportedMissing: false,
        awaitingMissingChoice: false,
        counts: { ...state.counts, unreported: state.counts.unreported + 1 },
        phase: 'greet',
        revealTarget: null,
        feedback: {
          tone: 'warn',
          text: '빠진 물건이 있을 때는 담당자께 말씀드리면 좋아요. 이제 출근 인사를 해 볼까요?',
        },
      };
    }
    return state;
  }

  if (state.phase === 'greet' && action.type === 'GREET') {
    const opt = state.greetOptions.find((o) => o.id === action.optionId);
    if (!opt) return state;
    if (opt.correct) {
      return {
        ...state,
        phase: 'done',
        done: true,
        greeted: true,
        revealTarget: null,
        feedback: { tone: 'success', text: '멋진 출근 인사예요! 이제 오늘 일을 시작해 볼까요?' },
      };
    }
    return {
      ...state,
      counts: { ...state.counts, wrongGreeting: state.counts.wrongGreeting + 1 },
      feedback: {
        tone: 'warn',
        text: '출근할 때는 담당자께 공손하게 아침 인사를 해요. 다시 골라 볼까요?',
      },
    };
  }

  return state;
}

export function clockInSummary(state) {
  return {
    scene: 'clockIn',
    level: state.level,
    stamped: state.stamped,
    missingItemId: state.missingItemId,
    reportedMissing: state.reportedMissing,
    counts: { ...state.counts },
    help: { ...state.help, reasons: [...state.help.reasons] },
  };
}

export function fromClockIn(summary) {
  const errors = [];
  const { wrongTap, wrongItemCheck, unreported, wrongGreeting } = summary.counts;
  if (wrongTap > 0 && summary.level !== 'da') {
    errors.push({ grade: 'allowed', code: 'wrong_tap', n: wrongTap });
  }
  if (wrongItemCheck > 0) errors.push({ grade: 'task', code: 'wrong_item_check', n: wrongItemCheck });
  if (unreported > 0) errors.push({ grade: 'task', code: 'missing_item_unreported', n: unreported });
  if (wrongGreeting > 0) errors.push({ grade: 'task', code: 'wrong_greeting', n: wrongGreeting });
  return {
    errors,
    help: {
      hints: summary.help.hints,
      revealed: summary.help.revealed,
      reasons: [...(summary.help.reasons ?? [])],
    },
  };
}

// ── 2) clockOut ──────────────────────────────────────────────────────────────

export function initClockOut({ company, level = 'na', seed = 1 }) {
  const rng = createRng(seed);
  const companyId = company?.id ?? 'default';
  const baseSteps = TIDY_STEPS[companyId] ?? TIDY_STEPS.default;
  const tidyOrder = baseSteps.map((s) => s.id);
  const mappedSteps = baseSteps.map((s) => ({ ...s, distractor: false }));

  let tidyOptions;
  if (level === 'ga') {
    tidyOptions = shuffle(rng, [...mappedSteps, { ...TIDY_DISTRACTOR }]);
  } else if (level === 'na') {
    tidyOptions = shuffle(rng, mappedSteps);
  } else {
    tidyOptions = mappedSteps;
  }

  const greetOptions = buildGreetOptions(rng, level, CLOCK_OUT_GREET_CORRECT, CLOCK_OUT_GREET_WRONGS);

  return {
    scene: 'clockOut',
    companyId,
    companyName: company?.name ?? '일터',
    level,
    phase: 'tidy',
    done: false,
    tidyOrder,
    tidyOptions,
    completedTidyIds: [],
    nextTidyStepId: tidyOrder[0] ?? null,
    stamped: false,
    greetOptions,
    greeted: false,
    revealTarget: null,
    counts: { wrongTidyOrder: 0, skipTidy: 0, missedClockOut: 0, wrongGreeting: 0 },
    help: { hints: 0, revealed: 0, reasons: [] },
    feedback: { tone: 'info', text: '오늘 일이 끝났어요! 순서에 맞게 자리를 정리해 볼까요?' },
  };
}

const clockOutHintInfo = (state) => {
  if (state.phase === 'tidy') {
    const nextId = state.tidyOrder[state.completedTidyIds.length] ?? null;
    const step = state.tidyOptions.find((s) => s.id === nextId);
    return [
      nextId,
      '먼저 해야 할 정리 순서를 천천히 생각해 볼까요?',
      `정답을 알려 드릴게요. '${step?.label ?? ''}' 순서를 눌러 보세요.`,
    ];
  }
  if (state.phase === 'stamp') {
    return [
      'stamp-card',
      '집에 가기 전에 단말기에 사원증을 찍어 주세요.',
      '정답을 알려 드릴게요. 표시된 퇴근 도장 찍기 버튼을 눌러 보세요.',
    ];
  }
  const correct = state.greetOptions.find((o) => o.correct);
  return [
    correct?.id ?? null,
    '퇴근할 때 담당자께 드리는 공손한 작별 인사를 골라 보세요.',
    `정답을 알려 드릴게요. "${correct?.text ?? ''}" 인사를 눌러 보세요.`,
  ];
};

export function stepClockOut(state, action) {
  if (state.done || !action?.type) return state;

  if (action.type === 'ASK_HINT') {
    const [target, clue, reveal] = clockOutHintInfo(state);
    return applyHint(state, target, clue, reveal);
  }

  if (state.phase === 'tidy' && action.type === 'TIDY_STEP') {
    const step = state.tidyOptions.find((s) => s.id === action.stepId);
    if (!step) return state;
    if (step.distractor) {
      return {
        ...state,
        counts: { ...state.counts, skipTidy: state.counts.skipTidy + 1 },
        feedback: {
          tone: 'warn',
          text: '퇴근하기 전에 자리를 먼저 정리해요. 할 일을 순서대로 눌러 볼까요?',
        },
      };
    }
    if (state.completedTidyIds.includes(step.id)) {
      return { ...state, feedback: { tone: 'info', text: '이미 마친 정리예요. 다음 할 일을 눌러 보세요.' } };
    }
    const expectedId = state.tidyOrder[state.completedTidyIds.length];
    if (step.id !== expectedId) {
      return {
        ...state,
        counts: { ...state.counts, wrongTidyOrder: state.counts.wrongTidyOrder + 1 },
        feedback: {
          tone: 'warn',
          text: '순서가 조금 달라요. 지금 먼저 할 정리를 다시 찾아볼까요?',
        },
      };
    }

    const completedTidyIds = [...state.completedTidyIds, step.id];
    const nextTidyStepId = state.tidyOrder[completedTidyIds.length] ?? null;
    if (completedTidyIds.length === state.tidyOrder.length) {
      return {
        ...state,
        completedTidyIds,
        nextTidyStepId: null,
        phase: 'stamp',
        revealTarget: null,
        feedback: {
          tone: 'success',
          text: '정리를 아주 잘했어요! 이제 단말기에 퇴근 도장을 찍어 볼까요?',
        },
      };
    }
    return {
      ...state,
      completedTidyIds,
      nextTidyStepId,
      revealTarget: null,
      feedback: { tone: 'success', text: `'${step.label}' 완료! 다음 정리 순서를 눌러 볼까요?` },
    };
  }

  if (state.phase === 'stamp') {
    if (action.type === 'STAMP_CARD') {
      return {
        ...state,
        stamped: true,
        phase: 'greet',
        revealTarget: null,
        feedback: {
          tone: 'success',
          text: '퇴근 도장을 찍었어요! (17:00) 이제 담당자께 퇴근 인사를 해 볼까요?',
        },
      };
    }
    if (action.type === 'LEAVE') {
      return {
        ...state,
        counts: { ...state.counts, missedClockOut: state.counts.missedClockOut + 1 },
        feedback: { tone: 'warn', text: '퇴근 도장을 찍어요. 단말기에 사원증을 먼저 찍어 볼까요?' },
      };
    }
    return state;
  }

  if (state.phase === 'greet' && action.type === 'GREET') {
    const opt = state.greetOptions.find((o) => o.id === action.optionId);
    if (!opt) return state;
    if (opt.correct) {
      return {
        ...state,
        phase: 'done',
        done: true,
        greeted: true,
        revealTarget: null,
        feedback: { tone: 'success', text: '오늘 하루도 수고 많으셨어요! 조심히 집에 돌아가요.' },
      };
    }
    return {
      ...state,
      counts: { ...state.counts, wrongGreeting: state.counts.wrongGreeting + 1 },
      feedback: {
        tone: 'warn',
        text: '퇴근할 때는 담당자께 공손하게 작별 인사를 해요. 다시 골라 볼까요?',
      },
    };
  }

  return state;
}

export function clockOutSummary(state) {
  return {
    scene: 'clockOut',
    companyId: state.companyId,
    level: state.level,
    tidied: state.completedTidyIds.length === state.tidyOrder.length,
    stamped: state.stamped,
    counts: { ...state.counts },
    help: { ...state.help, reasons: [...state.help.reasons] },
  };
}

export function fromClockOut(summary) {
  const errors = [];
  const { wrongTidyOrder, skipTidy, missedClockOut, wrongGreeting } = summary.counts;
  if (wrongTidyOrder > 0) errors.push({ grade: 'task', code: 'wrong_tidy_order', n: wrongTidyOrder });
  if (skipTidy > 0) errors.push({ grade: 'task', code: 'skip_tidy', n: skipTidy });
  if (missedClockOut > 0) errors.push({ grade: 'task', code: 'missed_clock_out', n: missedClockOut });
  if (wrongGreeting > 0) errors.push({ grade: 'task', code: 'wrong_greeting', n: wrongGreeting });
  return {
    errors,
    help: {
      hints: summary.help.hints,
      revealed: summary.help.revealed,
      reasons: [...(summary.help.reasons ?? [])],
    },
  };
}

// ── 3) work 어댑터 ───────────────────────────────────────────────────────────

export function fromWork(summary) {
  const errors = [];
  const wrong = summary.wrongPlacements ?? 0;
  if (wrong === 1) {
    errors.push({ grade: 'allowed', code: 'work_wrong_placement', n: 1 });
  } else if (wrong > 1) {
    errors.push({ grade: 'task', code: 'work_wrong_placement', n: wrong });
  }
  if (summary.timedOut) {
    errors.push({ grade: 'task', code: 'work_timeout', n: 1 });
  }
  if (summary.completedRounds < summary.rounds) {
    errors.push({ grade: 'task', code: 'work_incomplete', n: 1 });
  }
  return {
    errors,
    help: { hints: summary.hintsUsed ?? 0, revealed: summary.revealed ?? 0, reasons: [] },
  };
}
```

### tests/engine/workplace.test.js
```js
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
  assert.match(s.feedback.text, /09:00/);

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
  assert.equal(outNa.tidyOptions.length, 3);
  assert.equal(outGa.tidyOptions.length, 4);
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
```
