import { test } from 'node:test';
import assert from 'node:assert/strict';
import { setPin, checkPin, checkRecovery, hasPin, isWeakPin, isValidPin, registerAttempt, lockedFor, MAX_ATTEMPTS, LOCKOUT_MS } from '../../src/engine/teacherLock.js';
import { createRng } from '../../src/engine/random.js';

test('PIN은 숫자 4자리만', () => {
  assert.equal(isValidPin('2580'), true);
  assert.equal(isValidPin('258'), false);
  assert.equal(isValidPin('25a0'), false);
  assert.throws(() => setPin({}, '12'));
});

test('너무 쉬운 PIN 거르기', () => {
  for (const p of ['0000', '1111', '1234', '6789', '9876', '4321']) assert.equal(isWeakPin(p), true, p);
  for (const p of ['2580', '1379', '8031']) assert.equal(isWeakPin(p), false, p);
});

test('PIN 만들기·확인: 원문은 저장하지 않는다', () => {
  const { device, recoveryCode } = setPin({ maxVolume: 1 }, '2580', createRng('t'));
  assert.equal(hasPin(device), true);
  assert.ok(!JSON.stringify(device).includes('2580'));
  assert.equal(checkPin(device, '2580'), true);
  assert.equal(checkPin(device, '2581'), false);
  assert.match(recoveryCode, /^\d{6}$/);
  assert.equal(checkRecovery(device, recoveryCode), true);
  assert.equal(checkRecovery(device, '000000') && recoveryCode !== '000000', false);
  assert.equal(device.maxVolume, 1);
});

test('PIN이 없으면 확인은 늘 실패', () => {
  assert.equal(checkPin({}, '2580'), false);
});

test('5번 틀리면 30초 쉬기, 맞으면 초기화', () => {
  let lock = { fails: 0, until: 0 };
  for (let i = 1; i < MAX_ATTEMPTS; i++) lock = registerAttempt(lock, false, 1000);
  assert.equal(lock.fails, MAX_ATTEMPTS - 1);
  assert.equal(lockedFor(lock, 1000), 0);
  lock = registerAttempt(lock, false, 1000);
  assert.equal(lockedFor(lock, 1000), LOCKOUT_MS);
  assert.equal(lockedFor(lock, 1000 + LOCKOUT_MS), 0);
  assert.deepEqual(registerAttempt(lock, true, 2000), { fails: 0, until: 0 });
});
