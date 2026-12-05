# M5(새 연습 틀) 결과 검토 요청

배경: 특수교육대상 전공과(성인) 학생용 출근 시뮬레이터 v3, 태블릿 터치, 한 판 약 5분. 선생님 결정: 하위 환경 E1~E8 + 통합 단계, 오픈월드 전에는 모든 연습이 열려 있고 선생님이 학생별로 '오늘 연습'을 배정, 통합 단계 무오류 3회 → 오픈월드, 루브릭 자동 채점(선생님이 일일이 체크 안 함), 학생 결과는 별·스티커. M5 계획 검토(이전 회차)에서 반영: 기록에 회사·실행 장면·장면별 점수·채점 버전, 채점 = 오류 등급(critical/task/allowed) × 도움 수준, 영역 점수는 최저점, 레벨별 실행 가능 여부 자동 판정, 배정의 회사, 학생 홈에 이름·회사 예고·이어하기, 쉬운 말 레벨 이름, 시퀀스 params, 보상 프리셋.

## 만든 것 (요약)
1. data/practice.js: 오리엔테이션 + E1~E8(과제분석·Lv.1~3) + 통합 Lv.1~3 = 28판 설계, 해금 규칙 추천안, IMPLEMENTED_SCENES=['walk','busStop','busRide','result'] → 지금 실행 가능: ORI, E3 L1~2, E4 L1~3, E5 L1~3, INT L1(카드는 optional로 건너뜀).
2. engine/practice.js(펼치기·실행 가능 판정·건너뛸 장면·배정→회사), runBuilder가 회사 덮어쓰기·사건 풀.
3. engine/scoring.js + data/feedback.js (아래 코드).
4. 기록: 학생 assignment(기본 오리엔테이션, 바꾸면 이어하기 삭제), records 학생당 300판.
5. 선생님 설정 '오늘 연습' 카드(연습 10개 → 1~3단계 → 회사, 준비 중 비활성, 지원 수준·해금 진행, CBM 체크 시 안내, 다음 학생), '최근 연습 기록' 카드(점수·영역 막대·오류 칩·건너뛴 장면).
6. 학생 홈(이름·캐릭터·학생 바꾸기·오늘의 연습 큰 버튼·회사 예고·허용 시 내가 고르기), 연습 실행기(만들어진 장면만 차례로 → 채점 → 기록 → 결과 화면: 영역별 별, 잘한 점·다음에 볼 점·마무리, 한 번 더/홈으로).
7. 발견·수정: 길 끝 남은 거리 < 0.5면 횡단보도 끝에 갇히던 버그.

## 질문
1. 채점·해금 로직의 버그나 빈틈 (아래 코드)
2. 학생 결과 화면·문구가 성인 전공과 학생에게 적절한지, 빠진 것
3. 선생님 화면(배정·최근 기록)에서 수업 중 쓰기 어려운 점
4. M6(1차 MVP: 오리엔테이션 스포트라이트, E3 Lv.1~2, E4·E5 Lv.1~2, 통합 Lv.1, 지도 겹침 정리) 전에 꼭 고칠 것
'반드시 고칠 것 / 고치면 좋은 것 / 그대로 둘 것'으로 나눠 주세요.

