import { test } from 'node:test';
import assert from 'node:assert/strict';
import { defaultOpenWorld, normalizeOpenWorld, canEnterOpenWorld, makeDailySeed, startDay, setOpenWorldOverride } from '../../src/engine/openWorld.js';
import { migrate, makeBackup, readBackup, updateOpenWorld, createDefaultState, updateStudent, SCHEMA_VERSION } from '../../src/engine/records.js';
import { unlockRule } from '../../src/data/practice.js';
import { createDailyQuest, timeWords, hoursText, isAfternoon } from '../../src/engine/openWorld.js';
import { JOB_CENTER_ID, JOB_TYPES, OW_JOBS } from '../../src/data/openWorld.js';
import { owDayScenes, evaluateDay, applyDayResult, acceptOffer, nextTrainingJob } from '../../src/engine/openWorld.js';
import { growSkill, nextSkillGoal, generateOffers, withTraining, MAX_OFFERS } from '../../src/engine/openWorld.js';
import { MIN_WAGE, WAGE_YEAR } from '../../src/data/openWorld.js';
import { companies } from '../../src/data/world/companies.js';
import { routes } from '../../src/data/world/routes.js';
import { COMPANY_POOL } from '../../src/data/practice.js';
import { validateWorld } from '../../src/data/index.js';

test('일한 시간은 소수점 없이', () => {
  assert.deepEqual([4, 3.75, 3.5, 0.25, 0, 19.75].map(hoursText), ['4시간', '3시간 45분', '3시간 30분', '15분', '0시간', '19시간 45분']);
});

test('시간 말: 오전/오후', () => {
  assert.equal(timeWords('13:00'), '오후 1시');
  assert.equal(timeWords('09:30'), '오전 9시 30분');
  assert.equal(timeWords('12:00'), '오후 12시');
  assert.equal(timeWords('00:10'), '오전 12시 10분');
  assert.equal(isAfternoon('13:00'), true);
  assert.equal(isAfternoon('10:00'), false);
});

test('오픈월드 데이터가 실제 회사·노선과 맞음 (취업센터는 연습 출근 회사가 아님)', () => {
  for (const j of OW_JOBS) {
    assert.ok(companies.some((c) => c.id === j.companyId), j.companyId);
    assert.ok(JOB_TYPES[j.jobType], j.jobType);
  }
  for (const t of Object.values(JOB_TYPES)) assert.ok(companies.some((c) => c.id === t.companyId));
  const center = companies.find((c) => c.id === JOB_CENTER_ID);
  assert.ok(center?.openWorldOnly);
  const stops = routes.find((r) => r.id === center.routeId).directions[center.direction].stopIds;
  assert.ok(stops.indexOf(center.alightStopId) > stops.indexOf(center.boardStopId));
  assert.ok(!COMPANY_POOL.includes(JOB_CENTER_ID));
  assert.deepEqual(validateWorld(), []);
});

const qp = (ow, extra = {}) => ({ studentId: 's01', ow, companies, ...extra });

test('취업 전 퀘스트: 취업센터로 출근, 덜 배운 직무부터', () => {
  const q = createDailyQuest(qp(defaultOpenWorld()));
  assert.equal(q.kind, 'center');
  assert.equal(q.placeName, '햇살 취업센터');
  assert.deepEqual([q.day, q.attempt], [1, 1]);
  assert.equal(q.afternoon, false);
  assert.equal(q.firstDay, true);
  assert.equal(q.trainingJobType, 'packing');
  assert.match(q.todo[0], /오전 10시까지/);
  assert.equal(q.seed, makeDailySeed('s01', 1, 1));
  const ow = { ...defaultOpenWorld(), day: 1, skills: { packing: { level: 0, completed: 1, recentAcc: [] } } };
  assert.equal(createDailyQuest(qp(ow)).trainingJobType, 'library');
  assert.equal(nextTrainingJob(normalizeOpenWorld(ow)), 'library');
});

