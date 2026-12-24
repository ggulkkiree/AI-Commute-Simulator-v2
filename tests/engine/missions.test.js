import { test } from 'node:test';
import assert from 'node:assert/strict';
import { missionsOf, missionAdvance, missionAdvanceState, missionAgain, unsureOf } from '../../src/data/missions.js';
import { initAlarm, alarmReducer, initBag, bagReducer } from '../../src/engine/homeE1.js';
import { initWeatherApp, initEntryItems, entryItemsReducer } from '../../src/engine/homeE2.js';
import { world } from '../../src/data/index.js';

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

// 사람 눈 QA 2026-12-25: 시각이 틀리고 알람이 꺼져 있는데 '시각 ✓ 켜짐 ✓'로 보였음
test('판단하는 할 일은 정말 끝났을 때만 ✓, 틀렸다고 들으면 그 할 일로 되돌아간다', () => {
  const m = missionsOf({ scene: 'alarm' }, ctx);
  let s = { ...initAlarm({ correctWake: 450, level: 'na', seed: 3 }), enabled: true };
  s = alarmReducer(alarmReducer(s, { type: 'SET_TIME', minutes: 480 }), { type: 'SAVE' });
  assert.equal(s.done, false);
  assert.deepEqual(unsureOf(m, s), ['time', 'on'], '틀린 동안에는 ✓ 하지 않음');
  assert.equal(missionAgain(m, 2, s), 0, '시각이 틀림 → 시각부터');
  s = alarmReducer({ ...s, enabled: false }, { type: 'SAVE' });
  assert.equal(missionAgain(m, 2, s), 1, '꺼져 있음 → 켜짐부터');
  s = alarmReducer(alarmReducer({ ...s, enabled: true }, { type: 'SET_TIME', minutes: 450 }), { type: 'SAVE' });
  assert.equal(s.done, true);
  assert.deepEqual(unsureOf(m, s), []);
  assert.equal(missionAdvanceState(m, 0, s, s), 3);
});

test('가방·현관: 빠진 것이 있으면 넣기로, 안 가져갈 것만 있으면 다시 보기로', () => {
  const company = world.companies.find((c) => c.id === 'haessal-bakery') ?? world.companies[0]; const weather = world.weather.find((w) => w.id === 'rain');
  const bag = missionsOf({ scene: 'bag' }, ctx);
  let b = initBag({ items: world.items, company, weather, level: 'na', seed: 5 });
  b = bagReducer(bagReducer(b, { type: 'TOGGLE_ITEM', itemId: 'phone' }), { type: 'SUBMIT' });
  assert.equal(missionAgain(bag, 2, b), 0);
  const extra = b.pool.find((x) => b.distractorIds.includes(x.id)).id;
  b = bagReducer(bagReducer(b, { type: 'TOGGLE_ITEM', itemId: extra }), { type: 'SUBMIT' });
  assert.equal(missionAgain(bag, 2, b), 1);
  const hall = missionsOf({ scene: 'entryItems' }, ctx);
  let e = entryItemsReducer(initEntryItems({ company, weather, items: world.items, level: 'na', seed: 5 }), { type: 'LEAVE_HOME' });
  assert.equal(missionAgain(hall, 2, e), 0);
  for (const id of e.mustGrabIds) e = entryItemsReducer(e, { type: 'TOGGLE_ITEM', itemId: id });
  e = entryItemsReducer(entryItemsReducer(e, { type: 'TOGGLE_ITEM', itemId: e.shelfItems.find((x) => x.distractor).id }), { type: 'LEAVE_HOME' });
  assert.equal(e.done, false);
  assert.equal(missionAgain(hall, 2, e), 1);
});

test("날씨 보기: '다 골랐어요' 단추가 있는 날에만 그 할 일이 있다", () => {
  const two = { id: 'x', effects: [{ type: 'requireItem', itemIds: ['umbrella'], mode: 'all' }, { type: 'requireItem', itemIds: ['water', 'fan'], mode: 'any' }] };
  for (const level of ['ga', 'na', 'da']) {
    for (const weather of [...world.weather, two]) {
      const ids = missionsOf({ scene: 'weatherApp' }, { ...ctx, weather, level }).map((x) => x.id);
      assert.equal(ids.includes('ok'), initWeatherApp({ weather, items: world.items, level }).multiSelect, `${weather.id} ${level}`);
    }
  }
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
