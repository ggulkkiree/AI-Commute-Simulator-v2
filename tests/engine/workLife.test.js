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
  assert.deepEqual([r.payday.last, r.payday.hours, r.payday.pay], [true, 15.25, Math.round(15.25 * MIN)], '그만두는 날에도 일한 만큼은 받음');
  assert.deepEqual([r.payday.wageAfter, r.payday.promoted], [r.payday.wageBefore, null], '다음 주 시급·승급은 없음');
  assert.equal(o.savings, 5000 + r.payday.pay, '저축 그대로 + 일한 만큼');
  assert.equal(o.skills.packing.level, 2, '기술 그대로');

  // 주급날에 세 번째 지각: 올려 준 시급·승급을 보여 주고 바로 그만두게 하지 않음
  let w = hired({ strikes: 2, trust: 90, job: { companyId: 'sunshine-bakery', jobType: 'packing', startTime: '09:00', wage: MIN, hiredDay: 4, paidWeeks: 1 } });
  for (let d = 5; d <= 8; d++) w = applyWorkDay(w, day({ day: d }), MIN).ow;
  r = applyWorkDay(w, late(9), MIN);
  assert.ok(r.fired && r.payday.last);
  assert.deepEqual([r.payday.promoted, r.payday.wageAfter, r.payday.hours], [null, MIN, 19.75]);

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

// ---------- OW7 ----------
import { chargeCard, canDepart } from '../../src/engine/workLife.js';
import { generateOffers, recordInterview, withTraining } from '../../src/engine/openWorld.js';
import { CARD_RULES, RANKS } from '../../src/data/openWorld.js';

test('교통카드: 출근 날 요금 빠짐, 저축으로 충전(퀘스트·배지), 잔액 모자라면 출발 전에 충전', () => {
  const r = applyWorkDay(hired({ cardBalance: 10000 }), day({ day: 5 }), MIN);
  assert.equal(r.ow.cardBalance, 10000 - CARD_RULES.fare);
  const poor = hired({ cardBalance: 1000, savings: 5000 });
  const work = { kind: 'work' };
  assert.equal(canDepart(poor, work).support, true, '충전할 돈도 없으면 막지 않음');
  assert.deepEqual(canDepart(poor, { kind: 'center' }), { ok: true }, '취업센터 가는 날은 교통비 지원');
  const rich = hired({ cardBalance: 1000, savings: 50000 });
  assert.equal(canDepart(rich, work).ok, false);
  assert.equal(chargeCard(rich, 5000).ok, false, '정해진 금액만');
  assert.equal(chargeCard(poor, 10000).ok, false, '저축 모자람');
  const c = chargeCard(rich, 10000);
  assert.ok(c.ok && c.questDone);
  assert.deepEqual([c.ow.savings, c.ow.cardBalance, c.ow.quests.card_charge], [40000, 11000, 'done']);
  assert.ok(c.ow.badges.includes('card_charge'));
  assert.equal(canDepart(c.ow, work).ok, true);
});

test('승급: 주급 2주 + 노력 아님 + 신뢰도 60 → 정직원(시급 +300, 최저임금+1,000원까지), 선임은 6주 + 80', () => {
  let o = hired({ trust: 70 });
  let r;
  for (let d = 5; d <= 9; d++) { r = applyWorkDay(o, day({ day: d }), MIN); o = r.ow; }
  assert.equal(r.payday.promoted, null, '첫 주는 수습');
  for (let d = 10; d <= 14; d++) { r = applyWorkDay(o, day({ day: d }), MIN); o = r.ow; }
  assert.deepEqual(r.payday.promoted, { rank: 2, name: RANKS[1].name });
  assert.equal(o.job.rank, 2);
  assert.equal(o.job.wage, MIN + 200 + 200 + 300);
  assert.ok(r.newBadges.includes('rank_2'));
  // 신뢰도 모자라면 승급 없음
  let low = hired({ trust: 50 });
  for (let d = 5; d <= 14; d++) { r = applyWorkDay(low, day({ day: d }), MIN); low = r.ow; }
  assert.equal(low.job.rank, 1);
  // 상한
  let top = hired({ trust: 90, job: { companyId: 'sunshine-bakery', jobType: 'packing', startTime: '09:00', wage: MIN + 1000, hiredDay: 4, paidWeeks: 1 } });
  for (let d = 5; d <= 9; d++) { r = applyWorkDay(top, day({ day: d }), MIN); top = r.ow; }
  assert.equal(top.job.wage, MIN + 1000, '최저임금+1,000원을 넘지 않음');
});

test('이직 제안: 수습이면 없음, 정직원부터 지금 회사 빼고 옴, 받아들이면 수습부터·이직 배지', () => {
  const skills = { packing: { level: 2, completed: 6, recentAcc: [90] }, library: { level: 1, completed: 2, recentAcc: [90] } };
  const rookie = hired({ skills });
  assert.deepEqual(generateOffers(rookie, 6), []);
  const regular = hired({ skills, job: { companyId: 'sunshine-bakery', jobType: 'packing', startTime: '09:00', wage: MIN + 500, hiredDay: 4, rank: 2 } });
  const offers = generateOffers(regular, 20);
  assert.ok(offers.length > 0);
  assert.ok(offers.every((x) => x.transfer && x.companyId !== 'sunshine-bakery'));
  const moved = acceptOffer({ ...regular, offers }, offers[0].id);
  assert.equal(moved.job.companyId, offers[0].companyId);
  assert.equal(moved.job.rank, 1);
  assert.equal(moved.trust, regular.trust);
  assert.ok(moved.badges.includes('job_change'));
});

test('출근 달력 30일·면접 만점 배지', () => {
  const qp = (ow) => ({ studentId: 's01', ow, companies });
  let o = defaultOpenWorld();
  for (let i = 0; i < 32; i++) {
    const q = withTraining(createDailyQuest(qp(o)), 'packing');
    const start = Number(q.startTime.slice(0, 2)) * 60 + Number(q.startTime.slice(3));
    o = applyDayResult(o, q, evaluateDay({ quest: q, arrival: start + (i === 31 ? 10 : -5), work: { wrongPlacements: 0, completedRounds: 2, rounds: 2 } })).ow;
    if (o.job) o = { ...o, job: null, offers: [] };
  }
  assert.equal(o.attendance.length, 30);
  assert.deepEqual([o.attendance.at(-1).status, o.attendance.at(-1).kind, o.attendance.at(-1).lateMin], ['late', 'center', 10]);
  assert.equal(normalizeOpenWorld({ attendance: [{ day: 1, status: 'weird' }] }).attendance.length, 0);
  const p = recordInterview(defaultOpenWorld(), { companyId: 'blue-library', mode: 'oral', passed: true, total: 10 });
  assert.ok(p.badges.includes('interview_perfect'));
  assert.ok(!recordInterview(defaultOpenWorld(), { companyId: 'blue-library', mode: 'oral', passed: true, total: 9 }).badges.includes('interview_perfect'));
});
