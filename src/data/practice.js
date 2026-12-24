// 연습 과정 (선생님 결정 2026-12-05: 하위 환경별 연습 + 통합 단계, M4.5 재구성안 + M5 계획 검토 반영)
// 오리엔테이션(ORI) / 하위 환경 E1~E8 (각 Lv.1~3) / 통합 단계 INT (Lv.1~3)
// 오픈월드 전에는 모두 열려 있고 선생님이 학생별로 골라 준다(순서 강제 없음).
//
// 레벨 = 판 하나의 설계: 회사, 매판 바뀌는 것(random), 거리 변수(street.level → 신호 모드), 장면 시퀀스
// 시퀀스 항목 { scene, rubricArea, params, optional }
//   optional: 아직 만들지 않은 장면이면 건너뛰고 진행(그 판은 isFullSequence=false → 오픈월드 해금에 안 셈)
//   optional이 아닌 장면이 아직 없으면 그 레벨은 '준비 중'(선생님 화면에서 못 고름) — implementedScenes 기준 자동 판정
// order: 사건 데이터의 stageMin과 비교하는 난이도(0~5). 레벨이 올라갈수록 큼.
// 기존 1~5단계와의 대응은 docs/v3/v3_연습과정_재구성안.md 6장.

export const COMPANY_POOL = ['sunshine-bakery', 'blue-library']; // 지금 동네 지도·노선으로 출근 가능한 회사 (나머지는 회사 동네 지도가 생기면 추가)

const sunny = { startTime: true, weather: ['sunny'], incidents: 0, busPool: 'plain' };

export const orientation = {
  id: 'ORI', name: '처음 배우기', icon: '🧭', guided: true, // 학생에게 보이는 이름 — '오리엔테이션'은 어려운 말 (선생님 QA 2026-12-09)
  taskAnalysis: ['교통카드 챙겨 집 나서기', '빨간불에 기다리고 초록불에 건너기', '내 버스 번호 골라 타기', '자리에 앉기', '하차벨 누르고 내리기'],
  levels: {
    1: {
      title: '처음 해 보기', easy: '따라 하며 익혀요', order: 0,
      // 오리엔테이션: 버스 순서 고정(다른 번호 1대 보내기 → 200번 타기), 신호는 자동 멈춤으로 보여 주기 (M6 검토)
      // 회사는 중앙시장(두 정거장)의 햇살 마트: 한 번은 '아직', 그다음이 '내릴 곳' — 짧고 분명하게 (2026-12-24)
      companyId: 'haessal-mart', random: { startTime: false, weather: ['sunny'], incidents: 0, busPool: 'plain', fixedOrder: true }, street: { level: 1 },
      sequence: [
        // 출근 카드는 오리엔테이션 대본에 없어서 넣지 않음 (E1에서 연습)
        { scene: 'leaveHome', rubricArea: null }, // 우리 집 현관에서 시작 (선생님 2026-12-23: 더 리얼하게)
        { scene: 'walk', rubricArea: null, params: { from: 'home', to: 'board', map: 'haessal-dong-tutorial' } },
        { scene: 'busStop', rubricArea: null, params: { busCount: 2 } },
        { scene: 'busRide', rubricArea: null },
        { scene: 'result' },
      ],
    },
  },
};

