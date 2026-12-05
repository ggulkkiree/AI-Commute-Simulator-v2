import { createRng, pick, shuffle } from './random.js';

export const LEVELS = Object.freeze(['가', '나', '다']);
const SLOTS = Object.freeze(['who', 'reason', 'eta']);
const SLOT_ERROR_CODE = Object.freeze({
  who: 'wrong_contact_target',
  reason: 'wrong_contact_reason',
  eta: 'wrong_contact_eta',
});

const REASON_PHRASES = Object.freeze({
  늦잠: '늦잠을 자서',
  '버스 지연': '버스가 늦어져서',
  '만원 버스': '버스가 만원이라 다음 차를 타서',
  '도로 공사': '길 공사로 돌아가느라',
  '잔액 부족': '교통카드를 충전하느라',
  '정류장 이동': '임시 정류장으로 이동하느라',
  '전광판 고장': '버스 시간을 확인하느라',
});

const DISTRACTOR_CONTACTS = Object.freeze([
  { id: 'c_mom', name: '엄마', role: '가족', company: '' },
  { id: 'c_friend', name: '민수', role: '친구', company: '' },
  { id: 'c_teacher', name: '박선생님', role: '전공과 선생님', company: '학교' },
  { id: 'c_other', name: '이과장', role: '다른 회사 담당자', company: '미래상사' },
  { id: 'c_center', name: '최대리', role: '지원센터', company: '취업지원센터' },
]);

const DISTRACTOR_WHOS = Object.freeze([
  '엄마',
  '민수(친구)',
  '박선생님',
  '미래상사 이과장님',
  '지원센터 최대리님',
]);

const ETA_CANDIDATES = Object.freeze([5, 10, 15, 20, 30, 45]);
const REPLY_MESSAGE = '연락해 줘서 고마워요. 조심해서 천천히 오세요.';

function shuffleWith(rng, list) {
  if (list.length <= 1) return [...list];
  try {
    const out = shuffle(rng, [...list]);
    if (Array.isArray(out) && out.length === list.length) return out;
  } catch { /* (list, rng) 시그니처 폴백 */ }
  return shuffle([...list], rng);
}

function pickWith(rng, list) {
  try {
    const item = pick(rng, list);
    if (item !== undefined && list.includes(item)) return item;
  } catch { /* (list, rng) 시그니처 폴백 */ }
  return pick(list, rng);
}

function toReasonPhrase(reason) {
  return REASON_PHRASES[reason] || reason;
}

function formatWho(company, person) {
  const honorific = person.endsWith('님') ? person : `${person}님`;
  return company && !person.includes(company) ? `${company} ${honorific}` : honorific;
}

function formatEta(minutes) {
  return minutes > 0 ? `${minutes}분쯤 늦게` : '제시간에';
}

function buildSentence({ who, reason, eta }) {
  const w = who || '[누구]';
  const r = reason || '[왜]';
  const e = eta || '[언제]';
  return `${w}, 안녕하세요. ${r} ${e} 도착할 것 같습니다. 죄송합니다.`;
}

function buildPreview(choices, slots) {
  const labelOf = (slot) => {
    const found = choices[slot].find((c) => c.id === slots[slot]);
    return found ? found.label : '';
  };
  return buildSentence({
    who: labelOf('who'),
    reason: labelOf('reason'),
    eta: labelOf('eta'),
  });
}

function makeSlotChoices(rng, prefix, correctLabel, distractors, count) {
  const items = [
    { id: `${prefix}_ok`, label: correctLabel },
    ...distractors.slice(0, count - 1).map((label, i) => ({
      id: `${prefix}_d${i + 1}`,
      label,
    })),
  ];
  return shuffleWith(rng, items);
}

