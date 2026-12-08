// 오픈월드 면접 (OW5) — 선생님 확정: 가=구두 면접, 나=직무 수행 평가(작업표본), 다=면접 생략
// - 가 구두 면접: 면접관 질문 듣기 → 소리 내어 말하기 → 내가 한 말과 비슷한 카드 고르기
//   맞지 않는 답이면 면접관이 부드럽게 알려 주고 같은 질문을 한 번 더. 두 번째도 아니면 좋은 답을 보여 주고 다음 질문
// - 떨어져도 제안은 그대로: "한 번 더 연습하고 다시 도전해요" (탈락·벌 없음)
import { createRng, sample, shuffle } from './random.js';
import { timeWords } from './openWorld.js';
import { OW_JOBS, JOB_TYPES } from '../data/openWorld.js';

/** 지원 수준별 면접 방식 */
export const INTERVIEW_MODE = { ga: 'oral', na: 'sample', da: 'skip' };
export function interviewMode(level) {
  return INTERVIEW_MODE[level] ?? 'skip';
}

export const ORAL_PASS = 5; // 4문항 × 2점 중 5점 이상 (처음에 맞히면 2점, 다시 듣고 맞히면 1점)
export const SAMPLE_PASS = 70; // 작업표본 정확도 70점 이상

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

/** 상황 질문 묶음 (이 가운데 2개를 시드로 고름) */
const SITUATIONS = [
  (c) => ({
    id: 'why',
    prompt: `왜 ${c.companyName}에서 일하고 싶어요?`,
    options: [
      { id: 'good', text: `취업센터에서 ${c.jobName} 일을 배웠어요. 잘할 수 있어요.`, ok: true },
      { id: 'meh', text: '그냥요.', coach: '배운 일을 말하면 좋아요. "취업센터에서 배웠어요, 잘할 수 있어요"처럼요.' },
      { id: 'money', text: '돈을 많이 주세요.', coach: '먼저 내가 잘할 수 있는 일을 말해요. 시급은 근로 조건 카드에 있어요.' },
    ],
  }),
  (c) => ({
    id: 'late',
    prompt: '출근하다가 늦을 것 같으면 어떻게 해요?',
    options: [
      { id: 'good', text: `${c.personName}께 전화해서 미리 알려요.`, ok: true },
      { id: 'skip', text: '그냥 안 가요.', coach: '늦어도 꼭 알려야 해요. 회사 담당자에게 전화해서 미리 말해요.' },
      { id: 'silent', text: '늦게 가서 아무 말 안 해요.', coach: '기다리는 사람이 걱정해요. 늦을 것 같으면 전화로 미리 알려요.' },
    ],
  }),
  (c) => ({
    id: 'ask',
    prompt: '일하다가 모르는 것이 있으면 어떻게 해요?',
    options: [
      { id: 'good', text: '담당자에게 "이건 어떻게 해요?" 하고 물어봐요.', ok: true },
      { id: 'guess', text: '그냥 아무렇게나 해요.', coach: '모르면 물어보는 게 일을 잘하는 방법이에요.' },
      { id: 'leave', text: '일을 멈추고 집에 가요.', coach: '모르면 담당자에게 물어봐요. 알려 줄 거예요.' },
    ],
  }),
];

/**
 * 구두 면접 만들기: 인사 → 출근 시간 → 상황 2개 (모두 4문항), 보기 순서는 시드로 섞음
 * @param {{ offer, company, person, nickname, seed }} p
 */
