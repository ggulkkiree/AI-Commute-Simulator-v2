// 데이터 묶음 + 무결성 검사 (GOAL M1: 없는 id를 가리키면 실패)
// validateWorld는 순수 함수라 테스트와 (M9) 편집 화면 저장 전 검사에 함께 쓴다.
import { city } from './world/city.js';
import { stops } from './world/stops.js';
import { routes } from './world/routes.js';
import { companies, items } from './world/companies.js';
import { people } from './world/people.js';
import { weather, incidents, EFFECT_TYPES, recoveries } from './world/events.js';
import * as practiceModule from './practice.js';

const practice = { ...practiceModule }; // 모듈 객체는 복사(structuredClone)가 안 되므로 보통 객체로
import { expandPractice, targetsOf } from '../engine/practice.js';
import { rubric } from './rubric.js';
import { supportLevels } from './supportLevels.js';
import { applyCustom, diffCount } from '../engine/customData.js';

// stages = 연습 과정(오리엔테이션·E1~E8·통합)을 레벨별로 펼친 판 설계 목록 (id: 'ORI'·'E4-L1'·'INT-L2')
const stages = expandPractice(practice);
export const world = { city, stops, routes, companies, items, people, weather, incidents, recoveries, stages, practice, busPools: practice.busPools, companyPool: practice.COMPANY_POOL, rubric, supportLevels };

// 선생님 편집(M9): 기본 데이터는 BASE_WORLD로 그대로 두고, 고친 것(custom)을 합친 결과로 world를 바꿔 끼운다.
// 화면·엔진은 모두 같은 world 객체를 보므로, 저장 상태가 바뀌면(useAppState) 다음 그리기부터 새 이름이 나온다.
export const BASE_WORLD = Object.freeze({ ...world });
let appliedKey = 'null';
export function applyWorldCustom(custom) {
  const key = JSON.stringify(custom ?? null);
  if (key === appliedKey) return false;
  appliedKey = key;
  const empty = !custom || diffCount(custom) === 0;
  Object.assign(world, empty ? BASE_WORLD : applyCustom(BASE_WORLD, custom));
  if (empty) delete world.customApplied;
  return true;
}

const BUS_TYPES = ['trunk', 'branch', 'express', 'circular', 'village'];
// 장면 종류 (만들어진 것은 practice.IMPLEMENTED_SCENES)
const SCENES = ['leaveHome', 'card', 'alarm', 'bag', 'mapApp', 'morning', 'weatherApp', 'entryItems', 'walk', 'busStop', 'busRide', 'contact', 'clockIn', 'work', 'clockOut', 'result'];