## src/engine/practice.js
```js
// 연습 과정 데이터 → 판 생성기가 받는 '단계' 모양으로 펼치기 + 실행 가능 여부 판정 (M5)
// 단계 id 규칙: 'ORI' · 'E4-L1' · 'INT-L2'
import { createRng, pick } from './random.js';

export const targetsOf = (p) => [p.orientation, ...p.environments, p.integration];

export const stageIdOf = (targetId, level) => (targetId === 'ORI' ? 'ORI' : `${targetId}-L${level}`);

export function parseStageId(stageId) {
  if (stageId === 'ORI') return { targetId: 'ORI', level: 1 };
  const m = /^(E\d|INT)-L(\d)$/.exec(stageId ?? '');
  return m ? { targetId: m[1], level: Number(m[2]) } : null;
}

/** 연습 데이터 전체를 단계 목록으로 (world.stages) */
export function expandPractice(p) {
  const out = [];
  for (const t of targetsOf(p)) {
    for (const [lv, L] of Object.entries(t.levels)) {
      out.push({
        id: stageIdOf(t.id, Number(lv)),
        targetId: t.id,
        level: Number(lv),
        title: `${t.name} · ${L.title}`,
        easy: L.easy,
        order: L.order,
        companyId: L.companyId,
        random: L.random,
        timePlan: L.timePlan ?? 'A',
        street: L.street ?? { level: 1 },
        contactRule: L.contactRule ?? null,
        guided: Boolean(t.guided),
        planned: L.planned ?? t.planned ?? null,
        sequence: L.sequence,
      });
    }
  }
  return out;
}

/** 이 단계를 지금 실행할 수 있나: optional이 아닌 장면이 모두 만들어졌고, 필요한 기능이 있음 */
export function stageStatus(stage, { implementedScenes, implementedFeatures = [] }) {
  if (stage.planned && !implementedFeatures.includes(stage.planned)) return 'planned';
  const missing = stage.sequence.filter((x) => !x.optional && !implementedScenes.includes(x.scene));
  return missing.length ? 'planned' : 'ready';
}

/** 실제로 돌릴 장면과 건너뛸 장면 */
export function runnableSequence(stage, implementedScenes) {
  const executed = stage.sequence.filter((x) => implementedScenes.includes(x.scene));
  const skipped = stage.sequence.filter((x) => !implementedScenes.includes(x.scene)).map((x) => x.scene);
  return { executed, skipped, isFullSequence: skipped.length === 0 };
}

/**
 * 선생님 배정 → 판 생성기 입력 (회사 결정 포함)
 * @param assignment { targetId, level, companyId: 'random'|id }
 * @returns { stage, companyId }
 */
export function resolvePractice(world, assignment, seed) {
  const stageId = stageIdOf(assignment.targetId, assignment.level ?? 1);
  const stage = world.stages.find((s) => s.id === stageId);
  if (!stage) throw new Error(`연습 '${stageId}' 없음`);
  const pool = world.companyPool ?? [stage.companyId];
  let companyId = stage.companyId;
  // 선생님이 회사를 정했으면 그 회사 (출근 가능한 회사일 때만), 레벨이 랜덤이면 시드로
  if (assignment.companyId && assignment.companyId !== 'random' && pool.includes(assignment.companyId)) companyId = assignment.companyId;
  else if (stage.companyId === 'random' || assignment.companyId === 'random') companyId = pick(createRng(`${seed}:company`), pool);
  return { stage, companyId };
}

```

## src/engine/scoring.js
```js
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

```

## src/data/feedback.js
```js
// 결과 화면 문구 (M5 계획 검토: 20자 안팎 짧은 존댓말, 성인 톤)
// 잘한 점: 영역 점수 3인 영역에서 / 다음에 볼 점: 가장 무거운 오류 코드에서
export const strengths = {
  time: '시간 계획을 잘 세웠어요',
  prep: '준비물을 잘 챙겼어요',
  walk: '인도로 안전하게 걸었어요',
  board: '맞는 버스를 잘 골랐어요',
  alight: '내릴 곳에서 잘 내렸어요',
  problem: '문제를 잘 해결했어요',
  work: '직장에서 예의 바르게 했어요',
};

export const nextSteps = {
  redLight: '빨간불엔 멈추고 기다려요',
  notArrived: '정류장까지 끝까지 가요',
  wrongSide: '정류장 방면을 먼저 봐요',
  offPathOnce: '인도를 따라 걸어요',
  wrongBus: '버스 앞 번호를 다시 봐요',
  notBoarded: '내 버스가 오면 타요',
  missedBus: '내 버스가 오면 바로 타요',
  restart: '처음부터 차근차근 해요',
  trapStop: '정류장 이름을 끝까지 봐요',
  alightEarly: '이번 정류장 이름을 봐요',
  passedStop: '내릴 곳 전에 벨을 눌러요',
  notAlighted: '내릴 곳에서 내려요',
  forcedStop: '이번 정류장을 잘 봐요',
  wrongBell: '벨은 내릴 곳에서 눌러요',
  bellSelfCorrected: '스스로 고친 것, 좋아요',
  autoStop: '빨간불엔 스스로 멈춰 봐요',
  helped: '다음엔 혼자 해 봐요',
};

export const closing = {
  zero: '끝까지 해냈어요',        // 0점이어도 과정 인정
  perfect: '다음 단계에 도전해 봐요', // 만점
  middle: '조금씩 늘고 있어요',
};

// 결과 보상 표현 프리셋 (rubric.reward.kind) — 선생님 결정은 별·스티커, 성인용으로 도장·배지도 고를 수 있게
export const rewardPresets = {
  stars: { on: '★', off: '☆', label: '별' },
  stamp: { on: '🟥', off: '⬜', label: '출근 도장' },
  badge: { on: '✅', off: '▫️', label: '배지' },
};

const ORDER = { critical: 0, task: 1, allowed: 2 };

/** 결과 화면 한 줄씩: 잘한 점 1개, 다음에 볼 점 1개, 마무리 */
export function feedbackFor({ areaScores, errors, total, sceneScores }) {
  const good = Object.entries(areaScores).find(([, v]) => v === 3)?.[0];
  const worst = [...errors].filter((e) => e.grade !== 'allowed').sort((a, b) => ORDER[a.grade] - ORDER[b.grade])[0];
  const helped = sceneScores?.some((s) => s.hints > 0 || s.revealed > 0);
  return {
    good: good ? strengths[good] : null,
    next: worst ? nextSteps[worst.code] ?? null : helped ? (errors.some((e) => e.code === 'autoStop') ? nextSteps.autoStop : nextSteps.helped) : null,
    closing: total === null ? closing.middle : total === 0 ? closing.zero : total === 100 ? closing.perfect : closing.middle,
  };
}

```

