import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createDefaultState, migrate, routineTotal, updateStudent, addStudent, newNickname, removeStudents, SCHEMA_VERSION, makeBackup, readBackup, backupFileName } from '../../src/engine/records.js';
import { AVATAR_PRESETS, AVATAR_PARTS } from '../../src/engine/avatar.js';
import { avatarSvg, avatarUrl } from '../../src/ui/avatarArt.js';
import { planCommute, tryPlanCommute } from '../../src/engine/commutePlan.js';
import { clamp } from '../../src/engine/records.js';
import { world } from '../../src/data/index.js';

test('목소리: 기본·옛 저장·잘못된 값은 ai, 학생별 선택과 백업을 유지', () => {
  assert.ok(createDefaultState().students.every((s) => s.sensory.voice === 'ai'));
  assert.equal(addStudent(createDefaultState(), '새 학생').students.at(-1).sensory.voice, 'ai');
  for (const value of [undefined, null, '', 'robot', 1, {}, 'ai', 'device']) {
    const { state } = migrate({ schemaVersion: 2, students: [{ id: 'a', sensory: { voice: value } }, { id: 'b' }] });
    assert.equal(state.students[0].sensory.voice, value === 'device' ? 'device' : 'ai');
    assert.equal(state.students[1].sensory.voice, 'ai');
  }
  let state = updateStudent(createDefaultState(), 's01', { sensory: { voice: 'device' } });
  state = updateStudent(state, 's01', { sensory: { speechRate: 0.8 } });
  assert.equal(state.students[0].sensory.voice, 'device');
  assert.equal(state.students[1].sensory.voice, 'ai');
  assert.equal(state.students[0].sensory.speechRate, 0.8);
  assert.deepEqual(readBackup(JSON.parse(JSON.stringify(makeBackup(state)))).state.students.map((s) => s.sensory), state.students.map((s) => s.sensory));
});

test('글자 크기: 기본·옛 저장·알 수 없는 값은 보통, 세 가지 크기는 유지', () => {
  assert.ok(createDefaultState().students.every((s) => s.sensory.textSize === 'normal'));
  assert.equal(addStudent(createDefaultState(), '새 학생').students.at(-1).sensory.textSize, 'normal');
  for (const value of [undefined, null, '', 'huge', 1, {}, 'normal', 'large', 'xlarge']) {
    const expected = ['normal', 'large', 'xlarge'].includes(value) ? value : 'normal';
    const raw = { schemaVersion: 2, students: [{ id: 'a', sensory: { textSize: value } }, { id: 'b' }] };
    const { state } = migrate(raw);
    assert.equal(state.students[0].sensory.textSize, expected);
    assert.equal(state.students[1].sensory.textSize, 'normal');
  }
});

test('글자 크기: 학생별 변경·부분 설정 유지·백업 왕복', () => {
  let s = updateStudent(createDefaultState(), 's01', { sensory: { textSize: 'xlarge' } });
  s = updateStudent(s, 's02', { sensory: { textSize: 'large' } });
  s = updateStudent(s, 's01', { sensory: { highContrast: true } });
  assert.deepEqual(s.students.slice(0, 3).map((x) => x.sensory.textSize), ['xlarge', 'large', 'normal']);
  assert.equal(s.students[0].sensory.highContrast, true);
  assert.equal(s.students[0].sensory.speechRate, 1);
  const restored = readBackup(JSON.parse(JSON.stringify(makeBackup(s)))).state;
  assert.deepEqual(restored.students.map((x) => x.sensory), s.students.map((x) => x.sensory));
  assert.equal(updateStudent(s, 's01', { sensory: { textSize: 'invalid' } }).students[0].sensory.textSize, 'normal');
});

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
  assert.deepEqual(Object.keys(state.checkpoints), []); // 깨졌거나 없는 학생의 이어하기는 버림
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

