// 직장 생활 (OW6): 주급·주간 평가·시급 오르내림·근태 경고·해고·정착 퀘스트 — 순수 함수 (openWorld.js의 applyDayResult가 부름)
// 규칙 숫자는 data/openWorld.js WORK_RULES / SETTLE_QUESTS
import { WORK_RULES, SETTLE_QUESTS } from '../data/openWorld.js';

const avg = (a) => (a.length ? a.reduce((s, x) => s + x, 0) / a.length : 0);

/** 한 주(5일) 평가: 우수 / 좋음 / 노력 */
export function weekGrade(week, rules = WORK_RULES) {
  const onTime = week.filter((d) => d.onTime).length;
  const acc = Math.round(avg(week.map((d) => d.workAcc ?? 0)));
  const g = rules.grades.find((x) => onTime >= x.minOnTime && acc >= x.minAcc) ?? rules.grades.at(-1);
  return { ...g, onTime, acc, days: week.length };
}

/** 새 시급: 한 칸씩 오르내리되 최저임금 ~ 최저임금+1,000원 안 (선생님 확정: 최저임금 아래 없음) */
export function nextWage(wage, grade, minWage, rules = WORK_RULES) {
  const w = wage + grade.wageDelta * rules.wageStep;
  return Math.min(minWage + rules.wageCapAboveMin, Math.max(minWage, w));
}

/** 주급 = 그날그날 일한 시간 × 시급 (지각한 날은 일한 시간만큼) */
export function weekPay(week, wage) {
  const hours = week.reduce((s, d) => s + (d.workedHours ?? 0), 0);
  return { hours, pay: Math.round(hours * wage) };
}

/** 정착 퀘스트 상태 고치기: 앞의 것이 끝나야 다음 것이 열림, later(아직 없는 기능)는 pending 그대로 */
export function settleQuests(quests = {}, done = []) {
  const q = { ...quests };
  for (const id of done) q[id] = 'done';
  let opened = false;
  for (const s of SETTLE_QUESTS) {
    if (q[s.id] === 'done') continue;
    if (s.later) { q[s.id] = 'pending'; continue; }
    q[s.id] = opened ? 'pending' : 'active';
    opened = true;
  }
  return q;
}

/**
 * 회사 근무 하루 반영 (취업 상태에서만)
 * @param {object} o 정규화된 openWorld (하루 공통 반영 뒤)
 * @param {object} log 오늘 기록 { day, onTime, early, lateMin, workedHours, workAcc, missedCondition }
 * @param {number} minWage 그해 최저임금
 * @returns {{ ow, payday, warning, fired, questsDone: string[] }}
 */
export function applyWorkDay(o, log, minWage, rules = WORK_RULES) {
  let job = { ...o.job, days: (o.job.days ?? 0) + 1, week: [...(o.job.week ?? []), log] };
  let strikes = o.strikes;
  let { savings, trust } = o;
  const questsDone = [];
  if (job.days === 1) questsDone.push('first_work');
  const late = log.lateMin > 0;
  if (late) strikes += 1;

  let payday = null;
  if (job.week.length >= rules.payEveryDays) {
    const grade = weekGrade(job.week, rules);
    const { hours, pay } = weekPay(job.week, job.wage);
    const wage = nextWage(job.wage, grade, minWage, rules);
    const clean = job.week.every((d) => !(d.lateMin > 0));
    if (clean) { strikes = Math.max(0, strikes - rules.cleanWeekForgives); questsDone.push('clean_week'); }
    savings += pay;
    payday = { week: (job.paidWeeks ?? 0) + 1, hours, pay, wageBefore: job.wage, wageAfter: wage, grade, clean, savings };
    job = { ...job, wage, week: [], paidWeeks: (job.paidWeeks ?? 0) + 1 };
    questsDone.push('first_pay');
  }
  const goal = SETTLE_QUESTS.find((s) => s.id === 'save_goal')?.goal;
  if (goal && savings >= goal) questsDone.push('save_goal');

  let fired = null;
  let warning = null;
  if (strikes >= rules.fireAt) {
    fired = { companyId: job.companyId, days: job.days, strikes };
    trust = Math.max(0, trust - rules.firedTrustDrop);
    job = null;
    strikes = 0;
  } else if (late && strikes >= rules.warnAt) {
    warning = { strikes, left: rules.fireAt - strikes };
  }
  // 퀘스트는 그 일이 일어나면 끝남 (차례가 아니어도). '지금 할 퀘스트'는 아직 안 끝난 첫 번째
  const finished = [...new Set(questsDone)].filter((id) => o.quests[id] !== 'done');
  const quests = settleQuests(o.quests, finished);
  return {
    ow: { ...o, job, strikes, savings, trust, quests, badges: fired ? o.badges : [...o.badges, ...(payday && payday.week === 1 ? ['first_pay'] : [])] },
    payday,
    warning,
    fired,
    questsDone: finished,
  };
}
