import { test } from 'node:test';
import assert from 'node:assert/strict';
import { josa, interviewMode, createOralInterview, interviewReducer, workAccuracy, ORAL_PASS, ORAL_MAX, SAMPLE_PASS, REPEAT_WAIT_SEC, QUESTION_POOLS, interviewSummary } from '../../src/engine/interview.js';
import { defaultOpenWorld, normalizeOpenWorld, recordInterview, evaluateDay } from '../../src/engine/openWorld.js';
import { companies } from '../../src/data/world/companies.js';
import { people } from '../../src/data/world/people.js';

const cafeOffer = { id: 'offer-d4-byeolbit-cafe', companyId: 'byeolbit-cafe', jobType: 'cafe', tier: 'mid', wage: 10620, startTime: '13:00', receivedDay: 4 };
const make = (offer = cafeOffer, seed = 's1') => {
  const company = companies.find((c) => c.id === offer.companyId);
  return createOralInterview({ offer, company, person: people.find((p) => p.id === company.contactPersonId), nickname: '학생 3', seed });
};
const good = (s) => s.questions[s.index].options.find((o) => o.ok).id;
const bad = (s, n = 0) => s.questions[s.index].options.filter((o) => !o.ok)[n].id;
const ask = (s) => interviewReducer(s, { type: 'heard' });
const answer = (s, id) => interviewReducer(interviewReducer(s, { type: 'pick', optionId: id }), { type: 'next' });

test('지원 수준별 면접: 가=구두, 나=작업표본, 다=생략', () => {
  assert.equal(interviewMode('ga'), 'oral');
  assert.equal(interviewMode('na'), 'sample');
  assert.equal(interviewMode('da'), 'skip');
  assert.equal(interviewMode('?'), 'skip');
});

test('구두 면접 문항: 인사·출근 시간 고정 + 순환 A·B·C에서 하나씩 = 5문항(10점), 보기 4개 중 좋은 답 하나, 같은 시드는 같은 면접', () => {
  const s = make();
  assert.equal(s.questions.length, 5);
  assert.equal(s.questions.length * 2, ORAL_MAX);
  assert.deepEqual(s.questions.slice(0, 2).map((q) => q.id), ['greet', 'time']);
  const ids = (pool) => QUESTION_POOLS[pool].map((f) => f({ companyName: 'x', jobName: 'y', personName: 'z', otherJobs: ['a', 'b'] }).id);
  assert.ok(ids('A').includes(s.questions[2].id));
  assert.ok(ids('B').includes(s.questions[3].id));
  assert.ok(ids('C').includes(s.questions[4].id));
  assert.match(s.questions[0].options.find((o) => o.ok).text, /학생 3입니다/);
  const time = s.questions[1];
  assert.match(time.options.find((o) => o.ok).text, /오후 1시까지/);
  assert.match(time.options.find((o) => o.id === 'wrong').text, /오전 1시/, '오전/오후만 바뀐 보기');
  assert.ok(time.options.every((o) => /\d시/.test(o.text)), '출근 시간 보기는 모두 구체적인 시각');
  assert.deepEqual(make().questions, s.questions);
  assert.notDeepEqual(make(cafeOffer, 's1:t2').questions.map((q) => q.options.map((o) => o.id)), s.questions.map((q) => q.options.map((o) => o.id)), '다시 도전하면 달라짐');
});

test('질문 묶음 전체: 보기 4개·좋은 답 하나·안내·해요체·따라 말하기 쉬운 길이, 회사 이름·담당자 이름이 들어감', () => {
  const ctx = { companyName: '별빛 카페', jobName: '음료 순서', personName: '박 매니저님', otherJobs: ['빵 포장', '상자 분류'] };
  const all = [...QUESTION_POOLS.A, ...QUESTION_POOLS.B, ...QUESTION_POOLS.C].map((f) => f(ctx));
  assert.equal(all.length, 8);
  assert.equal(new Set(all.map((q) => q.id)).size, 8);
  for (const q of all) {
    assert.equal(q.options.length, 4, q.id);
    assert.equal(q.options.filter((o) => o.ok).length, 1, q.id);
    assert.equal(new Set(q.options.map((o) => o.text)).size, 4, `${q.id} 보기가 겹치지 않음`);
    for (const o of q.options) assert.match(o.text, /요\.$/, `${q.id}/${o.id} 해요체`);
    for (const o of q.options.filter((x) => !x.ok)) assert.ok(o.coach, `${q.id}/${o.id} 안내`);
    assert.ok(q.options.find((o) => o.ok).text.length <= 18, `${q.id} 좋은 답 길이(15자 안팎)`);
  }
  const late = all.find((q) => q.id === 'late');
  assert.match(late.options.find((o) => o.ok).text, /박 매니저님께 미리 전화/);
  assert.ok(late.options.filter((o) => o.text.includes('박 매니저님')).length >= 2, '이름만 보고 고르지 못하게');
  assert.ok(!all.some((q) => q.options.some((o) => /돈/.test(o.text))), '돈 이야기를 오답으로 쓰지 않음');
});
test('구두 면접 진행: 듣기 → 고르기 → 따라서 말해요 → 넘어가기, 순서를 건너뛸 수 없음', () => {
  let s = make();
  assert.equal(s.phase, 'listen');
  assert.equal(interviewReducer(s, { type: 'pick', optionId: good(s) }), s, '듣기 전에는 못 고름');
  assert.equal(interviewReducer(s, { type: 'next' }), s);
  s = interviewReducer(s, { type: 'heard' });
  assert.equal(s.phase, 'pick');
  assert.equal(interviewReducer(s, { type: 'next' }), s, '고르기 전에는 못 넘어감');
  const goodText = s.questions[0].options.find((o) => o.ok).text;
  s = interviewReducer(s, { type: 'pick', optionId: good(s) });
  assert.deepEqual([s.phase, s.said, s.index], ['repeat', goodText, 0], '고른 대답을 따라서 말해요');
  assert.equal(interviewReducer(s, { type: 'pick', optionId: good(s) }), s, '따라 말하는 중에는 다시 못 고름');
  s = interviewReducer(s, { type: 'next' });
  assert.deepEqual([s.index, s.phase, s.scores, s.said], [1, 'listen', [2], null]);
  assert.equal(REPEAT_WAIT_SEC, 10);
});

