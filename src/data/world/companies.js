// 회사 (기획서 14-4). 직무는 학교 전공과 실제 직무에 맞게 바꿀 수 있다.
// - alightStopId: 내리는 정류장(회사 쪽 길가), boardStopId: 타는 정류장(집 앞)
// - routeId + direction: 타야 하는 버스와 방향 → 전광판 종점은 노선 데이터에서 계산
// - startTimes: 출근 시간 후보 (판마다 하나를 뽑음)
// - walkMinutes: 집 → 정류장, 정류장 → 회사 걷는 시간
// - requiredItems: 날씨와 상관없이 늘 챙길 것 / extraItems: 이 회사만 필요한 것

export const companies = [
  {
    id: 'sunshine-bakery',
    name: '햇살 베이커리',
    job: '제과·제빵 보조',
    district: 'bakery-street',
    boardStopId: 'home-front-a',
    alightStopId: 'bakery-front-a',
    routeId: 'r200',
    direction: 'outbound',
    startTimes: ['09:00', '09:30', '10:00'],
    walkMinutes: { homeToStop: 5, stopToCompany: 3 },
    requiredItems: ['transit-card', 'phone'],
    extraItems: ['name-tag'],
    contactPersonId: 'bakery-manager',
    imageKey: 'company-bakery',
  },
  {
    id: 'blue-library',
    name: '푸른 도서관',
    job: '도서 정리 (사서 보조)',
    district: 'byeolbit-dong',
    boardStopId: 'home-front-a',
    alightStopId: 'blue-library-a',
    routeId: 'r510',
    direction: 'outbound',
    startTimes: ['09:30'],
    walkMinutes: { homeToStop: 5, stopToCompany: 4 },
    requiredItems: ['transit-card', 'phone'],
    extraItems: ['name-tag'],
    contactPersonId: 'library-manager',
    imageKey: 'company-library',
  },
  {
    id: 'byeolbit-cafe',
    name: '별빛 카페',
    job: '바리스타 보조',
    district: 'byeolbit-dong',
    boardStopId: 'home-front-a',
    alightStopId: 'byeolbit-park-a',
    routeId: 'r510',
    direction: 'outbound',
    startTimes: ['13:00'],
    walkMinutes: { homeToStop: 5, stopToCompany: 6 },
    requiredItems: ['transit-card', 'phone'],
    extraItems: ['apron'],
    contactPersonId: 'cafe-manager',
    imageKey: 'company-default',
  },
  {
    id: 'green-logistics',
    name: '초록 물류',
    job: '포장·분류',
    district: 'industrial',
    boardStopId: 'home-front-a',
    alightStopId: 'industrial-terminal',
    routeId: 'r310',
    direction: 'outbound',
    startTimes: ['08:30'],
    walkMinutes: { homeToStop: 5, stopToCompany: 5 },
    requiredItems: ['transit-card', 'phone'],
    extraItems: ['work-gloves'],
    contactPersonId: 'logistics-manager',
    imageKey: 'company-default',
  },
];

// 챙길 물건 목록 (현관 준비물 장면에서 사용)
export const items = [
  { id: 'transit-card', name: '교통카드', imageKey: 'item-card' },
  { id: 'phone', name: '휴대폰', imageKey: 'item-phone' },
  { id: 'umbrella', name: '우산', imageKey: 'item-umbrella' },
  { id: 'mask', name: '마스크', imageKey: 'item-mask' },
  { id: 'coat', name: '두꺼운 겉옷', imageKey: 'item-coat' },
  { id: 'fan', name: '손선풍기', imageKey: 'item-fan' },
  { id: 'water', name: '물병', imageKey: 'item-water' },
  // 챙겨도 틀리지 않는 물건 (필수는 아님): 장화는 비 오는 날 챙겨도 상식에 맞으므로 오답 처리하지 않는다
  { id: 'boots', name: '장화', imageKey: 'item-default', neutral: true },
  { id: 'name-tag', name: '이름표', imageKey: 'item-default' },
  { id: 'apron', name: '앞치마', imageKey: 'item-default' },
  { id: 'work-gloves', name: '작업 장갑', imageKey: 'item-default' },
  // 필요 없는 물건 (방해 보기)
  { id: 'game', name: '게임기', imageKey: 'item-default', distractor: true },
  { id: 'snack', name: '과자 한 봉지', imageKey: 'item-default', distractor: true },
  { id: 'pillow', name: '베개', imageKey: 'item-default', distractor: true },
  { id: 'doll', name: '인형', imageKey: 'item-default', distractor: true },
];
