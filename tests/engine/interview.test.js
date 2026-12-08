import { test } from 'node:test';
import assert from 'node:assert/strict';
import { josa, interviewMode, createOralInterview, interviewReducer, workAccuracy, ORAL_PASS, SAMPLE_PASS, interviewSummary } from '../../src/engine/interview.js';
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
const ask = (s) => interviewReducer(interviewReducer(s, { type: 'heard' }), { type: 'spoke' });

test('지원 수준별 면접: 가=구두, 나=작업표본, 다=생략', () => {
  assert.equal(interviewMode('ga'), 'oral');
  assert.equal(interviewMode('na'), 'sample');
  assert.equal(interviewMode('da'), 'skip');
  assert.equal(interviewMode('?'), 'skip');
});

test('구두 면접 문항: 인사 → 출근 시간 → 상황 2개, 보기마다 좋은 답 하나, 같은 시드는 같은 면접', () => {
  const s = make();
  assert.equal(s.questions.length, 4);
  assert.deepEqual(s.questions.slice(0, 2).map((q) => q.id), ['greet', 'time']);
  for (const q of s.questions) {
    assert.equal(q.options.filter((o) => o.ok).length, 1, q.id);
    for (const o of q.options.filter((x) => !x.ok)) assert.ok(o.coach, `${q.id}/${o.id} 알려 주는 말`);
  }
  assert.match(s.questions[0].options.find((o) => o.ok).text, /지원자 학생 3입니다/);
  const time = s.questions[1];
  assert.match(time.options.find((o) => o.ok).text, /오후 1시/);
  assert.match(time.options.find((o) => o.id === 'wrong').text, /오전/, '오후 회사면 틀린 보기는 오전 — 오전/오후 구별');
  assert.deepEqual(make().questions, s.questions);
  const late = [0, 1, 2, 3, 4, 5].map((i) => make(cafeOffer, `x${i}`)).find((x) => x.questions.some((q) => q.id === 'late'));
  assert.match(late.questions.find((q) => q.id === 'late').options.find((o) => o.ok).text, /박 매니저님께 전화/);
});

test('구두 면접 진행: 듣기 → 말하기 → 고르기, 순서를 건너뛸 수 없음', () => {
  let s = make();
  assert.equal(s.phase, 'listen');
  assert.equal(interviewReducer(s, { type: 'pick', optionId: good(s) }), s, '듣기 전에는 못 고름');
  assert.equal(interviewReducer(s, { type: 'spoke' }), s, '듣기 전에는 말하기 끝 없음');
  s = interviewReducer(s, { type: 'heard' });
  assert.equal(s.phase, 'speak');
  assert.equal(interviewReducer(s, { type: 'pick', optionId: good(s) }), s, '말하기 전에는 못 고름');
  s = interviewReducer(s, { type: 'spoke' });
  assert.equal(s.phase, 'pick');
  s = interviewReducer(s, { type: 'pick', optionId: good(s) });
  assert.deepEqual([s.index, s.phase, s.scores], [1, 'listen', [2]]);
});

test('틀리면 부드럽게 알려 주고 한 번 더 → 두 번째도 틀리면 좋은 답을 보여 주고 다음 질문', () => {
  let s = ask(make());
  s = interviewReducer(s, { type: 'pick', optionId: bad(s) });
  assert.equal(s.phase, 'coach');
  assert.ok(s.coach);
  assert.equal(s.reveal, false);
  const again = interviewReducer(s, { type: 'pick', optionId: good(s) });
  assert.deepEqual([again.index, again.scores], [1, [1]], '다시 해서 맞히면 1점');
  s = interviewReducer(s, { type: 'pick', optionId: bad(s, 1) });
  assert.equal(s.reveal, true);
  assert.equal(interviewReducer(s, { type: 'pick', optionId: good(s) }), s, '좋은 답을 보여 준 뒤에는 [다음]으로');
  s = interviewReducer(s, { type: 'next' });
  assert.deepEqual([s.index, s.scores], [1, [0]]);
});

test('합격 기준: 8점 중 5점 — 다 맞히면 합격, 다 다시 해서 맞히면(4점) 불합격 → 다시 도전', () => {
  let s = make();
  while (!s.done) { s = ask(s); s = interviewReducer(s, { type: 'pick', optionId: good(s) }); }
  assert.deepEqual([s.passed, s.total], [true, 8]);
  assert.deepEqual(interviewSummary(s), { mode: 'oral', passed: true, total: 8, firstTry: 4, questions: 4 });
  let f = make();
  while (!f.done) { f = ask(f); f = interviewReducer(f, { type: 'pick', optionId: bad(f) }); f = interviewReducer(f, { type: 'pick', optionId: good(f) }); }
  assert.deepEqual([f.passed, f.total], [false, 4]);
  assert.ok(ORAL_PASS > 4);
  assert.equal(interviewReducer(f, { type: 'heard' }), f, '끝난 면접은 그대로');
});

test('회사 이름 뒤 은/는', () => {
  assert.equal(josa('푸른 도서관', '은', '는'), '은');
  assert.equal(josa('별빛 카페', '은', '는'), '는');
  const lib = make({ ...cafeOffer, id: 'o2', companyId: 'blue-library', jobType: 'library', startTime: '09:30' });
  assert.match(lib.questions[1].prompt, /푸른 도서관은 몇 시/);
  assert.match(lib.questions[1].options.find((o) => o.id === 'wrong').text, /오후/, '오전 회사면 틀린 보기는 오후');
});

test('작업표본: 근무 과제 정확도가 하루 채점과 같은 식, 70점부터 합격', () => {
  const work = { wrongPlacements: 2, completedRounds: 2, rounds: 2 };
  assert.equal(workAccuracy(work), 80);
  assert.equal(workAccuracy(work), evaluateDay({ quest: { startTime: '09:00', workHours: 4 }, arrival: 540, work }).workAcc);
  assert.ok(workAccuracy({ wrongPlacements: 4, completedRounds: 2, rounds: 2 }) < SAMPLE_PASS);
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
