// 오픈월드 면접 (OW5) — 선생님 확정: 가=구두 면접, 나=직무 수행 평가(작업표본), 다=면접 생략
// - 가 구두 면접 (선생님 확정 2026-12-08): 면접관 질문 듣기 → 4개 보기 중 고르기 → "따라서 말해요"(고른 대답을 보여 줌)
//   → 10초 뒤 [넘어가기]. 아닌 답이면 면접관이 부드럽게 알려 주고 한 번 더, 두 번째도 아니면 좋은 대답을 보여 주고 따라 말하기
// - 합격: 구두 면접 10점 중 7점, 작업표본 정확도 80점 (선생님 확정: 생각보다 빡세게)
// - 떨어져도 제안은 그대로: "한 번 더 연습하고 다시 도전해요" (탈락·벌 없음)
// - 질문 문장은 Codex·Antigravity 회의(reviews/OW5-questions-*) 뒤 선생님이 정하면 바꿈
import { createRng, pick, shuffle } from './random.js';
import { timeWords } from './openWorld.js';
import { JOB_TYPES } from '../data/openWorld.js';

/** 지원 수준별 면접 방식 */
export const INTERVIEW_MODE = { ga: 'oral', na: 'sample', da: 'skip' };
export function interviewMode(level) {
  return INTERVIEW_MODE[level] ?? 'skip';
}

export const ORAL_MAX = 10; // 5문항 × 2점 (처음에 맞히면 2점, 다시 골라 맞히면 1점)
export const ORAL_PASS = 7; // 10점 중 7점
export const SAMPLE_PASS = 80; // 작업표본 정확도 80점 (10점 중 8점)
export const REPEAT_WAIT_SEC = 10; // "따라서 말해요" 뒤 [넘어가기]가 나오기까지

/** 근무 미니 과제 결과 → 정확도 (evaluateDay와 같은 식) */
export function workAccuracy(work) {
  if (!work) return 0;
  const done = work.rounds ? Math.min(1, (work.completedRounds ?? 0) / work.rounds) : 1;
  return Math.round(Math.max(0, done * (1 - Math.min(5, work.wrongPlacements ?? 0) * 0.1) - (work.timedOut ? 0.1 : 0)) * 100);
}

/** 받침 있으면 a(은/이), 없으면 b(는/가) — '푸른 도서관은', '별빛 카페는' */
export function josa(word, a, b) {
  const ch = String(word ?? '').trim().slice(-1).charCodeAt(0);
  if (!(ch >= 0xac00 && ch <= 0xd7a3)) return b;
  return (ch - 0xac00) % 28 ? a : b;
}

