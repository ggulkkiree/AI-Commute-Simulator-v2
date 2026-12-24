import { test } from 'node:test';
import assert from 'node:assert/strict';
import { josa, hasBatchim, countWord } from '../../src/engine/korean.js';

test('받침 판단', () => {
  assert.equal(hasBatchim('햇살약국'), true);
  assert.equal(hasBatchim('시청'), true);
  assert.equal(hasBatchim('햇살빌라 앞'), true);
  assert.equal(hasBatchim('중앙로'), false);
  assert.equal(hasBatchim('7'), true);  // 칠
  assert.equal(hasBatchim('2'), false); // 이
  assert.equal(josa('8:05', '이에요/예요'), '8:05이에요'); // 여덟 시 오 분이에요
  assert.equal(josa('8:00', '이에요/예요'), '8:00예요'); // 여덟 시예요
});

test('을/를, 이에요/예요, 으로/로', () => {
  assert.equal(josa('햇살약국', '을/를'), '햇살약국을');
  assert.equal(josa('중앙로', '을/를'), '중앙로를');
  assert.equal(josa('햇살빌라 앞', '이에요/예요'), '햇살빌라 앞이에요');
  assert.equal(josa('햇살마을', '이에요/예요'), '햇살마을이에요');
  assert.equal(josa('시청사거리', '이에요/예요'), '시청사거리예요');
  assert.equal(josa('햇살마을', '으로/로'), '햇살마을로');
  assert.equal(josa('햇살약국', '으로/로'), '햇살약국으로');
  assert.equal(josa('중앙로', '으로/로'), '중앙로로');
  assert.throws(() => josa('a', '???'));
});

test('정거장 수 읽기', () => {
  assert.equal(countWord(1), '한');
  assert.equal(countWord(2), '두');
  assert.equal(countWord(12), '12');
});
