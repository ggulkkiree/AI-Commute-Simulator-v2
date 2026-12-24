// 일 기록 (2026-12-22, 선생님: '저런 거 하나하나 평가에 다 들어가니까 다 저장해서 볼 수 있게')
// 오픈월드에서 일을 한 번 할 때마다 한 줄. 선생님 화면에만 보이고, 학생의 기술 레벨·신뢰도에는 영향 없음
import { clamp } from './clamp.js';

export const MAX_WORK_LOG = 300; // 학생마다 최근 300번 (넘으면 오래된 것부터 지움)
/** 어디서 한 일인지 */
export const WORK_WHERE = { try: '일 해 보기', center: '취업센터 배우기', work: '회사 일', interview: '면접' };

const int = (v, hi) => Math.round(clamp(v, 0, hi, 0));
const num = (v, hi) => (v == null ? null : Math.round(clamp(v, 0, hi, 0)));

export function normalizeWorkEntry(x) {
  if (!x || typeof x !== 'object' || typeof x.companyId !== 'string' || !x.companyId.trim() || !Object.hasOwn(WORK_WHERE, x.where)) return null;
  return {
    at: int(x.at, 1e14), // 실제 날짜·시각
    day: int(x.day, 100000), // 오픈월드 며칠째
    where: x.where,
    companyId: x.companyId.trim().slice(0, 40),
    support: ['ga', 'na', 'da'].includes(x.support) ? x.support : null, // 그때의 지원 수준
    acc: num(x.acc, 100), // 정확도 (그만뒀으면 null)
    wrong: num(x.wrong, 1000), // 틀린 횟수 (구두 면접은 null)
    hints: num(x.hints, 1000), // 힌트를 누른 횟수
    shown: num(x.shown, 1000), // 정답 자리를 보여 준 횟수
    sec: num(x.sec, 100000), // 걸린 시간 (시간 제한이 없는 학생은 재지 않아 null)
    done: Boolean(x.done), // 끝까지 했나
  };
}

export const normalizeWorkLog = (list) => (Array.isArray(list) ? list : []).map(normalizeWorkEntry).filter(Boolean).slice(-MAX_WORK_LOG);

/** 근무 미니 과제 결과 → 정확도 (evaluateDay와 같은 식) */
export function workAccuracy(work) {
  if (!work) return 0;
  const done = work.rounds ? Math.min(1, (work.completedRounds ?? 0) / work.rounds) : 1;
  return Math.round(Math.max(0, done * (1 - Math.min(5, work.wrongPlacements ?? 0) * 0.1) - (work.timedOut ? 0.1 : 0)) * 100);
}

/** 일 장면 결과(workSummary) → 기록 한 줄 */
export function workEntry({ at, day, where, companyId, support, summary, acc, done = true }) {
  return normalizeWorkEntry({
    at, day, where, companyId, support, done,
    acc: done ? acc : null,
    wrong: summary?.wrongPlacements ?? null,
    hints: summary ? (summary.hintsUsed ?? 0) + (summary.hintAsks ?? 0) : null,
    shown: summary?.revealed ?? null,
    sec: summary?.durationSec || null,
  });
}

/** 일마다 모아 보기: 몇 번, 처음·요즘 정확도, 도움 없이 끝낸 횟수. 많이 한 일부터 */
export function workLogByCompany(log) {
  const map = new Map();
  for (const e of log) {
    if (e.wrong == null) continue; // 구두 면접은 일이 아니므로 뺌
    if (!map.has(e.companyId)) map.set(e.companyId, []);
    map.get(e.companyId).push(e);
  }
  const avg = (xs) => (xs.length ? Math.round(xs.reduce((a, b) => a + b, 0) / xs.length) : null);
  return [...map.entries()].map(([companyId, list]) => {
    const done = list.filter((e) => e.done && e.acc != null);
    return {
      companyId,
      count: list.length,
      finished: done.length,
      first: done[0]?.acc ?? null,
      recent: avg(done.slice(-3).map((e) => e.acc)),
      alone: done.filter((e) => !e.hints && !e.shown).length,
    };
  }).sort((a, b) => b.count - a.count);
}