test('백업: 만들고 읽으면 학생·설정이 그대로 돌아온다', () => {
  const s0 = updateStudent(createDefaultState(1), 's03', { level: 'da' });
  const json = JSON.parse(JSON.stringify(makeBackup(s0, 123)));
  const r = readBackup(json, 456);
  assert.equal(r.ok, true);
  assert.equal(r.state.students.find((s) => s.id === 's03').level, 'da');
  assert.equal(r.summary.students, 5);
  assert.equal(r.summary.exportedAt, 123);
});

test('백업: 다른 파일은 거절', () => {
  assert.equal(readBackup({ hello: 1 }).ok, false);
  assert.equal(readBackup(null).ok, false);
  assert.equal(readBackup({ app: 'other', state: {} }).ok, false);
});

test('백업 파일 이름', () => {
  assert.equal(backupFileName(new Date(2026, 11, 5)), 'haessal-backup-2026-12-05.json');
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

test('출근 계획: 첫차보다 이른 출근은 쉬운 말 안내로', () => {
  assert.throws(() => planCommute(world, { companyId: 'sunshine-bakery', startTime: 5 * 60, routineMinutes: 30 }));
  const r = tryPlanCommute(world, { companyId: 'sunshine-bakery', startTime: 5 * 60, routineMinutes: 30 });
  assert.equal(r.ok, false);
  assert.equal(r.code, 'noBus');
  assert.match(r.reason, /출근 시각/);
});

test('출근 계획: 준비 시간이 너무 길면 새벽 기상 대신 안내', () => {
  const r = tryPlanCommute(world, { companyId: 'sunshine-bakery', startTime: 7 * 60 + 30, routineMinutes: 300 });
  assert.equal(r.ok, false);
  assert.equal(r.code, 'tooEarly');
});

test('빈 값이 무음(0)이 되지 않는다', () => {
  assert.equal(clamp(null, 0, 1, 1), 1);
  assert.equal(clamp('', 0, 1, 0.7), 0.7);
  assert.equal(clamp(false, 0, 1, 1), 1);
  assert.equal(clamp(0, 0, 1, 1), 0); // 진짜 0은 0
  const { state } = migrate({ schemaVersion: 1, device: { maxVolume: null }, students: [{ id: 'a', sensory: { voiceVolume: null, sfxVolume: '', speechRate: null }, routine: [{ activityId: 'wash', minutes: null }] }] });
  assert.equal(state.device.maxVolume, 1);
  assert.equal(state.students[0].sensory.voiceVolume, 1);
  assert.equal(state.students[0].sensory.sfxVolume, 0.7);
  assert.equal(state.students[0].sensory.speechRate, 1);
  assert.equal(state.students[0].routine[0].minutes, 5);
});

test('별명 공백·같은 활동 중복·없는 캐릭터를 고친다', () => {
  const { state } = migrate({ schemaVersion: 1, students: [{ id: 'a', nickname: '   ', characterId: 'ghost', routine: [{ activityId: 'wash', minutes: 5 }, { activityId: 'wash', minutes: 9 }] }] });
  const s = state.students[0];
  assert.equal(s.nickname, '학생 1');
  assert.deepEqual(s.avatar, AVATAR_PRESETS[0]);
  assert.equal('characterId' in s, false);
  assert.equal(s.routine.length, 1);
});

test('커스텀 캐릭터: 예전 characterId 는 처음 모습으로 옮기고, 깨진 부품만 고친다', () => {
  const { state } = migrate({ schemaVersion: 2, students: [
    { id: 'a', characterId: 'student03' },
    { id: 'b', characterId: 'student05', avatar: { skin: 'deep', hair: '???', hairColor: 'red', top: 'green', glasses: 'thin' } },
    { id: 'c' },
  ] });
  const [a, b, c] = state.students;
  assert.deepEqual(a.avatar, AVATAR_PRESETS[2]);
  assert.deepEqual(b.avatar, { skin: 'deep', hair: AVATAR_PRESETS[4].hair, hairColor: 'red', top: 'green', glasses: 'thin' });
  assert.deepEqual(c.avatar, AVATAR_PRESETS[2]); // 순번(3번째)대로
  // 새 학생·기본 학생도 모습이 있음, 다시 읽어도 그대로
  const d = createDefaultState();
  assert.ok(d.students.every((s) => s.avatar && !('characterId' in s)));
  assert.deepEqual(migrate(JSON.parse(JSON.stringify(state))).state.students.map((s) => s.avatar), state.students.map((s) => s.avatar));
  const added = addStudent(d, '새 학생').students.at(-1);
  assert.ok(added.avatar.skin);
  const changed = updateStudent(d, 's01', { avatar: { ...d.students[0].avatar, top: 'pink' } });
  assert.equal(changed.students[0].avatar.top, 'pink');
});

test('커스텀 캐릭터 그림: 4가지 모습 SVG, 같은 얼굴 부품, 선택지 개수 4~6', () => {
  for (const p of AVATAR_PARTS) assert.ok(p.options.length >= 4 && p.options.length <= 6, p.id);
  assert.ok(AVATAR_PARTS.length >= 4 && AVATAR_PARTS.length <= 5);
  const a = { skin: 'tan', hair: 'pony', hairColor: 'red', top: 'green', glasses: 'round' };
  for (const pose of ['portrait', 'work', 'sleep', 'seated']) {
    const svg = avatarSvg(a, pose);
    assert.match(svg, /^<svg xmlns="http:\/\/www.w3.org\/2000\/svg" width="\d+" height="\d+"/);
    assert.ok(svg.includes('#c98f62'), `${pose}: 피부색`);
    assert.ok(svg.includes('#80362c'), `${pose}: 머리색`);
    assert.ok(!svg.includes('undefined') && !svg.includes('NaN'), pose);
    assert.match(avatarUrl(a, pose), /^data:image\/svg\+xml/);
  }
  // 바깥 그림·주소를 부르지 않음 (기기 안에서만 그림)
  assert.ok(!/href=|https?:\/\/(?!www\.w3\.org)/.test(avatarSvg(a, 'work')));
});

test('오늘 연습 배정: 기본은 오리엔테이션, 깨진 값은 고치고, 바꾸면 그 학생 이어하기를 지움 (M5)', async () => {
  const { createDefaultState: cds, migrate: mg, setAssignment, saveCheckpoint: sc, normalizeAssignment } = await import('../../src/engine/records.js');
  const s0 = cds();
  assert.deepEqual(s0.students[0].assignment, { targetId: 'ORI', level: 1, companyId: 'random', cbm: false, stay: false });
  assert.equal(s0.device.studentChoice, false);
  assert.deepEqual(normalizeAssignment({ targetId: 'E9', level: 7, cbm: true }), { targetId: 'ORI', level: 1, companyId: 'random', cbm: false, stay: false });
  assert.deepEqual(normalizeAssignment({ targetId: 'E4', level: 5, cbm: true }), { targetId: 'E4', level: 5, companyId: 'random', cbm: false, stay: false }); // CBM은 통합만, 4~9단계 = 선생님이 만든 연습(M9)
  assert.equal(normalizeAssignment({ targetId: 'E4', level: 12 }).level, 9);
  assert.equal(normalizeAssignment({ targetId: 'INT', level: 5 }).level, 3); // 통합은 1~3만
  assert.equal(normalizeAssignment({ targetId: 'INT', level: 2, cbm: true }).cbm, true);
  // 옛 기록(배정 없음)도 기본값으로
  const old = structuredClone(s0); delete old.students[0].assignment;
  assert.equal(mg(old).state.students[0].assignment.targetId, 'ORI');
  // 바꾸면 이어하기 지움, 같은 값이면 그대로
  let s = sc(s0, 's01', { sceneIndex: 1 });
  s = setAssignment(s, 's01', { targetId: 'ORI', level: 1, companyId: 'random', cbm: false });
  assert.ok(s.checkpoints.s01);
  s = setAssignment(s, 's01', { targetId: 'E4', level: 2, companyId: 'blue-library' });
  assert.equal(s.checkpoints.s01, undefined);
  assert.equal(s.students[0].assignment.companyId, 'blue-library');
});

test('판 기록: 학생당 최근 300판만, 없는 학생 기록은 마이그레이션 때 버림 (M5)', async () => {
  const { createDefaultState: cds, addRecord, migrate: mg, MAX_RECORDS_PER_STUDENT } = await import('../../src/engine/records.js');
  const recordsOf = (st, id) => st.records.filter((r) => r.studentId === id);
  let s = cds();
  for (let i = 0; i < MAX_RECORDS_PER_STUDENT + 5; i++) s = addRecord(s, { studentId: 's01', at: i, total: i, areaScores: {} });
  s = addRecord(s, { studentId: 's02', at: 0, total: 1, areaScores: {} });
  assert.equal(recordsOf(s, 's01').length, MAX_RECORDS_PER_STUDENT);
  assert.equal(recordsOf(s, 's01')[0].at, 5);
  assert.equal(recordsOf(s, 's02').length, 1);
  const raw = structuredClone(s); raw.records.push({ studentId: 'ghost', at: 1 }, null);
  assert.equal(mg(raw).state.records.length, MAX_RECORDS_PER_STUDENT + 1);
});

test('M9: 학생 CBM 계획(목표·위상)은 정리되어 저장되고 잘못된 값은 걸러진다', () => {
  let s = createDefaultState(0);
  const id = s.students[0].id;
  assert.deepEqual(migrate(s, 0).state.students[0].cbmPlan, { goal: null, phases: [] });
  s = updateStudent(s, id, { cbmPlan: { goal: { total: 130, byIndex: 2 }, phases: [{ at: 5, label: '  지원 수준 바꿈 ' }, { at: 'x' }, { at: 9 }] } });
  assert.deepEqual(s.students[0].cbmPlan.goal, { total: 100, byIndex: 4 });
  assert.deepEqual(s.students[0].cbmPlan.phases, [{ at: 5, label: '지원 수준 바꿈' }, { at: 9, label: '변경' }]);
  s = updateStudent(s, id, { cbmPlan: { goal: { total: 'abc', byIndex: 10 } } });
  assert.equal(s.students[0].cbmPlan.goal, null);
});

import { choiceAllowed } from '../../src/engine/records.js';
test('학생별 내가 고르기: 교실 설정 따르기·이 학생만 켜기·끄기, 이상한 값은 교실 설정 (M9)', () => {
  const s0 = createDefaultState(1);
  assert.equal(s0.students[0].choice, 'class');
  const dev = (v) => ({ studentChoice: v });
  assert.equal(choiceAllowed({ choice: 'class' }, dev(true)), true);
  assert.equal(choiceAllowed({ choice: 'class' }, dev(false)), false);
  assert.equal(choiceAllowed({ choice: 'on' }, dev(false)), true);
  assert.equal(choiceAllowed({ choice: 'off' }, dev(true)), false);
  const s1 = updateStudent(s0, 's01', { choice: 'off' });
  assert.equal(s1.students[0].choice, 'off');
  const m = migrate({ ...s0, students: [{ ...s0.students[0], choice: 'weird' }, { ...s0.students[1], choice: undefined }] }).state;
  assert.equal(m.students[0].choice, 'class');
  assert.equal(m.students[1].choice, 'class');
});

test('새 학생의 이름은 있는 이름과 겹치지 않는다 (가운데 학생을 지운 뒤에도)', () => {
  const all = createDefaultState();
  assert.equal(newNickname(all.students), '학생 6');
  const four = removeStudents(all, ['s02']).state;
  assert.equal(newNickname(four.students), '학생 6');
  const again = addStudent(four, newNickname(four.students));
  assert.equal(new Set(again.students.map((s) => s.nickname)).size, 5);
});