export const environments = [
  {
    id: 'E1', name: '전날 준비', icon: '🗓️', rubricAreas: ['time', 'prep'],
    taskAnalysis: ['내일 회사와 출근 시간 확인', '이동 시간과 내 준비 시간 확인', '기상·출발 시각 정하기', '알람 맞추기', '알람이 켜졌는지 확인', '회사 준비물 확인', '필요한 것만 가방에 넣기'],
    levels: {
      1: { title: '카드 보고 시각 고르기', easy: '시각 카드에서 골라요', order: 1, companyId: 'sunshine-bakery', random: sunny, timePlan: 'A', street: { level: 0 },
        sequence: [{ scene: 'card', rubricArea: 'time', params: { timePlan: 'A' } }, { scene: 'alarm', rubricArea: 'time' }, { scene: 'bag', rubricArea: 'prep', params: { distractors: 2 } }, { scene: 'result' }] },
      2: { title: '시간 블록 놓기', easy: '준비 시간을 끌어 놓아요', order: 3, companyId: 'random', random: sunny, timePlan: 'B', street: { level: 0 }, planned: 'timePlanB',
        sequence: [{ scene: 'card', rubricArea: 'time', params: { timePlan: 'B' } }, { scene: 'alarm', rubricArea: 'time' }, { scene: 'bag', rubricArea: 'prep', params: { distractors: 3 } }, { scene: 'result' }] },
      3: { title: '지도 앱으로 계산하기', easy: '휴대폰 지도 앱을 봐요', order: 5, companyId: 'random', random: sunny, timePlan: 'C', street: { level: 0 }, planned: 'timePlanC',
        // 지도 앱 읽기는 출근 카드 방식 C 안에서 (M7)
        sequence: [{ scene: 'card', rubricArea: 'time', params: { timePlan: 'C' } }, { scene: 'alarm', rubricArea: 'time' }, { scene: 'bag', rubricArea: 'prep', params: { distractors: 3 } }, { scene: 'result' }] },
    },
  },
  {
    id: 'E2', name: '아침 준비', icon: '🌤️', rubricAreas: ['time', 'prep'],
    taskAnalysis: ['알람에 일어나기', '날씨 앱 보기', '날씨에 맞는 물건 고르기', '회사 준비물·교통카드 챙기기', '방해 물건 두고 나가기', '출발 시각에 나가기'],
    levels: {
      1: { title: '날씨 보고 챙기기', easy: '맑은 날·비 오는 날', order: 2, companyId: 'sunshine-bakery', random: { ...sunny, weather: ['sunny', 'rain'] }, street: { level: 0 },
        sequence: [{ scene: 'morning' }, { scene: 'weatherApp', rubricArea: 'prep' }, { scene: 'entryItems', rubricArea: 'prep', params: { itemsMode: 'weather' } }, { scene: 'result' }] },
      2: { title: '여러 날씨', easy: '더운 날·추운 날·미세먼지', order: 2, companyId: 'random', random: { ...sunny, weather: ['sunny', 'rain', 'hot', 'cold', 'dust'] }, street: { level: 0 },
        sequence: [{ scene: 'morning' }, { scene: 'weatherApp', rubricArea: 'prep' }, { scene: 'entryItems', rubricArea: 'prep', params: { itemsMode: 'weather' } }, { scene: 'result' }] },
      3: { title: '늦잠 잔 날', easy: '시간이 모자랄 때', order: 4, companyId: 'random', random: { ...sunny, weather: ['sunny', 'rain', 'cold'], incidents: 1, incidentPool: ['oversleep'] }, street: { level: 0 }, contactRule: 'whenLate',
        sequence: [{ scene: 'morning', rubricArea: 'time' }, { scene: 'weatherApp', rubricArea: 'prep' }, { scene: 'entryItems', rubricArea: 'prep', params: { itemsMode: 'weather' } }, { scene: 'contact', rubricArea: 'problem', optional: true }, { scene: 'result' }] },
    },
  },
  {
    id: 'E3', name: '동네 걷기', icon: '🚶', rubricAreas: ['walk'],
    taskAnalysis: ['집에서 나와 인도로 걷기', '교차점에서 갈 길 고르기', '횡단보도 앞에서 멈추기', '초록불에 건너기(깜빡이면 기다리기)', '맞는 쪽 정류장 찾기', '정류장 표지 방면 확인'],
    levels: {
      1: { title: '신호에서 자동으로 멈춰요', easy: '정류장까지 걸어가요', order: 1, rounds: 3, companyId: 'sunshine-bakery', random: sunny, street: { level: 1 },
        sequence: [{ scene: 'walk', rubricArea: 'walk', params: { from: 'home', to: 'board' } }, { scene: 'result' }] },
      2: { title: '신호 스스로 지키기', easy: '빨간불에 스스로 기다려요', order: 3, rounds: 3, companyId: 'random', random: sunny, street: { level: 3 },
        sequence: [{ scene: 'walk', rubricArea: 'walk', params: { from: 'home', to: 'board', chooseSide: true } }, { scene: 'result' }] },
      3: { title: '차와 공사', easy: '공사 중이면 돌아가요', order: 4, companyId: 'random', random: { ...sunny, incidents: 1, incidentPool: ['construction'] }, street: { level: 4 }, contactRule: 'whenLate',
        planned: 'vehicles', // 차량 통행·공사 우회 (M8: 햇살동 '차와 공사' 판 — 꿈길 횡단보도에 신호 없음)
        sequence: [{ scene: 'walk', rubricArea: 'walk', params: { from: 'home', to: 'board', chooseSide: true, vehicles: true, map: 'haessal-dong-traffic' } }, { scene: 'result' }] },
    },
  },
  {
    id: 'E4', name: '정류장', icon: '🚏', rubricAreas: ['board'],
    taskAnalysis: ['정류장 표지에서 방면 확인', '도착 안내 전광판 보기', '버스 앞 번호·종점 확인', '맞는 버스면 타고 아니면 보내기', '앞문으로 타며 교통카드 찍기'],
    levels: {
      1: { title: '번호 보고 타기', easy: '내 버스 번호를 찾아요', order: 1, rounds: 3, companyId: 'sunshine-bakery', random: sunny, street: { level: 1 },
        sequence: [{ scene: 'busStop', rubricArea: 'board', params: { busCount: 3 } }, { scene: 'result' }] },
      2: { title: '헷갈리는 번호', easy: '비슷한 번호·같은 색 버스', order: 3, rounds: 3, companyId: 'random', random: { ...sunny, busPool: 'tricky' }, street: { level: 3 },
        sequence: [{ scene: 'busStop', rubricArea: 'board', params: { busCount: 4 } }, { scene: 'result' }] },
      3: { title: '전광판이 고장 난 날', easy: '버스 앞을 직접 봐요', order: 4, rounds: 2, companyId: 'random', random: { ...sunny, busPool: 'tricky', incidents: 1, incidentPool: ['bit-broken'] }, street: { level: 3 }, contactRule: 'whenLate',
        sequence: [{ scene: 'busStop', rubricArea: 'board', params: { busCount: 4 } }, { scene: 'contact', rubricArea: 'problem', optional: true }, { scene: 'result' }] },
    },
  },
  {
    id: 'E5', name: '버스 안', icon: '🚌', rubricAreas: ['alight'],
    taskAnalysis: ['자리에 앉거나 손잡이 잡기', '이번·다음 정류장 전광판 보기', '내릴 곳이 이번 정류장일 때 하차벨', '버스가 완전히 멈출 때까지 기다리기', '뒷문으로 내리며 교통카드 찍기'],
    levels: {
      1: { title: '하차벨 누르기', easy: '내릴 곳에서 벨을 눌러요', order: 1, rounds: 2, companyId: 'sunshine-bakery', random: sunny, street: { level: 1 },
        sequence: [{ scene: 'busRide', rubricArea: 'alight' }, { scene: 'result' }] },
      2: { title: '비슷한 이름 정류장', easy: '이름이 비슷한 곳을 지나요', order: 3, rounds: 2, companyId: 'sunshine-bakery', random: { ...sunny, trapStopId: 'villa-front-a' }, street: { level: 3 },
        sequence: [{ scene: 'busRide', rubricArea: 'alight' }, { scene: 'result' }] },
      3: { title: '처음 가는 회사', easy: '다른 회사로 가요', order: 5, rounds: 2, companyId: 'blue-library', random: sunny, street: { level: 3 },
        sequence: [{ scene: 'busRide', rubricArea: 'alight' }, { scene: 'result' }] },
    },
  },
  {
    id: 'E6', name: '회사 찾아가기', icon: '🏢', rubricAreas: ['walk'],
    taskAnalysis: ['내린 곳 정류장 이름 확인', '회사 방향 랜드마크 찾기', '인도·횡단보도로 걷기', '회사 간판 확인', '회사 입구 찾기'],
    levels: {
      1: { title: '간판 보고 찾기', easy: '회사 간판을 찾아요', order: 2, rounds: 2, companyId: 'sunshine-bakery', random: sunny, street: { level: 1 },
        sequence: [{ scene: 'walk', rubricArea: 'walk', params: { from: 'alight', to: 'company' } }, { scene: 'result' }] },
      2: { title: '갈림길이 많은 길', easy: '랜드마크를 보고 가요', order: 3, rounds: 2, companyId: 'random', random: sunny, street: { level: 3 },
        sequence: [{ scene: 'walk', rubricArea: 'walk', params: { from: 'alight', to: 'company' } }, { scene: 'result' }] },
      3: { title: '처음 가는 동네', easy: '별빛동에서 회사를 찾아요', order: 5, companyId: 'blue-library', random: sunny, street: { level: 4 },
        // 처음 가는 동네(별빛동·푸른 도서관): 지도 앱 길찾기 화면은 나중에, 지금은 낯선 지도에서 이정표 없이 찾기
        sequence: [{ scene: 'walk', rubricArea: 'walk', params: { from: 'alight', to: 'company' } }, { scene: 'result' }] },
    },
    planned: 'companyMaps', // 회사 동네 지도가 생기면 열림 (M7)
  },
  {
    id: 'E7', name: '출근해서 일하기', icon: '🧑‍🍳', rubricAreas: ['work', 'prep'],
    taskAnalysis: ['출근 도장 찍기', '담당자에게 인사하기', '복장·준비물 점검', '오늘 할 일 듣기', '간단한 일 하기', '퇴근 인사·퇴근 도장'],
    levels: {
      1: { title: '출근 인사와 도장', easy: '인사하고 사원증 찍어요', order: 2, companyId: 'sunshine-bakery', random: sunny, street: { level: 0 },
        sequence: [{ scene: 'clockIn', rubricArea: 'work' }, { scene: 'work', rubricArea: 'work', params: { rounds: 1 } }, { scene: 'clockOut', rubricArea: 'work', params: { errorless: true } }, { scene: 'result' }] }, // Lv.1 퇴근 = 무오류 학습(정리하고 퇴근하는 순서를 틀릴 보기 없이 익힘)
      2: { title: '회사별 간단한 일', easy: '빵 포장·책 정리', order: 3, companyId: 'random', random: sunny, street: { level: 0 },
        sequence: [{ scene: 'clockIn', rubricArea: 'work' }, { scene: 'work', rubricArea: 'work', params: { rounds: 2 } }, { scene: 'clockOut', rubricArea: 'work' }, { scene: 'result' }] },
      3: { title: '준비물을 빠뜨린 날', easy: '빠진 것을 말해요', order: 4, companyId: 'random', random: sunny, street: { level: 0 },
        sequence: [{ scene: 'clockIn', rubricArea: 'work', params: { missingItem: true } }, { scene: 'work', rubricArea: 'work', params: { rounds: 2 } }, { scene: 'clockOut', rubricArea: 'work' }, { scene: 'result' }] },
    },
  },
  {
    id: 'E8', name: '돌발 상황 대처', icon: '📞', rubricAreas: ['problem'],
    taskAnalysis: ['무슨 일이 생겼는지 알기', '늦을지 판단하기', '대안 고르기(다음 버스·다른 길·임시 정류장)', '회사 담당자에게 연락하기', '누구·왜·언제 도착하는지 말하기'],
    levels: {
      1: { title: '버스가 늦어요', easy: '늦으면 연락해요', order: 4, companyId: 'sunshine-bakery', random: { ...sunny, incidents: 1, incidentPool: ['bus-delay', 'bus-delay-long'] }, street: { level: 1 }, contactRule: 'whenLate',
        sequence: [{ scene: 'busStop', rubricArea: 'board', params: { busCount: 3 } }, { scene: 'contact', rubricArea: 'problem' }, { scene: 'result' }] },
      2: { title: '만원 버스·카드·갑자기 비', easy: '다음 방법을 골라요', order: 4, companyId: 'random', random: { ...sunny, incidents: 1, incidentPool: ['crowded-bus', 'oversleep', 'card-low-balance', 'sudden-rain'] }, street: { level: 1 }, contactRule: 'whenLate',
        sequence: [{ scene: 'busStop', rubricArea: 'board', params: { busCount: 3 } }, { scene: 'contact', rubricArea: 'problem' }, { scene: 'result' }] },
      3: { title: '정류장이 옮겨진 날', easy: '안내문을 보고 가요', order: 5, companyId: 'random', random: { ...sunny, incidents: 2, incidentPool: ['stop-relocated', 'bus-delay-short'] }, street: { level: 3 }, contactRule: 'whenLate',
        sequence: [{ scene: 'walk', rubricArea: 'walk', params: { from: 'home', to: 'board' } }, { scene: 'busStop', rubricArea: 'board', params: { busCount: 3 } }, { scene: 'contact', rubricArea: 'problem' }, { scene: 'result' }] },
    },
  },
];

