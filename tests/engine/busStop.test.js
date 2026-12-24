import { test } from 'node:test';
import assert from 'node:assert/strict';
import { initBusStop, busStopReducer as R, currentBus, upcomingBuses, busStopSummary, isBusStopSavePoint, restoreBusStop } from '../../src/engine/sceneMachines/busStop.js';

// 버스 큐: 310(섞는 버스) → 200(회사) → 202
const run = {
  plan: { atStop: 500 },
  busQueue: [
    { number: '310', arrivalMinute: 501, target: false },
    { number: '200', arrivalMinute: 503, target: true },
    { number: '202', arrivalMinute: 505, target: false },
  ],
};
const GA = { askAgain: false, revealAfterErrors: null };
const NA = { askAgain: true, revealAfterErrors: 2 };
const DA = { askAgain: true, revealAfterErrors: 1 };
const play = (s, ...actions) => actions.reduce(R, s);

test('정상: 310 보내고 200 타고 카드 찍기', () => {
  let s = initBusStop(run, GA);
  s = play(s, { type: 'arrived' });
  assert.equal(s.phase, 'dwelling');
  assert.equal(s.clock, 501);
  s = play(s, { type: 'choose', board: false }, { type: 'departed' }, { type: 'arrived' });
  assert.equal(currentBus(s).number, '200');
  assert.equal(s.clock, 503);
  s = play(s, { type: 'choose', board: true });
  assert.equal(s.phase, 'boardingCard');
  s = play(s, { type: 'cardTapped' });
  assert.equal(s.phase, 'boarded');
  const sum = busStopSummary(s);
  assert.equal(sum.boarded, true);
  assert.equal(sum.errors, 0);
});

test('가 수준: 잘못 타면 되묻기 없이 카드 찍고 잘못 탄 버스', () => {
  const s = play(initBusStop(run, GA), { type: 'arrived' }, { type: 'choose', board: true }, { type: 'cardTapped' });
  assert.equal(s.phase, 'wrongBus');
  assert.equal(busStopSummary(s).wrongBoards, 1);
});

test('나 수준: 잘못 고르면 한 번 되묻고, 마음을 바꾸면 다시 고르기', () => {
  let s = play(initBusStop(run, NA), { type: 'arrived' }, { type: 'choose', board: true });
  assert.equal(s.phase, 'confirming');
  assert.equal(s.asks, 1);
  s = play(s, { type: 'confirmAnswer', keep: false });
  assert.equal(s.phase, 'dwelling');
  s = play(s, { type: 'choose', board: false });
  assert.equal(s.phase, 'departing');
  assert.equal(s.errors, 0);
});

test('나 수준: 같은 버스에서 되묻기는 한 번만 (무한 되묻기 방지)', () => {
  let s = play(initBusStop(run, NA), { type: 'arrived' }, { type: 'choose', board: true }, { type: 'confirmAnswer', keep: false });
  s = play(s, { type: 'choose', board: true }); // 또 잘못 고름 → 이번엔 되묻지 않고 적용
  assert.equal(s.phase, 'boardingCard');
  assert.equal(s.asks, 1);
});

test('나 수준: 다음 버스에서는 다시 한 번 되물을 수 있다', () => {
  let s = play(initBusStop(run, NA), { type: 'arrived' }, { type: 'choose', board: true }, { type: 'confirmAnswer', keep: false }, { type: 'choose', board: false }, { type: 'departed' }, { type: 'arrived' });
  s = play(s, { type: 'choose', board: false }); // 회사 버스를 보내려 함
  assert.equal(s.phase, 'confirming');
  assert.equal(s.asks, 2);
});

test('나 수준: 되묻기에서 그래도 타면 잘못 탄 버스', () => {
  const s = play(initBusStop(run, NA), { type: 'arrived' }, { type: 'choose', board: true }, { type: 'confirmAnswer', keep: true }, { type: 'cardTapped' });
  assert.equal(s.phase, 'wrongBus');
  assert.equal(s.errors, 1);
});

test('회사 버스를 보내면 놓침', () => {
  let s = play(initBusStop(run, GA), { type: 'arrived' }, { type: 'choose', board: false }, { type: 'departed' }, { type: 'arrived' });
  s = play(s, { type: 'choose', board: false });
  assert.equal(s.phase, 'missed');
  assert.equal(busStopSummary(s).missedTarget, 1);
});

test('정차 시간이 끝나면: 섞는 버스는 떠나고, 회사 버스면 놓침', () => {
  let s = play(initBusStop(run, GA), { type: 'arrived' }, { type: 'timeout' });
  assert.equal(s.phase, 'departing');
  s = play(s, { type: 'departed' }, { type: 'arrived' }, { type: 'timeout' });
  assert.equal(s.phase, 'missed');
});

test('되묻기·카드 찍는 중에는 시간 끝남이 무시된다', () => {
  let s = play(initBusStop(run, NA), { type: 'arrived' }, { type: 'choose', board: true });
  assert.equal(play(s, { type: 'timeout' }).phase, 'confirming');
  s = play(initBusStop(run, GA), { type: 'arrived' }, { type: 'choose', board: false }, { type: 'departed' }, { type: 'arrived' }, { type: 'choose', board: true });
  assert.equal(play(s, { type: 'timeout' }).phase, 'boardingCard');
});