export function initContact({
  company = '행복물류',
  person = '김팀장',
  reason = '버스 지연',
  lateMinutes = 10,
  level = '나',
  seed = 1,
} = {}) {
  const lvl = LEVELS.includes(level) ? level : '나';
  const mins = Number.isFinite(lateMinutes) ? Math.max(0, Math.round(lateMinutes)) : 0;
  const needsContact = mins > 0;
  const rng = createRng(seed);
  const mode = lvl === '가' ? 'assemble' : lvl === '나' ? 'chunks' : 'sentence';
  const contactCount = lvl === '가' ? 4 : lvl === '나' ? 3 : 2;

  const targetContact = {
    id: 'target',
    name: person,
    role: `${company} 담당자`,
    company,
  };
  const otherContacts = shuffleWith(
    rng,
    DISTRACTOR_CONTACTS.filter((c) => c.name !== person),
  ).slice(0, contactCount - 1);
  const contacts = shuffleWith(rng, [targetContact, ...otherContacts]);

  const whoLabel = formatWho(company, person);
  const reasonLabel = toReasonPhrase(reason);
  const etaLabel = formatEta(mins);

  const whoDistractors = shuffleWith(
    rng,
    DISTRACTOR_WHOS.filter((w) => !w.includes(person) && w !== whoLabel),
  );
  const reasonDistractors = shuffleWith(
    rng,
    Object.entries(REASON_PHRASES)
      .filter(([k, v]) => k !== reason && v !== reasonLabel)
      .map(([, v]) => v),
  );
  const etaPool = ETA_CANDIDATES.filter((m) => m !== mins).map(formatEta);
  if (mins > 0) etaPool.push('제시간에');
  const etaDistractors = shuffleWith(rng, etaPool);

  let choices = null;
  let slots = null;
  let sentenceChoices = null;
  let answer;

  if (mode === 'sentence') {
    const wrongField = pickWith(rng, SLOTS);
    const correctParts = { who: whoLabel, reason: reasonLabel, eta: etaLabel };
    const wrongParts = { ...correctParts };
    wrongParts[wrongField] =
      wrongField === 'who'
        ? whoDistractors[0]
        : wrongField === 'reason'
          ? reasonDistractors[0]
          : etaDistractors[0];
    sentenceChoices = shuffleWith(rng, [
      { id: 's_ok', text: buildSentence(correctParts), wrongField: null },
      { id: 's_wrong', text: buildSentence(wrongParts), wrongField },
    ]);
    answer = {
      contactId: 'target',
      sentenceId: 's_ok',
      who: whoLabel,
      reason: reasonLabel,
      eta: etaLabel,
    };
  } else {
    const slotCount = lvl === '가' ? 4 : 3;
    choices = {
      who: makeSlotChoices(rng, 'who', whoLabel, whoDistractors, slotCount),
      reason: makeSlotChoices(rng, 'reason', reasonLabel, reasonDistractors, slotCount),
      eta: makeSlotChoices(rng, 'eta', etaLabel, etaDistractors, slotCount),
    };
    slots = { who: null, reason: null, eta: null };
    answer = {
      contactId: 'target',
      sentenceId: null,
      who: 'who_ok',
      reason: 'reason_ok',
      eta: 'eta_ok',
    };
  }

  return {
    company,
    person,
    reason,
    lateMinutes: mins,
    needsContact,
    level: lvl,
    mode,
    phase: 'pickContact',
    done: false,
    contacted: false,
    acknowledged: false,
    skipped: false,
    contacts,
    selectedContactId: null,
    choices,
    slots,
    sentenceChoices,
    selectedSentenceId: null,
    preview: mode === 'sentence' ? '' : buildSentence({}),
    sentMessage: null,
    replyMessage: null,
    answer,
    failedSlots: {},
    failedSentence: false,
    wrongTarget: 0,
    wrongReason: 0,
    wrongEta: 0,
    selfCorrected: 0,
    hints: 0,
    revealed: 0,
    helpReasons: [],
    activeHint: null,
    revealedTarget: null,
    feedback: null,
  };
}

function handleSelectContact(state, action) {
  if (state.phase !== 'pickContact') return state;
  const id = action.contactId ?? action.id;
  const picked = state.contacts.find((c) => c.id === id);
  if (!picked) return state;

  if (id === state.answer.contactId) {
    return {
      ...state,
      phase: 'compose',
      selectedContactId: id,
      activeHint: null,
      revealedTarget: null,
      feedback: { kind: 'ok', message: `${picked.name}님에게 보낼 내용을 만들어요.` },
    };
  }
  return {
    ...state,
    selectedContactId: id,
    wrongTarget: state.wrongTarget + 1,
    feedback: {
      kind: 'error',
      code: 'wrong_contact_target',
      message: `${state.company} 담당자(${state.person})에게 연락해야 해요.`,
    },
  };
}

function handleSelectSlot(state, action) {
  if (state.phase !== 'compose' || state.mode === 'sentence') return state;
  const { slot } = action;
  const value = action.value ?? action.choiceId;
  if (!SLOTS.includes(slot) || !state.choices[slot].some((c) => c.id === value)) {
    return state;
  }
  const prev = state.slots[slot];
  if (prev === value) return state;

  const isSelfFix =
    prev !== null &&
    prev !== state.answer[slot] &&
    value === state.answer[slot] &&
    !state.failedSlots[slot];
  const nextSlots = { ...state.slots, [slot]: value };
  return {
    ...state,
    slots: nextSlots,
    preview: buildPreview(state.choices, nextSlots),
    selfCorrected: state.selfCorrected + (isSelfFix ? 1 : 0),
    feedback: null,
  };
}

