import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { world, validateWorld } from '../../src/data/index.js';
import {
  normalizeCustom,
  applyCustom,
  validateCustom,
  diffCount,
  pairBaseOf,
} from '../../src/engine/customData.js';

const byId = (col, id) => (Array.isArray(col) ? col.find((x) => x.id === id) : col[id]);

function clonePlain(value) {
  if (Array.isArray(value)) return value.map(clonePlain);
  if (value !== null && typeof value === 'object') {
    const out = {};
    for (const [k, v] of Object.entries(value)) out[k] = clonePlain(v);
    return out;
  }
  return value;
}

function deepFreeze(value, seen = new WeakSet()) {
  if (value === null || typeof value !== 'object' || seen.has(value)) return value;
  seen.add(value);
  Object.freeze(value);
  for (const v of Object.values(value)) deepFreeze(v, seen);
  return value;
}

describe('normalizeCustom', () => {
  test('빈 입력이나 잘못된 입력은 기본 모양을 반환한다', () => {
    const expected = { version: 1, stops: {}, routes: {}, companies: {}, people: {}, levels: [] };
    assert.deepEqual(normalizeCustom(undefined), expected);
    assert.deepEqual(normalizeCustom(null), expected);
    assert.deepEqual(normalizeCustom('invalid'), expected);
    assert.deepEqual(normalizeCustom([]), expected);
    assert.deepEqual(
      normalizeCustom({
        stops: { 'home-front-a': 'not-obj', 'home-front-b': { name: '   ' } },
        routes: null,
        companies: { 'sunshine-bakery': {} },
        people: [],
        levels: 'bad',
      }),
      expected,
    );
  });

  test('문자열 공백을 제거하고 이름류 최대 길이를 자른다', () => {
    const norm = normalizeCustom({
      stops: {
        'home-front-a': {
          name: '  가나다라마바사아자차카타파하  ', // 14자 -> 12자
          toward: '  일이삼사오육칠팔구십일이삼사오육칠팔  ', // 18자 -> 16자
        },
      },
      companies: {
        'sunshine-bakery': {
          name: '일이삼사오육칠팔구십일이삼사오육', // 16자 -> 14자
          job: '가나다라마바사아자차카타파하가나다라마바사아', // 22자 -> 20자
        },
      },
      people: {
        'bakery-manager': { name: '김철수팀장님입니다요하하' }, // 12자 -> 10자
      },
      levels: [
        {
          targetId: 'E4',
          baseLevel: 1,
          title: '일이삼사오육칠팔구십일이삼사오육칠팔', // 18자 -> 16자
          easy: '가나다라마바사아자차카타파하가나다라마바사아', // 22자 -> 20자
        },
      ],
    });

    assert.equal(norm.stops['home-front-a'].name.length, 12);
    assert.equal(norm.stops['home-front-a'].toward.length, 16);
    assert.equal(norm.companies['sunshine-bakery'].name.length, 14);
    assert.equal(norm.companies['sunshine-bakery'].job.length, 20);
    assert.equal(norm.people['bakery-manager'].name.length, 10);
    assert.equal(norm.levels[0].title.length, 16);
    assert.equal(norm.levels[0].easy.length, 20);
  });

  test('잘못된 arsId·버스 번호·시간은 버리고 startTimes는 중복 제거·정렬·최대 4개로 정리한다', () => {
    const norm = normalizeCustom({
      stops: {
        'home-front-a': { arsId: '1234', name: '새정류장' },
        'home-front-b': { arsId: '12345' },
        'pharmacy-a': { arsId: 'abcde' },
      },
      routes: {
        r200: { number: '마을06' },
        r510: { number: '1234567' }, // 7자 초과
        r202: { number: '200 번' }, // 공백 포함
      },
      companies: {
        'sunshine-bakery': {
          startTimes: ['12:59', '09:00', '09:00', '04:59', '13:00', '05:00', '08:30', '10:15'],
        },
        'blue-library': {
          startTimes: ['04:00', '13:30', '9:00'],
        },
      },
    });

    assert.deepEqual(norm.stops, {
      'home-front-a': { name: '새정류장' },
      'home-front-b': { arsId: '12345' },
    });
    assert.deepEqual(norm.routes, { r200: { number: '마을06' } });
    assert.deepEqual(norm.companies, {
      'sunshine-bakery': { startTimes: ['05:00', '08:30', '09:00', '10:15'] },
    });
  });

  test('ORI·INT·잘못된 baseLevel·빈 title 레벨을 거부하고 최대 12개까지만 남긴다', () => {
    const rawLevels = [
      { targetId: 'ORI', baseLevel: 1, title: '오리엔테이션' },
      { targetId: 'INT', baseLevel: 1, title: '통합' },
      { targetId: 'E4', baseLevel: 4, title: '범위초과' },
      { targetId: 'E4', baseLevel: 1, title: '   ' },
      ...Array.from({ length: 15 }, (_, i) => ({
        targetId: 'E4',
        baseLevel: 1,
        title: `연습 ${i + 1}`,
        incidentPool: i === 0 ? null : ['bus-delay'],
        busCount: i === 0 ? 5 : 99,
      })),
    ];

    const norm = normalizeCustom({ levels: rawLevels });
    assert.equal(norm.levels.length, 12);
    assert.equal(norm.levels[0].title, '연습 1');
    assert.equal(norm.levels[0].incidentPool, null);
    assert.equal(norm.levels[0].busCount, 5);
    assert.equal(norm.levels[1].busCount, undefined);
    assert.equal(norm.levels[11].title, '연습 12');
  });
});

