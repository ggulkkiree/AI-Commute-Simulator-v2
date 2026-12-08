// 오픈월드(M11) 정적 데이터 — 취업센터, 직무 4종, 회사별 오픈월드 근무 조건, 하루 판 설계, 최저임금
// 선생님 확정(2026-12-08): 한 직장의 출근 시간은 늘 같음. 오후 출근은 오후 회사(별빛 카페 13:00)에 취업했을 때.
// 시급은 최저임금 ~ 최저임금+1,000원 (최저임금 아래 없음)

/** 취업센터 회사 id (world/companies.js, openWorldOnly) — 취업 전에는 '취업센터로 출근'이 그날 퀘스트 */
export const JOB_CENTER_ID = 'job-center';

/** 직무 4종 (훈련 과목 = 근무 미니 과제). companyId = 그 일의 근무 미니 과제를 가진 회사 */
export const JOB_TYPES = {
  packing: { name: '빵 포장', icon: '📦', companyId: 'sunshine-bakery' },
  library: { name: '도서 분류', icon: '📚', companyId: 'blue-library' },
  cafe: { name: '음료 순서', icon: '☕', companyId: 'byeolbit-cafe' },
  boxes: { name: '상자 분류', icon: '🚚', companyId: 'green-logistics' },
};
/** 취업센터에서 배울 수 있는 직무 (OW4: 4종 모두) */
export const TRAINING_JOBS = ['packing', 'library', 'cafe', 'boxes'];

/** 회사별 오픈월드 근무 조건: 출근 시간은 하나로 고정, 하루 근무 시간, 제안 등급(entry=Lv.1, mid=Lv.2+신뢰도 60), 시급 우대 */
export const OW_JOBS = [
  { companyId: 'sunshine-bakery', jobType: 'packing', startTime: '09:00', workHours: 4, tier: 'entry', wageBonus: 0 },
  { companyId: 'blue-library', jobType: 'library', startTime: '09:30', workHours: 4, tier: 'entry', wageBonus: 0 },
  { companyId: 'byeolbit-cafe', jobType: 'cafe', startTime: '13:00', workHours: 4, tier: 'mid', wageBonus: 300 },
  { companyId: 'green-logistics', jobType: 'boxes', startTime: '08:30', workHours: 4, tier: 'mid', wageBonus: 300 },
];

/** 연도별 최저임금(시급, 원) — 학생이 최저임금이 해마다 바뀐다는 것도 알게 */
export const MIN_WAGE = { 2025: 10030, 2026: 10320 };
export const WAGE_YEAR = 2026;

/** 오픈월드 하루 판 설계 (buildRun에 stage로 직접 넘김 — 연습 과정 stages 목록에는 넣지 않음) */
export const OW_STAGE = {
  id: 'OW-DAY',
  targetId: 'OW',
  level: 1,
  title: '오픈월드 하루',
  order: 3,
  companyId: JOB_CENTER_ID,
  random: { startTime: false, weather: ['sunny', 'rain', 'cold', 'hot'], incidents: 0, busPool: 'plain' },
  timePlan: 'A',
  street: { level: 1 },
  contactRule: null,
  guided: false,
  rounds: 1,
  sequence: [{ scene: 'busStop', params: { busCount: 3 } }],
};

export const AFTERNOON_FROM = '12:00'; // 이 시각부터 '오후 출근'
export const EARLY_OK_MIN = 30; // 출근 시간보다 이만큼 이른 것까지 '정시' (그보다 이르면 '너무 일찍')
