// 오픈월드(M11) 학생 상태 — 순수 함수만. 저장은 records.js 학생 자리 안 openWorld (schemaVersion 2)
// 계획: docs/v3/GOAL.md M11, reviews/M11-plan-review.md, M11-plan-claude-notes.md
import { clamp } from './clamp.js';
import { unlockProgress } from './scoring.js';
import { JOB_CENTER_ID, JOB_TYPES, TRAINING_JOBS, OW_JOBS, MIN_WAGE, WAGE_YEAR, AFTERNOON_FROM, EARLY_OK_MIN, TRANSFER_FROM_RANK, CARD_RULES } from '../data/openWorld.js';
import { applyWorkDay, settleQuests, weekPay } from './workLife.js';
import { normalizeWorkLog, workEntry } from './workLog.js';

export const OW_OVERRIDES = ['auto', 'open', 'lock']; // 선생님: 자동(통합 무오류 3회) / 강제 열기 / 잠금
export const OW_PHASES = ['unemployed', 'employed']; // 취업 전(취업센터로 출근) / 취업 후(회사로 출근)
export const OFFER_TIERS = ['entry', 'mid', 'top'];
export const QUEST_STATES = ['pending', 'active', 'done'];
export const MAX_OFFERS = 3;
export const MAX_WEEK_LOG = 5;
export const MAX_STRIKES = 3;
export const MAX_ATTENDANCE = 30; // 출근 달력 (선생님 화면, OW7)
export const ATTEND_STATUS = ['onTime', 'early', 'late'];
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
    interviews: [], // 면접 기록 최근 10개 { day, companyId, mode, passed, total } (OW5)
    attendance: [], // 출근 기록 최근 30일 { day, kind: 'center'|'work', companyId, status, lateMin } (OW7)
    workLog: [], // 일을 한 번 할 때마다 한 줄 (선생님 화면, engine/workLog.js)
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
  return {
    companyId, jobType, rank: int(j.rank, 1, 3, 1), wage: int(j.wage, 0, 1000000, 0), startTime: j.startTime, hiredDay: int(j.hiredDay, 0, 100000, 0),
    days: int(j.days, 0, 100000, 0), // 이 회사에서 일한 날 (OW6)
    week: (Array.isArray(j.week) ? j.week : []).map(normalizeDayLog).filter(Boolean).slice(-MAX_WEEK_LOG), // 주급 받기 전 이번 주 근무
    paidWeeks: int(j.paidWeeks, 0, 10000, 0),
  };
}

function normalizeOffer(o) {
  if (!o || typeof o !== 'object') return null;
  const id = str(o.id);
  const companyId = str(o.companyId);
  const jobType = str(o.jobType);
  if (!id || !companyId || !jobType || !isTime(o.startTime)) return null;
  return { id, companyId, jobType, tier: OFFER_TIERS.includes(o.tier) ? o.tier : 'entry', wage: int(o.wage, 0, 1000000, 0), startTime: o.startTime, receivedDay: int(o.receivedDay, 0, 100000, 0), transfer: !!o.transfer };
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
    interviews: (Array.isArray(raw.interviews) ? raw.interviews : []).map(normalizeInterview).filter(Boolean).slice(-MAX_INTERVIEWS),
    attendance: (Array.isArray(raw.attendance) ? raw.attendance : []).map(normalizeAttend).filter(Boolean).slice(-MAX_ATTENDANCE),
    workLog: normalizeWorkLog(raw.workLog),
  };
}

function normalizeAttend(a) {
  if (!a || typeof a !== 'object' || !ATTEND_STATUS.includes(a.status)) return null;
  return { day: int(a.day, 0, 100000, 0), kind: a.kind === 'work' ? 'work' : 'center', companyId: str(a.companyId), status: a.status, lateMin: int(a.lateMin, 0, 24 * 60, 0) };
}

const MAX_INTERVIEWS = 10;
const INTERVIEW_MODES = ['oral', 'sample', 'skip'];
function normalizeInterview(x) {
  if (!x || typeof x !== 'object' || !str(x.companyId) || !INTERVIEW_MODES.includes(x.mode)) return null;
  return { day: int(x.day, 0, 100000, 0), companyId: str(x.companyId), mode: x.mode, passed: !!x.passed, total: x.total == null ? null : int(x.total, 0, 100, 0) };
}

/** 일 기록 남기기 — 선생님 화면용. 기술 레벨·신뢰도는 그대로 */
export function recordWork(raw, entry) {
  const o = normalizeOpenWorld(raw);
  return normalizeOpenWorld({ ...o, workLog: [...o.workLog, workEntry({ day: o.day, ...entry })] });
}

