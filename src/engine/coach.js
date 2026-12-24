// 처음 배우기 진행 — 순수 함수 (M6, 해봇 대본으로 고침 2026-12-24)
// 대본(data/orientationCoach.js)의 장면별 단계를 장면 이벤트에 맞춰 넘긴다.
// - when이 있는 단계는 그 이벤트가 오기 전까지 숨어서 기다림 (지도·버스는 계속 조작 가능)
// - 갈래: 기다리는 동안 뒤쪽 단계의 when 이벤트가 먼저 오면 그 단계로 건너뜀 (다른 버스/내 버스)
// - advance: { event } = 그 이벤트가 오면 다음
// - 'walk:dragStart'는 누르며 걷기(walk:tapNode)로도 통과 (손 협응이 어려운 학생 — M6 검토)
const ALIASES = { 'walk:dragStart': ['walk:dragStart', 'walk:tapNode', 'walk:moveStart'] };
const matches = (want, got) => want === got || (ALIASES[want] ?? []).includes(got);

export function initCoach(steps) {
  return { steps, index: 0, seen: [], done: steps.length === 0 };
}

// 도움 칸으로 올라가면 처음 모습(해봇 말·시범·그림)은 지우고 그 칸에 적힌 것만 씀
const BLANK = { bot: null, pic: null, pics: null, num: null, demo: false, glow: false, point: false, message: null, levels: null };

/** 지금 보여 줄 단계 (기다리는 중이면 null). 도움 사다리(ladder)가 올라갔으면 그 칸의 문구·대상으로 */
export function currentStep(c) {
  if (c.done) return null;
  const s = c.steps[c.index];
  if (s.when && !c.seen.includes(s.when)) return null;
  const r = c.rung ?? 0;
  const wrong = c.wrong ?? 0;
  return r && s.ladder?.[r - 1] ? { ...s, ...BLANK, ...s.ladder[r - 1], rung: r, wrong } : { ...s, rung: 0, wrong };
}

// ── 도움 사다리 (최소→최대 촉구, 선생님 QA 2026-12-09: "정답을 바로 알려 주면 애들이 뭘 배우겠어") ──
// 처음엔 스스로 해 보게 두고 ① 정해진 시간 동안 못 하면 한 칸씩 ② 틀리게 고르면 '비교' 칸(마지막 바로 앞)으로 바로. 마지막 칸 = 손이 답을 가리킴
/** 스스로 해 볼 시간(초): 다 수준일수록 오래 기다려 줌 (Antigravity 검토 2026-12-24) */
export const LADDER_WAIT = { ga: 5, na: 6, da: 8 };
/** 다음 칸으로 올라가기 전 기다릴 초 (더 올라갈 칸이 없으면 null) */
export function ladderDelay(c, level = 'da') {
  const s = currentStep(c);
  if (!s) return null;
  const base = c.steps[c.index];
  const r = c.rung ?? 0;
  return base.ladder && r < base.ladder.length ? (base.ladder[r].after ?? LADDER_WAIT[level] ?? 8) : null;
}
/** 한 칸 더 도와주기 (to: 적어도 이 칸까지) */
export function coachEscalate(c, to = 0) {
  const base = c.steps[c.index];
  if (!base?.ladder || !currentStep(c)) return c;
  return { ...c, rung: Math.min(Math.max((c.rung ?? 0) + 1, to), base.ladder.length) };
}

// did: 방금 해낸 단계 { id, skill, rung, wrong, help } — 갈래를 건너뛰거나 눌러 넘긴 것은 해낸 것이 아니므로 넣지 않음
function next(c, index, did = null) {
  return { ...c, index, rung: 0, wrong: 0, last: did, ...(index >= c.steps.length ? { done: true } : {}) };
}

export function coachEvent(c, ev) {
  if (c.done) return c;
  const seen = c.seen.includes(ev) ? c.seen : [...c.seen, ev];
  const s = c.steps[c.index];
  let out = { ...c, seen };
  const active = !s.when || seen.includes(s.when);
  if (active && s.advance?.event && matches(s.advance.event, ev)) {
    const rung = c.rung ?? 0;
    return next(out, c.index + 1, { id: s.id, skill: s.skill ?? null, rung, wrong: c.wrong ?? 0, help: helpOf(s, rung) });
  }
  if (active && s.escalateOn?.includes(ev)) return { ...coachEscalate(out, (s.ladder?.length ?? 1) - 1), wrong: (c.wrong ?? 0) + 1 };
  // 기다리는 중(when 미충족)에 뒤쪽 갈래의 when 이벤트가 오면 그쪽으로
  if (!active) {
    const k = c.steps.findIndex((x, i) => i > c.index && x.when === ev);
    if (k > 0) out = next(out, k);
  }
  return out;
}

/** 비슷해서 헷갈리는 번호 둘: 첫 숫자를 올린 것, 끝 숫자를 올린 것 (200 → 300, 201) */
export function lookAlikes(num, taken = []) {
  const out = [];
  for (const at of [num.search(/\d/), num.search(/\d\D*$/)]) {
    for (let up = 1; up < 10; up += 1) {
      const x = at < 0 ? String(299 + up) : `${num.slice(0, at)}${(Number(num[at]) + up) % 10}${num.slice(at + 1)}`;
      if (!/^0/.test(x) && ![num, ...taken, ...out].includes(x)) { out.push(x); break; }
    }
  }
  return out;
}

/** 처음 배우기 대본(data/orientationCoach.js coachOf)에 넣을 이 판의 이름: 탈 버스 번호, 다른 번호 셋, 내릴 정류장 */
export function coachNames(world, run) {
  const company = world.companies.find((c) => c.id === run.companyId);
  const num = String(run.plan.busNumber);
  const other = world.routes.find((r) => r.role === 'commute' && r.id !== company.routeId).number;
  return { num, others: [other, ...lookAlikes(num, [other])], stop: world.stops.find((s) => s.id === company.alightStopId).name };
}

/** 지원 수준별 문구 */
export const stepMessage = (s, level) => (s ? s.levels?.[level] ?? s.message ?? null : null);
/** 지원 수준별 밝힐 곳 */
export const stepTarget = (s, level) => (s ? s.levelTargets?.[level] ?? s.target ?? null : null);

const RANK = { da: 0, na: 1, ga: 2 };
/** 해봇이 내는 그림 카드: 도움이 많이 필요한 수준일수록 적게 (min = 그 수준부터 나옴) */
export const stepCards = (s, level) => s?.cards?.filter((x) => (RANK[level] ?? 1) >= (RANK[x.min] ?? 0)) ?? null;

/** 몇 칸의 도움으로 해냈나 → 기록 말: 혼자 / 조금 도움(밝히기·말) / 많은 도움(비교) / 손으로 알려 줌 */
export function helpOf(step, rung = 0) {
  const n = step?.ladder?.length ?? 0;
  if (!rung) return 'alone';
  if (rung >= n) return 'shown';
  return step.ladder[rung - 1].bot ? 'told' : 'cued';
}
