import { test } from 'node:test';
import assert from 'node:assert/strict';
import { fromWalk, fromBusStop, fromBusRide, sceneScore, scoreRun, unlockProgress } from '../../src/engine/scoring.js';
import { feedbackFor } from '../../src/data/feedback.js';
import { unlockRule } from '../../src/data/practice.js';

const walkOk = { status: 'arrived', wrongStopVisits: 0, offPathHints: 0, hintsUsed: 0, signalViolations: [], signalAutoStops: 0 };
const stopOk = { boarded: true, hints: 0, asks: 0, revealed: false, wrongBoards: 0, missedTarget: 0, restarts: 0 };
const rideOk = { alighted: true, status: 'arrived', trap: false, bellCorrect: true, wrongBells: 0, selfCorrected: 0, passedTarget: false, forced: null, hints: 0 };

test('장면 점수 규칙: critical 0 / task·정답 강조·도움 2번 이상 1 / 도움 1번 2 / 그 밖 3', () => {
  assert.equal(sceneScore({ errors: [], help: { hints: 0, revealed: 0 } }), 3);
  assert.equal(sceneScore({ errors: [{ grade: 'allowed' }], help: { hints: 0, revealed: 0 } }), 3); // allowed는 감점 없음
  assert.equal(sceneScore({ errors: [], help: { hints: 1, revealed: 0 } }), 2);
  assert.equal(sceneScore({ errors: [], help: { hints: 2, revealed: 0 } }), 1);
  assert.equal(sceneScore({ errors: [], help: { hints: 0, revealed: 1 } }), 1);
  assert.equal(sceneScore({ errors: [{ grade: 'task' }], help: { hints: 0, revealed: 0 } }), 1);
  assert.equal(sceneScore({ errors: [{ grade: 'critical' }], help: { hints: 0, revealed: 0 } }), 0);
});

test('걷기: 빨간불 위반=critical, 반대편 정류장=task, 길 이탈 1번=allowed·2번=2점·3번=1점, 자동 멈춤=멈춘 횟수만큼 도움', () => {
  assert.equal(sceneScore(fromWalk(walkOk)), 3);
  assert.equal(sceneScore(fromWalk({ ...walkOk, signalViolations: [{}] })), 0);
  assert.equal(sceneScore(fromWalk({ ...walkOk, wrongStopVisits: 1 })), 1);
  assert.equal(sceneScore(fromWalk({ ...walkOk, offPathHints: 1 })), 3);
  assert.equal(sceneScore(fromWalk({ ...walkOk, offPathHints: 2 })), 2);
  assert.equal(sceneScore(fromWalk({ ...walkOk, offPathHints: 3 })), 1);
  assert.equal(sceneScore(fromWalk({ ...walkOk, signalAutoStops: 1 })), 2);
  assert.equal(sceneScore(fromWalk({ ...walkOk, signalAutoStops: 3 })), 1);
  assert.equal(sceneScore(fromWalk({ ...walkOk, status: undefined })), 0); // 상태가 없으면 도착으로 보지 않음
});

test('정류장: 다른 버스=critical, 놓침·재시작=task, 되묻기 1번=2점, 정답 강조=1점 (errors 총합은 중복 안 셈)', () => {
  assert.equal(sceneScore(fromBusStop(stopOk)), 3);
  assert.equal(sceneScore(fromBusStop({ ...stopOk, wrongBoards: 1, errors: 5 })), 0);
  assert.equal(fromBusStop({ ...stopOk, wrongBoards: 1 }).errors.length, 1);
  assert.equal(sceneScore(fromBusStop({ ...stopOk, missedTarget: 1 })), 1);
  assert.equal(sceneScore(fromBusStop({ ...stopOk, restarts: 1 })), 1);
  assert.equal(sceneScore(fromBusStop({ ...stopOk, asks: 1 })), 2);
  assert.equal(sceneScore(fromBusStop({ ...stopOk, revealed: true })), 1);
});

