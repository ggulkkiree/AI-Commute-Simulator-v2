### src/engine/customData.js
```js
import { expandPractice, stageIdOf } from './practice.js';
import { validateWorld } from '../data/index.js';

const VERSION = 1;
const MAX_LEVELS = 12;
const MAX_START_TIMES = 4;
const MAX_WEATHER = 5;

const ARS_RE = /^\d{5}$/;
const BUS_NUMBER_RE = /^[0-9A-Za-z가-힣-]{1,6}$/;
const START_TIME_RE = /^(0[5-9]|1[0-2]):[0-5]\d$/;
const TARGET_ID_RE = /^E[1-8]$/;

const isPlainObject = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);

function cleanString(value, maxLen) {
  if (typeof value !== 'string') return undefined;
  const trimmed = value.trim();
  if (!trimmed) return undefined;
  const cut = maxLen ? trimmed.slice(0, maxLen).trim() : trimmed;
  return cut || undefined;
}

function cleanStringArray(value, maxLen) {
  if (!Array.isArray(value)) return undefined;
  const seen = new Set();
  const out = [];
  for (const item of value) {
    const s = cleanString(item);
    if (!s || seen.has(s)) continue;
    seen.add(s);
    out.push(s);
    if (maxLen && out.length >= maxLen) break;
  }
  return out.length > 0 ? out : undefined;
}

function cleanStartTimes(value) {
  if (!Array.isArray(value)) return undefined;
  const seen = new Set();
  for (const item of value) {
    if (typeof item !== 'string') continue;
    const s = item.trim();
    if (START_TIME_RE.test(s)) seen.add(s);
  }
  const sorted = [...seen].sort().slice(0, MAX_START_TIMES);
  return sorted.length > 0 ? sorted : undefined;
}

function normalizeMap(rawMap, cleanEntry) {
  const out = {};
  if (!isPlainObject(rawMap)) return out;
  for (const [key, val] of Object.entries(rawMap)) {
    if (typeof key !== 'string' || !key.trim() || !isPlainObject(val)) continue;
    const cleaned = cleanEntry(val);
    if (Object.keys(cleaned).length > 0) out[key] = cleaned;
  }
  return out;
}

function deepClone(value) {
  if (Array.isArray(value)) return value.map(deepClone);
  if (isPlainObject(value)) {
    const out = {};
    for (const [k, v] of Object.entries(value)) out[k] = deepClone(v);
    return out;
  }
  return value;
}

function toList(col) {
  if (Array.isArray(col)) return col;
  if (isPlainObject(col)) return Object.values(col);
  return [];
}

function hasId(col, id) {
  if (Array.isArray(col)) {
    return col.some((item) => (typeof item === 'string' ? item === id : item?.id === id));
  }
  if (isPlainObject(col)) return Object.prototype.hasOwnProperty.call(col, id);
  return false;
}

function mapCollection(col, fn) {
  if (Array.isArray(col)) {
    let changed = false;
    const next = col.map((item) => {
      const updated = fn(item, item?.id);
      if (updated !== item) changed = true;
      return updated;
    });
    return changed ? next : col;
  }
  if (isPlainObject(col)) {
    let changed = false;
    const next = {};
    for (const [key, item] of Object.entries(col)) {
      const updated = fn(item, key);
      if (updated !== item) changed = true;
      next[key] = updated;
    }
    return changed ? next : col;
  }
  return col;
}

export function pairBaseOf(stopId) {
  if (typeof stopId !== 'string') return stopId;
  if (stopId.length > 2 && (stopId.endsWith('-a') || stopId.endsWith('-b'))) {
    return stopId.slice(0, -2);
  }
  return stopId;
}

export function normalizeCustom(raw) {
  const empty = {
    version: VERSION,
    stops: {},
    routes: {},
    companies: {},
    people: {},
    levels: [],
  };
  if (!isPlainObject(raw)) return empty;

  const stops = normalizeMap(raw.stops, (v) => {
    const entry = {};
    const name = cleanString(v.name, 12);
    if (name) entry.name = name;
    if (typeof v.arsId === 'string') {
      const ars = v.arsId.trim();
      if (ARS_RE.test(ars)) entry.arsId = ars;
    }
    const toward = cleanString(v.toward, 16);
    if (toward) entry.toward = toward;
    return entry;
  });

  const routes = normalizeMap(raw.routes, (v) => {
    const entry = {};
    if (typeof v.number === 'string') {
      const num = v.number.trim();
      if (BUS_NUMBER_RE.test(num)) entry.number = num;
    }
    return entry;
  });

  const companies = normalizeMap(raw.companies, (v) => {
    const entry = {};
    const name = cleanString(v.name, 14);
    if (name) entry.name = name;
    const job = cleanString(v.job, 20);
    if (job) entry.job = job;
    const startTimes = cleanStartTimes(v.startTimes);
    if (startTimes) entry.startTimes = startTimes;
    return entry;
  });

  const people = normalizeMap(raw.people, (v) => {
    const entry = {};
    const name = cleanString(v.name, 10);
    if (name) entry.name = name;
    return entry;
  });

  const levels = [];
  if (Array.isArray(raw.levels)) {
    for (const item of raw.levels) {
      if (levels.length >= MAX_LEVELS) break;
      if (!isPlainObject(item)) continue;

      const targetId = typeof item.targetId === 'string' ? item.targetId.trim() : '';
      if (!TARGET_ID_RE.test(targetId)) continue;

      if (!Number.isInteger(item.baseLevel) || item.baseLevel < 1 || item.baseLevel > 3) continue;

      const title = cleanString(item.title, 16);
      if (!title) continue;

      const lv = { targetId, baseLevel: item.baseLevel, title };

      const easy = cleanString(item.easy, 20);
      if (easy) lv.easy = easy;

      const companyId = cleanString(item.companyId);
      if (companyId) lv.companyId = companyId;

      const weather = cleanStringArray(item.weather, MAX_WEATHER);
      if (weather) lv.weather = weather;

      if (Number.isInteger(item.incidents) && item.incidents >= 0 && item.incidents <= 2) {
        lv.incidents = item.incidents;
      }

      if (item.incidentPool === null) {
        lv.incidentPool = null;
      } else {
        const pool = cleanStringArray(item.incidentPool);
        if (pool) lv.incidentPool = pool;
      }

      if (Number.isInteger(item.busCount) && item.busCount >= 2 && item.busCount <= 5) {
        lv.busCount = item.busCount;
      }

      levels.push(lv);
    }
  }

  return { version: VERSION, stops, routes, companies, people, levels };
}

export function applyCustom(world, custom) {
  const c = normalizeCustom(custom);

  // 1. 정류장 이름 변경 추적 및 덮어쓰기 (+ 다른 정류장 toward 자동 갱신)
  const renamedNames = new Map();
  for (const stop of toList(world.stops)) {
    const patch = c.stops[stop.id];
    if (patch?.name && patch.name !== stop.name) {
      const existing = renamedNames.get(stop.name);
      if (existing) {
        existing.ids.add(stop.id);
      } else {
        renamedNames.set(stop.name, { newName: patch.name, ids: new Set([stop.id]) });
      }
    }
  }

  const nextStops = mapCollection(world.stops, (stop) => {
    const patch = c.stops[stop.id];
    const nextName = patch?.name !== undefined ? patch.name : stop.name;
    const nextArsId = patch?.arsId !== undefined ? patch.arsId : stop.arsId;

    let nextToward = stop.toward;
    if (patch?.toward !== undefined) {
      nextToward = patch.toward;
    } else if (typeof stop.toward === 'string' && stop.toward.endsWith(' 방면')) {
      const refName = stop.toward.slice(0, -' 방면'.length);
      const renamed = renamedNames.get(refName);
      if (renamed && (renamed.ids.size > 1 || !renamed.ids.has(stop.id))) {
        nextToward = `${renamed.newName} 방면`;
      }
    }

    if (nextName === stop.name && nextArsId === stop.arsId && nextToward === stop.toward) {
      return stop;
    }
    return { ...stop, name: nextName, arsId: nextArsId, toward: nextToward };
  });

  const stopNameById = new Map();
  for (const stop of toList(nextStops)) {
    stopNameById.set(stop.id, stop.name);
  }

  // 2. 노선 번호·안내 덮어쓰기 및 행선판(headsign) 재계산
  const nextRoutes = mapCollection(world.routes, (route) => {
    const patch = c.routes[route.id];
    let nextNumber = route.number;
    let nextAnnounce = route.announce;
    if (patch?.number !== undefined) {
      nextNumber = patch.number;
      nextAnnounce = `${patch.number}번`;
    }

    let nextDirections = route.directions;
    if (isPlainObject(route.directions)) {
      let dirChanged = false;
      const builtDirs = {};
      for (const [dirKey, dir] of Object.entries(route.directions)) {
        const lastStopId = Array.isArray(dir?.stopIds) ? dir.stopIds[dir.stopIds.length - 1] : undefined;
        const lastStopName = lastStopId !== undefined ? stopNameById.get(lastStopId) : undefined;
        if (lastStopName !== undefined && lastStopName !== dir.headsign) {
          builtDirs[dirKey] = { ...dir, headsign: lastStopName };
          dirChanged = true;
        } else {
          builtDirs[dirKey] = dir;
        }
      }
      if (dirChanged) nextDirections = builtDirs;
    }

    if (
      nextNumber === route.number &&
      nextAnnounce === route.announce &&
      nextDirections === route.directions
    ) {
      return route;
    }
    return { ...route, number: nextNumber, announce: nextAnnounce, directions: nextDirections };
  });

  // 3. 회사 덮어쓰기
  const nextCompanies = mapCollection(world.companies, (company) => {
    const patch = c.companies[company.id];
    if (!patch) return company;
    const next = { ...company };
    if (patch.name !== undefined) next.name = patch.name;
    if (patch.job !== undefined) next.job = patch.job;
    if (patch.startTimes !== undefined) next.startTimes = [...patch.startTimes];
    return next;
  });

  // 4. 사람 덮어쓰기
  const nextPeople = mapCollection(world.people, (person) => {
    const patch = c.people[person.id];
    if (!patch || patch.name === undefined || patch.name === person.name) return person;
    return { ...person, name: patch.name };
  });

  // 5. 연습 레벨 추가 및 stages 재확장
  let nextPractice = world.practice;
  let nextStages = world.stages;

  if (c.levels.length > 0 && Array.isArray(world.practice?.environments)) {
    const nextEnvs = [...world.practice.environments];
    const clonedEnvIndices = new Set();
    const customStageIds = new Set();
    let practiceChanged = false;

    for (const lvSpec of c.levels) {
      const envIdx = nextEnvs.findIndex((e) => e.id === lvSpec.targetId);
      if (envIdx === -1) continue;

      const origEnv = nextEnvs[envIdx];
      const base = origEnv.levels?.[lvSpec.baseLevel];
      if (!base) continue;

      let nextLvNum = null;
      for (let n = 4; n <= 9; n += 1) {
        if (!Object.prototype.hasOwnProperty.call(origEnv.levels, n)) {
          nextLvNum = n;
          break;
        }
      }
      if (nextLvNum === null) continue;

      if (!clonedEnvIndices.has(envIdx)) {
        nextEnvs[envIdx] = { ...origEnv, levels: { ...origEnv.levels } };
        clonedEnvIndices.add(envIdx);
      }

      const cloned = deepClone(base);
      cloned.title = lvSpec.title;
      cloned.easy = lvSpec.easy ?? '선생님이 만든 연습';
      cloned.order = nextLvNum;
      cloned.custom = true;

      if (lvSpec.companyId !== undefined) {
        cloned.companyId = lvSpec.companyId;
      }

      cloned.random = isPlainObject(cloned.random) ? cloned.random : {};
      if (lvSpec.weather !== undefined) {
        cloned.random.weather = [...lvSpec.weather];
      }
      if (lvSpec.incidents !== undefined) {
        cloned.random.incidents = lvSpec.incidents;
      }
      if (lvSpec.incidentPool === null) {
        delete cloned.random.incidentPool;
      } else if (lvSpec.incidentPool !== undefined) {
        cloned.random.incidentPool = [...lvSpec.incidentPool];
      }

      if (lvSpec.busCount !== undefined && Array.isArray(cloned.sequence)) {
        for (const step of cloned.sequence) {
          if (step && step.scene === 'busStop') {
            step.params = { ...(isPlainObject(step.params) ? step.params : {}), busCount: lvSpec.busCount };
          }
        }
      }

      if ((cloned.random.incidents ?? 0) > 0 && !cloned.contactRule) {
        cloned.contactRule = 'whenLate';
      }

      nextEnvs[envIdx].levels[nextLvNum] = cloned;
      customStageIds.add(stageIdOf(lvSpec.targetId, nextLvNum));
      practiceChanged = true;
    }

    if (practiceChanged) {
      nextPractice = { ...world.practice, environments: nextEnvs };
      nextStages = expandPractice(nextPractice).map((stage) =>
        customStageIds.has(stage.id) ? { ...stage, custom: true } : stage,
      );
    }
  }

  return {
    ...world,
    stops: nextStops,
    routes: nextRoutes,
    companies: nextCompanies,
    people: nextPeople,
    practice: nextPractice,
    stages: nextStages,
    customApplied: true,
  };
}

function findNonPairNameCollisions(stops) {
  const byName = new Map();
  for (const s of toList(stops)) {
    if (!s?.name) continue;
    let list = byName.get(s.name);
    if (!list) {
      list = [];
      byName.set(s.name, list);
    }
    list.push(s);
  }

  const collisions = new Map();
  for (const [name, group] of byName.entries()) {
    if (group.length < 2) continue;
    for (let i = 0; i < group.length; i += 1) {
      for (let j = i + 1; j < group.length; j += 1) {
        const a = group[i];
        const b = group[j];
        if (a.pairStopId === b.id || b.pairStopId === a.id) continue;
        const pairKey = a.id < b.id ? `${a.id}\0${b.id}` : `${b.id}\0${a.id}`;
        collisions.set(pairKey, name);
      }
    }
  }
  return collisions;
}

export function validateCustom(world, custom) {
  const norm = normalizeCustom(custom);
  const nextWorld = applyCustom(world, norm);
  const errors = [];

  // 1. 기본 world 무결성 검사 (arsId 중복 포함)
  const worldErrors = validateWorld(nextWorld);
  if (Array.isArray(worldErrors)) {
    errors.push(...worldErrors);
  }

  // 2. 버스 번호 중복 검사
  const routeCountByNumber = new Map();
  for (const route of toList(nextWorld.routes)) {
    if (!route?.number) continue;
    routeCountByNumber.set(route.number, (routeCountByNumber.get(route.number) ?? 0) + 1);
  }
  for (const [num, count] of routeCountByNumber.entries()) {
    if (count === 2) {
      errors.push(`버스 번호 '${num}'이 두 노선에 있어요`);
    } else if (count > 2) {
      errors.push(`버스 번호 '${num}'이 ${count}개 노선에 있어요`);
    }
  }

  // 3. 정류장 이름 중복 검사 (짝 정류장 및 원본에 이미 있던 중복은 무시)
  const baseCollisions = findNonPairNameCollisions(world.stops);
  const nextCollisions = findNonPairNameCollisions(nextWorld.stops);
  const newDupNames = new Set();
  for (const [pairKey, name] of nextCollisions.entries()) {
    if (!baseCollisions.has(pairKey)) newDupNames.add(name);
  }
  for (const name of newDupNames) {
    errors.push(`정류장 이름 '${name}'이 겹쳐요`);
  }

  // 4. 커스텀 레벨 참조(weather, incidentPool, companyId) 검사
  const companyPool = world.companyPool ?? world.companies;
  for (const lv of norm.levels) {
    if (Array.isArray(lv.weather)) {
      for (const wId of lv.weather) {
        if (!hasId(world.weather, wId)) {
          errors.push(`레벨 '${lv.title}'에 없는 날씨 '${wId}'가 있어요`);
        }
      }
    }
    if (Array.isArray(lv.incidentPool)) {
      for (const incId of lv.incidentPool) {
        if (!hasId(world.incidents, incId)) {
          errors.push(`레벨 '${lv.title}'에 없는 사건 '${incId}'이 있어요`);
        }
      }
    }
    if (lv.companyId !== undefined && lv.companyId !== 'random' && !hasId(companyPool, lv.companyId)) {
      errors.push(`레벨 '${lv.title}'의 회사 '${lv.companyId}'를 찾을 수 없어요`);
    }
  }

  const uniqueErrors = [...new Set(errors)];
  return { ok: uniqueErrors.length === 0, errors: uniqueErrors };
}

export function diffCount(custom) {
  const c = normalizeCustom(custom);
  return (
    Object.keys(c.stops).length +
    Object.keys(c.routes).length +
    Object.keys(c.companies).length +
    Object.keys(c.people).length +
    c.levels.length
  );
}
```

