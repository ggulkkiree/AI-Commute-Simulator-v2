import { test } from 'node:test';
import assert from 'node:assert/strict';
import { coach } from '../../src/data/orientationCoach.js';

// 장면이 실제로 제공하는 스포트라이트 대상·이벤트 (M6 계획 — 장면에 붙일 data-spot·onCoachEvent 계약)
export const SPOTS = ['walk-target', 'walk-me', 'walk-signal', 'walk-goal', 'walk-mode', 'stop-sign', 'stop-bit', 'bus-led', 'btn-board', 'btn-pass', 'bus-choice', 'card',
  'home-card', 'home-door', 'ride-led', 'bell', 'door-card', 'hud-repeat', 'hud-hint'];
export const EVENTS = ['home:card', 'home:door', 'home:left', 'walk:start', 'walk:dragStart', 'walk:tapNode', 'walk:moveStart', 'walk:nearCrossing', 'walk:crossed', 'walk:nearStop', 'walk:arrived',
  'busStop:sign', 'busStop:approaching', 'busStop:dwelling', 'busStop:wrongBusDwelling', 'busStop:targetBusDwelling', 'busStop:passed', 'busStop:wrongChoice', 'busStop:boarding', 'busStop:cardTap', 'busStop:boarded',
  'busRide:riding', 'busRide:nextIsTarget', 'busRide:thisIsTarget', 'busRide:bellPressed', 'busRide:stopped', 'busRide:cardTap', 'busRide:alighted'];

const steps = Object.entries(coach).flatMap(([scene, list]) => list.map((s) => ({ scene, ...s })));
// 도움 사다리 칸도 같은 규칙으로 검사 (대상·문구 길이)
const rungs = steps.flatMap((s) => (s.ladder ?? []).map((r, i) => ({ ...s, ...r, levels: r.levels, id: `${s.id}#${i + 1}` })));

test('오리엔테이션 코치: 장면 3개, 장면마다 4~10단계, id 중복 없음', () => {
  for (const sc of ['walk', 'busStop', 'busRide']) {
    assert.ok(Array.isArray(coach[sc]), sc);
    assert.ok(coach[sc].length >= 4 && coach[sc].length <= 10, `${sc} ${coach[sc].length}`);
  }
  const ids = steps.map((s) => s.id);
  assert.equal(new Set(ids).size, ids.length);
});

test('코치 단계는 장면이 가진 대상·이벤트만 가리킨다', () => {
  for (const s of [...steps, ...rungs]) {
    if (s.target) {
      const m = /^\[data-spot="([^"]+)"\]$/.exec(s.target);
      assert.ok(m && SPOTS.includes(m[1]), `${s.id}: 대상 ${s.target}`);
    }
    if (s.advance?.event) assert.ok(EVENTS.includes(s.advance.event), `${s.id}: 이벤트 ${s.advance.event}`);
    if (s.when) assert.ok(EVENTS.includes(s.when), `${s.id}: 조건 ${s.when}`);
    assert.ok(s.advance?.tap || s.advance?.event, `${s.id}: 다음으로 넘어가는 조건 없음`);
  }
});

test('문구는 짧은 해요체 (40자 이하, 유아 말투 없음)', () => {
  for (const s of [...steps, ...rungs]) {
    for (const msg of [s.message, ...Object.values(s.levels ?? {})]) {
      assert.ok(typeof msg === 'string' && msg.length > 0 && msg.length <= 40, `${s.id}: ${msg}`);
      assert.ok(!/[~♡]|해볼까용|했쪄/.test(msg), `${s.id}: ${msg}`);
    }
  }
});

test('버튼(보내기·타기·하차벨·카드)을 가리키는 단계는 누름 확인이 아니라 장면 이벤트로 넘어간다 (막이 버튼을 가리지 않게)', () => {
  const controls = ['btn-pass', 'btn-board', 'bus-choice', 'bell', 'card', 'door-card', 'home-card', 'home-door'];
  for (const s of steps) {
    const spot = /data-spot="([^"]+)"/.exec(s.target ?? '')?.[1];
    if (controls.includes(spot)) assert.ok(s.advance?.event, `${s.id}`);
  }
});