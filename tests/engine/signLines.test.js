import test from 'node:test';
import assert from 'node:assert/strict';
import { signLines } from '../../src/engine/signLines.js';

test('간판: 들어가면 한 줄 그대로', () => {
  assert.deepEqual(signLines('햇살마트', 260), { lines: ['햇살마트'], squeeze: 1 });
});

test('간판: 띄어 쓴 이름은 낱말에서 나눔 (낱말 가운데를 자르지 않음)', () => {
  assert.deepEqual(signLines('햇살 베이커리', 196).lines, ['햇살', '베이커리']);
  assert.deepEqual(signLines('햇살 베이커리 카페', 224).lines, ['햇살 베이커리', '카페']);
});

test('간판: 한두 글자만 넘치면 글자를 조금 줄여 한 줄로', () => {
  const r = signLines('햇살편의점', 160);
  assert.deepEqual(r.lines, ['햇살편의점']);
  assert.ok(r.squeeze < 1 && r.squeeze > 0.6);
});

test('간판: 아주 긴 이름은 글자 수로 나눔 — 빠지는 글자가 없음', () => {
  const name = '햇살동주민센터어린이도서관';
  const r = signLines(name, 200);
  assert.equal(r.lines.join(''), name);
  assert.equal(r.squeeze, 1);
});
