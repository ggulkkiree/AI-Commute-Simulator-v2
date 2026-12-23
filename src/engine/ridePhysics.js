// 버스 안의 흔들림 계산 — native/ride_physics.cpp 와 같은 식 (wasm을 못 여는 곳에서 대신 씀)
// 두 판의 결과가 같은지 tests/engine/ridePhysics.test.js 에서 확인하므로, 식을 바꾸면 C++도 함께 바꾸고 native/build_ride.ps1 을 다시 돌릴 것
// 결과 out: [들썩, 앞뒤, 좌우, 머리 옆·위·앞, 그다음 손잡이·사람마다 앞뒤 각·좌우 각] (m·rad. 앞뒤 각은 + 가 앞쪽)
export const MAX = 12;
const H = 1 / 240;
const G = 9.81;
const CRUISE = 11;
const clamp = (x, m) => (x > m ? m : x < -m ? -m : x);
const sine = (x) => { const q = x * x; return x * (1 - (q / 6) * (1 - (q / 20) * (1 - (q / 42) * (1 - q / 72)))); };
const cosine = (x) => { const q = x * x; return 1 - (q / 2) * (1 - (q / 12) * (1 - (q / 30) * (1 - q / 56))); };

/** 자바스크립트 판. wasm 판(loadRidePhysics)과 쓰는 법이 같음: reset · cruise · kick · step → out */
export function createRidePhysics() {
  const out = new Float64Array(6 + MAX * 2);
  const body = [0, 0, 0]; const bodyV = [0, 0, 0];
  const head = [0, 0, 0]; const headV = [0, 0, 0];
  const ang = Array.from({ length: MAX }, () => [0, 0]);
  const angV = Array.from({ length: MAX }, () => [0, 0]);
  let accel = 0; let lastV = 0; let road = 0; let drift = 0; let toBump = 20; let left = 0;
  let straps = 0; let people = 0; let seed = 1;
  const rnd = () => { seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0; return (seed >>> 8) / 16777216; };
  const spring = (x, v, k, w, z, push) => { v[k] += (push - w * w * x[k] - 2 * z * w * v[k]) * H; x[k] += v[k] * H; };

  function tick(v) {
    const run = clamp(v / CRUISE, 1.4);
    const a = (v - lastV) / H; lastV = v;
    accel += (clamp(a, 9) - accel) * (H * 14);
    road += ((rnd() - 0.5) * 9 * run - road) * (H * 22);
    drift += ((rnd() - 0.5) * 30 * run - drift) * (H * 1.6);
    let bump = 0;
    toBump -= v * H;
    if (toBump <= 0) { toBump = 16 + rnd() * 34; bump = -0.10 * run; }

    bodyV[0] += bump;
    spring(body, bodyV, 0, 8.2, 0.26, road * 1.1);
    spring(body, bodyV, 1, 5.6, 0.30, accel * 0.19 + bump * 1.2);
    spring(body, bodyV, 2, 5.0, 0.24, drift * 0.16 + road * 0.05);

    const lat = drift * 0.55 - body[2] * G;
    headV[1] += bump * 0.55;
    spring(head, headV, 0, 5.2, 0.42, -lat * 0.40);
    spring(head, headV, 1, 9.0, 0.34, -bodyV[0] * 5);
    spring(head, headV, 2, 4.4, 0.46, -accel * 0.42);

    for (let i = 0; i < straps; i += 1) {
      const L = 0.24 + 0.025 * (i % 4);
      const q = ang[i]; const w = angV[i];
      w[0] += (-(G / L) * sine(q[0]) - (accel / L) * cosine(q[0]) - 1.25 * w[0] + bodyV[1] * 1.5) * H;
      w[1] += (-(G / L) * sine(q[1]) - (lat / L) * cosine(q[1]) - 1.15 * w[1] + road * (0.7 + 0.12 * (i % 3))) * H;
      q[0] = clamp(q[0] + w[0] * H, 1.1);
      q[1] = clamp(q[1] + w[1] * H, 1.1);
    }
    for (let j = 0; j < people; j += 1) {
      const q = ang[straps + j]; const w = angV[straps + j];
      const stiff = 4.6 + 0.5 * (j % 3);
      spring(q, w, 0, stiff, 0.36, -accel * (0.62 + 0.08 * (j % 2)) + bodyV[1] * 1.2);
      spring(q, w, 1, stiff * 0.92, 0.32, -lat * 0.50 + road * 0.10);
      q[0] = clamp(q[0], 0.5); q[1] = clamp(q[1], 0.5);
    }
  }

  return {
    kind: 'js',
    out,
    reset(nStraps, nPeople, s = 1) {
      straps = Math.max(0, Math.min(MAX, nStraps)); people = Math.max(0, Math.min(MAX - straps, nPeople));
      seed = s >>> 0; accel = 0; lastV = 0; road = 0; drift = 0; left = 0; toBump = 20;
      for (const x of [body, bodyV, head, headV, ...ang, ...angV]) x.fill(0);
      out.fill(0);
    },
    cruise(v) { lastV = v; },
    kick(power = 1) {
      headV[2] += 0.9 * power; headV[1] -= 0.25 * power; bodyV[1] -= 0.10 * power;
      for (let i = 0; i < straps; i += 1) angV[i][0] += 3.2 * power;
      for (let j = 0; j < people; j += 1) angV[straps + j][0] += 0.8 * power;
    },
    step(v, dt) {
      left += dt > 0.25 ? 0.25 : dt < 0 ? 0 : dt;
      const n = Math.trunc(left / H + 1e-9);
      const from = lastV;
      for (let i = 1; i <= n; i += 1) tick(from + ((v - from) * i) / n);
      left -= n * H;
      for (let i = 0; i < 3; i += 1) { out[i] = body[i]; out[3 + i] = head[i]; }
      for (let i = 0; i < straps + people; i += 1) { out[6 + i * 2] = ang[i][0]; out[7 + i * 2] = ang[i][1]; }
      return out;
    },
  };
}

/** wasm 바이트 → 같은 모양의 계산기 */
export async function ridePhysicsFrom(bytes) {
  const { instance } = await WebAssembly.instantiate(bytes, {});
  const x = instance.exports;
  const at = x.step(0, 0);
  const view = () => new Float64Array(x.memory.buffer, at, 6 + MAX * 2);
  let out = view();
  return {
    kind: 'wasm',
    get out() { return out; },
    reset(a, b, s = 1) { x.reset(a, b, s >>> 0); },
    cruise: (v) => x.cruise(v),
    kick: (power = 1) => x.kick(power),
    step(v, dt) { x.step(v, dt); if (!out.length) out = view(); return out; },
  };
}

/** C++ 판을 열고, 안 되면 자바스크립트 판 */
export async function loadRidePhysics(url) {
  try {
    const res = await fetch(url);
    if (!res.ok) throw new Error(String(res.status));
    return await ridePhysicsFrom(await res.arrayBuffer());
  } catch { return createRidePhysics(); }
}
