// 오픈월드(M11) 정적 데이터 — 취업센터, 직무 4종, 회사별 오픈월드 근무 조건
// 선생님 확정(2026-12-08): 한 직장의 출근 시간은 늘 같음. 오후 출근은 오후 회사(별빛 카페 13:00)에 취업했을 때.

/** 취업센터: 취업 전에는 '취업센터로 출근'이 그날 퀘스트 (중앙시장 앞, 200번) */
export const JOB_CENTER = {
  id: 'job-center',
  name: '햇살 취업센터',
  job: '직무 훈련',
  boardStopId: 'home-front-a',
  alightStopId: 'central-market-a',
  routeId: 'r200',
  direction: 'outbound',
  startTime: '10:00',
  walkMinutes: { homeToStop: 5, stopToCompany: 4 },
  requiredItems: ['transit-card', 'phone'],
  extraItems: [],
};

/** 직무 4종 (훈련 과목 = 근무 미니 과제) */
export const JOB_TYPES = {
  packing: { name: '빵 포장', icon: '📦' },
  library: { name: '도서 분류', icon: '📚' },
  cafe: { name: '음료 순서', icon: '☕' },
  boxes: { name: '상자 분류', icon: '🚚' },
};

/** 회사별 오픈월드 근무 조건: 출근 시간은 하나로 고정, 하루 근무 시간, 제안 등급 */
export const OW_JOBS = [
  { companyId: 'sunshine-bakery', jobType: 'packing', startTime: '09:00', workHours: 4, tier: 'entry' },
  { companyId: 'blue-library', jobType: 'library', startTime: '09:30', workHours: 4, tier: 'entry' },
  { companyId: 'byeolbit-cafe', jobType: 'cafe', startTime: '13:00', workHours: 4, tier: 'mid' },
  { companyId: 'green-logistics', jobType: 'boxes', startTime: '08:30', workHours: 4, tier: 'mid' },
];

export const AFTERNOON_FROM = '12:00'; // 이 시각부터 '오후 출근'
