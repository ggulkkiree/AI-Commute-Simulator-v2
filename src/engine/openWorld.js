// 오픈월드(M11) 학생 상태 — 순수 함수만. 저장은 records.js 학생 자리 안 openWorld (schemaVersion 2)
// 계획: docs/v3/GOAL.md M11, reviews/M11-plan-review.md, M11-plan-claude-notes.md
import { clamp } from './clamp.js';
import { unlockProgress } from './scoring.js';

export const OW_OVERRIDES = ['auto', 'open', 'lock']; // 선생님: 자동(통합 무오류 3회) / 강제 열기 / 잠금
export const OW_PHASES = ['unemployed', 'employed']; // 취업 전(취업센터로 출근) / 취업 후(회사로 출근)
export const OFFER_TIERS = ['entry', 'mid', 'top'];
export const QUEST_STATES = ['pending', 'active', 'done'];
export const MAX_OFFERS = 3;
export const MAX_WEEK_LOG = 5;
export const MAX_STRIKES = 3;
const MAX_MONEY = 10_000_000;

export function defaultOpenWorld() {
  return {
    override: 'auto',
    phase: 'unemployed',
    day: 0,
    attempt: 0,
    trust: 50,
    savings: 0,
    cardBalance: 10000,
    centerAttendance: 0,
    skills: {},   // { [jobType]: { level 0~3, completed, recentAcc[] } }
    job: null,    // { companyId, jobType, rank 1~3, wage, startTime, hiredDay }
    offers: [],   // 우편함 제안 최대 3개
    quests: {},   // 정착 퀘스트 { [id]: 'pending'|'active'|'done' }
    weekLog: [],  // 이번 주 하루 기록 최대 5개
    badges: [],
    strikes: 0,   // 근태 경고 (해고 규칙은 OW6)
  };
}

const TIME_RE = /^([01]\d|2[0-3]):[0-5]\d$/; // 오픈월드는 오후 출근도 허용
export const isTime = (t) => typeof t === 'string' && TIME_RE.test(t);
const int = (v, lo, hi, d) => Math.round(clamp(v, lo, hi, d));
const str = (v, max = 40) => (typeof v === 'string' ? v.trim().slice(0, max) : '');

function normalizeSkill(s) {
  return {
    level: int(s?.level, 0, 3, 0),
    completed: int(s?.completed, 0, 100000, 0),
    recentAcc: (Array.isArray(s?.recentAcc) ? s.recentAcc : [])
      .map((x) => clamp(x, 0, 100, null)).filter((x) => x !== null).slice(-5),
  };
}

function normalizeJob(j) {
  if (!j || typeof j !== 'object') return null;
  const companyId = str(j.companyId);
  const jobType = str(j.jobType);
  if (!companyId || !jobType || !isTime(j.startTime)) return null;
  return { companyId, jobType, rank: int(j.rank, 1, 3, 1), wage: int(j.wage, 0, 1000000, 0), startTime: j.startTime, hiredDay: int(j.hiredDay, 0, 100000, 0) };
}

function normalizeOffer(o) {
  if (!o || typeof o !== 'object') return null;
  const id = str(o.id);
  const companyId = str(o.companyId);
  const jobType = str(o.jobType);
  if (!id || !companyId || !jobType || !isTime(o.startTime)) return null;
  return { id, companyId, jobType, tier: OFFER_TIERS.includes(o.tier) ? o.tier : 'entry', wage: int(o.wage, 0, 1000000, 0), startTime: o.startTime, receivedDay: int(o.receivedDay, 0, 100000, 0) };
}

function normalizeDayLog(d) {
  if (!d || typeof d !== 'object') return null;
  return {
    day: int(d.day, 0, 100000, 0),
    onTime: Boolean(d.onTime),
    early: Boolean(d.early),
    lateMin: int(d.lateMin, 0, 24 * 60, 0),
    workedHours: clamp(d.workedHours, 0, 24, 0),
    workAcc: clamp(d.workAcc, 0, 100, 0),
    missedCondition: Boolean(d.missedCondition),
  };
}

/** 저장값을 고친다. 모르는 값·깨진 값은 기본값으로 */
export function normalizeOpenWorld(raw) {
  const d = defaultOpenWorld();
  if (!raw || typeof raw !== 'object') return d;
  const skills = {};
  if (raw.skills && typeof raw.skills === 'object' && !Array.isArray(raw.skills)) {
    for (const [k, v] of Object.entries(raw.skills)) if (str(k)) skills[str(k)] = normalizeSkill(v);
  }
  const seenOffer = new Set();
  const offers = (Array.isArray(raw.offers) ? raw.offers : []).map(normalizeOffer)
    .filter((o) => o && !seenOffer.has(o.id) && seenOffer.add(o.id)).slice(0, MAX_OFFERS);
  const quests = {};
  if (raw.quests && typeof raw.quests === 'object' && !Array.isArray(raw.quests)) {
    for (const [k, v] of Object.entries(raw.quests)) if (str(k) && QUEST_STATES.includes(v)) quests[str(k)] = v;
  }
  const job = normalizeJob(raw.job);
  return {
    override: OW_OVERRIDES.includes(raw.override) ? raw.override : d.override,
    phase: job ? 'employed' : 'unemployed', // 직장이 있는지로 맞춤
    day: int(raw.day, 0, 100000, 0),
    attempt: int(raw.attempt, 0, 1000, 0),
    trust: int(raw.trust, 0, 100, d.trust),
    savings: int(raw.savings, 0, MAX_MONEY, 0),
    cardBalance: int(raw.cardBalance, 0, MAX_MONEY, d.cardBalance),
    centerAttendance: int(raw.centerAttendance, 0, 100000, 0),
    skills,
    job,
    offers,
    quests,
    weekLog: (Array.isArray(raw.weekLog) ? raw.weekLog : []).map(normalizeDayLog).filter(Boolean).slice(-MAX_WEEK_LOG),
    badges: [...new Set((Array.isArray(raw.badges) ? raw.badges : []).map((b) => str(b)).filter(Boolean))],
    strikes: int(raw.strikes, 0, MAX_STRIKES, 0),
  };
}

