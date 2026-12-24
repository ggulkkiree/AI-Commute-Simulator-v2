// 횡단보도 앞을 지나는 차들 — 순수 계산 (three.js 없음)
// 자리(m): x = 내 오른쪽, z = 길 건너 쪽. 나는 z = 0에 서서 길을 바라봄
// - 실제 4차로 너비. 우측통행이라 가까운 두 차로는 왼쪽 → 오른쪽, 먼 두 차로는 오른쪽 → 왼쪽
// - 차는 앞차와 간격을 지키며 달리고, hold(곧 초록불·초록불)면 정지선에 섬. 이미 못 설 만큼 가까운 차는 지나감

export const LANE = 3.25;
export const ROAD = { near: 3.6, far: 3.6 + LANE * 4 };                          // 길의 앞 끝과 건너편 끝
export const CROSSWALK = { half: 2.6, stop: 4.3 };                               // 횡단보도 반 너비, 정지선까지
export const LANES = [0, 1, 2, 3].map((i) => ({ z: ROAD.near + LANE * (i + .5), dir: i < 2 ? 1 : -1 }));

const V0 = [10.2, 11, 11, 10.2]; // 차로마다 달리는 빠르기 (m/s)
const ACC = 2.6; const BRAKE = 4.2; const HARD = 6.6; const GAP = 2.4; const HEAD = 1.0;
const EDGE = 34;                 // 이만큼 멀어지면 뒤로 돌아가 다시 옴
export const SIZES = { hatch: 4.04, sedan: 4.64, van: 4.84, truck: 4.95 };

/** 늘 같은 순서로 나오는 0~1 수 */
export function dice(seed) { let r = seed; return () => { r = (r * 16807 + 11) % 2147483647; return r / 2147483647; }; }

const FLEET = [['sedan', 1], ['hatch', 2], ['truck', 0], ['van', 3], ['hatch', 0], ['sedan', 4], ['van', 1], ['hatch', 5], ['sedan', 0], ['sedan', 6]];

/** 차들을 길에 놓음. front = 달리는 쪽으로 잰 앞 끝 자리 (횡단보도 가운데가 0) */
export function makeTraffic(seed = 5) {
  const rnd = dice(seed); const cars = []; let k = Math.floor(rnd() * FLEET.length);
  LANES.forEach((lane, i) => {
    let at = EDGE - rnd() * 12;
    while (at > -EDGE) {
      const [kind, tint] = FLEET[k % FLEET.length]; k += 1;
      cars.push({ id: cars.length, lane: i, kind, tint, taxi: tint === 6, len: SIZES[kind], front: at, v: V0[i], a: 0, roll: rnd() * 6 });
      at -= SIZES[kind] + 8 + rnd() * 13;
    }
  });
  return { cars, rnd };
}

/** dt초 뒤 (차 자리를 그대로 고침) */
export function stepTraffic(t, dt, hold) {
  for (let i = 0; i < LANES.length; i += 1) {
    const row = t.cars.filter((c) => c.lane === i).sort((a, b) => b.front - a.front);
    row.forEach((c, n) => {
      const lead = row[n - 1];
      let room = lead ? lead.front - lead.len - c.front : Infinity; let dv = lead ? c.v - lead.v : 0;
      const line = -CROSSWALK.stop - c.front;                                    // 정지선까지
      if (hold && line > -.3 && (c.v * c.v) / (2 * Math.max(line, .05)) < HARD) { if (line + GAP * .5 < room) { room = line + GAP * .5; dv = c.v; } }
      const want = GAP + Math.max(0, c.v * HEAD + (c.v * dv) / (2 * Math.sqrt(ACC * BRAKE)));
      const a = ACC * (1 - (c.v / V0[i]) ** 4 - (room === Infinity ? 0 : (want / Math.max(room, .3)) ** 2));
      c.next = Math.max(-HARD, Math.min(ACC, a));
    });
    row.forEach((c) => {
      const v = Math.max(0, c.v + c.next * dt); const go = ((c.v + v) / 2) * dt;
      c.a += ((v - c.v) / Math.max(dt, 1e-4) - c.a) * Math.min(1, dt * 7); c.v = v < .04 && c.next <= 0 ? 0 : v; c.front += go; c.roll += go;
    });
    const last = row.at(-1);
    row.forEach((c) => { if (c.front - c.len > EDGE) { const tail = Math.min(-EDGE, (c === last ? row[0] : last).front - last.len - 7 - t.rnd() * 14); c.front = tail; c.v = V0[i] * .9; } });
  }
}
/** 처음부터 자연스럽게: 미리 몇 초 달려 둠 (초록불이면 벌써 서 있음) */
export function warmTraffic(t, hold, seconds = 14) { for (let i = 0; i < seconds * 30; i += 1) stepTraffic(t, 1 / 30, hold); return t; }

/** 화면에 놓을 자리: 차 가운데 x, 차로 z, 보는 쪽(1 = 오른쪽으로 감) */
export const placeOf = (c) => ({ x: LANES[c.lane].dir * (c.front - c.len / 2), z: LANES[c.lane].z, dir: LANES[c.lane].dir });
/** 지금 횡단보도 위를 지나는 차가 있나 */
export const onCrosswalk = (t) => t.cars.some((c) => c.front > -CROSSWALK.half && c.front - c.len < CROSSWALK.half);
