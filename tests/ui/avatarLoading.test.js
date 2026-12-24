import test from 'node:test';
import assert from 'node:assert/strict';
import { avatarUrl } from '../../src/ui/avatarArt.js';
import { setPaint } from '../../src/ui/avatarPaint.js';
import { AVATAR_PRESETS } from '../../src/engine/avatar.js';

const open = (pose) => decodeURIComponent(avatarUrl(AVATAR_PRESETS[0], pose));

test('그림을 읽는 동안에는 빈 자리, 끝내 못 읽으면 예전 그림', () => {
  for (const pose of ['portrait', 'work', 'side1']) {
    assert.doesNotMatch(open(pose), /<path|<image/, `${pose}: 다른 사람처럼 보이는 옛 그림이 잠깐 나오면 안 됨`);
    assert.match(open(pose), /width="\d+" height="\d+"/, `${pose}: 자리 크기는 그대로`);
  }
  setPaint({});
  assert.match(open('work'), /<path/, '못 읽었으면 예전 그림이라도 보여 줌');
});