import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createRng, randInt, pick, shuffle, sample } from '../../src/engine/random.js';

test('같은 시드는 같은 난수열을 만든다', () => {
  const a = createRng('seed-1');
  const b = createRng('seed-1');
  for (let i = 0; i < 20; i++) assert.equal(a(), b());
});

test('다른 시드는 다른 난수열을 만든다', () => {
  const a = createRng('seed-1');
  const b = createRng('seed-2');
  const same = Array.from({ length: 10 }, () => a() === b()).every(Boolean);
  assert.equal(same, false);
});

test('난수는 0 이상 1 미만', () => {
  const r = createRng(42);
  for (let i = 0; i < 1000; i++) {
    const v = r();
    assert.ok(v >= 0 && v < 1);
  }
});

test('randInt는 범위 안의 정수', () => {
  const r = createRng('x');
  for (let i = 0; i < 500; i++) {
    const v = randInt(r, 3);
    assert.ok(Number.isInteger(v) && v >= 0 && v < 3);
  }
});

test('shuffle은 원본을 바꾸지 않고 같은 원소를 유지한다', () => {
  const src = [1, 2, 3, 4, 5];
  const out = shuffle(createRng('s'), src);
  assert.deepEqual(src, [1, 2, 3, 4, 5]);
  assert.deepEqual([...out].sort(), [1, 2, 3, 4, 5]);
});

test('sample은 겹치지 않게 n개를 고른다', () => {
  const out = sample(createRng('s'), ['a', 'b', 'c', 'd'], 3);
  assert.equal(out.length, 3);
  assert.equal(new Set(out).size, 3);
});

test('pick은 빈 배열에서 오류', () => {
  assert.throws(() => pick(createRng(1), []));
});
