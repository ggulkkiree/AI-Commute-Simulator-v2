// 튜토리얼 ~ 5단계 (기획서 8장). 장면 시퀀스 + 파라미터 (ARCHITECTURE 검토 반영, M1 데이터 검토 반영)
//
// scene 종류
//   card       나의 출근 카드 확인 + 알람/출발 시간 (timePlan A·B·C)
//   morning    아침 준비 짧은 전환 (결정 없음, 모든 단계 공통)
//   weatherApp 휴대폰 날씨 확인
//   entryItems 현관 준비물 고르기 (itemsMode: basic=필수품만, weather=날씨 포함)
//   walk       지도 걷기 (from/to, chooseSide=길 건너편 정류장 고르기, short=짧은 길)
//   busStop    정류장에서 버스 고르기
//   busRide    버스 안 (하차벨)
//   result     결과
// contact(회사에 연락)는 시퀀스에 고정하지 않는다: stage.contactRule === 'whenLate'이면
//   "예상 도착 시각 > 출근 시각"이 되는 순간 어느 장면에서든 끼어든다 (늦잠·지연·지나침 모두 대응).
// rubricArea는 이 장면의 결정이 채점되는 루브릭 영역 (rubric.js)
//
// 단계마다 새 기술은 하나의 주제만 더한다:
//   튜토리얼: 전체 흐름 / 1: 버스 번호로 고르기·하차벨 / 2: 날씨→준비물 / 3: 구별하기(비슷한 번호·반대 방향·길 건너편·비슷한 정류장)
//   4: 문제 해결(사건·연락) + 시간 블록 계획 / 5: 새 회사(지도 앱으로 스스로 알아내기)

export const stages = [
  {
    id: 'tutorial',
    order: 0,
    title: '첫 출근 따라 하기',
    companyId: 'sunshine-bakery',
    guided: true, // 스포트라이트·실패 없음
    random: { startTime: false, weather: ['sunny'], incidents: 0, busPool: 'plain' },
    timePlan: 'A',
    street: { level: 0 },
    contactRule: null,
    sequence: [
      { scene: 'card', rubricArea: 'time' },
      { scene: 'morning' },
      { scene: 'entryItems', rubricArea: 'prep', itemsMode: 'basic' },
      { scene: 'walk', from: 'home', to: 'board', rubricArea: 'walk', short: true },
      { scene: 'busStop', rubricArea: 'board', busCount: 2 },
      { scene: 'busRide', rubricArea: 'alight' },
      { scene: 'result' },
    ],
  },
  {
    id: 'stage1',
    order: 1,
    title: '버스 타고 출근하기',
    companyId: 'sunshine-bakery',
    random: { startTime: true, weather: ['sunny'], incidents: 0, busPool: 'plain' },
    timePlan: 'A',
    street: { level: 1 },
    contactRule: null,
    sequence: [
      { scene: 'card', rubricArea: 'time' },
      { scene: 'morning' },
      { scene: 'walk', from: 'home', to: 'board', rubricArea: 'walk' },
      { scene: 'busStop', rubricArea: 'board', busCount: 3 },
      { scene: 'busRide', rubricArea: 'alight' },
      { scene: 'result' },
    ],
  },
  {
    id: 'stage2',
    order: 2,
    title: '날씨가 바뀐 날',
    companyId: 'sunshine-bakery',
    random: { startTime: true, weather: ['sunny', 'rain', 'hot', 'cold', 'dust'], incidents: 0, busPool: 'plain' },
    timePlan: 'A',
    street: { level: 1 },
    contactRule: null,
    sequence: [
      { scene: 'card', rubricArea: 'time' },
      { scene: 'morning' },
      { scene: 'weatherApp' },
      { scene: 'entryItems', rubricArea: 'prep', itemsMode: 'weather' },
      { scene: 'walk', from: 'home', to: 'board', rubricArea: 'walk', short: true },
      { scene: 'busStop', rubricArea: 'board', busCount: 3 },
      { scene: 'busRide', rubricArea: 'alight' },
      { scene: 'result' },
    ],
  },
  {
    id: 'stage3',
    order: 3,
    title: '헷갈리는 버스와 비슷한 정류장',
    companyId: 'sunshine-bakery',
    // 주제는 '구별하기' 하나. 날씨는 맑음으로 고정해 집중시킨다.
    random: { startTime: true, weather: ['sunny'], incidents: 0, busPool: 'tricky', oppositeDirection: true, trapStopId: 'villa-front-a' },
    timePlan: 'A',
    street: { level: 3 },
    contactRule: null,
    sequence: [
      { scene: 'card', rubricArea: 'time' },
      { scene: 'morning' },
      { scene: 'walk', from: 'home', to: 'board', rubricArea: 'walk', chooseSide: true },
      { scene: 'busStop', rubricArea: 'board', busCount: 4 },
      { scene: 'busRide', rubricArea: 'alight' },
      { scene: 'result' },
    ],
  },
  {
    id: 'stage4',
    order: 4,
    title: '문제가 생겼어요!',
    companyId: 'sunshine-bakery',
    random: { startTime: true, weather: ['sunny', 'rain', 'snow', 'dust'], incidents: 1, busPool: 'tricky', oppositeDirection: true },
    timePlan: 'B',
    street: { level: 4 },
    contactRule: 'whenLate',
    sequence: [
      { scene: 'card', rubricArea: 'time', timePlan: 'B' },
      { scene: 'morning' },
      { scene: 'weatherApp' },
      { scene: 'entryItems', rubricArea: 'prep', itemsMode: 'weather' },
      { scene: 'walk', from: 'home', to: 'board', rubricArea: 'walk', chooseSide: true },
      { scene: 'busStop', rubricArea: 'board', busCount: 3 },
      { scene: 'busRide', rubricArea: 'alight' },
      { scene: 'result' },
    ],
  },
  {
    id: 'stage5',
    order: 5,
    title: '새 회사로 출근하기',
    companyId: 'blue-library',
    random: { startTime: false, weather: ['sunny', 'rain', 'cold', 'hot'], incidents: 1, busPool: 'tricky', oppositeDirection: true },
    timePlan: 'C',
    street: { level: 5 },
    contactRule: 'whenLate',
    // 결정이 많아 5분을 넘기 쉬우므로 M9에서 실제 플레이 시간을 재고 조정한다
    sequence: [
      { scene: 'card', rubricArea: 'time', timePlan: 'C' },
      { scene: 'morning' },
      { scene: 'weatherApp' },
      { scene: 'entryItems', rubricArea: 'prep', itemsMode: 'weather' },
      { scene: 'walk', from: 'home', to: 'board', rubricArea: 'walk', chooseSide: true },
      { scene: 'busStop', rubricArea: 'board', busCount: 4 },
      { scene: 'busRide', rubricArea: 'alight' },
      { scene: 'walk', from: 'alight', to: 'company', rubricArea: 'walk', short: true },
      { scene: 'result' },
    ],
  },
];

// 정류장에 함께 오는 버스 묶음 (회사 버스 외에 섞을 버스)
export const busPools = {
  plain: ['r310', 'r7211', 'rvillage06'],                 // 번호가 전혀 다른 버스
  tricky: ['r202', 'r2000', 'r200-1', 'r152', 'r310'],    // 비슷한 번호·같은 색·같은 행선판
};
