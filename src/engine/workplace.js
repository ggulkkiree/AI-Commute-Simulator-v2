import { createRng, pick, shuffle, sample } from './random.js';
import { josa } from './korean.js';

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
  'haessal-mart': [
    { id: 'return-cart', label: '빈 상자 치우기' },
    { id: 'front-shelf', label: '진열대 앞 닦기' },
    { id: 'return-tag', label: '이름표 제자리에 두기' },
  ],
  'pogeun-laundry': [
    { id: 'empty-basket', label: '빨래 바구니 비우기' },
    { id: 'wipe-table', label: '접는 책상 닦기' },
    { id: 'remove-apron', label: '앞치마 벗어 걸기' },
  ],
  'banjjak-clean': [
    { id: 'wash-mop', label: '걸레 빨기' },
    { id: 'store-tools', label: '청소 도구 제자리에 두기' },
    { id: 'remove-gloves', label: '장갑 벗고 손 씻기' },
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
    feedback: { tone: 'info', text: '출근 카드를 대요. 어떤 카드를 댈까요?' },
  };
}

const clockInHintInfo = (state) => {
  if (state.phase === 'stamp') {
    return [
      'stamp-card',
      '회사에서 쓰는 카드를 골라요.',
      '반짝이는 사원증을 눌러요.',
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
        '회사에 꼭 가져오는 물건을 눌러요.',
        `반짝이는 ${josa(name, '을/를')} 눌러요.`,
      ];
    }
    if (state.missingItemId) {
      return [
        'REPORT_MISSING',
        '물건이 없으면 말씀드려요.',
        '반짝이는 그림을 눌러요.',
      ];
    }
    return [
      'ITEMS_DONE',
      "'다 있어요'를 눌러요.",
      "반짝이는 '다 있어요'를 눌러요.",
    ];
  }
  const correct = state.greetOptions.find((o) => o.correct);
  return [
    correct?.id ?? null,
    '회사에 왔을 때 하는 인사를 골라요.',
    '반짝이는 인사를 눌러요.',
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
          text: '출근했어요! 필요한 물건을 눌러요.',
        },
      };
    }
    if (action.type === 'TAP_WRONG') {
      const wrongTap = state.level === 'da' ? state.counts.wrongTap : state.counts.wrongTap + 1;
      return {
        ...state,
        counts: { ...state.counts, wrongTap },
        feedback: { tone: 'info', text: '교통카드는 버스에서 써요. 다시 골라요.' },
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
            text: '오늘 필요 없는 물건이에요.',
          },
        };
      }
      if (!state.bagItemIds.includes(itemId)) {
        return {
          ...state,
          feedback: { tone: 'info', text: `가방에 ${josa(name, '이/가')} 없어요.` },
        };
      }
      if (state.checkedItemIds.includes(itemId)) {
        return { ...state, feedback: { tone: 'info', text: '벌써 확인했어요.' } };
      }

      const checkedItemIds = [...state.checkedItemIds, itemId];
      const allChecked = checkable.every((id) => checkedItemIds.includes(id));
      const awaitingMissingChoice = allChecked && state.missingItemId != null;

      let feedback = { tone: 'success', text: `${josa(name, '이/가')} 있어요!` };
      if (awaitingMissingChoice) {
        const missingName = itemName(state.items, state.missingItemId);
        feedback = {
          tone: 'warn',
          text: `${josa(missingName, '이/가')} 없어요. 어떻게 할까요?`,
        };
      } else if (allChecked) {
        feedback = { tone: 'success', text: '다 있어요!' };
      }

      return { ...state, checkedItemIds, awaitingMissingChoice, revealTarget: null, feedback };
    }

    if (action.type === 'ITEMS_DONE') {
      const allChecked = checkable.every((id) => state.checkedItemIds.includes(id));
      if (!allChecked) {
        return {
          ...state,
          feedback: { tone: 'info', text: '아직 더 있어요. 찾아봐요.' },
        };
      }
      if (state.missingItemId != null) {
        const missingName = itemName(state.items, state.missingItemId);
        return {
          ...state,
          awaitingMissingChoice: true,
          feedback: {
            tone: 'warn',
            text: `${josa(missingName, '이/가')} 없어요. 어떻게 할까요?`,
          },
        };
      }
      return {
        ...state,
        phase: 'greet',
        revealTarget: null,
        feedback: { tone: 'success', text: '이제 인사해요.' },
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
          text: '잘 말했어요! 이제 인사해요.',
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
          text: '없는 물건은 꼭 말씀드려요. 이제 인사해요.',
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
        feedback: { tone: 'success', text: '멋진 인사예요!' },
      };
    }
    return {
      ...state,
      counts: { ...state.counts, wrongGreeting: state.counts.wrongGreeting + 1 },
      feedback: {
        tone: 'warn',
        text: '만났을 때 하는 인사를 해요.',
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

// errorless: 무오류 학습(튜토리얼 단계 E7 Lv.1) — '정리 안 하고 가기' 보기 없음, 정리 순서대로 놓음 (화면이 다음 할 일을 반짝여 줌)
// 정리 안 하고 가기 실수는 가·나 수준 연습에 넣음 (선생님 결정 2026-12-06)
export function initClockOut({ company, level = 'na', seed = 1, errorless = false }) {
  const rng = createRng(seed);
  const companyId = company?.id ?? 'default';
  const baseSteps = TIDY_STEPS[companyId] ?? TIDY_STEPS.default;
  const tidyOrder = baseSteps.map((s) => s.id);
  const mappedSteps = baseSteps.map((s) => ({ ...s, distractor: false }));

  let tidyOptions;
  if (errorless) {
    tidyOptions = mappedSteps;
  } else if (level === 'ga' || level === 'na') {
    tidyOptions = shuffle(rng, [...mappedSteps, { ...TIDY_DISTRACTOR }]);
  } else {
    tidyOptions = mappedSteps;
  }

  const greetOptions = buildGreetOptions(rng, level, CLOCK_OUT_GREET_CORRECT, CLOCK_OUT_GREET_WRONGS);

  return {
    scene: 'clockOut',
    companyId,
    companyName: company?.name ?? '일터',
    level,
    errorless,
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
    feedback: { tone: 'info', text: '일이 끝났어요. 무엇부터 정리할까요?' },
  };
}

const clockOutHintInfo = (state) => {
  if (state.phase === 'tidy') {
    const nextId = state.tidyOrder[state.completedTidyIds.length] ?? null;
    const step = state.tidyOptions.find((s) => s.id === nextId);
    return [
      nextId,
      '먼저 할 일을 골라요.',
      step ? `${josa(step.label, '을/를')} 눌러요.` : '반짝이는 그림을 눌러요.',
    ];
  }
  if (state.phase === 'stamp') {
    return [
      'stamp-card',
      '집에 가기 전에 사원증을 찍어요.',
      '반짝이는 사원증을 눌러요.',
    ];
  }
  const correct = state.greetOptions.find((o) => o.correct);
  return [
    correct?.id ?? null,
    '집에 갈 때 하는 인사를 골라요.',
    '반짝이는 인사를 눌러요.',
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
          text: '정리하고 집에 가요.',
        },
      };
    }
    if (state.completedTidyIds.includes(step.id)) {
      return { ...state, feedback: { tone: 'info', text: '벌써 했어요.' } };
    }
    const expectedId = state.tidyOrder[state.completedTidyIds.length];
    if (step.id !== expectedId) {
      return {
        ...state,
        counts: { ...state.counts, wrongTidyOrder: state.counts.wrongTidyOrder + 1 },
        feedback: {
          tone: 'warn',
          text: '먼저 할 일이 있어요.',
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
          text: '깨끗해요! 이제 무엇을 할까요?',
        },
      };
    }
    return {
      ...state,
      completedTidyIds,
      nextTidyStepId,
      revealTarget: null,
      feedback: { tone: 'success', text: '잘했어요! 다음은요?' },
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
          text: '찍었어요! 이제 인사해요.',
        },
      };
    }
    if (action.type === 'LEAVE') {
      return {
        ...state,
        counts: { ...state.counts, missedClockOut: state.counts.missedClockOut + 1 },
        feedback: { tone: 'warn', text: '나가기 전에 사원증을 찍어요.' },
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
    help: { hints: (summary.hintsUsed ?? 0) + (summary.hintAsks ?? 0), revealed: summary.revealed ?? 0, reasons: [] },
  };
}
