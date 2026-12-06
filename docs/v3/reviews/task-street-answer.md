E3 Lv.3('차와 공사')용 순수 로직 엔진과 `node:test` 테스트입니다. `Math.random`·`Date` 없이 `t`(초)와 `random.js`의 시드 난수만 사용합니다.

### src/engine/street.js
```js
import { createRng, randInt, pick } from './random.js';
import { buildGraph, shortestPath } from './mapGraph.js';

const APPROACH_END = 0.15;
const DANGER_END = 0.80;
const BLOCK_SEC = 1.5;
const NO_LOOK_SEC = 0.5;
const SAFE_EPS = 0.01;
const FP_EPS = 1e-9;

const DIRS = ['L', 'R'];
const KINDS = ['car', 'bus', 'truck'];

const round1 = (v) => Math.round(v * 10) / 10;
const round3 = (v) => Math.round(v * 1000) / 1000;

export function unsignalizedCrosswalks(map) {
  return (map.edges || [])
    .filter((e) => e.kind === 'crosswalk' && !e.signal)
    .map((e) => e.id);
}

// ① 차량 통행 (traffic)

export function planTraffic({ crosswalkIds = [], level = 'na', seed = 1, durationSec = 300 }) {
  const rng = createRng(seed);
  const plan = {};

  for (const cwId of crosswalkIds) {
    const list = [];
    let t = 2 + randInt(rng, 3);
    let seq = 1;

    while (t < durationSec) {
      const passSec = (25 + randInt(rng, 11)) / 10; // 2.5 ~ 3.5초
      const dir = pick(rng, DIRS);
      const first = {
        carId: `${cwId}-c${seq++}`,
        enterAt: round1(t),
        passSec,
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
            passSec: (25 + randInt(rng, 11)) / 10,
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
