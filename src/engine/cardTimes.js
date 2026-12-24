/** 5분 단위로 내림 */
export const floor5 = (m) => Math.floor(m / 5) * 5;
/** 학생에게 보이는 일어날 시각·나갈 시각 (5분 단위): 계획 카드·알람·내 카드가 모두 이것을 씀 */
export function cardTimes(plan) {
  const leave = floor5(plan.leaveHome);
  return { leave, wake: plan.routineMinutes == null ? floor5(plan.wakeUp) : floor5(leave - plan.routineMinutes) };
}
