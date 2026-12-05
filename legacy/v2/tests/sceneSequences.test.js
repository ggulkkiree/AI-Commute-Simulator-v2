import test from 'node:test';
import assert from 'node:assert/strict';

import { studentVisualRegistry } from '../src/data/imageAssets.js';
import {
  morningSceneFrames,
  sleepSequence,
} from '../src/data/sceneSequences.js';

test('밤·새벽·아침은 같은 침실과 잠든 학생을 계속 보여 준다', () => {
  assert.deepEqual(
    sleepSequence.map((frame) => frame.sceneType),
    ['sleep-night', 'sleep-dawn', 'sleep-morning'],
  );
  assert.ok(sleepSequence.every((frame) => frame.image));
  assert.ok(
    sleepSequence.every((frame) => frame.studentVisual?.pose === 'sleeping'),
  );
  assert.ok(sleepSequence.every((frame) => !frame.backgroundClass));
});

test('모든 학생은 전용 수면 포즈를 제공한다', () => {
  for (const [studentId, visuals] of Object.entries(studentVisualRegistry)) {
    assert.match(
      visuals.sleeping,
      new RegExp(`${studentId}-sleeping-v3\\.png$`),
    );
  }
});

test('아침 활동은 서로 다른 장소와 행동 장면을 사용한다', () => {
  const frames = Object.values(morningSceneFrames);
  assert.equal(new Set(frames.map((frame) => frame.image)).size, frames.length);
  assert.equal(
    new Set(frames.map((frame) => frame.sceneType)).size,
    frames.length,
  );
  assert.deepEqual(
    frames.map((frame) => frame.timeLabel),
    ['+10분', '+10분', '+5분', '+5분'],
  );
});