function handleSelectSentence(state, action) {
  if (state.phase !== 'compose' || state.mode !== 'sentence') return state;
  const id = action.sentenceId ?? action.id;
  const picked = state.sentenceChoices.find((s) => s.id === id);
  if (!picked || state.selectedSentenceId === id) return state;

  const prev = state.selectedSentenceId;
  const isSelfFix =
    prev !== null &&
    prev !== state.answer.sentenceId &&
    id === state.answer.sentenceId &&
    !state.failedSentence;
  return {
    ...state,
    selectedSentenceId: id,
    preview: picked.text,
    selfCorrected: state.selfCorrected + (isSelfFix ? 1 : 0),
    feedback: null,
  };
}

function handleSend(state) {
  if (state.phase !== 'compose') return state;

  if (state.mode === 'sentence') {
    if (!state.selectedSentenceId) {
      return { ...state, feedback: { kind: 'incomplete', message: '보낼 문장을 골라 주세요.' } };
    }
    const picked = state.sentenceChoices.find((s) => s.id === state.selectedSentenceId);
    if (picked.id === state.answer.sentenceId) {
      return {
        ...state,
        phase: 'reply',
        contacted: true,
        sentMessage: picked.text,
        replyMessage: REPLY_MESSAGE,
        activeHint: null,
        revealedTarget: null,
        feedback: { kind: 'ok', message: '연락을 보냈어요!' },
      };
    }
    const field = picked.wrongField;
    return {
      ...state,
      failedSentence: true,
      wrongTarget: state.wrongTarget + (field === 'who' ? 1 : 0),
      wrongReason: state.wrongReason + (field === 'reason' ? 1 : 0),
      wrongEta: state.wrongEta + (field === 'eta' ? 1 : 0),
      feedback: {
        kind: 'error',
        code: SLOT_ERROR_CODE[field],
        message: '내용이 다른 문장이에요. 다시 골라 보세요.',
      },
    };
  }

  if (SLOTS.some((s) => !state.slots[s])) {
    return {
      ...state,
      feedback: { kind: 'incomplete', message: '누구, 왜, 언제를 모두 골라 주세요.' },
    };
  }

  const wrongWho = state.slots.who !== state.answer.who;
  const wrongWhy = state.slots.reason !== state.answer.reason;
  const wrongWhen = state.slots.eta !== state.answer.eta;
  if (!wrongWho && !wrongWhy && !wrongWhen) {
    return {
      ...state,
      phase: 'reply',
      contacted: true,
      sentMessage: state.preview,
      replyMessage: REPLY_MESSAGE,
      activeHint: null,
      revealedTarget: null,
      feedback: { kind: 'ok', message: '연락을 보냈어요!' },
    };
  }

  const codes = [];
  if (wrongWho) codes.push(SLOT_ERROR_CODE.who);
  if (wrongWhy) codes.push(SLOT_ERROR_CODE.reason);
  if (wrongWhen) codes.push(SLOT_ERROR_CODE.eta);
  return {
    ...state,
    wrongTarget: state.wrongTarget + (wrongWho ? 1 : 0),
    wrongReason: state.wrongReason + (wrongWhy ? 1 : 0),
    wrongEta: state.wrongEta + (wrongWhen ? 1 : 0),
    failedSlots: {
      ...state.failedSlots,
      ...(wrongWho ? { who: true } : {}),
      ...(wrongWhy ? { reason: true } : {}),
      ...(wrongWhen ? { eta: true } : {}),
    },
    feedback: { kind: 'error', codes, message: '틀린 부분을 다시 확인해 보세요.' },
  };
}

function handleHint(state, action) {
  if (state.phase !== 'pickContact' && state.phase !== 'compose') return state;
  let target;
  let message;

  if (state.phase === 'pickContact') {
    target = 'contact';
    message = `${state.company} 담당자인 ${state.person}님을 찾아보세요.`;
  } else if (state.mode === 'sentence') {
    target = 'sentence';
    message = `'${state.answer.who}', '${state.answer.reason}', '${state.answer.eta}'가 모두 맞는 문장을 고르세요.`;
  } else {
    target = SLOTS.includes(action.target)
      ? action.target
      : SLOTS.find((s) => state.slots[s] !== state.answer[s]) || 'eta';
    message =
      target === 'who'
        ? `${state.company} 담당자(${state.person})를 골라 보세요.`
        : target === 'reason'
          ? `늦게 된 이유(${state.reason})를 골라 보세요.`
          : state.lateMinutes > 0
            ? `${state.lateMinutes}분 늦는 시간을 골라 보세요.`
            : '제시간에 도착하는 표현을 골라 보세요.';
  }

  return {
    ...state,
    hints: state.hints + 1,
    helpReasons: [...state.helpReasons, `hint:${target}`],
    activeHint: { target, message },
  };
}

