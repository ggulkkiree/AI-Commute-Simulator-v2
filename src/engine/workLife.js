// 직장 생활 (OW6): 주급·주간 평가·시급 오르내림·근태 경고·해고·정착 퀘스트 — 순수 함수 (openWorld.js의 applyDayResult가 부름)
// 규칙 숫자는 data/openWorld.js WORK_RULES / SETTLE_QUESTS
import { WORK_RULES, SETTLE_QUESTS, RANKS, CARD_RULES } from '../data/openWorld.js';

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
  let { savings, trust, cardBalance } = o;
  const questsDone = [];
  const badges = [];
  cardBalance = Math.max(0, cardBalance - CARD_RULES.fare); // 출근 버스 요금 (OW7)
  if (job.days === 1) questsDone.push('first_work');
  const late = log.lateMin > 0;
  if (late) strikes += 1;
  const out = strikes >= rules.fireAt; // 오늘로 그만두게 됨

  let payday = null;
  if (out) { // 그만두는 날: 한 주를 못 채웠어도 일한 만큼은 꼭 받음. 다음 주 시급·승급은 없음 (2026-12-24)
    const { hours, pay } = weekPay(job.week, job.wage);
    savings += pay;
    if (pay > 0) payday = { week: (job.paidWeeks ?? 0) + 1, hours, pay, wageBefore: job.wage, wageAfter: job.wage, grade: weekGrade(job.week, rules), clean: false, savings, promoted: null, last: true };
  } else if (job.week.length >= rules.payEveryDays) {
    const grade = weekGrade(job.week, rules);
    const { hours, pay } = weekPay(job.week, job.wage);
    const wage = nextWage(job.wage, grade, minWage, rules);
    const clean = job.week.every((d) => !(d.lateMin > 0));
    if (clean) { strikes = Math.max(0, strikes - rules.cleanWeekForgives); questsDone.push('clean_week'); badges.push('clean_week'); }
    if (grade.id === 'great') badges.push('week_great');
    savings += pay;
    const paidWeeks = (job.paidWeeks ?? 0) + 1;
    // 승급 (OW7): 주급 받은 주 수 + 이번 주 평가가 '노력'이 아님 + 신뢰도 → 시급 +300 (최저임금+1,000원까지)
    const nr = RANKS.find((x) => x.rank === (job.rank ?? 1) + 1);
    const promoted = nr && paidWeeks >= nr.needWeeks && grade.id !== 'effort' && trust >= nr.minTrust ? nr : null;
    const wage2 = promoted ? Math.min(minWage + rules.wageCapAboveMin, wage + promoted.wageUp) : wage;
    payday = { week: paidWeeks, hours, pay, wageBefore: job.wage, wageAfter: wage2, grade, clean, savings, promoted: promoted ? { rank: promoted.rank, name: promoted.name } : null };
    job = { ...job, wage: wage2, week: [], paidWeeks, rank: promoted ? promoted.rank : job.rank };
    questsDone.push('first_pay');
    badges.push('first_pay');
    if (promoted) badges.push(`rank_${promoted.rank}`);
  }
  const goal = SETTLE_QUESTS.find((s) => s.id === 'save_goal')?.goal;
  if (goal && savings >= goal) { questsDone.push('save_goal'); badges.push('save_goal'); }

  let fired = null;
  let warning = null;
  if (out) {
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
    ow: { ...o, job, strikes, savings, trust, cardBalance, quests, badges: [...new Set([...o.badges, ...badges])] },
    newBadges: badges.filter((b) => !o.badges.includes(b)),
    payday,
    warning,
    fired,
    questsDone: finished,
  };
}

/** 교통카드 충전 (OW7): 저축에서 카드로 옮김. 저축이 모자라면 못 함 */
export function chargeCard(o, amount) {
  if (!CARD_RULES.chargeUnits.includes(amount) || o.savings < amount) return { ok: false, ow: o };
  const done = o.quests.card_charge !== 'done';
  return {
    ok: true,
    ow: { ...o, savings: o.savings - amount, cardBalance: o.cardBalance + amount, quests: settleQuests(o.quests, ['card_charge']), badges: [...new Set([...o.badges, 'card_charge'])] },
    questDone: done,
  };
}

/**
 * 출발해도 되는지 (OW7): 회사 가는 날 카드 잔액이 요금보다 적으면 먼저 충전
 * 저축으로도 충전할 수 없으면(가장 작은 충전 금액보다 적음) 막지 않음 — 학생이 갇히지 않게
 */
export function canDepart(o, quest) {
  if (quest.kind !== 'work') return { ok: true };
  const need = CARD_RULES.fare * (CARD_RULES.homeFare ? 2 : 1); // 출근 + 퇴근 (OW8)
  if (o.cardBalance >= need) return { ok: true, need };
  if (o.savings < Math.min(...CARD_RULES.chargeUnits)) return { ok: true, support: true, need };
  return { ok: false, reason: 'card', need };
}