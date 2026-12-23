// '땅에서 보기' 시험 (?walk3d=ground)에서만: 처음 배우기 해봇의 '동그라미를 눌러요' 단계를
// 화살표 버튼 안내로 바꾼다. 땅에서 보기에는 끌기·지도 점 누르기가 없고 화면 아래 화살표만 있기 때문.
// 시험이 끝나 정식으로 넣을 때는 이 내용을 data/orientationCoach.js 쪽으로 옮길 것.
export const GROUND_MOVE_MESSAGE = '화살표를 눌러 걸어가요.';
const TAPS = '[data-spot="walk-taps"]';

const mentionsDragOrDots = (text) => typeof text === 'string' && /끌어|하얀 점|동그라미/.test(text);

/** 코치 단계 목록 → 땅에서 보기용 (원본은 바꾸지 않음) */
export function groundCoachSteps(steps) {
  return steps.map((s) => {
    const texts = [s.message, ...Object.values(s.levels ?? {}), ...(s.ladder ?? []).map((r) => r.message)];
    const isMove = s.advance?.event === 'walk:dragStart' || texts.some(mentionsDragOrDots);
    if (!isMove) return s;
    return {
      ...s,
      ...(s.message ? { message: GROUND_MOVE_MESSAGE } : {}),
      levels: null,
      target: TAPS,
      ladder: s.ladder?.map((r) => ({ ...r, message: GROUND_MOVE_MESSAGE })),
    };
  });
}

/** 공유 대본 객체의 walk 단계를 바꿔 끼움 (한 번만) */
export function applyGroundCoach(coach) {
  if (!coach?.walk || coach.walk.groundPatched) return;
  const patched = groundCoachSteps(coach.walk);
  patched.groundPatched = true;
  coach.walk = patched;
}
