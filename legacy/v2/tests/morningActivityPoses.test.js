import test from 'node:test';
import assert from 'node:assert/strict';

import { studentVisualRegistry } from '../src/data/imageAssets.js';
import { morningSceneFrames } from '../src/data/sceneSequences.js';

test('morning activities use dedicated action poses', () => {
  assert.deepEqual(
    [
      morningSceneFrames.shower.studentVisual.pose,
      morningSceneFrames.breakfast.studentVisual.pose,
      morningSceneFrames.brushTeeth.studentVisual.pose,
    ],
    ['shampoo', 'eating', 'brushing'],
  );
});

test('every student has the three morning action assets', () => {
  for (const [studentId, visuals] of Object.entries(studentVisualRegistry)) {
    assert.match(visuals.eating, new RegExp(`${studentId}-eating-v4\\.png$`));
    assert.match(visuals.brushing, new RegExp(`${studentId}-brushing-v4\\.png$`));
    assert.match(visuals.shampoo, new RegExp(`${studentId}-shampoo-v4\\.png$`));
  }
});
