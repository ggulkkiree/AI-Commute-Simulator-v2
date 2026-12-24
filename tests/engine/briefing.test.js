import { test } from 'node:test';
import assert from 'node:assert/strict';
import { briefOf, briefStrip, PRACTICE_LEARN, PRACTICE_TITLE, SCENE_BRIEF_NAME } from '../../src/data/briefing.js';
import { environments, IMPLEMENTED_SCENES, integration, orientation } from '../../src/data/practice.js';

test('연습 홈은 연습 이름이 아니라 오늘 배울 것을 말한다 (선생님 QA 2026-12-24)', () => {
  for (const t of [orientation, ...environments, integration]) {
    const say = PRACTICE_LEARN[t.id];
    assert.ok(/^오늘은 .*요\.$/.test(say) && say.length <= 28, `${t.id}: ${say}`);
    assert.ok(!say.includes(t.name) && !/연습/.test(say), `${t.id}: ${say}`);
  }
  assert.equal(PRACTICE_TITLE.ORI, '버스 타는 법');
});

test('구현된 장면마다 안내 카드(이름·할 일 1~3개·그림 — 걷기는 목표 하나만(3자 검토 2026-12-10))가 있다', () => {
  for (const scene of IMPLEMENTED_SCENES.filter((s) => s !== 'result')) {
    const b = briefOf({ scene, params: {} }, {});
    assert.ok(SCENE_BRIEF_NAME[scene], scene);
    assert.ok(b.name && b.icon && (b.bg || b.mapPreview), scene); // 걷기는 그림 대신 진짜 지도
    assert.ok(b.todo.length >= (scene === 'walk' ? 1 : 2) && b.todo.length <= 3, scene);
  }
});

test('안내 카드마다 "무슨 연습인지" 한 문장과 "이렇게 해요(손으로 어떻게)" 한 줄이 있다 (선생님 QA 2026-12-09)', () => {
  for (const scene of IMPLEMENTED_SCENES.filter((s) => s !== 'result')) {
    for (const params of [{}, { home: true }, { from: 'alight' }]) {
      const b = briefOf({ scene, params }, {});
      assert.match(b.lead, /연습을 해요\.$/, scene);
      assert.ok(b.how && b.how.length <= 40, `${scene}: ${b.how}`);
    }
  }
});

test('판에 맞는 내용: 버스 번호·내릴 곳·회사 이름', () => {
  const ctx = { plan: { busNumber: '201', startTime: 540 }, company: { name: '한빛 베이커리', job: '빵 포장' }, alightStop: { name: '시장 앞' }, boardStop: { name: '한빛고' } };
  const all = (step) => { const b = briefOf(step, ctx); return [b.lead, ...b.todo].join(' '); };
  assert.match(all({ scene: 'busStop' }), /201번/);
  assert.match(all({ scene: 'busRide' }), /시장 앞/);
  assert.match(all({ scene: 'walk', params: { from: 'alight' } }), /한빛 베이커리/);
  assert.match(all({ scene: 'walk', params: { from: 'home' } }), /한빛고/);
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
