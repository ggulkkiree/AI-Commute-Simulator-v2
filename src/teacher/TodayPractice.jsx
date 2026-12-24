import { world } from '../data/index.js';
import { IMPLEMENTED_SCENES, IMPLEMENTED_FEATURES, unlockRule } from '../data/practice.js';
import { stageIdOf, stageStatus, targetsOf } from '../engine/practice.js';
import { nextPractice } from '../engine/records.js';
import { unlockProgress } from '../engine/unlock.js';
import { supportLevels } from '../data/supportLevels.js';

// 선생님 '오늘 연습' 배정 카드 (M5 계획·검토: 3번 눌러 10초 안에)
// 연습 대상 → 레벨 → (회사) → 끝. 준비 중인 레벨은 흐리게, 못 누름. 통합 단계에서만 CBM 측정 체크.
const impl = { implementedScenes: IMPLEMENTED_SCENES, implementedFeatures: IMPLEMENTED_FEATURES };
const stageOf = (targetId, level) => world.stages.find((s) => s.id === stageIdOf(targetId, level));
const ready = (targetId, level) => { const st = stageOf(targetId, level); return st && stageStatus(st, impl) === 'ready'; };
const anyReady = (t) => Object.keys(t.levels).some((lv) => ready(t.id, Number(lv)));

const CHOICE_LABELS = [['class', '교실 설정 따르기'], ['on', '이 학생만 켜기'], ['off', '이 학생만 끄기']];

// 오픈월드 열기 (OW2): 자동 = 통합 무오류 3판(가 수준), 열기 = 기준과 상관없이(나·다 수준도), 잠금
const OW_LABELS = [['auto', '자동 (기준 채우면)'], ['open', '열기'], ['lock', '잠그기']];

export default function TodayPractice({ student, records = [], onAssign, onNextStudent, studentChoice, onStudentChoice, onChoice, onOwOverride }) {
  const owOverride = student.openWorld?.override ?? 'auto';
  const a = student.assignment;
  const targets = targetsOf(world.practice);
  const target = targets.find((t) => t.id === a.targetId) ?? targets[0];
  const history = records.filter((r) => r.studentId === student.id);
  const progress = unlockProgress(history, unlockRule);
  const companyName = (id) => world.companies.find((c) => c.id === id)?.name ?? id;
  const set = (patch) => onAssign({ ...a, ...patch });
  const curLevel = target.levels[a.level] ? a.level : 1; // 지운 추가 연습이면 학생 홈처럼 1단계 (M9 결과 검토 ①)
  const cur = { targetId: target.id, level: curLevel, cbm: a.cbm };
  const next = nextPractice([...history, cur], cur); // 이 연습을 끝내면 나올 것
  const nextName = `${targets.find((t) => t.id === next.targetId)?.name}${next.targetId === 'ORI' ? '' : ` ${next.level}단계`}`;
  const lastOne = next.targetId === cur.targetId && next.level === cur.level;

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
        {onOwOverride && (
          <div className="today__choice" role="radiogroup" aria-label={`${student.nickname} 오픈월드 열기`}>
            <span>오픈월드:</span>
            {OW_LABELS.map(([k, label]) => (
              <button key={k} type="button" role="radio" aria-checked={owOverride === k}
                className={`today__level ${owOverride === k ? 'is-on' : ''}`} onClick={() => onOwOverride(k)}>
                {label}
              </button>
            ))}
          </div>
        )}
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
          {Object.keys(target.levels).map(Number).map((lv) => {
            const L = target.levels[lv];
            const ok = ready(target.id, lv);
            return (
              <button key={lv} type="button" role="radio" aria-checked={curLevel === lv} disabled={!ok}
                className={`today__level ${curLevel === lv ? 'is-on' : ''}`} onClick={() => set({ level: lv })}>
                <b>{lv}단계</b> · {L.custom ? `✏️ ${L.title}` : L.easy}{!ok && <small> (준비 중)</small>}
              </button>
            );
          })}
        </div>
      )}
      {target.id !== 'ORI' && curLevel !== a.level && (
        <p className="today__warn">배정했던 {a.level}단계(선생님이 만든 연습)가 지워져서 학생은 1단계를 해요. 단계를 다시 골라 주세요.</p>
      )}

      <div className="today__row">
        {target.id !== 'ORI' && <label className="today__company">
          회사
          <select value={a.companyId} onChange={(e) => set({ companyId: e.target.value })} aria-label="회사 고르기">
            <option value="random">랜덤 (매번 바뀜)</option>
            {world.companyPool.map((id) => <option key={id} value={id}>{companyName(id)}</option>)}
          </select>
        </label>}
        {target.id === 'INT' && (
          <label className="today__check">
            <input type="checkbox" checked={a.cbm} onChange={(e) => set({ cbm: e.target.checked })} />
            CBM 측정 판
            {a.cbm && student.level !== 'ga' && <small className="today__warn"> 지금 {supportLevels[student.level]?.name} 수준이에요. CBM은 같은 지원 수준으로 계속 재야 그래프가 의미 있어요.</small>}
          </label>
        )}
      </div>
      <label className="today__check today__auto">
        <input type="checkbox" checked={!a.stay} onChange={(e) => set({ stay: !e.target.checked })} data-testid="today-auto" />
        <span><b>끝내면 다음 연습이 저절로 나와요</b> · {a.stay ? '꺼 두어서 이 연습이 계속 나와요' : lastOne ? '마지막 연습이라 계속 나와요' : `다음: ${nextName}`}</span>
      </label>
      <div className="today__common">
        <label className="today__check">
          <input type="checkbox" checked={Boolean(studentChoice)} onChange={(e) => onStudentChoice?.(e.target.checked)} />
          <b>교실 공통 설정</b> · 모든 학생이 홈에서 '내가 고르기'로 다른 연습도 고를 수 있어요
        </label>
        <div className="today__choice" role="radiogroup" aria-label={`${student.nickname} 내가 고르기`}>
          <span>{student.nickname}:</span>
          {CHOICE_LABELS.map(([k, label]) => (
            <button key={k} type="button" role="radio" aria-checked={(student.choice ?? 'class') === k}
              className={`today__level ${(student.choice ?? 'class') === k ? 'is-on' : ''}`} onClick={() => onChoice?.(k)}>
              {k === 'class' ? `${label} (${studentChoice ? '켜짐' : '꺼짐'})` : label}
            </button>
          ))}
        </div>
      </div>
    </section>
  );
}