describe('applyCustom', () => {
  test('깊은 동결된 원본 world를 변경하지 않고 customApplied: true를 반환한다', () => {
    const frozenWorld = deepFreeze(clonePlain(world));
    const next = applyCustom(frozenWorld, {
      stops: { 'central-market-a': { name: '시장역' }, 'central-market-b': { name: '시장역' } },
      routes: { r200: { number: '305' } },
      companies: { 'sunshine-bakery': { name: '행복 제과점' } },
      people: { 'bakery-manager': { name: '박 팀장님' } },
      levels: [{ targetId: 'E4', baseLevel: 1, title: '비 오는 날', weather: ['rain'], busCount: 4 }],
    });

    assert.equal(next.customApplied, true);
    assert.notEqual(next, frozenWorld);
    assert.equal(byId(frozenWorld.routes, 'r200').number, '200');
  });

  test('정류장 이름을 바꾸면 다른 정류장의 toward가 따라 바뀌고 개별 toward 덮어쓰기가 우선한다', () => {
    const next = applyCustom(world, {
      stops: {
        'central-market-a': { name: '시장역' },
        'central-market-b': { name: '시장역' },
        'city-hall-terminal': { name: '햇살구청' },
        'home-front-b': { toward: '구청 정문 방면' },
      },
    });

    assert.equal(byId(next.stops, 'home-front-a').toward, '시장역 방면');
    assert.equal(byId(next.stops, 'home-front-b').toward, '구청 정문 방면');
  });

  test('종점 이름을 바꾸면 노선 행선판(headsign)이 새 이름으로 재계산된다', () => {
    const next = applyCustom(world, {
      stops: {
        'village-terminal': { name: '별내종점' },
        'city-hall-terminal': { name: '햇살구청' },
      },
    });

    const r200 = byId(next.routes, 'r200');
    assert.equal(r200.directions.outbound.headsign, '별내종점');
    assert.equal(r200.directions.inbound.headsign, '햇살구청');
  });

  test('버스 번호를 바꾸면 announce가 "${number}번"으로 바뀐다', () => {
    const next = applyCustom(world, {
      routes: { r200: { number: '777' } },
    });

    const r200 = byId(next.routes, 'r200');
    assert.equal(r200.number, '777');
    assert.equal(r200.announce, '777번');
  });

  test('회사 정보와 담당자 이름을 덮어쓴다', () => {
    const next = applyCustom(world, {
      companies: {
        'sunshine-bakery': {
          name: '우리동네 빵집',
          job: '빵 포장 보조',
          startTimes: ['09:30', '08:30'],
        },
      },
      people: {
        'bakery-manager': { name: '이 점장님' },
      },
    });

    const company = byId(next.companies, 'sunshine-bakery');
    assert.equal(company.name, '우리동네 빵집');
    assert.equal(company.job, '빵 포장 보조');
    assert.deepEqual(company.startTimes, ['08:30', '09:30']);
    assert.equal(byId(next.people, 'bakery-manager').name, '이 점장님');
  });

  test('레벨 추가 시 E4-L4·L5가 생성되고 custom·busCount가 반영되며 원본 E4-L1 random은 변하지 않는다', () => {
    const origE4 = world.practice.environments.find((e) => e.id === 'E4');
    const origRandomSnapshot = clonePlain(origE4.levels[1].random);

    const next = applyCustom(world, {
      levels: [
        {
          targetId: 'E4',
          baseLevel: 1,
          title: '버스 4대 찾기',
          weather: ['rain'],
          busCount: 4,
          incidentPool: null,
        },
        {
          targetId: 'E4',
          baseLevel: 2,
          title: '눈 오는 날',
          easy: '눈이 와도 타요',
          weather: ['snow'],
        },
      ],
    });

    const stage4 = next.stages.find((s) => s.id === 'E4-L4');
    const stage5 = next.stages.find((s) => s.id === 'E4-L5');
    assert.ok(stage4);
    assert.ok(stage5);
    assert.equal(stage4.custom, true);
    assert.equal(stage4.easy, '버스 4대 찾기'); // easy가 없으면 제목을 학생 홈에 보여 줌
    assert.match(stage4.title, /버스 4대 찾기/);
    assert.deepEqual(stage4.random.weather, ['rain']);
    assert.equal('incidentPool' in stage4.random, false);
    const busStopStep = stage4.sequence.find((step) => step.scene === 'busStop');
    assert.equal(busStopStep.params.busCount, 4);
    assert.equal(stage5.easy, '눈이 와도 타요');

    // 원본 E4-L1의 random과 sequence는 전혀 변하지 않음
    assert.deepEqual(origE4.levels[1].random, origRandomSnapshot);
    const origBusStop = origE4.levels[1].sequence.find((step) => step.scene === 'busStop');
    assert.notEqual(origBusStop.params.busCount, 4);
  });

  test('커스텀 레벨에 사건(incidents > 0)을 넣으면 contactRule "whenLate"가 자동으로 설정된다', () => {
    const next = applyCustom(world, {
      levels: [
        {
          targetId: 'E4',
          baseLevel: 1,
          title: '지연 연습',
          incidents: 1,
          incidentPool: ['bus-delay'],
        },
      ],
    });

    const stage = next.stages.find((s) => s.id === 'E4-L4');
    assert.ok(stage);
    assert.equal(stage.random.incidents, 1);
    assert.deepEqual(stage.random.incidentPool, ['bus-delay']);
    assert.equal(stage.contactRule, 'whenLate');
  });
});

