import { describe, it } from 'node:test';
import assert from 'node:assert/strict';

import {
  applyIncidents,
  evaluateLowBalanceChoice,
  evaluateRainChoice,
  getRainChoices,
} from '../../src/engine/incidents.js';
import {
  initBusStop,
  busStopReducer,
  currentBus,
  upcomingBuses,
  busStopSummary,
  isBusStopSavePoint,
  restoreBusStop,
} from '../../src/engine/sceneMachines/busStop.js';

const WORLD = {
  routes: [
    { id: 'r200', headway: { peak: 8, offPeak: 14 } },
    { id: 'r510', headway: { peak: 10, offPeak: 18 } },
  ],
  incidents: [
    { id: 'bus-delay', name: '버스 지연', effects: [{ type: 'delayBus', minutes: 15 }] },
    { id: 'crowded-bus', name: '만원 버스', effects: [{ type: 'skipBus', count: 1 }] },
    {
      id: 'stop-relocated',
      name: '정류장 임시 이동',
      effects: [
        {
          type: 'relocateStop',
          stopId: 'home-front-a',
          toStopId: 'community-center-a',
          notice: '공사로 임시 이동합니다.',
        },
      ],
    },
    { id: 'bit-broken', name: '전광판 고장', effects: [{ type: 'disableCue', cue: 'bit' }] },
    { id: 'card-low-balance', name: '잔액 부족', effects: [{ type: 'cardProblem', kind: 'lowBalance' }] },
    {
      id: 'sudden-rain',
      name: '갑자기 비',
      effects: [
        { type: 'weatherChange', to: 'rain', at: 'busStop' },
        { type: 'requireItem', itemIds: ['umbrella'], mode: 'all' },
      ],
    },
  ],
};

function makeRun(overrides = {}) {
  return {
    seed: 101,
    incidents: [],
    packedItemIds: ['card'],
    plan: { atStop: 460, busArrival: 470 },
    busQueue: [
      { routeId: 'r100', direction: 'out', number: '100', headsign: '시청', busType: 'trunk', arrivalMinute: 463, target: false },
      { routeId: 'r305', direction: 'out', number: '305', headsign: '역전', busType: 'branch', arrivalMinute: 466, target: false },
      { routeId: 'r200', direction: 'out', number: '200', headsign: '공단', busType: 'trunk', arrivalMinute: 470, target: true },
      { routeId: 'r510', direction: 'out', number: '510', headsign: '터미널', busType: 'branch', arrivalMinute: 474, target: false },
    ],
    ...overrides,
  };
}

function deepFreeze(obj) {
  if (obj && typeof obj === 'object') {
    Object.freeze(obj);
    for (const v of Object.values(obj)) deepFreeze(v);
  }
  return obj;
}

const dispatchAll = (state, actions) => actions.reduce(busStopReducer, state);

