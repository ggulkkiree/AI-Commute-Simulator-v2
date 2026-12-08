import { test } from 'node:test';
import assert from 'node:assert/strict';
import { missionsOf, missionAdvance } from '../../src/data/missions.js';

const ctx = { plan: { busNumber: '200' }, company: { name: '햇살 베이커리' }, boardStop: { name: '햇살아파트' }, alightStop: { name: '시장 앞' } };

test('움직이는 장면만 할 일 목록이 있다', () => {
  for (const scene of ['walk', 'busStop', 'busRide']) assert.ok(missionsOf({ scene }, ctx).length >= 3, scene);
  for (const scene of ['card', 'morning', 'contact', 'work']) assert.equal(missionsOf({ scene }, ctx), null, scene);
});

test('정류장: 잘못된 버스를 보내도 되돌아가지 않고, 탈 때 다음으로', () => {
  const m = missionsOf({ scene: 'busStop' }, ctx);
  let i = 0;
  i = missionAdvance(m, i, 'busStop:approaching'); assert.equal(i, 0);
  i = missionAdvance(m, i, 'busStop:dwelling'); assert.equal(i, 1);
  i = missionAdvance(m, i, 'busStop:passed'); assert.equal(i, 1);
  i = missionAdvance(m, i, 'busStop:dwelling'); assert.equal(i, 1);
  i = missionAdvance(m, i, 'busStop:boarding'); assert.equal(i, 2);
  i = missionAdvance(m, i, 'busStop:boarded'); assert.equal(i, 3);
});

test('걷기: 횡단보도가 없어도 도착하면 모두 끝', () => {
  const m = missionsOf({ scene: 'walk', params: { from: 'home' } }, ctx);
  assert.equal(missionAdvance(m, missionAdvance(m, 0, 'walk:tapNode'), 'walk:arrived'), 3);
  assert.match(m[0].text, /햇살아파트 정류장을/);
  assert.match(missionsOf({ scene: 'walk', params: { from: 'alight' } }, ctx)[0].text, /햇살 베이커리를/);
});

test('정답을 말하지 않는다 (정류장 할 일에 타야 할지 보낼지 정해 주지 않음)', () => {
  const texts = missionsOf({ scene: 'busStop' }, ctx).map((m) => m.text).join(' ');
  assert.match(texts, /내 버스면 '타요', 아니면 '보내요'/);
});