test('버스 안: 함정 정류장에서 내림·지나침=critical, 잘못 누른 벨 스스로 고침=allowed', () => {
  assert.equal(sceneScore(fromBusRide(rideOk)), 3);
  assert.equal(fromBusRide({ ...rideOk, status: 'early', trap: true }).errors[0].code, 'trapStop');
  assert.equal(sceneScore(fromBusRide({ ...rideOk, status: 'overshot', passedTarget: true })), 0);
  assert.equal(sceneScore(fromBusRide({ ...rideOk, wrongBells: 1, selfCorrected: 1 })), 3);
  assert.equal(sceneScore(fromBusRide({ ...rideOk, hints: 1 })), 2);
});

test('판 채점: 영역 점수는 최저점, 판 점수는 백분율, 무오류는 critical·task·도움 없음', () => {
  const perfect = scoreRun([
    { scene: 'walk', rubricArea: 'walk', summary: walkOk },
    { scene: 'busStop', rubricArea: 'board', summary: stopOk },
    { scene: 'busRide', rubricArea: 'alight', summary: rideOk },
  ]);
  assert.deepEqual(perfect.areaScores, { walk: 3, board: 3, alight: 3 });
  assert.equal(perfect.total, 100);
  assert.equal(perfect.errorFree, true);

  const mixed = scoreRun([
    { scene: 'walk', rubricArea: 'walk', summary: { ...walkOk, offPathHints: 1 } },  // allowed
    { scene: 'busStop', rubricArea: 'board', summary: { ...stopOk, asks: 1 } },       // 도움 1번
    { scene: 'busRide', rubricArea: 'alight', summary: rideOk },
  ]);
  assert.deepEqual(mixed.areaScores, { walk: 3, board: 2, alight: 3 });
  assert.equal(mixed.total, 89);
  assert.equal(mixed.errorFree, false); // 되묻기 후 수정은 무오류 아님

  const twoWalks = scoreRun([
    { scene: 'walk', rubricArea: 'walk', summary: walkOk },
    { scene: 'walk', rubricArea: 'walk', summary: { ...walkOk, signalViolations: [{}] } },
  ]);
  assert.equal(twoWalks.areaScores.walk, 0);
  assert.deepEqual(twoWalks.sceneScores.map((s) => s.score), [3, 0]);

  const ori = scoreRun([{ scene: 'walk', rubricArea: null, summary: walkOk }]);
  assert.equal(ori.total, null); // 오리엔테이션은 채점 안 함
  assert.equal(ori.errorFree, false); // 채점된 장면이 없으면 무오류 아님
  const noAdapter = scoreRun([{ scene: 'walk', rubricArea: 'walk', summary: walkOk }, { scene: 'mapApp', rubricArea: 'time', summary: {} }]);
  assert.deepEqual(noAdapter.unscoredScenes, ['mapApp']);
  assert.equal(noAdapter.errorFree, false);
});

test('결과 문구: 잘한 점·다음에 볼 점·마무리', () => {
  const r = scoreRun([
    { scene: 'walk', rubricArea: 'walk', summary: walkOk },
    { scene: 'busStop', rubricArea: 'board', summary: { ...stopOk, wrongBoards: 1 } },
  ]);
  const f = feedbackFor(r);
  assert.equal(f.good, '인도로 안전하게 걸었어요');
  assert.equal(f.next, '버스 앞 번호를 다시 봐요');
  assert.equal(feedbackFor({ areaScores: { walk: 0 }, errors: [], total: 0 }).title, '끝까지 해냈어요');
  assert.equal(feedbackFor({ areaScores: {}, errors: [], total: null, targetId: 'ORI' }).title, '버스 타기, 해냈어요!');
  assert.equal(feedbackFor({ areaScores: { walk: 3 }, errors: [], total: 100, errorFree: true, level: 1 }).title, '실수 없이 해냈어요!');
  // 모두 2점이어도 잘한 점 하나, 자동 멈춤 도움이면 그에 맞는 다음에 볼 점
  const two = scoreRun([{ scene: 'walk', rubricArea: 'walk', summary: { ...walkOk, signalAutoStops: 1 } }]);
  const f2 = feedbackFor(two);
  assert.equal(f2.good, '인도로 안전하게 걸었어요');
  assert.equal(f2.next, '빨간불엔 스스로 멈춰 봐요');
  // 스스로 고친 벨은 잘한 점으로
  const fixed = scoreRun([{ scene: 'busRide', rubricArea: 'alight', summary: { ...rideOk, wrongBells: 1, selfCorrected: 1 } }]);
  assert.equal(feedbackFor(fixed).good, '스스로 고쳐서 좋았어요');
});

