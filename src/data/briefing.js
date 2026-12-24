// 장면 시작 전 안내 카드 (선생님 요청 2026-12-08: "버스 타기!" 하고 바로 시작하지 말고, 이번에는 뭘 해 볼지 먼저 설명)
// 장면마다: 아이콘·짧은 이름·이번에 할 일 2~3개(쉬운 해요체). 답을 미리 알려 주지 않게 '무엇을 할지'만 말한다
// (예: 회사 연락은 늦는지 스스로 판단, 출근 준비물 빠짐 같은 함정은 말하지 않음)
import { josa } from '../engine/korean.js';
import { formatClock } from '../engine/clock.js';

const BG = {
  evening: '/images/scenes/v4/room-evening.webp',
  morning: '/images/scenes/v4/room-morning.webp',
  wake: '/images/scenes/v4/room-wake.webp',
  stop: '/images/scenes/v4/stop-empty.webp',
  ride: '/images/scenes/v4/bus-aisle.webp',
  hall: '/images/scenes/v4/home-hall.webp',
  office: '/images/scenes/v4/office.webp',
  town: '/town/haessal-dong.webp',
};

/** 회사 그림: 그 회사 건물 (마을 그림에서 오림 — scripts/avatar/cut_places.py) */
export const placeOf = (id) => (id ? `place-${id}` : 'company');

/** 일하는 방 그림: 회사마다 다름 (images/scenes/v4, 2026-12-24) */
const WORK_ROOM = { 'blue-library': 'work-library', 'byeolbit-cafe': 'work-cafe', 'green-logistics': 'work-logistics', 'haessal-mart': 'work-mart', 'pogeun-laundry': 'work-laundry', 'banjjak-clean': 'work-clean' };
export const workRoomOf = (id) => WORK_ROOM[id] ?? 'worktable';

/** '일하기' 그림: 그 회사에서 하는 일 (빵 포장이 아닌 회사) */
const WORK_PIC = { 'blue-library': 'sort-books', 'byeolbit-cafe': 'coffee', 'green-logistics': 'boxes', 'haessal-mart': 'cart', 'pogeun-laundry': 'basket', 'banjjak-clean': 'mop' };
/** '인사' 그림: 그 회사 안에서 그 회사 담당자께 (햇살 베이커리는 greet) */
const GREET_PIC = { 'blue-library': 'greet-library', 'byeolbit-cafe': 'greet-cafe', 'green-logistics': 'greet-logistics', 'haessal-mart': 'greet-mart', 'pogeun-laundry': 'greet-laundry', 'banjjak-clean': 'greet-clean' };
/** 회사마다 달라지는 그림: company = 그 회사 건물, work = 그 회사 일, greet = 그 회사 담당자께 인사 (workId = 취업센터에서 배우는 일의 회사) */
export const ownPic = (pic, companyId, workId = companyId) => (pic === 'company' ? placeOf(companyId) : pic === 'work' ? WORK_PIC[workId] ?? pic : pic === 'greet' ? GREET_PIC[companyId] ?? pic : pic);

/** 장면 그림 (왼쪽 타임라인의 전체 줄) */
export const SCENE_PIC = {
  leaveHome: 'door', card: 'plan', alarm: 'alarm', bag: 'bag', morning: 'wakeup', weatherApp: 'weather', entryItems: 'pick', walk: 'walk', busStop: 'bus', busRide: 'sit',
  contact: 'phone', clockIn: 'idcard', work: 'work', clockOut: 'bye', homeSide: 'stop',
};

/** 채점 영역 그림과 짧은 이름 (결과 화면) */
export const AREA_PIC = {
  time: ['alarm', '시간'], prep: ['bag', '준비물'], walk: ['walk', '걷기'], board: ['board', '버스 타기'], alight: ['getoff', '내리기'], problem: ['phone', '연락'], work: ['work', '일하기'],
};

/** 연습 그림 (연습 홈·내가 고르기) */
export const PRACTICE_PIC = {
  ORI: 'door', E1: 'plan', E2: 'weather', E3: 'walk', E4: 'stop', E5: 'bell', E6: 'company', E7: 'work', E8: 'phone', INT: 'bus',
};
export const PRACTICE_SHORT = { E6: '회사 찾기', E7: '일하기', E8: '돌발 상황' }; // 카드에 다 안 들어가는 이름만

