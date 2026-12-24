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
