# 검토 요청: v3 M0 결과 + M1 세계관 데이터 초안

## 배경
특수교육대상 전공과 학생(성인)용 출근 시뮬레이터. 가상 도시 '햇살시'를 실제 한국 도시(시내버스·정류장)와 최대한 비슷하게 재현하는 것이 목표. 학생은 '우리 집 앞' 정류장에서 200번(햇살마을 방면)을 타고 '햇살베이커리 앞'에서 내려 '햇살 베이커리'에 출근. 5단계에서는 510번으로 '푸른 도서관'. 3단계부터 같은 200번 반대 방향(시청행), 비슷한 번호(2000, 200-1), 비슷한 정류장 이름(햇살빌라 앞) 함정. 4단계부터 사건 1개.

## M0 결과 요약
v2 코드를 legacy/v2로 보관하고 v3 뼈대(React+Vite, 일반 CSS 토큰, 시드 난수 엔진+테스트)를 만들었다. 지난 검토에서 받은 지적(상·하행 분리, arsId/방면/짝 정류장, 장면 시퀀스, 선언적 사건 효과, storage 분리, RunSpec 스냅샷, 교사 잠금 등)은 구조 문서와 마일스톤에 반영했다.

## M1 데이터 초안
### src/data/world/stops.js
```js
// 정류장 (기획서 14·15장, ARCHITECTURE 검토 반영)
// - 길 건너편 정류장은 서로 다른 정류장이다. pairStopId로 짝을 잇는다.
// - arsId: 표지판·도착 안내 전광판에 보이는 5자리 고유번호
// - toward: 표지판에 크게 적히는 "○○ 방면"
// - side: 'A' = 햇살마을·별빛역 쪽으로 가는 길가, 'B' = 시청 쪽으로 가는 길가
// - map: 어느 지도의 어디에 있는지 (M4에서 사용)

function pair(base, { name, district, arsA, arsB, towardA, towardB, landmarkA, landmarkB, hasBitA = false, hasBitB = false, mapId = null }) {
  const a = `${base}-a`;
  const b = `${base}-b`;
  return [
    { id: a, name, district, arsId: arsA, toward: towardA, side: 'A', pairStopId: b, landmark: landmarkA, hasBit: hasBitA, imageKey: 'stop-default', map: mapId ? { mapId } : null },
    { id: b, name, district, arsId: arsB, toward: towardB, side: 'B', pairStopId: a, landmark: landmarkB, hasBit: hasBitB, imageKey: 'stop-default', map: mapId ? { mapId } : null },
  ];
}

export const stops = [
  // 200번 노선 (시청 ↔ 햇살마을)
  { id: 'city-hall-terminal', name: '시청', district: 'city-hall', arsId: '11001', toward: '종점', side: 'T', pairStopId: null, landmark: '시청 광장', hasBit: true, imageKey: 'stop-default', map: null },
  ...pair('community-center', { name: '주민센터', district: 'haessal-dong', arsA: '11102', arsB: '11103', towardA: '중앙시장 방면', towardB: '시청 방면', landmarkA: '햇살동 주민센터 앞', landmarkB: '햇살동 우체국 앞' }),
  ...pair('home-front', { name: '우리 집 앞', district: 'haessal-dong', arsA: '11104', arsB: '11105', towardA: '중앙시장 방면', towardB: '시청 방면', landmarkA: '햇살편의점 앞', landmarkB: '햇살약국 맞은편', hasBitA: true, hasBitB: true, mapId: 'haessal-dong' }),
  ...pair('pharmacy', { name: '햇살약국', district: 'haessal-dong', arsA: '11106', arsB: '11107', towardA: '중앙시장 방면', towardB: '시청 방면', landmarkA: '햇살약국 앞', landmarkB: '꽃집 앞' }),
  ...pair('central-market', { name: '중앙시장', district: 'central-market', arsA: '12201', arsB: '12202', towardA: '햇살마을 방면', towardB: '시청 방면', landmarkA: '중앙시장 정문', landmarkB: '시장 주차장 앞', hasBitA: true, hasBitB: true }),
  ...pair('bakery-front', { name: '햇살베이커리 앞', district: 'bakery-street', arsA: '12303', arsB: '12304', towardA: '햇살마을 방면', towardB: '중앙시장 방면', landmarkA: '햇살 베이커리 앞', landmarkB: '햇살은행 앞', mapId: 'bakery-street' }),
  ...pair('villa-front', { name: '햇살빌라 앞', district: 'bakery-street', arsA: '12305', arsB: '12306', towardA: '햇살마을 방면', towardB: '중앙시장 방면', landmarkA: '햇살빌라 정문', landmarkB: '세탁소 앞' }),
  { id: 'village-terminal', name: '햇살마을', district: 'haessal-village', arsId: '13001', toward: '종점', side: 'T', pairStopId: null, landmark: '햇살마을 차고지', hasBit: true, imageKey: 'stop-default', map: null },

  // 510번 노선 (햇살동 ↔ 별빛역) 고유 정류장
  ...pair('blue-library', { name: '푸른도서관', district: 'byeolbit-dong', arsA: '14401', arsB: '14402', towardA: '별빛역 방면', towardB: '햇살동 방면', landmarkA: '푸른 도서관 정문', landmarkB: '별빛공원 입구', mapId: 'byeolbit-dong' }),
  { id: 'byeolbit-station', name: '별빛역', district: 'byeolbit-dong', arsId: '14001', toward: '종점', side: 'T', pairStopId: null, landmark: '별빛역 1번 출구', hasBit: true, imageKey: 'stop-default', map: null },

  // 함정 버스들의 종점 (화면 표기용)
  { id: 'haessal-park', name: '햇살공원', district: 'haessal-dong', arsId: '15001', toward: '종점', side: 'T', pairStopId: null, landmark: '햇살공원', hasBit: false, imageKey: 'stop-default', map: null },
  { id: 'byeolbit-village', name: '별빛마을', district: 'byeolbit-dong', arsId: '15002', toward: '종점', side: 'T', pairStopId: null, landmark: '별빛마을', hasBit: false, imageKey: 'stop-default', map: null },
  { id: 'industrial-terminal', name: '햇살산업단지', district: 'industrial', arsId: '15003', toward: '종점', side: 'T', pairStopId: null, landmark: '산업단지 입구', hasBit: false, imageKey: 'stop-default', map: null },
];

```

