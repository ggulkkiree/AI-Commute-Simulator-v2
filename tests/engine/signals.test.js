import { test } from 'node:test';
import assert from 'node:assert/strict';
import { signalAt, signalStates, crossingDecision, signalModeFor, showRedRemain, cycleLength } from '../../src/engine/signals.js';
import { haessalDong } from '../../src/data/world/maps/haessalDong.js';

const sig = { id: 's', cycle: { green: 7, flash: 5, red: 18 }, offset: 0 };

test('보행 신호 3단계: 초록 7초 → 깜빡임 5초 → 빨강 18초, 30초 주기', () => {
  assert.equal(cycleLength(sig), 30);
  assert.deepEqual(signalAt(sig, 0), { phase: 'green', remain: 7, walkRemain: 12 });
  assert.equal(signalAt(sig, 6.9).phase, 'green');
  assert.equal(signalAt(sig, 7).phase, 'flash');
  assert.equal(signalAt(sig, 11.9).phase, 'flash');
  assert.equal(signalAt(sig, 12).phase, 'red');
  assert.equal(signalAt(sig, 12).remain, 18);
  assert.equal(signalAt(sig, 12).walkRemain, 0);
  assert.equal(signalAt(sig, 30).phase, 'green'); // 다시 처음
});

test('offset만큼 어긋나게 시작하고, 음수 시각도 안전', () => {
  assert.equal(signalAt({ ...sig, offset: 15 }, 0).phase, 'red');   // 15초 = 빨강 3초째
  assert.equal(signalAt({ ...sig, offset: 15 }, 15).phase, 'green');
  assert.equal(signalAt(sig, -1).phase, 'red');
});

test('지도 전체 신호 상태', () => {
  const st = signalStates(haessalDong, 0);
  assert.equal(Object.keys(st).length, haessalDong.signals.length);
  assert.equal(st['sig-i4-main'].phase, 'green');
});

test('횡단보도 들어가기 판단: 초록=go, 빨강·깜빡임은 auto=wait / self=violation, 신호 없는 횡단보도·off는 늘 go', () => {
  const cw = { kind: 'crosswalk', signalId: 's' };
  const green = { s: { phase: 'green' } }; const flash = { s: { phase: 'flash' } }; const red = { s: { phase: 'red' } };
  assert.equal(crossingDecision('auto', cw, green), 'go');
  assert.equal(crossingDecision('auto', cw, flash), 'wait');
  assert.equal(crossingDecision('auto', cw, red), 'wait');
  assert.equal(crossingDecision('self', cw, flash), 'violation');
  assert.equal(crossingDecision('self', cw, red), 'violation');
  assert.equal(crossingDecision('off', cw, red), 'go');
  assert.equal(crossingDecision('self', { kind: 'crosswalk', signalId: null }, red), 'go');
  assert.equal(crossingDecision('self', { kind: 'sidewalk' }, red), 'go');
});

test('거리 변수 수준 → 신호 모드, 빨간불 남은 초는 스스로 지키기에서 숨김', () => {
  assert.equal(signalModeFor(0), 'off');
  assert.equal(signalModeFor(1), 'auto');
  assert.equal(signalModeFor(2), 'auto');
  assert.equal(signalModeFor(3), 'self');
  assert.equal(signalModeFor(5), 'self');
  assert.equal(showRedRemain('auto'), true);
  assert.equal(showRedRemain('self'), false);
});
