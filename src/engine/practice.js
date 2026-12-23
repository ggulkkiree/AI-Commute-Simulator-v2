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
        rounds: L.rounds ?? 1, // 한 판에 같은 장면들을 몇 라운드 (라운드마다 새 시드 — 환경 판이 너무 짧지 않게, M6 실측)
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
  const skippedSteps = stage.sequence.filter((x) => !implementedScenes.includes(x.scene));
  const skipped = skippedSteps.map((x) => x.scene);
  // 전체 시퀀스 = 필수 장면을 모두 했음 (아직 없는 optional 장면만 건너뛴 판은 전체로 봄 — M5 결과 검토)
  return { executed, skipped, isFullSequence: skippedSteps.every((x) => x.optional) };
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
  if (stage.guided) return { stage, companyId }; // 처음 배우기: 해봇의 말이 정해진 회사에 맞춰져 있어 늘 그 회사
  if (assignment.companyId && assignment.companyId !== 'random' && pool.includes(assignment.companyId)) companyId = assignment.companyId;
  // 배정이 'random'이어도 레벨에 고정된 회사는 그대로 (M5 결과 검토)
  else if (stage.companyId === 'random') companyId = pick(createRng(`${seed}:company`), pool);
  return { stage, companyId };
}
