import { test } from 'node:test';
import assert from 'node:assert/strict';
import { world } from '../../src/data/index.js';
import { makeIndex, oppositeDirection, routesAtStop, stopsBetween, rideMinutes, nextStop, onboardAnnouncement, formatArsId, towardLabel, headwayAt, departuresFromOrigin, arrivalsAtStop } from '../../src/engine/routes.js';
import { parseTime, formatTime, formatClock } from '../../src/engine/clock.js';

const idx = makeIndex(world);
const route = (id) => world.routes.find((r) => r.id === id);
/** 이 방향으로 타면 from에서 to로 갈 수 있나 */
const goes = (id, dir, from, to) => { const ids = route(id).directions[dir].stopIds; return ids.includes(from) && ids.indexOf(to) > ids.indexOf(from); };

test('200번 출근 방향 전광판은 번호와 종점(햇살마을)만 보여 준다', () => {
  const { number, busType, directions } = route('r200');
  assert.deepEqual([number, busType, directions.outbound.headsign, directions.inbound.headsign], ['200', 'trunk', '햇살마을', '시청']);
});

test('반대 방향', () => {
  assert.equal(oppositeDirection('outbound'), 'inbound');
  assert.equal(oppositeDirection('inbound'), 'outbound');
  assert.throws(() => oppositeDirection('up'));
});

test('햇살아파트(a)에는 200번 햇살마을행이 서고, 시청행은 서지 않는다', () => {
  const list = routesAtStop(idx, 'home-front-a');
  assert.ok(list.some((x) => x.routeId === 'r200' && x.headsign === '햇살마을'));
  assert.ok(!list.some((x) => x.routeId === 'r200' && x.headsign === '시청'));
  // 길 건너편(b)에는 시청행
  assert.ok(routesAtStop(idx, 'home-front-b').some((x) => x.routeId === 'r200' && x.headsign === '시청'));
});

test('종점에서는 탈 수 없는 방향을 빼고 출발 방향만 남긴다', () => {
  const list = routesAtStop(idx, 'village-terminal');
  assert.ok(list.every((x) => x.headsign !== '햇살마을'));
  assert.ok(list.some((x) => x.routeId === 'r200' && x.headsign === '시청'));
});

test('200번은 햇살아파트 → 햇살베이커리 앞으로 가고, 반대는 아니다', () => {
  assert.equal(goes('r200', 'outbound', 'home-front-a', 'bakery-front-a'), true);
  assert.equal(goes('r200', 'outbound', 'bakery-front-a', 'home-front-a'), false);
  assert.equal(goes('r200', 'inbound', 'home-front-a', 'bakery-front-a'), false);
});

test('출근길에는 함정 정류장 햇살빌라 앞을 회사 정류장보다 먼저 지난다', () => {
  const ids = stopsBetween(idx, 'r200', 'outbound', 'home-front-a', 'bakery-front-a');
  assert.deepEqual(ids, ['home-front-a', 'pharmacy-a', 'central-market-a', 'villa-front-a', 'bakery-front-a']);
});

test('버스 타는 시간 = 구간 시간 합', () => {
  assert.equal(rideMinutes(idx, 'r200', 'outbound', 'home-front-a', 'bakery-front-a'), 3 + 4 + 5 + 2);
  // 상·하행 대칭이므로 돌아오는 시간도 같다
  assert.equal(rideMinutes(idx, 'r200', 'inbound', 'bakery-front-b', 'home-front-b'), 14);
  assert.throws(() => rideMinutes(idx, 'r200', 'outbound', 'bakery-front-a', 'home-front-a'));
});

test('다음 정류장과 종점', () => {
  assert.equal(nextStop(idx, 'r200', 'outbound', 'home-front-a'), 'pharmacy-a');
  assert.equal(nextStop(idx, 'r200', 'outbound', 'village-terminal'), null);
});

test('버스 안내 방송은 실제 말투로 이번/다음 정류장을 알린다', () => {
  const a = onboardAnnouncement(idx, 'r200', 'outbound', 'central-market-a');
  assert.equal(a.display.thisStop, '햇살빌라 앞');
  assert.equal(a.display.nextStop, '햇살베이커리 앞');
  assert.equal(a.speech, '이번 정류장은 햇살빌라 앞입니다. 다음 정류장은 햇살베이커리 앞입니다.');
  const last = onboardAnnouncement(idx, 'r200', 'outbound', 'bakery-front-a');
  assert.equal(last.isLast, true);
  assert.match(last.speech, /종점입니다/);
  // 종점에서는 '다음 정류장: 종점'처럼 없는 정류장을 만들지 않는다
  assert.deepEqual(last.display, { thisStop: '햇살마을', nextStop: null });
  assert.equal(onboardAnnouncement(idx, 'r200', 'outbound', 'village-terminal'), null);
});

test('정류장 고유번호는 표지판처럼 끊어 보여 준다 (숫자·빈 값도 안전)', () => {
  assert.equal(formatArsId('11104'), '11-104');
  assert.equal(formatArsId(11104), '11-104');
  assert.equal(formatArsId('abc'), 'abc');
  assert.equal(formatArsId(''), '');
  assert.equal(formatArsId(null), '');
  assert.equal(formatArsId(undefined), '');
});

