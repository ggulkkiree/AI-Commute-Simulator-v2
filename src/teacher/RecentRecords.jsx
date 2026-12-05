import { world } from '../data/index.js';
import { targetsOf } from '../engine/practice.js';
import { supportLevels } from '../data/supportLevels.js';
import { nextSteps } from '../data/feedback.js';

// 선생님 요약 카드 (M5 계획·검토): 최근 판 — 날짜·연습·레벨·지원 수준·판 점수·영역 막대·오류(등급 색)·무오류·건너뛴 장면
const GRADE = { critical: '치명', task: '과업', allowed: '허용' };
const fmt = (ms) => { const d = new Date(ms); return `${d.getMonth() + 1}/${d.getDate()} ${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`; };

export default function RecentRecords({ records, limit = 5 }) {
  const targets = targetsOf(world.practice);
  const recent = [...records].reverse().slice(0, limit);
  if (!recent.length) return <p className="settings__help">아직 연습 기록이 없어요.</p>;
  return (
    <ul className="recent">
      {recent.map((r, i) => {
        const t = targets.find((x) => x.id === r.targetId);
        const company = world.companies.find((c) => c.id === r.companyId)?.name;
        return (
          <li key={`${r.at}-${i}`} className="recent__item">
            <div className="recent__head">
              <span>{fmt(r.at)}</span>
              <b>{t?.icon} {t?.name}{r.targetId === 'ORI' ? '' : ` ${r.level}단계`}</b>
              <span>{supportLevels[r.support]?.name} 수준 · {company}</span>
              <span className="recent__total">{r.total === null ? '채점 없음' : `${r.total}점`}</span>
              {r.errorFree && <span className="recent__badge">무오류</span>}
              {r.cbm && <span className="recent__badge is-cbm">CBM</span>}
              <span className="recent__time">{Math.round(r.durationSec / 6) / 10}분</span>
            </div>
            <div className="recent__areas">
              {world.rubric.areas.filter((a) => r.areaScores[a.id] !== undefined).map((a) => (
                <span key={a.id} className="recent__bar" title={`${a.name} ${r.areaScores[a.id]}/3`}>
                  <small>{a.name}</small>
                  <i style={{ width: `${(r.areaScores[a.id] / 3) * 100}%` }} className={`s${r.areaScores[a.id]}`} />
                  <em>{r.areaScores[a.id]}</em>
                </span>
              ))}
            </div>
            {r.errors.length > 0 && (
              <div className="recent__errors">
                {r.errors.map((e, k) => <span key={k} className={`recent__err is-${e.grade}`}>{GRADE[e.grade]} · {nextSteps[e.code] ?? e.code}{e.n > 1 ? ` ×${e.n}` : ''}</span>)}
              </div>
            )}
            {r.skippedScenes?.length > 0 && <p className="recent__skip">아직 없는 장면은 건너뜀: {r.skippedScenes.join(', ')} (오픈월드 입장 횟수에 안 셈)</p>}
          </li>
        );
      })}
    </ul>
  );
}