export const integration = {
  id: 'INT', name: '실전 출근', icon: '⭐', rubricAreas: ['time', 'prep', 'walk', 'board', 'alight', 'problem'],
  taskAnalysis: ['출근 카드 보고 시각 정하기', '날씨 보고 준비물 챙기기', '정류장까지 안전하게 걷기', '맞는 버스 타기', '내릴 곳에서 내리기', '문제가 생기면 연락하기'],
  levels: {
    1: { title: '기본 출근', easy: '집에서 회사 정류장까지', order: 1, companyId: 'sunshine-bakery', random: sunny, timePlan: 'A', street: { level: 1 },
      sequence: [
        { scene: 'card', rubricArea: 'time', params: { timePlan: 'A' }, optional: true },
        { scene: 'walk', rubricArea: 'walk', params: { from: 'home', to: 'board' } },
        { scene: 'busStop', rubricArea: 'board', params: { busCount: 3 } },
        { scene: 'busRide', rubricArea: 'alight' },
        { scene: 'result' },
      ] },
    2: { title: '헷갈리고 문제가 생기는 날', easy: '날씨·함정·돌발 상황', order: 4, companyId: 'random', random: { startTime: true, weather: ['sunny', 'rain', 'snow', 'dust'], incidents: 1, busPool: 'tricky', oppositeDirection: true, trapStopId: 'villa-front-a' }, timePlan: 'B', street: { level: 3 }, contactRule: 'whenLate', planned: 'timePlanB',
      sequence: [
        { scene: 'card', rubricArea: 'time', params: { timePlan: 'B' } },
        { scene: 'weatherApp', rubricArea: 'prep' },
        { scene: 'entryItems', rubricArea: 'prep', params: { itemsMode: 'weather' } },
        { scene: 'walk', rubricArea: 'walk', params: { from: 'home', to: 'board', chooseSide: true } },
        { scene: 'busStop', rubricArea: 'board', params: { busCount: 3 } },
        { scene: 'busRide', rubricArea: 'alight' },
        { scene: 'clockIn', rubricArea: 'work', optional: true },
        { scene: 'result' },
      ] },
    3: { title: '처음 가는 회사로 혼자', easy: '지도 앱으로 스스로', order: 5, companyId: 'random', random: { startTime: true, weather: ['sunny', 'rain', 'cold', 'hot'], incidents: 1, busPool: 'tricky', oppositeDirection: true }, timePlan: 'C', street: { level: 4 }, contactRule: 'whenLate', planned: 'timePlanC',
      sequence: [
        { scene: 'card', rubricArea: 'time', params: { timePlan: 'C' } }, // 지도 앱 읽기 포함
        { scene: 'weatherApp', rubricArea: 'prep' },
        { scene: 'entryItems', rubricArea: 'prep', params: { itemsMode: 'weather' } },
        { scene: 'walk', rubricArea: 'walk', params: { from: 'home', to: 'board', chooseSide: true } },
        { scene: 'busStop', rubricArea: 'board', params: { busCount: 4 } },
        { scene: 'busRide', rubricArea: 'alight' },
        { scene: 'walk', rubricArea: 'walk', params: { from: 'alight', to: 'company' } },
        { scene: 'clockIn', rubricArea: 'work', optional: true },
        { scene: 'result' },
      ] },
  },
};

