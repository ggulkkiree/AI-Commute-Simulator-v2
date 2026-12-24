/**
 * 오픈월드 해금 진행 (통합 단계 무오류 판 세기)
 * - 기록 순서와 상관없이 시각(at) 순으로 봄
 * - 한 번 조건을 채우면 뒤에 실수해도 다시 잠기지 않음 (unlocked 유지)
 * - 선생님이 '기록에서 제외'한 판(excluded), 필수 장면을 건너뛴 판(isFullSequence=false)은 아예 세지 않음
 * @param history 학생 기록 [{ at, targetId, level, support, companyId, errorFree, isFullSequence, excluded }]
 * @param rule    practice.unlockRule
 * @returns { passes, companies: [...], unlocked }
 */
export function unlockProgress(history, rule) {
  const tries = [...history]
    .filter((h) => !h.excluded && h.targetId === rule.targetId && h.level >= rule.minLevel && rule.support.includes(h.support)
      && (!rule.requireFullSequence || h.isFullSequence))
    .sort((a, b) => (a.at ?? 0) - (b.at ?? 0));
  const need = (list) => list.length >= rule.passes && new Set(list.map((h) => h.companyId)).size >= (rule.distinctCompanies ?? 1);
  let counted = [];
  let unlocked = false;
  for (const h of tries) {
    if (h.errorFree) counted.push(h);
    else if (rule.mode === 'consecutive') counted = []; // 연속: 실수하면 처음부터
    if (need(counted)) unlocked = true;
  }
  return { passes: counted.length, companies: [...new Set(counted.map((h) => h.companyId))], unlocked };
}
