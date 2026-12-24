import { createRng, pick, shuffle } from './random.js';

export const LEVELS = Object.freeze(['가', '나', '다']);
const SLOTS = Object.freeze(['who', 'reason', 'eta']);
const SLOT_ERROR_CODE = Object.freeze({
  who: 'wrong_contact_target',
  reason: 'wrong_contact_reason',
  eta: 'wrong_contact_eta',
});

export const REASON_PHRASES = Object.freeze({
  늦잠: '늦잠을 자서',
  '버스 지연': '버스가 늦어져서',
  '만원 버스': '버스가 만원이라 다음 차를 타서',
  '도로 공사': '길 공사로 돌아가느라',
  '잔액 부족': '교통카드를 충전하느라',
  '정류장 이동': '임시 정류장으로 이동하느라',
  '전광판 고장': '버스 시간을 확인하느라',
  '다른 버스': '버스를 잘못 타서',
  '버스 놓침': '버스를 놓쳐서',
  '길 헤맴': '길을 잘못 가서',
});

// 사건 → 늦는 이유(REASON_PHRASES 키)·늦는 시간(분). 0분이면 연락할 필요 없음
export const INCIDENT_LATE = Object.freeze({
  'bus-delay': { reason: '버스 지연', minutes: 15 },
  'bus-delay-short': { reason: '버스 지연', minutes: 10 },
  'bus-delay-long': { reason: '버스 지연', minutes: 25 },
  oversleep: { reason: '늦잠', minutes: 15 },
  'crowded-bus': { reason: '만원 버스', minutes: 10 },
  construction: { reason: '도로 공사', minutes: 5 },
  'stop-relocated': { reason: '정류장 이동', minutes: 10 },
  'card-low-balance': { reason: '잔액 부족', minutes: 5 },
  'bit-broken': { reason: '전광판 고장', minutes: 0 },
  'sudden-rain': { reason: '갑자기 비', minutes: 0 }, // 지붕 아래에서 기다려도 버스는 제시간 — 늦으면 게임 시계(clockLate)로
});
const lateHits = (incidents) => incidents.map((id) => INCIDENT_LATE[id]).filter((x) => x && x.minutes > 0); // 늦게 만들지 않는 사건(전광판 고장 등)은 이유가 아님 (M8 결과 검토 1-9)

export function lateFromIncidents(incidents = []) {
  const hit = lateHits(incidents);
  if (!hit.length) return { reason: '버스 지연', minutes: 0 };
  return hit.reduce((a, b) => (b.minutes > a.minutes ? b : a));
}

/**
 * 늦은 까닭 — 학생이 겪은 그대로 (사실과 다른 말을 정답으로 내지 않음, 2026-12-24)
 * 버스를 잘못 탔거나 놓쳤으면 그것이 까닭. 함께 일어난 다른 일도 맞는 말이므로 alsoTrue → 틀린 보기로 내지 않음
 * (늦게 만들지는 않은 일 — 전광판 고장처럼 — 도 있었던 일이므로 alsoTrue)
 * stop: 앞 정류장 장면의 결과 요약 (busStopSummary), walkLateMin: 정류장까지 걷다가 늦은 분
 */
export function lateWhy(incidents = [], stop = null, walkLateMin = 0) {
  const own = [stop?.wrongBoards > 0 && '다른 버스', stop?.missedTarget > 0 && '버스 놓침'].filter(Boolean);
  const worst = lateFromIncidents(incidents);
  const lost = walkLateMin > 0 ? ['길 헤맴'] : [];
  const reason = own[0] ?? (worst.minutes > 0 ? worst.reason : lost[0] ?? worst.reason);
  const happened = incidents.map((id) => INCIDENT_LATE[id]?.reason).filter(Boolean);
  return { reason, alsoTrue: [...new Set([...own, ...happened, ...lost])].filter((x) => x !== reason) };
}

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
  if (minutes >= 60) return '한 시간 넘게 늦게'; // 길에서 오래 헤맨 날: '355분쯤'처럼 뜻을 알기 어려운 수는 말하지 않음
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
  alsoTrue = [],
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
      .filter(([k, v]) => k !== reason && v !== reasonLabel && !alsoTrue.includes(k))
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
    needless: 0, // 안 늦는데 연락하려 한 횟수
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

  // 안 늦는 날에는 알릴 일이 없음: 까닭·시간을 고르게 하지 않고 다시 생각하게 함 (안 늦는데 '몇 분 늦어요'를 고르게 하던 것, 2026-12-24)
  if (!state.needsContact) {
    const needless = state.needless + 1;
    return {
      ...state,
      selectedContactId: id,
      needless,
      activeHint: null,
      feedback: {
        kind: 'error',
        code: 'contact_not_needed',
        message: state.level === '가' && needless === 1 ? '시계를 봐요. 늦을까요?' : '오늘은 안 늦어요. 안 알려도 돼요.',
      },
    };
  }
  if (id === state.answer.contactId) {
    return {
      ...state,
      phase: 'compose',
      selectedContactId: id,
      activeHint: null,
      revealedTarget: null,
      feedback: { kind: 'ok', message: `${picked.name}님에게 보내요.` },
    };
  }
  return {
    ...state,
    selectedContactId: id,
    wrongTarget: state.wrongTarget + 1,
    feedback: {
      kind: 'error',
      code: 'wrong_contact_target',
      message: '회사 사람에게 알려요.',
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
      return { ...state, feedback: { kind: 'incomplete', message: '보낼 말을 골라요.' } };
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
        feedback: { kind: 'ok', message: '보냈어요!' },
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
        message: '다른 것이 있어요. 다시 골라요.',
      },
    };
  }

  if (SLOTS.some((s) => !state.slots[s])) {
    return {
      ...state,
      feedback: { kind: 'incomplete', message: '세 가지를 다 골라요.' },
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
      feedback: { kind: 'ok', message: '보냈어요!' },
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
    feedback: { kind: 'error', codes, message: '다른 것이 있어요. 다시 봐요.' },
  };
}

function handleHint(state, action) {
  if (state.phase !== 'pickContact' && state.phase !== 'compose') return state;
  let target;
  let message;

  if (state.phase === 'pickContact') {
    target = 'contact';
    message = `${state.person}님을 찾아요.`;
  } else if (state.mode === 'sentence') {
    target = 'sentence';
    message = `${state.answer.who}, ${state.reason}, ${state.answer.eta}.`;
  } else {
    target = SLOTS.includes(action.target)
      ? action.target
      : SLOTS.find((s) => state.slots[s] !== state.answer[s]) || 'eta';
    message =
      target === 'who'
        ? `${state.person}님을 골라요.`
        : target === 'reason'
          ? `왜 늦었어요? ${state.reason}.`
          : state.lateMinutes > 0
            ? `${state.lateMinutes}분을 골라요.`
            : '안 늦어요.';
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
        message: `${state.person}님을 눌러요.`,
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
      activeHint: { target: 'sentence', message: "'보내기'를 눌러요." },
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
    activeHint: { target: slot, message: '내가 하나 골라 두었어요.' },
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
        feedback: { kind: 'ok', message: '잘 알렸어요!' },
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
          ? { kind: 'error', code: 'contact_skipped', message: '늦으면 회사에 알려요.' }
          : { kind: 'ok', message: '맞아요. 안 늦어서 괜찮아요.' },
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
      needless: state.needless,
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
  if (c.needless > 0) {
    errors.push({ grade: 'task', code: 'contact_not_needed', n: c.needless });
  }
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
