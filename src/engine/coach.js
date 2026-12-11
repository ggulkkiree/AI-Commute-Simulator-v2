// 오리엔테이션 코치 진행 (M6) — 순수 함수
// 대본(data/orientationCoach.js)의 장면별 단계를 장면 이벤트·학생 누름에 맞춰 넘긴다.
// - when이 있는 단계는 그 이벤트가 오기 전까지 숨어서 기다림 (지도·버스는 계속 조작 가능)
// - 갈래: 기다리는 동안 뒤쪽 단계의 when 이벤트가 먼저 오면 그 단계로 건너뜀 (오답 버스/정답 버스)
// - advance: { tap } = 밝힌 곳(또는 화면)을 누르면 다음, { event } = 그 이벤트가 오면 다음
// - 'walk:dragStart'는 누르며 걷기(walk:tapNode)로도 통과 (손 협응이 어려운 학생 — M6 검토)
const ALIASES = { 'walk:dragStart': ['walk:dragStart', 'walk:tapNode', 'walk:moveStart'] };
const matches = (want, got) => want === got || (ALIASES[want] ?? []).includes(got);

export function initCoach(steps) {
  return { steps, index: 0, seen: [], done: steps.length === 0 };
}

/** 지금 보여 줄 단계 (기다리는 중이면 null). 도움 사다리(ladder)가 올라갔으면 그 칸의 문구·대상으로 */
export function currentStep(c) {
  if (c.done) return null;
  const s = c.steps[c.index];
  if (s.when && !c.seen.includes(s.when)) return null;
  const r = c.rung ?? 0;
  return r && s.ladder?.[r - 1] ? { ...s, levels: null, ...s.ladder[r - 1], rung: r } : { ...s, rung: 0 };
}

// ── 도움 사다리 (최소→최대 촉구, 선생님 QA 2026-12-09: "정답을 바로 알려 주면 애들이 뭘 배우겠어") ──
// 단계에 ladder: [{ after, message, levels, target, block }] 를 두면, 처음엔 스스로 해 보게 묻고
// ① after초 동안 못 하거나 ② escalateOn 이벤트(틀린 선택)가 오면 한 칸씩 더 분명하게 도와준다. 마지막 칸 = 정답 알려 주기
/** 다음 칸으로 올라가기 전 기다릴 초 (더 올라갈 칸이 없으면 null) */
export function ladderDelay(c) {
  const s = currentStep(c);
  if (!s) return null;
  const base = c.steps[c.index];
  const r = c.rung ?? 0;
  return base.ladder && r < base.ladder.length ? (base.ladder[r].after ?? 8) : null;
}
/** 한 칸 더 도와주기 */
export function coachEscalate(c) {
  const base = c.steps[c.index];
  if (!base?.ladder || !currentStep(c)) return c;
  return { ...c, rung: Math.min((c.rung ?? 0) + 1, base.ladder.length) };
}

/** 지금 학생 입력을 기다리며 장면을 멈춰야 하나 (block 단계가 떠 있을 때 — 버스가 떠나거나 신호가 바뀌지 않게) */
// 누름으로 넘기는 설명 단계만 멈춤. 행동을 기다리는 단계(하차벨·타요 등)는 멈추면 그 행동을 못 하므로 멈추지 않음 — 대신 오리엔테이션은 타이밍 '제한 없음'
export const coachHolds = (c) => { const s = currentStep(c); return Boolean(s?.block && s.advance?.tap); };

function next(c, index) {
  return index >= c.steps.length ? { ...c, index, rung: 0, done: true } : { ...c, index, rung: 0 };
}

export function coachEvent(c, ev) {
  if (c.done) return c;
  const seen = c.seen.includes(ev) ? c.seen : [...c.seen, ev];
  const s = c.steps[c.index];
  let out = { ...c, seen };
  const active = !s.when || seen.includes(s.when);
  if (active && s.advance?.event && matches(s.advance.event, ev)) return next(out, c.index + 1);
  if (active && s.escalateOn?.includes(ev)) return coachEscalate(out);
  // 기다리는 중(when 미충족)이거나 누름을 기다리는 중에 뒤쪽 갈래의 when 이벤트가 오면 그쪽으로
  if (!active || s.advance?.tap) {
    const k = c.steps.findIndex((x, i) => i > c.index && x.when === ev);
    if (k > 0 && (!active || c.steps.slice(c.index + 1, k).every((x) => x.when))) out = next(out, k);
  }
  return out;
}

export function coachTap(c) {
  const s = currentStep(c);
  if (!s || !s.advance?.tap) return c;
  return next(c, c.index + 1);
}

/** 지원 수준별 문구 */
export const stepMessage = (s, level) => (s ? s.levels?.[level] ?? s.message : null);
/** 지원 수준별 밝힐 곳 (예: 다 = 누르며 걷기라 '나' 대신 누를 점) */
export const stepTarget = (s, level) => (s ? s.levelTargets?.[level] ?? s.target : null);