// 질문 묶음 — Codex·Antigravity 회의(2026-12-08, reviews/OW5-questions-meeting.md)에서 둘 다 찬성한 것
// - 좋은 대답은 따라 말하기 쉬운 15자 안팎, 한 문항 보기는 모두 해요체(말투로 정답이 티 나지 않게)
// - 돈·추천 같은 실제로 있을 수 있는 이유는 오답으로 쓰지 않음, 담당자 이름은 아닌 답에도 넣어 이름만 보고 못 고르게
// - 아닌 답 안내는 평가 대신 다음 행동을 알려 줌
/** 순환 A: 회사·하는 일 */
const POOL_A = [
  (c) => ({
    id: 'job',
    prompt: `${c.companyName}에서는 어떤 일을 하게 될까요?`,
    options: [
      { id: 'good', text: `${c.jobName} 일을 해요.`, ok: true },
      { id: 'other1', text: `${c.otherJobs[0]} 일을 해요.`, coach: `그 일은 다른 회사 일이에요. 근로 조건 카드의 '하는 일'을 떠올려 볼까요?` },
      { id: 'other2', text: `${c.otherJobs[1]} 일을 해요.`, coach: `그 일은 다른 회사 일이에요. ${c.companyName}에서 할 일을 떠올려 볼까요?` },
      { id: 'dunno', text: '무슨 일인지 잘 몰라요.', coach: '괜찮아요. 취업센터에서 연습한 일을 천천히 떠올려 볼까요?' },
    ],
  }),
  (c) => ({
    id: 'why',
    prompt: `왜 ${c.companyName}에서 일하고 싶으세요?`,
    options: [
      { id: 'good', text: `${c.jobName} 일을 잘하고 싶어요.`, ok: true },
      { id: 'any', text: '아무 데나 괜찮아요.', coach: `${c.companyName}에서 하고 싶은 일을 말해 볼까요?` },
      { id: 'teacher', text: '선생님이 가라고 했어요.', coach: '추천해 주셨군요. 내가 하고 싶은 일도 말해 볼까요?' },
      { id: 'dunno', text: '잘 모르겠어요.', coach: '취업센터에서 연습한 일을 떠올려 볼까요?' },
    ],
  }),
];
/** 순환 B: 출근·소통 */
const POOL_B = [
  (c) => ({
    id: 'late',
    prompt: '출근이 늦을 것 같으면 어떻게 할까요?',
    options: [
      { id: 'good', text: `${c.personName}께 미리 전화해요.`, ok: true },
      { id: 'after', text: `도착한 뒤 ${c.personName}께 말해요.`, coach: '늦을 것 같을 때 미리 알려야 기다리지 않아요. 전화해 볼까요?' },
      { id: 'silent', text: '말없이 조금 늦게 가요.', coach: '연락 없이 늦으면 회사에서 걱정해요. 미리 알려 볼까요?' },
      { id: 'home', text: '늦었으니 집에서 쉬어요.', coach: '늦어도 먼저 회사에 연락해요. 그다음 어떻게 할지 같이 정해요.' },
    ],
  }),
  (c) => ({
    id: 'ask',
    prompt: '일하다가 모르는 게 생기면 어떻게 할까요?',
    options: [
      { id: 'good', text: `${c.personName}께 바로 물어봐요.`, ok: true },
      { id: 'wait', text: '누가 올 때까지 기다려요.', coach: '도움이 필요하다고 먼저 알려 볼까요?' },
      { id: 'guess', text: '내 생각대로 그냥 해요.', coach: '혼자 짐작하면 실수할 수 있어요. 먼저 물어보고 확인해요.' },
      { id: 'skip', text: '모르는 일은 안 해요.', coach: '물어보면 할 수 있어요. 담당자께 물어봐요.' },
    ],
  }),
  (c) => ({
    id: 'done',
    prompt: '맡은 일이 다 끝나면 어떻게 할까요?',
    options: [
      { id: 'good', text: '다 했다고 바로 말해요.', ok: true },
      { id: 'wait', text: '말없이 가만히 기다려요.', coach: '일이 끝난 걸 알려 주면 다음 안내를 받을 수 있어요.' },
      { id: 'home', text: '할 일이 없으니 집에 가요.', coach: '퇴근 시간 전에는 먼저 말하고 안내를 기다려요.' },
      { id: 'later', text: '퇴근할 때 한꺼번에 말해요.', coach: '끝나면 바로 알려요. 그래야 다음 일을 받을 수 있어요.' },
    ],
  }),
];
/** 순환 C: 안전·대처 */
const POOL_C = [
  (c) => ({
    id: 'mistake',
    prompt: '일하다가 실수를 하면 어떻게 할까요?',
    options: [
      { id: 'good', text: '실수했다고 바로 말해요.', ok: true },
      { id: 'hide', text: '아무도 모르게 숨겨요.', coach: '실수는 함께 고칠 수 있어요. 담당자께 알려 볼까요?' },
      { id: 'later', text: '일이 끝날 때 말해요.', coach: '실수는 바로 알려야 빨리 고칠 수 있어요.' },
      { id: 'blame', text: '다른 사람이 했다고 해요.', coach: '실수는 누구나 해요. 솔직하게 말하면 괜찮아요.' },
    ],
  }),
  (c) => ({
    id: 'danger',
    prompt: '일하다가 위험한 걸 보면 어떻게 할까요?',
    options: [
      { id: 'good', text: '멈추고 바로 도움을 구해요.', ok: true },
      { id: 'keep', text: '하던 일을 계속해요.', coach: '먼저 멈추고 안전한지 확인해 볼까요?' },
      { id: 'alone', text: '혼자 빨리 치워요.', coach: `혼자 하기 전에 ${c.personName}께 도움을 구해요.` },
      { id: 'pass', text: '무서워서 그냥 지나가요.', coach: '위험한 걸 보면 담당자께 알려요. 다른 사람도 다칠 수 있어요.' },
    ],
  }),
  (c) => ({
    id: 'sick',
    prompt: '일하다가 갑자기 몸이 아프면 어떻게 할까요?',
    options: [
      { id: 'good', text: '아프다고 바로 말해요.', ok: true },
      { id: 'endure', text: '아파도 끝까지 참아요.', coach: '참으면 더 힘들어져요. 몸이 안 좋을 때는 말해요.' },
      { id: 'leave', text: '말없이 집에 가요.', coach: `집에 가야 할 때도 먼저 ${c.personName}께 말하고 가요.` },
      { id: 'later', text: '퇴근할 때 말해요.', coach: '아플 때는 바로 알려야 도움을 받을 수 있어요.' },
    ],
  }),
];
export const QUESTION_POOLS = { A: POOL_A, B: POOL_B, C: POOL_C };