## src/scenes/result/ResultScreen.jsx
```js
import { useEffect } from 'react';
import { world } from '../../data/index.js';
import { feedbackFor, rewardPresets } from '../../data/feedback.js';
import { targetsOf } from '../../engine/practice.js';
import BigButton from '../../ui/BigButton.jsx';
import { useSpeech } from '../../ui/useSpeech.jsx';
import './result.css';

// 학생 결과 화면 (M5 계획·검토): 영역별 별(보상 표현은 데이터로: 별·출근 도장·배지), 잘한 점 1개·다음에 볼 점 1개, 마무리 한마디
// 숫자 점수는 크게 보여 주지 않음 (선생님 화면에서 봄)
export default function ResultScreen({ record, onAgain, onHome }) {
  const speech = useSpeech();
  const reward = rewardPresets[world.rubric.reward?.kind] ?? rewardPresets.stars;
  const max = world.rubric.reward?.max ?? 3;
  const target = targetsOf(world.practice).find((t) => t.id === record.targetId);
  const fb = feedbackFor(record);
  const areas = world.rubric.areas.filter((a) => record.areaScores[a.id] !== undefined);

  useEffect(() => {
    speech.say([fb.good, fb.next, fb.closing].filter(Boolean).join(' '), { id: 'result.feedback' });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return (
    <main className="result" data-testid="result-screen">
      <p className="result__kicker">{target?.icon} {target?.name}{record.targetId === 'ORI' ? '' : ` · ${record.level}단계`}</p>
      <h1 className="result__title">{record.errorFree ? '실수 없이 해냈어요!' : fb.closing}</h1>

      {areas.length > 0 && (
        <ul className="result__areas" aria-label={`영역별 ${reward.label}`}>
          {areas.map((a) => {
            const n = record.areaScores[a.id];
            return (
              <li key={a.id} aria-label={`${a.name} ${reward.label} ${n}개 중 ${max}개`}>
                <span className="result__area">{a.name}</span>
                <span className="result__marks" aria-hidden="true">
                  {Array.from({ length: max }, (_, i) => <span key={i} className={i < n ? 'is-on' : ''}>{i < n ? reward.on : reward.off}</span>)}
                </span>
              </li>
            );
          })}
        </ul>
      )}

      <div className="result__notes">
        {fb.good && <p className="result__good">👍 {fb.good}</p>}
        {fb.next && <p className="result__next">👀 {fb.next}</p>}
      </div>

      <div className="result__actions">
        <BigButton variant="ghost" ariaLabel="한 번 더 하기" onPress={onAgain}>한 번 더</BigButton>
        <BigButton ariaLabel="홈으로" onPress={onHome}>홈으로</BigButton>
      </div>
    </main>
  );
}

```

