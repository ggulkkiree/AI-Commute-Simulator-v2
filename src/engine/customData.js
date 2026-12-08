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
      // 고정 단계 번호(4~9): 앞의 연습을 지워도 번호가 밀리지 않게 (M9 결과 검토 ③). 같은 환경에서 겹치면 버림 → 빈 번호 자동
      if (Number.isInteger(item.level) && item.level >= 4 && item.level <= 9
        && !levels.some((x) => x.targetId === targetId && x.level === item.level)) lv.level = item.level;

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

      // 고정 번호가 있으면 그 번호, 없으면(옛 저장값) 고정 번호들이 쓰지 않는 가장 작은 빈 번호
      const taken = (n) => Object.prototype.hasOwnProperty.call(nextEnvs[envIdx].levels, n)
        || c.levels.some((x) => x !== lvSpec && x.targetId === lvSpec.targetId && x.level === n);
      let nextLvNum = lvSpec.level ?? null;
      if (nextLvNum !== null && Object.prototype.hasOwnProperty.call(nextEnvs[envIdx].levels, nextLvNum)) nextLvNum = null;
      if (nextLvNum === null) {
        for (let n = 4; n <= 9; n += 1) {
          if (!taken(n)) { nextLvNum = n; break; }
        }
      }
      if (nextLvNum === null) continue;

      if (!clonedEnvIndices.has(envIdx)) {
        nextEnvs[envIdx] = { ...origEnv, levels: { ...origEnv.levels } };
        clonedEnvIndices.add(envIdx);
      }

      const cloned = deepClone(base);
      cloned.title = lvSpec.title;
      cloned.easy = lvSpec.easy ?? lvSpec.title; // 학생 홈 버튼에 선생님이 붙인 이름이 보이게 (브라우저 확인)
      cloned.custom = true;

      if (lvSpec.companyId !== undefined) {
        cloned.companyId = lvSpec.companyId;
      }

      cloned.random = isPlainObject(cloned.random) ? cloned.random : {};
      // 회사를 정했는데 바탕 레벨의 함정 정류장이 그 회사 노선(타는 곳~내리는 곳 사이)에 없으면 함정을 뺌 (M9 결과 검토 ④)
      if (cloned.random.trapStopId && lvSpec.companyId && lvSpec.companyId !== 'random') {
        const co = toList(world.companies).find((x) => x?.id === lvSpec.companyId);
        const route = co && toList(world.routes).find((r) => r?.id === co.routeId);
        const ids = route?.directions?.[co.direction]?.stopIds ?? [];
        const ti = ids.indexOf(cloned.random.trapStopId);
        if (!(ti > ids.indexOf(co?.boardStopId) && ti < ids.indexOf(co?.alightStopId))) delete cloned.random.trapStopId;
      }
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
      // order(난이도)는 바탕 레벨 그대로. 다만 사건을 넣었는데 종류를 안 골랐으면 사건 데이터의 stageMin(4)을 넘게 해서
      // 기본 사건들(늦잠·지연·만원 등) 중에서 뽑히게 (Claude 검토: 레벨 번호를 난이도로 쓰면 9단계가 모든 사건을 엶)
      if ((cloned.random.incidents ?? 0) > 0 && !cloned.random.incidentPool) {
        cloned.order = Math.max(cloned.order ?? 0, 4);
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

/** 선생님이 쓴 값 그대로(정리 전) 형식 검사 — 고유번호 숫자 5자리, 버스 번호, 출근 시간 05:00~12:59 */
export function formatErrors(world, raw) {
  const errors = [];
  if (!isPlainObject(raw)) return errors;
  const nameOf = (col, id) => toList(col).find((x) => x?.id === id)?.name ?? id;
  for (const [id, v] of Object.entries(isPlainObject(raw.stops) ? raw.stops : {})) {
    if (typeof v?.arsId === 'string' && v.arsId.trim() && !ARS_RE.test(v.arsId.trim())) {
      errors.push(`정류장 '${nameOf(world.stops, id)}' 고유번호는 숫자 5자리로 써 주세요 (지금 '${v.arsId.trim()}')`);
    }
  }
  for (const [id, v] of Object.entries(isPlainObject(raw.routes) ? raw.routes : {})) {
    if (typeof v?.number === 'string' && v.number.trim() && !BUS_NUMBER_RE.test(v.number.trim())) {
      const r = toList(world.routes).find((x) => x?.id === id);
      errors.push(`버스 ${r?.number ?? id}의 새 번호 '${v.number.trim()}'에는 띄어쓰기나 기호를 쓸 수 없어요 (6자까지)`);
    }
  }
  for (const [id, v] of Object.entries(isPlainObject(raw.companies) ? raw.companies : {})) {
    const bad = (Array.isArray(v?.startTimes) ? v.startTimes : []).filter((t) => typeof t === 'string' && t.trim() && !START_TIME_RE.test(t.trim()));
    if (bad.length) errors.push(`'${nameOf(world.companies, id)}' 출근 시간 '${bad.join(', ')}'를 알 수 없어요. 05:00~12:59 사이로 '9:00'처럼 써 주세요`);
  }
  return errors;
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

  // 5. 정리(normalize)하면 조용히 버려지는 잘못된 입력을 먼저 알려 줌 (M9 결과 검토 ②)
  errors.unshift(...formatErrors(world, custom));
  // 6. 한 환경에 추가 연습은 6개까지(4~9단계) — 넘치면 조용히 빠지던 것
  const perEnv = new Map();
  for (const lv of norm.levels) perEnv.set(lv.targetId, (perEnv.get(lv.targetId) ?? 0) + 1);
  for (const [tid, n] of perEnv) if (n > 6) errors.push(`${tid}에는 추가 연습을 6개까지 만들 수 있어요 (지금 ${n}개)`);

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
