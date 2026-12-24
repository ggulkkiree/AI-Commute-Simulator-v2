import { test } from 'node:test';
import assert from 'node:assert/strict';
import { missionsOf, missionAdvance, missionAdvanceState } from '../../src/data/missions.js';

const ctx = { plan: { busNumber: '200' }, company: { name: '햇살 베이커리' }, boardStop: { name: '햇살아파트' }, alightStop: { name: '시장 앞' } };

test('모든 장면에 할 일 목록이 있다 (결과 화면 빼고)', () => {
  for (const scene of ['walk', 'busStop', 'busRide']) assert.ok(missionsOf({ scene }, ctx).length >= 3, scene);
  for (const scene of ['card', 'alarm', 'bag', 'morning', 'weatherApp', 'entryItems', 'contact', 'clockIn', 'work', 'clockOut']) assert.ok(missionsOf({ scene }, ctx).length >= 2, scene);
  assert.equal(missionsOf({ scene: 'result' }, ctx), null);
});

test('선택 장면: 장면 상태로 앞으로만 간다', () => {
  const m = missionsOf({ scene: 'clockIn' }, { person: { name: '김 팀장님' } });
  assert.match(m[2].text, /김 팀장님께/);
  let i = missionAdvanceState(m, 0, { phase: 'stamp' });
  assert.equal(i, 0);
  i = missionAdvanceState(m, i, { phase: 'items' }); assert.equal(i, 1);
  i = missionAdvanceState(m, i, { phase: 'greet' }); assert.equal(i, 2);
  i = missionAdvanceState(m, i, { phase: 'items' }); assert.equal(i, 2);
  i = missionAdvanceState(m, i, { phase: 'greet', done: true }); assert.equal(i, 3);
});

test('알람: 처음 값에서 바꾸면 1번 ✓ (맞았는지는 알려 주지 않음)', () => {
  const m = missionsOf({ scene: 'alarm' }, ctx);
  const s0 = { hour12: 7, minute: 0, isPM: false, enabled: false };
  assert.equal(missionAdvanceState(m, 0, s0, s0), 0);
  assert.equal(missionAdvanceState(m, 0, { ...s0, minute: 5 }, s0), 1);
});

test('출근 카드 방식 B·C는 다른 할 일', () => {
  assert.match(missionsOf({ scene: 'card', params: { timePlan: 'B' } }, ctx)[0].text, /블록/);
  assert.match(missionsOf({ scene: 'card', params: { timePlan: 'C' } }, ctx)[0].text, /지도 앱/);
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

test('정류장: 다른 버스를 타거나 내 버스를 놓치면 "타기"로 되돌아감 (카드까지 간 것처럼 보이지 않게)', () => {
  const list = missionsOf({ scene: 'busStop' }, { plan: { busNumber: '200' } });
  const choose = list.findIndex((m) => m.id === 'choose');
  const boarding = missionAdvance(list, 0, 'busStop:boarding');
  assert.equal(boarding, choose + 1);
  assert.equal(missionAdvance(list, boarding, 'busStop:wrongBus'), choose);
  assert.equal(missionAdvance(list, 0, 'busStop:missed'), 0, '아직 앞 단계면 앞으로 보내지 않음');
});

test('버스에서 연락하는 판: 자리부터 고르고, 버스 안에서는 자리를 또 묻지 않는다', () => {
  const m = missionsOf({ scene: 'contact' }, { onBus: true });
  assert.equal(m[0].id, 'place');
  assert.equal(missionAdvanceState(m, 0, { phase: 'place' }), 0);
  assert.equal(missionAdvanceState(m, 0, { phase: 'pickContact' }), 1);
  assert.equal(missionsOf({ scene: 'contact' }, {})[0].id, 'think');
  assert.equal(missionsOf({ scene: 'busRide' }, { placed: true })[0].id, 'bell');
  assert.equal(missionsOf({ scene: 'busRide' }, {})[0].id, 'place');
});