### tests/engine/customData.test.js
```js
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
    assert.equal(stage4.easy, '선생님이 만든 연습');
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
```

### 구현 요약
- **`customData.js`**: `Date`·`Math.random`·`localStorage` 없는 순수 함수로 구성했으며, `stops`/`routes`/`companies`/`people`이 배열이든 키 맵이든 원본 형태를 유지하면서 바뀐 객체·배열만 새로 생성합니다.
- **불변성·안전성**: 커스텀 레벨 추가 시 `baseLevel`을 깊은 복사(`deepClone`)해 `random` 객체 공유 오염을 막고, `incidents > 0`이면 `contactRule: 'whenLate'`를 보완하며 `expandPractice`로 재생성한 커스텀 `stage`에 `custom: true`를 붙입니다.
- **검증(`validateCustom`)**: `validateWorld(applyCustom(...))` 결과에 버스 번호 중복, 짝 정류장 및 원본 기존 중복을 제외한 정류장 이름 중복, 커스텀 레벨의 `weather`·`incidentPool`·`companyPool` 참조 검사를 한국어 문장으로 합칩니다.
- **테스트**: 총 18개 테스트로 정규화, 깊은 동결 불변성, `toward`/`headsign` 연동, 레벨 추가·검증, `diffCount`/`pairBaseOf`를 검증합니다.
