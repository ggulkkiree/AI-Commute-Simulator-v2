import { test } from 'node:test';
import assert from 'node:assert/strict';
import { guardInput, isInputGuarded, resetInputGuard, createPressGate } from '../../src/ui/inputGuard.js';
import { speechTimeoutMs, cleanForSpeech, pickKoreanVoice, clampRate } from '../../src/ui/speechCore.js';

test('화면 전환 직후 400ms 동안은 입력을 막는다', () => {
  resetInputGuard();
  guardInput(400, 1000);
  assert.equal(isInputGuarded(1200), true);
  assert.equal(isInputGuarded(1401), false);
});

test('연타 방지: debounce 안의 두 번째 누름은 무시', () => {
  resetInputGuard();
  const accept = createPressGate(700);
  assert.equal(accept(5000), true);
  assert.equal(accept(5300), false);
  assert.equal(accept(5701), true);
});

test('연타 방지: 교사 키패드처럼 짧게 설정 가능', () => {
  resetInputGuard();
  const accept = createPressGate(100);
  assert.equal(accept(1000), true);
  assert.equal(accept(1150), true);
});

test('연타 방지: 전환 가드 중에는 첫 누름도 무시', () => {
  resetInputGuard();
  guardInput(400, 2000);
  const accept = createPressGate(700);
  assert.equal(accept(2100), false);
  assert.equal(accept(2500), true);
});

test('말하는 중 안전 타임아웃: 길수록·느릴수록 길고 30초를 넘지 않는다', () => {
  const short = speechTimeoutMs('안녕하세요', 1);
  const long = speechTimeoutMs('이번 정류장은 햇살베이커리 앞입니다. 다음 정류장은 햇살마을입니다.', 1);
  assert.ok(long > short);
  assert.ok(speechTimeoutMs('안녕하세요', 0.7) > short);
  assert.ok(speechTimeoutMs('가'.repeat(1000)) <= 30000);
  assert.ok(short >= 3000);
});

test('TTS 문장 다듬기: 이모지 제거', () => {
  assert.equal(cleanForSpeech('🚌 타요'), '타요');
  assert.equal(cleanForSpeech('  두 칸   띄움 '), '두 칸 띄움');
});

test('한국어 음성 고르기', () => {
  assert.equal(pickKoreanVoice([{ lang: 'en-US' }]), null);
  const v = pickKoreanVoice([{ lang: 'en-US' }, { lang: 'ko-KR', localService: false, name: 'a' }, { lang: 'ko-KR', localService: true, name: 'b' }]);
  assert.equal(v.name, 'b');
});

test('음성 속도는 0.7~1.0', () => {
  assert.equal(clampRate(0.5), 0.7);
  assert.equal(clampRate(1.4), 1);
  assert.equal(clampRate('x'), 1);
  assert.equal(clampRate(0.85), 0.85);
});