### src/data/world/routes.js
```js
// 버스 노선 (기획서 14-3, ARCHITECTURE 검토 반영)
// - directions에 상·하행을 따로 적는다. stopIds는 순서대로, segmentMinutes는 정류장 사이 시간(길이 = stopIds - 1).
// - headsign: 버스 앞 전광판에 뜨는 종점 표기
// - busType: trunk(간선·파랑) / branch(지선·초록) / express(광역·빨강) / circular(순환·노랑) / village(마을·초록)
// - headway: 배차 간격(분). peak = 출근 시간대(07~09시), offPeak = 그 외
// - announce: TTS가 읽을 방식 (숫자를 자연스럽게)
// - passesThrough: 이 노선이 '지나가는' 정류장 (화면에 다가오는 버스로만 쓰는 노선은 일부만 적는다)

export const routes = [
  {
    id: 'r200',
    number: '200',
    announce: '이백 번',
    busType: 'trunk',
    firstBus: '05:30',
    lastBus: '23:30',
    headway: { peak: 10, offPeak: 15 },
    fare: 1500,
    transferEligible: true,
    directions: {
      outbound: {
        headsign: '햇살마을',
        stopIds: ['city-hall-terminal', 'community-center-a', 'home-front-a', 'pharmacy-a', 'central-market-a', 'bakery-front-a', 'villa-front-a', 'village-terminal'],
        segmentMinutes: [4, 3, 3, 4, 6, 2, 3],
      },
      inbound: {
        headsign: '시청',
        stopIds: ['village-terminal', 'villa-front-b', 'bakery-front-b', 'central-market-b', 'pharmacy-b', 'home-front-b', 'community-center-b', 'city-hall-terminal'],
        segmentMinutes: [3, 2, 6, 4, 3, 3, 4],
      },
    },
  },
  {
    id: 'r510',
    number: '510',
    announce: '오백십 번',
    busType: 'trunk',
    firstBus: '06:00',
    lastBus: '22:40',
    headway: { peak: 15, offPeak: 20 },
    fare: 1500,
    transferEligible: true,
    directions: {
      outbound: {
        headsign: '별빛역',
        stopIds: ['community-center-a', 'home-front-a', 'central-market-a', 'blue-library-a', 'byeolbit-station'],
        segmentMinutes: [3, 7, 9, 3],
      },
      inbound: {
        headsign: '햇살동',
        stopIds: ['byeolbit-station', 'blue-library-b', 'central-market-b', 'home-front-b', 'community-center-b'],
        segmentMinutes: [3, 9, 7, 3],
      },
    },
  },
  // ── 함정·배경 버스: 우리 집 앞을 지나가지만 회사로는 가지 않는다 ──
  {
    id: 'r2000', number: '2000', announce: '이천 번', busType: 'branch',
    firstBus: '06:00', lastBus: '22:00', headway: { peak: 12, offPeak: 20 }, fare: 1200, transferEligible: true,
    directions: {
      outbound: { headsign: '햇살공원', stopIds: ['community-center-a', 'home-front-a', 'haessal-park'], segmentMinutes: [3, 8] },
      inbound: { headsign: '시청', stopIds: ['haessal-park', 'home-front-b', 'community-center-b', 'city-hall-terminal'], segmentMinutes: [8, 3, 4] },
    },
  },
  {
    id: 'r200-1', number: '200-1', announce: '이백 다시 일 번', busType: 'branch',
    firstBus: '06:10', lastBus: '22:00', headway: { peak: 15, offPeak: 25 }, fare: 1200, transferEligible: true,
    directions: {
      outbound: { headsign: '별빛마을', stopIds: ['home-front-a', 'central-market-a', 'byeolbit-village'], segmentMinutes: [10, 12] },
      inbound: { headsign: '중앙시장', stopIds: ['byeolbit-village', 'central-market-b'], segmentMinutes: [12] },
    },
  },
  {
    id: 'r310', number: '310', announce: '삼백십 번', busType: 'trunk',
    firstBus: '05:40', lastBus: '23:00', headway: { peak: 8, offPeak: 12 }, fare: 1500, transferEligible: true,
    directions: {
      outbound: { headsign: '햇살산업단지', stopIds: ['home-front-a', 'industrial-terminal'], segmentMinutes: [18] },
      inbound: { headsign: '시청', stopIds: ['industrial-terminal', 'home-front-b', 'city-hall-terminal'], segmentMinutes: [18, 10] },
    },
  },
  {
    id: 'r152', number: '152', announce: '백오십이 번', busType: 'trunk',
    firstBus: '05:50', lastBus: '23:10', headway: { peak: 10, offPeak: 15 }, fare: 1500, transferEligible: true,
    directions: {
      outbound: { headsign: '별빛역', stopIds: ['home-front-a', 'byeolbit-station'], segmentMinutes: [22] },
      inbound: { headsign: '시청', stopIds: ['byeolbit-station', 'home-front-b', 'city-hall-terminal'], segmentMinutes: [22, 10] },
    },
  },
  {
    id: 'r7500', number: '7500', announce: '칠천오백 번', busType: 'branch',
    firstBus: '06:00', lastBus: '22:30', headway: { peak: 12, offPeak: 18 }, fare: 1200, transferEligible: true,
    directions: {
      outbound: { headsign: '햇살산업단지', stopIds: ['home-front-a', 'industrial-terminal'], segmentMinutes: [25] },
      inbound: { headsign: '햇살동', stopIds: ['industrial-terminal', 'home-front-b'], segmentMinutes: [25] },
    },
  },
  {
    id: 'rvillage06', number: '햇살06', announce: '햇살 공육 번', busType: 'village',
    firstBus: '06:30', lastBus: '22:00', headway: { peak: 10, offPeak: 15 }, fare: 1200, transferEligible: true,
    directions: {
      outbound: { headsign: '햇살공원', stopIds: ['home-front-a', 'haessal-park'], segmentMinutes: [6] },
      inbound: { headsign: '주민센터', stopIds: ['haessal-park', 'home-front-b', 'community-center-b'], segmentMinutes: [6, 3] },
    },
  },
];

```

