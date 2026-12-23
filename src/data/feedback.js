// 결과 화면 문구 (M5 계획·결과 검토: 20자 안팎 짧은 존댓말, 성인 톤)
// 잘한 점: 3점 영역(없으면 2점 영역) 또는 스스로 고친 행동 / 다음에 볼 점: 가장 무거운 오류, 없으면 무슨 도움을 받았는지
export const strengths = {
  time: '시간 계획을 잘 세웠어요',
  prep: '준비물을 잘 챙겼어요',
  walk: '인도로 안전하게 걸었어요',
  board: '맞는 버스를 잘 골랐어요',
  alight: '내릴 곳에서 잘 내렸어요',
  problem: '문제를 잘 해결했어요',
  work: '직장에서 예의 바르게 했어요',
  selfCorrected: '스스로 고쳐서 좋았어요',
};

export const nextSteps = {
  // 오류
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
  bellSelfCorrected: '벨을 스스로 고쳤어요',
  // 돌발 사건 (M8)
  lowBalance_sneak: '돈을 안 내고 타면 안 돼요',
  lowBalance_cash: '카드를 충전하고 다음 버스를 타요',
  rain_walkInRain: '비가 오면 비를 피해요',
  rain_goHome: '집에 가지 말고 출근해요',
  rain_openUmbrella: '우산이 있는지 먼저 봐요',
  rain_waitUnderShelter: '챙긴 우산을 써요',
  // 받은 도움
  autoStop: '빨간불엔 스스로 멈춰 봐요',
  offPath: '인도를 따라 걸어요',
  checkBus: '번호와 종점을 혼자 봐요',
  checkStop: '전광판을 혼자 봐요',
  helped: '다음엔 혼자 해 봐요',
};

export const closing = {
  zero: '끝까지 해냈어요',            // 0점이어도 과정 인정
  perfect: '다음 단계에 도전해 봐요',  // 만점 (마지막 단계가 아닐 때)
  perfectTop: '아주 잘했어요',         // 마지막 단계 만점
  middle: '조금씩 늘고 있어요',
  errorFree: '실수 없이 해냈어요!',
  orientation: '버스 타기, 해냈어요!', // 채점 없는 오리엔테이션
};

// 결과 보상 표현 프리셋 (rubric.reward.kind) — 선생님 결정은 별·스티커, 성인용으로 도장·배지도 고를 수 있게
export const rewardPresets = {
  stars: { on: '★', off: '☆', label: '별' },
  stamp: { on: '💮', off: '⚪', label: '출근 도장' },
  badge: { on: '🏅', off: '⚪', label: '배지' },
};

const ORDER = { critical: 0, task: 1 };
const AREA_ORDER = ['walk', 'board', 'alight', 'time', 'prep', 'problem', 'work'];

/**
 * 결과 화면 문구: 제목(화면과 음성이 같게), 잘한 점, 다음에 볼 점
 * @param r  채점 결과 + { targetId, level, maxLevel }
 */
export function feedbackFor({ areaScores, errors, total, helpReasons = [], errorFree, targetId, level, maxLevel = 3 }) {
  // 잘한 점: 3점 영역 중 가장 '어려운'(뒤쪽) 영역, 없으면 2점 영역, 스스로 고친 벨이 있으면 그것
  const areasBy = (v) => AREA_ORDER.filter((a) => areaScores[a] === v);
  const good = errors.some((e) => e.code === 'bellSelfCorrected') ? 'selfCorrected' : (areasBy(3).at(-1) ?? areasBy(2).at(-1));
  const worst = errors.filter((e) => ORDER[e.grade] !== undefined).sort((a, b) => ORDER[a.grade] - ORDER[b.grade])[0];
  const title = total === null ? (targetId === 'ORI' ? closing.orientation : closing.middle)
    : errorFree ? closing.errorFree
      : total === 0 ? closing.zero
        : total === 100 ? (level >= maxLevel ? closing.perfectTop : closing.perfect)
          : closing.middle;
  return {
    title,
    good: good ? strengths[good] : null,
    next: worst ? nextSteps[worst.code] ?? null : helpReasons.length ? nextSteps[helpReasons[0]] ?? nextSteps.helped : null,
  };
}
