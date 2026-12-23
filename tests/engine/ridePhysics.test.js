import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { createRidePhysics, ridePhysicsFrom } from '../../src/engine/ridePhysics.js';

const CRUISE = 11;
const wasm = async () => ridePhysicsFrom(await readFile(new URL('../../public/wasm/ride.wasm', import.meta.url)));
/** sec초 동안 60번씩 나눠서. speed(t) = 그때 빠르기 */
function run(p, sec, speed, each) {
  for (let i = 1; i <= sec * 60; i += 1) { p.step(speed(i / 60), 1 / 60); each?.(p.out, i / 60); }
}

test('C++(wasm)와 자바스크립트 판의 결과가 같다', async () => {
  const a = await wasm(); const b = createRidePhysics();
  assert.equal(a.kind, 'wasm');
  for (const p of [a, b]) p.reset(8, 3, 7);
  const speed = (t) => (t < 4 ? (CRUISE * t) / 4 : t < 9 ? CRUISE : Math.max(0, CRUISE - 5 * (t - 9)));
  for (let i = 1; i <= 14 * 60; i += 1) {
    if (i === 300) { a.kick(1); b.kick(1); }
    a.step(speed(i / 60), 1 / 60); b.step(speed(i / 60), 1 / 60);
    for (let k = 0; k < a.out.length; k += 1) assert.ok(Math.abs(a.out[k] - b.out[k]) < 1e-9, `${i}번째 ${k}: ${a.out[k]} ≠ ${b.out[k]}`);
  }
});

test('서면 손잡이와 사람이 앞으로, 출발하면 뒤로 쏠린다', () => {
  const p = createRidePhysics();
  p.reset(2, 2, 3);
  let back = 0;
  run(p, 2.2, (t) => Math.min(CRUISE, 5 * t), (o) => { back = Math.min(back, o[6]); });
  assert.ok(back < -0.2, `출발: ${back}`);
  run(p, 8, () => CRUISE);
  let strap = 0; let person = 0; let head = 0;
  run(p, 2.2, (t) => Math.max(0, CRUISE - 5 * t), (o) => { strap = Math.max(strap, o[6]); person = Math.max(person, o[10]); head = Math.max(head, o[5]); });
  assert.ok(strap > 0.25 && strap < 1.1, `손잡이: ${strap}`);
  assert.ok(person > 0.06 && person < 0.5, `사람: ${person}`);
  assert.ok(head > 0.05 && head < 0.4, `내 머리: ${head}`);
});

test('버스가 서 있으면 흔들림이 잦아들어 멈춘다', () => {
  const p = createRidePhysics();
  p.reset(4, 3, 11);
  run(p, 5, () => CRUISE);
  run(p, 14, () => 0);
  for (const x of p.out) assert.ok(Math.abs(x) < 0.004, String(x));
});

test('달리는 중에는 조금씩만 흔들린다 (어지럽지 않게)', () => {
  const p = createRidePhysics();
  p.reset(6, 3, 5);
  p.cruise(CRUISE);
  let pitch = 0; let head = 0; let person = 0;
  run(p, 40, () => CRUISE, (o) => { pitch = Math.max(pitch, Math.abs(o[1])); head = Math.max(head, Math.abs(o[3]), Math.abs(o[4])); person = Math.max(person, Math.abs(o[18]), Math.abs(o[19])); });
  assert.ok(pitch < 0.012, `앞뒤 기울기 ${pitch}`);
  assert.ok(head < 0.03, `머리 ${head}`);
  assert.ok(person < 0.08, `사람 ${person}`);
});

test('화면이 느려도(20번/초) 빠를 때(60번/초)와 거의 같다', () => {
  const a = createRidePhysics(); const b = createRidePhysics();
  a.reset(3, 2, 9); b.reset(3, 2, 9);
  const speed = (t) => Math.max(0, CRUISE - 4 * t);
  a.cruise(CRUISE); b.cruise(CRUISE);
  for (let i = 1; i <= 180; i += 1) a.step(speed(i / 60), 1 / 60);
  for (let i = 1; i <= 60; i += 1) b.step(speed(i / 20), 1 / 20);
  a.out.forEach((x, i) => assert.ok(Math.abs(x - b.out[i]) < 0.03, `${i}: ${x} / ${b.out[i]}`));
});
