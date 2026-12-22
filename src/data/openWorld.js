// 오픈월드(M11) 정적 데이터 — 취업센터, 직무 7종, 회사별 오픈월드 근무 조건, 하루 판 설계, 최저임금
// 선생님 확정(2026-12-08): 한 직장의 출근 시간은 늘 같음. 오후 출근은 오후 회사(별빛 카페 13:00)에 취업했을 때.
// 시급은 최저임금 ~ 최저임금+1,000원 (최저임금 아래 없음)

/** 취업센터 회사 id (world/companies.js, openWorldOnly) — 취업 전에는 '취업센터로 출근'이 그날 퀘스트 */
export const JOB_CENTER_ID = 'job-center';

/** 직무 7종 (훈련 과목 = 근무 미니 과제). companyId = 그 일의 근무 미니 과제를 가진 회사 */
export const JOB_TYPES = {
  packing: { name: '빵 포장', icon: '📦', companyId: 'sunshine-bakery' },
  library: { name: '도서 분류', icon: '📚', companyId: 'blue-library' },
  cafe: { name: '음료 순서', icon: '☕', companyId: 'byeolbit-cafe' },
  boxes: { name: '상자 분류', icon: '🚚', companyId: 'green-logistics' },
  shelf: { name: '마트 진열', icon: '🛒', companyId: 'haessal-mart' },
  laundry: { name: '세탁물 정리', icon: '🧺', companyId: 'pogeun-laundry' },
  cleaning: { name: '청소', icon: '🧹', companyId: 'banjjak-clean' },
};
/** 취업센터에서 배울 수 있는 직무 */
export const TRAINING_JOBS = ['packing', 'library', 'cafe', 'boxes', 'shelf', 'laundry', 'cleaning'];

