import { josa } from '../engine/korean.js';

// '지금 할 일' 목록 (선생님 요청 2026-12-08: 시뮬레이션 게임처럼 설명 → 실행 → 설명 → 실행)
// 움직임이 있는 장면(걷기·정류장·버스 안)은 할 일을 순서대로 보여 주고, 학생이 해내면(장면 이벤트) ✓ 하고 다음 할 일을 띄운다.
// 정답은 말하지 않는다: '내 버스면 타요, 아니면 보내요'처럼 할 일만 (어느 버스가 맞는지는 학생이 판단)
// redo: 이 이벤트가 오면 이 단계로 되돌아감 (다른 버스를 탔다가 돌아온 때)
// done: 이 단계를 끝내는 장면 이벤트들. 뒤 단계의 이벤트가 먼저 오면 앞 단계도 함께 끝난 것으로 본다(예: 횡단보도가 없는 길)
// 맞추기·넣기·고르기처럼 판단하는 할 일 (사람 눈 QA 2026-12-25: 시각이 틀렸는데 '시각 ✓'가 붙어 있었음)
//   sure(s): 맞은 것으로 끝났는지. 아니면 다음 할 일로 넘어가되 ✓ 는 하지 않음 (맞았는지 미리 알려 주지도 않음)
//   again(s): 방금 '다시 해 봐요'를 들었을 때 다시 할 일인지 → 그 할 일로 되돌아감
const finished = (s) => Boolean(s.done);
/** 날씨 물건을 두 가지 넘게 챙기는 날에만 '다 골랐어요' 단추가 있음 (engine/homeE2.js 의 multiSelect 와 같은 셈) */
const severalThings = (weather, level) => {
  const need = (weather?.effects ?? []).filter((e) => e.type === 'requireItem' && e.itemIds?.length);
  const all = new Set(need.filter((e) => e.mode !== 'any').flatMap((e) => e.itemIds)).size;
  return level !== 'da' && (all >= 2 || (all >= 1 && need.some((e) => e.mode === 'any')));
};

// 할 일마다 그림(images/cards)과 한 낱말 — 시작 그림과 왼쪽 타임라인에 씀. 글을 못 읽어도 그림으로 따라가게 (선생님 2026-12-24)
const SHOW = {
  walk: { look: ['walk', '출발'], cross: ['green', '건너기'], arrive: ['stop', '정류장'] },
  busStop: { look: ['number', '번호 보기'], choose: ['board', '타기'], card: ['tap', '카드'] },
  busRide: { place: ['seat', '자리'], bell: ['bell', '하차벨'], wait: ['sit', '기다리기'], off: ['getoff', '내리기'] },
  card: { blocks: ['plan', '시간표'], ok: ['ok', '정하기'], bus: ['bus', '버스'], time: ['alarm', '몇 분'], leave: ['door', '나갈 시각'], read: ['plan', '카드 보기'], wake: ['wakeup', '시각'] },
  alarm: { time: ['alarm', '시각'], on: ['alarmon', '켜짐'], save: ['ok', '저장'] },
  bag: { pack: ['bag', '넣기'], check: ['look', '다시 보기'], ok: ['ok', '다 챙김'] },
  morning: { wake: ['wakeup', '일어나기'], ready: ['wash', '준비'] },
  weatherApp: { look: ['weather', '날씨'], pick: ['pick', '고르기'], ok: ['ok', '정하기'] },
  entryItems: { grab: ['pick', '챙기기'], check: ['look', '다시 보기'], go: ['door', '나가기'] },
  contact: { place: ['seat', '자리'], think: ['late', '생각'], send: ['phone', '문자'], reply: ['reply', '답장'] },
  clockIn: { stamp: ['idcard', '사원증'], items: ['look', '준비물'], greet: ['greet', '인사'] },
  work: { read: ['order', '보기'], do: ['work', '일하기'] },
  clockOut: { tidy: ['tidy', '정리'], stamp: ['idcard', '사원증'], greet: ['bye', '인사'] },
  homeSide: { look: ['stop', '정류장'], pick: ['home', '집 쪽'] },
};

/** @returns {{ id, text, pic, short, done?: string[], when?, after? }[] | null} */
export function missionsOf(step, ctx = {}) {
  const show = SHOW[step?.scene];
  return listOf(step, ctx)?.map((m) => {
    const [pic, short] = show[m.id];
    const toCompany = step.scene === 'walk' && m.id === 'arrive' && step.params?.from === 'alight';
    return { ...m, pic: toCompany ? 'company' : pic, short: toCompany ? '회사' : short };
  }) ?? null;
}

