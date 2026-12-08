// 숫자 범위 고치기 (records.js·openWorld.js 공용 — 순환 import 방지로 따로 둠)
// 주의: Number(null) === 0, Number('') === 0, Number(false) === 0 → 빈 값이 0(무음)이 되지 않도록 먼저 거른다 (M2 결과 검토)
export const clamp = (v, lo, hi, d) => {
  if (v === null || v === undefined || v === '' || typeof v === 'boolean') return d;
  const n = Number(v);
  return Number.isFinite(n) ? Math.min(hi, Math.max(lo, n)) : d;
};