describe('validateCustom', () => {
  test('빈 custom과 정상 복합 custom은 ok이며 applyCustom 결과가 validateWorld를 통과한다', () => {
    const emptyRes = validateCustom(world, {});
    assert.equal(emptyRes.ok, true);
    assert.deepEqual(emptyRes.errors, []);

    const validCustom = {
      stops: {
        'central-market-a': { name: '시장역' },
        'central-market-b': { name: '시장역' },
        'village-terminal': { name: '별내종점' },
      },
      routes: { r200: { number: '888' } },
      companies: { 'sunshine-bakery': { name: '햇살 공방', startTimes: ['09:00', '10:00'] } },
      people: { 'bakery-manager': { name: '최 팀장님' } },
      levels: [
        {
          targetId: 'E4',
          baseLevel: 1,
          title: '실전 연습',
          companyId: 'random',
          weather: ['sunny', 'rain'],
          incidents: 1,
          incidentPool: ['bus-delay'],
          busCount: 4,
        },
      ],
    };

    const nextWorld = applyCustom(world, validCustom);
    assert.deepEqual(validateWorld(nextWorld), []);

    const res = validateCustom(world, validCustom);
    assert.equal(res.ok, true);
    assert.deepEqual(res.errors, []);
  });

  test('서로 다른 노선이 같은 버스 번호를 쓰면 오류를 반환한다', () => {
    const num200 = byId(world.routes, 'r200').number;
    const res = validateCustom(world, {
      routes: { r510: { number: num200 } },
    });

    assert.equal(res.ok, false);
    assert.ok(res.errors.some((e) => e.includes(num200)));
  });

  test('짝 정류장끼리 같은 이름은 허용하고, 짝이 아닌 정류장 이름이 겹치면 오류를 반환한다', () => {
    const pairOk = validateCustom(world, {
      stops: {
        'central-market-a': { name: '새시장' },
        'central-market-b': { name: '새시장' },
      },
    });
    assert.equal(pairOk.ok, true);

    const marketName = byId(world.stops, 'central-market-a').name;
    const dupRes = validateCustom(world, {
      stops: {
        'home-front-a': { name: marketName },
      },
    });
    assert.equal(dupRes.ok, false);
    assert.ok(dupRes.errors.some((e) => e.includes(marketName) && e.includes('겹쳐요')));
  });

  test('arsId가 다른 정류장과 중복되면 오류를 반환한다', () => {
    const existingArs = byId(world.stops, 'home-front-a').arsId;
    const res = validateCustom(world, {
      stops: {
        'home-front-b': { arsId: existingArs },
      },
    });

    assert.equal(res.ok, false);
    assert.ok(res.errors.length > 0);
  });

  test('레벨에 없는 날씨·사건·회사 id가 들어가면 오류를 반환한다', () => {
    const res = validateCustom(world, {
      levels: [
        {
          targetId: 'E4',
          baseLevel: 1,
          title: '잘못된 설정',
          companyId: 'no-such-company',
          weather: ['typhoon'],
          incidents: 1,
          incidentPool: ['alien-attack'],
        },
      ],
    });

    assert.equal(res.ok, false);
    assert.ok(res.errors.some((e) => e.includes('typhoon')));
    assert.ok(res.errors.some((e) => e.includes('alien-attack')));
    assert.ok(res.errors.some((e) => e.includes('no-such-company')));
  });
});