/** 연습 홈에서 하는 말: 연습 이름이 아니라 배울 것을 (선생님 QA 2026-12-24: "'처음 배우기'가 아니라 처음 배워야 하는 기술을 알려 줘야지") */
export const PRACTICE_LEARN = {
  ORI: '오늘은 버스 타는 법을 배워요.', E1: '오늘은 알람을 맞추고 가방을 챙겨요.', E2: '오늘은 일어나서 나갈 준비를 해요.', E3: '오늘은 정류장까지 안전하게 걸어가요.', E4: '오늘은 내 버스를 찾아서 타요.',
  E5: '오늘은 내릴 곳에서 벨을 누르고 내려요.', E6: '오늘은 버스에서 내려서 회사를 찾아가요.', E7: '오늘은 회사에서 인사하고 일해요.', E8: '오늘은 문제가 생겼을 때 할 일을 배워요.', INT: '오늘은 집에서 회사까지 가요.',
};
/** 학생에게 보이는 제목이 선생님 화면의 이름과 다른 것 */
export const PRACTICE_TITLE = { ORI: '버스 타는 법' };

/** 장면 이름 (진행 순서 띠에 씀) */
export const SCENE_BRIEF_NAME = {
  leaveHome: '집 나서기',
  card: '출근 계획', alarm: '알람 맞추기', bag: '가방 챙기기', morning: '아침 준비', weatherApp: '날씨 보기',
  entryItems: '준비물 챙기기', walk: '걷기', busStop: '버스 타기', busRide: '버스 안', contact: '회사에 연락',
  clockIn: '출근하기', work: '일하기', clockOut: '퇴근하기', homeSide: '퇴근길 정류장',
};
const HOME_NAME = { busStop: '집 가는 버스', busRide: '집 가는 버스 안' }; // 퇴근길 (OW8)

/**
 * 선생님 QA(2026-12-09): "설명 없이 막 시작한다. 애들은 구조를 모른다. 대신 딱 필요한 설명만."
 * → 안내 카드 = ① 한 문장: 지금부터 무슨 연습인지(lead) ② 할 일 2~3줄(todo) ③ 이렇게 해요: 손으로 어떻게 하는지 한 줄(how)
 * @param step  연습 장면 { scene, params }
 * @param ctx   { plan, company, boardStop, alightStop, person, level }
 * @returns { icon, name, lead, todo: string[], how, bg, pose }
 */
export function briefOf(step, ctx = {}) {
  const b = briefBase(step, ctx);
  return { ...b, lead: b.lead ?? `${b.name} 연습을 해요.`, how: b.how ?? HOW[step?.scene]?.(step?.params ?? {}, ctx.level) ?? null };
}

// 손으로 어떻게 하는지 (화면 조작) — 한 줄
const HOW = {
  leaveHome: () => '밝게 보이는 곳을 눌러요.',
  card: (p) => (p.timePlan === 'B' ? '블록을 눌러 시간표 칸에 놓아요.' : '아래에 있는 시각 중 하나를 눌러 골라요.'),
  alarm: () => "▲▼ 버튼으로 시·분을 맞추고 '저장'을 눌러요.",
  bag: () => '물건을 누르면 가방에 들어가요. 다시 누르면 빠져요.',
  morning: () => '화면에 나오는 버튼을 차례로 눌러요.',
  weatherApp: () => "챙길 것을 누르고 '다 골랐어요'를 눌러요.",
  entryItems: () => "챙길 물건을 누르고 '나가요'를 눌러요.",
  // 다 = 누르며 걷기로 시작. '동그라미'는 정류장 표시와 헷갈려서 '내 얼굴'·'하얀 점'으로 (3자 검토 2026-12-10)
  walk: (p, level) => (level === 'da' ? '길 위의 하얀 점을 누르면 그쪽으로 걸어가요.' : '지도 위의 내 얼굴을 손가락으로 끌어서 길을 따라 걸어요.'),
  homeSide: () => '표지판을 눌러서 골라요.',
  busStop: () => "버스가 서면 '타요' 또는 '보내요'를 눌러요.",
  busRide: () => "내릴 곳이 나오면 빨간 '하차벨'을 눌러요.",
  contact: () => '휴대폰 화면에서 누를 것을 차례로 눌러요.',
  clockIn: () => '화면에 나오는 버튼을 차례로 눌러요.',
  work: () => '주문서를 보고 하나씩 눌러서 해요.',
  clockOut: () => '화면에 나오는 버튼을 차례로 눌러요.',
};