function listOf(step, ctx) {
  const { plan, company, boardStop, alightStop, person, level } = ctx;
  const p = step?.params ?? {};
  switch (step?.scene) {
    case 'walk': {
      const goal = p.from === 'alight' ? (company?.name ?? '회사') : `${boardStop?.name ?? ''} 정류장`.trim();
      return [
        { id: 'look', text: `지도에서 ${josa(goal, '을/를')} 찾고 걷기 시작하기`, done: ['walk:dragStart', 'walk:tapNode', 'walk:moveStart'] },
        { id: 'cross', text: '횡단보도에서는 초록불에 건너기', done: ['walk:crossed'] },
        { id: 'arrive', text: `${goal}까지 걸어가기`, done: ['walk:arrived'] },
      ];
    }
    case 'busStop':
      return [
        // (첫 버스는 장면 시작과 함께 다가오므로 '기다리기'는 따로 두지 않음)
        { id: 'look', text: plan?.busNumber ? `오는 버스 앞 번호 보기 (내 버스: ${plan.busNumber}번)` : '오는 버스 앞 번호 보기', done: ['busStop:dwelling'] },
        { id: 'choose', text: "내 버스면 '타요', 아니면 '보내요'", done: ['busStop:boarding'], redo: ['busStop:wrongBus', 'busStop:missed'] },
        { id: 'card', text: '교통카드 찍기', done: ['busStop:boarded'] },
      ];
    case 'busRide':
      return [
        ...(ctx.placed ? [] : [{ id: 'place', text: '자리에 앉거나 손잡이 잡기', done: ['busRide:placed', 'busRide:riding'] }]), // 회사에 연락하며 이미 앉았으면 뺌
        { id: 'bell', text: `전광판에 '${alightStop?.name ?? '내릴 곳'}' 나오면 하차벨 누르기`, done: ['busRide:bellOnTarget'] }, // 다른 정류장에서 누르면 ✓ 하지 않음 ('내리기'로 넘어가 잘못 내리게 하지 않게)
        { id: 'wait', text: '버스가 멈출 때까지 앉아 있기', done: ['busRide:stoppedOnTarget'] },
        { id: 'off', text: '카드 찍고 내리기', done: ['busRide:alighted'] },
      ];
    // ── 선택 장면: 장면 상태(when(s, s0))로 ✓. after(ms) = 읽기 단계 — 그 시간이 지나면 다음 할 일로 ──
    case 'card':
      if (p.timePlan === 'B') {
        return [
          { id: 'blocks', text: '블록을 눌러 시간표 칸에 놓기', when: (s) => s.timelineReady || s.done },
          { id: 'ok', text: "'이렇게 정했어요' 누르기", when: (s) => s.done },
        ];
      }
      if (p.timePlan === 'C') {
        return [
          { id: 'bus', text: '지도 앱에서 버스 번호 찾기', when: (s) => s.selectedBus != null || s.step !== 'read', sure: (s) => s.step !== 'read', again: (s) => s.step === 'read' && !s.mapBusCorrect },
          { id: 'time', text: '모두 몇 분 걸리는지 찾기', when: (s) => s.selectedTravel != null || s.step !== 'read', sure: (s) => s.step !== 'read', again: (s) => s.step === 'read' && !s.mapTravelCorrect },
          { id: 'leave', text: level && level !== 'ga' ? "지도 앱의 '나갈 시각'과 같은 시각 고르기" : '집에서 나갈 시각 고르기', when: (s) => s.done },
        ];
      }
      return [
        // 나·다 = 같은 시각 고르기 (선생님 확정 2026-12-09)
        { id: 'read', text: level && level !== 'ga' ? "카드에서 '일어날 시각' 찾기" : '카드에서 나갈 시각과 준비 시간 보기', after: 4000, when: (s) => s.done },
        { id: 'wake', text: level && level !== 'ga' ? '아래에서 같은 시각 누르기' : '일어날 시각 고르기', when: (s) => s.done },
      ];
    case 'alarm':
      return [
        { id: 'time', text: '오전·오후와 시·분 맞추기', when: (s, s0) => s.done || s.hour12 !== s0.hour12 || s.minute !== s0.minute || s.isPM !== s0.isPM, sure: finished, again: (s) => s.enabled },
        { id: 'on', text: "알람이 '켜짐'인지 확인하기", after: 3000, when: finished, sure: finished, again: (s) => !s.enabled },
        { id: 'save', text: "'저장' 누르기", when: (s) => s.done },
      ];
    case 'bag':
      return [
        { id: 'pack', text: '회사에 가져갈 물건을 눌러 가방에 넣기', when: (s) => s.done || s.packed?.length > 0, sure: finished, again: (s) => !s.packed.some((id) => s.distractorIds.includes(id) || s.wrongWeatherIds.includes(id)) },
        { id: 'check', text: '빠진 것이 없는지 다시 보기', after: 3000, when: finished, sure: finished, again: () => true }, // 안 가져갈 물건이 들어 있음
        { id: 'ok', text: "'다 챙겼어요' 누르기", when: finished },
      ];
    case 'morning':
      return [
        { id: 'wake', text: '알람이 울리면 일어나기', when: (s) => s.done || s.phase !== 'wake' },
        { id: 'ready', text: '시계를 보면서 준비 끝내기', when: (s) => s.done },
      ];
    case 'weatherApp':
      return [
        { id: 'look', text: '오늘 날씨 보기', after: 3000, when: (s) => s.done || s.selected?.length > 0 },
        ...(severalThings(ctx.weather, level) ? [
          { id: 'pick', text: '날씨에 맞게 챙길 것 고르기', when: (s) => s.done || s.selected?.length > 0, sure: finished, again: () => true },
          { id: 'ok', text: "'다 골랐어요' 누르기", when: finished },
        ] : [{ id: 'pick', text: '날씨에 맞게 챙길 것 고르기', when: finished }]), // 하나만 고르면 될 때는 누르는 것이 곧 답
      ];
    case 'entryItems':
      return [
        { id: 'grab', text: '오늘 필요한 물건 챙기기', when: (s) => s.done || s.grabbed?.length > 0, sure: finished, again: (s) => s.feedback?.highlight?.length > 0 }, // 빠진 물건이 있음
        { id: 'check', text: '빠진 것이 없는지 다시 보기', after: 3000, when: finished, sure: finished, again: () => true },
        { id: 'go', text: "'나가요' 누르기", when: finished },
      ];
    case 'contact':
      return [
        ...(ctx.onBus ? [{ id: 'place', text: '자리에 앉거나 손잡이 잡기', when: (s) => s.phase !== 'place' }] : []), // 버스에서 연락할 때는 자리부터
        { id: 'think', text: '늦을 것 같은지 생각하고, 연락할지 정하기', when: (s) => s.done || !['place', 'pickContact'].includes(s.phase) },
        { id: 'send', text: '연락한다면 보낼 말을 만들어 보내기', when: (s) => s.done || ['reply', 'skipped'].includes(s.phase) },
        { id: 'reply', text: '답장까지 확인하기', when: (s) => s.done },
      ];
    case 'clockIn':
      return [
        { id: 'stamp', text: '사원증 찍기', when: (s) => s.done || s.phase !== 'stamp' },
        { id: 'items', text: '오늘 일할 때 필요한 물건 확인하기', when: (s) => s.done || s.phase === 'greet' },
        { id: 'greet', text: `${person?.name ?? '담당자'}께 출근 인사하기`, when: (s) => s.done },
      ];
    case 'work':
      return [
        { id: 'read', text: '주문서를 먼저 보기', after: 3000, when: (s) => s.phase === 'done' || s.round > 1 },
        { id: 'do', text: `'${company?.job ?? '오늘 일'}' 차근차근 하기`, when: (s) => s.phase === 'done' },
      ];
    case 'clockOut':
      return [
        { id: 'tidy', text: '순서대로 자리 정리하기', when: (s) => s.done || s.phase !== 'tidy' },
        { id: 'stamp', text: '사원증 찍기', when: (s) => s.done || s.phase === 'greet' },
        { id: 'greet', text: `${person?.name ?? '담당자'}께 퇴근 인사하기`, when: (s) => s.done },
      ];
    case 'homeSide': // 퇴근길: 고르면 바로 다음 장면으로
      return [
        { id: 'look', text: '정류장 표지판 두 개 보기', done: [], after: 5000 },
        { id: 'pick', text: '집으로 가는 쪽 고르기', done: [] },
      ];
    default:
      return null;
  }
}