### src/data/world/companies.js
```js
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
    alightStopId: 'blue-library-a',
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
  { id: 'name-tag', name: '이름표', imageKey: 'item-default' },
  { id: 'apron', name: '앞치마', imageKey: 'item-default' },
  { id: 'work-gloves', name: '작업 장갑', imageKey: 'item-default' },
  // 필요 없는 물건 (방해 보기)
  { id: 'game', name: '게임기', imageKey: 'item-default', distractor: true },
  { id: 'snack', name: '과자', imageKey: 'item-default', distractor: true },
  { id: 'boots', name: '장화', imageKey: 'item-default', distractor: true },
];

```

### src/data/world/events.js
```js
// 사건 요소 풀 (기획서 4·7장, ARCHITECTURE 검토 반영: 선언적 효과 타입)
// 장면은 아래 효과 종류(type)만 해석한다. 새 사건은 효과를 조합해서 만든다.
export const EFFECT_TYPES = [
  'requireItem',   // { itemId } 이 물건이 없으면 결과(예: 비 맞음) 발생
  'addMinutes',    // { minutes, reason } 시간이 지나감 (예: 늦잠)
  'delayBus',      // { routeId?, minutes } 버스 도착이 늦어짐
  'skipBus',       // { routeId?, count } 만원 버스라 다음 n대를 못 탐
  'relocateStop',  // { stopId, toStopId, notice } 정류장 임시 이동 안내문
  'speedFactor',   // { scene, factor } 걷기 속도 변화 (예: 눈길)
  'blockPath',     // { mapId, segmentId, notice } 공사로 길 막힘 → 돌아가기
];

export const weather = [
  { id: 'sunny', name: '맑음', icon: 'sun', effects: [] },
  { id: 'rain', name: '비', icon: 'rain', effects: [{ type: 'requireItem', itemId: 'umbrella' }, { type: 'speedFactor', scene: 'walk', factor: 0.9 }] },
  { id: 'hot', name: '더움', icon: 'hot', effects: [{ type: 'requireItem', itemId: 'water' }] },
  { id: 'cold', name: '추움', icon: 'cold', effects: [{ type: 'requireItem', itemId: 'coat' }] },
  { id: 'dust', name: '미세먼지 나쁨', icon: 'dust', effects: [{ type: 'requireItem', itemId: 'mask' }] },
  { id: 'snow', name: '눈', icon: 'snow', effects: [{ type: 'requireItem', itemId: 'coat' }, { type: 'speedFactor', scene: 'walk', factor: 0.8 }, { type: 'delayBus', minutes: 5 }] },
];

export const incidents = [
  { id: 'oversleep', name: '늦잠', stageMin: 4, effects: [{ type: 'addMinutes', minutes: 15, reason: '알람을 끄고 다시 잠들었어요' }] },
  { id: 'bus-delay', name: '버스 지연', stageMin: 4, effects: [{ type: 'delayBus', minutes: 15 }] },
  { id: 'crowded-bus', name: '만원 버스', stageMin: 4, effects: [{ type: 'skipBus', count: 1 }] },
  { id: 'construction', name: '공사 중 길 막힘', stageMin: 4, effects: [{ type: 'blockPath', mapId: 'haessal-dong', segmentId: 'main-crossing', notice: '공사 중입니다. 돌아가 주세요.' }] },
  { id: 'stop-relocated', name: '정류장 임시 이동', stageMin: 4, effects: [{ type: 'relocateStop', stopId: 'home-front-a', toStopId: 'pharmacy-a', notice: '공사로 정류장을 햇살약국 앞으로 옮겼습니다.' }] },
  { id: 'missed-stop', name: '정류장 지나침', stageMin: 4, effects: [] }, // 학생 실수로 발생하는 상황을 연습용으로 강제
];

```

