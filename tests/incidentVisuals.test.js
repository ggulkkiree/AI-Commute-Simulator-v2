import test from 'node:test';
import assert from 'node:assert/strict';

import {
  incidentVisuals,
  resolveIncidentVisual,
} from '../src/data/incidentVisuals.js';

const EXPECTED_INCIDENTS = [
  'wrongBus',
  'missedBus',
  'earlyAlight',
  'missedStop',
  'wrongDestination',
  'wrongDirection',
  'late',
  'bagSupplement',
  'success',
  'needsPractice',
];

test('모든 대표 사건이 공통 시각 레지스트리 필드를 제공한다', () => {
  EXPECTED_INCIDENTS.forEach((incidentId) => {
    const visual = incidentVisuals[incidentId];
    assert.ok(visual, `${incidentId} 시각 정의가 없습니다.`);
    assert.match(visual.sceneAsset, /^\/images\//);
    assert.equal(visual.studentFrames.length, 3);
    assert.equal(visual.beats.length, 3);
    assert.ok(
      visual.foregroundLayers.length > 0,
      `${incidentId} 전경 오브젝트가 없습니다.`,
    );
    assert.ok(visual.spotlightRegion);
    assert.ok(visual.icon);
    assert.ok(visual.title);
    assert.ok(visual.tts);
    assert.ok(visual.rewardEffect);
  });
});

test('교정 사건은 실수→교정→도착 순서를 유지한다', () => {
  Object.entries(incidentVisuals).forEach(([incidentId, visual]) => {
    assert.deepEqual(
      visual.beats.map((beat) => beat.id),
      ['mistake', 'correction', 'arrival'],
      `${incidentId}의 장면 순서가 다릅니다.`,
    );
  });
});

test('미완료 결과는 다른 사건보다 needsPractice 장면을 우선한다', () => {
  const visual = resolveIncidentVisual('needsPractice', 'wrongBus');
  assert.equal(visual.title, incidentVisuals.needsPractice.title);
});
