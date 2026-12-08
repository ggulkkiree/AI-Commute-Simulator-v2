import { test } from 'node:test';
import assert from 'node:assert/strict';
import { briefOf, briefStrip, SCENE_BRIEF_NAME } from '../../src/data/briefing.js';
import { IMPLEMENTED_SCENES } from '../../src/data/practice.js';

test('구현된 장면마다 안내 카드(이름·할 일 2~3개·그림)가 있다', () => {
  for (const scene of IMPLEMENTED_SCENES.filter((s) => s !== 'result')) {
    const b = briefOf({ scene, params: {} }, {});
    assert.ok(SCENE_BRIEF_NAME[scene], scene);
    assert.ok(b.name && b.icon && b.bg, scene);
    assert.ok(b.todo.length >= 2 && b.todo.length <= 3, scene);
  }
});

test('판에 맞는 내용: 버스 번호·내릴 곳·회사 이름', () => {
  const ctx = { plan: { busNumber: '201', startTime: 540 }, company: { name: '한빛 베이커리', job: '빵 포장' }, alightStop: { name: '시장 앞' }, boardStop: { name: '한빛고' } };
  assert.match(briefOf({ scene: 'busStop' }, ctx).todo[0], /201번/);
  assert.match(briefOf({ scene: 'busRide' }, ctx).todo[0], /시장 앞/);
  assert.match(briefOf({ scene: 'walk', params: { from: 'alight' } }, ctx).todo[0], /한빛 베이커리/);
  assert.match(briefOf({ scene: 'walk', params: { from: 'home' } }, ctx).todo[0], /한빛고/);
});

test('회사 연락 안내는 늦는 이유·시간을 미리 말하지 않는다 (가 수준 결정과 같게)', () => {
  const text = briefOf({ scene: 'contact' }, { person: { name: '김 팀장님' } }).todo.join(' ');
  assert.doesNotMatch(text, /\d+분|지연|늦잠|만원/);
});

test('진행 띠: 지금 라운드 장면만, 지난 것은 done', () => {
  const scenes = [{ scene: 'walk', round: 1 }, { scene: 'busStop', round: 1 }, { scene: 'walk', round: 2 }, { scene: 'busStop', round: 2 }];
  assert.deepEqual(briefStrip(scenes, 1).map((x) => x.state), ['done', 'now']);
  assert.equal(briefStrip(scenes, 2).length, 2);
});
