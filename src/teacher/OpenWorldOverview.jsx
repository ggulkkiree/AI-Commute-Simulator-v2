import { normalizeOpenWorld } from '../engine/openWorld.js';
import WorkLog from './WorkLog.jsx';
import { RANKS, WORK_RULES, CARD_RULES, BADGES } from '../data/openWorld.js';

// 선생님 오픈월드 한눈에 보기 (OW7): 학생마다 한 줄 + 고른 학생의 출근 달력(최근 30일)
// 열기/잠금은 '오늘의 연습'(TodayPractice)에 있음
const won = (n) => `${Number(n).toLocaleString('ko-KR')}원`;
const STATUS = {
  onTime: { mark: '○', label: '정시' },
  early: { mark: '△', label: '너무 일찍' },
  late: { mark: '×', label: '지각' },
};
const OVERRIDE = { auto: '자동', open: '열림', lock: '잠금' };

export default function OpenWorldOverview({ students, companies, selectedId, onSelect }) {
  const name = (id) => companies.find((c) => c.id === id)?.name ?? id;
  const sel = students.find((x) => x.id === selectedId) ?? students[0];
  const ow = normalizeOpenWorld(sel?.openWorld);
  return (
    <div className="owt" data-testid="ow-teacher">
      <div className="owt__scroll">
        <table className="owt__table">
          <thead>
            <tr><th>학생</th><th>상태</th><th>회사 · 직급</th><th>날</th><th>신뢰도</th><th>시급</th><th>저축</th><th>교통카드</th><th>지각 경고</th><th>배지</th></tr>
          </thead>
          <tbody>
            {students.map((st) => {
              const o = normalizeOpenWorld(st.openWorld);
              const rank = o.job ? RANKS.find((r) => r.rank === o.job.rank)?.name : null;
              return (
                <tr key={st.id} className={st.id === sel?.id ? 'is-sel' : ''} onClick={() => onSelect?.(st.id)} data-testid={`owt-row-${st.id}`}>
                  <th scope="row"><button type="button" className="owt__pick" aria-pressed={st.id === sel?.id}>{st.nickname}</button></th>
                  <td>{OVERRIDE[o.override]} · {o.job ? '취업' : o.day ? '구직' : '시작 전'}</td>
                  <td>{o.job ? `${name(o.job.companyId)} · ${rank}` : o.offers.length ? `제안 ${o.offers.length}개` : '—'}</td>
                  <td>{o.day}</td>
                  <td>{o.trust}</td>
                  <td>{o.job ? won(o.job.wage) : '—'}</td>
                  <td>{won(o.savings)}</td>
                  <td className={o.cardBalance < CARD_RULES.fare ? 'is-warn' : ''}>{won(o.cardBalance)}</td>
                  <td className={o.strikes >= WORK_RULES.warnAt ? 'is-warn' : ''}>{o.strikes}/{WORK_RULES.fireAt}</td>
                  <td>{o.badges.filter((b) => BADGES.some((x) => x.id === b)).length}/{BADGES.length}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      <h4 className="owt__sub">출근 달력 · {sel?.nickname} <small>(최근 30일 · ○ 정시 △ 너무 일찍 × 지각 · 🏫 취업센터 🏢 회사)</small></h4>
      {ow.attendance.length === 0 ? (
        <p className="settings__help">아직 오픈월드 출근 기록이 없어요.</p>
      ) : (
        <ol className="owt__cal" aria-label={`${sel?.nickname} 출근 달력`}>
          {ow.attendance.map((a, i) => (
            <li key={`${i}-${a.day}`} className={`owt__day is-${a.status}`}
              title={`${a.day}일째 · ${a.kind === 'work' ? name(a.companyId) : '취업센터'} · ${STATUS[a.status].label}${a.lateMin ? ` ${a.lateMin}분` : ''}`}
              aria-label={`${a.day}일째, ${a.kind === 'work' ? name(a.companyId) : '취업센터'}, ${STATUS[a.status].label}${a.lateMin ? ` ${a.lateMin}분` : ''}`}>
              <small>{a.day}</small>
              <b>{STATUS[a.status].mark}</b>
              <span aria-hidden="true">{a.kind === 'work' ? '🏢' : '🏫'}</span>
            </li>
          ))}
        </ol>
      )}
      {(() => {
        const n = ow.attendance.length;
        if (!n) return null;
        const late = ow.attendance.filter((a) => a.status === 'late').length;
        const early = ow.attendance.filter((a) => a.status === 'early').length;
        return <p className="settings__help">{n}일 중 정시 {n - late - early}일 · 너무 일찍 {early}일 · 지각 {late}일{ow.interviews.length ? ` · 면접 ${ow.interviews.length}번(합격 ${ow.interviews.filter((x) => x.passed).length})` : ''}</p>;
      })()}
      <WorkLog key={sel?.id} student={sel} log={ow.workLog} companyName={name} />
    </div>
  );
}