export function validateWorld(w = world) {
  const errors = [];
  const err = (msg) => errors.push(msg);
  const byId = (list) => new Map(list.map((x) => [x.id, x]));

  // 1) id 중복
  for (const [label, list] of Object.entries({ stops: w.stops, routes: w.routes, companies: w.companies, items: w.items, people: w.people, stages: w.stages, weather: w.weather, incidents: w.incidents })) {
    const seen = new Set();
    for (const x of list) {
      if (!x.id) err(`${label}: id가 없는 항목`);
      else if (seen.has(x.id)) err(`${label}: id 중복 '${x.id}'`);
      seen.add(x.id);
    }
  }
  const stopMap = byId(w.stops);
  const routeMap = byId(w.routes);
  const itemMap = byId(w.items);
  const peopleMap = byId(w.people);
  const companyMap = byId(w.companies);
  const weatherMap = byId(w.weather);
  const areaIds = new Set(w.rubric.areas.map((a) => a.id));

  // 2) 정류장: 짝 정류장은 서로를 가리킨다, arsId는 5자리이고 겹치지 않는다
  const ars = new Set();
  for (const s of w.stops) {
    if (!/^\d{5}$/.test(s.arsId)) err(`정류장 '${s.id}': arsId는 5자리 숫자여야 함`);
    if (ars.has(s.arsId)) err(`정류장 '${s.id}': arsId 중복 ${s.arsId}`);
    ars.add(s.arsId);
    if (s.pairStopId) {
      const p = stopMap.get(s.pairStopId);
      if (!p) err(`정류장 '${s.id}': 짝 정류장 '${s.pairStopId}' 없음`);
      else if (p.pairStopId !== s.id) err(`정류장 '${s.id}': 짝 정류장 '${p.id}'이 되돌아 가리키지 않음`);
    }
    if (s.isTerminal && s.toward) err(`정류장 '${s.id}': 기·종점은 toward를 비워 둠`);
    if (!s.isTerminal && !s.toward) err(`정류장 '${s.id}': 방면(toward)이 없음`);
  }

  // 3) 노선: 정류장 존재, 구간 시간 개수, 행선판 = 마지막 정류장 이름, 버스 종류
  for (const r of w.routes) {
    if (!BUS_TYPES.includes(r.busType)) err(`노선 '${r.id}': busType '${r.busType}' 잘못됨`);
    for (const dirName of ['outbound', 'inbound']) {
      const d = r.directions?.[dirName];
      if (!d) { err(`노선 '${r.id}': ${dirName} 없음`); continue; }
      for (const sid of d.stopIds) if (!stopMap.has(sid)) err(`노선 '${r.id}' ${dirName}: 정류장 '${sid}' 없음`);
      // 엔진 전제: 한 방향에 같은 정류장이 두 번 나오지 않는다 (순환·회차 노선 미지원)
      if (new Set(d.stopIds).size !== d.stopIds.length) err(`노선 '${r.id}' ${dirName}: 같은 정류장이 두 번 나옴`);
      if (d.segmentMinutes.length !== d.stopIds.length - 1) err(`노선 '${r.id}' ${dirName}: 구간 시간 개수가 정류장 수 - 1과 다름`);
      if (d.segmentMinutes.some((m) => !(m > 0))) err(`노선 '${r.id}' ${dirName}: 구간 시간은 0보다 커야 함`);
      const last = stopMap.get(d.stopIds.at(-1));
      if (last && last.name !== d.headsign) err(`노선 '${r.id}' ${dirName}: 행선판 '${d.headsign}'이 마지막 정류장 이름 '${last.name}'과 다름`);
      // 한 방향 안에서는 같은 길가(a 또는 b)만 지난다
      const sides = new Set(d.stopIds.map((sid) => stopMap.get(sid)?.side).filter((x) => x && x !== 'T'));
      if (sides.size > 1) err(`노선 '${r.id}' ${dirName}: 한 방향에 a·b 길가가 섞여 있음`);
    }
  }

  // 4) 회사: 노선이 타는 정류장 → 내리는 정류장 순서로 지나간다
  for (const c of w.companies) {
    const r = routeMap.get(c.routeId);
    if (!r) { err(`회사 '${c.id}': 노선 '${c.routeId}' 없음`); continue; }
    const ids = r.directions[c.direction]?.stopIds ?? [];
    const bi = ids.indexOf(c.boardStopId);
    const ai = ids.indexOf(c.alightStopId);
    if (bi < 0) err(`회사 '${c.id}': 노선 ${r.number} ${c.direction}이 타는 정류장 '${c.boardStopId}'에 서지 않음`);
    if (ai < 0) err(`회사 '${c.id}': 노선 ${r.number} ${c.direction}이 내리는 정류장 '${c.alightStopId}'에 서지 않음`);
    if (bi >= 0 && ai >= 0 && bi >= ai) err(`회사 '${c.id}': 내리는 정류장이 타는 정류장보다 앞에 있음`);
    if (!peopleMap.has(c.contactPersonId)) err(`회사 '${c.id}': 담당자 '${c.contactPersonId}' 없음`);
    for (const it of [...c.requiredItems, ...c.extraItems]) if (!itemMap.has(it)) err(`회사 '${c.id}': 물건 '${it}' 없음`);
    if (!c.startTimes?.length || c.startTimes.some((t) => !/^\d{2}:\d{2}$/.test(t))) err(`회사 '${c.id}': 출근 시간 형식 오류`);
  }
  for (const p of w.people) if (p.companyId && !companyMap.has(p.companyId)) err(`사람 '${p.id}': 회사 '${p.companyId}' 없음`);

  // 5) 사건: 효과 종류, 물건, 정류장 이동 가능 여부
  const allEffects = [...w.weather.flatMap((x) => x.effects.map((e) => [x.id, e])), ...w.incidents.flatMap((x) => x.effects.map((e) => [x.id, e]))];
  for (const [owner, e] of allEffects) {
    if (!EFFECT_TYPES.includes(e.type)) err(`사건 '${owner}': 효과 '${e.type}'은 정해진 종류가 아님`);
    if (e.type === 'requireItem') for (const it of e.itemIds) if (!itemMap.has(it)) err(`사건 '${owner}': 물건 '${it}' 없음`);
    if (e.type === 'relocateStop') {
      if (!stopMap.has(e.stopId) || !stopMap.has(e.toStopId)) err(`사건 '${owner}': 정류장 없음`);
      // 그 정류장에 서는 출근 노선은 옮겨 간 정류장에도 서야 한다
      for (const c of w.companies) {
        if (c.boardStopId !== e.stopId) continue;
        const ids = routeMap.get(c.routeId)?.directions[c.direction]?.stopIds ?? [];
        if (!ids.includes(e.toStopId)) err(`사건 '${owner}': 회사 '${c.id}'의 노선이 임시 정류장 '${e.toStopId}'에 서지 않음`);
      }
    }
  }

  // 6) 연습 단계(레벨): 연결과 기획 정합성
  for (const pid of w.companyPool ?? []) if (!companyMap.has(pid)) err(`연습: 출근 가능 회사 '${pid}' 없음`);
  for (const t of targetsOf(w.practice ?? { orientation: { levels: {} }, environments: [], integration: { levels: {} } })) {
    if (t.id !== 'ORI') for (const lv of [1, 2, 3]) if (!t.levels[lv]) err(`연습 '${t.id}': 레벨 ${lv} 없음`);
    for (const a of t.rubricAreas ?? []) if (!areaIds.has(a)) err(`연습 '${t.id}': 루브릭 영역 '${a}' 없음`);
    if (!t.taskAnalysis?.length) err(`연습 '${t.id}': 과제분석 목록 없음`);
  }
  const incidentIds = new Set(w.incidents.map((x) => x.id));
  for (const s of w.stages) {
    const companies = s.companyId === 'random' ? (w.companyPool ?? []).map((id) => companyMap.get(id)).filter(Boolean) : [companyMap.get(s.companyId)];
    if (!companies[0]) { err(`단계 '${s.id}': 회사 '${s.companyId}' 없음`); continue; }
    const c = companies[0];
    for (const wid of s.random.weather) if (!weatherMap.has(wid)) err(`단계 '${s.id}': 날씨 '${wid}' 없음`);
    for (const iid of s.random.incidentPool ?? []) if (!incidentIds.has(iid)) err(`단계 '${s.id}': 사건 '${iid}' 없음`);
    const pool = w.busPools[s.random.busPool];
    if (!pool) err(`단계 '${s.id}': 버스 묶음 '${s.random.busPool}' 없음`);
    for (const co of companies) for (const rid of pool ?? []) {
      const r = routeMap.get(rid);
      if (!r) { err(`단계 '${s.id}': 버스 묶음의 노선 '${rid}' 없음`); continue; }
      const servesBoard = Object.values(r.directions).some((d) => d.stopIds.includes(co.boardStopId));
      if (!servesBoard) err(`단계 '${s.id}': 섞는 버스 ${r.number}이 타는 정류장에 서지 않음`);
    }
    const scenes = s.sequence.map((x) => x.scene);
    for (const x of s.sequence) {
      if (!SCENES.includes(x.scene)) err(`단계 '${s.id}': 장면 '${x.scene}' 모름`);
      if (x.rubricArea && !areaIds.has(x.rubricArea)) err(`단계 '${s.id}': 루브릭 영역 '${x.rubricArea}' 없음`);
    }
    if (scenes.at(-1) !== 'result') err(`단계 '${s.id}': 마지막 장면은 result여야 함`);
    // 물건이 필요한 날씨가 나올 수 있으면 날씨 준비물 장면이 있어야 한다
    const needsItems = s.random.weather.some((wid) => weatherMap.get(wid)?.effects.some((e) => e.type === 'requireItem'));
    const hasWeatherItems = s.sequence.some((x) => x.scene === 'entryItems' && x.params?.itemsMode === 'weather');
    const playsHome = s.sequence.some((x) => ['card', 'morning', 'entryItems', 'walk'].includes(x.scene) && (x.scene !== 'walk' || x.params?.from === 'home'));
    if (needsItems && playsHome && !hasWeatherItems) err(`단계 '${s.id}': 물건이 필요한 날씨가 나오는데 날씨 준비물 장면이 없음`);
    if (hasWeatherItems && !scenes.includes('weatherApp')) err(`단계 '${s.id}': 날씨 준비물 장면 앞에 날씨 확인 장면이 없음`);
    if (s.random.incidents > 0 && s.contactRule !== 'whenLate') err(`단계 '${s.id}': 사건이 있는데 회사 연락 규칙이 없음`);
    if (s.random.oppositeDirection && !s.sequence.some((x) => x.scene === 'walk' && x.params?.chooseSide)) err(`단계 '${s.id}': 반대 방향 함정이 있는데 길 건너편 고르기가 없음`);
    if (s.random.trapStopId) {
      // 함정 정류장은 (그 판에 나올 수 있는 회사 중 적어도 하나에서) 타는 곳과 내리는 곳 사이
      const ok = companies.some((co) => {
        const ids = routeMap.get(co.routeId).directions[co.direction].stopIds;
        const ti = ids.indexOf(s.random.trapStopId);
        return ti > ids.indexOf(co.boardStopId) && ti < ids.indexOf(co.alightStopId);
      });
      if (!ok) err(`단계 '${s.id}': 함정 정류장은 타는 곳과 내리는 곳 사이에 있어야 함`);
    }
  }
  return errors;
}
