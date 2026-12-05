// 시드 기반 난수 (ARCHITECTURE: 같은 시드 → 같은 판 생성. 재현 보장은 RunSpec 스냅샷이 맡음)

/** 문자열/숫자 시드를 32비트 정수로 바꾼다. */
export function hashSeed(seed) {
  const s = String(seed);
  let h = 2166136261 >>> 0;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 16777619) >>> 0;
  }
  return h >>> 0;
}

/** mulberry32: 작고 빠른 시드 난수. 0 이상 1 미만을 돌려주는 함수를 만든다. */
export function createRng(seed) {
  let a = hashSeed(seed);
  return function next() {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** 0 이상 max 미만 정수 */
export function randInt(rng, max) {
  return Math.floor(rng() * max);
}

/** 배열에서 하나 고르기 */
export function pick(rng, list) {
  if (!list.length) throw new Error('pick: 빈 배열');
  return list[randInt(rng, list.length)];
}

/** 원본을 바꾸지 않고 섞은 새 배열 (Fisher–Yates) */
export function shuffle(rng, list) {
  const a = [...list];
  for (let i = a.length - 1; i > 0; i--) {
    const j = randInt(rng, i + 1);
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

/** 겹치지 않게 n개 고르기 */
export function sample(rng, list, n) {
  return shuffle(rng, list).slice(0, Math.min(n, list.length));
}

/** 새 판 시드 만들기 (기록에 저장됨) */
export function newSeed() {
  return `${Date.now().toString(36)}-${Math.floor(Math.random() * 1e9).toString(36)}`;
}