## src/scenes/home/PracticeHome.jsx
```js
import { world } from '../../data/index.js';
import { IMPLEMENTED_SCENES, IMPLEMENTED_FEATURES } from '../../data/practice.js';
import { resolvePractice, stageIdOf, stageStatus, targetsOf } from '../../engine/practice.js';
import BigButton from '../../ui/BigButton.jsx';
import { josa } from '../../engine/korean.js';
import './practiceHome.css';

// 학생 첫 화면 (M5 계획·검토): 지금 학생 이름·캐릭터 + 학생 바꾸기, 오늘의 연습 큰 버튼, 오늘 출근할 회사 예고,
// 선생님이 허용하면 '내가 고르기'(준비 중 항목은 아예 숨김)
const impl = { implementedScenes: IMPLEMENTED_SCENES, implementedFeatures: IMPLEMENTED_FEATURES };
const readyLevel = (t, preferred) => {
  const ok = (lv) => { const st = world.stages.find((s) => s.id === stageIdOf(t.id, lv)); return st && stageStatus(st, impl) === 'ready'; };
  if (ok(preferred)) return preferred;
  return [1, 2, 3].find(ok) ?? null;
};

export default function PracticeHome({ student, seed, studentChoice, onStart, onSwitchStudent, onCard, devButtons }) {
  const a = student.assignment;
  const targets = targetsOf(world.practice);
  const target = targets.find((t) => t.id === a.targetId) ?? targets[0];
  const level = target.id === 'ORI' ? 1 : a.level;
  const L = target.levels[level];
  const runnable = readyLevel(target, level) === level;
  const { companyId } = runnable ? resolvePractice(world, a, seed) : { companyId: null };
  const company = world.companies.find((c) => c.id === companyId);
  const choices = studentChoice ? targets.filter((t) => t.id !== target.id && readyLevel(t, 1)) : [];

  return (
    <main className="practice-home">
      <header className="practice-home__me">
        <img src={`/images/characters/poses/${student.characterId}-portrait-v2.png`} alt="" className="practice-home__face" />
        <div>
          <b>{student.nickname}</b>
          <small>오늘도 출근 연습을 해요</small>
        </div>
        <BigButton size="sub" variant="ghost" ariaLabel="학생 바꾸기" onPress={onSwitchStudent}>학생 바꾸기</BigButton>
      </header>

      <section className="practice-home__today">
        <p className="practice-home__kicker">오늘의 연습</p>
        <BigButton
          ariaLabel={`오늘의 연습 시작: ${target.name} ${target.id === 'ORI' ? '' : `${level}단계`} ${L.easy}`}
          disabled={!runnable}
          onPress={() => onStart({ ...a, targetId: target.id, level }, companyId)}
          data-testid="start-today"
        >
          <span className="practice-home__big">
            <span className="practice-home__icon">{target.icon}</span>
            <span>
              <b>{target.name}{target.id === 'ORI' ? '' : ` · ${level}단계`}</b>
              <small>{L.easy}</small>
            </span>
          </span>
        </BigButton>
        {company && <p className="practice-home__company">🏢 오늘은 <b>{josa(company.name, '으로/로')}</b> 출근해요 <small>· {company.job}</small></p>}
        {!runnable && <p className="practice-home__company">이 연습은 준비 중이에요. 선생님께 말해 주세요.</p>}
      </section>

      <div className="practice-home__actions">
        <BigButton size="sub" variant="ghost" ariaLabel="내 출근 카드 보기" onPress={onCard}>내 카드 보기</BigButton>
      </div>

      {choices.length > 0 && (
        <section className="practice-home__choose" aria-label="내가 고르기">
          <p className="practice-home__kicker">내가 고르기</p>
          <div className="practice-home__cards">
            {choices.map((t) => {
              const lv = readyLevel(t, 1);
              return (
                <button key={t.id} type="button" className="practice-home__card" onClick={() => onStart({ ...a, targetId: t.id, level: lv, cbm: false }, null)}
                  aria-label={`${t.name} 연습하기`}>
                  <span className="practice-home__icon">{t.icon}</span>
                  <b>{t.name}</b>
                  <small>{t.levels[lv].easy}</small>
                </button>
              );
            })}
          </div>
        </section>
      )}
      {devButtons}
    </main>
  );
}

```