function handleReveal(state, action) {
  if (state.phase !== 'pickContact' && state.phase !== 'compose') return state;

  if (state.phase === 'pickContact') {
    return {
      ...state,
      revealed: state.revealed + 1,
      helpReasons: [...state.helpReasons, 'reveal:contact'],
      revealedTarget: state.answer.contactId,
      activeHint: {
        target: 'contact',
        message: `정답 연락처는 ${state.company} ${state.person}님이에요.`,
      },
    };
  }

  if (state.mode === 'sentence') {
    const ok = state.sentenceChoices.find((s) => s.id === state.answer.sentenceId);
    return {
      ...state,
      revealed: state.revealed + 1,
      helpReasons: [...state.helpReasons, 'reveal:sentence'],
      selectedSentenceId: ok.id,
      preview: ok.text,
      failedSentence: true,
      revealedTarget: ok.id,
      activeHint: { target: 'sentence', message: '맞는 문장을 골라 두었어요. 보내기를 눌러요.' },
    };
  }

  const slot = SLOTS.includes(action.target)
    ? action.target
    : SLOTS.find((s) => state.slots[s] !== state.answer[s]) || 'eta';
  const nextSlots = { ...state.slots, [slot]: state.answer[slot] };
  return {
    ...state,
    revealed: state.revealed + 1,
    helpReasons: [...state.helpReasons, `reveal:${slot}`],
    slots: nextSlots,
    preview: buildPreview(state.choices, nextSlots),
    failedSlots: { ...state.failedSlots, [slot]: true },
    revealedTarget: slot,
    activeHint: { target: slot, message: '정답 조각을 채워 두었어요.' },
  };
}

export function contactReducer(state, action) {
  if (!state || !action || state.done) return state;
  switch (action.type) {
    case 'SELECT_CONTACT':
      return handleSelectContact(state, action);
    case 'SELECT_SLOT':
      return handleSelectSlot(state, action);
    case 'SELECT_SENTENCE':
      return handleSelectSentence(state, action);
    case 'SEND':
      return handleSend(state);
    case 'ACK':
      if (state.phase !== 'reply') return state;
      return {
        ...state,
        phase: 'done',
        done: true,
        acknowledged: true,
        feedback: { kind: 'ok', message: '연락을 마쳤어요.' },
      };
    case 'SKIP':
      if (state.phase !== 'pickContact' && state.phase !== 'compose') return state;
      return {
        ...state,
        phase: 'skipped',
        done: true,
        skipped: true,
        contacted: false,
        activeHint: null,
        feedback: state.needsContact
          ? { kind: 'error', code: 'contact_skipped', message: '늦을 때는 꼭 회사에 연락해야 해요.' }
          : { kind: 'ok', message: '늦지 않아 연락을 건너뛰었어요.' },
      };
    case 'REQUEST_HINT':
      return handleHint(state, action);
    case 'REVEAL':
      return handleReveal(state, action);
    default:
      return state;
  }
}

export function contactSummary(state) {
  return {
    level: state.level,
    mode: state.mode,
    company: state.company,
    person: state.person,
    reason: state.reason,
    lateMinutes: state.lateMinutes,
    needsContact: state.needsContact,
    phase: state.phase,
    done: state.done,
    contacted: state.contacted,
    acknowledged: state.acknowledged,
    skipped: state.skipped,
    missedContact: Boolean(state.needsContact && !state.contacted),
    sentMessage: state.sentMessage,
    counts: {
      wrongTarget: state.wrongTarget,
      wrongReason: state.wrongReason,
      wrongEta: state.wrongEta,
      selfCorrected: state.selfCorrected,
    },
    help: {
      hints: state.hints,
      revealed: state.revealed,
      reasons: [...state.helpReasons],
    },
  };
}

export function fromContact(summary) {
  const errors = [];
  if (summary.missedContact) {
    errors.push({ grade: 'critical', code: 'contact_skipped', n: 1 });
  }
  const c = summary.counts || {};
  if (c.wrongTarget > 0) {
    errors.push({ grade: 'task', code: 'wrong_contact_target', n: c.wrongTarget });
  }
  if (c.wrongReason > 0) {
    errors.push({ grade: 'task', code: 'wrong_contact_reason', n: c.wrongReason });
  }
  if (c.wrongEta > 0) {
    errors.push({ grade: 'task', code: 'wrong_contact_eta', n: c.wrongEta });
  }
  if (c.selfCorrected > 0) {
    errors.push({ grade: 'allowed', code: 'self_corrected', n: c.selfCorrected });
  }
  const h = summary.help || {};
  return {
    errors,
    help: {
      hints: h.hints || 0,
      revealed: h.revealed || 0,
      reasons: Array.isArray(h.reasons) ? [...h.reasons] : [],
    },
  };
}