test('취업 후 퀘스트: 회사 고정 시간, 오후 회사는 afternoon, 다시 하기는 같은 날 다음 시도', () => {
  const ow = { ...defaultOpenWorld(), day: 3, attempt: 1, job: { companyId: 'byeolbit-cafe', jobType: 'cafe', startTime: '13:00', wage: 10320, hiredDay: 3 } };
  const q = createDailyQuest(qp(ow));
  assert.equal(q.kind, 'work');
  assert.equal(q.placeName, '별빛 카페');
  assert.equal(q.afternoon, true);
  assert.equal(q.timeText, '오후 1시');
  assert.equal(q.day, 4);
  assert.equal(q.firstDay, true);
  assert.equal(createDailyQuest(qp({ ...ow, day: 5 })).firstDay, false);
  assert.equal(createDailyQuest(qp({ ...ow, day: 5 })).startTime, '13:00', '날마다 같은 시간');
  const again = createDailyQuest(qp(ow, { retry: true }));
  assert.deepEqual([again.day, again.attempt], [3, 2]);
  assert.notEqual(again.seed, q.seed);
  const bakery = createDailyQuest(qp({ ...ow, job: { ...ow.job, companyId: 'sunshine-bakery', jobType: 'packing', startTime: '09:00' } }));
  assert.equal(bakery.afternoon, false);
});

test('모르는 회사에 취업해 있으면 취업센터 퀘스트로', () => {
  const ow = { ...defaultOpenWorld(), job: { companyId: 'ghost', jobType: 'x', startTime: '09:00' } };
  assert.equal(createDailyQuest(qp(ow)).kind, 'center');
});

test('하루 장면: 취업센터는 훈련, 회사는 출근·일·퇴근, 알람은 오픈월드 방식', () => {
  const center = createDailyQuest(qp(defaultOpenWorld()));
  const s = owDayScenes(center);
  assert.deepEqual(s.map((x) => x.scene), ['card', 'alarm', 'walk', 'busStop', 'busRide', 'work']);
  assert.equal(s[1].params.ow, true);
  assert.equal(s.at(-1).params.training, 'packing');
  const work = createDailyQuest(qp({ ...defaultOpenWorld(), job: { companyId: 'sunshine-bakery', jobType: 'packing', startTime: '09:00' } }));
  assert.deepEqual(owDayScenes(work, { alightWalk: true }).map((x) => x.scene).slice(-5), ['busRide', 'walk', 'clockIn', 'work', 'clockOut']);
});

test('하루 채점: 정시·너무 일찍·지각(일한 시간만큼)', () => {
  const quest = { startTime: '13:00', workHours: 4 };
  assert.equal(evaluateDay({ quest, arrival: 12 * 60 + 45 }).status, 'onTime');
  assert.equal(evaluateDay({ quest, arrival: 13 * 60 }).status, 'onTime');
  const early = evaluateDay({ quest, arrival: 9 * 60 + 20 });
  assert.deepEqual([early.status, early.missedCondition, early.workedHours], ['early', true, 4]);
  const late = evaluateDay({ quest, arrival: 13 * 60 + 30 });
  assert.deepEqual([late.status, late.lateMin, late.workedHours], ['late', 30, 3.5]);
  assert.equal(evaluateDay({ quest, arrival: 18 * 60 }).workedHours, 0);
  assert.equal(evaluateDay({ quest, arrival: 780, work: { wrongPlacements: 1, completedRounds: 2, rounds: 2 } }).workAcc, 90);
  assert.equal(evaluateDay({ quest, arrival: 780 }).workAcc, null);
});

