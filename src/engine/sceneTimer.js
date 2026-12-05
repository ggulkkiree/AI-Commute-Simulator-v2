// 장면 타이머 (M3 계획·검토 반영) — 실제 초 단위, 순수 함수
// - 버스 정차 시간, 정류장 사이 진행처럼 '이 안에 정해야 하는' 시간을 잰다.
// - 일시정지하면 멈춘다. 되묻기·힌트·카드 보기 중에도 멈춘다(hold).
// - 학생 타이밍 여유: normal / slow(1.6배) / unlimited(제한 없음: durationMs = null)
// - Infinity 대신 null을 쓴다 (이어하기 JSON 저장 때 Infinity → null로 깨지는 문제)
// - 한 번에 흐르는 시간(dt)은 최대 100ms로 자른다 (화면 잠금·탭 전환 뒤 한 번에 만료되는 것 방지)

export const BASE_DURATIONS = {
  dwell: 12_000,        // 버스 정차 (타요/보내요 정하기)
  betweenStops: 13_000, // 버스 안 정류장 사이
};
export const SLOW_FACTOR = 1.6;
export const MAX_DT = 100;
export const MIN_AFTER_SPEECH = 5_000; // 안내 방송이 끝난 뒤 최소 판단 여유
export const MIN_AFTER_RESUME = 4_000; // 멈췄다 다시 시작한 뒤 최소 여유

export function durationFor(kind, timing = 'normal') {
  if (timing === 'unlimited') return null;
  const base = BASE_DURATIONS[kind];
  if (base === undefined) throw new Error(`타이머 종류 '${kind}' 모름`);
  return timing === 'slow' ? Math.round(base * SLOW_FACTOR) : base;
}

/** 새 타이머 */
export function startTimer(kind, timing = 'normal') {
  return { kind, durationMs: durationFor(kind, timing), elapsedMs: 0, paused: false, holds: 0, done: false };
}

/** 시간 흐르기. paused이거나 hold 중이면 멈춤 */
export function advance(t, dtMs) {
  if (t.done || t.paused || t.holds > 0 || t.durationMs === null) return t;
  const dt = Math.max(0, Math.min(MAX_DT, dtMs));
  const elapsedMs = t.elapsedMs + dt;
  return { ...t, elapsedMs, done: elapsedMs >= t.durationMs };
}

export const pauseTimer = (t) => ({ ...t, paused: true });

/** 다시 시작: 남은 시간이 너무 짧으면 최소 여유를 보장 */
export function resumeTimer(t, minRemainingMs = MIN_AFTER_RESUME) {
  return ensureRemaining({ ...t, paused: false }, minRemainingMs);
}

/** 되묻기·힌트·카드 보기: 여러 개가 겹쳐도 모두 끝나야 다시 흐름 */
export const holdTimer = (t) => ({ ...t, holds: t.holds + 1 });
export function releaseTimer(t, minRemainingMs = MIN_AFTER_RESUME) {
  return ensureRemaining({ ...t, holds: Math.max(0, t.holds - 1) }, minRemainingMs);
}

/** 남은 시간이 최소 ms 이상이 되도록 (예: 안내 방송이 끝난 직후 5초 보장) */
export function ensureRemaining(t, minMs) {
  if (t.done || t.durationMs === null) return t;
  const remain = t.durationMs - t.elapsedMs;
  if (remain >= minMs) return t;
  return { ...t, elapsedMs: Math.max(0, t.durationMs - minMs) };
}

export function remainingMs(t) {
  return t.durationMs === null ? null : Math.max(0, t.durationMs - t.elapsedMs);
}

/** 게이지용 0~1 (제한 없음이면 null) */
export function progress(t) {
  return t.durationMs === null ? null : Math.min(1, t.elapsedMs / t.durationMs);
}

/** 이어하기 복원: 그 구간 처음부터, 잠시 쉬기 상태로 */
export function restoreTimer(saved, timing) {
  return { ...startTimer(saved?.kind ?? 'dwell', timing), paused: true };
}
