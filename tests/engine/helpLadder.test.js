import test from 'node:test';
import assert from 'node:assert/strict';
import { world } from '../../src/data/index.js';
import { createRng, pick } from '../../src/engine/random.js';
import { initBag, bagReducer, bagNext, initCard, cardReducer, blockNext } from '../../src/engine/homeE1.js';
import { initBusStop, busStopReducer, currentBus, shouldBoard, busStopSummary } from '../../src/engine/sceneMachines/busStop.js';
import { fromBusStop, sceneScore } from '../../src/engine/scoring.js';
import { createWorkTask, workReducer } from '../../src/engine/workTasks.js';
import { AUTO_HELP_MS, MIN_AFTER_SPEECH, SLOW_FACTOR, helpDelay } from '../../src/engine/sceneTimer.js';
import { initWeatherApp, weatherAppReducer, weatherNext, initEntryItems, entryItemsReducer, entryNext } from '../../src/engine/homeE2.js';

// 도움의 마지막 칸(반짝임)만 따라가도 언제나 끝까지 갈 수 있어야 함 (글을 못 읽는 학생의 마지막 길).
// 물건을 아무렇게나 넣고 뺀 다음, 반짝이는 것 하나씩만 눌러 봄: 뺄 것 → 넣을 것 → 끝내는 단추
const LEVELS = ['ga', 'na', 'da'];
const SEEDS = [1, 2, 3, 4, 5, 6];
const { items, companies, weather: weathers } = world;

function follow(s, { next, reducer, toggle, submit, ids }, rng) {
  for (let i = 0; i < 14; i += 1) s = reducer(s, toggle(pick(rng, ids(s)))); // 엉망으로
  let presses = 0;
  while (!s.done && presses < 24) {
    const { out, put, ok } = next(s);
    assert.ok(out.length || put.length || ok, '반짝이는 것이 하나도 없음');
    assert.ok(!(out.length && put.length), '뺄 것과 넣을 것이 한꺼번에 반짝임');
    const before = s;
    s = reducer(s, ok ? submit : toggle((out.length ? out : put)[0]));
    assert.notEqual(s, before, '눌러도 아무 일이 없음');
    presses += 1;
  }
  assert.ok(s.done, '반짝임만 따라갔는데 끝나지 않음');
  return s;
}
const each = (fn) => { for (const level of LEVELS) for (const w of weathers) for (const company of companies) for (const seed of SEEDS) fn({ level, weather: w, company, seed }, createRng(`${level}${w.id}${company.id}${seed}`)); };

test('가방: 아무렇게나 넣은 다음에도 반짝임만 따라가면 끝남', () => {
  each((o, rng) => follow(initBag({ items, ...o }), {
    next: bagNext, reducer: bagReducer, toggle: (itemId) => ({ type: 'TOGGLE_ITEM', itemId }), submit: { type: 'SUBMIT' }, ids: (s) => s.pool.map((x) => x.id),
  }, rng));
});

test('현관: 아무렇게나 집은 다음에도 반짝임만 따라가면 끝남', () => {
  each((o, rng) => follow(initEntryItems({ items, ...o }), {
    next: entryNext, reducer: entryItemsReducer, toggle: (itemId) => ({ type: 'TOGGLE_ITEM', itemId }), submit: { type: 'LEAVE_HOME' }, ids: (s) => s.shelfItems.map((x) => x.id),
  }, rng));
});

test('날씨 물건 여러 개 고르기: 아무렇게나 고른 다음에도 반짝임만 따라가면 끝남', () => {
  // 지금 날씨는 모두 '하나 고르기'라서, 두 가지가 필요한 날씨를 만들어 확인 (선생님이 날씨를 더할 때를 위해)
  const need = (itemIds, mode) => ({ type: 'requireItem', itemIds, mode });
  const two = [{ id: 'snow', name: '눈', effects: [need(['coat', 'umbrella'], 'all')] }, { id: 'dust', name: '먼지', effects: [need(['mask'], 'all'), need(['water', 'fan'], 'any')] }];
  for (const level of ['ga', 'na']) for (const w of two) for (const seed of SEEDS) {
    const s = initWeatherApp({ items, weather: w, level, seed });
    assert.equal(s.multiSelect, true);
    follow(s, { next: weatherNext, reducer: weatherAppReducer, toggle: (optionId) => ({ type: 'TOGGLE_OPTION', optionId }), submit: { type: 'SUBMIT' }, ids: (x) => x.options.map((q) => q.id) }, createRng(`${level}${w.id}${seed}`));
  }
});