test('하루 반영: 훈련 두 번이면 Lv.1 + 첫 제안 → 받아들이면 취업', () => {
  let ow = defaultOpenWorld();
  const day = (o) => createDailyQuest(qp(o));
  const onTime = (q) => evaluateDay({ quest: q, arrival: 9 * 60 + 50, work: { wrongPlacements: 0, completedRounds: 2, rounds: 2 } });
  // 1일: 빵 포장 1회
  let q = day(ow); let r = applyDayResult(ow, q, onTime(q));
  ow = r.ow;
  assert.deepEqual([ow.day, ow.centerAttendance, ow.trust, r.offer], [1, 1, 53, null]);
  // 2일: 도서 분류 1회 (덜 배운 것) — 아직 Lv.1 없음, 출석 2
  q = day(ow); assert.equal(q.trainingJobType, 'library'); r = applyDayResult(ow, q, onTime(q)); ow = r.ow;
  assert.equal(r.offer, null);
  // 3일: 학생이 빵 포장을 다시 고름 → 2회 → Lv.1 + 제안 (출석 3)
  q = day(ow); assert.equal(q.trainingJobType, 'cafe', '기본은 덜 배운 것');
  q = withTraining(q, 'packing'); assert.equal(q.trainingCompanyId, 'sunshine-bakery'); assert.match(q.todo[1], /빵 포장/);
  r = applyDayResult(ow, q, onTime(q)); ow = r.ow;
  assert.deepEqual(r.levelUp, { jobType: 'packing', level: 1 });
  assert.equal(r.offer.companyId, 'sunshine-bakery');
  assert.equal(r.offer.wage, 10320, '그해 최저임금');
  assert.equal(r.offer.startTime, '09:00');
  assert.equal(ow.offers.length, 1);
  // 4일째 또 와도 제안은 하나만
  q = day(ow); r = applyDayResult(ow, q, onTime(q));
  assert.equal(r.offer, null);
  assert.equal(r.ow.offers.length, 1);
  // 받아들이기
  const hired = acceptOffer(ow, ow.offers[0].id);
  assert.equal(hired.phase, 'employed');
  assert.deepEqual([hired.job.companyId, hired.job.startTime, hired.job.hiredDay], ['sunshine-bakery', '09:00', 3]);
  assert.equal(hired.offers.length, 0);
  const next = createDailyQuest(qp(hired));
  assert.deepEqual([next.kind, next.day, next.firstDay], ['work', 4, true]);
});

test('지각하면 신뢰도가 내려가고 기록에 조건 놓침', () => {
  const ow = defaultOpenWorld();
  const q = createDailyQuest(qp(ow));
  const r = applyDayResult(ow, q, evaluateDay({ quest: q, arrival: 10 * 60 + 20 }));
  assert.equal(r.ow.trust, 47);
  assert.equal(r.ow.weekLog[0].missedCondition, true);
  assert.equal(r.ow.weekLog[0].lateMin, 20);
});

test('기본값은 부를 때마다 새 객체 (같은 배열을 나눠 쓰지 않음)', () => {
  const a = defaultOpenWorld(); const b = defaultOpenWorld();
  a.offers.push(1); a.skills.x = 1;
  assert.deepEqual(b.offers, []); assert.deepEqual(b.skills, {});
  assert.equal(a.phase, 'unemployed'); assert.equal(a.trust, 50);
});

test('깨진 값을 고친다', () => {
  const offer = (id) => ({ id, companyId: 'byeolbit-cafe', jobType: 'cafe', startTime: '13:00' });
  const ow = normalizeOpenWorld({
    override: 'ghost', trust: 'abc', savings: -500, cardBalance: 2.6, day: -3,
    offers: [offer('o1'), offer('o1'), offer('o2'), offer('o3'), offer('o4'), { id: 'bad', companyId: 'x', jobType: 'y', startTime: '25:00' }],
    job: null, phase: 'employed',
    skills: { cafe: { level: 9, completed: -1, recentAcc: [10, 'x', 200, 50, 60, 70, 80] } },
    quests: { first_commute: 'done', bad: 'weird' }, badges: ['a', 'a', ''], strikes: 7,
    weekLog: [1, 2, 3, 4, 5, 6].map((day) => ({ day, onTime: true, workAcc: 90 })),
  });
  assert.equal(ow.override, 'auto');
  assert.equal(ow.trust, 50);
  assert.equal(ow.savings, 0);
  assert.equal(ow.cardBalance, 3);
  assert.equal(ow.day, 0);
  assert.deepEqual(ow.offers.map((o) => o.id), ['o1', 'o2', 'o3']);
  assert.equal(ow.phase, 'unemployed', '직장이 없으면 취업 전');
  assert.deepEqual(ow.skills.cafe, { level: 3, completed: 0, recentAcc: [100, 50, 60, 70, 80] });
  assert.deepEqual(ow.quests, { first_commute: 'done' });
  assert.deepEqual(ow.badges, ['a']);
  assert.equal(ow.strikes, 3);
  assert.deepEqual(ow.weekLog.map((d) => d.day), [2, 3, 4, 5, 6]);
});

