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
  cross_while_car: '차가 지나간 뒤에 건너요',
  enter_construction: '공사하는 길은 돌아가요',
  no_look: '건너기 전에 좌우를 봐요', // 이 둘은 이제 새로 생기지 않지만, 옛 기록에 있으면 우리말로
  detour_backtrack: '돌아가는 길을 먼저 찾아요',
  // 전날 준비·아침 준비 (E1·E2)
  CARD_WAKE_LATE: '더 일찍 일어나야 해요',
  CARD_WAKE_EARLY: '너무 일찍 안 일어나도 돼요',
  CARD_TIMELINE_ORDER: '준비하는 순서를 다시 봐요',
  CARD_MAP_READ_FAIL: '버스 번호와 시간을 다시 봐요',
  ALARM_SAVED_OFF: '알람이 켜졌는지 꼭 봐요',
  ALARM_WRONG_AMPM: '오전인지 오후인지 봐요',
  ALARM_TIME_LATE: '알람을 더 일찍 맞춰요',
  ALARM_TIME_EARLY: '알람이 너무 일러요',
  ALARM_EARLY_5M: '알람을 5분 일찍 맞췄어요',
  BAG_MISS_ESSENTIAL: '교통카드와 휴대폰은 꼭 챙겨요',
  BAG_MISS_COMPANY: '회사 준비물을 챙겨요',
  BAG_MISS_WEATHER: '날씨에 맞는 물건을 챙겨요',
  BAG_DISTRACTOR: '필요 없는 물건은 두고 가요',
  BAG_NEUTRAL_BOOTS: '장화는 안 신어도 돼요',
  MORNING_SNOOZE: '알람이 울리면 바로 일어나요',
  MORNING_SKIP_MEDS: '약은 꼭 먹어요',
  MORNING_SKIP_MANDATORY: '꼭 할 준비는 빼지 않아요',
  MORNING_CUT_SHORT: '늦은 만큼 준비를 줄여요',
  MORNING_NO_CONTACT: '늦으면 회사에 알려요',
  MORNING_MSG_IMPROPER: '왜, 얼마나 늦는지 말해요',
  MORNING_STRATEGY_WRONG: '늦잠을 잤으면 서둘러요',
  WEATHER_ITEM_MISMATCH: '날씨에 맞는 물건을 골라요',
  ENTRY_LEFT_ESSENTIAL: '나가기 전에 카드와 휴대폰을 봐요',
  ENTRY_LEFT_COMPANY: '나가기 전에 회사 준비물을 봐요',
  ENTRY_LEFT_WEATHER: '나가기 전에 날씨를 봐요',
  ENTRY_DISTRACTOR: '필요 없는 물건은 두고 가요',
  ENTRY_NEUTRAL_BOOTS: '장화는 안 신어도 돼요',
  ENTRY_INCOMPLETE: '나가기 전에 가방을 봐요',
  // 옛 기록에 남아 있는 것 (이제는 확정한 뒤에 고친 것은 실수로 셈)
  CARD_SELF_FIXED: '시간표를 스스로 고쳤어요',
  ALARM_SELF_FIXED: '알람을 스스로 고쳤어요',
  BAG_SELF_FIXED: '가방을 스스로 고쳤어요',
  MORNING_SELF_FIXED: '아침 준비를 스스로 고쳤어요',
  WEATHER_SELF_FIXED: '날씨 물건을 스스로 고쳤어요',
  ENTRY_SELF_FIXED: '준비물을 스스로 고쳤어요',
  // 회사에 연락하기 (E8)
  contact_skipped: '늦으면 회사에 알려요',
  contact_not_needed: '안 늦으면 안 알려도 돼요',
  wrong_contact_target: '우리 회사 담당자에게 알려요',
  wrong_contact_reason: '왜 늦었는지 그대로 말해요',
  wrong_contact_eta: '몇 분 늦는지 다시 봐요',
  self_corrected: '보내기 전에 스스로 고쳤어요',
  // 회사에서 (E7)
  wrong_tap: '사원증으로 찍어요',
  wrong_item_check: '회사 준비물을 하나씩 봐요',
  missing_item_unreported: '빠진 물건은 바로 말해요',
  wrong_greeting: '인사를 바르게 해요',
  wrong_tidy_order: '정리하는 순서를 다시 봐요',
  skip_tidy: '정리를 하고 퇴근해요',
  missed_clock_out: '퇴근할 때 사원증을 찍어요',
  work_wrong_placement: '어디에 놓는지 다시 봐요',
  work_timeout: '시간 안에 하는 연습을 해요',
  work_incomplete: '맡은 일을 끝까지 해요',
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

// 받은 도움의 기록 말 (선생님 화면): 'hint:who' → '누구에게 · 힌트'
const HELP_AT = {
  contact: '연락할 사람', sentence: '보낼 문장', who: '누구에게', reason: '늦은 까닭', eta: '몇 분 늦는지',
  stamp: '사원증 찍기', items: '준비물 확인', greet: '인사', tidy: '정리 순서',
  // 집 준비 (homeE2.js: '되묻기:더자기' · '정답강조:미선택')
  더자기: '일어나기', 늦잠대처오답: '늦잠 잤을 때 할 일', 약생략시도: '약 먹기', 필수준비생략시도: '꼭 할 준비', 시간줄이기부족: '준비 줄이기',
  지각미보고시도: '회사에 알리기', 무단결근선택: '회사에 알리기', 연락문구미흡: '알릴 말 고르기',
  미선택: '날씨 물건', 날씨물건오답: '날씨 물건', 날씨물건일부누락: '날씨 물건',
  방해물건선택: '챙길 물건', 불필요물건선택: '챙길 물건', 필수물건누락: '카드와 휴대폰', 회사준비물누락: '회사 준비물', 날씨물건누락: '날씨 물건',
};
/** 기록 코드 → 우리말 (선생님 화면에 영어 코드가 보이지 않게, 2026-12-24) */
export function codeText(code) {
  if (nextSteps[code]) return nextSteps[code];
  const [a, b] = String(code).split(':');
  const at = HELP_AT[a] ?? HELP_AT[b];
  return at ? `${at} · ${[a, b].some((x) => x === 'reveal' || x === '정답강조') ? '정답을 보여 줌' : '힌트'}` : code;
}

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