const addMin = (t, m) => {
  const [h, mm] = t.split(':').map(Number);
  const x = (((h * 60 + mm + m) % 1440) + 1440) % 1440;
  return `${String(Math.floor(x / 60)).padStart(2, '0')}:${String(x % 60).padStart(2, '0')}`;
};

/**
 * 구두 면접 만들기: 인사·출근 시간(고정) → 순환 A(회사·하는 일)·B(출근·소통)·C(안전·대처)에서 하나씩 = 5문항
 * 보기 4개 순서도 시드로 섞음. 다시 도전하면 시드가 바뀌어 다른 질문이 나올 수 있음
 * @param {{ offer, company, person, nickname, seed }} p
 */
export function createOralInterview({ offer, company, person, nickname = '', seed }) {
  const rng = createRng(`${seed}:interview`);
  const otherJobs = shuffle(rng, Object.entries(JOB_TYPES).filter(([k]) => k !== offer.jobType).map(([, v]) => v.name));
  const c = {
    companyName: company?.name ?? '회사',
    jobName: JOB_TYPES[offer.jobType]?.name ?? company?.job ?? '',
    personName: person?.name ?? '담당자님',
    otherJobs,
  };
  const time = timeWords(offer.startTime);
  const timeIs = `${time}${josa(time, '이에요', '예요')}`; // 9시예요 / 9시 30분이에요
  // 출근 시간 아닌 보기 3개 모두 구체적인 시각: 오전/오후만 바뀐 것, 30분 늦은 것, 1시간 이른 것 — 안내도 1:1로
  const flip = addMin(offer.startTime, 720);
  const questions = [
    {
      id: 'greet',
      prompt: '어서 오세요. 먼저 인사해 볼까요?',
      options: [
        { id: 'good', text: `안녕하세요. ${nickname}입니다.`, ok: true },
        { id: 'sit', text: '네, 먼저 앉을게요.', coach: '앉기 전에 먼저 인사를 나눠 볼까요?' },
        { id: 'bus', text: '오늘 버스 타고 왔어요.', coach: '잘 오셨어요. 먼저 "안녕하세요" 하고 인사해 볼까요?' },
        { id: 'now', text: '저 지금 왔어요.', coach: '"안녕하세요"로 인사를 시작해 볼까요?' },
      ],
    },
    {
      id: 'time',
      prompt: `${c.companyName}${josa(c.companyName, '은', '는')} 몇 시까지 출근해야 할까요?`,
      options: [
        { id: 'good', text: `${time}까지 출근해요.`, ok: true },
        { id: 'wrong', text: `${timeWords(flip)}까지 출근해요.`, coach: `오전인지 오후인지 다시 확인해 볼까요? 출근 시간은 ${timeIs}.` },
        { id: 'late30', text: `${timeWords(addMin(offer.startTime, 30))}까지 출근해요.`, coach: `시각을 다시 확인해 볼까요? 근로 조건 카드에 ${time}${josa(time, '이라고', '라고')} 있어요.` },
        { id: 'early60', text: `${timeWords(addMin(offer.startTime, -60))}까지 출근해요.`, coach: `너무 일찍 오면 문이 닫혀 있어요. 출근 시간은 ${timeIs}.` },
      ],
    },
    ...[POOL_A, POOL_B, POOL_C].map((pool) => pick(rng, pool)(c)),
  ];
  return {
    mode: 'oral',
    offerId: offer.id,
    questions: questions.map((q) => ({ ...q, options: shuffle(rng, q.options) })),
    index: 0,
    tries: 0, // 이번 질문에서 틀린 횟수
    phase: 'listen', // listen → pick → (coach → pick) → repeat(따라서 말해요) → next
    coach: null,
    said: null, // "따라서 말해요"에 보여 줄 대답
    reveal: false, // 두 번 틀려서 좋은 대답을 보여 주는 중
    scores: [],
    done: false,
    passed: null,
  };
}

