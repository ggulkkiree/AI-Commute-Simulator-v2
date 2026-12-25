// 길 위의 차들 — 순수 계산 (three.js 없음, tests/scenes/traffic.test.js). 횡단보도 앞·걷는 동네·현관 밖이 모두 이 규칙으로 달림
// - 차는 제 차로 가운데로만 다님(realSize.js roadOf). 앞차와 간격을 지키고, 닫힌 정지선 앞에 섬. 이미 못 설 만큼 가까운 차는 지나감
// - 앞이 막혀 횡단보도 위에 서게 될 것 같으면 정지선에서 기다림 (꼬리물기 안 함)
// - 차로 = { at 길 가운데에서의 자리, dir 가는 쪽(±1), from~to 다니는 구간, speed, lines: [{ id, s, clear }] 정지선과 그 횡단보도를 다 지나는 자리 }. s = 차가 가는 쪽으로 잰 앞 끝의 자리(m)
import { CARS, LANE, roadOf, ZEBRA } from '../../engine/realSize.js';
import { carsOnRoad } from '../../engine/street.js';

const ACC = 2.6; const BRAKE = 4.2; const HARD = 6.6; // 빨라지기·줄이기·가장 세게 줄이기 (m/s²)
const GAP = 2.4; const HEAD = 1;                      // 섰을 때 앞차와의 사이(m), 달릴 때 띄우는 시간(초)
export const FLEET = [['sedan', 1], ['hatch', 2], ['truck', 0], ['van', 3], ['hatch', 0], ['sedan', 4], ['van', 1], ['hatch', 5], ['sedan', 0], ['sedan', 6]]; // [모양, 색], 색 6 = 택시

/** 늘 같은 순서로 나오는 0~1 수 */
export function dice(seed) { let r = seed; return () => { r = (r * 16807 + 11) % 2147483647; return r / 2147483647; }; }

/** 차로마다 차를 놓음. space = 차와 차 사이 [가장 좁게, 더 벌어지는 폭] */
export function makeTraffic(lanes, { seed = 5, space = [8, 13] } = {}) {
  const rnd = dice(seed); let k = Math.floor(rnd() * FLEET.length);
  const t = { rnd, space, lanes: lanes.map((l) => ({ lines: [], ...l, cars: [] })) };
  for (const l of t.lanes) {
    for (let s = l.to - rnd() * 12; s > l.from;) {
      const [kind, tint] = FLEET[k % FLEET.length]; const len = CARS[kind].length; k += 1;
      l.cars.push({ kind, tint, taxi: tint === 6, len, s, v: l.speed, a: 0, roll: rnd() * 6 }); s -= len + space[0] + rnd() * space[1];
    }
  }
  t.cars = t.lanes.flatMap((l) => l.cars.map((c) => Object.assign(c, { lane: l })));
  return t;
}

/** dt초 뒤 (차 자리를 그대로 고침). closed(정지선 id) = 지금 닫혔나 */
export function stepTraffic(t, dt, closed = () => false) {
  for (const l of t.lanes) {
    const row = l.cars.sort((a, b) => b.s - a.s); const lines = l.lines.map((q) => ({ ...q, shut: closed(q.id) }));
    row.forEach((c, i) => {
      const lead = row[i - 1]; let room = lead ? lead.s - lead.len - c.s : Infinity; let dv = lead ? c.v - lead.v : 0;
      const jammed = (q) => lead && lead.s > q.s && lead.v < 4 && lead.s - lead.len - GAP < q.clear + c.len;
      for (const q of lines) { const line = q.s - c.s; if (line > -.3 && (q.shut || jammed(q)) && c.v ** 2 / (2 * Math.max(line, .05)) < HARD && line + GAP - .2 < room) { room = line + GAP - .2; dv = c.v; } }
      const want = GAP + Math.max(0, c.v * HEAD + (c.v * dv) / (2 * Math.sqrt(ACC * BRAKE)));
      c.next = Math.max(-HARD, Math.min(ACC, ACC * (1 - (c.v / l.speed) ** 4 - (room === Infinity ? 0 : (want / Math.max(room, .3)) ** 2))));
    });
    for (const c of row) {
      const v = Math.max(0, c.v + c.next * dt); const go = ((c.v + v) / 2) * dt;
      c.a += ((v - c.v) / Math.max(dt, 1e-4) - c.a) * Math.min(1, dt * 7); c.v = v < .04 && c.next <= 0 ? 0 : v; c.s += go; c.roll += go;
    }
    const last = row.at(-1); // 구간 끝까지 간 차는 맨 뒤로 돌아가 다시 옴
    for (const c of row) if (c.s - c.len > l.to) { const tail = c === last ? row[0] : last; c.s = Math.min(l.from, tail.s - tail.len - t.space[0] - t.rnd() * t.space[1]); c.v = l.speed * .9; break; }
  }
}
/** 처음부터 자연스럽게: 미리 몇 초 달려 둠 (닫힌 정지선에는 벌써 서 있음) */
export function warmTraffic(t, closed, seconds = 14) { for (let i = 0; i < seconds * 30; i += 1) stepTraffic(t, 1 / 30, closed); return t; }
/** 차 가운데의 자리 (길을 따라 잰 수) */
export const middleOf = (c) => c.lane.dir * (c.s - c.len / 2);

