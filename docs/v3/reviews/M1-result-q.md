# 검토 요청: v3 M1 결과 (마일스톤 끝)

## M1에서 한 일
- 세계관 데이터(정류장·상하행 노선·회사·사건·단계·루브릭)를 만들고, 지난 검토 지적을 반영했다(함정 정류장을 회사 앞으로, 정류장 이동 목적지 수정, 요금·버스 색, 3단계 부하 분산 등).
- 무결성 검사 validateWorld와 테스트 11개.
- 아래 노선 계산 엔진과 테스트 15개. 전체 테스트 33개 통과.

## 노선 계산 엔진 (src/engine/routes.js)
```js
// 노선 계산 (GOAL M1: 노선 데이터에서 종점·다음 정류장·반대 방향 계산)
// 모든 함수는 순수 함수. world는 src/data/index.js의 world 모양을 받는다.

const OPPOSITE = { outbound: 'inbound', inbound: 'outbound' };

export function makeIndex(world) {
  return {
    world,
    stop: new Map(world.stops.map((s) => [s.id, s])),
    route: new Map(world.routes.map((r) => [r.id, r])),
  };
}

const getStop = (idx, id) => {
  const s = idx.stop.get(id);
  if (!s) throw new Error(`정류장 '${id}' 없음`);
  return s;
};
const getDir = (idx, routeId, direction) => {
  const r = idx.route.get(routeId);
  if (!r) throw new Error(`노선 '${routeId}' 없음`);
  const d = r.directions[direction];
  if (!d) throw new Error(`노선 '${routeId}'에 방향 '${direction}' 없음`);
  return { route: r, dir: d };
};

/** 버스 앞 전광판: 번호 + 종점 (내가 내릴 정류장은 표시하지 않음) */
export function headsignOf(idx, routeId, direction) {
  const { route, dir } = getDir(idx, routeId, direction);
  return { number: route.number, headsign: dir.headsign, busType: route.busType };
}

/** 반대 방향 */
export function oppositeDirection(direction) {
  const o = OPPOSITE[direction];
  if (!o) throw new Error(`방향 '${direction}' 모름`);
  return o;
}

/** 이 정류장에 서는 (노선, 방향) 목록. 종점에서 끝나는 방향(내리기만 하는 곳)은 탈 수 없으므로 뺀다. */
export function routesAtStop(idx, stopId) {
  const out = [];
  for (const r of idx.world.routes) {
    for (const direction of ['outbound', 'inbound']) {
      const ids = r.directions[direction].stopIds;
      const i = ids.indexOf(stopId);
      if (i >= 0 && i < ids.length - 1) out.push({ routeId: r.id, direction, number: r.number, headsign: r.directions[direction].headsign });
    }
  }
  return out;
}

/** 이 버스가 a에서 b로 가는가? (같은 방향에서 a가 b보다 앞) */
export function goesFromTo(idx, routeId, direction, fromStopId, toStopId) {
  const { dir } = getDir(idx, routeId, direction);
  const a = dir.stopIds.indexOf(fromStopId);
  const b = dir.stopIds.indexOf(toStopId);
  return a >= 0 && b > a;
}

/** a부터 b까지 지나는 정류장 (a, b 포함) */
export function stopsBetween(idx, routeId, direction, fromStopId, toStopId) {
  const { dir } = getDir(idx, routeId, direction);
  const a = dir.stopIds.indexOf(fromStopId);
  const b = dir.stopIds.indexOf(toStopId);
  if (a < 0 || b < 0 || b <= a) throw new Error(`${routeId} ${direction}: '${fromStopId}' → '${toStopId}'로 가지 않음`);
  return dir.stopIds.slice(a, b + 1);
}

/** a부터 b까지 버스 타는 시간(분) */
export function rideMinutes(idx, routeId, direction, fromStopId, toStopId) {
  const { dir } = getDir(idx, routeId, direction);
  const a = dir.stopIds.indexOf(fromStopId);
  const b = dir.stopIds.indexOf(toStopId);
  if (a < 0 || b < 0 || b <= a) throw new Error(`${routeId} ${direction}: '${fromStopId}' → '${toStopId}'로 가지 않음`);
  return dir.segmentMinutes.slice(a, b).reduce((s, m) => s + m, 0);
}

/** 이 정류장 다음 정류장 (종점이면 null) */
export function nextStop(idx, routeId, direction, stopId) {
  const { dir } = getDir(idx, routeId, direction);
  const i = dir.stopIds.indexOf(stopId);
  if (i < 0) throw new Error(`${routeId} ${direction}이 '${stopId}'에 서지 않음`);
  return dir.stopIds[i + 1] ?? null;
}

/**
 * 버스 안 전광판·안내 방송 (실제 시내버스 말투)
 * currentStopId = 지금 서 있는(또는 막 출발한) 정류장 → "이번 정류장"은 그다음 정류장
 */
export function onboardAnnouncement(idx, routeId, direction, currentStopId) {
  const thisId = nextStop(idx, routeId, direction, currentStopId);
  if (!thisId) return null;
  const nextId = nextStop(idx, routeId, direction, thisId);
  const thisStop = getStop(idx, thisId);
  const nextStopObj = nextId ? getStop(idx, nextId) : null;
  const isLast = !nextId;
  const display = { thisStop: thisStop.name, nextStop: nextStopObj ? nextStopObj.name : '종점' };
  const speech = isLast
    ? `이번 정류장은 ${thisStop.name}, 종점입니다. 모두 내려 주세요.`
    : `이번 정류장은 ${thisStop.name}입니다. 다음 정류장은 ${nextStopObj.name}입니다.`;
  return { thisStopId: thisId, nextStopId: nextId, display, speech, isLast };
}

/** 정류장 고유번호를 표지판처럼 끊어 보여 주기: 11104 → 11-104 */
export function formatArsId(arsId) {
  return /^\d{5}$/.test(arsId) ? `${arsId.slice(0, 2)}-${arsId.slice(2)}` : arsId;
}

/**
 * 정류장 표지판의 방면 표시.
 * 일반 정류장: toward 그대로. 기·종점: 그 노선이 여기서 출발하면 '기점 · ○○ 방면', 여기서 끝나면 '종점(하차 전용)'.
 */
export function towardLabel(idx, stopId, routeId, direction) {
  const s = getStop(idx, stopId);
  if (!s.isTerminal) return s.toward;
  const { dir } = getDir(idx, routeId, direction);
  if (dir.stopIds[0] === stopId) return `기점 · ${dir.headsign} 방면`;
  if (dir.stopIds.at(-1) === stopId) return '종점(하차 전용)';
  return s.toward ?? '';
}

/** 정류장 표지판 노선도: 이번 정류장부터 종점까지 이름 목록 */
export function routeMapFrom(idx, routeId, direction, stopId) {
  const { dir } = getDir(idx, routeId, direction);
  const i = dir.stopIds.indexOf(stopId);
  if (i < 0) throw new Error(`${routeId} ${direction}이 '${stopId}'에 서지 않음`);
  return dir.stopIds.slice(i).map((id) => getStop(idx, id).name);
}

/**
 * 길 건너편 정류장에서 같은 번호 버스를 타면 어디로 가는가 (3단계 반대 방향 함정용)
 * 반환: { stopId, direction, headsign } 또는 null
 */
export function sameRouteAcrossStreet(idx, routeId, direction, stopId) {
  const s = getStop(idx, stopId);
  if (!s.pairStopId) return null;
  const opp = oppositeDirection(direction);
  const { dir } = getDir(idx, routeId, opp);
  if (!dir.stopIds.includes(s.pairStopId)) return null;
  return { stopId: s.pairStopId, direction: opp, headsign: dir.headsign };
}

/** 출근 시간대(07:00~09:00 출발)면 peak 배차 간격 */
export function headwayAt(idx, routeId, minuteOfDay) {
  const r = idx.route.get(routeId);
  if (!r) throw new Error(`노선 '${routeId}' 없음`);
  const peak = minuteOfDay >= 7 * 60 && minuteOfDay < 9 * 60;
  return peak ? r.headway.peak : r.headway.offPeak;
}

```

