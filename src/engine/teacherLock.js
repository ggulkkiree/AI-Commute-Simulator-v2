// 교사 잠금 (M2 검토 반영: PIN + 분실 대책)
// - PIN은 4자리 숫자. 기기에는 원문 대신 해시로 저장 (학생이 저장값을 들여다봐도 바로 안 보이게. 보안 장치는 아님)
// - 처음 PIN을 만들 때 6자리 복구 번호를 한 번 보여 준다 → PIN을 잊으면 복구 번호로 새 PIN
// - 5번 틀리면 30초 쉬기

export const PIN_LENGTH = 4;
export const MAX_ATTEMPTS = 5;
export const LOCKOUT_MS = 30_000;

export function hashCode(text) {
  let h = 2166136261 >>> 0;
  const s = `haessal:${text}`;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 16777619) >>> 0;
  }
  return h.toString(36);
}

export const isValidPin = (pin) => typeof pin === 'string' && new RegExp(`^\\d{${PIN_LENGTH}}$`).test(pin);

/** 너무 쉬운 PIN 거르기 (0000, 1234 등) */
export function isWeakPin(pin) {
  if (!isValidPin(pin)) return true;
  if (/^(\d)\1+$/.test(pin)) return true;
  const asc = '0123456789';
  const desc = '9876543210';
  return asc.includes(pin) || desc.includes(pin);
}

/** 복구 번호 6자리 (rng: 0~1 함수) */
export function makeRecoveryCode(rng = Math.random) {
  let s = '';
  for (let i = 0; i < 6; i++) s += Math.floor(rng() * 10);
  return s;
}

/** PIN 만들기 → 새 device와 (한 번만 보여 줄) 복구 번호 */
export function setPin(device, pin, rng = Math.random) {
  if (!isValidPin(pin)) throw new Error('PIN은 숫자 4자리');
  const recoveryCode = makeRecoveryCode(rng);
  return { device: { ...device, pinHash: hashCode(pin), recoveryHash: hashCode(recoveryCode) }, recoveryCode };
}

export const hasPin = (device) => Boolean(device?.pinHash);
export const checkPin = (device, pin) => hasPin(device) && hashCode(pin) === device.pinHash;
export const checkRecovery = (device, code) => Boolean(device?.recoveryHash) && hashCode(code) === device.recoveryHash;

/** 틀린 횟수·쉬는 시간 관리 (순수 상태 전이) */
export function registerAttempt(lock, ok, now) {
  if (ok) return { fails: 0, until: 0 };
  const fails = (lock?.fails ?? 0) + 1;
  return fails >= MAX_ATTEMPTS ? { fails: 0, until: now + LOCKOUT_MS } : { fails, until: lock?.until ?? 0 };
}
export const lockedFor = (lock, now) => Math.max(0, (lock?.until ?? 0) - now);
