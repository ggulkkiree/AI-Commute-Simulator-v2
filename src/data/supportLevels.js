// 가/나/다 지원 수준 (기획서 3장, 시제품에서 검증한 값)

/** 실제로 쓰는 음성 속도: 선생님이 정했으면 그 값, 아니면 지원 수준의 속도 (다 = 0.85) */
export function speechRateOf(student) {
  const { speechRate = 1, speechRateSet = false } = student?.sensory ?? {};
  return speechRateSet || speechRate !== 1 ? speechRate : supportLevels[student?.level]?.speechRate ?? 1;
}

export const supportLevels = {
  ga: {
    id: 'ga', name: '가', description: '독립 수행',
    emphasize: false, compareCard: false, askAgain: false, revealAfterErrors: null,
    tts: 'onDemand', speechRate: 1.0, maxChoices: 6, busCountDelta: 0,
    walk: { guide: 'destinationOnly', offPathTolerance: 'walkThenTell', tapMode: true } // 지도 걷기는 모두 '누르며 걷기'로 시작 (2026-12-24, 옆 버튼으로 끌며 걷기),
  },
  na: {
    id: 'na', name: '나', description: '부분 지원',
    emphasize: true, compareCard: false, askAgain: true, revealAfterErrors: 2,
    tts: 'auto', speechRate: 1.0, maxChoices: 4, busCountDelta: 0,
    tapMode: true, // 교통카드: 끌기가 서툰 학생이 많아 누르기를 앞에 (학생 검토 2026-12-09). 지도 걷기는 walk.tapMode로 따로
    walk: { guide: 'landmarkHint', offPathTolerance: 'tellNow', tapMode: true },
  },
  da: {
    id: 'da', name: '다', description: '집중 지원',
    emphasize: true, compareCard: true, askAgain: true, revealAfterErrors: 1,
    tts: 'auto', speechRate: 0.85, maxChoices: 2, busCountDelta: -1,
    tapMode: true, // 끌기 대신 누르기 조작을 앞에 (교통카드·지도 걷기 공통)
    walk: { guide: 'footsteps', offPathTolerance: 'tellNow', tapMode: true },
  },
};
