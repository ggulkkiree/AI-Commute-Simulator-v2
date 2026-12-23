// 사건 요소 풀 (기획서 4·7장, ARCHITECTURE 검토 반영: 선언적 효과 타입, M1 데이터 검토 반영)
// 장면은 아래 효과 종류(type)만 해석한다. 새 사건은 효과를 조합해서 만든다.
export const EFFECT_TYPES = [
  'requireItem',     // { itemIds, mode: 'any'|'all' } 이 물건이 없으면 결과(예: 비 맞음) 발생
  'addMinutes',      // { minutes, reason } 시간이 지나감 (예: 늦잠)
  'delayBus',        // { minutes } 버스 도착이 늦어짐
  'skipBus',         // { count } 만원 버스라 다음 n대를 못 탐
  'relocateStop',    // { stopId, toStopId, notice } 정류장 임시 이동 안내문 (toStopId는 같은 노선이 서는 정류장이어야 함: 무결성 검사)
  'speedFactor',     // { scene, factor } 걷기 속도 변화 (예: 눈길)
  'blockPath',       // { mapId, segmentId, notice } 공사로 길 막힘 → 돌아가기
  'disableCue',      // { cue: 'bit'|'announcement'|'phone' } 정보 단서가 고장·약화 (예: 전광판 고장)
  'shiftStartTime',  // { minutes, from } 담당자 연락으로 출근 시간 변경
  'cardProblem',     // { kind: 'lowBalance'|'forgotten' } 교통카드 문제 → 충전·대체 행동 선택
  'weatherChange',   // { to: 'rain', at: 'busStop' } 장면 도중 날씨가 바뀜 (갑자기 비, M8)
  'insertRecovery',  // { trigger: 'missedStop'|'wrongBus'|'oppositeBus', recovery } 실수 후 복구 장면을 끼워 넣음
];

// 실수 후 복구 방법 (insertRecovery가 가리킴). 장면 시퀀스를 동적으로 덧붙인다.
export const recoveries = {
  missedStop: { scenes: ['alightNext', 'crossToPairStop', 'busStopInbound'], addMinutesApprox: 10 },
  wrongBus: { scenes: ['alightNext', 'crossToPairStop', 'busStopInbound', 'busStop'], addMinutesApprox: 15 },
  oppositeBus: { scenes: ['alightNext', 'crossToPairStop', 'busStop'], addMinutesApprox: 12 },
};

export const weather = [
  { id: 'sunny', name: '맑음', icon: 'sun', effects: [] },
  { id: 'rain', name: '비', icon: 'rain', effects: [{ type: 'requireItem', itemIds: ['umbrella'], mode: 'all' }, { type: 'speedFactor', scene: 'walk', factor: 0.9 }] },
  { id: 'hot', name: '더움', icon: 'hot', effects: [{ type: 'requireItem', itemIds: ['water', 'fan'], mode: 'any' }] },
  { id: 'cold', name: '추움', icon: 'cold', effects: [{ type: 'requireItem', itemIds: ['coat'], mode: 'all' }] },
  { id: 'dust', name: '미세먼지 나쁨', icon: 'dust', effects: [{ type: 'requireItem', itemIds: ['mask'], mode: 'all' }] },
  { id: 'snow', name: '눈', icon: 'snow', effects: [{ type: 'requireItem', itemIds: ['coat'], mode: 'all' }, { type: 'speedFactor', scene: 'walk', factor: 0.8 }, { type: 'delayBus', minutes: 5 }] },
];

// 실수로 생기는 상황(정류장 지나침, 잘못 탑승)은 사건 풀에 넣지 않고 언제든 insertRecovery로 처리한다.
export const incidents = [
  { id: 'oversleep', name: '늦잠', stageMin: 4, effects: [{ type: 'addMinutes', minutes: 15, reason: '알람을 끄고 다시 잠들었어요' }] },
  { id: 'bus-delay', name: '버스 지연', stageMin: 4, effects: [{ type: 'delayBus', minutes: 15 }] },
  { id: 'bus-delay-short', name: '버스 조금 지연', stageMin: 99, effects: [{ type: 'delayBus', minutes: 10 }] }, // 정류장이 옮겨진 날(E8 3단계)에만: 새 정류장까지 더 걸은 시간과 합쳐져, 늦는 날과 안 늦는 날이 섞여 나오게
  { id: 'bus-delay-long', name: '버스 많이 지연', stageMin: 99, effects: [{ type: 'delayBus', minutes: 25 }] }, // 거의 늘 늦는 날 — 연락하기를 배우는 연습에서만 (stageMin 99 = 저절로는 안 뽑힘)
  { id: 'crowded-bus', name: '만원 버스', stageMin: 4, effects: [{ type: 'skipBus', count: 1 }] },
  { id: 'construction', name: '공사 중 길 막힘', stageMin: 4, effects: [{ type: 'blockPath', mapId: 'haessal-dong', segmentId: 'main-crossing', notice: '공사 중입니다. 돌아가 주세요.' }] },
  // 200번과 510번 모두 서는 햇살동주민센터로 이동 → 어느 단계에서 뽑혀도 탈 수 있음
  { id: 'stop-relocated', name: '정류장 임시 이동', stageMin: 4, effects: [{ type: 'relocateStop', stopId: 'home-front-a', toStopId: 'community-center-a', notice: '공사로 햇살아파트 정류장을 햇살동주민센터 앞으로 임시 이동합니다.' }] },
  { id: 'bit-broken', name: '도착 안내 전광판 고장', stageMin: 4, effects: [{ type: 'disableCue', cue: 'bit' }] },
  { id: 'card-low-balance', name: '교통카드 잔액 부족', stageMin: 4, effects: [{ type: 'cardProblem', kind: 'lowBalance' }] },
  // 정류장에서 기다리는 중 비가 오기 시작: 우산 있으면 펼치기, 없으면 정류장 지붕 아래에서 기다리기 (Antigravity 설계, M8)
  { id: 'sudden-rain', name: '갑자기 비', stageMin: 4, effects: [{ type: 'weatherChange', to: 'rain', at: 'busStop' }] },
  // 아직 화면에 없는 일 (stageMin 99 = 안 뽑힘): 뽑히면 아무 일도 없는데 '문제가 생겼어요'가 됨 (2026-12-24)
  { id: 'shift-earlier', name: '오늘은 30분 일찍', stageMin: 99, effects: [{ type: 'shiftStartTime', minutes: -30, from: 'manager' }] },
];
