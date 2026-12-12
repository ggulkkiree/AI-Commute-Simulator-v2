import { test } from 'node:test';
import assert from 'node:assert/strict';
import { voiceKey, lookupVoice, voiceSpeechText } from '../../src/ui/voicePack.js';

test('voiceKey shares speech cleanup, preserves numbers/punctuation and is idempotent', () => {
  assert.equal(voiceKey(' 🚌  200번을\n 확인해요.  '), '200번을 확인해요.');
  assert.equal(voiceKey('세수·양치 • 옷 입기'), '세수, 양치 , 옷 입기');
  assert.equal(voiceKey(null), '');
  const key = voiceKey(' ⏰ 8:20까지\t출근해요! ');
  assert.equal(key, '⏰ 8:20까지 출근해요!'); // Existing cleanForSpeech preserves U+23F0.
  assert.equal(voiceKey(key), key);
});

test('lookup normalizes keys, respects base URLs, and safely misses absent/invalid entries', () => {
  const pack = { files: { '200번을 확인해요.': '012345abcdef.mp3', '정류장이에요.': 'abcdef012345.ogg', '왔어요.': '123456abcdef.wav' } };
  assert.equal(lookupVoice(pack, ' 🚌 200번을  확인해요. ', '/commute/'), '/commute/voice/f1/012345abcdef.mp3');
  assert.equal(lookupVoice(pack, '정류장이에요.'), '/voice/f1/abcdef012345.ogg');
  assert.equal(lookupVoice(pack, '왔어요.', './'), './voice/f1/123456abcdef.wav');
  assert.equal(lookupVoice(pack, '다른 문장이에요.'), null);
  assert.equal(lookupVoice(null, '왔어요.'), null);
  assert.equal(lookupVoice({}, '왔어요.'), null);
  assert.equal(lookupVoice({ files: { '왔어요.': '../outside.mp3' } }, '왔어요.'), null);
  assert.equal(lookupVoice({ files: Object.create({ '왔어요.': '123456abcdef.wav' }) }, '왔어요.'), null);
});

test('only generation input spells out Korean route numbers, clock hours and minutes', () => {
  assert.equal(voiceSpeechText('200번 버스로 8:20까지 가요.'), '이백 번 버스로 여덟 시 이십 분까지 가요.');
  assert.equal(voiceSpeechText('09:00 출근, 13:05 퇴근이에요.'), '아홉 시 출근, 한 시 오 분 퇴근이에요.');
  assert.equal(voiceSpeechText('510번은 10분 뒤에 와요. 1200원이 필요해요.'), '오백십 번은 십 분 뒤에 와요. 천이백 원이 필요해요.');
  assert.equal(voiceSpeechText('70-1번을 타요.'), '칠십 다시 일 번을 타요.');
  assert.equal(voiceKey('8:20에 200번을 타요.'), '8:20에 200번을 타요.');
});