## src/teacher/TodayPractice.jsx
```js
import { world } from '../data/index.js';
import { IMPLEMENTED_SCENES, IMPLEMENTED_FEATURES, unlockRule } from '../data/practice.js';
import { stageIdOf, stageStatus, targetsOf } from '../engine/practice.js';
import { unlockProgress } from '../engine/scoring.js';
import { supportLevels } from '../data/supportLevels.js';

// 선생님 '오늘 연습' 배정 카드 (M5 계획·검토: 3번 눌러 10초 안에)
// 연습 대상 → 레벨 → (회사) → 끝. 준비 중인 레벨은 흐리게, 못 누름. 통합 단계에서만 CBM 측정 체크.
const impl = { implementedScenes: IMPLEMENTED_SCENES, implementedFeatures: IMPLEMENTED_FEATURES };
const stageOf = (targetId, level) => world.stages.find((s) => s.id === stageIdOf(targetId, level));
const ready = (targetId, level) => { const st = stageOf(targetId, level); return st && stageStatus(st, impl) === 'ready'; };
const anyReady = (t) => Object.keys(t.levels).some((lv) => ready(t.id, Number(lv)));

export default function TodayPractice({ student, records = [], onAssign, onNextStudent, studentChoice, onStudentChoice }) {
  const a = student.assignment;
  const targets = targetsOf(world.practice);
  const target = targets.find((t) => t.id === a.targetId) ?? targets[0];
  const history = records.filter((r) => r.studentId === student.id);
  const progress = unlockProgress(history, unlockRule);
  const companyName = (id) => world.companies.find((c) => c.id === id)?.name ?? id;
  const set = (patch) => onAssign({ ...a, ...patch });

  const pickTarget = (t) => {
    // 그 대상에서 지금 레벨이 준비 중이면 실행 가능한 가장 낮은 레벨로
    const lv = ready(t.id, a.level) ? a.level : Number(Object.keys(t.levels).find((l) => ready(t.id, Number(l))) ?? 1);
    set({ targetId: t.id, level: t.id === 'ORI' ? 1 : lv, cbm: t.id === 'INT' ? a.cbm : false });
  };

  return (
    <section className="today" aria-label="오늘 연습">
      <div className="today__head">
        <h3>오늘 연습 · {student.nickname}</h3>
        <p className="today__meta">
          지원 수준 <b>{supportLevels[student.level]?.name}</b>
          {' · '}오픈월드 입장 {Math.min(progress.passes, unlockRule.passes)}/{unlockRule.passes}
          {progress.companies.length ? ` (${progress.companies.map(companyName).join(', ')})` : ''}
          {progress.unlocked ? ' · 입장 가능' : ''}
        </p>
        {onNextStudent && <button type="button" className="today__next" onClick={onNextStudent}>다음 학생 →</button>}
      </div>

      <div className="today__targets" role="radiogroup" aria-label="연습 고르기">
        {targets.map((t) => {
          const ok = anyReady(t);
          return (
            <button key={t.id} type="button" role="radio" aria-checked={t.id === a.targetId} disabled={!ok}
              className={`today__target ${t.id === a.targetId ? 'is-on' : ''}`} onClick={() => pickTarget(t)}
              title={ok ? t.name : `${t.name} (준비 중)`}>
              <span className="today__icon">{t.icon}</span>
              <span className="today__name">{t.id !== 'ORI' && t.id !== 'INT' ? `${t.id} ` : ''}{t.name}</span>
              {!ok && <small>준비 중</small>}
            </button>
          );
        })}
      </div>

      {target.id !== 'ORI' && (
        <div className="today__levels" role="radiogroup" aria-label="레벨 고르기">
          {[1, 2, 3].map((lv) => {
            const L = target.levels[lv];
            const ok = ready(target.id, lv);
            return (
              <button key={lv} type="button" role="radio" aria-checked={a.level === lv} disabled={!ok}
                className={`today__level ${a.level === lv ? 'is-on' : ''}`} onClick={() => set({ level: lv })}>
                <b>{lv}단계</b> · {L.easy}{!ok && <small> (준비 중)</small>}
              </button>
            );
          })}
        </div>
      )}

      <div className="today__row">
        <label className="today__company">
          회사
          <select value={a.companyId} onChange={(e) => set({ companyId: e.target.value })} aria-label="회사 고르기">
            <option value="random">랜덤 (매번 바뀜)</option>
            {world.companyPool.map((id) => <option key={id} value={id}>{companyName(id)}</option>)}
          </select>
        </label>
        {target.id === 'INT' && (
          <label className="today__check">
            <input type="checkbox" checked={a.cbm} onChange={(e) => set({ cbm: e.target.checked })} />
            CBM 측정 판
            {a.cbm && student.level !== 'ga' && <small className="today__warn"> 지금 {supportLevels[student.level]?.name} 수준이에요. CBM은 같은 지원 수준으로 계속 재야 그래프가 의미 있어요.</small>}
          </label>
        )}
        <label className="today__check">
          <input type="checkbox" checked={Boolean(studentChoice)} onChange={(e) => onStudentChoice?.(e.target.checked)} />
          학생이 직접 고르기 허용 (모든 학생)
        </label>
      </div>
    </section>
  );
}

```