/** 장면 상태로 지금 단계 앞으로 (s0 = 장면 첫 상태). 앞으로만 감 */
export function missionAdvanceState(missions, index, s, s0) {
  if (!missions || !s) return index;
  for (let k = missions.length - 1; k >= index; k -= 1) {
    if (missions[k].when?.(s, s0 ?? s)) return k + 1;
  }
  return index;
}

/** '다시 해 봐요'를 들었을 때: 다시 할 일로 (정해 둔 것이 없으면 그대로) */
export function missionAgain(missions, index, s) {
  const k = missions?.findIndex((m) => m.again?.(s)) ?? -1;
  return k >= 0 ? Math.min(k, index) : index;
}
/** 지나왔지만 맞았는지 아직 모르는 할 일 (✓ 하지 않음) */
export const unsureOf = (missions, s) => (missions && s ? missions.filter((m) => m.sure && !m.sure(s)).map((m) => m.id) : []);

/** 이벤트가 오면 지금 단계(index)를 앞으로 — 같은 단계나 뒤 단계의 이벤트만 반영 (앞 단계 이벤트가 다시 와도 되돌아가지 않음. redo만 되돌림) */
export function missionAdvance(missions, index, ev) {
  if (!missions) return index;
  const back = missions.findIndex((m) => m.redo?.includes(ev));
  if (back >= 0) return Math.min(back, index);
  for (let k = missions.length - 1; k >= index; k -= 1) {
    if (missions[k].done?.includes(ev)) return k + 1;
  }
  return index;
}
