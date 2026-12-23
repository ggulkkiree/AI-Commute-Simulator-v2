import { test } from 'node:test';
import assert from 'node:assert/strict';
import { initCoach, currentStep, coachEvent, coachTap, coachHolds, stepMessage, stepCards, ladderDelay, coachEscalate } from '../../src/engine/coach.js';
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
  const did = [];
  for (const ev of ['walk:start', 'walk:tapNode', 'walk:nearCrossing', 'walk:crossWait', 'walk:crossGreen', 'walk:crossed', 'walk:tapNode', 'walk:arrived']) {
    const before = c.last;
    c = coachEvent(c, ev);
    if (c.last && c.last !== before) did.push(`${c.last.id}:${c.last.help}`);
  }
  assert.equal(c.done, true);
  assert.deepEqual(did, ['walk-1:alone', 'walk-2:alone', 'walk-5:alone', 'walk-6:alone', 'walk-7:alone']);
  assert.equal(stepMessage({ message: '눌러요.', levels: { da: '여기를 눌러요.' } }, 'da'), '여기를 눌러요.');
  assert.equal(stepMessage(coach.walk[0], 'ga'), coach.walk[0].message);
});

test('도움 사다리: 처음엔 묻기만, 시간이 지나거나 틀리게 고르면 한 칸씩 더 도와주고 마지막 칸에서 정답 (선생님 QA 2026-12-09)', () => {
  let c = initCoach(coach.busStop);
  c = coachEvent(c, 'busStop:sign');
  assert.deepEqual(stepCards(currentStep(c), 'da').map((x) => x.id), ['510', '200']); // 도움이 많이 필요할수록 고를 카드가 적음
  assert.equal(stepCards(currentStep(c), 'ga').length, 4);
  c = coachEvent(c, 'pick:no'); // 틀리게 고름 → 똑같은 숫자를 보여 줌
  assert.equal(currentStep(c).num, '200');
  c = coachEvent(c, 'pick:ok');
  assert.deepEqual([c.last.id, c.last.help, c.last.wrong], ['stop-1', 'told', 1]);
  c = coachEvent(c, 'busStop:approaching');
  c = coachEvent(c, 'busStop:dwelling');
  c = coachEvent(c, 'busStop:targetBusDwelling');
  let s = currentStep(c);
  assert.equal(s.id, 'stop-5');
  assert.equal(s.rung, 0);
  assert.equal(stepMessage(s, 'na'), null); // 처음엔 아무 말도 하지 않음 (앞 버스에서 해 본 대로 스스로)
  assert.deepEqual(['ga', 'na', 'da'].map((lv) => ladderDelay(c, lv)), [5, 6, 8]); // 도움이 많이 필요할수록 오래 기다려 줌
  c = coachEscalate(c); // 시간이 지남 → 볼 곳
  assert.equal(currentStep(c).target, '[data-spot="bus-led"]');
  c = coachEvent(c, 'busStop:wrongChoice'); // 틀리게 고름 → 비교
  assert.match(stepMessage(currentStep(c), 'na'), /200번이에요\. 숫자가 같아요\?/);
  c = coachEscalate(c); // 마지막 칸 = 정답
  s = currentStep(c);
  assert.equal(s.target, '[data-spot="btn-board"]');
  assert.match(stepMessage(s, 'da'), /같아요\. 타요!/);
  assert.equal(s.point, true); // 손이 가리킴
  assert.equal(ladderDelay(c), null); // 더 올라갈 칸 없음
  assert.equal(coachEscalate(c).rung, c.rung);
  c = coachEvent(c, 'busStop:boarding'); // 타면 다음 단계, 사다리는 처음으로
  assert.deepEqual([c.last.help, c.last.wrong], ['shown', 1]);
  assert.equal(currentStep(c), null); // 단말기 앞까지 다가갈 때까지 기다림
  c = coachEvent(c, 'busStop:cardReady');
  assert.equal(currentStep(c).id, 'stop-6');
  assert.equal(c.rung, 0);
});

test('횡단보도 앞에서는 게임을 멈추고 신호등부터 보게 한다 (선생님 QA 2026-12-09)', () => {
  const s = coach.walk.find((x) => x.when === 'walk:nearCrossing');
  assert.ok(s.bot && /신호등을 봐요/.test(s.message)); // 해봇이 말하는 동안 장면은 멈춤 (useGuide)
  assert.equal(s.advance.event, 'walk:crossWait'); // 학생이 기다리기를 골라야 다음으로
  let c = coachEvent(initCoach([s]), 'walk:nearCrossing');
  c = coachEvent(c, 'walk:crossWrong'); // 빨간불에 건너기를 고름 → 답이 아니라 되묻기
  assert.match(currentStep(c).message, /건너도 될까요\?/);
  c = coachEvent(c, 'walk:crossWrong');
  assert.equal(currentStep(c).target, '[data-spot="cross-wait"]'); // 두 번째에는 가리킴
});