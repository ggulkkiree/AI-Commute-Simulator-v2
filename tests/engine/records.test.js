import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createDefaultState, migrate, routineTotal, updateStudent, addStudent, SCHEMA_VERSION } from '../../src/engine/records.js';
import { planCommute } from '../../src/engine/commutePlan.js';
import { world } from '../../src/data/index.js';

test('기본 상태: 학생 5명, 학생마다 설정이 따로 있다', () => {
  const s = createDefaultState(1);
  assert.equal(s.schemaVersion, SCHEMA_VERSION);
  assert.equal(s.students.length, 5);
  for (const st of s.students) {
    assert.ok(['ga', 'na', 'da'].includes(st.level));
    assert.ok(st.sensory && typeof st.sensory.speechRate === 'number');
    assert.ok(st.routine.length > 0);
  }
  assert.deepEqual(s.checkpoints, {});
});

test('학생마다 아침 루틴 합계가 달라 답이 다르다', () => {
  const totals = createDefaultState().students.map((s) => routineTotal(s.routine));
  assert.ok(new Set(totals).size >= 3);
});

test('저장 값이 없으면 새로 시작, 깨진 값이면 기본값으로', () => {
  assert.equal(migrate(null).state.students.length, 5);
  const bad = migrate('garbage');
  assert.equal(bad.state.students.length, 5);
  assert.ok(bad.problems.length > 0);
});

test('알 수 없는 값은 고쳐서 읽는다', () => {
  const { state } = migrate({
    schemaVersion: 1,
    device: { pinHash: 42, maxVolume: 5 },
    students: [{ id: 'x', nickname: 'A', level: 'zz', routine: [{ activityId: 'nope', minutes: 3 }, { activityId: 'wash', minutes: 999 }], sensory: { speechRate: 0.2 }, timing: 'fast' }],
    checkpoints: { x: { scene: 'busStop' }, ghost: { scene: 'x' } },
    activeStudentId: 'ghost',
  });
  const s = state.students[0];
  assert.equal(state.device.pinHash, null);
  assert.equal(state.device.maxVolume, 1);
  assert.equal(s.level, 'na');
  assert.deepEqual(s.routine, [{ activityId: 'wash', minutes: 60 }]);
  assert.equal(s.sensory.speechRate, 0.7);
  assert.equal(s.timing, 'normal');
  assert.deepEqual(Object.keys(state.checkpoints), ['x']); // 없는 학생의 이어하기는 버림
  assert.equal(state.activeStudentId, null);
});

test('학생 id 중복은 하나만 남긴다', () => {
  const { state, problems } = migrate({ schemaVersion: 1, students: [{ id: 'a' }, { id: 'a' }] });
  assert.equal(state.students.length, 1);
  assert.ok(problems.some((p) => p.includes('중복')));
});

test('학생 하나만 고치면 다른 학생 설정은 그대로', () => {
  const s0 = createDefaultState();
  const s1 = updateStudent(s0, 's02', { level: 'da', sensory: { reduceMotion: true } });
  assert.equal(s1.students[1].level, 'da');
  assert.equal(s1.students[1].sensory.reduceMotion, true);
  assert.equal(s1.students[1].sensory.speechRate, 1); // 나머지 감각 설정 유지
  assert.deepEqual(s1.students[0], s0.students[0]);
});

test('학생 추가: 겹치지 않는 id', () => {
  const s = addStudent(createDefaultState(), '새 친구');
  assert.equal(s.students.length, 6);
  assert.equal(s.students[5].nickname, '새 친구');
  assert.equal(new Set(s.students.map((x) => x.id)).size, 6);
});

test('출근 계획(방식 A): 실제 버스 시각에 맞춰 기상·출발 시각을 정한다', () => {
  const p = planCommute(world, { companyId: 'sunshine-bakery', startTime: 9 * 60, routineMinutes: 50 });
  // 회사에 출근 시각 - 여유(10분)보다 늦게 도착하면 안 된다
  assert.ok(p.companyArrival <= 9 * 60 - 10);
  // 정류장에는 버스보다 3분 먼저
  assert.equal(p.busArrival - p.atStop, 3);
  assert.equal(p.atStop - p.leaveHome, p.walkToStop);
  assert.equal(p.leaveHome - p.wakeUp, 50);
  assert.equal(p.busNumber, '200');
  assert.equal(p.headsign, '햇살마을');
});

test('출근 계획: 준비 시간이 긴 학생은 더 일찍 일어난다', () => {
  const a = planCommute(world, { companyId: 'sunshine-bakery', startTime: 9 * 60, routineMinutes: 30 });
  const b = planCommute(world, { companyId: 'sunshine-bakery', startTime: 9 * 60, routineMinutes: 60 });
  assert.equal(a.leaveHome, b.leaveHome);
  assert.equal(a.wakeUp - b.wakeUp, 30);
});

test('출근 계획: 첫차보다 이른 출근은 오류', () => {
  assert.throws(() => planCommute(world, { companyId: 'sunshine-bakery', startTime: 5 * 60, routineMinutes: 30 }));
});
