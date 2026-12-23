// 자동 채점 (M5 계획·결과 검토 반영) — 순수 함수
// 장면 요약 → 표준 결과 { errors[], help } → 장면 점수 → 영역 점수(최저) → 판 점수·무오류
//
// 오류 등급 (학생 행동):  critical(안전·도착 실패) | task(판단·절차 실패) | allowed(스스로 고침·미세 조작, 감점 없음)
// 도움 수준 (시뮬레이터 개입): hints(힌트·되묻기·자동 멈춤·길 이탈 안내 횟수), revealed(정답 강조), reasons(무슨 도움이었나 → 결과 문구)
// 장면 점수 (루브릭 0~3):
//   critical → 0 / revealed 또는 task 또는 도움 2번 이상 → 1 / 도움 1번 → 2 / 그 밖(allowed만) → 3
// 무오류(errorFree) = 채점된 장면이 1개 이상 + critical·task 0 + 채점 장면의 도움 0 (allowed는 괜찮음)
export const SCORING_VERSION = 5; // 3: 여러 라운드는 라운드 평균 / 4: 버스 안에서 저절로 나온 도움도 도움으로 셈 / 5: 3점은 모든 라운드가 3점일 때만, 집 준비에서 확정한 뒤 고친 것은 실수로 셈

const E = (grade, code, n = 1) => ({ grade, code, n });

/** 걷기 요약 → 결과 */
export function fromWalk(s) {
  const errors = [];
  const reasons = [];
  if (s.status !== 'arrived') errors.push(E('critical', 'notArrived'));      // 상태가 빠져도 도착으로 보지 않음
  if (s.signalViolations?.length) errors.push(E('critical', 'redLight', s.signalViolations.length));
  if (s.wrongStopVisits > 0) errors.push(E('task', 'wrongSide', s.wrongStopVisits));
  if (s.carViolations?.length) errors.push(E('critical', 'cross_while_car', s.carViolations.length)); // 차가 오는데 건너려 함 (M8)
  if (s.constructionTries > 0) errors.push(E('task', 'enter_construction', s.constructionTries));    // 공사 길로 들어가려 함 (M8)
  if (s.offPathHints === 1) errors.push(E('allowed', 'offPathOnce'));        // 손이 한 번 삐끗한 것은 감점 없음
  let hints = s.hintsUsed ?? 0;
  if (hints > 0) reasons.push('helped');
  // 길 이탈 안내는 2번째부터 도움으로 (2번 → 2점, 3번 이상 → 1점: 점수 절벽 방지)
  if (s.offPathHints >= 2) { hints += s.offPathHints - 1; reasons.push('offPath'); }
  // 빨간불 자동 멈춤은 시뮬레이터가 대신 멈춰 준 것 → 멈춘 횟수만큼 도움 (보행 안전 핵심 행동)
  if (s.signalAutoStops > 0) { hints += s.signalAutoStops; reasons.unshift('autoStop'); }
  // 차 자동 멈춤(auto 모드)도 시뮬레이터가 대신 멈춰 준 것
  if (s.carWaits > 0) { hints += s.carWaits; if (!reasons.includes('autoStop')) reasons.unshift('autoStop'); }
  return { errors, help: { hints, revealed: s.revealed ? 1 : 0, reasons } }; // 힌트 마지막 칸(발자국 길)까지 가면 정답 강조
}

/** 정류장 요약 → 결과 (errors 총합은 중복이라 쓰지 않음) */
export function fromBusStop(s) {
  const errors = [];
  if (s.wrongBoards > 0) errors.push(E('critical', 'wrongBus', s.wrongBoards));
  else if (!s.boarded) errors.push(E('critical', 'notBoarded'));
  if (s.missedTarget > 0) errors.push(E('task', 'missedBus', s.missedTarget));
  if (s.restarts > 0 && !(s.wrongBoards > 0) && !(s.missedTarget > 0)) errors.push(E('task', 'restart', s.restarts));
  // 돌발 사건 대처 (M8): 잔액 부족에 몰래 타기 = 치명, 현금·비 맞으며 걷기 등 = 과업, 우산 있는데 지붕 밑 = 허용
  const byCode = {};
  for (const x of s.incidentErrors ?? []) { const k = `${x.grade}|${x.code}`; byCode[k] = (byCode[k] ?? 0) + 1; }
  for (const [k, n] of Object.entries(byCode)) { const [grade, code] = k.split('|'); errors.push(E(grade, code, n)); }
  const hints = (s.hints ?? 0) + (s.asks ?? 0) + (s.autoPrompts ?? 0); // 저절로 나온 도움(나·다 도움 사다리)도 도움으로 셈
  return { errors, help: { hints, revealed: s.revealed ? 1 : 0, reasons: hints || s.revealed ? ['checkBus'] : [] } };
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
  const hints = (s.hints ?? 0) + (s.autoPrompts ?? 0); // 저절로 나온 도움도 도움으로 셈 (정류장과 같게)
  return { errors, help: { hints, revealed: s.revealed ? 1 : 0, reasons: hints || s.revealed ? ['checkStop'] : [] } };
}