describe('diffCount & pairBaseOf', () => {
  test('diffCount는 정규화된 변경 항목 수(4개 맵 키 수 + levels 길이)를 반환한다', () => {
    assert.equal(diffCount(null), 0);
    assert.equal(diffCount({ stops: { 'home-front-a': { name: '   ' } } }), 0);
    assert.equal(
      diffCount({
        stops: { 'home-front-a': { name: '새집앞' }, 'home-front-b': { name: '새집앞' } },
        routes: { r200: { number: '300' } },
        companies: { 'sunshine-bakery': { job: '보조' } },
        people: { 'bakery-manager': { name: '박 팀장님' } },
        levels: [{ targetId: 'E4', baseLevel: 1, title: '추가1' }],
      }),
      6,
    );
  });

  test('pairBaseOf는 끝의 -a/-b만 떼고 나머지는 그대로 반환한다', () => {
    assert.equal(pairBaseOf('home-front-a'), 'home-front');
    assert.equal(pairBaseOf('home-front-b'), 'home-front');
    assert.equal(pairBaseOf('city-hall-terminal'), 'city-hall-terminal');
    assert.equal(pairBaseOf('central-market'), 'central-market');
  });
});

test('Claude 검토: 추가 레벨의 난이도(order)는 바탕 그대로, 사건 종류를 안 고르면 4로 올려 기본 사건이 뽑히게 · buildRun이 돌아감', async () => {
  const { buildRun } = await import('../../src/engine/runBuilder.js');
  const { createDefaultState } = await import('../../src/engine/records.js');
  const w = applyCustom(world, { levels: [
    { targetId: 'E4', baseLevel: 1, title: '그대로' },
    { targetId: 'E4', baseLevel: 1, title: '사건 아무거나', incidents: 1 },
    { targetId: 'E4', baseLevel: 1, title: '지연만', incidents: 1, incidentPool: ['bus-delay'] },
  ] });
  const st = (id) => w.stages.find((s) => s.id === id);
  assert.equal(st('E4-L4').order, st('E4-L1').order);
  assert.equal(st('E4-L5').order, 4);
  assert.equal(st('E4-L6').order, st('E4-L1').order);
  const student = createDefaultState().students[0];
  for (const id of ['E4-L4', 'E4-L5', 'E4-L6']) {
    const r = buildRun(w, { stageId: id, student, seed: `c-${id}` });
    assert.ok(r.busQueue.some((b) => b.target), id);
  }
  assert.equal(buildRun(w, { stageId: 'E4-L5', student, seed: 'x' }).incidents.length, 1);
  assert.deepEqual(buildRun(w, { stageId: 'E4-L6', student, seed: 'x' }).incidents, ['bus-delay']);
});

