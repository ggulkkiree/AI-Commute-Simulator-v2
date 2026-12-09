import { test } from 'node:test';
import assert from 'node:assert/strict';
import { initCoach, currentStep, coachEvent, coachTap, coachHolds, stepMessage, ladderDelay, coachEscalate } from '../../src/engine/coach.js';
import { coach } from '../../src/data/orientationCoach.js';

const steps = [
  { id: 'a', target: 'x', message: 'A', advance: { tap: true }, block: true },
  { id: 'b', target: 'y', message: 'B', advance: { event: 'walk:dragStart' }, block: false },
  { id: 'c', when: 'walk:nearCrossing', target: 'z', message: 'C', advance: { event: 'walk:crossed' }, block: false },
];

test('누르면 다음, 이벤트가 오면 다음, when 단계는 그 이벤트까지 숨어 기다림', () => {
  let c = initCoach(steps);
  assert.equal(currentStep(c).id, 'a');
  assert.equal(coachHolds(c), true);           // block 단계 → 장면 멈춤
  c = coachTap(c);
  assert.equal(currentStep(c).id, 'b');
  assert.equal(coachHolds(c), false);
  c = coachEvent(c, 'walk:tapNode');           // 누르며 걷기로도 통과
  assert.equal(currentStep(c), null);          // c는 nearCrossing 기다림
  c = coachEvent(c, 'walk:nearCrossing');
  assert.equal(currentStep(c).id, 'c');
  c = coachEvent(c, 'walk:crossed');
  assert.equal(c.done, true);
});

test('when 이벤트가 먼저 와 있었으면 바로 보임, 누름이 필요 없는 단계에서 탭은 무시', () => {
  let c = initCoach(steps);
  c = coachEvent(c, 'walk:nearCrossing');      // 미리 봄
  c = coachTap(c); c = coachEvent(c, 'walk:dragStart');
  assert.equal(currentStep(c).id, 'c');
  assert.equal(coachTap(c), c);
});

test('정류장 갈래: 오답 버스가 먼저 오면 보내기 단계, 정답 버스면 타기 단계로 건너뜀', () => {
  const br = [
    { id: 's1', message: '표지', advance: { tap: true }, block: true },
    { id: 'wrong', when: 'busStop:wrongBusDwelling', message: '보내요', advance: { event: 'busStop:approaching' } },
    { id: 'right', when: 'busStop:targetBusDwelling', message: '타요', advance: { event: 'busStop:boarded' } },
  ];
  let c = coachTap(initCoach(br));
  c = coachEvent(c, 'busStop:targetBusDwelling');   // 오답 버스 없이 바로 정답 버스
  assert.equal(currentStep(c).id, 'right');
  c = coachEvent(c, 'busStop:boarded');
  assert.equal(c.done, true);
});

test('실제 오리엔테이션 대본: 걷기 장면을 이벤트대로 끝까지 진행할 수 있다', () => {
  let c = initCoach(coach.walk);
  const evs = ['walk:start', 'walk:dragStart', 'walk:nearCrossing', 'walk:crossed', 'walk:nearStop', 'walk:arrived'];
  for (let i = 0; i < 20 && !c.done; i++) {
    const s = currentStep(c);
    if (s?.advance?.tap) c = coachTap(c);
    else c = coachEvent(c, evs.shift() ?? 'walk:arrived');
  }
  assert.equal(c.done, true);
  assert.equal(stepMessage(coach.walk[0], 'da'), coach.walk[0].levels.da);
  assert.equal(stepMessage(coach.walk[0], 'ga'), coach.walk[0].message);
});

test('도움 사다리: 처음엔 묻기만, 시간이 지나거나 틀리게 고르면 한 칸씩 더 도와주고 마지막 칸에서 정답 (선생님 QA 2026-12-09)', () => {
  let c = initCoach(coach.busStop);
  for (const ev of ['busStop:sign']) c = coachEvent(c, ev);
  c = coachTap(c); c = coachTap(c); // 표지판·전광판 설명
  c = coachEvent(c, 'busStop:approaching');
  c = coachEvent(c, 'busStop:dwelling');
  c = coachEvent(c, 'busStop:targetBusDwelling');
  let s = currentStep(c);
  assert.equal(s.id, 'stop-5');
  assert.equal(s.rung, 0);
  assert.doesNotMatch(stepMessage(s, 'na'), /타요를 눌러요|200번이에요\./); // 처음엔 정답을 말하지 않음
  assert.equal(ladderDelay(c), 8);
  c = coachEscalate(c); // 시간이 지남 → 볼 곳
  assert.equal(currentStep(c).target, '[data-spot="bus-led"]');
  c = coachEvent(c, 'busStop:wrongChoice'); // 틀리게 고름 → 비교
  assert.match(stepMessage(currentStep(c), 'na'), /200번이에요\?/);
  c = coachEscalate(c); // 마지막 칸 = 정답
  s = currentStep(c);
  assert.equal(s.target, '[data-spot="btn-board"]');
  assert.match(stepMessage(s, 'da'), /타요를 눌러요/);
  assert.equal(ladderDelay(c), null); // 더 올라갈 칸 없음
  assert.equal(coachEscalate(c).rung, c.rung);
  c = coachEvent(c, 'busStop:boarding'); // 타면 다음 단계, 사다리는 처음으로
  assert.equal(currentStep(c).id, 'stop-6');
  assert.equal(c.rung, 0);
});

test('횡단보도 앞에서는 게임을 멈추고 신호등부터 보게 한다 (선생님 QA 2026-12-09)', () => {
  const s = coach.walk.find((x) => x.when === 'walk:nearCrossing');
  assert.equal(s.target, '[data-spot="walk-signal"]');
  assert.ok(s.block && s.advance.tap); // 누름으로 넘기는 막 단계 = 멈춤
  let c = initCoach([s]);
  c = coachEvent(c, 'walk:nearCrossing');
  assert.equal(coachHolds(c), true);
});