// 집 준비 장면(E1·E2) 채점 어댑터는 엔진 파일에서 (Antigravity 작성, 같은 결과 형식)
import { fromCard, fromAlarm, fromBag } from './homeE1.js';
import { fromMorning, fromWeatherApp, fromEntryItems } from './homeE2.js';
import { fromContact } from './contact.js';
import { fromClockIn, fromClockOut, fromWork } from './workplace.js';
export const ADAPTERS = { walk: fromWalk, busStop: fromBusStop, busRide: fromBusRide, card: fromCard, alarm: fromAlarm, bag: fromBag, morning: fromMorning, weatherApp: fromWeatherApp, entryItems: fromEntryItems, contact: fromContact, clockIn: fromClockIn, work: fromWork, clockOut: fromClockOut };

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
 * @returns { sceneScores, areaScores, total, errors, helpReasons, errorFree, scoringVersion, unscoredScenes }
 */
export function scoreRun(scenes) {
  const sceneScores = [];
  const errors = [];
  const helpReasons = [];
  const unscoredScenes = [];
  let anyHelp = false;
  for (const x of scenes) {
    const adapt = ADAPTERS[x.scene];
    if (!adapt || !x.summary) {
      // 채점 영역이 있는데 채점기가 없으면 기록해 둠 (새 장면을 만들고 어댑터 등록을 빠뜨린 경우를 찾게)
      if (x.rubricArea) unscoredScenes.push(x.scene);
      continue;
    }
    const r = adapt(x.summary);
    const score = sceneScore(r);
    sceneScores.push({ scene: x.scene, area: x.rubricArea ?? null, round: x.round ?? 1, score, hints: r.help.hints, revealed: r.help.revealed });
    if (!x.rubricArea) continue; // 오리엔테이션 등 채점하지 않는 장면은 오류·도움도 세지 않음
    for (const e of r.errors) errors.push({ ...e, scene: x.scene, area: x.rubricArea, round: x.round ?? 1 });
    for (const c of r.help.reasons ?? []) if (!helpReasons.includes(c)) helpReasons.push(c);
    if (r.help.hints > 0 || r.help.revealed > 0) anyHelp = true;
  }
  // 영역 점수: 한 라운드 안에서는 가장 낮은 점수(출근은 약한 고리에서 실패) → 라운드가 여러 개면 라운드 평균(반올림)
  //   (M6 결과 검토: '1라운드 실수 → 2·3라운드 교정'이 최저점에 묻히지 않게)
  const byRound = new Map();
  for (const s of sceneScores) {
    if (!s.area) continue;
    const r = byRound.get(s.round) ?? {};
    r[s.area] = Math.min(r[s.area] ?? 3, s.score);
    byRound.set(s.round, r);
  }
  const areaScores = {};
  const areaIds = [...new Set([...byRound.values()].flatMap((r) => Object.keys(r)))];
  for (const a of areaIds) {
    const vals = [...byRound.values()].filter((r) => r[a] !== undefined).map((r) => r[a]);
    // 3점(별 3개)은 라운드마다 3점일 때만 — 한 번 틀렸는데 만점으로 보이지 않게 (2026-12-24)
    areaScores[a] = vals.every((v) => v === 3) ? 3 : Math.min(2, Math.round(vals.reduce((x, y) => x + y, 0) / vals.length));
  }
  const roundScores = [...byRound.entries()].sort((x, y) => x[0] - y[0]).map(([round, r]) => ({
    round, areaScores: r,
    errorFree: !errors.some((e) => e.round === round && (e.grade === 'critical' || e.grade === 'task'))
      && !sceneScores.some((s) => s.round === round && s.area && (s.hints > 0 || s.revealed > 0)),
  }));
  const areas = Object.values(areaScores);
  const total = areas.length ? Math.round((areas.reduce((a, b) => a + b, 0) / (areas.length * 3)) * 100) : null;
  const errorFree = areas.length > 0 && unscoredScenes.length === 0
    && !errors.some((e) => e.grade === 'critical' || e.grade === 'task') && !anyHelp;
  return { sceneScores, areaScores, roundScores, total, errors, helpReasons, errorFree, unscoredScenes, scoringVersion: SCORING_VERSION };
}

/**
 * 오픈월드 해금 진행 (통합 단계 무오류 판 세기)
 * - 기록 순서와 상관없이 시각(at) 순으로 봄
 * - 한 번 조건을 채우면 뒤에 실수해도 다시 잠기지 않음 (unlocked 유지)
 * - 선생님이 '기록에서 제외'한 판(excluded), 필수 장면을 건너뛴 판(isFullSequence=false)은 아예 세지 않음
 * @param history 학생 기록 [{ at, targetId, level, support, companyId, errorFree, isFullSequence, excluded }]
 * @param rule    practice.unlockRule
 * @returns { passes, companies: [...], unlocked }
 */
export function unlockProgress(history, rule) {
  const tries = [...history]
    .filter((h) => !h.excluded && h.targetId === rule.targetId && h.level >= rule.minLevel && rule.support.includes(h.support)
      && (!rule.requireFullSequence || h.isFullSequence))
    .sort((a, b) => (a.at ?? 0) - (b.at ?? 0));
  const need = (list) => list.length >= rule.passes && new Set(list.map((h) => h.companyId)).size >= (rule.distinctCompanies ?? 1);
  let counted = [];
  let unlocked = false;
  for (const h of tries) {
    if (h.errorFree) counted.push(h);
    else if (rule.mode === 'consecutive') counted = []; // 연속: 실수하면 처음부터
    if (need(counted)) unlocked = true;
  }
  return { passes: counted.length, companies: [...new Set(counted.map((h) => h.companyId))], unlocked };
}