export function createOralInterview({ offer, company, person, nickname = '', seed }) {
  const rng = createRng(`${seed}:interview`);
  const c = {
    companyName: company?.name ?? '회사',
    jobName: JOB_TYPES[offer.jobType]?.name ?? company?.job ?? '',
    personName: person?.name ?? '담당자님',
  };
  const time = timeWords(offer.startTime);
  const others = [...new Set(OW_JOBS.map((j) => j.startTime).filter((t) => timeWords(t) !== time))];
  const wrongTime = others.find((t) => (t >= '12:00') !== (offer.startTime >= '12:00')) ?? others[0] ?? '10:00';
  const questions = [
    {
      id: 'greet',
      prompt: '안녕하세요. 들어와서 앉으세요. 먼저 인사해 볼까요?',
      options: [
        { id: 'good', text: `안녕하세요. 지원자 ${nickname}입니다.`, ok: true },
        { id: 'short', text: '왔어요.', coach: `면접에서는 "안녕하세요, 지원자 ${nickname}입니다"라고 인사해요.` },
        { id: 'none', text: '(아무 말 없이 앉아요)', coach: '들어가면 먼저 인사해요. "안녕하세요"부터 말해요.' },
      ],
    },
    {
      id: 'time',
      prompt: `우리 ${c.companyName}${josa(c.companyName, '은', '는')} 몇 시까지 출근해야 할까요?`,
      options: [
        { id: 'good', text: `${time}까지 와요.`, ok: true },
        { id: 'wrong', text: `${timeWords(wrongTime)}까지 와요.`, coach: `근로 조건 카드를 다시 봐요. 출근 시간은 ${time}이에요.` },
        { id: 'dunno', text: '잘 모르겠어요.', coach: `출근 시간은 꼭 알아야 해요. ${time}까지예요.` },
      ],
    },
    ...sample(rng, SITUATIONS, 2).map((f) => f(c)),
  ];
  return {
    mode: 'oral',
    offerId: offer.id,
    questions: questions.map((q) => ({ ...q, options: shuffle(rng, q.options) })),
    index: 0,
    tries: 0, // 이번 질문에서 틀린 횟수
    phase: 'listen', // listen → speak → pick → (coach → pick) → next
    coach: null,
    reveal: false, // 두 번 틀리면 좋은 답을 보여 줌
    scores: [],
    done: false,
    passed: null,
  };
}

/**
 * 구두 면접 진행
 * - { type: 'heard' } 질문을 다 들음 → 말할 차례
 * - { type: 'spoke' } 다 말했어요 → 고르기
 * - { type: 'pick', optionId } 카드 고르기
 * - { type: 'next' } 좋은 답을 본 뒤 다음 질문으로
 */
export function interviewReducer(s, a) {
  if (!s || s.done) return s;
  const q = s.questions[s.index];
  switch (a.type) {
    case 'heard':
      return s.phase === 'listen' ? { ...s, phase: 'speak' } : s;
    case 'spoke':
      return s.phase === 'speak' ? { ...s, phase: 'pick' } : s;
    case 'pick': {
      if (s.phase !== 'pick' && s.phase !== 'coach') return s;
      if (s.reveal) return s;
      const opt = q.options.find((o) => o.id === a.optionId);
      if (!opt) return s;
      if (opt.ok) return advance(s, s.tries === 0 ? 2 : 1, { lastOk: true });
      if (s.tries >= 1) return { ...s, tries: s.tries + 1, phase: 'coach', coach: opt.coach, reveal: true };
      return { ...s, tries: s.tries + 1, phase: 'coach', coach: opt.coach };
    }
    case 'next':
      return s.reveal ? advance(s, 0, { lastOk: false }) : s;
    default:
      return s;
  }
}

function advance(s, score, extra) {
  const scores = [...s.scores, score];
  const index = s.index + 1;
  if (index >= s.questions.length) {
    const total = scores.reduce((x, y) => x + y, 0);
    return { ...s, ...extra, scores, index: s.index, done: true, passed: total >= ORAL_PASS, total, phase: 'end', coach: null, reveal: false };
  }
  return { ...s, ...extra, scores, index, tries: 0, phase: 'listen', coach: null, reveal: false };
}

/** 면접 결과 한 줄 (기록·교사 화면용) */
export function interviewSummary(s) {
  return { mode: s.mode, passed: !!s.passed, total: s.total ?? null, firstTry: s.scores?.filter((x) => x === 2).length ?? 0, questions: s.questions?.length ?? 0 };
}
