// 화면 전환 직후 '관통 터치' 막기 (M2 검토 반영: 전환 직후 400ms 전역 입력 가드)
// 이전 화면에서 누른 손가락이 새 화면 버튼을 바로 누르는 일을 막는다.
let guardUntil = 0;
const now = () => (typeof performance !== 'undefined' ? performance.now() : Date.now());

export function guardInput(ms = 400, at = now()) {
  guardUntil = Math.max(guardUntil, at + ms);
}

export function isInputGuarded(at = now()) {
  return at < guardUntil;
}

export function resetInputGuard() {
  guardUntil = 0;
}

/** 연타 방지: 마지막으로 받아들인 시각에서 debounceMs가 지나야 다시 받아들인다 */
export function createPressGate(debounceMs = 700) {
  let last = -Infinity;
  return function accept(at = now()) {
    if (isInputGuarded(at)) return false;
    if (at - last < debounceMs) return false;
    last = at;
    return true;
  };
}
