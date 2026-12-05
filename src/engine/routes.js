// 노선 계산 (GOAL M1: 노선 데이터에서 종점·다음 정류장·반대 방향 계산)
// 모든 함수는 순수 함수. world는 src/data/index.js의 world 모양을 받는다.
// 전제: 한 방향 안에서 같은 정류장은 한 번만 나온다(순환·회차 노선 없음). validateWorld가 검사한다.
import { parseTime } from './clock.js';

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
const positionOf = (dir, stopId, routeId, direction) => {
  const i = dir.stopIds.indexOf(stopId);
  if (i < 0) throw new Error(`${routeId} ${direction}이 '${stopId}'에 서지 않음`);
  return i;
};
const cumulative = (dir) => {
  const out = [0];
  for (const m of dir.segmentMinutes) out.push(out.at(-1) + m);
  return out;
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

/** 이 정류장에서 탈 수 있는 (노선, 방향) 목록. 그 방향의 종점(하차 전용)은 뺀다. */
export function routesAtStop(idx, stopId) {
  getStop(idx, stopId);
  const out = [];
  for (const r of idx.world.routes) {
    for (const direction of ['outbound', 'inbound']) {
      const ids = r.directions[direction].stopIds;
      const i = ids.indexOf(stopId);
      if (i >= 0 && i < ids.length - 1) {
        out.push({ routeId: r.id, direction, number: r.number, headsign: r.directions[direction].headsign, busType: r.busType });
      }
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
  const i = positionOf(dir, stopId, routeId, direction);
  return dir.stopIds[i + 1] ?? null;
}

/**
 * 버스 안 전광판·안내 방송 (실제 시내버스 말투)
 * departedStopId = 버스가 '막 출발한' 정류장. "이번 정류장"은 그다음 정류장이다.
 * 종점이면 display.nextStop은 null (UI가 '이번 정류장: ○○ (종점)'으로 그림)
 */
export function onboardAnnouncement(idx, routeId, direction, departedStopId) {
  const thisId = nextStop(idx, routeId, direction, departedStopId);
  if (!thisId) return null;
  const nextId = nextStop(idx, routeId, direction, thisId);
  const thisStop = getStop(idx, thisId);
  const nextStopObj = nextId ? getStop(idx, nextId) : null;
  const isLast = !nextId;
  const display = { thisStop: thisStop.name, nextStop: nextStopObj ? nextStopObj.name : null };
  const speech = isLast
    ? `이번 정류장은 ${thisStop.name}, 종점입니다. 마지막 정류장이니 두고 내리는 물건이 없는지 확인하고 모두 내려 주세요.`
    : `이번 정류장은 ${thisStop.name}입니다. 다음 정류장은 ${nextStopObj.name}입니다.`;
  return { thisStopId: thisId, nextStopId: nextId, display, speech, isLast };
}

/** 버스를 한 정류장 진행시킨다 (M3 버스 안 상태 관리용) */
export function advanceOneStop(idx, routeId, direction, departedStopId) {
  const { dir } = getDir(idx, routeId, direction);
  const i = positionOf(dir, departedStopId, routeId, direction);
  if (i >= dir.stopIds.length - 1) return null;
  return {
    arrivedStopId: dir.stopIds[i + 1],
    minutes: dir.segmentMinutes[i],
    announcement: onboardAnnouncement(idx, routeId, direction, departedStopId),
  };
}

/**
 * 목적지 대비 상태 (하차 판정·결과 피드백·루브릭)
 *  'notOnRoute'  이 노선·방향은 목적지에 서지 않음 (다른 버스·반대 방향)
 *  'ahead'       아직 남음 (stopsLeft > 0)
 *  'arrived'     지금 정류장이 목적지
 *  'overshot'    지나침 (stopsPast > 0)
 */
export function tripStatus(idx, routeId, direction, currentStopId, targetStopId) {
  const { dir } = getDir(idx, routeId, direction);
  const c = positionOf(dir, currentStopId, routeId, direction);
  const t = dir.stopIds.indexOf(targetStopId);
  if (t < 0) return { status: 'notOnRoute' };
  if (c < t) return { status: 'ahead', stopsLeft: t - c };
  if (c === t) return { status: 'arrived' };
  return { status: 'overshot', stopsPast: c - t };
}

/** 정류장 고유번호를 표지판처럼 끊어 보여 주기: 11104 → 11-104 */
export function formatArsId(arsId) {
  if (arsId === null || arsId === undefined) return '';
  const s = String(arsId);
  return /^\d{5}$/.test(s) ? `${s.slice(0, 2)}-${s.slice(2)}` : s;
}

/**
 * 정류장 표지판의 방면 표시 (노선별).
 * 이 노선이 여기서 출발하면 '기점 · ○○ 방면', 여기서 끝나면 '종점(하차 전용)', 중간이면 정류장의 toward.
 */
export function towardLabel(idx, stopId, routeId, direction) {
  const s = getStop(idx, stopId);
  const { dir } = getDir(idx, routeId, direction);
  const i = positionOf(dir, stopId, routeId, direction);
  if (i === 0) return `기점 · ${dir.headsign} 방면`;
  if (i === dir.stopIds.length - 1) return '종점(하차 전용)';
  return s.toward ?? `${dir.headsign} 방면`;
}

/** 정류장 표지판 노선도: 이번 정류장부터 종점까지 이름 목록 */
export function routeMapFrom(idx, routeId, direction, stopId) {
  const { dir } = getDir(idx, routeId, direction);
  const i = positionOf(dir, stopId, routeId, direction);
  return dir.stopIds.slice(i).map((id) => getStop(idx, id).name);
}

/** 길 건너편 정류장 (노선과 무관) */
export function acrossStreetStop(idx, stopId) {
  const s = getStop(idx, stopId);
  return s.pairStopId ? getStop(idx, s.pairStopId) : null;
}

/**
 * 길 건너편 정류장에서 같은 번호 버스를 타면 어디로 가는가 (3단계 반대 방향 함정용)
 * 건너편이 그 방향의 종점(하차 전용)이면 탈 수 없으므로 null
 */
export function sameRouteAcrossStreet(idx, routeId, direction, stopId) {
  const s = getStop(idx, stopId);
  if (!s.pairStopId) return null;
  const opp = oppositeDirection(direction);
  const { dir } = getDir(idx, routeId, opp);
  const i = dir.stopIds.indexOf(s.pairStopId);
  if (i < 0 || i === dir.stopIds.length - 1) return null;
  return { stopId: s.pairStopId, direction: opp, headsign: dir.headsign };
}

/** 지금 정류장에서 목적지로 바로 가는 버스 (함정 정류장에 일찍 내렸을 때 대처 판정용) */
export function findDirectRoutes(idx, fromStopId, toStopId) {
  return routesAtStop(idx, fromStopId).filter((x) => goesFromTo(idx, x.routeId, x.direction, fromStopId, toStopId));
}

/**
 * n분 뒤 이 정류장에 오는 버스는 지금 몇 정거장 전에 있나 (도착 안내 전광판 "3분 후 (2정거장 전)")
 * 기점에서 아직 안 떠났으면 그 정류장의 위치(기점부터 정거장 수)를 돌려준다.
 */
export function stopsAwayFor(idx, routeId, direction, stopId, etaMinutes) {
  const { dir } = getDir(idx, routeId, direction);
  const pos = positionOf(dir, stopId, routeId, direction);
  const cum = cumulative(dir);
  const busAt = cum[pos] - etaMinutes; // 기점 출발 뒤 지난 시간
  if (busAt < 0) return pos;
  let busPos = 0;
  for (let i = 0; i <= pos; i++) if (cum[i] <= busAt) busPos = i;
  return Math.max(0, pos - busPos);
}

/** 출근 시간대(07:00 이상 09:00 미만)면 peak 배차 간격 */
export function headwayAt(idx, routeId, minuteOfDay) {
  const r = idx.route.get(routeId);
  if (!r) throw new Error(`노선 '${routeId}' 없음`);
  const peak = minuteOfDay >= 7 * 60 && minuteOfDay < 9 * 60;
  return peak ? r.headway.peak : r.headway.offPeak;
}

/**
 * 기점 출발 시각표 (첫차부터 막차까지, 배차 간격대로). 결정론적이다.
 * offsetMinutes: 노선마다 출발 시각을 조금 어긋나게 하고 싶을 때 (판 생성기에서 시드로 정함)
 */
export function departuresFromOrigin(idx, routeId, { offsetMinutes = 0 } = {}) {
  const r = idx.route.get(routeId);
  if (!r) throw new Error(`노선 '${routeId}' 없음`);
  const first = parseTime(r.firstBus) + offsetMinutes;
  const last = parseTime(r.lastBus);
  const out = [];
  for (let t = first; t <= last; t += headwayAt(idx, routeId, t)) out.push(t);
  return out;
}

/**
 * 정류장 도착 안내 전광판(BIT): 이 정류장에서 탈 수 있는 버스들이 몇 분 뒤 오는지.
 * 기점 출발 시각표 + 기점에서 이 정류장까지 걸리는 시간으로 계산 → "3분 후"였던 버스는 3분 뒤 정말 온다.
 * 반환: [{ routeId, direction, number, headsign, busType, etaMinutes, arrivalMinute, stopsAway, status }] (도착 빠른 순)
 *   status: 'arriving'(곧 도착, 1분 이하) | 'minutes'(n분 후) | 'atOrigin'(기점에서 출발 대기)
 * options.delayByRoute: { routeId: 분 } 사건(delayBus) 반영
 * options.offsets: { routeId: 분 } 노선별 출발 어긋남
 */
export function arrivalsAtStop(idx, stopId, minuteOfDay, { perRoute = 2, delayByRoute = {}, offsets = {} } = {}) {
  const rows = [];
  for (const x of routesAtStop(idx, stopId)) {
    const { dir } = getDir(idx, x.routeId, x.direction);
    const cum = cumulative(dir);
    const pos = dir.stopIds.indexOf(stopId);
    const toHere = cum[pos];
    const delay = delayByRoute[x.routeId] ?? 0;
    const deps = departuresFromOrigin(idx, x.routeId, { offsetMinutes: offsets[x.routeId] ?? 0 });
    let count = 0;
    for (const dep of deps) {
      const arrival = dep + toHere + delay;
      if (arrival < minuteOfDay) continue;
      const eta = arrival - minuteOfDay;
      // 버스가 지금 어디쯤 있나: 기점 출발 후 지난 시간으로 몇 정류장 전인지 계산
      const elapsed = minuteOfDay - dep - delay;
      let busPos = -1;
      if (elapsed >= 0) for (let i = 0; i < cum.length && cum[i] <= elapsed; i++) busPos = i;
      const stopsAway = busPos < 0 ? pos : Math.max(0, pos - busPos);
      const status = elapsed < 0 ? 'atOrigin' : eta <= 1 ? 'arriving' : 'minutes';
      rows.push({ ...x, etaMinutes: eta, arrivalMinute: arrival, stopsAway, status });
      if (++count >= perRoute) break;
    }
  }
  return rows.sort((a, b) => a.etaMinutes - b.etaMinutes || a.number.localeCompare(b.number));
}