test('오픈월드 해금: 통합 Lv.2 이상·가 수준·전체 시퀀스·무오류 누적 3회 + 회사 2곳', () => {
  const pass = (companyId, extra = {}) => ({ targetId: 'INT', level: 2, support: 'ga', companyId, errorFree: true, isFullSequence: true, ...extra });
  assert.equal(unlockProgress([pass('a'), pass('a'), pass('a')], unlockRule).unlocked, false); // 같은 회사만
  const p = unlockProgress([pass('a'), pass('a'), pass('a'), pass('b')], unlockRule);
  assert.equal(p.unlocked, true);
  assert.equal(p.passes, 4);
  // 건너뛴 장면이 있는 판·나 수준·Lv.1·오류 판은 안 셈
  const none = unlockProgress([pass('a', { isFullSequence: false }), pass('b', { support: 'na' }), pass('a', { level: 1 }), pass('b', { errorFree: false })], unlockRule);
  assert.equal(none.passes, 0);
  // 연속 모드: 실패하면 처음부터, 시각 순으로 판단, 한 번 열리면 다시 잠기지 않음
  const consecutive = { ...unlockRule, mode: 'consecutive', distinctCompanies: 1 };
  const t = (at, extra) => pass('a', { at, ...extra });
  assert.equal(unlockProgress([t(1), t(2), t(3, { errorFree: false }), t(4)], consecutive).passes, 1);
  assert.equal(unlockProgress([t(4), t(3, { errorFree: false }), t(2), t(1)], consecutive).passes, 1); // 순서가 섞여 있어도
  const once = unlockProgress([t(1), t(2), t(3), t(4, { errorFree: false })], consecutive);
  assert.equal(once.unlocked, true);
  // 선생님이 제외한 판은 안 셈
  assert.equal(unlockProgress([pass('a'), pass('b', { excluded: true }), pass('a'), pass('b')], unlockRule).passes, 3);
});

test('여러 라운드: 라운드 안은 최저점, 라운드끼리는 평균 — 1라운드 실수 후 교정이 묻히지 않음 (M6 결과 검토)', () => {
  const r = scoreRun([
    { scene: 'busStop', rubricArea: 'board', round: 1, summary: { ...stopOk, wrongBoards: 1 } },
    { scene: 'busStop', rubricArea: 'board', round: 2, summary: stopOk },
    { scene: 'busStop', rubricArea: 'board', round: 3, summary: stopOk },
  ]);
  assert.equal(r.areaScores.board, 2);            // (0+3+3)/3 = 2
  assert.deepEqual(r.roundScores.map((x) => x.errorFree), [false, true, true]);
  assert.equal(r.errorFree, false);               // 판 전체 무오류는 모든 라운드가 무오류일 때만
});

test('여러 라운드: 별 3개는 라운드마다 3점일 때만 (한 번 틀리고 만점으로 보이지 않게, 2026-12-24)', () => {
  const rounds = (...list) => scoreRun(list.map((s, i) => ({ scene: 'busStop', rubricArea: 'board', round: i + 1, summary: { ...stopOk, ...s } }))).areaScores.board;
  assert.equal(rounds({}, {}, {}), 3);
  assert.equal(rounds({ hints: 1 }, {}, {}), 2);  // (2+3+3)/3 = 2.7 → 3이 아니라 2
  assert.equal(rounds({ hints: 1 }, {}), 2);
});

test('버스 안: 저절로 나온 도움도 도움으로 셈 (정류장과 같게), 정답을 반짝여 줬으면 1점', () => {
  assert.equal(sceneScore(fromBusRide(rideOk)), 3);
  assert.equal(sceneScore(fromBusRide({ ...rideOk, autoPrompts: 1 })), 2);
  assert.equal(sceneScore(fromBusRide({ ...rideOk, autoPrompts: 1, revealed: true })), 1);
  assert.equal(scoreRun([{ scene: 'busRide', rubricArea: 'alight', summary: { ...rideOk, autoPrompts: 1 } }]).errorFree, false);
});
