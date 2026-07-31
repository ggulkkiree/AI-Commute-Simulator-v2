import test from 'node:test';
import assert from 'node:assert/strict';

import {
  bonHighleeScenario,
  calculateCommutePlan,
  getBusJourneyMinutes,
  getBusSegmentMinutes,
} from '../src/data/scenarios/bonHighlee.js';
import { SUPPORT_PROFILES } from '../src/data/supportProfiles.js';
import { createBusCorrectionSequence } from '../src/data/sceneSequences.js';

test('세 수준에서 버스 자동 진행 간격은 동일한 10초다', () => {
  const interval = bonHighleeScenario.commute.busStopIntervalSeconds;
  assert.equal(interval, 10);
  Object.values(SUPPORT_PROFILES).forEach((profile) => {
    assert.equal(profile.busStopIntervalSeconds ?? interval, 10);
  });
});

test('버스 이동 25분과 교육 대기 10분을 분리한다', () => {
  const plan = calculateCommutePlan({ arrivalTime: '10:00', weather: '맑음' });
  assert.equal(
    getBusSegmentMinutes('home-front', 'market') +
      getBusSegmentMinutes('market', 'bon-highlee-front'),
    25,
  );
  assert.equal(plan.baseTravelMinutes, 45);
  assert.equal(plan.learningWaitMinutes, 10);
  assert.equal(plan.scenarioTravelMinutes, 55);
});

test('이른 하차 뒤 목표 정류장까지 남은 기본 이동 시간을 보존한다', () => {
  assert.equal(getBusJourneyMinutes('home-front', 'bon-highlee-front'), 25);
  assert.equal(getBusJourneyMinutes('market', 'bon-highlee-front'), 15);
  assert.equal(getBusJourneyMinutes('bon-highlee-front', 'market'), 0);
});

test('잘못 하차와 목표 통과의 회복 시간을 구분한다', () => {
  const durations = bonHighleeScenario.commute.durations;
  assert.equal(durations.earlyAlightRecovery, 10);
  assert.equal(durations.missedTargetRecovery, 20);
  assert.notEqual(durations.earlyAlightRecovery, durations.missedTargetRecovery);
});

test('두 하차 오류 모두 3단계 교정 컷신을 제공한다', () => {
  const early = createBusCorrectionSequence('earlyAlight', '중앙시장');
  const missed = createBusCorrectionSequence('missedStop', '본앤하이리 앞');

  assert.equal(early.length, 3);
  assert.equal(missed.length, 3);
  assert.match(early[0].title, /중앙시장/);
  assert.match(early[2].description, /하차벨/);
  assert.match(missed[0].title, /지나쳤/);
  assert.match(missed[2].description, /올바르게/);
});
