import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { coach, coachOf } from '../../src/data/orientationCoach.js';
import { world } from '../../src/data/index.js';
import { applyCustom } from '../../src/engine/customData.js';
import { buildRun } from '../../src/engine/runBuilder.js';
import { coachNames, lookAlikes, stepCards } from '../../src/engine/coach.js';

// 해봇 대본과 장면의 약속 (2026-12-24): 대본이 가리키는 자리(data-spot)·이벤트를 장면 코드가 진짜로 내놓는지 소스에서 확인
const ROOT = fileURLToPath(new URL('../../', import.meta.url));
const files = (dir) => readdirSync(dir).flatMap((f) => { const p = join(dir, f); return statSync(p).isDirectory() ? files(p) : /\.jsx?$/.test(f) ? [p] : []; });
const source = files(join(ROOT, 'src')).filter((f) => !/orientationCoach|groundCoach/.test(f)).map((f) => readFileSync(f, 'utf8')).join('\n');
const inScenes = (word) => source.includes(`'${word}'`) || source.includes(`"${word}"`);

const steps = Object.entries(coach).flatMap(([scene, list]) => list.map((s) => ({ scene, ...s })));
// 도움 사다리 칸도 같은 규칙으로 검사 (대상·문구 길이)
const rungs = steps.flatMap((s) => (s.ladder ?? []).map((r, i) => ({ ...s, bot: null, pic: null, pics: null, num: null, ...r, levels: r.levels, id: `${s.id}#${i + 1}` })));
const spotOf = (s) => /^\[data-spot="([^"]+)"\]$/.exec(s.target ?? '')?.[1];

test('처음 배우기: 장면 4개, 장면마다 3~8단계, id 중복 없음', () => {
  assert.deepEqual(Object.keys(coach), ['leaveHome', 'walk', 'busStop', 'busRide']);
  for (const [sc, list] of Object.entries(coach)) assert.ok(list.length >= 3 && list.length <= 8, `${sc} ${list.length}`);
  const ids = steps.map((s) => s.id);
  assert.equal(new Set(ids).size, ids.length);
});

test('코치 단계는 장면이 가진 대상·이벤트만 가리킨다', () => {
  for (const s of [...steps, ...rungs]) {
    if (s.target) {
      const name = spotOf(s);
      assert.ok(name, `${s.id}: 대상 ${s.target}`);
      if (name.startsWith('pick-')) assert.ok(s.cards?.some((c) => `pick-${c.id}` === name), `${s.id}: 해봇 카드에 없는 ${name}`);
      else assert.ok(inScenes(name), `${s.id}: 장면에 없는 자리 ${name}`);
    }
    for (const ev of [s.advance?.event, s.when, ...(s.escalateOn ?? [])].filter(Boolean)) assert.ok(inScenes(ev), `${s.id}: 장면이 알리지 않는 이벤트 ${ev}`);
    assert.ok(s.advance?.tap || s.advance?.event, `${s.id}: 다음으로 넘어가는 조건 없음`);
  }
});

test('문구는 짧은 해요체 (40자 이하, 유아 말투 없음) — 말이 없는 단계는 학생이 스스로 해 보는 단계', () => {
  for (const s of [...steps, ...rungs]) {
    for (const msg of [s.message, ...Object.values(s.levels ?? {})].filter((x) => x != null)) {
      assert.ok(typeof msg === 'string' && msg.length > 0 && msg.length <= 40, `${s.id}: ${msg}`);
      assert.ok(/요[.!?]?$/.test(msg) || /삑!$/.test(msg), `${s.id}: 해요체 ${msg}`);
      assert.ok(!/[~♡]|해볼까용|했쪄/.test(msg), `${s.id}: ${msg}`);
    }
  }
  for (const r of rungs) assert.ok(r.message, `${r.id}: 도움 칸에는 말이 있어야 함`);
});