test('다 수준: 1번 틀린 뒤 다음 버스는 정답이 아니라 "번호 보기" 칸부터 (선생님 QA 2026-12-09: 정답을 먼저 알려 주지 않기)', () => {
  let s = play(initBusStop(run, DA), { type: 'arrived' });
  assert.equal(s.hintRung, 0);
  s = play(s, { type: 'choose', board: true }, { type: 'confirmAnswer', keep: true }, { type: 'cardTapped' });
  s = play(s, { type: 'restartQueue', queue: run.busQueue, addMinutes: 15 }, { type: 'arrived' });
  assert.equal(s.hintRung, 1);
  assert.equal(s.revealed, false);
});

test('도움 사다리: 힌트를 누를 때마다 번호 보기 → 비교 → 정답, 버스마다 처음부터, 저절로 나온 도움도 기록', () => {
  let s = play(initBusStop(run, NA), { type: 'arrived' });
  s = play(s, { type: 'hint' });
  assert.equal(s.hintRung, 1);
  s = play(s, { type: 'hint', auto: true });
  assert.equal(s.hintRung, 2);
  assert.equal(s.revealed, false);
  s = play(s, { type: 'hint' });
  assert.equal(s.hintRung, 3);
  assert.equal(s.revealed, true); // 마지막 칸 = 정답 강조
  assert.equal(play(s, { type: 'hint', auto: true }), s); // 더 올라갈 칸이 없으면 그대로
  const sum = busStopSummary(s);
  assert.equal(sum.hints, 2);
  assert.equal(sum.autoPrompts, 1);
  assert.equal(sum.maxHintRung, 3);
  s = play(s, { type: 'choose', board: !s.queue[s.index].target }, { type: 'confirmAnswer', keep: false });
  if (s.phase === 'dwelling') {
    s = play(s, { type: 'choose', board: Boolean(s.queue[s.index].target) });
  }
  if (s.phase === 'departing') {
    s = play(s, { type: 'departed' }, { type: 'arrived' });
    assert.equal(s.hintRung, 0); // 다음 버스는 다시 스스로부터
  }
});

test('다시 시작: 새 큐, 게임 시계 +분, 횟수 기록', () => {
  let s = play(initBusStop(run, GA), { type: 'arrived' }, { type: 'choose', board: false }, { type: 'departed' }, { type: 'arrived' }, { type: 'choose', board: false });
  const before = s.clock;
  s = play(s, { type: 'restartQueue', queue: [{ number: '200', arrivalMinute: before + 10, target: true }], addMinutes: 2 });
  assert.equal(s.phase, 'approaching');
  assert.equal(s.clock, before + 2);
  assert.equal(s.restarts, 1);
  s = play(s, { type: 'arrived' });
  assert.equal(s.clock, before + 10);
});

test('힌트는 고르는 차례에만 기록되고, 버스를 기다리는 동안과 끝난 장면에서는 세지 않음', () => {
  let s = play(initBusStop(run, GA), { type: 'hint' });
  assert.equal(s.hints, 0); // 버스를 기다리는 중
  s = play(s, { type: 'arrived' }, { type: 'hint' }, { type: 'hint' });
  assert.equal(s.hints, 2);
  s = play(s, { type: 'choose', board: false }, { type: 'departed' }, { type: 'arrived' }, { type: 'choose', board: true }, { type: 'cardTapped' });
  assert.equal(play(s, { type: 'hint' }).hints, 2);
});

test('도착 안내 전광판: 지나간 버스는 빼고 남은 시간 표시', () => {
  let s = play(initBusStop(run, GA), { type: 'arrived' });
  assert.deepEqual(upcomingBuses(s).map((b) => [b.number, b.etaMinutes]), [['310', 0], ['200', 2], ['202', 4]]);
  s = play(s, { type: 'choose', board: false }, { type: 'departed' });
  assert.deepEqual(upcomingBuses(s).map((b) => b.number), ['200', '202']);
});

test('이어하기: 버스가 다가오기 시작할 때만 저장·복원', () => {
  let s = play(initBusStop(run, GA), { type: 'arrived' }, { type: 'choose', board: false }, { type: 'departed' });
  assert.equal(isBusStopSavePoint(s), true);
  const r = restoreBusStop(JSON.parse(JSON.stringify(s)));
  assert.equal(currentBus(r).number, '200');
  assert.equal(restoreBusStop({ ...s, phase: 'dwelling' }), null);
  assert.equal(restoreBusStop({ ...s, index: 9 }), null);
});

test('엉뚱한 순서의 액션은 무시된다', () => {
  const s = initBusStop(run, GA);
  assert.equal(R(s, { type: 'choose', board: true }), s);
  assert.equal(R(s, { type: 'cardTapped' }), s);
  assert.equal(R(s, { type: 'departed' }), s);
});

test('기다리는 동안 시계가 1분씩 흐르고, 내 차례의 버스가 오기 1분 전에 멈춘다', () => {
  let s = initBusStop({ plan: { atStop: 783 }, busQueue: [{ number: '200', arrivalMinute: 795, target: true }] }, GA);
  assert.equal(s.phase, 'approaching');
  for (let i = 0; i < 40; i += 1) s = R(s, { type: 'tick' });
  assert.equal(s.clock, 794);
  assert.equal(R({ ...s, clock: 790, phase: 'dwelling' }, { type: 'tick' }).clock, 790); // 버스가 서 있을 때는 흐르지 않음
});
