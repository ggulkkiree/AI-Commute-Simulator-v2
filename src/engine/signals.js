// 보행 신호 (M4 계획·검토 반영) — 순수 함수
// 한국 보행 신호 3단계: 초록(green) → 초록 깜빡임(flash) → 빨강(red). 깜빡이면 새로 건너지 않는다.
// 시간은 장면의 실제 초(잠시 쉬기 중엔 멈춤). offset으로 신호마다 어긋나게 시작.
//
// 신호 모드 (기획서 10-3, 재구성안 E3):
//   'auto' : 1~2단계(E3 Lv.1) — 빨간불·깜빡임이면 캐릭터가 대기선에서 자동으로 멈추고 초록불에 다시 걸어감. 실수 기록 없음
//   'self' : 3단계~(E3 Lv.2~) — 자동 멈춤 없음. 빨간불·깜빡임에 들어가려 하면 멈추고 한 걸음 뒤로 + 실수 기록, 초록불에 학생이 스스로 다시 출발
//   'off'  : 오리엔테이션 — 신호 판단 없음(늘 건널 수 있음)

export const cycleLength = (sig) => sig.cycle.green + sig.cycle.flash + sig.cycle.red;

/** 시각 t초의 신호 상태 { phase, remain(그 단계가 끝날 때까지 초), walkRemain(건널 수 있는 남은 초: 초록+깜빡임) } */
export function signalAt(sig, t) {
  const { green, flash } = sig.cycle;
  const total = cycleLength(sig);
  const u = (((t + (sig.offset ?? 0)) % total) + total) % total;
  if (u < green) return { phase: 'green', remain: green - u, walkRemain: green + flash - u };
  if (u < green + flash) return { phase: 'flash', remain: green + flash - u, walkRemain: green + flash - u };
  return { phase: 'red', remain: total - u, walkRemain: 0 };
}

/** 지도의 모든 신호 상태 { [signalId]: {...} } */
export function signalStates(map, t) {
  const out = {};
  for (const s of map.signals ?? []) out[s.id] = signalAt(s, t);
  return out;
}

/** 횡단보도에 들어가려 할 때 판단: 'go' | 'wait'(자동 멈춤) | 'violation'(스스로 지키기에서 위반) */
export function crossingDecision(mode, edge, states) {
  if (edge.kind !== 'crosswalk' || !edge.signalId || mode === 'off') return 'go';
  const st = states[edge.signalId];
  if (!st || st.phase === 'green') return 'go';
  return mode === 'auto' ? 'wait' : 'violation';
}

/** 단계의 거리 변수 수준(street.level) → 신호 모드. 0=오리엔테이션(off), 1~2=auto, 3 이상=self */
export function signalModeFor(streetLevel) {
  if (streetLevel == null || streetLevel <= 0) return 'off';
  return streetLevel >= 3 ? 'self' : 'auto';
}

/** 빨간불 남은 초를 보여 줄지 (M4 검토: 1~2단계만 보여 주고 3단계부터 숨김). 초록 남은 초는 늘 보여 줌(실제 신호등처럼) */
export const showRedRemain = (mode) => mode !== 'self';
