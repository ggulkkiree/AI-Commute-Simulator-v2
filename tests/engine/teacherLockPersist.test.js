import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  registerAttempt, lockedFor, parseLock, serializeLock, loadLock, saveLock,
  LOCK_STORAGE_KEY, MAX_ATTEMPTS, LOCKOUT_MS,
} from '../../src/engine/teacherLock.js';

const memStore = () => {
  const m = new Map();
  return {
    getItem: (k) => (m.has(k) ? m.get(k) : null),
    setItem: (k, v) => { m.set(k, String(v)); },
    removeItem: (k) => { m.delete(k); },
    raw: m,
  };
};
const brokenStore = () => ({
  getItem: () => { throw new Error('blocked'); },
  setItem: () => { throw new Error('blocked'); },
  removeItem: () => { throw new Error('blocked'); },
});

test('저장 키 이름', () => {
  assert.equal(LOCK_STORAGE_KEY, 'haessal-v3-pinlock');
});

test('5번 틀려 잠긴 상태는 새로고침(다시 읽기) 뒤에도 남음', () => {
  const session = memStore(); const local = memStore();
  const t0 = 1_000_000;
  let lock = { fails: 0, until: 0 };
  for (let i = 0; i < MAX_ATTEMPTS; i++) { lock = registerAttempt(lock, false, t0); saveLock([session, local], lock); }
  assert.equal(lockedFor(lock, t0), LOCKOUT_MS);
  // 새로고침: 모듈 변수는 사라지고 저장소만 남음
  const reloaded = loadLock([session, local], t0 + 10_000);
  assert.equal(lockedFor(reloaded, t0 + 10_000), LOCKOUT_MS - 10_000);
  // 30초 지나면 풀림
  assert.equal(lockedFor(loadLock([session, local], t0 + LOCKOUT_MS), t0 + LOCKOUT_MS), 0);
});

test('틀린 횟수도 남음 (잠기기 전)', () => {
  const s = memStore();
  let lock = registerAttempt(undefined, false, 0);
  lock = registerAttempt(lock, false, 0);
  saveLock([s], lock);
  assert.deepEqual(JSON.parse(s.getItem(LOCK_STORAGE_KEY)), { until: 0, fails: 2 });
  assert.deepEqual(loadLock([s], 5), { fails: 2, until: 0 });
});

test('맞히면 저장값을 지움', () => {
  const s = memStore(); const l = memStore();
  saveLock([s, l], { fails: 3, until: 0 });
  saveLock([s, l], registerAttempt({ fails: 3, until: 0 }, true, 0));
  assert.equal(s.getItem(LOCK_STORAGE_KEY), null);
  assert.equal(l.getItem(LOCK_STORAGE_KEY), null);
});

test('두 저장소 중 더 엄한 쪽을 씀 (한쪽만 지워도 안 풀림)', () => {
  const s = memStore(); const l = memStore();
  const now = 50_000;
  s.setItem(LOCK_STORAGE_KEY, serializeLock({ fails: 1, until: 0 }));
  l.setItem(LOCK_STORAGE_KEY, serializeLock({ fails: 0, until: now + 20_000 }));
  assert.deepEqual(loadLock([s, l], now), { fails: 1, until: now + 20_000 });
  s.removeItem(LOCK_STORAGE_KEY);
  assert.equal(lockedFor(loadLock([s, l], now), now), 20_000);
});

test('깨진 값·이상한 값은 빈 잠금, 먼 미래는 30초로 자름', () => {
  const now = 1000;
  for (const raw of [null, '', 'x{', '42', 'null', '[]', '{"until":"abc","fails":"z"}', '{"until":-5,"fails":-1}']) {
    assert.deepEqual(parseLock(raw, now), { fails: 0, until: 0 }, String(raw));
  }
  assert.deepEqual(parseLock(JSON.stringify({ until: now + 9e12, fails: 99 }), now), { fails: MAX_ATTEMPTS - 1, until: now + LOCKOUT_MS });
  assert.deepEqual(parseLock(JSON.stringify({ until: now - 1, fails: 2 }), now), { fails: 2, until: 0 });
  assert.deepEqual(parseLock(JSON.stringify({ until: Infinity }), now), { fails: 0, until: 0 });
});

test('저장소가 막힌 기기에서도 오류 없이', () => {
  const ok = memStore();
  assert.doesNotThrow(() => saveLock([brokenStore(), ok, null], { fails: 0, until: 9_000 }));
  assert.deepEqual(loadLock([brokenStore(), ok, undefined], 0), { fails: 0, until: 9_000 });
  assert.deepEqual(loadLock(undefined, 0), { fails: 0, until: 0 });
});