// 오픈월드 해금 규칙 (선생님 확인 필요 8가지의 추천안. 선생님 설정에서 바꿀 수 있게 데이터로)
export const unlockRule = {
  targetId: 'INT', minLevel: 2, support: ['ga'], passes: 3, mode: 'cumulative',
  distinctCompanies: 2, requireFullSequence: true,
};

// 지금 만들어져 있는 장면 (M6~M8에서 늘어남) — 레벨 실행 가능 여부를 자동 판정
export const IMPLEMENTED_SCENES = ['leaveHome', 'walk', 'busStop', 'busRide', 'card', 'alarm', 'bag', 'morning', 'weatherApp', 'entryItems', 'contact', 'clockIn', 'work', 'clockOut', 'result'];
export const IMPLEMENTED_FEATURES = ['companyMaps', 'timePlanB', 'timePlanC', 'vehicles']; // + 'timePlanB'(시간 블록 화면), 'timePlanC'(지도 앱 화면)는 화면이 생기면 // 'vehicles'(차량 통행, M8), 'companyMaps'(회사 동네 지도 — M7: 햇살베이커리 앞·별빛동)

// 정류장에 함께 오는 버스 묶음 (회사 버스 외에 섞을 버스)
export const busPools = {
  plain: ['r310', 'r7211', 'rvillage06'],                 // 번호가 전혀 다른 버스
  tricky: ['r202', 'r2000', 'r200-1', 'r152', 'r310'],    // 비슷한 번호·같은 색·같은 행선판
};