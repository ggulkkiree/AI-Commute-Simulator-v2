// 결과 화면 문구 (M5 계획 검토: 20자 안팎 짧은 존댓말, 성인 톤)
// 잘한 점: 영역 점수 3인 영역에서 / 다음에 볼 점: 가장 무거운 오류 코드에서
export const strengths = {
  time: '시간 계획을 잘 세웠어요',
  prep: '준비물을 잘 챙겼어요',
  walk: '인도로 안전하게 걸었어요',
  board: '맞는 버스를 잘 골랐어요',
  alight: '내릴 곳에서 잘 내렸어요',
  problem: '문제를 잘 해결했어요',
  work: '직장에서 예의 바르게 했어요',
};

export const nextSteps = {
  redLight: '빨간불엔 멈추고 기다려요',
  notArrived: '정류장까지 끝까지 가요',
  wrongSide: '정류장 방면을 먼저 봐요',
  offPathOnce: '인도를 따라 걸어요',
  wrongBus: '버스 앞 번호를 다시 봐요',
  notBoarded: '내 버스가 오면 타요',
  missedBus: '내 버스가 오면 바로 타요',
  restart: '처음부터 차근차근 해요',
  trapStop: '정류장 이름을 끝까지 봐요',
  alightEarly: '이번 정류장 이름을 봐요',
  passedStop: '내릴 곳 전에 벨을 눌러요',
  notAlighted: '내릴 곳에서 내려요',
  forcedStop: '이번 정류장을 잘 봐요',
  wrongBell: '벨은 내릴 곳에서 눌러요',
  bellSelfCorrected: '스스로 고친 것, 좋아요',
  autoStop: '빨간불엔 스스로 멈춰 봐요',
  helped: '다음엔 혼자 해 봐요',
};

export const closing = {
  zero: '끝까지 해냈어요',        // 0점이어도 과정 인정
  perfect: '다음 단계에 도전해 봐요', // 만점
  middle: '조금씩 늘고 있어요',
};

// 결과 보상 표현 프리셋 (rubric.reward.kind) — 선생님 결정은 별·스티커, 성인용으로 도장·배지도 고를 수 있게
export const rewardPresets = {
  stars: { on: '★', off: '☆', label: '별' },
  stamp: { on: '🟥', off: '⬜', label: '출근 도장' },
  badge: { on: '✅', off: '▫️', label: '배지' },
};

const ORDER = { critical: 0, task: 1, allowed: 2 };

/** 결과 화면 한 줄씩: 잘한 점 1개, 다음에 볼 점 1개, 마무리 */
export function feedbackFor({ areaScores, errors, total, sceneScores }) {
  const good = Object.entries(areaScores).find(([, v]) => v === 3)?.[0];
  const worst = [...errors].filter((e) => e.grade !== 'allowed').sort((a, b) => ORDER[a.grade] - ORDER[b.grade])[0];
  const helped = sceneScores?.some((s) => s.hints > 0 || s.revealed > 0);
  return {
    good: good ? strengths[good] : null,
    next: worst ? nextSteps[worst.code] ?? null : helped ? (errors.some((e) => e.code === 'autoStop') ? nextSteps.autoStop : nextSteps.helped) : null,
    closing: total === null ? closing.middle : total === 0 ? closing.zero : total === 100 ? closing.perfect : closing.middle,
  };
}
