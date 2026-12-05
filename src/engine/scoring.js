// 자동 채점 (M5 계획·검토 반영) — 순수 함수
// 장면 요약 → 표준 결과 { errors[], help } → 장면 점수 → 영역 점수(최저) → 판 점수·무오류
//
// 오류 등급 (학생 행동):  critical(안전·도착 실패) | task(판단·절차 실패) | allowed(스스로 고침·미세 조작, 감점 없음)
// 도움 수준 (시뮬레이터 개입): hints(힌트·되묻기·자동 멈춤 횟수), revealed(정답 강조)
// 장면 점수 (루브릭 0~3):
//   critical → 0 / revealed 또는 task 또는 도움 2번 이상 → 1 / 도움 1번 → 2 / 그 밖(allowed만) → 3
// 무오류(errorFree) = critical·task 0 이고 도움 0 (allowed는 괜찮음)
export const SCORING_VERSION = 1;

const E = (grade, code, n = 1) => ({ grade, code, n });

/** 걷기 요약 → 결과 */
export function fromWalk(s) {
  const errors = [];
  if (s.status && s.status !== 'arrived') errors.push(E('critical', 'notArrived'));
  if (s.signalViolations?.length) errors.push(E('critical', 'redLight', s.signalViolations.length));
  if (s.wrongStopVisits > 0) errors.push(E('task', 'wrongSide', s.wrongStopVisits));
  if (s.offPathHints === 1) errors.push(E('allowed', 'offPathOnce'));
  let hints = s.hintsUsed ?? 0;
  if (s.offPathHints >= 2) hints += s.offPathHints;           // 길 이탈 안내가 2번 이상이면 도움으로
  if (s.signalAutoStops > 0) { hints += 1; errors.push(E('allowed', 'autoStop', s.signalAutoStops)); } // 자동 멈춤(시뮬레이터가 멈춰 줌)은 판에서 1번의 도움으로 (기록용 표시는 allowed)
  return { errors, help: { hints, revealed: 0 } };
}

/** 정류장 요약 → 결과 (errors 총합은 중복이라 쓰지 않음) */
export function fromBusStop(s) {
  const errors = [];
  if (s.wrongBoards > 0) errors.push(E('critical', 'wrongBus', s.wrongBoards));
  else if (!s.boarded) errors.push(E('critical', 'notBoarded'));
  if (s.missedTarget > 0) errors.push(E('task', 'missedBus', s.missedTarget));
  if (s.restarts > 0 && !(s.wrongBoards > 0) && !(s.missedTarget > 0)) errors.push(E('task', 'restart', s.restarts));
  return { errors, help: { hints: (s.hints ?? 0) + (s.asks ?? 0), revealed: s.revealed ? 1 : 0 } };
}

/** 버스 안 요약 → 결과 */
export function fromBusRide(s) {
  const errors = [];
  if (s.status === 'early') errors.push(E('critical', s.trap ? 'trapStop' : 'alightEarly'));
  else if (s.status === 'overshot' || s.passedTarget) errors.push(E('critical', 'passedStop'));
  else if (!s.alighted) errors.push(E('critical', 'notAlighted'));
  if (s.forced && !errors.length) errors.push(E('critical', 'forcedStop'));
  const uncorrected = (s.wrongBells ?? 0) - (s.selfCorrected ?? 0);
  if (uncorrected > 0 && s.status === 'arrived') errors.push(E('task', 'wrongBell', uncorrected));
  if (s.selfCorrected > 0) errors.push(E('allowed', 'bellSelfCorrected', s.selfCorrected));
  return { errors, help: { hints: s.hints ?? 0, revealed: 0 } };
}

export const ADAPTERS = { walk: fromWalk, busStop: fromBusStop, busRide: fromBusRide };

/** 결과 하나 → 장면 점수 0~3 */
export function sceneScore({ errors, help }) {
  if (errors.some((e) => e.grade === 'critical')) return 0;
  if (help.revealed > 0 || errors.some((e) => e.grade === 'task') || help.hints >= 2) return 1;
  if (help.hints === 1) return 2;
  return 3;
}

/**
 * 판 채점
 * @param scenes [{ scene, rubricArea, summary }]  실제로 한 장면들 (result 제외)
 * @returns { sceneScores, areaScores, total, errors, errorFree, scoringVersion }
 */
export function scoreRun(scenes) {
  const sceneScores = [];
  const errors = [];
  let anyHelp = false;
  for (const x of scenes) {
    const adapt = ADAPTERS[x.scene];
    if (!adapt || !x.summary) continue;
    const r = adapt(x.summary);
    const score = sceneScore(r);
    sceneScores.push({ scene: x.scene, area: x.rubricArea ?? null, score, hints: r.help.hints, revealed: r.help.revealed });
    for (const e of r.errors) errors.push({ ...e, scene: x.scene, area: x.rubricArea ?? null });
    if (r.help.hints > 0 || r.help.revealed > 0) anyHelp = true;
  }
  // 영역 점수 = 그 영역 장면들 중 가장 낮은 점수 (출근은 약한 고리에서 실패하므로)
  const areaScores = {};
  for (const s of sceneScores) {
    if (!s.area) continue; // 오리엔테이션 등 채점하지 않는 장면
    areaScores[s.area] = Math.min(areaScores[s.area] ?? 3, s.score);
  }
  const areas = Object.values(areaScores);
  const total = areas.length ? Math.round((areas.reduce((a, b) => a + b, 0) / (areas.length * 3)) * 100) : null;
  const errorFree = !errors.some((e) => e.grade === 'critical' || e.grade === 'task') && !anyHelp;
  return { sceneScores, areaScores, total, errors, errorFree, scoringVersion: SCORING_VERSION };
}

/**
 * 오픈월드 해금 진행 (통합 단계 무오류 판 세기)
 * @param history 학생 기록 [{ targetId, level, support, companyId, errorFree, isFullSequence }]
 * @param rule    practice.unlockRule
 * @returns { passes, companies: [...], unlocked }
 */
export function unlockProgress(history, rule) {
  const ok = history.filter((h) => h.targetId === rule.targetId && h.level >= rule.minLevel
    && rule.support.includes(h.support) && h.errorFree && (!rule.requireFullSequence || h.isFullSequence));
  let counted = ok;
  if (rule.mode === 'consecutive') {
    // 연속: 조건에 맞는 통합 판들 중 마지막 실패 이후의 무오류만
    const tries = history.filter((h) => h.targetId === rule.targetId && h.level >= rule.minLevel && rule.support.includes(h.support));
    const lastFail = tries.map((h) => h.errorFree && (!rule.requireFullSequence || h.isFullSequence)).lastIndexOf(false);
    counted = tries.slice(lastFail + 1);
  }
  const companies = [...new Set(counted.map((h) => h.companyId))];
  const unlocked = counted.length >= rule.passes && companies.length >= (rule.distinctCompanies ?? 1);
  return { passes: counted.length, companies, unlocked };
}
