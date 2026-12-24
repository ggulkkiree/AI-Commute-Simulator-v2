import test from 'node:test';
import assert from 'node:assert/strict';
import { planTraffic, carState, decideCross } from '../../src/engine/street.js';

test('2. planTraffic: 같은 seed면 동일한 일정표를 생성한다', () => {
  const a = planTraffic({ crosswalkIds: ['e25'], level: 'na', seed: 42, durationSec: 120 });
  const b = planTraffic({ crosswalkIds: ['e25'], level: 'na', seed: 42, durationSec: 120 });
  assert.deepEqual(a, b);
  assert.ok(a.e25.length > 0);
});

test('3. planTraffic: 다 수준은 차량 간격이 항상 8초 이상이고 연속 2대가 없다', () => {
  for (let seed = 1; seed <= 5; seed++) {
    const plan = planTraffic({ crosswalkIds: ['e25'], level: 'da', seed, durationSec: 300 });
    const cars = plan.e25;
    assert.ok(cars.length >= 5);
    for (let i = 1; i < cars.length; i++) {
      const clearGap = cars[i].enterAt - (cars[i - 1].enterAt + cars[i - 1].passSec);
      assert.ok(clearGap >= 8 - 1e-6, `clearGap=${clearGap}`);
      assert.ok(cars[i].enterAt - cars[i - 1].enterAt >= 8);
    }
  }
});

test('4. planTraffic: 가 수준은 여러 seed에서 연속 2대(간격 1초) 패턴이 등장하고 3연속은 없다', () => {
  let doubles = 0;
  for (let seed = 1; seed <= 10; seed++) {
    const cars = planTraffic({ crosswalkIds: ['e25'], level: 'ga', seed, durationSec: 300 }).e25;
    for (let i = 1; i < cars.length; i++) {
      const diff = Number((cars[i].enterAt - cars[i - 1].enterAt).toFixed(1));
      if (diff === 1) {
        doubles++;
        if (i >= 2) {
          const prevDiff = Number((cars[i - 1].enterAt - cars[i - 2].enterAt).toFixed(1));
          assert.notEqual(prevDiff, 1);
        }
      }
    }
  }
  assert.ok(doubles > 0);
});

test('5. carState: progress 경계(0, 0.14, 0.15, 0.80, 0.81)의 위험·안전 판정', () => {
  const plan = { cw1: [{ carId: 'c1', enterAt: 10, passSec: 10, dir: 'L', kind: 'car' }] };

  const s0 = carState(plan, 'cw1', 10.0); // progress 0.00
  assert.equal(s0.approaching, true);
  assert.equal(s0.danger, true);

  const s14 = carState(plan, 'cw1', 11.4); // progress 0.14
  assert.equal(s14.approaching, true);
  assert.equal(s14.danger, true);

  const s15 = carState(plan, 'cw1', 11.5); // progress 0.15
  assert.equal(s15.approaching, false);
  assert.equal(s15.danger, true);

  const s80 = carState(plan, 'cw1', 18.0); // progress 0.80
  assert.equal(s80.approaching, false);
  assert.equal(s80.danger, true);

  const s81 = carState(plan, 'cw1', 18.1); // progress 0.81
  assert.equal(s81.approaching, false);
  assert.equal(s81.danger, false);
  assert.equal(s81.nextSafeAt, 18.1);
});

test('6. carState: nextSafeAt 시점에는 안전하며 연속 2대 겹침도 끝까지 기다린다', () => {
  const plan = {
    cw1: [
      { carId: 'c1', enterAt: 5, passSec: 3, dir: 'R', kind: 'car' },
      { carId: 'c2', enterAt: 6, passSec: 3, dir: 'R', kind: 'bus' },
    ],
  };
  const mid = carState(plan, 'cw1', 5.5);
  assert.equal(mid.danger, true);
  assert.ok(mid.nextSafeAt > 6 + 3 * 0.8);
  assert.equal(carState(plan, 'cw1', mid.nextSafeAt).danger, false);
});

test('7. decideCross: 위험할 때 cross_while_car와 차분한 메시지를 반환한다', () => {
  const plan = { cw1: [{ carId: 'c1', enterAt: 10, passSec: 3, dir: 'L', kind: 'truck' }] };
  const bad = decideCross(plan, 'cw1', 10.2);
  assert.equal(bad.ok, false);
  assert.equal(bad.code, 'cross_while_car');
  assert.equal(bad.message, '차가 지나갈 때까지 기다려요.');

  const ok = decideCross(plan, 'cw1', 13.0);
  assert.equal(ok.ok, true);
  assert.equal(ok.code, null);
});