test('계획표: 걷기와 버스를 바꿔 놓아도 아직 안 놓은 것이 반짝이고, 따라가면 끝남', () => {
  const plan = { wakeUp: 445, leaveHome: 500, atStop: 510, busArrival: 517, ride: 14, walkToCompany: 6, startTime: 540, arrivalBuffer: 5, routineMinutes: 55, walkToStop: 10, travel: 40 };
  const routine = [{ activityId: 'wash', minutes: 25 }, { activityId: 'dress', minutes: 30 }];
  for (const level of LEVELS) for (const seed of SEEDS) for (const first of [null, 'walk', 'bus']) {
    let s = initCard({ plan, routine, method: 'B', level, seed });
    for (let i = 0; i < 6 && !s.timelineReady; i += 1) {
      const id = i === 1 && first && s.slotOrder.includes(first) ? first : blockNext(s); // 두 번째 자리는 학생이 마음대로
      assert.ok(id && !s.placed.includes(id), `${level}: 이미 놓은 것이 반짝임 (${id})`);
      const before = s;
      s = cardReducer(s, { type: 'PLACE_BLOCK', blockId: id, slotIndex: s.placed.findIndex((x) => x == null) });
      assert.notEqual(s, before);
    }
    assert.equal(s.timelineReady, true, `${level} ${first}`);
    assert.equal(s.wrongAttempts, 0);
    assert.equal(cardReducer(s, { type: 'CONFIRM_TIMELINE' }).done, true);
  }
});

test('만원 버스는 내 버스여도 보내는 것이 정답이고, 기다리는 동안 누른 힌트는 점수에 안 들어감', () => {
  assert.equal(shouldBoard({ target: true }), true);
  assert.equal(shouldBoard({ target: true, crowded: true }), false);
  assert.equal(shouldBoard({ target: false }), false);
  assert.equal(shouldBoard(null), false);
  const co = companies.find((c) => c.id === 'sunshine-bakery');
  const bus = (o) => ({ routeId: co.routeId, number: '200', busType: 'trunk', headsign: '종점', ...o });
  const run = { plan: { atStop: 500 }, busQueue: [bus({ arrivalMinute: 505, target: true, crowded: true }), bus({ arrivalMinute: 512, target: true })], incidents: ['crowded-bus'] };
  let s = initBusStop(run, world.supportLevels.na);
  for (let i = 0; i < 4 && s.phase !== 'boarded'; i += 1) {
    for (let k = 0; k < 3; k += 1) s = busStopReducer(s, { type: 'hint' }); // 버스를 기다리며 힌트를 여러 번
    s = busStopReducer(s, { type: 'arrived' });
    s = busStopReducer(s, { type: 'choose', board: shouldBoard(currentBus(s)) });
    s = busStopReducer(s, { type: s.phase === 'departing' ? 'departed' : 'cardTapped' });
  }
  assert.equal(s.phase, 'boarded');
  assert.equal(s.errors, 0);
  assert.equal(sceneScore(fromBusStop(busStopSummary(s))), 3);
});

test('저절로 나오는 도움: 다음 칸은 시간이 끝나기 전에, 느리게·제한 없음에서는 첫 칸을 더 기다림', () => {
  for (const level of ['na', 'da']) {
    assert.ok(AUTO_HELP_MS[level] < MIN_AFTER_SPEECH, '말이 끝난 뒤 남겨 주는 시간 안에 다음 도움이 나와야 함');
    assert.equal(helpDelay(level, 'normal'), AUTO_HELP_MS[level]);
    assert.equal(helpDelay(level, 'slow'), Math.round(AUTO_HELP_MS[level] * SLOW_FACTOR));
    assert.equal(helpDelay(level, 'unlimited'), AUTO_HELP_MS[level] * 3);
    assert.equal(helpDelay(level, 'unlimited', 1), AUTO_HELP_MS[level]); // 한 번 시작한 도움은 보통 빠르기로
  }
});

test('빵 담기 힌트: 2칸은 주문서에서 볼 줄만, 빵이 반짝이는 것은 3칸(나 수준은 한 번)', () => {
  let s = createWorkTask('sunshine-bakery', { level: 'na', seed: 3 });
  const press = () => { s = workReducer(s, { type: 'hint' }); return s.activeHint; };
  assert.equal(press(), null);
  assert.equal(press().look, true);
  assert.equal(s.hintsUsed, 0);
  const third = press();
  assert.equal(third.look, undefined);
  assert.equal(third.slotId, 'box');
  assert.equal(s.hintsUsed, 1);
  // 정답 힌트를 다 쓴 다음: 정답 대신 볼 줄을 다시 알려 주고, 또 세지 않음
  const bread = s.items.find((it) => it.typeId === third.typeId);
  for (let i = 0; i < third.required; i += 1) s = workReducer(s, { type: 'place', itemId: s.items.filter((it) => it.typeId === bread.typeId)[i].id, slotId: 'box' });
  press(); press();
  const asks = s.hintAsks;
  for (let i = 0; i < 3; i += 1) assert.equal(press().look, true);
  assert.equal(s.hintsUsed, 1);
  assert.equal(s.hintAsks, asks);
});

test('다 챙겼으면 물건이 아니라 끝내는 단추만 반짝임', () => {
  const company = companies.find((c) => c.requiredItems?.length);
  let s = initBag({ items, company, weather: weathers.find((w) => w.id === 'rain'), level: 'na', seed: 1 });
  assert.equal(bagNext(s).ok, false);
  for (const id of bagNext(s).put) s = bagReducer(s, { type: 'TOGGLE_ITEM', itemId: id });
  assert.deepEqual(bagNext(s), { out: [], put: [], ok: true });
  const toy = s.pool.find((x) => x.distractor).id;
  s = bagReducer(s, { type: 'TOGGLE_ITEM', itemId: toy });
  assert.deepEqual(bagNext(s), { out: [toy], put: [], ok: false }); // 안 가져갈 물건부터 빼기
});
