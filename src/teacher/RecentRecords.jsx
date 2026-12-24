import { world } from '../data/index.js';
import { targetsOf } from '../engine/practice.js';
import { supportLevels } from '../data/supportLevels.js';
import { codeText } from '../data/feedback.js';

// 선생님 요약 카드 (M5 계획·검토): 최근 판 — 날짜·연습·레벨·지원 수준·판 점수·영역 막대·오류(등급 색)·무오류·건너뛴 장면
const GRADE = { critical: '치명', task: '과업', allowed: '허용' };
const fmt = (ms) => { const d = new Date(ms); return `${d.getMonth() + 1}/${d.getDate()} ${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`; };

export default function RecentRecords({ records, limit = 5, onExclude }) {
  const targets = targetsOf(world.practice);
  const recent = [...records].reverse().slice(0, limit);
  if (!recent.length) return <p className="settings__help">아직 연습 기록이 없어요.</p>;
  return (
    <ul className="recent">
      {recent.map((r, i) => {
        const t = targets.find((x) => x.id === r.targetId);
        const company = world.companies.find((c) => c.id === r.companyId)?.name;
        const scores = r.areaScores ?? {}; // 예전 기록에는 영역 점수·오류 목록이 없을 수 있음
        const errors = r.errors ?? [];
        return (
          <li key={`${r.at}-${i}`} className={`recent__item ${r.excluded ? 'is-excluded' : ''}`}>
            <div className="recent__head">
              <span>{fmt(r.at)}</span>
              <b>{t?.icon} {t?.name}{r.targetId === 'ORI' ? '' : ` ${r.level}단계`}</b>
              <span>{supportLevels[r.support]?.name} 수준 · {company}</span>
              <span className="recent__total">{r.total === null ? '채점 없음' : `${r.total}점`}</span>
              {r.errorFree && <span className="recent__badge">무오류</span>}
              {r.cbm && <span className="recent__badge is-cbm">CBM</span>}
              {r.chosen && <span className="recent__badge is-chosen" title="학생이 홈에서 '내가 고르기'로 고른 연습">내가 고름</span>}
              <span className="recent__time">{Math.round(r.durationSec / 6) / 10}분</span>
              {r.excluded && <span className="recent__badge is-off">기록에서 제외됨</span>}
              {onExclude && (
                <button type="button" className="recent__exclude" onClick={() => onExclude(r.at, !r.excluded)}>
                  {r.excluded ? '되돌리기' : '기록에서 제외'}
                </button>
              )}
            </div>
            <div className="recent__areas">
              {world.rubric.areas.filter((a) => scores[a.id] !== undefined).map((a) => (
                <span key={a.id} className="recent__bar" title={`${a.name} ${scores[a.id]}/3`}>
                  <small>{a.name}</small>
                  <i style={{ width: `${(scores[a.id] / 3) * 100}%` }} className={`s${scores[a.id]}`} />
                  <em>{scores[a.id]}</em>
                </span>
              ))}
            </div>
            {errors.length > 0 && (
              <div className="recent__errors">
                {errors.map((e, k) => <span key={k} className={`recent__err is-${e.grade}`}>{GRADE[e.grade]} · {codeText(e.code)}{e.n > 1 ? ` ×${e.n}` : ''}</span>)}
              </div>
            )}
            {(r.sceneScores ?? []).some((s) => s.hints > 0 || s.revealed > 0) && (
              <p className="recent__skip">받은 도움: {[...new Set((r.helpReasons ?? []).map(codeText))].join(', ') || '힌트'} (도움 {r.sceneScores.reduce((a, s) => a + s.hints + s.revealed, 0)}번)</p>
            )}
            {r.skippedScenes?.length > 0 && (
              <p className="recent__skip">아직 없는 장면은 건너뜀: {r.skippedScenes.join(', ')}{r.isFullSequence ? ' (선택 장면이라 기록은 그대로 인정)' : ' (오픈월드 입장 횟수에 안 셈)'}</p>
            )}
          </li>
        );
      })}
    </ul>
  );
}