// ── 횡단보도 하나 앞 (가운데 = 0) ──
const REACH = 34; // 횡단보도에서 이만큼 멀어지면 뒤로 돌아가 다시 옴
export const crossingLanes = (lanes) => roadOf(lanes).lanes.map((l, i) => ({ ...l, from: -REACH, to: REACH, speed: i % 3 ? 11 : 10.2, lines: [{ id: 'walk', s: -(ZEBRA.half + ZEBRA.clear + ZEBRA.stop + .5), clear: ZEBRA.half }] }));
/** 지금 횡단보도 위에 차가 있나 */
export const onCrosswalk = (t) => t.cars.some((c) => c.s > -ZEBRA.half && c.s - c.len < ZEBRA.half);

// ── 걷는 동네 (townPlan.js의 설계도) ──
/** 사람이 건너는 불이 켜졌거나 곧(정지선에서 사거리를 다 빠져나갈 시간 안에) 켜지면 차는 섬. signal = signals.js의 상태 */
const CLEAR_SEC = 4.4;
export const mustStop = (signal) => Boolean(signal) && (signal.phase !== 'red' || signal.remain <= CLEAR_SEC);
/** 큰길을 오가는 차로들. 정지선의 id = 설계도의 정지선 그 자체 */
export const townLanes = (plan) => plan.roads.filter((r) => r.h && r.lanes >= 4).flatMap((r) => r.section.lanes.map((l, i) => {
  const [from, to] = l.dir > 0 ? r.span : [-r.span[1], -r.span[0]];
  return { ...l, road: r, from, to, speed: 7.6 + (i % 2) * .9, lines: plan.stopLines.filter((q) => q.road === r && q.dir === l.dir).map((q) => ({ id: q, s: q.at, clear: q.clear })) };
}));

/** 신호 없는 작은 길을 지나는 차들(engine/street.js의 일정표 stream)이 지금 있는 자리: 제 차로 가운데, turn = 가는 쪽 */
export function passersAt(plan, stream, t) {
  const r = plan.roads.find((q) => q.id === stream.road);
  return carsOnRoad(stream, t, r.span).map((c) => { const p = r.across((c.dir * LANE) / 2); return { ...c, x: r.h ? c.at : p, y: r.h ? p : c.at, turn: r.h ? (c.dir > 0 ? 0 : Math.PI) : (c.dir * Math.PI) / 2 }; });
}
/** 작은 길의 차가 곧(lead초 안에) 이 사거리를 지나나 → 큰길의 차가 기다려 줌 */
export function crossesSoon(plan, stream, road, t, lead = CLEAR_SEC) {
  const r = plan.roads.find((q) => q.id === stream.road); const [a, b] = [road.mid - road.section.half - 3.5, road.mid + road.section.half + 3.5]; const steps = [0, .25, .5, .75, 1].map((k) => t + k * lead);
  return steps.some((s) => carsOnRoad(stream, s, r.span).some((c) => c.at > a && c.at < b));
}
