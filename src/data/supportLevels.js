// 가/나/다 지원 수준 (기획서 3장, 시제품에서 검증한 값)
export const supportLevels = {
  ga: {
    id: 'ga', name: '가', description: '독립 수행',
    emphasize: false, compareCard: false, askAgain: false, revealAfterErrors: null,
    tts: 'onDemand', speechRate: 1.0, maxChoices: 6, busCountDelta: 0,
    walk: { guide: 'destinationOnly', offPathTolerance: 'walkThenTell' },
  },
  na: {
    id: 'na', name: '나', description: '부분 지원',
    emphasize: true, compareCard: false, askAgain: true, revealAfterErrors: 2,
    tts: 'auto', speechRate: 1.0, maxChoices: 4, busCountDelta: 0,
    walk: { guide: 'landmarkHint', offPathTolerance: 'tellNow' },
  },
  da: {
    id: 'da', name: '다', description: '집중 지원',
    emphasize: true, compareCard: true, askAgain: true, revealAfterErrors: 1,
    tts: 'auto', speechRate: 0.85, maxChoices: 2, busCountDelta: -1,
    tapMode: true, // 끌기 대신 누르기 조작을 앞에 (교통카드·지도 걷기 공통)
    walk: { guide: 'footsteps', offPathTolerance: 'tellNow', tapMode: true },
  },
};