## 테스트 (tests/engine/routes.test.js)
```js
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { world } from '../../src/data/index.js';
import {
  makeIndex, headsignOf, oppositeDirection, routesAtStop, goesFromTo, stopsBetween, rideMinutes,
  nextStop, onboardAnnouncement, formatArsId, towardLabel, routeMapFrom, sameRouteAcrossStreet, headwayAt,
} from '../../src/engine/routes.js';

const idx = makeIndex(world);

test('200번 출근 방향 전광판은 번호와 종점(햇살마을)만 보여 준다', () => {
  assert.deepEqual(headsignOf(idx, 'r200', 'outbound'), { number: '200', headsign: '햇살마을', busType: 'trunk' });
  assert.equal(headsignOf(idx, 'r200', 'inbound').headsign, '시청');
});

test('반대 방향', () => {
  assert.equal(oppositeDirection('outbound'), 'inbound');
  assert.equal(oppositeDirection('inbound'), 'outbound');
  assert.throws(() => oppositeDirection('up'));
});

test('햇살아파트(a)에는 200번 햇살마을행이 서고, 시청행은 서지 않는다', () => {
  const list = routesAtStop(idx, 'home-front-a');
  assert.ok(list.some((x) => x.routeId === 'r200' && x.headsign === '햇살마을'));
  assert.ok(!list.some((x) => x.routeId === 'r200' && x.headsign === '시청'));
  // 길 건너편(b)에는 시청행
  assert.ok(routesAtStop(idx, 'home-front-b').some((x) => x.routeId === 'r200' && x.headsign === '시청'));
});

test('종점에서는 탈 수 없는 방향을 빼고 출발 방향만 남긴다', () => {
  const list = routesAtStop(idx, 'village-terminal');
  assert.ok(list.every((x) => x.headsign !== '햇살마을'));
  assert.ok(list.some((x) => x.routeId === 'r200' && x.headsign === '시청'));
});

test('200번은 햇살아파트 → 햇살베이커리 앞으로 가고, 반대는 아니다', () => {
  assert.equal(goesFromTo(idx, 'r200', 'outbound', 'home-front-a', 'bakery-front-a'), true);
  assert.equal(goesFromTo(idx, 'r200', 'outbound', 'bakery-front-a', 'home-front-a'), false);
  assert.equal(goesFromTo(idx, 'r200', 'inbound', 'home-front-a', 'bakery-front-a'), false);
});

test('출근길에는 함정 정류장 햇살빌라 앞을 회사 정류장보다 먼저 지난다', () => {
  const ids = stopsBetween(idx, 'r200', 'outbound', 'home-front-a', 'bakery-front-a');
  assert.deepEqual(ids, ['home-front-a', 'pharmacy-a', 'central-market-a', 'villa-front-a', 'bakery-front-a']);
});

test('버스 타는 시간 = 구간 시간 합', () => {
  assert.equal(rideMinutes(idx, 'r200', 'outbound', 'home-front-a', 'bakery-front-a'), 3 + 4 + 5 + 2);
  // 상·하행 대칭이므로 돌아오는 시간도 같다
  assert.equal(rideMinutes(idx, 'r200', 'inbound', 'bakery-front-b', 'home-front-b'), 14);
  assert.throws(() => rideMinutes(idx, 'r200', 'outbound', 'bakery-front-a', 'home-front-a'));
});

test('다음 정류장과 종점', () => {
  assert.equal(nextStop(idx, 'r200', 'outbound', 'home-front-a'), 'pharmacy-a');
  assert.equal(nextStop(idx, 'r200', 'outbound', 'village-terminal'), null);
});

test('버스 안내 방송은 실제 말투로 이번/다음 정류장을 알린다', () => {
  const a = onboardAnnouncement(idx, 'r200', 'outbound', 'central-market-a');
  assert.equal(a.display.thisStop, '햇살빌라 앞');
  assert.equal(a.display.nextStop, '햇살베이커리 앞');
  assert.equal(a.speech, '이번 정류장은 햇살빌라 앞입니다. 다음 정류장은 햇살베이커리 앞입니다.');
  const last = onboardAnnouncement(idx, 'r200', 'outbound', 'bakery-front-a');
  assert.equal(last.isLast, true);
  assert.match(last.speech, /종점입니다/);
  assert.equal(onboardAnnouncement(idx, 'r200', 'outbound', 'village-terminal'), null);
});

test('정류장 고유번호는 표지판처럼 끊어 보여 준다', () => {
  assert.equal(formatArsId('11104'), '11-104');
  assert.equal(formatArsId('abc'), 'abc');
});

test('방면 표시: 일반 정류장은 방면, 기점은 기점·방면, 종점은 하차 전용', () => {
  assert.equal(towardLabel(idx, 'home-front-a', 'r200', 'outbound'), '중앙시장 방면');
  assert.equal(towardLabel(idx, 'city-hall-terminal', 'r200', 'outbound'), '기점 · 햇살마을 방면');
  assert.equal(towardLabel(idx, 'village-terminal', 'r200', 'outbound'), '종점(하차 전용)');
});

test('정류장 노선도는 지금 정류장부터 종점까지', () => {
  const names = routeMapFrom(idx, 'r200', 'outbound', 'central-market-a');
  assert.deepEqual(names, ['중앙시장', '햇살빌라 앞', '햇살베이커리 앞', '햇살마을']);
});

test('길 건너편에서 같은 200번을 타면 시청행이다 (반대 방향 함정)', () => {
  assert.deepEqual(sameRouteAcrossStreet(idx, 'r200', 'outbound', 'home-front-a'), { stopId: 'home-front-b', direction: 'inbound', headsign: '시청' });
  assert.equal(sameRouteAcrossStreet(idx, 'r200', 'outbound', 'village-terminal'), null);
});

test('5단계 함정: 152번과 510번은 행선판이 같다', () => {
  assert.equal(headsignOf(idx, 'r152', 'outbound').headsign, headsignOf(idx, 'r510', 'outbound').headsign);
});

test('배차 간격은 출근 시간대(7~9시)에 더 짧다', () => {
  assert.equal(headwayAt(idx, 'r200', 8 * 60), 10);
  assert.equal(headwayAt(idx, 'r200', 13 * 60), 15);
});

```

## 질문
1. 버스 안내 방송·전광판 문구, 정류장 방면 표시(기점·종점), 고유번호 표기가 실제 한국 시내버스와 다른 점이 있나요? 실제 안내 방송 문구 예시가 있으면 알려 주세요(예: 하차 안내, 환승 안내, 종점 안내).
2. 다음 마일스톤(M2 공통 화면 틀, M3 버스 장면)에서 이 엔진에 추가로 필요한 함수가 보이나요? (예: 정류장 도착 안내 전광판 BIT 'n분 후 도착' 계산, 버스 도착표 생성)
3. 엔진 함수나 테스트에서 놓친 경계 상황이나 버그가 있나요?
4. 우선 고칠 점 3가지.