### src/data/stages.js
```js
// 튜토리얼 ~ 5단계 (기획서 8장). 장면 시퀀스 + 파라미터 (ARCHITECTURE 검토 반영)
// scene 종류: card(나의 출근 카드·알람) | weatherApp | entryItems | morning | walk | busStop | busRide | contact | result
// rubricArea는 이 장면의 결정이 채점되는 루브릭 영역 (rubric.js)

export const stages = [
  {
    id: 'tutorial',
    order: 0,
    title: '첫 출근 따라 하기',
    companyId: 'sunshine-bakery',
    guided: true, // 스포트라이트·실패 없음
    random: { startTime: false, weather: ['sunny'], incidents: 0, trickBuses: false, oppositeDirection: false },
    timePlan: 'A',
    street: { level: 0 },
    sequence: [
      { scene: 'card', rubricArea: 'time' },
      { scene: 'entryItems', rubricArea: 'prep', itemsMode: 'basic' },
      { scene: 'walk', from: 'home', to: 'board', rubricArea: 'walk' },
      { scene: 'busStop', rubricArea: 'board', busCount: 2 },
      { scene: 'busRide', rubricArea: 'alight' },
      { scene: 'walk', from: 'alight', to: 'company', rubricArea: 'walk', short: true },
      { scene: 'result' },
    ],
  },
  {
    id: 'stage1',
    order: 1,
    title: '버스 타고 출근하기',
    companyId: 'sunshine-bakery',
    random: { startTime: true, weather: ['sunny'], incidents: 0, trickBuses: false, oppositeDirection: false },
    timePlan: 'A',
    street: { level: 1 },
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
    random: { startTime: true, weather: ['sunny', 'rain', 'hot', 'cold', 'dust'], incidents: 0, trickBuses: false, oppositeDirection: false },
    timePlan: 'A',
    street: { level: 1 },
    sequence: [
      { scene: 'card', rubricArea: 'time' },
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
    random: { startTime: true, weather: ['sunny', 'rain', 'cold'], incidents: 0, trickBuses: true, oppositeDirection: true, trapStop: 'villa-front-a' },
    timePlan: 'B',
    street: { level: 3 },
    sequence: [
      { scene: 'card', rubricArea: 'time', timePlan: 'B' },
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
    random: { startTime: true, weather: ['sunny', 'rain', 'snow', 'dust'], incidents: 1, trickBuses: true, oppositeDirection: true },
    timePlan: 'B',
    street: { level: 4 },
    sequence: [
      { scene: 'card', rubricArea: 'time', timePlan: 'B' },
      { scene: 'walk', from: 'home', to: 'board', rubricArea: 'walk' },
      { scene: 'busStop', rubricArea: 'board', busCount: 3 },
      { scene: 'contact', rubricArea: 'problem', when: 'late' },
      { scene: 'busRide', rubricArea: 'alight' },
      { scene: 'result' },
    ],
  },
  {
    id: 'stage5',
    order: 5,
    title: '새 회사로 출근하기',
    companyId: 'blue-library',
    random: { startTime: false, weather: ['sunny', 'rain', 'cold', 'hot'], incidents: 1, trickBuses: true, oppositeDirection: true },
    timePlan: 'C',
    street: { level: 5 },
    sequence: [
      { scene: 'card', rubricArea: 'time', timePlan: 'C' },
      { scene: 'entryItems', rubricArea: 'prep', itemsMode: 'weather' },
      { scene: 'walk', from: 'home', to: 'board', rubricArea: 'walk' },
      { scene: 'busStop', rubricArea: 'board', busCount: 4 },
      { scene: 'busRide', rubricArea: 'alight' },
      { scene: 'walk', from: 'alight', to: 'company', rubricArea: 'walk' },
      { scene: 'result' },
    ],
  },
];

```

### src/data/supportLevels.js
```js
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
    walk: { guide: 'footsteps', offPathTolerance: 'tellNow', tapMode: true },
  },
};

```

## 질문
1. 실제 한국 시내버스/정류장과 다른 점이 있나요? (번호 체계와 버스 색, 정류장 고유번호 형식, 방면 표기, 배차 간격, 요금, 종점 표기, 마을버스 번호 표기 등)
2. 노선·정류장 연결에서 논리적 모순이 보이나요? (예: 짝 정류장, 상·하행 순서, 구간 시간 합, 회사-정류장 연결)
3. 단계 시퀀스가 기획(한 판 약 5분, 단계마다 새 기술 1개)에 비해 과하거나 빠진 곳이 있나요?
4. 사건 효과 타입으로 표현하기 어려운 현실 상황이 있나요?
5. 가장 먼저 고칠 점 3가지를 우선순위로.