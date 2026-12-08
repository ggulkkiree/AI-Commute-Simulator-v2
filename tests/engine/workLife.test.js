import { test } from 'node:test';
import assert from 'node:assert/strict';
import { weekGrade, nextWage, weekPay, settleQuests, applyWorkDay } from '../../src/engine/workLife.js';
import { defaultOpenWorld, normalizeOpenWorld, acceptOffer, applyDayResult, evaluateDay, createDailyQuest } from '../../src/engine/openWorld.js';
import { WORK_RULES, SETTLE_QUESTS, MIN_WAGE, WAGE_YEAR } from '../../src/data/openWorld.js';
import { companies } from '../../src/data/world/companies.js';

const MIN = MIN_WAGE[WAGE_YEAR];
const day = (over = {}) => ({ day: 1, onTime: true, early: false, lateMin: 0, workedHours: 4, workAcc: 90, missedCondition: false, ...over });

test('주간 평가: 우수(5일 정시 + 85↑) / 좋음(정시 4일↑ + 70↑) / 노력', () => {
  assert.equal(weekGrade([1, 2, 3, 4, 5].map(() => day())).id, 'great');
  assert.equal(weekGrade([1, 2, 3, 4, 5].map((i) => day(i === 1 ? { onTime: false, lateMin: 10 } : {}))).id, 'good');
  assert.equal(weekGrade([1, 2, 3, 4, 5].map(() => day({ workAcc: 60 }))).id, 'effort');
  assert.equal(weekGrade([1, 2, 3, 4, 5].map((i) => day(i <= 2 ? { onTime: false, lateMin: 5 } : {}))).id, 'effort');
});

test('시급: 한 칸(200원)씩 오르내리고 최저임금 ~ +1,000원 안 (최저임금 아래 없음)', () => {
  const [great, good, effort] = WORK_RULES.grades;
  assert.equal(nextWage(MIN, great, MIN), MIN + 200);
  assert.equal(nextWage(MIN, good, MIN), MIN);
  assert.equal(nextWage(MIN, effort, MIN), MIN, '최저임금 아래로 안 내려감');
  assert.equal(nextWage(MIN + 900, great, MIN), MIN + 1000, '+1,000원까지만');
  assert.equal(nextWage(MIN + 1000, effort, MIN), MIN + 800);
});

test('주급 = 일한 시간 × 시급 (지각한 날은 일한 만큼만)', () => {
  const week = [day(), day(), day({ workedHours: 3.5, lateMin: 30, onTime: false }), day(), day()];
  assert.deepEqual(weekPay(week, 10000), { hours: 19.5, pay: 195000 });
});

test('정착 퀘스트: 안 끝난 첫 번째가 지금 할 것, 나중 기능은 잠김, 순서와 상관없이 끝남', () => {
  const q = settleQuests({});
  assert.equal(q.first_work, 'active');
  assert.equal(q.first_pay, 'pending');
  assert.equal(q.card_charge, 'pending');
  const q2 = settleQuests(q, ['first_work', 'first_pay']);
  assert.deepEqual([q2.first_work, q2.clean_week, q2.first_pay, q2.save_goal], ['done', 'active', 'done', 'pending']);
  assert.ok(SETTLE_QUESTS.filter((s) => s.later).every((s) => q2[s.id] === 'pending'));
});

const hired = (over = {}) => normalizeOpenWorld({ ...defaultOpenWorld(), day: 5, trust: 70, quests: settleQuests({}),
  job: { companyId: 'sunshine-bakery', jobType: 'packing', startTime: '09:00', wage: MIN, hiredDay: 4 }, ...over });