describe('applyIncidents', () => {
  it('1. 사건이 없으면 원본을 변경하지 않고 기본 incidentFx를 반환한다', () => {
    const run = deepFreeze(makeRun());
    const out = applyIncidents(WORLD, run);

    assert.notEqual(out, run);
    assert.notEqual(out.busQueue, run.busQueue);
    assert.deepEqual(out.busQueue, run.busQueue);
    assert.deepEqual(out.incidentFx, {
      busDelayMin: 0,
      crowded: false,
      lowBalance: false,
      relocated: false,
      rain: false,
    });
  });

  it('2. delayBus: 회사 버스를 지연시키고 delayed 표시·중간 버스 1~2대 추가·정렬한다', () => {
    const run = deepFreeze(makeRun({ incidents: ['bus-delay'], seed: 7 }));
    const out = applyIncidents(WORLD, run);

    const target = out.busQueue.find((b) => b.target);
    assert.equal(target.arrivalMinute, 485);
    assert.equal(target.delayed, 15);
    assert.equal(out.incidentFx.busDelayMin, 15);

    // 원래 뒤에 있던 510번(474분)은 그대로 유지
    assert.ok(out.busQueue.some((b) => b.number === '510' && b.arrivalMinute === 474));

    // 지연 구간에 1~2대 추가
    const addedCount = out.busQueue.length - run.busQueue.length;
    assert.ok(addedCount >= 1 && addedCount <= 2);

    // 큐 오름차순 및 1분 이상 간격 유지
    for (let i = 1; i < out.busQueue.length; i += 1) {
      assert.ok(out.busQueue[i].arrivalMinute - out.busQueue[i - 1].arrivalMinute >= 1);
    }
  });

  it('3. delayBus: 같은 seed면 결정론적으로 완전히 동일한 큐를 만든다', () => {
    const a = applyIncidents(WORLD, makeRun({ incidents: ['bus-delay'], seed: 'seed-abc' }));
    const b = applyIncidents(WORLD, makeRun({ incidents: ['bus-delay'], seed: 'seed-abc' }));
    assert.deepEqual(a.busQueue, b.busQueue);
  });

  it('4. skipBus (피크 7~9시): 첫 회사 버스 crowded 표시 후 peak 배차 간격 뒤 회사 버스 추가', () => {
    const out = applyIncidents(WORLD, makeRun({ incidents: ['crowded-bus'] }));
    const targets = out.busQueue.filter((b) => b.target);

    assert.equal(targets.length, 2);
    assert.equal(targets[0].arrivalMinute, 470);
    assert.equal(targets[0].crowded, true);
    assert.equal(targets[1].arrivalMinute, 478); // r200 peak = 8분
    assert.equal(targets[1].crowded, undefined);
    assert.equal(out.incidentFx.crowded, true);
  });

  it('5. skipBus (비피크 9시 이후): offPeak 배차 간격을 사용한다', () => {
    const run = makeRun({
      incidents: ['crowded-bus'],
      plan: { atStop: 545, busArrival: 550 },
      busQueue: [
        { routeId: 'r200', direction: 'out', number: '200', headsign: '공단', busType: 'trunk', arrivalMinute: 550, target: true },
      ],
    });
    const out = applyIncidents(WORLD, run);
    const targets = out.busQueue.filter((b) => b.target);

    assert.equal(targets.length, 2);
    assert.equal(targets[1].arrivalMinute, 564); // r200 offPeak = 14분
  });

  it('6. cardProblem(lowBalance): cardLowBalance와 incidentFx.lowBalance를 켠다', () => {
    const out = applyIncidents(WORLD, makeRun({ incidents: ['card-low-balance'] }));
    assert.equal(out.cardLowBalance, true);
    assert.equal(out.incidentFx.lowBalance, true);
  });

  it('7. relocateStop: relocatedStop에 fromStopId/toStopId/notice를 기록한다', () => {
    const out = applyIncidents(WORLD, makeRun({ incidents: ['stop-relocated'] }));
    assert.deepEqual(out.relocatedStop, {
      fromStopId: 'home-front-a',
      toStopId: 'community-center-a',
      notice: '공사로 임시 이동합니다.',
    });
    assert.equal(out.incidentFx.relocated, true);
  });

  it('8. disableCue(bit): cueDisabled에 bit를 담는다', () => {
    const out = applyIncidents(WORLD, makeRun({ incidents: ['bit-broken'] }));
    assert.deepEqual(out.cueDisabled, ['bit']);
  });

  it('9. sudden-rain: rainAtBusStop과 incidentFx.rain을 켠다', () => {
    const out = applyIncidents(WORLD, makeRun({ incidents: ['sudden-rain'] }));
    assert.equal(out.rainAtBusStop, true);
    assert.equal(out.incidentFx.rain, true);
  });

  it('9-1. sudden-rain: 첫 버스가 회사 버스면 앞에 다른 버스를 넣어 비가 꼭 오게 한다', () => {
    const base = makeRun();
    const queue = base.busQueue.filter((b) => b.number !== '100' && b.number !== '305');
    const out = applyIncidents(WORLD, deepFreeze(makeRun({ incidents: ['sudden-rain'], busQueue: queue })));
    assert.equal(out.busQueue[0].target, false);
    assert.ok(out.busQueue[0].arrivalMinute >= 460 && out.busQueue[0].arrivalMinute < 470);
    assert.equal(out.busQueue.find((b) => b.target).arrivalMinute, 470);
    // 빈 시각이 없으면(도착하자마자 회사 버스) 회사 버스를 2분 늦추고 그 자리에 다른 버스
    const tight = applyIncidents(WORLD, makeRun({ incidents: ['sudden-rain'], busQueue: queue, plan: { atStop: 470, busArrival: 470 } }));
    assert.equal(tight.busQueue[0].target, false);
    assert.equal(tight.busQueue[0].arrivalMinute, 470);
    assert.equal(tight.busQueue.find((b) => b.target).arrivalMinute, 472);
    // 비가 없으면 그대로
    assert.equal(applyIncidents(WORLD, makeRun({ busQueue: queue })).busQueue[0].target, true);
  });

  it('10.복합 사건(지연+만원+잔액부족+비)을 충돌 없이 함께 반영한다', () => {
    const out = applyIncidents(
      WORLD,
      makeRun({ incidents: ['crowded-bus', 'bus-delay', 'card-low-balance', 'sudden-rain'] }),
    );
    const targets = out.busQueue.filter((b) => b.target);
    assert.equal(targets.length, 2);
    assert.equal(targets[0].arrivalMinute, 485);
    assert.equal(targets[0].delayed, 15);
    assert.equal(targets[0].crowded, true);
    assert.equal(targets[1].arrivalMinute, 493);
    assert.equal(targets[1].crowded, undefined);
    assert.deepEqual(out.incidentFx, {
      busDelayMin: 15,
      crowded: true,
      lowBalance: true,
      relocated: false,
      rain: true,
    });
  });
});

