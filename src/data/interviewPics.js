// 면접 대답 그림 (2026-12-24): 글을 못 읽어도 네 대답이 저마다 무슨 말인지 그림으로 보이게
// 그림은 말의 뜻만 보여 줌 — 맞고 틀림은 알려 주지 않음 (✓·✕ 같은 표시 없음)
// 시각을 묻는 질문(time)은 시계, 하는 일(job)은 그 회사 건물 → scenes/openWorld/OwInterview.jsx
import { ownPic } from './briefing.js';

const ANSWER = {
  greet: { good: 'greet', sit: 'tidy-seat', bus: 'bus', now: 'ontime' },
  why: { good: 'work', any: 'any', teacher: 'teacher-says', dunno: 'dunno' },
  job: { dunno: 'dunno' },
  late: { good: 'call', after: 'ask', silent: 'sneak-late', home: 'stay-home' },
  ask: { good: 'ask', wait: 'rest', guess: 'work', skip: 'arms-crossed' },
  done: { good: 'ask', wait: 'rest', home: 'backhome', later: 'bye' },
  mistake: { good: 'tell-mistake', hide: 'hide', later: 'bye', blame: 'blame' },
  danger: { good: 'danger-stop', keep: 'work', alone: 'sweep', pass: 'walk' },
  sick: { good: 'tell-sick', endure: 'endure', leave: 'backhome', later: 'bye' },
};

/** 대답 하나의 그림 이름 (images/cards). 인사와 일하기는 그 회사 그림으로 */
export const answerImg = (questionId, optionId, companyId) => {
  const pic = ANSWER[questionId]?.[optionId];
  return pic ? ownPic(pic, companyId) : null;
};
