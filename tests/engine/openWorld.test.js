import { test } from 'node:test';
import assert from 'node:assert/strict';
import { defaultOpenWorld, normalizeOpenWorld, canEnterOpenWorld, makeDailySeed, startDay, setOpenWorldOverride } from '../../src/engine/openWorld.js';
import { migrate, makeBackup, readBackup, updateOpenWorld, createDefaultState, updateStudent, SCHEMA_VERSION } from '../../src/engine/records.js';
import { unlockRule } from '../../src/data/practice.js';
import { createDailyQuest, timeWords, isAfternoon } from '../../src/engine/openWorld.js';
import { JOB_CENTER, JOB_TYPES, OW_JOBS } from '../../src/data/openWorld.js';
import { companies } from '../../src/data/world/companies.js';
import { routes } from '../../src/data/world/routes.js';

test('시간 말: 오전/오후', () => {
  assert.equal(timeWords('13:00'), '오후 1시');
  assert.equal(timeWords('09:30'), '오전 9시 30분');
  assert.equal(timeWords('12:00'), '오후 12시');
  assert.equal(timeWords('00:10'), '오전 12시 10분');
  assert.equal(isAfternoon('13:00'), true);
  assert.equal(isAfternoon('10:00'), false);
});

test('오픈월드 데이터가 실제 회사·노선과 맞음', () => {
  for (const j of OW_JOBS) {
    assert.ok(companies.some((c) => c.id === j.companyId), j.companyId);
    assert.ok(JOB_TYPES[j.jobType], j.jobType);
  }
  const stops = routes.find((r) => r.id === JOB_CENTER.routeId).directions[JOB_CENTER.direction].stopIds;
  assert.ok(stops.indexOf(JOB_CENTER.boardStopId) >= 0);
  assert.ok(stops.indexOf(JOB_CENTER.alightStopId) > stops.indexOf(JOB_CENTER.boardStopId), '취업센터는 타는 곳 다음 정류장');
});

const qp = (ow) => ({ studentId: 's01', ow, companies, jobs: OW_JOBS, center: JOB_CENTER });

test('취업 전 퀘스트: 취업센터로 출근', () => {
  const q = createDailyQuest(qp(defaultOpenWorld()));
  assert.equal(q.kind, 'center');
  assert.equal(q.placeName, '햇살 취업센터');
  assert.equal(q.day, 1);
  assert.equal(q.afternoon, false);
  assert.equal(q.firstDay, true);
  assert.match(q.todo[0], /오전 10시까지/);
  assert.equal(q.seed, makeDailySeed('s01', 1, 1));
});

test('취업 후 퀘스트: 회사 고정 시간, 오후 회사는 afternoon', () => {
  const ow = { ...defaultOpenWorld(), day: 4, attempt: 2, job: { companyId: 'byeolbit-cafe', jobType: 'cafe', startTime: '13:00', wage: 10320, hiredDay: 3 } };
  const q = createDailyQuest(qp(ow));
  assert.equal(q.kind, 'work');
  assert.equal(q.placeName, '별빛 카페');
  assert.equal(q.afternoon, true);
  assert.equal(q.timeText, '오후 1시');
  assert.equal(q.firstDay, true);
  assert.equal(q.seed, makeDailySeed('s01', 4, 2));
  const q2 = createDailyQuest(qp({ ...ow, day: 6 }));
  assert.equal(q2.firstDay, false);
  assert.equal(q2.startTime, '13:00', '날마다 같은 시간');
  const bakery = createDailyQuest(qp({ ...ow, job: { ...ow.job, companyId: 'sunshine-bakery', jobType: 'packing', startTime: '09:00' } }));
  assert.equal(bakery.afternoon, false);
});

test('모르는 회사에 취업해 있으면 취업센터 퀘스트로', () => {
  const ow = { ...defaultOpenWorld(), job: { companyId: 'ghost', jobType: 'x', startTime: '09:00' } };
  assert.equal(createDailyQuest(qp(ow)).kind, 'center');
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
    records, checkpoints: { a: { runSpec: { dataVersion: 'x' }, sceneIndex: 2 } }, custom: null, activeStudentId: 'a',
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