test('방면 표시: 일반 정류장은 방면, 기점은 기점·방면, 종점은 하차 전용', () => {
  assert.equal(towardLabel(idx, 'home-front-a', 'r200', 'outbound'), '중앙시장 방면');
  assert.equal(towardLabel(idx, 'city-hall-terminal', 'r200', 'outbound'), '기점 · 햇살마을 방면');
  assert.equal(towardLabel(idx, 'village-terminal', 'r200', 'outbound'), '종점(하차 전용)');
});

test('길 건너편에서 같은 200번을 타면 시청행이다 (반대 방향 함정)', () => {
  assert.equal(world.stops.find((s) => s.id === 'home-front-a').pairStopId, 'home-front-b');
  assert.deepEqual(routesAtStop(idx, 'home-front-b').filter((x) => x.routeId === 'r200').map((x) => [x.direction, x.headsign]), [['inbound', '시청']]);
});

test('5단계 함정: 152번과 510번은 행선판이 같다', () => {
  assert.equal(route('r152').directions.outbound.headsign, route('r510').directions.outbound.headsign);
});

test('배차 간격은 출근 시간대(7시 이상 9시 미만)에 더 짧다 (경계 시각 포함)', () => {
  assert.equal(headwayAt(idx, 'r200', 6 * 60 + 59), 15);
  assert.equal(headwayAt(idx, 'r200', 7 * 60), 10);
  assert.equal(headwayAt(idx, 'r200', 8 * 60 + 59), 10);
  assert.equal(headwayAt(idx, 'r200', 9 * 60), 15);
});

test('없는 정류장·같은 정류장·서지 않는 정류장 경계', () => {
  assert.throws(() => routesAtStop(idx, 'typo-stop'));
  assert.throws(() => stopsBetween(idx, 'r200', 'outbound', 'home-front-a', 'home-front-a'));
  assert.throws(() => stopsBetween(idx, 'r200', 'outbound', 'home-front-a', 'blue-library-a'));
  assert.throws(() => towardLabel(idx, 'blue-library-a', 'r200', 'outbound'));
});

test('정류장 목록에는 노선 색을 칠할 버스 종류가 들어 있다', () => {
  const r = routesAtStop(idx, 'home-front-a').find((x) => x.routeId === 'r2000');
  assert.equal(r.busType, 'express');
});

test('기점 시각표는 첫차부터 막차까지 배차 간격대로 결정론적으로 만들어진다', () => {
  const deps = departuresFromOrigin(idx, 'r200');
  assert.equal(deps[0], 5 * 60 + 30);
  assert.ok(deps.at(-1) <= 23 * 60 + 30);
  assert.deepEqual(departuresFromOrigin(idx, 'r200'), deps);
  // 출근 시간대에는 10분 간격
  const peak = deps.filter((t) => t >= 7 * 60 && t < 9 * 60);
  for (let i = 1; i < peak.length; i++) assert.equal(peak[i] - peak[i - 1], 10);
});

test('도착 안내 전광판: n분 후라던 버스는 n분 뒤 정말 도착한다', () => {
  const now = 8 * 60 + 3;
  const board = arrivalsAtStop(idx, 'home-front-a', now);
  const first200 = board.find((x) => x.routeId === 'r200');
  assert.ok(first200);
  const later = arrivalsAtStop(idx, 'home-front-a', now + first200.etaMinutes);
  const same = later.find((x) => x.routeId === 'r200');
  assert.equal(same.etaMinutes, 0);
  assert.equal(same.status, 'arriving');
  assert.equal(same.arrivalMinute, first200.arrivalMinute);
  // 도착 빠른 순 정렬
  for (let i = 1; i < board.length; i++) assert.ok(board[i].etaMinutes >= board[i - 1].etaMinutes);
});

test('도착 안내 전광판: 버스 지연 사건이 반영된다', () => {
  const now = 8 * 60;
  const base = arrivalsAtStop(idx, 'home-front-a', now).find((x) => x.routeId === 'r200');
  const delayed = arrivalsAtStop(idx, 'home-front-a', now, { delayByRoute: { r200: 15 }, perRoute: 5 }).filter((x) => x.routeId === 'r200');
  // 같은 버스가 정확히 15분 늦게 온다 (그 사이 원래 앞차가 늦게 와서 먼저 보일 수 있음: 현실과 같음)
  assert.ok(delayed.some((x) => x.arrivalMinute === base.arrivalMinute + 15));
});

test('시계: 분 ↔ 시각 문자열', () => {
  assert.equal(parseTime('08:05'), 485);
  assert.equal(formatTime(485), '08:05');
  assert.equal(formatClock(485), '8:05');
  assert.equal(formatTime(1440 + 5), '00:05');
  assert.throws(() => parseTime('25:00'));
  assert.throws(() => parseTime('8시'));
});
