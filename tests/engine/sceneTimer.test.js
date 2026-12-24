import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  startTimer, advance, pauseTimer, resumeTimer, holdTimer, releaseTimer, ensureRemaining,
  remainingMs, progress, restoreTimer, durationFor, MAX_DT, MIN_AFTER_RESUME,
} from '../../src/engine/sceneTimer.js';

const run = (t, ms, step = 50) => { for (let i = 0; i < ms; i += step) t = advance(t, step); return t; };

test('타이밍 여유에 따라 시간이 다르다', () => {
  assert.equal(durationFor('dwell', 'normal'), 12000);
  assert.equal(durationFor('dwell', 'slow'), 19200);
  assert.equal(durationFor('betweenStops', 'normal'), 13000);
  assert.equal(durationFor('dwell', 'unlimited'), null);
  assert.throws(() => durationFor('nope'));
});

test('시간이 다 되면 done', () => {
  let t = startTimer('dwell');
  t = run(t, 11900);
  assert.equal(t.done, false);
  t = run(t, 200);
  assert.equal(t.done, true);
});

test('제한 없음은 끝나지 않고, JSON으로 저장해도 같은 값', () => {
  let t = startTimer('dwell', 'unlimited');
  t = run(t, 60000, 100);
  assert.equal(t.done, false);
  assert.equal(remainingMs(t), null);
  assert.equal(progress(t), null);
  assert.deepEqual(JSON.parse(JSON.stringify(t)), t);
});

test('일시정지하면 멈추고, 다시 시작하면 최소 여유를 보장', () => {
  let t = run(startTimer('dwell'), 11000);
  t = pauseTimer(t);
  t = run(t, 5000);
  assert.equal(t.elapsedMs, 11000);
  t = resumeTimer(t);
  assert.equal(remainingMs(t), MIN_AFTER_RESUME);
});

test('쉬기를 누르는 바로 그 순간에 시간이 다 됐어도, 돌아오면 다시 흐름 (0초에 멈춘 채 버스가 안 떠나지 않게)', () => {
  let t = run(startTimer('dwell'), 12000);
  assert.equal(t.done, true);
  t = resumeTimer(pauseTimer(t));
  assert.equal(t.done, false);
  assert.equal(remainingMs(t), MIN_AFTER_RESUME);
  assert.equal(run(t, MIN_AFTER_RESUME).done, true);
});

test('되묻기·힌트 중(hold)에는 멈추고, 겹친 hold가 모두 풀려야 흐른다', () => {
  let t = run(startTimer('dwell'), 2000);
  t = holdTimer(holdTimer(t));
  t = run(t, 3000);
  assert.equal(t.elapsedMs, 2000);
  t = releaseTimer(t);
  t = run(t, 1000);
  assert.equal(t.elapsedMs, 2000);
  t = releaseTimer(t);
  t = run(t, 1000);
  assert.equal(t.elapsedMs, 3000);
});

test('화면 잠금 뒤 큰 dt가 와도 한 번에 만료되지 않는다', () => {
  const t = advance(startTimer('dwell'), 600000);
  assert.equal(t.elapsedMs, MAX_DT);
  assert.equal(t.done, false);
});

test('안내 방송이 끝난 뒤 최소 5초 보장', () => {
  let t = run(startTimer('betweenStops'), 10000);
  t = ensureRemaining(t, 5000);
  assert.equal(remainingMs(t), 5000);
  // 이미 여유가 충분하면 그대로
  const t2 = ensureRemaining(startTimer('betweenStops'), 5000);
  assert.equal(t2.elapsedMs, 0);
});

test('이어하기 복원: 그 구간 처음부터 잠시 쉬기 상태로', () => {
  const saved = JSON.parse(JSON.stringify(run(startTimer('dwell'), 11000)));
  const t = restoreTimer(saved, 'slow');
  assert.equal(t.elapsedMs, 0);
  assert.equal(t.paused, true);
  assert.equal(t.durationMs, 19200);
});
