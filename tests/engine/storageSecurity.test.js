import { test } from 'node:test';
import assert from 'node:assert/strict';
import { recordsToCsv } from '../../src/engine/cbm.js';
import { createDefaultState, makeBackup, readBackup, migrate, removeStudents, MAX_RECORDS_PER_STUDENT } from '../../src/engine/records.js';
import { avatarSvg } from '../../src/ui/avatarArt.js';
import { AVATAR_PART_IDS, normalizeAvatar } from '../../src/engine/avatar.js';

const AVATAR_POSES = ['portrait', 'work', 'sleep', 'seated'];
import { buildRun } from '../../src/engine/runBuilder.js';
import { world } from '../../src/data/index.js';

const record = (studentId = 's01', at = 1) => ({ studentId, at, areaScores: {}, total: -7 });

test('CSV formula prefixes are escaped only for strings, including nickname =1+1', () => {
  for (const value of ['=1+1', '+1+1', '-1+1', '@SUM(A1)', '\t=1+1', '\r=1+1']) {
    const row = recordsToCsv([record()], { studentName: value }).split('\r\n')[1];
    const expected = value.includes('\r') ? `"'${value}"` : `'${value}`;
    assert.ok(row.includes(`,${expected},`), JSON.stringify(value));
    assert.ok(row.includes(',-7,'), 'negative numeric scores stay numeric');
  }
  const row = recordsToCsv([{ ...record(), companyId: '=SUM(1,"2")' }]).split('\r\n')[1];
  assert.ok(row.includes('"\'=SUM(1,""2"")"'), 'quote after neutralizing the formula');
});

test('backup rejects non-plain state and missing/non-array students or records', () => {
  for (const state of [[], 'state', 1, new Date(), {}, { students: [] }, { records: [] },
    { students: {}, records: [] }, { students: [], records: {} }]) {
    assert.equal(readBackup(makeBackup(state)).ok, false);
  }
  const state = Object.assign(Object.create(null), createDefaultState());
  assert.equal(readBackup(makeBackup(state)).ok, true);
});

test('migration and backup keep the newest 300 records per student regardless of import order', () => {
  const state = createDefaultState();
  state.records = Array.from({ length: 305 }, (_, i) => [record('s01', 304 - i), record('s02', i)]).flat();
  for (const result of [migrate(state), readBackup(makeBackup(state))]) {
    for (const id of ['s01', 's02']) {
      const mine = result.state.records.filter((r) => r.studentId === id);
      assert.equal(mine.length, MAX_RECORDS_PER_STUDENT);
      assert.equal(Math.min(...mine.map((r) => r.at)), 5);
      assert.equal(Math.max(...mine.map((r) => r.at)), 304);
    }
    assert.ok(result.problems.some((p) => p.includes('오래된 기록 10개')));
  }
});

test('backup drops malformed records and checkpoints and explains repairs in Korean', () => {
  const state = createDefaultState();
  state.records = [record(), null, [], {}, { ...record(), studentId: '' },
    { studentId: 's01', areaScores: {} }, { ...record(), at: null },
    { ...record(), areaScores: [] }, { ...record(), areaScores: null }, record('ghost')];
  state.checkpoints = {
    s01: { runSpec: { dataVersion: 'v1', companyId: 'blue-library', plan: {} }, scene: 'walk', sceneIndex: 0, sceneState: null },
    s02: { runSpec: [], sceneIndex: 0 }, s03: { runSpec: {}, sceneIndex: -1 },
    s04: null, s05: { runSpec: { dataVersion: 'v1' }, sceneIndex: 0, sceneState: [] },
    ghost: { runSpec: { dataVersion: 'v1' }, sceneIndex: 0 },
  };
  const result = readBackup(makeBackup(state));
  assert.equal(result.ok, true);
  // areaScores가 없는(null) 예전 기록은 살린다
  assert.deepEqual(result.state.records, [record(), { ...record(), areaScores: null }]);
  assert.deepEqual(Object.keys(result.state.checkpoints), ['s01']);
  assert.ok(result.problems.some((p) => p.includes('기록 8개')));
  assert.ok(result.problems.some((p) => p.includes('이어하기 5개')));
  state.checkpoints = [];
  assert.ok(readBackup(makeBackup(state)).problems.some((p) => p.includes('이어하기 목록')));
});

test('a real checkpoint survives backup; broken practice indices and nested structures do not', () => {
  const state = createDefaultState();
  const runSpec = buildRun(world, { stageId: world.stages[0].id, student: state.students[0], seed: 'checkpoint' });
  const cp = { runSpec, scene: 'busStop', sceneIndex: 0, sceneState: null, clock: 480, savedAt: 1,
    practice: { index: 0, scenes: [{ scene: 'busStop' }], summaries: [] } };
  for (const [patch, valid] of [[{}, true], [{ sceneIndex: -1 }, false], [{ runSpec: {} }, false],
    [{ clock: '480' }, false], [{ practice: { ...cp.practice, index: 1 } }, false],
    [{ practice: { ...cp.practice, scenes: [] } }, false], [{ practice: [] }, false],
    [{ runSpec: { ...runSpec, busQueue: 'broken' } }, false], [{ scene: undefined }, false], [{ runSpec: { ...runSpec, plan: null } }, false], [{ runSpec: { ...runSpec, companyId: undefined } }, false]]) {
    state.checkpoints = { s01: { ...cp, ...patch } };
    const result = readBackup(JSON.parse(JSON.stringify(makeBackup(state))));
    assert.equal(Boolean(result.state.checkpoints.s01), valid, JSON.stringify(patch));
  }
});

test('student removal deletes their records, checkpoint and openWorld, leaving other students intact', () => {
  const state = createDefaultState();
  state.activeStudentId = 's01';
  state.records = [record('s01'), record('s02')];
  state.checkpoints = { s01: { data: 'one' }, s02: { data: 'two' } };
  const original = structuredClone(state);
  const result = removeStudents(state, ['s01']);
  assert.equal(result.reason, null);
  assert.deepEqual(result.state.students, state.students.slice(1));
  assert.deepEqual(result.state.records, [record('s02')]);
  assert.deepEqual(result.state.checkpoints, { s02: { data: 'two' } });
  assert.equal(result.state.activeStudentId, null);
  assert.deepEqual(state, original, 'input state is unchanged');
  assert.equal(removeStudents({ ...state, activeStudentId: 's02' }, ['s01']).state.activeStudentId, 's02');
  assert.equal(removeStudents(state, ['s01', 's02']).state.students.length, 3);
});

test('removing every student is refused with the original state and a Korean reason', () => {
  const state = createDefaultState();
  const result = removeStudents(state, state.students.map((s) => s.id));
  assert.equal(result.state, state);
  assert.match(result.reason, /한 명/);
});

test('avatar SVG accepts only whitelist values from stored/imported avatars', () => {
  const attack = '\"><script>alert(1)</script><image href="https://evil.invalid/" onload="alert(1)';
  const avatar = Object.fromEntries(AVATAR_PART_IDS.map((id) => [id, attack]));
  for (const pose of AVATAR_POSES) {
    const svg = avatarSvg(avatar, pose);
    assert.equal(svg, avatarSvg(normalizeAvatar(avatar), pose));
    assert.doesNotMatch(svg, /script|onload|href=|evil\.invalid/);
  }
});
