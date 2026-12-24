import { test } from 'node:test';
import assert from 'node:assert/strict';
import { voiceKey, lookupVoice, voiceParts, voiceSpeechText } from '../../src/ui/voicePack.js';
import { readFileSync } from 'node:fs';
import { world } from '../../src/data/index.js';
import { contactReducer, initContact, REASON_PHRASES } from '../../src/engine/contact.js';

const REAL = JSON.parse(readFileSync('public/voice/f1/manifest.json', 'utf8'));
test('여러 값이 섞인 힌트도 준비된 목소리로 나옴 (정류장 마지막 힌트, 다 수준 연락 힌트)', () => {
  for (const same of ['같아요.', '달라요.']) for (const press of ['타요', '보내요', '다시 봐요']) assert.ok(voiceParts(REAL, `${same} '${press}'를 눌러요.`), `${same} ${press}`);
  for (const company of world.companies) for (const reason of Object.keys(REASON_PHRASES)) for (const lateMinutes of [5, 20, 55]) {
    const person = world.people.find((p) => p.id === company.contactPersonId).name.replace(/님$/, '');
    const s0 = initContact({ company: company.name, person, reason, lateMinutes, level: '다', seed: 1 });
    const s = contactReducer(contactReducer(s0, { type: 'SELECT_CONTACT', contactId: s0.answer.contactId }), { type: 'REQUEST_HINT' });
    assert.equal(s.mode, 'sentence');
    assert.ok(voiceParts(REAL, s.activeHint.message), s.activeHint.message);
  }
});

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

test('통째 파일이 없으면 문장마다 찾고, 한 문장이라도 없으면 조각 전체를 기기 목소리로', () => {
  const pack = { files: { '맞아요. 잘했어요.': '000000000001.mp3', '맞아요.': '000000000002.mp3', '이 버스는 510번이에요.': '000000000003.mp3', '같아요?': '000000000004.mp3' } };
  assert.deepEqual(voiceParts(pack, '맞아요. 잘했어요.'), [{ text: '맞아요. 잘했어요.', src: '/voice/f1/000000000001.mp3' }]);
  assert.deepEqual(voiceParts(pack, '이 버스는 510번이에요. 같아요?').map((p) => p.src), ['/voice/f1/000000000003.mp3', '/voice/f1/000000000004.mp3']);
  assert.equal(voiceParts(pack, '이 버스는 152번이에요. 같아요?'), null);
  assert.equal(voiceParts(pack, '없는 말이에요.'), null);
  assert.equal(voiceParts(null, '맞아요.'), null);
  assert.equal(voiceParts(pack, '맞아요')[0].src, '/voice/f1/000000000002.mp3'); // 끝의 마침표만 다르면 같은 말
});

test('숫자를 우리말로 읽음: 세는 말, 버스 번호, 돈, 시각', () => {
  for (const [key, spoken] of [
    ['3번 더 하면 별을 받아요.', '세 번 더 하면 별을 받아요.'],
    ['510번 버스를 기다려요.', '오백십 번 버스를 기다려요.'],
    ['햇살06번 버스예요.', '햇살영육 번 버스예요.'],
    ['200! 똑같은 숫자를 골라요.', '이백! 똑같은 숫자를 골라요.'],
    ['1번째를 생각해 봐요.', '첫 번째를 생각해 봐요.'],
    ['식빵은 2개 필요해요.', '식빵은 두 개 필요해요.'],
    ['교통카드에 10500원 있어요.', '교통카드에 만 오백 원 있어요.'],
    ['50000원을 충전했어요.', '오만 원을 충전했어요.'],
    ['오전 9시 30분까지 가요.', '오전 아홉 시 삼십 분까지 가요.'],
    ['오후 1시까지 가요.', '오후 한 시까지 가요.'],
    ['12시간 일해서 돈을 받았어요.', '열두 시간 일해서 돈을 받았어요.'],
    ['오늘은 4일째예요.', '오늘은 사 일째예요.'],
    ['정확도 85점.', '정확도 팔십오 점.'],
    ["내 버스면 '타요', 아니면 '보내요'를 눌러요.", '내 버스면 타요, 아니면 보내요를 눌러요.'],
    ['오는 버스 앞 번호 보기 (내 버스: 200번)', '오는 버스 앞 번호 보기, 내 버스, 이백 번'],
    ['버스를 타는 쪽 정류장(방면)을 골라요.', '버스를 타는 쪽 정류장을 골라요.'],
  ]) assert.equal(voiceSpeechText(key), spoken);
});

test('only generation input spells out Korean route numbers, clock hours and minutes', () => {
  assert.equal(voiceSpeechText('200번 버스로 8:20까지 가요.'), '이백 번 버스로 여덟 시 이십 분까지 가요.');
  assert.equal(voiceSpeechText('09:00 출근, 13:05 퇴근이에요.'), '아홉 시 출근, 한 시 오 분 퇴근이에요.');
  assert.equal(voiceSpeechText('510번은 10분 뒤에 와요. 1200원이 필요해요.'), '오백십 번은 십 분 뒤에 와요. 천이백 원이 필요해요.');
  assert.equal(voiceSpeechText('70-1번을 타요.'), '칠십 다시 일 번을 타요.');
  assert.equal(voiceKey('8:20에 200번을 타요.'), '8:20에 200번을 타요.');
});