function briefBase(step, ctx) {
  const { plan, company, boardStop, alightStop, person } = ctx;
  const p = step?.params ?? {};
  const t = (m) => (Number.isFinite(m) ? formatClock(m) : null);
  switch (step?.scene) {
    case 'leaveHome':
      return { icon: '🚪', name: '집 나서기', lead: '집에서 나가는 연습을 해요.', bg: BG.hall, todo: ['교통카드를 챙겨요.', '문을 열고 나가요.'] };
    case 'card':
      return { icon: '🗂️', name: '출근 계획 세우기', lead: '출근 계획을 세우는 연습을 해요.', bg: BG.evening, todo: [
        t(plan?.startTime) ? `오늘은 ${t(plan.startTime)}까지 출근해요.` : '오늘 출근 시간을 확인해요.',
        p.timePlan === 'B' ? '준비하는 시간을 순서대로 놓아 봐요.' : p.timePlan === 'C' ? '지도 앱으로 걸리는 시간을 알아봐요.' : '언제 일어나고 언제 나가야 하는지 봐요.',
      ] };
    case 'alarm':
      return { icon: '⏰', name: '알람 맞추기', lead: '내일 아침에 일어날 알람을 맞추는 연습을 해요.', bg: BG.evening, todo: ['내일 아침 일어날 시각을 생각해요.', '그 시각에 알람을 맞춰요.'] };
    case 'bag':
      return { icon: '🎒', name: '가방 챙기기', lead: '내일 회사에 들고 갈 가방을 챙기는 연습을 해요.', bg: BG.evening, todo: ['내일 회사에 가져갈 물건을 가방에 넣어요.', '필요 없는 물건은 넣지 않아요.'] };
    case 'morning':
      return { icon: '🪥', name: '아침 준비', lead: '아침에 일어나서 준비하는 연습을 해요.', bg: BG.wake, todo: ['나의 아침 준비를 순서대로 해요.', '시계를 보면서 늦지 않게 준비해요.'] };
    case 'weatherApp':
      return { icon: '🌦️', name: '날씨 보기', lead: '휴대폰으로 오늘 날씨를 보는 연습을 해요.', bg: BG.morning, todo: ['휴대폰 날씨 앱을 열어요.', '오늘 날씨가 어떤지 확인해요.'] };
    case 'entryItems':
      return { icon: '🚪', name: '나가기 전에 챙기기', lead: '집을 나가기 전에 물건을 챙기는 연습을 해요.', bg: BG.hall, todo: [
        '현관에서 오늘 필요한 물건을 챙겨요.',
        p.itemsMode === 'weather' ? '오늘 날씨에 맞는 물건도 생각해요.' : '회사에 꼭 가져갈 물건을 잊지 않아요.',
      ] };
    case 'walk':
      if (p.from === 'alight') {
        // 선생님 QA·3자 검토(2026-12-10): 목표 한 문장 + 할 일 하나. 신호등 규칙은 첫 횡단보도 앞에서 알려 줌
        return { icon: '🚶', name: '회사까지 걷기', lead: `${company?.name ?? '회사'}까지 걸어가는 연습을 해요.`, bg: null, mapPreview: true, todo: ['간판을 보고 회사를 찾아요.'] };
      }
      return { icon: '🚶', name: '정류장까지 걷기', lead: `${boardStop?.name ? `${boardStop.name} ` : ''}정류장까지 걸어가는 연습을 해요.`, bg: null, mapPreview: true, todo: [
        p.chooseSide ? '버스를 타는 쪽 정류장(방면)을 골라요.' : '지도에서 나와 정류장을 찾아요.',
      ] };
    case 'homeSide':
      return { icon: '🏠', name: '퇴근길 정류장 고르기', lead: '집에 가는 버스 정류장을 찾는 연습을 해요.', bg: BG.stop, todo: [
        '일이 끝났어요. 이제 버스를 타고 집에 가요.',
        `정류장 표지판 두 개를 봐요. 노선도에 ${josa(alightStop?.name ?? '우리 집 정류장', '이/가')} 있는 쪽을 눌러요.`,
      ] };
    case 'busStop':
      if (p.home) {
        return { icon: '🚏', name: '집에 가는 버스 타기', lead: '집에 가는 버스를 찾아서 타는 연습을 해요.', bg: BG.stop, todo: [
          plan?.busNumber ? `집에 가는 ${plan.busNumber}번 버스를 기다려요.` : '집에 가는 버스를 기다려요.',
          '버스가 오면 앞 번호를 보고, 내 버스인지 확인해요.',
        ] };
      }
      return { icon: '🚏', name: '버스 타기', lead: '내가 탈 버스를 찾아서 타는 연습을 해요.', bg: BG.stop, todo: [
        plan?.busNumber ? `${plan.busNumber}번 버스를 기다려요.` : '내 버스를 기다려요.',
        '버스가 오면 앞 번호를 보고, 내 버스인지 확인해요.',
      ] };
    case 'busRide':
      return { icon: '🚌', name: p.home ? '집에 가는 버스 안' : '버스 안', lead: alightStop?.name ? `버스 안에서 "${alightStop.name}"에 내리는 연습을 해요.` : '버스 안에서 내릴 곳에 내리는 연습을 해요.', bg: BG.ride, todo: [
        "전광판의 '이번 정류장'을 잘 봐요.",
        '하차벨을 누르고, 버스가 멈추면 일어나요.',
      ] };
    case 'contact':
      return { icon: '📱', name: '회사에 연락하기', lead: '회사에 연락하는 연습을 해요.', bg: ctx.onBus ? BG.ride : BG.hall, todo: [
        '오늘 출근길에 문제가 생겼어요.',
        '회사에 늦을 것 같은지 생각해요.',
        `늦을 것 같으면 ${person?.name ?? '담당자'}께 문자로 알려요.`,
      ] };
    case 'clockIn':
      return { icon: '🏢', name: '출근하기', lead: '회사에 도착해서 출근하는 연습을 해요.', bg: BG.office, todo: ['회사에 들어가서 인사해요.', '사원증을 찍어요.'] };
    case 'work':
      return { icon: '🧑‍🔧', name: '일하기', lead: '회사에서 일하는 연습을 해요.', bg: `/images/scenes/v4/${workRoomOf(company?.id)}.webp`, todo: [`오늘 할 일은 '${company?.job ?? '회사 일'}'이에요.`, '알려 준 순서대로 차근차근 해요.'] };
    case 'clockOut':
      return { icon: '👋', name: '퇴근하기', lead: '일을 마치고 퇴근하는 연습을 해요.', bg: BG.office, todo: ['일이 끝나면 자리를 정리해요.', '사원증을 찍고 인사해요.'] };
    default:
      return { icon: '▶️', name: SCENE_BRIEF_NAME[step?.scene] ?? '연습', bg: BG.stop, todo: ['차근차근 해 봐요.'] };
  }
}

/** 타임라인 맨 아래 도착점: 회사까지 가는 판이면 회사, 퇴근길이면 집, 나머지는 메달 */
export function goalOf(strip = [], home = false) {
  if (home) return { pic: 'home', name: '우리 집' };
  const commute = strip.some((x) => x.scene === 'busRide') && !strip.some((x) => x.pic === 'company' || x.scene === 'clockIn');
  return commute ? { pic: 'company', name: '회사' } : { pic: 'medal', name: '끝' };
}

/** 이번 라운드 장면 순서 띠: [{ scene, name, pic, state: 'done'|'now'|'next' }] */
export function briefStrip(scenes = [], index = 0) {
  const round = scenes[index]?.round ?? 1;
  return scenes
    .map((s, i) => ({ s, i }))
    .filter(({ s }) => (s.round ?? 1) === round)
    .map(({ s, i }) => ({ scene: s.scene, pic: s.scene === 'walk' && s.params?.from === 'alight' ? 'company' : SCENE_PIC[s.scene] ?? 'walk', name: s.params?.home && HOME_NAME[s.scene] ? HOME_NAME[s.scene] : SCENE_BRIEF_NAME[s.scene] ?? s.scene, state: i < index ? 'done' : i === index ? 'now' : 'next' }));
}
