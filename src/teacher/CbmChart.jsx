import { useMemo, useState } from 'react';
import { world } from '../data/index.js';
import { targetsOf } from '../engine/practice.js';
import { cbmSeries, masteryMap, weakAreas, recordsToCsv } from '../engine/cbm.js';
import { supportLevels } from '../data/supportLevels.js';
import { downloadBlob } from '../storage/backup.js';

// 선생님 CBM 그래프 (M9): 통합 단계 CBM 점수 + 기초선·목표선·추세선·위상 변경선 + 4점 규칙 도움말
// 아래에 하위 환경 숙달 맵(E1~E8 × 1~3단계)과 영역별 약점, CSV 내려받기.
const W = 640; const H = 260; const PAD = { l: 40, r: 16, t: 16, b: 34 };
const STATE_LABEL = { none: '기록 없음', practicing: '연습 중', mastered: '숙달' };
const PHASE_PRESETS = ['지원 수준 바꿈', '교수 전략 바꿈', '목표 바꿈'];

export const downloadCsv = (text, name) => downloadBlob(new Blob([text], { type: 'text/csv;charset=utf-8' }), name);

export default function CbmChart({ student, records, onPlan }) {
  const plan = student.cbmPlan ?? { goal: null, phases: [] };
  const [phaseLabel, setPhaseLabel] = useState(PHASE_PRESETS[0]);
  const [pickedI, setPickedI] = useState(null); // 태블릿: 점을 누르면 아래에 회차·점수 (M9 결과 검토 ⑤)
  const series = useMemo(() => cbmSeries(records, { goal: plan.goal, phaseChanges: plan.phases }), [records, plan.goal, plan.phases]);
  const mastery = useMemo(() => masteryMap(records), [records]);
  const weak = useMemo(() => weakAreas(records, { lastN: 5 }), [records]);
  const targets = targetsOf(world.practice).filter((t) => /^E[1-8]$/.test(t.id));
  const areaName = (id) => world.rubric.areas.find((a) => a.id === id)?.name ?? id;
  const saveCsv = () => downloadCsv(recordsToCsv(records, {
    studentName: student.nickname,
    targetName: (id) => { const t = targetsOf(world.practice).find((x) => x.id === id); return t ? `${targets.includes(t) ? `${id} ` : ''}${t.name}` : id; },
    companyName: (id) => world.companies.find((c) => c.id === id)?.name ?? id,
  }), `연습기록_${student.nickname}.csv`);

  const { points, baseline, aimLine, trend, phases, decision } = series;
  const maxI = Math.max(10, points.length + 1, aimLine?.to.i ?? 0);
  const x = (i) => PAD.l + ((i - 0.5) / maxI) * (W - PAD.l - PAD.r);
  const y = (v) => PAD.t + (1 - v / 100) * (H - PAD.t - PAD.b);
  const goal = plan.goal ?? { total: 80, byIndex: 12 };
  const tick = maxI > 30 ? 5 : maxI > 15 ? 2 : 1; // 회차가 많으면 눈금 줄이기
  const picked = points.find((p) => p.i === pickedI) ?? null;
  const lastPhase = plan.phases[plan.phases.length - 1];
  const phasePending = Boolean(lastPhase) && !points.some((p) => p.at >= lastPhase.at);
  const setGoal = (patch) => onPlan({ ...plan, goal: { ...goal, ...patch } });

  return (
    <div className="cbm">
      <div className="cbm__chartwrap">
        <svg className="cbm__chart" viewBox={`0 0 ${W} ${H}`} role="img" aria-label={`통합 단계 CBM 그래프, 측정 ${points.length}번`}>
          {[0, 25, 50, 75, 100].map((v) => (
            <g key={v}>
              <line x1={PAD.l} x2={W - PAD.r} y1={y(v)} y2={y(v)} stroke="#eadfcd" />
              <text x={PAD.l - 6} y={y(v) + 4} textAnchor="end" fontSize="11" fill="#8a7a66">{v}</text>
            </g>
          ))}
          {Array.from({ length: maxI }, (_, k) => k + 1).filter((i) => i === 1 || i % tick === 0).map((i) => (
            <text key={i} x={x(i)} y={H - PAD.b + 16} textAnchor="middle" fontSize="10" fill="#8a7a66">{i}</text>
          ))}
          <text x={(W + PAD.l) / 2} y={H - 4} textAnchor="middle" fontSize="11" fill="#8a7a66">측정 회차</text>
          {phases.map((p) => (
            <g key={`${p.startI}-${p.label}`} className="cbm__phase">
              <line x1={x(p.startI - 0.5)} x2={x(p.startI - 0.5)} y1={PAD.t} y2={H - PAD.b} stroke="#5b6476" strokeDasharray="5 4" />
              <text x={x(p.startI - 0.5) > W - 100 ? x(p.startI - 0.5) - 4 : x(p.startI - 0.5) + 4} textAnchor={x(p.startI - 0.5) > W - 100 ? 'end' : 'start'} y={PAD.t + 11} fontSize="11" fill="#5b6476">{p.label}</text>
            </g>
          ))}
          {baseline.median != null && (
            <line className="cbm__baseline" x1={x(1) - 8} x2={x(Math.max(1, baseline.count)) + 8} y1={y(baseline.median)} y2={y(baseline.median)} stroke="#8a7a66" strokeWidth="3" opacity=".6" />
          )}
          {aimLine && (
            <line className="cbm__aim" x1={x(aimLine.from.i)} y1={y(aimLine.from.y)} x2={x(aimLine.to.i)} y2={y(aimLine.to.y)} stroke="#2fae6a" strokeWidth="2.5" strokeDasharray="8 5" />
          )}
          {trend && (
            <line className="cbm__trend" x1={x(trend.from.i)} y1={y(Math.max(0, Math.min(100, trend.from.y)))} x2={x(trend.to.i)} y2={y(Math.max(0, Math.min(100, trend.to.y)))} stroke="#e56f00" strokeWidth="2.5" />
          )}
          {points.length > 1 && (
            <polyline fill="none" stroke="#2356c4" strokeWidth="2" points={points.map((p) => `${x(p.i)},${y(p.total)}`).join(' ')} />
          )}
          {points.map((p) => (
            <circle key={"hit" + p.i} cx={x(p.i)} cy={y(p.total)} r="16" fill="transparent" style={{ cursor: 'pointer' }}
              onClick={() => setPickedI(pickedI === p.i ? null : p.i)} aria-label={`${p.i}회 점수 보기`} />
          ))}
          {points.map((p) => (
            <circle key={p.i} pointerEvents="none" className={`cbm__pt ${pickedI === p.i ? 'is-picked' : ''}`} cx={x(p.i)} cy={y(p.total)} r="5.5" fill={p.i <= baseline.count ? '#fff' : '#2356c4'} stroke="#2356c4" strokeWidth="2.5">
              <title>{`${p.i}회 · ${p.total}점 · ${supportLevels[p.support]?.name ?? ''} 수준`}</title>
            </circle>
          ))}
        </svg>
        {picked && <p className="cbm__picked" role="status">{picked.i}회차 · <b>{picked.total}점</b> · {supportLevels[picked.support]?.name ?? ''} 수준{picked.i <= baseline.count ? ' · 기초선' : ''}</p>}
        {!picked && points.length > 0 && <p className="cbm__picked is-hint">점을 누르면 그 회차 점수가 보여요.</p>}
        <ul className="cbm__legend">
          <li><i className="lg-pt" />측정 점수 (빈 점 = 기초선)</li>
          <li><i className="lg-aim" />목표선</li>
          <li><i className="lg-trend" />추세선</li>
          <li><i className="lg-phase" />위상 변경</li>
        </ul>
      </div>

      <p className={`cbm__decision is-${decision.code}`} role="status">
        <b>판단 도움말</b> {decision.text}
        {baseline.median != null && <small> · 기초선 중앙값 {baseline.median}점{baseline.complete ? '' : ` (기초선 측정 ${baseline.count}/3)`}</small>}
      </p>

      <div className="cbm__controls">
        <div className="cbm__goal">
          <span>목표</span>
          <button type="button" aria-label="목표 회차 줄이기" onClick={() => setGoal({ byIndex: Math.max(4, goal.byIndex - 1) })}>−</button>
          <b>{goal.byIndex}번째 측정까지</b>
          <button type="button" aria-label="목표 회차 늘리기" onClick={() => setGoal({ byIndex: Math.min(60, goal.byIndex + 1) })}>+</button>
          <button type="button" aria-label="목표 점수 줄이기" onClick={() => setGoal({ total: Math.max(0, goal.total - 5) })}>−</button>
          <b>{goal.total}점</b>
          <button type="button" aria-label="목표 점수 늘리기" onClick={() => setGoal({ total: Math.min(100, goal.total + 5) })}>+</button>
          {!plan.goal && <button type="button" className="cbm__save" onClick={() => setGoal({})}>이 목표로 저장</button>}
        </div>
        <div className="cbm__phasectl">
          <select aria-label="위상 변경 이름" value={phaseLabel} onChange={(e) => setPhaseLabel(e.target.value)}>
            {PHASE_PRESETS.map((p) => <option key={p}>{p}</option>)}
          </select>
          <button type="button" disabled={phasePending} onClick={() => onPlan({ ...plan, phases: [...plan.phases, { at: Date.now(), label: phaseLabel }] })}>지금부터 위상 바꾸기</button>
          {phasePending && <small>대기 중: '{lastPhase.label}' — 다음 측정부터 그래프에 보여요.</small>}
          {plan.phases.length > 0 && (
            <button type="button" className="cbm__undo" onClick={() => onPlan({ ...plan, phases: plan.phases.slice(0, -1) })}>마지막 위상 지우기</button>
          )}
        </div>
      </div>

      <div className="cbm__grid">
        <section>
          <h4>하위 환경 숙달 맵 <small>(최근 3번 모두 80점 이상 + 무오류 1번 = 숙달)</small></h4>
          <table className="cbm__mastery">
            <thead><tr><th>연습</th><th>1단계</th><th>2단계</th><th>3단계</th></tr></thead>
            <tbody>
              {targets.map((t) => (
                <tr key={t.id}>
                  <th>{t.icon} {t.name}</th>
                  {[1, 2, 3].map((lv) => {
                    const c = mastery[t.id]?.[lv];
                    return (
                      <td key={lv} className={`is-${c?.state ?? 'none'}`} title={STATE_LABEL[c?.state ?? 'none']}>
                        {c && c.state !== 'none' ? <>{STATE_LABEL[c.state]}<small>{c.tries}번 · 최근 {c.recentAvg}점</small></> : '—'}
                      </td>
                    );
                  })}
                </tr>
              ))}
            </tbody>
          </table>
        </section>
        <section>
          <h4>영역별 약점 <small>(최근 5판 평균, 0~3)</small></h4>
          {weak.length ? (
            <ul className="cbm__weak">
              {weak.map((w) => (
                <li key={w.area}><span>{areaName(w.area)}</span><i style={{ width: `${(w.avg / 3) * 100}%` }} className={w.avg < 1.5 ? 'is-low' : w.avg < 2.5 ? 'is-mid' : ''} /><em>{w.avg}</em></li>
              ))}
            </ul>
          ) : <p className="settings__help">아직 채점된 기록이 없어요.</p>}
          <button type="button" className="cbm__csv" disabled={!records.length} onClick={saveCsv}>기록 CSV 내려받기 (엑셀)</button>
        </section>
      </div>
    </div>
  );
}