test('틀리면 부드럽게 알려 주고 한 번 더 → 두 번째도 틀리면 좋은 대답을 따라서 말하고 0점', () => {
  let s = ask(make());
  s = interviewReducer(s, { type: 'pick', optionId: bad(s) });
  assert.equal(s.phase, 'coach');
  assert.ok(s.coach);
  const again = answer(s, good(s));
  assert.deepEqual([again.index, again.scores], [1, [1]], '다시 골라 맞히면 1점');
  s = interviewReducer(s, { type: 'pick', optionId: bad(s, 1) });
  assert.deepEqual([s.phase, s.reveal], ['repeat', true]);
  assert.equal(s.said, s.questions[0].options.find((o) => o.ok).text, '좋은 대답을 보여 줌');
  s = interviewReducer(s, { type: 'next' });
  assert.deepEqual([s.index, s.scores], [1, [0]]);
});

test('합격 기준: 10점 중 7점 — 한 문항만 다시 골라도 합격(9), 두 문항 놓치면 불합격(6) → 다시 도전', () => {
  let s = make();
  while (!s.done) { s = ask(s); s = answer(s, good(s)); }
  assert.deepEqual([s.passed, s.total], [true, 10]);
  assert.deepEqual(interviewSummary(s), { mode: 'oral', passed: true, total: 10, firstTry: 5, questions: 5 });
  const run = (misses) => {
    let f = make();
    let i = 0;
    while (!f.done) {
      f = ask(f);
      if (i < misses) { f = interviewReducer(f, { type: 'pick', optionId: bad(f) }); f = interviewReducer(f, { type: 'pick', optionId: bad(f, 1) }); f = interviewReducer(f, { type: 'next' }); }
      else f = answer(f, good(f));
      i++;
    }
    return f;
  };
  assert.deepEqual([run(1).total, run(1).passed], [8, true]);
  assert.deepEqual([run(2).total, run(2).passed], [6, false]);
  assert.equal(ORAL_PASS, 7);
  const f = run(2);
  assert.equal(interviewReducer(f, { type: 'heard' }), f, '끝난 면접은 그대로');
});
test('회사 이름 뒤 은/는', () => {
  assert.equal(josa('푸른 도서관', '은', '는'), '은');
  assert.equal(josa('별빛 카페', '은', '는'), '는');
  const lib = make({ ...cafeOffer, id: 'o2', companyId: 'blue-library', jobType: 'library', startTime: '09:30' });
  assert.match(lib.questions[1].prompt, /푸른 도서관은 몇 시/);
  assert.match(lib.questions[1].options.find((o) => o.id === 'wrong').text, /오후/, '오전 회사면 틀린 보기는 오후');
});

test('작업표본: 근무 과제 정확도가 하루 채점과 같은 식, 80점부터 합격', () => {
  const work = { wrongPlacements: 2, completedRounds: 2, rounds: 2 };
  assert.equal(workAccuracy(work), 80);
  assert.equal(workAccuracy(work), evaluateDay({ quest: { startTime: '09:00', workHours: 4 }, arrival: 540, work }).workAcc);
  assert.equal(SAMPLE_PASS, 80);
  assert.ok(workAccuracy(work) >= SAMPLE_PASS, '실수 2번(80점)까지 합격');
  assert.ok(workAccuracy({ wrongPlacements: 3, completedRounds: 2, rounds: 2 }) < SAMPLE_PASS, '실수 3번은 다시 도전');
  assert.equal(workAccuracy(null), 0);
});

test('면접 기록: 떨어져도 제안은 그대로, 깨진 기록은 버림, 10개까지', () => {
  const ow = normalizeOpenWorld({ ...defaultOpenWorld(), day: 4, offers: [cafeOffer] });
  const r = recordInterview(ow, { companyId: 'byeolbit-cafe', mode: 'oral', passed: false, total: 4 });
  assert.deepEqual(r.interviews, [{ day: 4, companyId: 'byeolbit-cafe', mode: 'oral', passed: false, total: 4 }]);
  assert.equal(r.offers.length, 1);
  assert.deepEqual(normalizeOpenWorld({ interviews: [{ mode: 'oral' }, { companyId: 'x', mode: 'nope' }, 3] }).interviews, []);
  let many = ow;
  for (let i = 0; i < 12; i++) many = recordInterview(many, { companyId: 'byeolbit-cafe', mode: 'skip', passed: true, total: null });
  assert.equal(many.interviews.length, 10);
  assert.deepEqual(defaultOpenWorld().interviews, []);
});