/** 회사별 오픈월드 근무 조건: 출근 시간은 하나로 고정, 하루 근무 시간, 제안 등급(entry=Lv.1, mid=Lv.2+신뢰도 60), 시급 우대 */
export const OW_JOBS = [
  { companyId: 'sunshine-bakery', jobType: 'packing', startTime: '09:00', workHours: 4, tier: 'entry', wageBonus: 0 },
  { companyId: 'blue-library', jobType: 'library', startTime: '09:30', workHours: 4, tier: 'entry', wageBonus: 0 },
  { companyId: 'byeolbit-cafe', jobType: 'cafe', startTime: '13:00', workHours: 4, tier: 'mid', wageBonus: 300 },
  { companyId: 'green-logistics', jobType: 'boxes', startTime: '08:30', workHours: 4, tier: 'mid', wageBonus: 300 },
  { companyId: 'haessal-mart', jobType: 'shelf', startTime: '10:00', workHours: 4, tier: 'entry', wageBonus: 0 },
  { companyId: 'pogeun-laundry', jobType: 'laundry', startTime: '09:30', workHours: 4, tier: 'entry', wageBonus: 0 },
  { companyId: 'banjjak-clean', jobType: 'cleaning', startTime: '09:00', workHours: 4, tier: 'mid', wageBonus: 300 },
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

/**
 * 주급·주간 평가·근태 (OW6) — 숫자는 선생님이 바꿀 수 있게 여기에
 * - 5일 일할 때마다 주급 = 그날그날 일한 시간 × 시급 (지각하면 일한 시간만큼만, 선생님 확정)
 * - 주간 평가: 우수(5일 모두 정시 + 정확도 평균 85↑) 시급 +200, 좋음(정시 4일↑ + 70↑) 그대로, 노력 −200
 *   시급은 최저임금 ~ 최저임금+1,000원 (최저임금 아래로 안 내려감, 선생님 확정)
 * - 근태: 지각한 날 = 경고 1. 경고 2번이면 "한 번 더 늦으면 일을 그만두게 돼요" 알림, 3번이면 해고 → 취업센터로 (기술·저축은 그대로)
 *   지각 없이 한 주를 마치면 경고 1 줄어듦
 */
export const WORK_RULES = {
  payEveryDays: 5,
  wageStep: 200,
  wageCapAboveMin: 1000,
  grades: [
    { id: 'great', name: '우수', icon: '🌟', minOnTime: 5, minAcc: 85, wageDelta: 1 },
    { id: 'good', name: '좋음', icon: '👍', minOnTime: 4, minAcc: 70, wageDelta: 0 },
    { id: 'effort', name: '노력', icon: '🌱', minOnTime: 0, minAcc: 0, wageDelta: -1 },
  ],
  warnAt: 2,
  fireAt: 3,
  cleanWeekForgives: 1,
  firedTrustDrop: 10,
};

/** 정착 퀘스트 (OW6): 차례대로 열림. later = 그 기능이 생기면 열림 (교통카드 잔액·퇴근길 버스 → OW7) */
export const SETTLE_QUESTS = [
  { id: 'first_work', icon: '🏢', title: '첫 출근 하기', desc: '새 회사에 처음 출근해요' },
  { id: 'clean_week', icon: '⏰', title: '한 주 동안 지각 없이', desc: '5일 모두 늦지 않게 출근해요' },
  { id: 'first_pay', icon: '💰', title: '첫 주급 받기', desc: '5일 일하면 주급을 받아요' },
  { id: 'save_goal', icon: '🐷', title: '저축 30만 원 모으기', desc: '받은 주급을 모아요', goal: 300000 },
  { id: 'card_charge', icon: '💳', title: '교통카드 충전하기', desc: '잔액이 모자라기 전에 충전해요' },
  { id: 'commute_home', icon: '🚌', title: '퇴근길 버스 타기', desc: '일이 끝나면 버스를 타고 집에 가요' },
];

/**
 * 직급 (OW7): 수습 → 정직원 → 선임. 주급날에 확인 — 주급 받은 주 수 + 그 주 평가가 '노력'이 아님 + 신뢰도
 * 승급하면 시급 +300원 (그래도 최저임금+1,000원까지, 선생님 확정)
 */
export const RANKS = [
  { rank: 1, name: '수습' },
  { rank: 2, name: '정직원', needWeeks: 2, minTrust: 60, wageUp: 300 },
  { rank: 3, name: '선임', needWeeks: 6, minTrust: 80, wageUp: 300 },
];
/** 이직 제안이 오기 시작하는 직급 (정직원부터) */
export const TRANSFER_FROM_RANK = 2;

/** 교통카드 (OW7): 회사 출근 날 버스 요금(카드, 간선 1,500원)이 빠짐. 취업센터 가는 날은 교통비 지원 */
export const CARD_RULES = { fare: 1500, chargeUnits: [10000, 20000], centerFareSupport: true, homeFare: true }; // homeFare: 퇴근길 버스도 요금이 빠짐 (OW8)

/** 배지 도감 (OW7) — 별·스티커 대신 직장인 느낌의 배지 (Antigravity 제안, 선생님 확인 필요의 보상 표현과 연결) */
export const BADGES = [
  { id: 'first_job', icon: '🎉', name: '첫 취업', desc: '처음으로 회사에 취업했어요' },
  { id: 'interview_perfect', icon: '🎤', name: '면접 만점', desc: '면접 질문에 모두 처음에 잘 대답했어요' },
  { id: 'first_pay', icon: '💰', name: '첫 주급', desc: '처음으로 주급을 받았어요' },
  { id: 'clean_week', icon: '⏰', name: '지각 없는 한 주', desc: '5일 모두 늦지 않았어요' },
  { id: 'week_great', icon: '🌟', name: '우수 사원', desc: '주간 평가 우수를 받았어요' },
  { id: 'card_charge', icon: '💳', name: '교통카드 충전', desc: '내 돈으로 교통카드를 충전했어요' },
  { id: 'save_goal', icon: '🐷', name: '저축 30만 원', desc: '주급을 모아 30만 원을 저축했어요' },
  { id: 'rank_2', icon: '🪪', name: '정직원', desc: '수습을 마치고 정직원이 되었어요' },
  { id: 'rank_3', icon: '🏅', name: '선임', desc: '선임이 되었어요' },
  { id: 'job_change', icon: '🔁', name: '이직', desc: '더 맞는 회사로 옮겼어요' },
  { id: 'commute_home', icon: '🏠', name: '퇴근길 성공', desc: '퇴근 버스를 타고 집 앞에서 잘 내렸어요' },
];

export const AFTERNOON_FROM = '12:00'; // 이 시각부터 '오후 출근'
export const EARLY_OK_MIN = 30; // 출근 시간보다 이만큼 이른 것까지 '정시' (그보다 이르면 '너무 일찍')
