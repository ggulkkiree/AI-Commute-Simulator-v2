import { test } from 'node:test';
import assert from 'node:assert/strict';
import { world } from '../../src/data/index.js';
import { initBusRide, busRideReducer as R, upcomingStopId, rideDisplay, busRideSummary, isBusRideSavePoint, restoreBusRide } from '../../src/engine/sceneMachines/busRide.js';

// 200번 햇살마을행: 햇살아파트 →3→ 햇살약국 →4→ 중앙시장 →5→ 햇살빌라 앞 →2→ 햇살베이커리 앞 →4→ 햇살마을
const start = () => initBusRide(world, { routeId: 'r200', direction: 'outbound', boardStopId: 'home-front-a', targetStopId: 'bakery-front-a', trapStopId: 'villa-front-a', clock: 500 });
const play = (s, ...as) => as.reduce(R, s);
const pass = (s) => play(s, { type: 'segmentDone' }, { type: 'stopped' }); // 벨 없이 한 구간 지나기

test('전광판: 떠난 정류장 다음이 이번 정류장', () => {
  const s = start();
  assert.equal(upcomingStopId(s), 'pharmacy-a');
  const d = rideDisplay(world, s);
  assert.equal(d.display.thisStop, '햇살약국');
  assert.equal(d.display.nextStop, '중앙시장');
});

test('벨을 안 누르면 서지 않고 지나가며, 시계는 구간 시간만큼', () => {
  let s = pass(start());
  assert.equal(s.phase, 'riding');
  assert.equal(s.departedStopId, 'pharmacy-a');
  assert.equal(s.clock, 503);
});

test('정상: 이번 정류장이 회사 정류장일 때 벨 → 완전히 선 뒤 문 열림 → 뒷문 카드 → 도착', () => {
  let s = pass(pass(pass(start()))); // 햇살빌라 앞을 떠남
  assert.equal(upcomingStopId(s), 'bakery-front-a');
  s = play(s, { type: 'bell' });
  assert.equal(s.events.at(-1).correct, true);
  s = play(s, { type: 'segmentDone' });
  assert.equal(s.phase, 'arriving');
  assert.equal(play(s, { type: 'alight' }).phase, 'arriving'); // 감속 중에는 못 내림
  s = play(s, { type: 'stopped' });
  assert.equal(s.phase, 'doorsOpen');
  s = play(s, { type: 'alight' }, { type: 'cardTapped' });
  assert.equal(s.phase, 'alighted');
  assert.equal(s.result.status, 'arrived');
  assert.equal(s.clock, 500 + 3 + 4 + 5 + 2);
  const sum = busRideSummary(s);
  assert.equal(sum.bellCorrect, true);
  assert.equal(sum.wrongBells, 0);
});

test('함정: 햇살빌라 앞에서 벨을 누르고 내리면 일찍 내림', () => {
  let s = pass(pass(start())); // 중앙시장을 떠남 → 이번 정류장 햇살빌라 앞
  s = play(s, { type: 'bell' }, { type: 'segmentDone' }, { type: 'stopped' }, { type: 'alight' }, { type: 'cardTapped' });
  assert.equal(s.result.status, 'early');
  assert.equal(s.result.trap, true);
  assert.equal(busRideSummary(s).wrongBells, 1);
});

test('잘못 누른 벨은 문이 열렸을 때 계속 타기로 바로잡을 수 있다', () => {
  let s = pass(pass(start()));
  s = play(s, { type: 'bell' }, { type: 'segmentDone' }, { type: 'stopped' }, { type: 'stayOn' });
  assert.equal(s.phase, 'riding');
  assert.equal(s.bell, false);
  assert.equal(upcomingStopId(s), 'bakery-front-a');
});

