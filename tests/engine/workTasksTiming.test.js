import test from 'node:test';
import assert from 'node:assert/strict';
import { TASKS, createWorkTask, workReducer, timeLimitFor } from '../../src/engine/workTasks.js';
import { SLOW_FACTOR } from '../../src/engine/sceneTimer.js';

test('timeLimitFor: 보통은 그대로, 느리게는 버스 장면과 같은 배수, 제한 없음은 null', () => {
  assert.equal(timeLimitFor(50, 'normal'), 50);
  assert.equal(timeLimitFor(50), 50);
  assert.equal(timeLimitFor(50, 'slow'), Math.round(50 * SLOW_FACTOR));
  assert.equal(timeLimitFor(45, 'slow'), 72);
  assert.equal(timeLimitFor(60, 'slow'), 96);
  assert.equal(timeLimitFor(50, 'unlimited'), null);
  assert.equal(timeLimitFor(null, 'slow'), null);
  assert.equal(timeLimitFor(null, 'normal'), null);
  assert.equal(timeLimitFor(50, 'weird'), 50);
});

test('createWorkTask: timing을 모든 회사·수준의 제한 시간에 적용', () => {
  for (const [companyId, def] of Object.entries(TASKS)) {
    for (const [level, cfg] of Object.entries(def.levels)) {
      assert.equal(createWorkTask(companyId, { level, seed: 1 }).timeLimitSec, cfg.timeLimitSec);
      assert.equal(createWorkTask(companyId, { level, seed: 1, timing: 'normal' }).timeLimitSec, cfg.timeLimitSec);
      assert.equal(createWorkTask(companyId, { level, seed: 1, timing: 'unlimited' }).timeLimitSec, null);
      const slow = createWorkTask(companyId, { level, seed: 1, timing: 'slow' }).timeLimitSec;
      assert.equal(slow, cfg.timeLimitSec == null ? null : Math.round(cfg.timeLimitSec * SLOW_FACTOR));
    }
  }
});

test('제한 없음: 오래 지나도 시간 끝으로 끝나지 않음', () => {
  let s = createWorkTask('byeolbit-cafe', { level: 'ga', seed: 3, timing: 'unlimited' });
  for (let i = 0; i < 600; i += 1) s = workReducer(s, { type: 'tick', seconds: 1 });
  s = workReducer(s, { type: 'timeUp' });
  assert.equal(s.phase, 'working');
  assert.equal(s.timedOut, false);
  assert.equal(s.elapsedSec, 0);
});

test('느리게: 기본 제한 시간이 지나도 계속, 늘어난 시간에서 끝남', () => {
  let s = createWorkTask('byeolbit-cafe', { level: 'ga', seed: 3, timing: 'slow' }); // 45초 → 72초
  for (let i = 0; i < 45; i += 1) s = workReducer(s, { type: 'tick', seconds: 1 });
  assert.equal(s.phase, 'working');
  for (let i = 0; i < 27; i += 1) s = workReducer(s, { type: 'tick', seconds: 1 });
  assert.equal(s.phase, 'done');
  assert.equal(s.timedOut, true);
  assert.equal(s.elapsedSec, 72);
});
