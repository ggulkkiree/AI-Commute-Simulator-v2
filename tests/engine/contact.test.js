import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  initContact,
  contactReducer,
  contactSummary,
  fromContact,
  lateFromIncidents,
  lateWhy,
} from '../../src/engine/contact.js';

const BASE = {
  company: '해피포장',
  person: '김팀장',
  reason: '버스 지연',
  lateMinutes: 15,
};

function run(state, actions) {
  return actions.reduce((s, a) => contactReducer(s, a), state);
}

describe('contact engine', () => {
  it('1. 같은 시드는 동일한 초기 상태를 반환하고, 시드가 다르면 배치가 변한다', () => {
    const a = initContact({ ...BASE, level: '가', seed: 42 });
    const b = initContact({ ...BASE, level: '가', seed: 42 });
    assert.deepEqual(a, b);

    const orders = new Set();
    for (let seed = 1; seed <= 20; seed += 1) {
      const s = initContact({ ...BASE, level: '가', seed });
      orders.add(s.contacts.map((c) => c.id).join(','));
    }
    assert.ok(orders.size > 1);
  });

  it('2. 가 수준은 연락처 4개와 누구·왜·언제 각 4개 조각 문장 조립 모드로 초기화한다', () => {
    const s = initContact({ ...BASE, level: '가', seed: 7 });
    assert.equal(s.mode, 'assemble');
    assert.equal(s.contacts.length, 4);
    assert.equal(s.choices.who.length, 4);
    assert.equal(s.choices.reason.length, 4);
    assert.equal(s.choices.eta.length, 4);
    assert.equal(s.sentenceChoices, null);
  });

  it('3. 나 수준은 연락처 3개와 누구·왜·언제 조각 3개씩으로 초기화한다', () => {
    const s = initContact({ ...BASE, level: '나', seed: 7 });
    assert.equal(s.mode, 'chunks');
    assert.equal(s.contacts.length, 3);
    assert.equal(s.choices.who.length, 3);
    assert.equal(s.choices.reason.length, 3);
    assert.equal(s.choices.eta.length, 3);
    assert.equal(s.sentenceChoices, null);
  });

  it('4. 다 수준은 연락처 2개와 완성 문장 2개(정답 1·오답 1)로 초기화한다', () => {
    const s = initContact({ ...BASE, level: '다', seed: 7 });
    assert.equal(s.mode, 'sentence');
    assert.equal(s.contacts.length, 2);
    assert.equal(s.choices, null);
    assert.equal(s.sentenceChoices.length, 2);
    assert.equal(s.sentenceChoices.filter((x) => x.wrongField === null).length, 1);
    assert.equal(s.sentenceChoices.filter((x) => x.wrongField !== null).length, 1);
  });

  it('5. 가 수준 정상 흐름(담당자→조립→보내기→응답 확인)은 오류 0건으로 완료된다', () => {
    const s0 = initContact({ ...BASE, level: '가', seed: 3 });
    const s1 = run(s0, [
      { type: 'SELECT_CONTACT', contactId: s0.answer.contactId },
      { type: 'SELECT_SLOT', slot: 'who', value: s0.answer.who },
      { type: 'SELECT_SLOT', slot: 'reason', value: s0.answer.reason },
      { type: 'SELECT_SLOT', slot: 'eta', value: s0.answer.eta },
      { type: 'SEND' },
    ]);
    assert.equal(s1.phase, 'reply');
    assert.equal(s1.contacted, true);
    assert.ok(s1.sentMessage.includes('김팀장'));
    assert.ok(s1.sentMessage.includes('15분'));

    const s2 = contactReducer(s1, { type: 'ACK' });
    assert.equal(s2.phase, 'done');
    assert.equal(s2.done, true);

    const graded = fromContact(contactSummary(s2));
    assert.deepEqual(graded, {
      errors: [],
      help: { hints: 0, revealed: 0, reasons: [] },
    });
  });

  it('6. 다 수준 정상 흐름(담당자→완성 문장 선택→보내기→확인)은 오류 0건으로 완료된다', () => {
    const s0 = initContact({ ...BASE, level: '다', seed: 5 });
    const s1 = run(s0, [
      { type: 'SELECT_CONTACT', contactId: s0.answer.contactId },
      { type: 'SELECT_SENTENCE', sentenceId: s0.answer.sentenceId },
      { type: 'SEND' },
      { type: 'ACK' },
    ]);
    assert.equal(s1.phase, 'done');
    assert.equal(s1.contacted, true);
    assert.deepEqual(fromContact(contactSummary(s1)).errors, []);
  });

  it('7. 늦는데(lateMinutes > 0) 연락을 건너뛰면 critical(contact_skipped) 오류가 기록된다', () => {
    const s0 = initContact({ ...BASE, lateMinutes: 10, level: '나', seed: 1 });
    const s1 = contactReducer(s0, { type: 'SKIP' });
    assert.equal(s1.phase, 'skipped');
    assert.equal(s1.done, true);

    const graded = fromContact(contactSummary(s1));
    assert.deepEqual(graded.errors, [
      { grade: 'critical', code: 'contact_skipped', n: 1 },
    ]);
  });

  it('8. 늦지 않았을 때(lateMinutes === 0) SKIP하면 critical 오류가 기록되지 않는다', () => {
    const s0 = initContact({ ...BASE, lateMinutes: 0, level: '나', seed: 1 });
    const s1 = contactReducer(s0, { type: 'SKIP' });
    assert.equal(s1.phase, 'skipped');
    assert.equal(s1.needsContact, false);
    assert.deepEqual(fromContact(contactSummary(s1)).errors, []);
  });

  it('9. 잘못된 연락처를 고르면 pickContact를 유지하고 task(wrong_contact_target)를 기록한다', () => {
    const s0 = initContact({ ...BASE, level: '나', seed: 2 });
    const wrong = s0.contacts.find((c) => c.id !== s0.answer.contactId);
    const s1 = contactReducer(s0, { type: 'SELECT_CONTACT', contactId: wrong.id });
    assert.equal(s1.phase, 'pickContact');
    assert.equal(s1.wrongTarget, 1);

    const s2 = run(s1, [
      { type: 'SELECT_CONTACT', contactId: s0.answer.contactId },
      { type: 'SELECT_SLOT', slot: 'who', value: s0.answer.who },
      { type: 'SELECT_SLOT', slot: 'reason', value: s0.answer.reason },
      { type: 'SELECT_SLOT', slot: 'eta', value: s0.answer.eta },
      { type: 'SEND' },
      { type: 'ACK' },
    ]);
    assert.deepEqual(fromContact(contactSummary(s2)).errors, [
      { grade: 'task', code: 'wrong_contact_target', n: 1 },
    ]);
  });

  it('10. 나 수준에서 사람·이유·도착 시간을 틀리게 보내면 각각 task 오류를 기록하고 재시도로 완료한다', () => {
    const s0 = initContact({ ...BASE, level: '나', seed: 4 });
    const wrongWho = s0.choices.who.find((c) => c.id !== s0.answer.who).id;
    const wrongReason = s0.choices.reason.find((c) => c.id !== s0.answer.reason).id;
    const wrongEta = s0.choices.eta.find((c) => c.id !== s0.answer.eta).id;

    const s1 = run(s0, [
      { type: 'SELECT_CONTACT', contactId: s0.answer.contactId },
      { type: 'SELECT_SLOT', slot: 'who', value: wrongWho },
      { type: 'SELECT_SLOT', slot: 'reason', value: wrongReason },
      { type: 'SELECT_SLOT', slot: 'eta', value: wrongEta },
      { type: 'SEND' },
    ]);
    assert.equal(s1.phase, 'compose');

    const s2 = run(s1, [
      { type: 'SELECT_SLOT', slot: 'who', value: s0.answer.who },
      { type: 'SELECT_SLOT', slot: 'reason', value: s0.answer.reason },
      { type: 'SELECT_SLOT', slot: 'eta', value: s0.answer.eta },
      { type: 'SEND' },
      { type: 'ACK' },
    ]);
    assert.equal(s2.phase, 'done');
    assert.deepEqual(fromContact(contactSummary(s2)).errors, [
      { grade: 'task', code: 'wrong_contact_target', n: 1 },
      { grade: 'task', code: 'wrong_contact_reason', n: 1 },
      { grade: 'task', code: 'wrong_contact_eta', n: 1 },
    ]);
  });

  it('11. 다 수준에서 오답 완성 문장을 보내면 틀린 항목에 맞는 task 오류가 기록된다', () => {
    const s0 = initContact({ ...BASE, level: '다', seed: 9 });
    const wrong = s0.sentenceChoices.find((x) => x.id !== s0.answer.sentenceId);
    const codeByField = {
      who: 'wrong_contact_target',
      reason: 'wrong_contact_reason',
      eta: 'wrong_contact_eta',
    };

    const s1 = run(s0, [
      { type: 'SELECT_CONTACT', contactId: s0.answer.contactId },
      { type: 'SELECT_SENTENCE', sentenceId: wrong.id },
      { type: 'SEND' },
      { type: 'SELECT_SENTENCE', sentenceId: s0.answer.sentenceId },
      { type: 'SEND' },
      { type: 'ACK' },
    ]);
    assert.equal(s1.phase, 'done');
    assert.deepEqual(fromContact(contactSummary(s1)).errors, [
      { grade: 'task', code: codeByField[wrong.wrongField], n: 1 },
    ]);
  });

  it('12. 가/나 수준에서 SEND 전에 틀린 조각을 스스로 고치면 allowed(self_corrected)만 기록된다', () => {
    const s0 = initContact({ ...BASE, level: '가', seed: 6 });
    const wrongReason = s0.choices.reason.find((c) => c.id !== s0.answer.reason).id;
    const wrongEta = s0.choices.eta.find((c) => c.id !== s0.answer.eta).id;

    const s1 = run(s0, [
      { type: 'SELECT_CONTACT', contactId: s0.answer.contactId },
      { type: 'SELECT_SLOT', slot: 'who', value: s0.answer.who },
      { type: 'SELECT_SLOT', slot: 'reason', value: wrongReason },
      { type: 'SELECT_SLOT', slot: 'reason', value: s0.answer.reason },
      { type: 'SELECT_SLOT', slot: 'eta', value: wrongEta },
      { type: 'SELECT_SLOT', slot: 'eta', value: s0.answer.eta },
      { type: 'SEND' },
      { type: 'ACK' },
    ]);
    assert.deepEqual(fromContact(contactSummary(s1)).errors, [
      { grade: 'allowed', code: 'self_corrected', n: 2 },
    ]);
  });

  it('13. 다 수준에서 SEND 전에 오답 문장을 정답으로 바꾸면 allowed(self_corrected)가 기록된다', () => {
    const s0 = initContact({ ...BASE, level: '다', seed: 11 });
    const wrong = s0.sentenceChoices.find((x) => x.id !== s0.answer.sentenceId);

    const s1 = run(s0, [
      { type: 'SELECT_CONTACT', contactId: s0.answer.contactId },
      { type: 'SELECT_SENTENCE', sentenceId: wrong.id },
      { type: 'SELECT_SENTENCE', sentenceId: s0.answer.sentenceId },
      { type: 'SEND' },
      { type: 'ACK' },
    ]);
    assert.deepEqual(fromContact(contactSummary(s1)).errors, [
      { grade: 'allowed', code: 'self_corrected', n: 1 },
    ]);
  });

  it('14. REQUEST_HINT와 REVEAL은 help에 기록되고, REVEAL로 채운 슬롯은 스스로 고침으로 치지 않는다', () => {
    const s0 = initContact({ ...BASE, level: '나', seed: 8 });
    const wrongReason = s0.choices.reason.find((c) => c.id !== s0.answer.reason).id;

    const s1 = run(s0, [
      { type: 'REQUEST_HINT' },
      { type: 'SELECT_CONTACT', contactId: s0.answer.contactId },
      { type: 'SELECT_SLOT', slot: 'who', value: s0.answer.who },
      { type: 'SELECT_SLOT', slot: 'reason', value: wrongReason },
      { type: 'REVEAL', target: 'reason' },
      { type: 'REQUEST_HINT', target: 'eta' },
      { type: 'SELECT_SLOT', slot: 'eta', value: s0.answer.eta },
      { type: 'SEND' },
      { type: 'ACK' },
    ]);
    const graded = fromContact(contactSummary(s1));
    assert.deepEqual(graded.errors, []);
    assert.deepEqual(graded.help, {
      hints: 2,
      revealed: 1,
      reasons: ['hint:contact', 'reveal:reason', 'hint:eta'],
    });
  });

  it('15. 빈칸 SEND 차단, 종료 후 액션 무시, 상태 불변성이 유지된다', () => {
    const s0 = initContact({ ...BASE, level: '가', seed: 12 });
    const snapshot = structuredClone(s0);

    const s1 = run(s0, [
      { type: 'SELECT_CONTACT', contactId: s0.answer.contactId },
      { type: 'SEND' },
    ]);
    assert.equal(s1.phase, 'compose');
    assert.equal(s1.feedback.kind, 'incomplete');
    assert.equal(s1.wrongTarget + s1.wrongReason + s1.wrongEta, 0);

    const sDone = contactReducer(s1, { type: 'SKIP' });
    const afterDone = contactReducer(sDone, { type: 'REQUEST_HINT' });
    assert.equal(afterDone, sDone);
    assert.equal(contactReducer(s1, { type: 'UNKNOWN' }), s1);
    assert.deepEqual(s0, snapshot);
  });

  it('16. 버스를 잘못 타거나 놓쳐서 늦었으면 그 말이 정답 (사실대로 말하기)', () => {
    assert.deepEqual(lateWhy([], { wrongBoards: 1, missedTarget: 0 }), { reason: '다른 버스', alsoTrue: [] });
    assert.deepEqual(lateWhy([], { wrongBoards: 0, missedTarget: 2 }), { reason: '버스 놓침', alsoTrue: [] });
    assert.deepEqual(lateWhy(['oversleep'], { wrongBoards: 1, missedTarget: 1 }), { reason: '다른 버스', alsoTrue: ['버스 놓침', '늦잠'] });
    assert.deepEqual(lateWhy(['oversleep', 'bus-delay'], { wrongBoards: 0, missedTarget: 0 }), { reason: '늦잠', alsoTrue: ['버스 지연'] });
    assert.deepEqual(lateWhy(['bit-broken']), { reason: '버스 지연', alsoTrue: ['전광판 고장'] }, '늦게 만들지 않았어도 있었던 일');
    assert.equal(lateFromIncidents(['bit-broken']).minutes, 0);
    const s = initContact({ ...BASE, reason: '다른 버스', level: '나', seed: 3 });
    assert.equal(s.choices.reason.find((c) => c.id === s.answer.reason).label, '버스를 잘못 타서');
  });

  it('17. 함께 일어난 일은 맞는 말이므로 틀린 보기로 나오지 않음', () => {
    for (let seed = 1; seed <= 60; seed += 1) {
      const { reason, alsoTrue } = lateWhy(['oversleep'], { wrongBoards: 1, missedTarget: 0 });
      for (const level of ['가', '나']) {
        const labels = initContact({ ...BASE, reason, alsoTrue, level, seed }).choices.reason.map((c) => c.label);
        assert.ok(labels.includes('버스를 잘못 타서'));
        assert.ok(!labels.includes('늦잠을 자서'), `${level} ${seed}`);
      }
      const da = initContact({ ...BASE, reason, alsoTrue, level: '다', seed });
      assert.ok(da.sentenceChoices.every((x) => !x.text.includes('늦잠')), `다 ${seed}`);
    }
  });

  it('18. 걷다가 늦었으면 그것이 까닭 (버스를 놓쳤거나 늦게 만든 사건이 있으면 그것이 먼저)', () => {
    const fine = { wrongBoards: 0, missedTarget: 0 };
    assert.deepEqual(lateWhy([], fine, 12), { reason: '길 헤맴', alsoTrue: [] });
    assert.deepEqual(lateWhy(['bus-delay'], fine, 3), { reason: '버스 지연', alsoTrue: ['길 헤맴'] });
    assert.deepEqual(lateWhy([], { wrongBoards: 0, missedTarget: 1 }, 3), { reason: '버스 놓침', alsoTrue: ['길 헤맴'] });
    assert.deepEqual(lateWhy([], fine, 0), { reason: '버스 지연', alsoTrue: [] });
    const s = initContact({ ...BASE, reason: '길 헤맴', level: '나', seed: 3 });
    assert.equal(s.choices.reason.find((c) => c.id === s.answer.reason).label, '길을 잘못 가서');
  });

  it('19. 안 늦는 날: 연락하려 하면 까닭·시간을 묻지 않고 다시 생각하게 함', () => {
    for (const level of ['가', '나', '다']) {
      const s0 = initContact({ ...BASE, lateMinutes: 0, level, seed: 5 });
      const s1 = run(s0, [{ type: 'SELECT_CONTACT', contactId: s0.answer.contactId }]);
      assert.equal(s1.phase, 'pickContact', `${level}: 문장 고르기로 넘어가지 않음`);
      assert.equal(s1.needless, 1);
      assert.equal(s1.feedback.message, level === '가' ? '시계를 봐요. 늦을까요?' : '오늘은 안 늦어요. 안 알려도 돼요.');
      const done = run(s1, [{ type: 'SKIP' }]);
      assert.equal(done.done, true);
      assert.deepEqual(fromContact(contactSummary(done)).errors, [{ grade: 'task', code: 'contact_not_needed', n: 1 }]);
      assert.deepEqual(fromContact(contactSummary(run(s0, [{ type: 'SKIP' }]))).errors, [], '바로 안 알리면 실수 없음');
    }
  });

  it('20. 한 시간 넘게 늦은 날: 분 대신 한 시간 넘게로 말함', () => {
    for (const lateMinutes of [60, 355]) {
      const na = initContact({ ...BASE, lateMinutes, level: '나', seed: 2 });
      assert.equal(na.choices.eta.find((c) => c.id === na.answer.eta).label, '한 시간 넘게 늦게');
      const da = initContact({ ...BASE, lateMinutes, level: '다', seed: 2 });
      assert.match(da.sentenceChoices.find((c) => c.id === da.answer.sentenceId).text, /한 시간 넘게 늦게 도착할 것 같습니다/);
    }
    assert.equal(initContact({ ...BASE, lateMinutes: 55, level: '다', seed: 2 }).answer.eta, '55분쯤 늦게');
  });
});
