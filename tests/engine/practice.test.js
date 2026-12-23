import { test } from 'node:test';
import assert from 'node:assert/strict';
import { world, validateWorld } from '../../src/data/index.js';
import { IMPLEMENTED_SCENES, IMPLEMENTED_FEATURES } from '../../src/data/practice.js';
import { expandPractice, stageStatus, runnableSequence, resolvePractice, parseStageId, stageIdOf } from '../../src/engine/practice.js';
import { buildRun } from '../../src/engine/runBuilder.js';
import { createDefaultState } from '../../src/engine/records.js';

const student = createDefaultState().students[0];
const impl = { implementedScenes: IMPLEMENTED_SCENES, implementedFeatures: IMPLEMENTED_FEATURES };
const clone = (x) => structuredClone(x);

test('연습 과정: 오리엔테이션 1 + 하위 환경 8개 × 3레벨 + 통합 3레벨 = 28판 설계, 무결성 오류 없음', () => {
  assert.equal(world.stages.length, 1 + 8 * 3 + 3);
  assert.equal(world.practice.environments.length, 8);
  assert.deepEqual(validateWorld(), []);
});

test('단계 id 규칙', () => {
  assert.equal(stageIdOf('E4', 2), 'E4-L2');
  assert.equal(stageIdOf('ORI', 1), 'ORI');
  assert.deepEqual(parseStageId('INT-L3'), { targetId: 'INT', level: 3 });
  assert.equal(parseStageId('stage1'), null);
});

test('레벨이 빠지면 무결성 검사가 잡아낸다', () => {
  const p = clone(world.practice);
  delete p.environments[0].levels[2];
  const w = { ...clone(world), practice: p, stages: expandPractice(p) };
  assert.ok(validateWorld(w).some((e) => e.includes("연습 'E1': 레벨 2 없음")));
});

test('실행 가능 여부는 만들어진 장면·기능으로 자동 판정 (준비 중 레벨은 선생님이 못 고름)', () => {
  const st = (id) => stageStatus(world.stages.find((s) => s.id === id), impl);
  assert.equal(st('E3-L1'), 'ready');
  assert.equal(st('E3-L2'), 'ready');
  assert.equal(st('E3-L3'), 'ready');        // M8: 차량·공사 기능이 생김
  assert.equal(st('E4-L1'), 'ready');
  assert.equal(st('E5-L1'), 'ready');
  assert.equal(st('E1-L1'), 'ready');        // M7: 출근 카드(A)·알람·가방 화면이 생김
  assert.equal(st('E1-L2'), 'ready');        // 시간 블록(B) 화면이 생김
  assert.equal(st('E1-L3'), 'ready');        // 지도 앱(C)은 출근 카드 안에서
  assert.equal(st('E6-L1'), 'ready');        // 회사 동네 지도
  assert.equal(st('INT-L1'), 'ready');
  assert.equal(st('INT-L2'), 'ready');       // M7: 카드 B·날씨·준비물 장면이 생김
  assert.equal(st('INT-L3'), 'ready');
  assert.equal(st('ORI'), 'ready');
});

test('레벨에 고정된 회사는 배정이 랜덤이어도 그대로, 선생님이 지정하면 그 회사', () => {
  assert.equal(resolvePractice(world, { targetId: 'E4', level: 1, companyId: 'random' }, 'x').companyId, 'sunshine-bakery');
  assert.equal(resolvePractice(world, { targetId: 'E4', level: 1, companyId: 'blue-library' }, 'x').companyId, 'blue-library');
});

test('필수 장면을 건너뛰면 전체 시퀀스가 아님 (오픈월드 해금에 안 셈)', () => {
  const r = runnableSequence(world.stages.find((s) => s.id === 'INT-L1'), IMPLEMENTED_SCENES);
  assert.deepEqual(r.skipped, []); // M7: 출근 카드 장면이 생겨 이제 건너뛰지 않음
  assert.equal(r.isFullSequence, true);
  const int1old = runnableSequence(world.stages.find((s) => s.id === 'INT-L1'), ['walk', 'busStop', 'busRide', 'result']);
  assert.deepEqual(int1old.skipped, ['card']); assert.equal(int1old.isFullSequence, true); // 아직 없는 optional 장면만 건너뛰면 전체로 봄
  const e7 = runnableSequence(world.stages.find((s) => s.id === 'E7-L1'), ['walk', 'busStop', 'result']);
  assert.equal(e7.isFullSequence, false); // 필수 장면(출근 도장·일)이 없으면 전체 아님 (M8: 이제 만들어져서 목록을 직접 줌)
  assert.deepEqual(r.executed.map((x) => x.scene), ['card', 'walk', 'busStop', 'busRide', 'result']);
});

test('배정의 회사: 정하면 그 회사, 랜덤이면 시드로 출근 가능 회사 중 하나, 판 생성기에 그대로', () => {
  const fixed = resolvePractice(world, { targetId: 'E4', level: 2, companyId: 'blue-library' }, 's');
  assert.equal(fixed.companyId, 'blue-library');
  const seen = new Set();
  for (let i = 0; i < 30; i++) seen.add(resolvePractice(world, { targetId: 'E4', level: 2, companyId: 'random' }, `r${i}`).companyId);
  assert.deepEqual([...seen].sort(), [...world.companyPool].sort());
  const run = buildRun(world, { stageId: fixed.stage.id, student, seed: 's', companyId: fixed.companyId });
  assert.equal(run.companyId, 'blue-library');
  assert.equal(run.busQueue.find((b) => b.target).number, '510');
});

test('사건 풀을 정한 레벨은 그 사건만 나온다', () => {
  for (let i = 0; i < 20; i++) {
    const r = buildRun(world, { stageId: 'E4-L3', student, seed: `i${i}`, companyId: 'sunshine-bakery' });
    assert.equal(r.incidents.length, 1);
    assert.ok(['bit-broken', 'crowded-bus'].includes(r.incidents[0]));
  }
});

test('처음 배우기: 선생님이 회사를 골라 두었어도 늘 정해진 회사 (해봇의 말과 어긋나지 않게)', () => {
  const fixed = world.stages.find((s) => s.id === 'ORI').companyId;
  for (const companyId of ['random', ...world.companyPool]) assert.equal(resolvePractice(world, { targetId: 'ORI', level: 1, companyId }, 's').companyId, fixed);
});