test('직장이 있으면 취업 후, 오후 출근 시간도 저장', () => {
  const ow = normalizeOpenWorld({ phase: 'unemployed', job: { companyId: 'byeolbit-cafe', jobType: 'cafe', startTime: '13:00', wage: 10320 } });
  assert.equal(ow.phase, 'employed');
  assert.equal(ow.job.startTime, '13:00');
  assert.equal(normalizeOpenWorld({ job: { companyId: 'a', jobType: 'b', startTime: '9:00' } }).job, null);
});

const run = (at, companyId, errorFree = true, extra = {}) => ({ at, targetId: 'INT', level: 2, support: 'ga', companyId, errorFree, isFullSequence: true, ...extra });

test('입장: 자동은 통합 무오류 3판·회사 2곳', () => {
  const rule = unlockRule;
  const notYet = canEnterOpenWorld({ history: [run(1, 'a'), run(2, 'a')], support: 'ga', rule });
  assert.deepEqual([notYet.allowed, notYet.reason], [false, 'notYet']);
  const ok = canEnterOpenWorld({ history: [run(1, 'a'), run(2, 'a'), run(3, 'b')], support: 'ga', rule });
  assert.deepEqual([ok.allowed, ok.reason], [true, 'unlocked']);
  assert.equal(ok.progress.passes, 3);
  const excluded = canEnterOpenWorld({ history: [run(1, 'a'), run(2, 'a'), run(3, 'b', true, { excluded: true })], support: 'ga', rule });
  assert.equal(excluded.allowed, false);
});

test('입장: 선생님 열기·잠금, 규칙 밖 지원 수준', () => {
  const rule = unlockRule;
  const full = [run(1, 'a'), run(2, 'a'), run(3, 'b')];
  assert.deepEqual(canEnterOpenWorld({ history: [], support: 'da', rule }).reason, 'support');
  assert.deepEqual(canEnterOpenWorld({ history: [], support: 'da', override: 'open', rule }).allowed, true);
  const locked = canEnterOpenWorld({ history: full, support: 'ga', override: 'lock', rule });
  assert.deepEqual([locked.allowed, locked.reason], [false, 'lock']);
});

test('하루 시드: 다시 하기는 시드가 달라짐', () => {
  assert.equal(makeDailySeed('s01', 3, 1), makeDailySeed('s01', 3, 1));
  assert.notEqual(makeDailySeed('s01', 3, 1), makeDailySeed('s01', 3, 2));
  assert.notEqual(makeDailySeed('s01', 3, 1), makeDailySeed('s02', 3, 1));
  let ow = startDay(defaultOpenWorld());
  assert.deepEqual([ow.day, ow.attempt], [1, 1]);
  ow = startDay(ow, { retry: true });
  assert.deepEqual([ow.day, ow.attempt], [1, 2]);
  ow = startDay(ow);
  assert.deepEqual([ow.day, ow.attempt], [2, 1]);
  assert.deepEqual([startDay(defaultOpenWorld(), { retry: true }).day], [1], '처음에는 다시 하기도 1일째');
});

test('선생님 설정: 모르는 값은 자동', () => {
  assert.equal(setOpenWorldOverride(defaultOpenWorld(), 'open').override, 'open');
  assert.equal(setOpenWorldOverride(defaultOpenWorld(), 'x').override, 'auto');
});

test('저장 v1 → v2: 학생에 openWorld만 더하고 연습 기록은 그대로', () => {
  const records = [{ studentId: 'a', at: 1, targetId: 'INT', level: 2, total: 88, errorFree: true }, { studentId: 'a', at: 2, targetId: 'E1', level: 1, total: 70 }];
  const v1 = {
    schemaVersion: 1,
    students: [{ id: 'a', nickname: '가', level: 'ga', assignment: { targetId: 'INT', level: 2, cbm: true }, cbmPlan: { goal: { total: 90, byIndex: 10 }, phases: [] } }],
    records, checkpoints: { a: { runSpec: { dataVersion: 'x', companyId: 'blue-library', plan: {} }, scene: 'walk', sceneIndex: 2 } }, custom: null, activeStudentId: 'a',
  };
  const { state, migrated } = migrate(v1);
  assert.equal(SCHEMA_VERSION, 2);
  assert.equal(state.schemaVersion, 2);
  assert.equal(migrated, true);
  assert.deepEqual(state.records, records);
  assert.deepEqual(state.checkpoints, v1.checkpoints);
  assert.deepEqual(state.students[0].openWorld, defaultOpenWorld());
  assert.equal(state.students[0].assignment.cbm, true);
  assert.equal(state.students[0].cbmPlan.goal.total, 90);
  assert.equal(migrate(state).migrated, false);
});

