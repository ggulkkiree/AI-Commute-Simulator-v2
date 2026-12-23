import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { initContact, INCIDENT_LATE, lateWhy } from '../../src/engine/contact.js';

// 연락하기: 휴대폰에 보이는 까닭 그림과 골라야 하는 까닭 그림이 같아야 글을 못 읽어도 맞게 고를 수 있음
const source = readFileSync(new URL('../../src/scenes/home/ContactScene.jsx', import.meta.url), 'utf8');
const line = source.split('\n').find((x) => x.startsWith('const WHY = '));
const WHY = [...line.matchAll(/\[\/([^/]+)\/, '([^']+)'/g)].map(([, re, name]) => [new RegExp(re), name]);
const pictureOf = (text) => WHY.find(([re]) => re.test(text))?.[1];

test('늦은 까닭 11가지: 휴대폰의 그림 = 정답 카드의 그림, 까닭마다 다른 그림', () => {
  assert.ok(WHY.length >= 11, `그림 ${WHY.length}가지`);
  const stop = { wrongBoards: 0, missedTarget: 0 };
  const reasons = [...new Set([
    ...Object.values(INCIDENT_LATE).map((x) => x.reason),
    lateWhy([], { ...stop, wrongBoards: 1 }).reason, lateWhy([], { ...stop, missedTarget: 1 }).reason, lateWhy([], stop, 9).reason,
  ])];
  assert.equal(reasons.length, 11);
  for (const reason of reasons) {
    const s = initContact({ company: '햇살 베이커리', person: '김 팀장', reason, lateMinutes: 10, level: '나', seed: 1 });
    const label = s.choices.reason.find((c) => c.id === s.answer.reason).label;
    assert.ok(pictureOf(reason), `'${reason}'에 맞는 그림이 없음`);
    assert.equal(pictureOf(reason), pictureOf(label), `${reason} / ${label}`);
  }
  assert.equal(new Set(reasons.map(pictureOf)).size, reasons.length, '까닭마다 다른 그림');
});