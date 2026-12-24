// 끝내면 다음 연습이 저절로 (선생님 2026-12-24 '저절로도 넣어 올리기')
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { world } from '../../src/data/index.js';
import { IMPLEMENTED_FEATURES, IMPLEMENTED_SCENES } from '../../src/data/practice.js';
import { stageIdOf, stageStatus } from '../../src/engine/practice.js';
import { addRecord, createDefaultState, finishRun, migrate, nextPractice, PRACTICE_PATH, saveCheckpoint, setAssignment } from '../../src/engine/records.js';

const id = 's01';
const run = (targetId, level = 1, more = {}) => ({ studentId: id, at: 0, targetId, level, cbm: false, areaScores: {}, ...more });
const now = (s) => { const a = s.students[0].assignment; return `${a.targetId}-${a.level}`; };
const name = (x) => `${x.targetId}-${x.level}`;

test('순서: 처음 배우기 → 연습 8가지 → 실전, 단계마다 한 바퀴. 모두 지금 할 수 있는 연습', () => {
  assert.deepEqual(PRACTICE_PATH.slice(0, 11).map(name), ['ORI-1', 'E1-1', 'E2-1', 'E3-1', 'E4-1', 'E5-1', 'E6-1', 'E7-1', 'E8-1', 'INT-1', 'E1-2']);
  assert.equal(PRACTICE_PATH.length, 28);
  for (const p of PRACTICE_PATH) {
    const stage = world.stages.find((s) => s.id === stageIdOf(p.targetId, p.level));
    assert.equal(stage && stageStatus(stage, { implementedScenes: IMPLEMENTED_SCENES, implementedFeatures: IMPLEMENTED_FEATURES }), 'ready', name(p));
  }
});

test('끝낼 때마다 다음으로: 처음부터 실전 3단계까지 막히지 않고, 그다음은 실전 3단계가 계속', () => {
  let s = createDefaultState(0);
  const seen = [];
  for (let i = 0; i < 30; i += 1) { seen.push(now(s)); const a = s.students[0].assignment; s = finishRun(s, run(a.targetId, a.level)); }
  assert.deepEqual(seen.slice(0, 28), PRACTICE_PATH.map(name));
  assert.deepEqual(seen.slice(28), ['INT-3', 'INT-3']);
  assert.equal(s.records.length, 30);
  assert.equal(name(s.students[1].assignment), 'ORI-1'); // 다른 학생은 그대로
});

test('선생님이 고른 연습이 먼저 나오고, 끝내면 그 뒤에서 아직 안 해 본 것으로', () => {
  let s = finishRun(createDefaultState(0), run('ORI'));
  s = setAssignment(s, id, { ...s.students[0].assignment, targetId: 'E4', companyId: 'blue-library' });
  assert.equal(now(s), 'E4-1');
  s = finishRun(s, run('E4'));
  assert.equal(now(s), 'E5-1');
  assert.equal(s.students[0].assignment.companyId, 'blue-library'); // 선생님이 정한 회사는 그대로
  // 다시 앞의 것을 골라도, 해 본 것(E4·E5)은 건너뜀
  s = finishRun(s, run('E5'));
  s = finishRun(setAssignment(s, id, { targetId: 'E3', level: 1 }), run('E3'));
  assert.equal(now(s), 'E6-1');
});

test("'이 연습 계속'이면 그대로, 하던 판(이어하기)은 그 표시만 바꿔서는 지워지지 않음", () => {
  let s = setAssignment(createDefaultState(0), id, { targetId: 'E4', level: 1, stay: true });
  s = finishRun(s, run('E4'));
  assert.equal(now(s), 'E4-1');
  s = saveCheckpoint(s, id, { sceneIndex: 0 });
  s = setAssignment(s, id, { ...s.students[0].assignment, stay: false });
  assert.ok(s.checkpoints[id]);
  assert.equal(now(finishRun(s, run('E4'))), 'E5-1');
});

test("학생이 고른 다른 연습과 '한 번 더'는 오늘 연습을 바꾸지 않음", () => {
  let s = finishRun(createDefaultState(0), run('ORI')); // 오늘 연습 = E1-1
  s = finishRun(s, run('ORI')); // 한 번 더
  s = finishRun(s, run('E7', 1, { chosen: true })); // 내가 고르기
  assert.equal(now(s), 'E1-1');
  s = finishRun(s, run('E1', 1, { chosen: true })); // 고른 것이 마침 오늘 연습이면 끝낸 것
  assert.equal(now(s), 'E2-1');
});

test('CBM 측정이나 선생님이 만든 단계를 끝내면 하던 곳으로 돌아감', () => {
  let s = finishRun(finishRun(createDefaultState(0), run('ORI')), run('E1')); // 다음 = E2-1
  s = finishRun(setAssignment(s, id, { targetId: 'INT', level: 1, cbm: true }), run('INT', 1, { cbm: true }));
  assert.equal(now(s), 'E2-1');
  assert.equal(s.students[0].assignment.cbm, false);
  s = finishRun(setAssignment(s, id, { targetId: 'E4', level: 5 }), run('E4', 5));
  assert.equal(now(s), 'E2-1');
  // 측정은 '해 본 것'이 아님 → 차례가 오면 실전 1단계도 나옴
  assert.equal(name(nextPractice([run('E8'), run('INT', 1, { cbm: true })], run('E8'))), 'INT-1');
  // 측정이 걸려 있는데 학생이 같은 연습을 골라 하면 측정은 그대로 남음
  const c = finishRun(setAssignment(s, id, { targetId: 'INT', level: 1, cbm: true }), run('INT', 1, { chosen: true }));
  assert.deepEqual([now(c), c.students[0].assignment.cbm], ['INT-1', true]);
  // 처음 배우기도 하기 전에 측정부터 했으면 처음 배우기부터
  assert.equal(name(nextPractice([run('INT', 1, { cbm: true })], run('INT', 1, { cbm: true }))), 'ORI-1');
});

test("선생님이 '제외'한 판은 안 한 것으로 봄", () => {
  assert.equal(name(nextPractice([run('ORI'), run('E1', 1, { excluded: true })], run('ORI'))), 'E1-1');
  assert.equal(name(nextPractice([run('ORI'), run('E1')], run('ORI'))), 'E2-1');
});

test('예전 저장: 처음 배우기를 이미 끝낸 학생은 다음 연습부터, 선생님이 고른 연습과 그 뒤의 저장은 그대로', () => {
  const old = (assignment, records) => {
    const raw = structuredClone(records.reduce(addRecord, createDefaultState(0)));
    raw.students[0].assignment = assignment;
    return now(migrate(raw).state);
  };
  const ori = { targetId: 'ORI', level: 1, companyId: 'random', cbm: false }; // stay가 없던 때
  assert.equal(old(ori, [run('ORI')]), 'E1-1');
  assert.equal(old(ori, []), 'ORI-1');
  assert.equal(old(ori, [run('ORI', 1, { excluded: true })]), 'ORI-1');
  assert.equal(old({ ...ori, targetId: 'E4', level: 2 }, [run('ORI'), run('E4', 2)]), 'E4-2');
  assert.equal(old({ ...ori, stay: false }, [run('ORI')]), 'ORI-1'); // 선생님이 다시 고른 처음 배우기
});