test('백업 왕복과 학생 고치기에서 openWorld 유지', () => {
  let state = createDefaultState();
  state = updateOpenWorld(state, 's01', (ow) => ({ ...ow, savings: 5000, job: { companyId: 'byeolbit-cafe', jobType: 'cafe', startTime: '13:00', wage: 10320 } }));
  const back = readBackup(JSON.parse(JSON.stringify(makeBackup(state))));
  assert.equal(back.ok, true);
  assert.equal(back.state.students[0].openWorld.savings, 5000);
  assert.equal(back.state.students[0].openWorld.phase, 'employed');
  const renamed = updateStudent(back.state, 's01', { nickname: '새 이름' });
  assert.equal(renamed.students[0].openWorld.savings, 5000);
});

test('updateOpenWorld: 다른 학생은 안 바꾸고 깨진 결과는 고침', () => {
  const state = createDefaultState();
  const next = updateOpenWorld(state, 's01', (ow) => ({ ...ow, trust: 500, offers: 'x' }));
  assert.equal(next.students[0].openWorld.trust, 100);
  assert.deepEqual(next.students[0].openWorld.offers, []);
  assert.equal(next.students[1], state.students[1]);
});

test('알람(오픈월드): 맞출 시각을 미리 안 보여 주고, 틀리면 한 번만 다시 확인 → 두 번째는 그대로 저장', async () => {
  const { initAlarm, alarmReducer, alarmSummary } = await import('../../src/engine/homeE1.js');
  let s = initAlarm({ correctWake: 11 * 60, plan: {}, level: 'na', seed: 3, ow: true });
  assert.equal(s.showTargetBadge, false);
  s = alarmReducer(s, { type: 'SET_ENABLED', enabled: true });
  s = alarmReducer(s, { type: 'SET_TIME', minutes: 7 * 60 });
  s = alarmReducer(s, { type: 'SAVE' });
  assert.equal(s.done, false);
  assert.match(s.feedback, /퀘스트/);
  s = alarmReducer(s, { type: 'SAVE' });
  assert.equal(s.done, true);
  const sm = alarmSummary(s);
  assert.equal(sm.acceptedWrong, true);
  assert.equal(sm.alarmOffset, -240);
  let ok = initAlarm({ correctWake: 11 * 60, plan: {}, level: 'na', seed: 3, ow: true });
  ok = alarmReducer(alarmReducer(alarmReducer(ok, { type: 'SET_ENABLED', enabled: true }), { type: 'SET_TIME', minutes: 11 * 60 }), { type: 'SAVE' });
  assert.deepEqual([ok.done, alarmSummary(ok).alarmOffset, alarmSummary(ok).acceptedWrong], [true, 0, false]);
});

test('기술 성장: Lv.1 두 번, Lv.2는 다섯 번 + 정확도 75, 레벨은 안 내려감', () => {
  let sk = { level: 0, completed: 0, recentAcc: [] };
  assert.deepEqual(nextSkillGoal(sk), { level: 1, more: 2, acc: 0 });
  sk = growSkill(sk, 40); assert.equal(sk.level, 0);
  sk = growSkill(sk, 40); assert.equal(sk.level, 1);
  sk = growSkill(sk, 90); sk = growSkill(sk, 90); sk = growSkill(sk, 90);
  assert.equal(sk.completed, 5);
  assert.equal(sk.level, 1, '평균 70이라 아직 Lv.1');
  sk = growSkill(sk, 100); assert.equal(sk.level, 2, '최근 5번 평균 82');
  assert.equal(sk.recentAcc.length, 5);
  for (let i = 0; i < 3; i++) sk = growSkill(sk, 0);
  assert.equal(sk.level, 2, '못해도 내려가지 않음');
  assert.deepEqual(nextSkillGoal({ level: 3, completed: 12 }), null);
});