import { formatErrors } from '../../src/engine/customData.js';
describe('M9 결과 검토 고침', () => {
  const lvs = (w, tid) => w.practice.environments.find((e) => e.id === tid).levels;
  test('고정 단계 번호: 앞의 추가 연습을 지워도 번호가 밀리지 않는다', () => {
    const c = { levels: [{ targetId: 'E4', level: 5, baseLevel: 1, title: '어려운 것', weather: ['sunny'] }] };
    const w = applyCustom(world, c);
    assert.equal(lvs(w, 'E4')[5]?.title, '어려운 것');
    assert.equal(lvs(w, 'E4')[4], undefined);
  });
  test('번호 없는 옛 저장값은 고정 번호가 쓰지 않는 빈 번호', () => {
    const c = { levels: [{ targetId: 'E4', baseLevel: 1, title: '옛것', weather: ['sunny'] }, { targetId: 'E4', level: 4, baseLevel: 2, title: '새것', weather: ['sunny'] }] };
    const w = applyCustom(world, c);
    assert.equal(lvs(w, 'E4')[4].title, '새것');
    assert.equal(lvs(w, 'E4')[5].title, '옛것');
  });
  test('같은 환경에서 겹치는 번호는 버리고 빈 번호로', () => {
    const n = normalizeCustom({ levels: [{ targetId: 'E4', level: 4, baseLevel: 1, title: 'A' }, { targetId: 'E4', level: 4, baseLevel: 1, title: 'B' }] });
    assert.equal(n.levels[0].level, 4);
    assert.equal(n.levels[1].level, undefined);
  });
  test('잘못 쓴 고유번호·버스 번호·출근 시간은 조용히 버리지 않고 오류', () => {
    const stop = world.stops[0]; const route = world.routes[0]; const co = world.companies[0];
    const raw = { stops: { [stop.id]: { arsId: '123' } }, routes: { [route.id]: { number: '마을 01' } }, companies: { [co.id]: { startTimes: ['09:00', '13:00', '9시'] } } };
    assert.equal(formatErrors(world, raw).length, 3);
    const r = validateCustom(world, raw);
    assert.equal(r.ok, false);
    assert.ok(r.errors.some((e) => e.includes('13:00') && e.includes('9시')));
    assert.equal(formatErrors(world, { companies: { [co.id]: { startTimes: ['09:00'] } } }).length, 0);
  });
  test('한 환경에 추가 연습 7개면 오류', () => {
    const levels = Array.from({ length: 7 }, (_, i) => ({ targetId: 'E3', baseLevel: 1, title: `연습${i}`, weather: ['sunny'] }));
    assert.ok(validateCustom(world, { levels }).errors.some((e) => e.includes('6개까지')));
  });
  test('회사를 정했을 때 함정 정류장이 그 노선 밖이면 함정을 뺀다', () => {
    const env = world.practice.environments.find((e) => Object.entries(e.levels).some(([, l]) => l.random?.trapStopId));
    const [baseLevel, base] = Object.entries(env.levels).find(([, l]) => l.random?.trapStopId);
    const trap = base.random.trapStopId;
    for (const coId of world.companyPool) {
      const co = world.companies.find((x) => x.id === coId);
      const ids = world.routes.find((r) => r.id === co.routeId).directions[co.direction].stopIds;
      const inside = ids.indexOf(trap) > ids.indexOf(co.boardStopId) && ids.indexOf(trap) < ids.indexOf(co.alightStopId);
      const w = applyCustom(world, { levels: [{ targetId: env.id, level: 4, baseLevel: Number(baseLevel), title: '회사 고정', companyId: coId, weather: base.random.weather }] });
      assert.equal(Boolean(lvs(w, env.id)[4].random.trapStopId), inside, coId);
      const r = validateCustom(world, { levels: [{ targetId: env.id, level: 4, baseLevel: Number(baseLevel), title: '회사 고정', companyId: coId, weather: ['sunny'] }] });
      assert.ok(!r.errors.some((e) => e.includes('함정')), coId);
    }
  });
});