test('회사 정류장을 지나치면 기록되고, 2정거장 지나면 자동으로 세워 준다 (종점)', () => {
  let s = pass(pass(pass(pass(start())))); // 햇살베이커리 앞을 벨 없이 지나침
  assert.ok(s.events.some((e) => e.type === 'passedTarget'));
  s = play(s, { type: 'segmentDone' }, { type: 'stopped' }); // 햇살마을(종점, +1)
  assert.equal(s.phase, 'doorsOpen');
  assert.equal(s.forced, 'terminal');
  assert.equal(play(s, { type: 'stayOn' }).phase, 'doorsOpen'); // 자동 개입이면 계속 탈 수 없음
  s = play(s, { type: 'alight' }, { type: 'cardTapped' });
  assert.equal(s.result.status, 'overshot');
  assert.equal(busRideSummary(s).passedTarget, true);
});

test('이어하기: 달리는 중 상태만 저장·복원, JSON 왕복해도 이어서 진행', () => {
  const s = pass(pass(start()));
  assert.equal(isBusRideSavePoint(s), true);
  const restored = restoreBusRide(JSON.parse(JSON.stringify(s)));
  assert.equal(upcomingStopId(restored), 'villa-front-a');
  assert.equal(restoreBusRide({ phase: 'doorsOpen' }), null);
  assert.equal(restoreBusRide(null), null);
  const done = play(restored, { type: 'segmentDone' }, { type: 'stopped' });
  assert.equal(done.departedStopId, 'villa-front-a');
});

test('종점 직전에 벨을 눌러도 종점에서는 계속 탈 수 없다 (NaN 버그 방지)', () => {
  let s = pass(pass(pass(pass(start())))); // 회사 정류장 지나침 → 이번 정류장 햇살마을(종점)
  s = play(s, { type: 'bell' }, { type: 'segmentDone' }, { type: 'stopped' });
  assert.equal(s.phase, 'doorsOpen');
  assert.equal(s.forced, 'terminal');
  const after = play(s, { type: 'stayOn' });
  assert.equal(after.phase, 'doorsOpen');
  assert.ok(Number.isFinite(after.clock));
});

test('내릴 곳에서 문이 열렸는데 계속 타면 지나침으로 기록, 잘못 누른 벨을 바로잡으면 자기 교정으로 기록', () => {
  let s = pass(pass(start()));
  s = play(s, { type: 'bell' }, { type: 'segmentDone' }, { type: 'stopped' }, { type: 'stayOn' }); // 햇살빌라 앞 바로잡기
  s = play(s, { type: 'bell' }, { type: 'segmentDone' }, { type: 'stopped' }, { type: 'stayOn' }); // 햇살베이커리 앞에서 계속 탐
  s = play(s, { type: 'segmentDone' }, { type: 'stopped' }, { type: 'alight' }, { type: 'cardTapped' });
  const sum = busRideSummary(s);
  assert.equal(sum.selfCorrected, 1);
  assert.equal(sum.passedTarget, true);
  assert.equal(sum.status, 'overshot');
  assert.equal(sum.alightedStopId, 'village-terminal');
  assert.equal(sum.stopsFromTarget, 1);
});

test('이어하기 복원 검사: 종점·시계 깨짐은 거절, 벨은 초기화', () => {
  const s = pass(start());
  assert.equal(restoreBusRide({ ...s, bell: true }).bell, false);
  assert.equal(restoreBusRide({ ...s, departedStopId: 'village-terminal' }), null);
  assert.equal(restoreBusRide({ ...s, clock: NaN }), null);
});

test('벨은 한 구간에 한 번만, 엉뚱한 순서 액션은 무시', () => {
  let s = play(start(), { type: 'bell' }, { type: 'bell' });
  assert.equal(s.events.filter((e) => e.type === 'bell').length, 1);
  const s0 = start();
  assert.equal(R(s0, { type: 'stopped' }), s0);
  assert.equal(R(s0, { type: 'cardTapped' }), s0);
});

test('요약: 도움 사다리 끝(정답 반짝임)까지 갔는지 남김', () => {
  const s = start();
  assert.equal(busRideSummary(s).revealed, false);
  assert.equal(busRideSummary(play(s, { type: 'hint', auto: true, rung: 2 })).revealed, false);
  assert.equal(busRideSummary(play(s, { type: 'hint', auto: true, rung: 3 })).revealed, true);
  assert.equal(busRideSummary(play(s, { type: 'hint', rung: 3 })).revealed, true);
});