test('글을 못 읽어도 알 수 있게: 해봇이 말할 때는 그림이 함께 나오고, 그림 파일이 모두 있다', () => {
  for (const s of [...steps, ...rungs]) {
    const pics = [...(s.pics ?? []), ...(s.pic ? [s.pic] : []), ...(s.cards ?? []).map((c) => c.img).filter(Boolean)];
    if (s.bot && !s.hi) assert.ok(pics.length || s.num, `${s.id}: 말풍선 그림 없음`);
    for (const p of pics) assert.ok(existsSync(join(ROOT, 'public/images/cards', `${p}.webp`)), `${s.id}: ${p}.webp 없음`);
  }
});

test('도움은 한 칸씩: 학생이 할 일이 있는 단계에는 사다리가 있고 마지막 칸에서만 손이 답을 가리킨다', () => {
  for (const s of steps) {
    if (s.show) continue; // 보여 주기만 하는 단계
    assert.ok(s.ladder?.length, `${s.id}: 사다리 없음`);
    const last = s.ladder.at(-1);
    assert.ok(last.point && (last.target ?? s.target), `${s.id}: 마지막 칸이 가리키는 곳 없음`);
    for (const r of s.ladder.slice(0, -1)) assert.ok(!r.point, `${s.id}: 마지막 전에 답을 가리킴`);
    if (s.escalateOn) assert.ok(!s.demo && !s.glow, `${s.id}: 고르는 단계는 처음부터 답을 보여 주지 않음`);
  }
});

test('맞는 카드는 하나, 모든 수준에서 둘 이상 고를 수 있다', () => {
  for (const s of steps.filter((x) => x.cards)) {
    assert.equal(s.cards.filter((c) => c.ok).length, 1, s.id);
    assert.ok(s.cards.filter((c) => !c.min).length >= 2, s.id);
  }
});

test('해봇이 말하는 버스 번호와 내릴 곳은 진짜 판과 같다 — 선생님이 이름을 바꿔도', () => {
  const student = { level: 'na', routine: [] };
  const play = (w) => { const run = buildRun(w, { stageId: 'ORI', student, seed: 1 }); return { run, script: coachOf(coachNames(w, run)) }; };
  assert.equal(play(world).script, coach); // 안 바꿨으면 적어 둔 대본 그대로 (준비된 목소리로 나옴)
  const mine = applyCustom(world, { routes: { r200: { number: '79' }, r510: { number: '165' } }, stops: { 'central-market-a': { name: '객사' }, 'central-market-b': { name: '객사' } } });
  const { run, script } = play(mine);
  const all = JSON.stringify(script);
  assert.equal(run.plan.busNumber, '79');
  assert.ok(!/200|중앙시장/.test(all), all.match(/.{0,20}(200|중앙시장).{0,10}/)?.[0]);
  const ask = script.busStop.find((s) => s.id === 'stop-1');
  assert.equal(ask.message, '내 버스는 79번이에요. 79를 찾아요!');
  assert.deepEqual(stepCards(ask, 'ga').map((c) => c.id), ['165', '79', '89', '70']);
  assert.equal(ask.cards.find((c) => c.ok).num, '79');
  assert.ok(script.busRide.some((s) => s.message === '객사에서 내려요. 벨은 이렇게 눌러요.'));
  assert.equal(script.walk, coach.walk);
});

test('헷갈리는 번호 카드: 내 번호와도, 서로도 겹치지 않는다', () => {
  assert.deepEqual(lookAlikes('200', ['510']), ['300', '201']);
  for (const num of ['1', '9', '10', '99', '79-1', '마을7', '1000', '가나']) {
    const list = lookAlikes(num, ['510']);
    assert.equal(new Set([num, '510', ...list]).size, 4, num);
    assert.ok(list.every((x) => !/^0/.test(x)), num);
  }
});

test('버튼(보내기·타기·하차벨·카드)을 가리키는 단계는 누름 확인이 아니라 장면 이벤트로 넘어간다 (막이 버튼을 가리지 않게)', () => {
  const controls = ['btn-pass', 'btn-board', 'btn-alight', 'bell', 'card', 'door-card', 'home-card', 'home-door', 'walk-next', 'cross-wait', 'cross-go', 'place-seat', 'ride-sit'];
  for (const s of [...steps, ...rungs]) if (controls.includes(spotOf(s))) assert.ok(s.advance?.event, `${s.id}`);
});
