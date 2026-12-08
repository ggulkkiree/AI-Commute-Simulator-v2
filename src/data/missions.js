import { josa } from '../engine/korean.js';

// '지금 할 일' 목록 (선생님 요청 2026-12-08: 시뮬레이션 게임처럼 설명 → 실행 → 설명 → 실행)
// 움직임이 있는 장면(걷기·정류장·버스 안)은 할 일을 순서대로 보여 주고, 학생이 해내면(장면 이벤트) ✓ 하고 다음 할 일을 띄운다.
// 정답은 말하지 않는다: '내 버스면 타요, 아니면 보내요'처럼 할 일만 (어느 버스가 맞는지는 학생이 판단)
// done: 이 단계를 끝내는 장면 이벤트들. 뒤 단계의 이벤트가 먼저 오면 앞 단계도 함께 끝난 것으로 본다(예: 횡단보도가 없는 길)

/** @returns {{ id, text, done: string[] }[] | null} */
export function missionsOf(step, ctx = {}) {
  const { plan, company, boardStop, alightStop } = ctx;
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
        { id: 'choose', text: "내 버스면 '타요', 아니면 '보내요'", done: ['busStop:boarding'] },
        { id: 'card', text: '교통카드 찍기', done: ['busStop:boarded'] },
      ];
    case 'busRide':
      return [
        { id: 'bell', text: `전광판에 '${alightStop?.name ?? '내릴 곳'}' 나오면 하차벨 누르기`, done: ['busRide:bellPressed'] },
        { id: 'wait', text: '버스가 멈출 때까지 앉아 있기', done: ['busRide:stopped'] },
        { id: 'off', text: '카드 찍고 내리기', done: ['busRide:alighted'] },
      ];
    default:
      return null;
  }
}

/** 이벤트가 오면 지금 단계(index)를 앞으로 — 같은 단계나 뒤 단계의 이벤트만 반영 (앞 단계 이벤트가 다시 와도 되돌아가지 않음) */
export function missionAdvance(missions, index, ev) {
  if (!missions) return index;
  for (let k = missions.length - 1; k >= index; k -= 1) {
    if (missions[k].done.includes(ev)) return k + 1;
  }
  return index;
}