test('근무 5일 → 주급·평가·시급, 첫 출근·지각 없는 한 주·첫 주급 퀘스트', () => {
  let o = hired();
  let r = applyWorkDay(o, day({ day: 5 }), MIN);
  assert.deepEqual(r.questsDone, ['first_work']);
  assert.equal(r.payday, null);
  o = r.ow;
  for (let d = 6; d <= 9; d++) { r = applyWorkDay(o, day({ day: d }), MIN); o = r.ow; }
  assert.ok(r.payday);
  assert.deepEqual([r.payday.week, r.payday.hours, r.payday.pay, r.payday.grade.id, r.payday.wageAfter], [1, 20, 20 * MIN, 'great', MIN + 200]);
  assert.deepEqual(r.questsDone.sort(), ['clean_week', 'first_pay']);
  assert.equal(o.savings, 20 * MIN);
  assert.equal(o.job.week.length, 0, '새 주 시작');
  assert.equal(o.job.wage, MIN + 200);
  assert.equal(o.quests.save_goal, 'active', '첫 주급 206,400원 < 30만 원 — 다음 목표');
  for (let d = 10; d <= 14; d++) { r = applyWorkDay(o, day({ day: d }), MIN); o = r.ow; }
  assert.ok(r.questsDone.includes('save_goal'), '두 번째 주급으로 30만 원');
  assert.equal(r.payday.wageBefore, MIN + 200, '오른 시급으로 계산');
  assert.ok(o.badges.includes('first_pay'));
});

test('근태: 지각 = 경고 1, 2번이면 알림, 3번이면 해고 → 취업센터 (기술·저축 그대로), 지각 없는 주는 경고 1 줄어듦', () => {
  let o = hired({ savings: 5000, skills: { packing: { level: 2, completed: 6, recentAcc: [90] } } });
  const late = (d) => day({ day: d, onTime: false, lateMin: 15, workedHours: 3.75 });
  let r = applyWorkDay(o, late(5), MIN); o = r.ow;
  assert.deepEqual([o.strikes, r.warning], [1, null]);
  r = applyWorkDay(o, late(6), MIN); o = r.ow;
  assert.deepEqual(r.warning, { strikes: 2, left: 1 });
  r = applyWorkDay(o, day({ day: 7 }), MIN); o = r.ow;
  assert.equal(r.warning, null, '정시 날은 알림 없음');
  r = applyWorkDay(o, late(8), MIN); o = r.ow;
  assert.ok(r.fired);
  assert.equal(o.job, null);
  assert.equal(o.strikes, 0);
  assert.equal(o.trust, 60, '신뢰도 −10');
  assert.equal(o.savings, 5000, '저축 그대로');
  assert.equal(o.skills.packing.level, 2, '기술 그대로');

  let c = hired({ strikes: 1 });
  for (let d = 5; d <= 9; d++) { r = applyWorkDay(c, day({ day: d }), MIN); c = r.ow; }
  assert.equal(c.strikes, 0, '지각 없는 한 주 → 경고 1 줄어듦');
  assert.equal(day().early, false);
  const early = applyWorkDay(hired(), day({ onTime: false, early: true, missedCondition: true }), MIN);
  assert.equal(early.ow.strikes, 0, '너무 일찍은 경고 아님');
});

test('하루 반영과 이어짐: 회사 출근 날만 주급·근태, 해고된 날은 제안 없음, 다음 날은 취업센터 퀘스트', () => {
  const qp = (ow) => ({ studentId: 's01', ow, companies });
  let o = acceptOffer({ ...hired({ job: null, offers: [{ id: 'o1', companyId: 'sunshine-bakery', jobType: 'packing', tier: 'entry', wage: MIN, startTime: '09:00', receivedDay: 4 }], day: 4, strikes: 2, quests: settleQuests({}, ['first_work']), skills: { packing: { level: 3, completed: 12, recentAcc: [95] } } }) }, 'o1');
  assert.equal(o.strikes, 0, '새로 취업하면 경고 0');
  assert.equal(o.quests.first_work, 'done', '전에 끝낸 퀘스트는 그대로');
  const lateDay = (ow) => { const q = createDailyQuest(qp(ow)); return applyDayResult(ow, q, evaluateDay({ quest: q, arrival: 9 * 60 + 20, work: { wrongPlacements: 0, completedRounds: 2, rounds: 2 } })); };
  let r;
  for (let i = 0; i < 3; i++) { r = lateDay(o); o = r.ow; }
  assert.ok(r.fired);
  assert.deepEqual(r.offers, [], '해고된 날은 제안 없음');
  assert.equal(createDailyQuest(qp(o)).kind, 'center');
  const center = createDailyQuest(qp(o));
  const next = applyDayResult(o, center, evaluateDay({ quest: center, arrival: 9 * 60 + 50, work: { wrongPlacements: 0, completedRounds: 2, rounds: 2 } }));
  assert.ok(next.offers.length > 0, '다음 날 취업센터에 가면 배운 기술로 다시 제안');
  assert.equal(next.payday, null);
});
