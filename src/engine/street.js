import { createRng, randInt, pick } from './random.js';

const APPROACH_END = 0.15;
const DANGER_END = 0.80;
const SAFE_EPS = 0.01;
const FP_EPS = 1e-9;

const DIRS = ['L', 'R'];
const PASS_SEC = 3;                 // 차가 횡단보도 앞 REACH에서 뒤 REACH까지 지나는 시간. 한 길의 차는 모두 같은 빠르기 → 앞차와 겹치지 않음
const REACH = 16;                   // m
const SPEED = (2 * REACH) / PASS_SEC;
const KINDS = ['car', 'bus', 'truck'];

const round1 = (v) => Math.round(v * 10) / 10;
const round3 = (v) => Math.round(v * 1000) / 1000;

// ① 차량 통행 (traffic)

export function planTraffic({ crosswalkIds = [], level = 'na', seed = 1, durationSec = 300 }) {
  const rng = createRng(seed);
  const plan = {};

  for (const cwId of crosswalkIds) {
    const list = [];
    let t = 2 + randInt(rng, 3);
    let seq = 1;

    while (t < durationSec) {
      const dir = pick(rng, DIRS);
      const first = {
        carId: `${cwId}-c${seq++}`,
        enterAt: round1(t),
        passSec: PASS_SEC,
        dir,
        kind: pick(rng, KINDS),
      };
      list.push(first);

      let last = first;
      if (level === 'ga' && randInt(rng, 10) < 3) {
        const secondEnter = round1(first.enterAt + 1);
        if (secondEnter < durationSec) {
          const second = {
            carId: `${cwId}-c${seq++}`,
            enterAt: secondEnter,
            passSec: PASS_SEC,
            dir,
            kind: pick(rng, KINDS),
          };
          list.push(second);
          last = second;
        }
      }

      const gap = level === 'da'
        ? (80 + randInt(rng, 41)) / 10  // 8.0 ~ 12.0초
        : (40 + randInt(rng, 51)) / 10; // 4.0 ~ 9.0초
      t = round1(last.enterAt + last.passSec + gap);
    }

    plan[cwId] = list;
  }

  return plan;
}

/**
 * 신호 없는 길 하나: 같은 차들이 그 길의 횡단보도를 차례로 지나감 (횡단보도마다 따로 만들면 차끼리, 차와 사람이 겹침)
 * crosswalks = [{ id, at }] (at = 길을 따라 잰 자리 m). 첫 번째 횡단보도의 일정이 기준. dir 'L' = at이 커지는 쪽으로 감
 */
export function planRoad({ road, crosswalks, ...rest }) {
  if (!crosswalks.length) return null;
  const [first, ...more] = crosswalks;
  const plan = planTraffic({ crosswalkIds: [first.id], ...rest });
  for (const c of more) plan[c.id] = plan[first.id].map((x) => ({ ...x, enterAt: x.enterAt + ((c.at - first.at) / SPEED) * (x.dir === 'L' ? 1 : -1) })).sort((a, b) => a.enterAt - b.enterAt);
  return { road, at: first.at, plan, cars: plan[first.id] };
}
/** 그 길의 [from, to] 구간에 지금 있는 차들: at = 차 가운데의 자리, dir ±1, roll = 굴러온 거리 (m) */
export function carsOnRoad(stream, t, [from, to]) {
  return stream.cars.map((c) => { const gone = (t - c.enterAt) * SPEED; const dir = c.dir === 'L' ? 1 : -1; return { id: c.carId, kind: c.kind, dir, at: stream.at + dir * (gone - REACH), roll: gone + 200 }; }).filter((c) => c.at > from && c.at < to);
}

export function carState(plan, crosswalkId, t) {
  const schedule = (plan && plan[crosswalkId]) || [];
  const cars = [];
  let danger = false;
  let approaching = false;

  for (const c of schedule) {
    const p = (t - c.enterAt) / c.passSec;
    if (p >= -FP_EPS && p <= 1 + FP_EPS) {
      const clamped = Math.min(1, Math.max(0, p));
      cars.push({ carId: c.carId, progress: clamped, dir: c.dir, kind: c.kind });
      if (p < APPROACH_END - FP_EPS) {
        approaching = true;
        danger = true;
      } else if (p <= DANGER_END + FP_EPS) {
        danger = true;
      }
    }
  }

  if (!danger) {
    return { danger: false, cars, nextSafeAt: t, approaching: false };
  }

  const intervals = schedule
    .map((c) => [c.enterAt, c.enterAt + DANGER_END * c.passSec])
    .sort((a, b) => a[0] - b[0]);

  let end = t;
  for (const [start, finish] of intervals) {
    if (start <= t + FP_EPS && finish >= t - FP_EPS && finish > end) {
      end = finish;
    }
  }
  let merged = true;
  while (merged) {
    merged = false;
    for (const [start, finish] of intervals) {
      if (start <= end + SAFE_EPS + FP_EPS && finish > end) {
        end = finish;
        merged = true;
      }
    }
  }

  return { danger: true, cars, nextSafeAt: round3(end + SAFE_EPS), approaching };
}

export function decideCross(plan, crosswalkId, t) {
  const st = carState(plan, crosswalkId, t);
  if (st.danger) {
    return { ok: false, code: 'cross_while_car', message: '차가 지나갈 때까지 기다려요.' };
  }
  return { ok: true, code: null, message: '안전해요. 건너요.' };
}

/** 지금부터 sec초 동안 이 횡단보도에 차가 안 오나 (힌트가 '지금 건너요' 하고 반짝여도 되는 때) */
export function clearFor(plan, crosswalkId, t, sec) {
  return !(plan?.[crosswalkId] ?? []).some((c) => c.enterAt <= t + sec && c.enterAt + DANGER_END * c.passSec + SAFE_EPS >= t);
}

// ② 공사 길 (construction)

// ③ 채점 어댑터 (fromStreet)