## src/App.jsx (연습 실행기 부분)
```js
  // ── 연습 실행기 ──
  const stageOfRun = run ? world.stages.find((s) => s.id === run.stageId) : null;
  const sceneStep = practice ? practice.scenes[practice.index] : null;
  function enterScene(p, r) {
    const step = p.scenes[p.index];
    if (!step) { finishPractice(p); return; }
    setRestore(null);
    if (step.scene === 'walk') setGameClock(r.plan.leaveHome);
    if (step.scene === 'busStop') setGameClock(r.plan.atStop);
    if (step.scene === 'busRide') {
      const prevStop = [...p.summaries].reverse().find((x) => x.scene === 'busStop');
      setBoardClock(prevStop?.summary?.clock ?? r.plan.busArrival);
    }
    go(step.scene);
  }
  function startPractice(assignment, companyId) {
    const seed = homeSeed;
    const resolved = resolvePractice(world, companyId ? { ...assignment, companyId } : assignment, seed);
    const r = buildRun(world, { stageId: resolved.stage.id, student: active, seed, companyId: resolved.companyId });
    const seq = runnableSequence(resolved.stage, IMPLEMENTED_SCENES);
    const p = {
      stageId: resolved.stage.id, targetId: resolved.stage.targetId, level: resolved.stage.level, companyId: resolved.companyId, seed,
      cbm: Boolean(assignment.cbm), scenes: seq.executed.filter((x) => x.scene !== 'result'), index: 0, summaries: [],
      skipped: seq.skipped, isFullSequence: seq.isFullSequence, startedAt: Date.now(),
    };
    setRun(r); setPractice(p); setHomeSeed(newSeed());
    enterScene(p, r);
  }
  function sceneDone(summary) {
    const p = { ...practice, summaries: [...practice.summaries, { scene: sceneStep.scene, rubricArea: sceneStep.rubricArea ?? null, summary }], index: practice.index + 1 };
    setPractice(p);
    if (p.index < p.scenes.length) saveCheckpoint(active.id, { runSpec: run, scene: p.scenes[p.index].scene, sceneIndex: p.index, sceneState: null, clock: gameClock, practice: p });
    enterScene(p, run);
  }
  function finishPractice(p) {
    clearCheckpoint(active.id); // 판이 끝나면 이어하기 삭제
    const score = scoreRun(p.summaries);
    const record = {
      studentId: active.id, at: Date.now(), targetId: p.targetId, level: p.level, support: active.level,
      companyId: p.companyId, seed: String(p.seed), dataVersion: run?.dataVersion ?? null, cbm: p.cbm,
      isFullSequence: p.isFullSequence, executedScenes: p.scenes.map((x) => x.scene), skippedScenes: p.skipped,
      durationSec: Math.round((Date.now() - p.startedAt) / 1000),
      ...score,
    };
    addRecord(record);
    setLastResult({ record, assignment: { targetId: p.targetId, level: p.level, companyId: 'random', cbm: p.cbm } });
    setPractice(null);
    go('result');
  }

  // 이 학생의 출근 카드 미리보기 (방식 A, 출근 9:00 예시)
  const planResult = useMemo(() => (
    active ? tryPlanCommute(world, { companyId: 'sunshine-bakery', startTime: 9 * 60, routineMinutes: routineTotal(active.routine) }) : null
  ), [active]);
  const plan = planResult?.ok ? planResult.plan : null;

  const inGame = !['start', 'select'].includes(screen);

  // 백업 복원 등으로 선택된 학생이 사라지면 학생 선택으로 (빈 화면 방지)
  useEffect(() => {
    if (inGame && state && !active && !settingsOpen) { guardInput(400); setScreen('select'); }
  }, [inGame, state, active, settingsOpen]);


```