/**
 * 오픈월드에 들어갈 수 있나
 * - open: 선생님이 열어 줌(다 수준 등) / lock: 선생님이 잠금
 * - auto: 해금 규칙의 지원 수준이 아니면 막힘(선생님이 열어야 함), 맞으면 통합 무오류 판 수로
 * @returns { allowed, reason: 'open'|'lock'|'support'|'unlocked'|'notYet', progress }
 */
export function canEnterOpenWorld({ history = [], support, override = 'auto', rule }) {
  const progress = unlockProgress(history, rule);
  if (override === 'open') return { allowed: true, reason: 'open', progress };
  if (override === 'lock') return { allowed: false, reason: 'lock', progress };
  if (!rule.support.includes(support)) return { allowed: false, reason: 'support', progress };
  return progress.unlocked ? { allowed: true, reason: 'unlocked', progress } : { allowed: false, reason: 'notYet', progress };
}

/** 하루 시드: 같은 날 다시 하기는 시도 번호가 달라 버스 순서·사건을 외울 수 없음 */
export const makeDailySeed = (studentId, day, attempt) => `ow-${studentId}-d${day}-t${attempt}`;

/** 하루 시작: 새 날이면 day+1·attempt 1, 다시 하기면 같은 날 attempt+1 */
export function startDay(ow, { retry = false } = {}) {
  const o = normalizeOpenWorld(ow);
  return retry && o.day > 0 ? { ...o, attempt: o.attempt + 1 } : { ...o, day: o.day + 1, attempt: 1 };
}

/** '13:00' → '오후 1시', '09:30' → '오전 9시 30분' (말과 글 모두에 씀) */
export function timeWords(hhmm) {
  if (!isTime(hhmm)) return '';
  const [h, m] = hhmm.split(':').map(Number);
  const pm = h >= 12;
  const h12 = h % 12 === 0 ? 12 : h % 12;
  return `${pm ? '오후' : '오전'} ${h12}시${m ? ` ${m}분` : ''}`;
}
export const isAfternoon = (hhmm, from = '12:00') => isTime(hhmm) && hhmm >= from;

/**
 * 오늘의 출근 퀘스트 (OW2)
 * - 취업 전: 취업센터로 출근해서 직무 훈련 / 취업 후: 내 회사로 출근해서 일하기
 * - 출근 시간은 그 장소의 고정 시간(선생님 확정 2026-12-08). 오후면 afternoon=true → 카드에서 색·아이콘·소리로 강조
 * - firstDay: 그 직장 첫 출근(hiredDay 다음 날)이면 true → "새 회사 첫 출근" 안내
 * @param {{ studentId, ow, companies, jobs, center, afternoonFrom? }} p
 * @returns {{ id, day, attempt, seed, kind: 'center'|'work', placeId, placeName, job, startTime, timeText, afternoon, firstDay, workHours, todo: string[] }}
 */
export function createDailyQuest({ studentId, ow: raw, companies, jobs, center, afternoonFrom = '12:00' }) {
  const ow = normalizeOpenWorld(raw);
  const day = Math.max(1, ow.day);
  const attempt = Math.max(1, ow.attempt);
  const job = ow.job;
  const company = job && companies.find((c) => c.id === job.companyId);
  const base = { id: `d${day}-t${attempt}`, day, attempt, seed: makeDailySeed(studentId, day, attempt) };
  if (!company) {
    const startTime = center.startTime;
    return {
      ...base, kind: 'center', placeId: center.id, placeName: center.name, job: center.job, startTime,
      timeText: timeWords(startTime), afternoon: isAfternoon(startTime, afternoonFrom), firstDay: ow.centerAttendance === 0, workHours: 0,
      todo: [`${center.name}에 ${timeWords(startTime)}까지 가요`, '일을 배워요 (직무 훈련)', '집에 돌아와요'],
    };
  }
  const spec = jobs.find((j) => j.companyId === company.id);
  const startTime = job.startTime; // 취업할 때 정한 시간 (근로 조건 카드)
  return {
    ...base, kind: 'work', placeId: company.id, placeName: company.name, job: company.job, startTime,
    timeText: timeWords(startTime), afternoon: isAfternoon(startTime, afternoonFrom), firstDay: day <= job.hiredDay + 1,
    workHours: spec?.workHours ?? 4,
    todo: [`${company.name}에 ${timeWords(startTime)}까지 출근해요`, `${company.job} 일을 해요`, '퇴근해요'],
  };
}

export const setOpenWorldOverride = (ow, override) => ({ ...normalizeOpenWorld(ow), override: OW_OVERRIDES.includes(override) ? override : 'auto' });