test('취업 제안: 초급은 Lv.1, 중급은 Lv.2 + 신뢰도 60, 같은 회사 두 번 없음, 최대 3개, 시급 상한', () => {
  const base = normalizeOpenWorld({ ...defaultOpenWorld(), trust: 50, skills: { packing: { level: 1, completed: 2, recentAcc: [] }, cafe: { level: 2, completed: 5, recentAcc: [] } } });
  let got = generateOffers(base, 5);
  assert.deepEqual(got.map((x) => x.companyId), ['sunshine-bakery'], '신뢰도 50이면 카페(중급)는 아직');
  got = generateOffers({ ...base, trust: 60 }, 5);
  assert.deepEqual(got.map((x) => x.companyId), ['sunshine-bakery', 'byeolbit-cafe']);
  const min = MIN_WAGE[WAGE_YEAR];
  assert.equal(got[0].wage, min);
  assert.equal(got[1].wage, min + 300);
  const capped = generateOffers({ ...base, trust: 60 }, 5, { jobs: OW_JOBS.map((j) => ({ ...j, wageBonus: 5000 })) });
  assert.ok(capped.every((x) => x.wage === min + 1000), '최저임금 + 1,000원까지');
  assert.ok(capped.every((x) => x.wage >= min), '최저임금 아래 없음');
  const had = { ...base, trust: 60, offers: [got[0]] };
  assert.deepEqual(generateOffers(had, 6).map((x) => x.companyId), ['byeolbit-cafe'], '이미 온 회사는 다시 안 옴');
  const all = normalizeOpenWorld({ ...defaultOpenWorld(), trust: 90, skills: Object.fromEntries(Object.keys(JOB_TYPES).map((k) => [k, { level: 2, completed: 5, recentAcc: [] }])) });
  assert.equal(generateOffers(all, 7).length, MAX_OFFERS);
  assert.equal(generateOffers({ ...all, job: { companyId: 'blue-library' } }, 7).length, 0, '취업 뒤에는 제안 없음');
  const three = { ...all, offers: generateOffers(all, 7) };
  const hired = acceptOffer(three, three.offers[1].id);
  assert.equal(hired.job.companyId, three.offers[1].companyId, '고른 제안으로 취업');
  assert.equal(hired.offers.length, 0, '나머지 제안은 정리');
});

test('취업 제안 안전망: 출석 3번인데 제안이 없으면 가장 많이 배운 직무의 회사', () => {
  const ow = normalizeOpenWorld({ ...defaultOpenWorld(), centerAttendance: 3, skills: { boxes: { level: 1, completed: 3, recentAcc: [] } } });
  const got = generateOffers(ow, 3);
  assert.equal(got.length, 1);
  assert.equal(got[0].companyId, 'green-logistics');
  assert.equal(generateOffers({ ...ow, centerAttendance: 2 }, 3).length, 0);
});

test('훈련 고르기: 취업센터 퀘스트만, 모르는 직무는 그대로', () => {
  const q = createDailyQuest(qp(defaultOpenWorld()));
  assert.equal(withTraining(q, 'boxes').trainingCompanyId, 'green-logistics');
  assert.equal(withTraining(q, 'nope'), q);
  const work = createDailyQuest(qp({ ...defaultOpenWorld(), job: { companyId: 'sunshine-bakery', jobType: 'packing', startTime: '09:00' } }));
  assert.equal(withTraining(work, 'boxes'), work);
});

test('다 수준은 취업센터까지만: 출석해도 취업 제안이 오지 않음 (선생님 결정 2026-12-09)', () => {
  const o = normalizeOpenWorld({ ...defaultOpenWorld(), day: 3, centerAttendance: 3, skills: { packing: { level: 1, completed: 3, recentAcc: [90] } } });
  const q = createDailyQuest(qp(o))
  const day = evaluateDay({ quest: q, arrival: 9 * 60 - 5, work: { wrongPlacements: 0, completedRounds: 2, rounds: 2 } });
  assert.ok(applyDayResult(o, q, day).offers.length > 0, '가·나는 제안이 옴');
  const da = applyDayResult(o, q, day, { centerOnly: true });
  assert.equal(da.offers.length, 0);
  assert.equal(da.ow.centerAttendance, 4, '출석·기술은 그대로 쌓임');
});
