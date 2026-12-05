import { test } from 'node:test';
import assert from 'node:assert/strict';
import { world, validateWorld } from '../../src/data/index.js';

const clone = (x) => structuredClone(x);

test('햇살시 기본 데이터에는 무결성 오류가 없다', () => {
  assert.deepEqual(validateWorld(world), []);
});

test('없는 정류장을 가리키는 노선을 잡아낸다', () => {
  const w = clone(world);
  w.routes[0].directions.outbound.stopIds.push('no-such-stop');
  w.routes[0].directions.outbound.segmentMinutes.push(3);
  const errors = validateWorld(w);
  assert.ok(errors.some((e) => e.includes("'no-such-stop' 없음")), errors.join('\n'));
});

test('짝 정류장이 서로 가리키지 않으면 잡아낸다', () => {
  const w = clone(world);
  w.stops.find((s) => s.id === 'home-front-b').pairStopId = 'pharmacy-a';
  assert.ok(validateWorld(w).some((e) => e.includes('되돌아 가리키지 않음')));
});

test('구간 시간 개수가 틀리면 잡아낸다', () => {
  const w = clone(world);
  w.routes[0].directions.inbound.segmentMinutes.pop();
  assert.ok(validateWorld(w).some((e) => e.includes('구간 시간 개수')));
});

test('행선판이 종점 이름과 다르면 잡아낸다', () => {
  const w = clone(world);
  w.routes[0].directions.outbound.headsign = '엉뚱한 곳';
  assert.ok(validateWorld(w).some((e) => e.includes('행선판')));
});

test('회사 정류장 순서가 거꾸로면 잡아낸다', () => {
  const w = clone(world);
  const c = w.companies.find((x) => x.id === 'sunshine-bakery');
  [c.boardStopId, c.alightStopId] = [c.alightStopId, c.boardStopId];
  assert.ok(validateWorld(w).some((e) => e.includes('앞에 있음')));
});

test('정류장 임시 이동 사건의 목적지에 출근 버스가 서지 않으면 잡아낸다', () => {
  const w = clone(world);
  w.incidents.find((x) => x.id === 'stop-relocated').effects[0].toStopId = 'blue-library-a';
  assert.ok(validateWorld(w).some((e) => e.includes('임시 정류장')));
});

test('날씨 준비물 장면 없이 비가 나오는 단계를 잡아낸다', () => {
  const w = clone(world);
  w.stages.find((s) => s.id === 'INT-L1').random = { ...w.stages.find((s) => s.id === 'INT-L1').random, weather: ['sunny', 'rain'] };
  assert.ok(validateWorld(w).some((e) => e.includes('날씨 준비물 장면이 없음')));
});

test('함정 정류장이 회사 정류장 뒤에 있으면 잡아낸다', () => {
  const w = clone(world);
  w.stages.find((s) => s.id === 'E5-L2').random = { ...w.stages.find((s) => s.id === 'E5-L2').random, trapStopId: 'village-terminal' };
  assert.ok(validateWorld(w).some((e) => e.includes('함정 정류장')));
});

test('사건이 있는데 연락 규칙이 없으면 잡아낸다', () => {
  const w = clone(world);
  w.stages.find((s) => s.id === 'INT-L2').contactRule = null;
  assert.ok(validateWorld(w).some((e) => e.includes('연락 규칙')));
});

test('정해지지 않은 효과 종류를 잡아낸다', () => {
  const w = clone(world);
  w.incidents[0].effects.push({ type: 'teleport' });
  assert.ok(validateWorld(w).some((e) => e.includes("'teleport'")));
});