/**
 * 구두 면접 진행
 * - { type: 'heard' } 질문을 다 들음 → 고르기
 * - { type: 'pick', optionId } 보기 고르기 → 맞으면 따라서 말해요 / 아니면 알려 주고 한 번 더 / 두 번째도 아니면 좋은 대답 따라서 말해요
 * - { type: 'next' } 따라서 말한 뒤 [넘어가기] (화면이 10초를 지킴)
 */
export function interviewReducer(s, a) {
  if (!s || s.done) return s;
  const q = s.questions[s.index];
  switch (a.type) {
    case 'heard':
      return s.phase === 'listen' ? { ...s, phase: 'pick' } : s;
    case 'pick': {
      if (s.phase !== 'pick' && s.phase !== 'coach') return s;
      const opt = q.options.find((o) => o.id === a.optionId);
      if (!opt) return s;
      const good = q.options.find((o) => o.ok);
      if (opt.ok) return { ...s, phase: 'repeat', said: good.text, coach: null, earned: s.tries === 0 ? 2 : 1 };
      if (s.tries >= 1) return { ...s, tries: s.tries + 1, phase: 'repeat', said: good.text, coach: opt.coach, reveal: true, earned: 0 };
      return { ...s, tries: s.tries + 1, phase: 'coach', coach: opt.coach };
    }
    case 'next':
      return s.phase === 'repeat' ? advance(s, s.earned ?? 0) : s;
    default:
      return s;
  }
}

function advance(s, score) {
  const scores = [...s.scores, score];
  const base = { coach: null, said: null, reveal: false, earned: undefined };
  if (s.index + 1 >= s.questions.length) {
    const total = scores.reduce((x, y) => x + y, 0);
    return { ...s, ...base, scores, done: true, passed: total >= ORAL_PASS, total, phase: 'end' };
  }
  return { ...s, ...base, scores, index: s.index + 1, tries: 0, phase: 'listen' };
}

/** 면접 결과 한 줄 (기록·교사 화면용) */
export function interviewSummary(s) {
  return { mode: s.mode, passed: !!s.passed, total: s.total ?? null, firstTry: s.scores?.filter((x) => x === 2).length ?? 0, questions: s.questions?.length ?? 0 };
}