describe('busStop 돌발 사건 확장', () => {
  it('11. 만원 버스: 타기 선택은 오류 아님 → crowdedFull → crowdedOk → 다음 회사 버스 탑승', () => {
    const run = applyIncidents(WORLD, makeRun({ incidents: ['crowded-bus'] }));
    let s = initBusStop(run);
    // 100, 305 보내기
    s = dispatchAll(s, [
      { type: 'arrived' }, { type: 'choose', board: false }, { type: 'departed' },
      { type: 'arrived' }, { type: 'choose', board: false }, { type: 'departed' },
      { type: 'arrived' },
    ]);
    assert.equal(currentBus(s).crowded, true);

    s = busStopReducer(s, { type: 'choose', board: true });
    assert.equal(s.phase, 'crowdedFull');
    assert.equal(s.errors, 0);
    assert.equal(s.events.at(-1).type, 'crowdedTried');

    s = dispatchAll(s, [
      { type: 'crowdedOk' },
      { type: 'departed' },
      { type: 'arrived' }, { type: 'choose', board: false }, { type: 'departed' }, // 510(474분)
      { type: 'arrived' }, { type: 'choose', board: true }, { type: 'cardTapped' }, // 200(478분)
    ]);
    const sum = busStopSummary(s);
    assert.equal(sum.boarded, true);
    assert.equal(sum.errors, 0);
    assert.equal(sum.crowdedTried, 1);
  });

  it('12. 만원 버스: 보내기와 timeout 모두 놓침(missed)이나 오류가 아니다', () => {
    const run = applyIncidents(WORLD, makeRun({
      incidents: ['crowded-bus'],
      busQueue: [{ routeId: 'r200', direction: 'out', number: '200', headsign: '공단', busType: 'trunk', arrivalMinute: 470, target: true }],
    }));

    const sPass = dispatchAll(initBusStop(run), [{ type: 'arrived' }, { type: 'choose', board: false }]);
    assert.equal(sPass.phase, 'departing');
    assert.equal(sPass.errors, 0);

    const sTime = dispatchAll(initBusStop(run), [{ type: 'arrived' }, { type: 'timeout' }]);
    assert.equal(sTime.phase, 'departing');
    assert.equal(sTime.errors, 0);
  });

  it('13. 만원 버스에서는 askAgain 지원이 켜져 있어도 되묻지 않는다', () => {
    const run = applyIncidents(WORLD, makeRun({
      incidents: ['crowded-bus'],
      busQueue: [{ routeId: 'r200', direction: 'out', number: '200', headsign: '공단', busType: 'trunk', arrivalMinute: 470, target: true }],
    }));
    const s = dispatchAll(initBusStop(run, { askAgain: true }), [
      { type: 'arrived' },
      { type: 'choose', board: true },
    ]);
    assert.equal(s.phase, 'crowdedFull');
    assert.equal(s.asks, 0);
  });

  it('14. 잔액 부족: sneak(critical)·cash(task) 오답 후 getOffCharge 정답으로 충전·다음 버스 탑승', () => {
    const run = applyIncidents(WORLD, makeRun({
      incidents: ['card-low-balance'],
      busQueue: [{ routeId: 'r200', direction: 'out', number: '200', headsign: '공단', busType: 'trunk', arrivalMinute: 470, target: true }],
    }));
    let s = dispatchAll(initBusStop(run), [
      { type: 'arrived' },
      { type: 'choose', board: true },
      { type: 'cardTapped' },
    ]);
    assert.equal(s.phase, 'lowBalance');

    s = busStopReducer(s, { type: 'lowBalanceChoice', choice: 'sneak' });
    assert.equal(s.phase, 'lowBalance');
    assert.equal(s.errors, 1);
    assert.equal(s.events.at(-1).grade, 'critical');

    s = busStopReducer(s, { type: 'lowBalanceChoice', choice: 'cash' });
    assert.equal(s.phase, 'lowBalance');
    assert.equal(s.errors, 2);
    assert.equal(s.events.at(-1).grade, 'task');

    s = busStopReducer(s, { type: 'lowBalanceChoice', choice: 'getOffCharge' });
    assert.equal(s.phase, 'approaching');
    assert.equal(s.lowBalanceResolved, true);
    assert.ok(s.clock > 470);
    assert.equal(currentBus(s).arrivalMinute, 478); // 470 + peak 8

    s = dispatchAll(s, [
      { type: 'arrived' },
      { type: 'choose', board: true },
      { type: 'cardTapped' },
    ]);
    const sum = busStopSummary(s);
    assert.equal(sum.boarded, true);
    assert.deepEqual(sum.lowBalance, { choice: 'getOffCharge', ok: true });
    assert.equal(evaluateLowBalanceChoice('sneak').grade, 'critical');
  });

  it('14-1. 돌발 사건에서 힌트: 도움으로 세고, 세 번째(정답이 반짝임)부터 정답을 보여 준 것으로 적음', () => {
    const run = applyIncidents(WORLD, makeRun({
      incidents: ['card-low-balance'],
      busQueue: [{ routeId: 'r200', direction: 'out', number: '200', headsign: '공단', busType: 'trunk', arrivalMinute: 470, target: true }],
    }));
    let s = dispatchAll(initBusStop(run), [{ type: 'arrived' }, { type: 'choose', board: true }, { type: 'cardTapped' }]);
    assert.equal(s.phase, 'lowBalance');
    s = dispatchAll(s, [{ type: 'hint', rung: 1 }, { type: 'hint', rung: 2 }]);
    assert.equal(s.hints, 2);
    assert.equal(s.revealed, false);
    s = busStopReducer(s, { type: 'hint', rung: 3 });
    assert.equal(s.hints, 3);
    assert.equal(s.revealed, true);
    assert.equal(s.phase, 'lowBalance'); // 힌트가 대신 골라 주지는 않음
  });

  it('15. 잔액 부족 사건이어도 잘못 탄 버스에서 카드 찍으면 기존대로 wrongBus가 된다', () => {
    const run = applyIncidents(WORLD, makeRun({ incidents: ['card-low-balance'] }));
    const s = dispatchAll(initBusStop(run), [
      { type: 'arrived' },
      { type: 'choose', board: true },
      { type: 'cardTapped' },
    ]);
    assert.equal(s.phase, 'wrongBus');
    assert.equal(busStopSummary(s).lowBalance, null);
  });

  it('16. 갑자기 비(우산 있음): 1번째 버스 지나간 뒤 1회 rainStart, 오답 안내 후 openUmbrella로 계속', () => {
    const run = applyIncidents(WORLD, makeRun({
      incidents: ['sudden-rain'],
      packedItemIds: ['card', 'umbrella'],
    }));
    assert.equal(getRainChoices(true).length, 3);

    let s = dispatchAll(initBusStop(run), [
      { type: 'arrived' }, { type: 'choose', board: false }, { type: 'departed' },
    ]);
    assert.equal(s.phase, 'rainStart');

    s = busStopReducer(s, { type: 'rainChoice', choice: 'walkInRain' });
    assert.equal(s.phase, 'rainStart');
    assert.equal(s.rain.correctChoice, 'openUmbrella');
    assert.equal(s.errors, 1);

    s = busStopReducer(s, { type: 'rainChoice', choice: 'openUmbrella' });
    assert.equal(s.phase, 'approaching');

    // 두 번째 버스 지나가도 rainStart는 다시 뜨지 않음
    s = dispatchAll(s, [
      { type: 'arrived' }, { type: 'choose', board: false }, { type: 'departed' },
    ]);
    assert.equal(s.phase, 'approaching');
    assert.deepEqual(busStopSummary(s).rain, { choice: 'openUmbrella', ok: true, wrongTries: 1 });
  });

  it('17. 갑자기 비(우산 없음): waitUnderShelter가 정답이고 openUmbrella는 오답이다', () => {
    const run = applyIncidents(WORLD, makeRun({
      incidents: ['sudden-rain'],
      packedItemIds: ['card'],
    }));
    let s = dispatchAll(initBusStop(run), [
      { type: 'arrived' }, { type: 'choose', board: false }, { type: 'departed' },
      { type: 'rainChoice', choice: 'goHome' },
    ]);
    assert.equal(s.phase, 'rainStart');
    assert.equal(evaluateRainChoice('openUmbrella', false).ok, false);

    s = busStopReducer(s, { type: 'rainChoice', choice: 'waitUnderShelter' });
    assert.equal(s.phase, 'approaching');
    assert.deepEqual(busStopSummary(s).rain, { choice: 'waitUnderShelter', ok: true, wrongTries: 1 });
  });

  it('18. 버스 지연 upcomingBuses 표시·잘못 탑승(wrongBus)·기존 저장/복원 동작 유지', () => {
    const run = applyIncidents(WORLD, makeRun({ incidents: ['bus-delay'], seed: 5 }));
    const s0 = initBusStop(run);
    assert.equal(isBusStopSavePoint(s0), true);
    assert.equal(restoreBusStop(s0), s0);

    const upcoming = upcomingBuses(s0, 10);
    const delayedTarget = upcoming.find((b) => b.target);
    assert.equal(delayedTarget.delayed, 15);
    assert.equal(delayedTarget.etaMinutes, 25); // 485 - 460

    // 기다리다 지쳐 다른 번호 탑승 → 기존대로 wrongBus
    const sWrong = dispatchAll(s0, [
      { type: 'arrived' },
      { type: 'choose', board: true },
      { type: 'cardTapped' },
    ]);
    assert.equal(sWrong.phase, 'wrongBus');
    assert.equal(busStopSummary(sWrong).wrongBoards, 1);
  });
});