/** 면접 결과 남기기 (OW5) — 떨어져도 제안은 그대로 */
export function recordInterview(raw, entry) {
  const o = normalizeOpenWorld(raw);
  const perfect = entry.mode === 'oral' && entry.passed && entry.total === 10; // 면접 만점 배지 (OW7)
  return normalizeOpenWorld({ ...o, interviews: [...o.interviews, { day: o.day, ...entry }], badges: perfect ? [...o.badges, 'interview_perfect'] : o.badges });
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
/** 일한 시간: 3.75 → '3시간 45분' (소수점은 학생이 알기 어려움) */
export function hoursText(hours) {
  const min = Math.round((Number(hours) || 0) * 60);
  const rest = min % 60;
  return [min >= 60 || !rest ? `${Math.floor(min / 60)}시간` : '', rest ? `${rest}분` : ''].filter(Boolean).join(' ');
}

export function timeWords(hhmm) {
  if (!isTime(hhmm)) return '';
  const [h, m] = hhmm.split(':').map(Number);
  const pm = h >= 12;
  const h12 = h % 12 === 0 ? 12 : h % 12;
  return `${pm ? '오후' : '오전'} ${h12}시${m ? ` ${m}분` : ''}`;
}
export const isAfternoon = (hhmm, from = '12:00') => isTime(hhmm) && hhmm >= from;

const toMin = (hhmm) => { const [h, m] = hhmm.split(':').map(Number); return h * 60 + m; };

/** 오늘 배울 직무: 덜 배운 것부터 (같으면 목록 순서) */
export function nextTrainingJob(ow, trainingJobs = TRAINING_JOBS) {
  return [...trainingJobs].sort((a, b) => (ow.skills[a]?.completed ?? 0) - (ow.skills[b]?.completed ?? 0))[0];
}

/**
 * 오늘의 출근 퀘스트 (OW2·OW3)
 * - 퀘스트는 '다음에 할 날'(ow.day + 1). 같은 날 다시 하기(OW 다음 단계)는 attempt로
 * - 취업 전: 취업센터로 출근해서 직무 훈련 / 취업 후: 내 회사로 출근해서 일하기
 * - 출근 시간은 그 장소의 고정 시간(선생님 확정 2026-12-08). 오후면 afternoon=true → 카드에서 색·아이콘·소리로 강조
 * - firstDay: 그 직장 첫 출근(hiredDay 다음 날)이면 true
 * @param {{ studentId, ow, companies, jobs?, afternoonFrom? }} p  companies = world.companies (취업센터 포함)
 */
export function createDailyQuest({ studentId, ow: raw, companies, jobs = OW_JOBS, afternoonFrom = AFTERNOON_FROM, retry = false }) {
  const ow = normalizeOpenWorld(raw);
  const day = retry && ow.day > 0 ? ow.day : ow.day + 1;
  const attempt = retry && ow.day > 0 ? ow.attempt + 1 : 1;
  const job = ow.job;
  const company = job && companies.find((c) => c.id === job.companyId);
  const base = { id: `d${day}-t${attempt}`, day, attempt, seed: makeDailySeed(studentId, day, attempt) };
  if (!company) {
    const center = companies.find((c) => c.id === JOB_CENTER_ID);
    const startTime = center.startTimes[0];
    const trainingJobType = nextTrainingJob(ow);
    const t = JOB_TYPES[trainingJobType];
    return {
      ...base, kind: 'center', placeId: center.id, companyId: center.id, placeName: center.name, job: center.job, startTime,
      timeText: timeWords(startTime), afternoon: isAfternoon(startTime, afternoonFrom), firstDay: ow.centerAttendance === 0, workHours: 0,
      trainingJobType, trainingCompanyId: t.companyId,
      todo: [`${center.name}에 ${timeWords(startTime)}까지 가요`, `${t.icon} ${t.name} 일을 배워요`, '오늘 한 일을 확인해요'],
    };
  }
  const spec = jobs.find((j) => j.companyId === company.id);
  const startTime = job.startTime; // 취업할 때 정한 시간 (근로 조건 카드)
  return {
    ...base, kind: 'work', placeId: company.id, companyId: company.id, placeName: company.name, job: company.job, startTime,
    timeText: timeWords(startTime), afternoon: isAfternoon(startTime, afternoonFrom), firstDay: day <= job.hiredDay + 1,
    workHours: spec?.workHours ?? 4,
    todo: [`${company.name}에 ${timeWords(startTime)}까지 출근해요`, `${company.job} 일을 해요`, '퇴근해요'],
  };
}

/**
 * 하루 판의 장면 순서 (연습 실행기가 그대로 돌림)
 * 출근 카드 → 알람(퀘스트와 다르면 한 번만 다시 확인) → 걷기 → 정류장 → 버스 → (내린 곳 동네 지도가 있으면 걷기) → 훈련 또는 출근·일·퇴근
 */
export function owDayScenes(quest, { alightWalk = false, homeTrip = null } = {}) {
  const s = [
    { scene: 'card', rubricArea: 'time', params: { timePlan: 'A' } },
    { scene: 'alarm', rubricArea: 'time', params: { ow: true } },
    { scene: 'walk', rubricArea: 'walk', params: { from: 'home', to: 'board' } },
    { scene: 'busStop', rubricArea: 'board', params: { busCount: 3 } },
    { scene: 'busRide', rubricArea: 'alight' },
  ];
  if (alightWalk) s.push({ scene: 'walk', rubricArea: 'walk', params: { from: 'alight', to: 'company' } });
  if (quest.kind === 'center') s.push({ scene: 'work', rubricArea: 'work', params: { training: quest.trainingJobType } });
  else s.push({ scene: 'clockIn', rubricArea: 'work' }, { scene: 'work', rubricArea: 'work' }, { scene: 'clockOut', rubricArea: 'work' });
  // 퇴근길 버스 (OW8): 길 건너편 정류장 고르기(건너야 하는 곳만) → 집 가는 버스 → 집 앞에서 내리기
  if (quest.kind === 'work' && homeTrip) {
    if (homeTrip.crossStreet) s.push({ scene: 'homeSide', rubricArea: 'board', params: { home: true } });
    s.push({ scene: 'busStop', rubricArea: 'board', params: { home: true } }, { scene: 'busRide', rubricArea: 'alight', params: { home: true } });
  }
  return s.map((x) => ({ ...x, round: 1 }));
}

/**
 * 하루 결과 채점 (OW3): 도착 시각 vs 퀘스트 출근 시간
 * - 정시: 출근 시간 30분 전 ~ 정각 / 너무 일찍: 그보다 이름(벌 없음, 조건 놓침 기록) / 지각: 늦은 만큼 일한 시간이 줄어듦
 * @param {{ quest, arrival: number(분), work?: { wrongPlacements, completedRounds, rounds, timedOut } }} p
 */
export function evaluateDay({ quest, arrival, work = null }) {
  const startMin = toMin(quest.startTime);
  const diff = Math.round(arrival - startMin);
  const status = diff > 0 ? 'late' : diff < -EARLY_OK_MIN ? 'early' : 'onTime';
  const lateMin = Math.max(0, diff);
  const fullMin = (quest.workHours || 0) * 60;
  const workedHours = Math.max(0, Math.round((fullMin - lateMin) / 15) / 4);
  let workAcc = null;
  if (work) {
    const done = work.rounds ? Math.min(1, (work.completedRounds ?? 0) / work.rounds) : 1;
    workAcc = Math.round(Math.max(0, done * (1 - Math.min(5, work.wrongPlacements ?? 0) * 0.1) - (work.timedOut ? 0.1 : 0)) * 100);
  }
  return { arrival: Math.round(arrival), startMin, diff, status, lateMin, earlyMin: Math.max(0, -diff), workedHours, workAcc, missedCondition: status !== 'onTime' };
}

const TRUST_DELTA = { onTime: 3, early: 0, late: -3 };

/**
 * 하루 결과를 오픈월드 상태에 반영 + 첫 취업 제안
 * - 취업센터: 출석 +1, 배운 직무 +1 (2번 배우면 Lv.1)
 * - 첫 제안: 아무 직무 Lv.1 + 출석 2회, 또는 출석 3회면 무조건 (M11 계획)
 * @returns {{ ow, offer: object|null, levelUp: { jobType, level }|null }}
 */
// centerOnly: 다 수준은 오픈월드에서 취업센터(훈련)까지만 — 취업 제안이 오지 않음 (선생님 결정 2026-12-09)
export function applyDayResult(raw, quest, result, { jobs = OW_JOBS, wage = MIN_WAGE[WAGE_YEAR], centerOnly = false } = {}) {
  const o = normalizeOpenWorld(raw);
  const log = { day: quest.day, onTime: result.status === 'onTime', early: result.status === 'early', lateMin: result.lateMin, workedHours: result.workedHours, workAcc: result.workAcc ?? 0, missedCondition: result.missedCondition };
  let next = { ...o, day: quest.day, attempt: quest.attempt, trust: Math.min(100, Math.max(0, o.trust + TRUST_DELTA[result.status])), weekLog: [...o.weekLog, log].slice(-MAX_WEEK_LOG) };
  // 기술: 취업센터 훈련이든 회사 근무든 그 직무를 한 번 더 한 것 (OW4)
  const jt = quest.kind === 'center' ? quest.trainingJobType : o.job?.jobType;
  let levelUp = null;
  if (jt) {
    const sk = o.skills[jt] ?? { level: 0, completed: 0, recentAcc: [] };
    const grown = growSkill(sk, result.workAcc ?? 0);
    if (grown.level > sk.level) levelUp = { jobType: jt, level: grown.level };
    next = { ...next, skills: { ...o.skills, [jt]: grown } };
  }
  if (quest.kind === 'center') next = { ...next, centerAttendance: o.centerAttendance + 1 };
  // 출근 달력 (OW7, 선생님 화면)
  next = { ...next, attendance: [...o.attendance, { day: quest.day, kind: quest.kind === 'work' ? 'work' : 'center', companyId: quest.placeId ?? '', status: result.status, lateMin: result.lateMin }].slice(-MAX_ATTENDANCE) };
  // 회사 근무: 주급·주간 평가·근태 경고·해고·정착 퀘스트 (OW6)
  let work = { payday: null, warning: null, fired: null, questsDone: [], newBadges: [] };
  if (quest.kind === 'work' && o.job && quest.placeId === o.job.companyId) {
    work = applyWorkDay(next, log, wage);
    next = work.ow;
  }
  // 퇴근길 버스 (OW8): 탔으면 요금, 집 앞에서 잘 내렸으면 퀘스트·배지
  const home = quest.kind === 'work' && result.home ? result.home : null;
  if (home) {
    const newB = [];
    let quests = next.quests;
    if (home.rode && CARD_RULES.homeFare) next = { ...next, cardBalance: Math.max(0, next.cardBalance - CARD_RULES.fare) };
    if (home.ok && next.quests.commute_home !== 'done') { quests = settleQuests(next.quests, ['commute_home']); work = { ...work, questsDone: [...work.questsDone, 'commute_home'] }; }
    if (home.ok && !next.badges.includes('commute_home')) newB.push('commute_home');
    next = { ...next, quests, badges: [...next.badges, ...newB] };
    work = { ...work, newBadges: [...(work.newBadges ?? []), ...newB] };
  }
  // 해고된 날은 제안 없음. 일하는 중이면 이직 제안은 주급날에만 (날마다 우편함이 차지 않게, OW7)
  const offers = centerOnly || work.fired || (next.job && !work.payday) ? [] : generateOffers(next, quest.day, { jobs, wage });
  const kept = work.fired ? next.offers.map((x) => ({ ...x, transfer: false })) : next.offers; // 그만두게 되면 남은 이직 제안은 보통 취업 제안
  next = { ...next, offers: [...kept, ...offers] };
  return { ow: normalizeOpenWorld(next), offer: offers[0] ?? null, offers, levelUp, payday: work.payday, warning: work.warning, fired: work.fired, questsDone: work.questsDone, newBadges: work.newBadges ?? [] };
}

/** 기술 레벨 (내려가지 않음): Lv.1 = 2번, Lv.2 = 5번 + 최근 정확도 평균 75, Lv.3 = 10번 + 85 (M11 계획) */
export const SKILL_RULES = [
  { level: 1, completed: 2, acc: 0 },
  { level: 2, completed: 5, acc: 75 },
  { level: 3, completed: 10, acc: 85 },
];
const avg = (a) => (a.length ? a.reduce((s, x) => s + x, 0) / a.length : 0);
export function growSkill(sk, acc) {
  const completed = (sk?.completed ?? 0) + 1;
  const recentAcc = [...(sk?.recentAcc ?? []), acc].slice(-5);
  let level = sk?.level ?? 0;
  for (const r of SKILL_RULES) if (completed >= r.completed && avg(recentAcc) >= r.acc) level = Math.max(level, r.level);
  return { level, completed, recentAcc };
}
/** 다음 레벨까지 남은 것 (훈련 카드에 '앞으로 N번') */
export function nextSkillGoal(sk) {
  const r = SKILL_RULES.find((x) => x.level > (sk?.level ?? 0));
  return r ? { level: r.level, more: Math.max(0, r.completed - (sk?.completed ?? 0)), acc: r.acc } : null;
}

/** 제안 등급별 조건: 그 회사 직무의 기술 레벨 + 신뢰도 */
export const OFFER_RULES = { entry: { level: 1, trust: 0 }, mid: { level: 2, trust: 60 }, top: { level: 3, trust: 80 } };

/**
 * 하루가 끝날 때 새로 오는 취업 제안 (OW4) — 취업 전에만 (이직 제안은 OW7)
 * - 조건을 채운 회사마다 하나씩, 우편함은 3개까지, 이미 온 회사는 다시 안 옴
 * - 안전망: 출석 3번인데 받을 제안이 없으면 가장 많이 배운 직무의 초급 회사 제안
 * - 시급: 최저임금 + 회사 우대(wageBonus), 최저임금+1,000원을 넘지 않음 (선생님 확정)
 */
export function generateOffers(ow, day, { jobs = OW_JOBS, wage = MIN_WAGE[WAGE_YEAR] } = {}) {
  // 이직 제안 (OW7): 정직원부터, 지금 회사는 빼고, 안전망 없음
  const transfer = !!ow.job;
  if (transfer && (ow.job.rank ?? 1) < TRANSFER_FROM_RANK) return [];
  const room = MAX_OFFERS - ow.offers.length;
  if (room <= 0) return [];
  const have = new Set(ow.offers.map((x) => x.companyId));
  if (transfer) have.add(ow.job.companyId);
  const make = (spec) => ({ id: `offer-d${day}-${spec.companyId}`, companyId: spec.companyId, jobType: spec.jobType, tier: spec.tier, wage: Math.min(wage + 1000, wage + (spec.wageBonus ?? 0)), startTime: spec.startTime, receivedDay: day, transfer });
  const ok = jobs.filter((j) => {
    const rule = OFFER_RULES[j.tier] ?? OFFER_RULES.entry;
    return !have.has(j.companyId) && (ow.skills[j.jobType]?.level ?? 0) >= rule.level && ow.trust >= rule.trust;
  });
  const out = ok.slice(0, room).map(make);
  if (!transfer && !out.length && ow.offers.length === 0 && ow.centerAttendance >= 3) {
    const best = Object.entries(ow.skills).sort((a, b) => b[1].completed - a[1].completed)[0]?.[0];
    // 배운 직무의 회사로 (중급 회사여도 안전망이니 조건 없이), 배운 게 없으면 초급 회사
    const spec = jobs.find((j) => j.jobType === best && j.tier === 'entry') ?? jobs.find((j) => j.jobType === best) ?? jobs.find((j) => j.tier === 'entry');
    out.push(make(spec));
  }
  return out;
}

/** 훈련할 직무를 학생이 고름 (취업센터 퀘스트) */
export function withTraining(quest, jobType) {
  const t = JOB_TYPES[jobType];
  if (quest.kind !== 'center' || !t) return quest;
  return { ...quest, trainingJobType: jobType, trainingCompanyId: t.companyId, todo: [quest.todo[0], `${t.icon} ${t.name} 일을 배워요`, ...quest.todo.slice(2)] };
}

/** 제안 받아들이기 → 취업 (면접은 OW5에서 이 앞에 끼움) */
export function acceptOffer(raw, offerId) {
  const o = normalizeOpenWorld(raw);
  const offer = o.offers.find((x) => x.id === offerId);
  if (!offer) return o;
  const moving = !!o.job; // 이직 (OW7): 직급은 수습부터, 신뢰도·저축·기술은 그대로
  return normalizeOpenWorld({
    ...o,
    savings: o.savings + (moving ? weekPay(o.job.week ?? [], o.job.wage).pay : 0), // 옮기기 전에 일한 날의 돈은 꼭 받음
    job: { companyId: offer.companyId, jobType: offer.jobType, rank: 1, wage: offer.wage, startTime: offer.startTime, hiredDay: o.day },
    offers: [], // 한 곳에 취업하면 나머지 제안은 정리
    badges: [...o.badges, 'first_job', ...(moving ? ['job_change'] : [])],
    quests: settleQuests(o.quests), // 정착 퀘스트 열기 (OW6) — 다시 취업해도 끝낸 퀘스트는 그대로
    strikes: 0,
  });
}

/** 제안 거절 (OW7, 이직 제안): 우편함에서 지움 */
export function declineOffer(raw, offerId) {
  const o = normalizeOpenWorld(raw);
  return { ...o, offers: o.offers.filter((x) => x.id !== offerId) };
}

export const setOpenWorldOverride = (ow, override) => ({ ...normalizeOpenWorld(ow), override: OW_OVERRIDES.includes(override) ? override : 'auto' });
