import { useState } from 'react';
import { WORK_WHERE, MAX_WORK_LOG, workLogByCompany } from '../engine/workLog.js';
import { workLogToCsv } from '../engine/cbm.js';
import { JOB_TYPES } from '../data/openWorld.js';
import { downloadCsv } from './CbmChart.jsx';

// 선생님: 일 기록 (2026-12-22) — 일 해 보기·취업센터 배우기·회사 일·면접을 할 때마다 한 줄
const FIRST = 10;
const when = (at) => (at ? new Date(at).toLocaleString('ko-KR', { month: 'numeric', day: 'numeric', hour: 'numeric', minute: '2-digit' }) : '—');
const n = (v, unit) => (v == null ? '—' : `${v}${unit}`);

export default function WorkLog({ student, log, companyName }) {
  const [all, setAll] = useState(false);
  const jobOf = (id) => Object.values(JOB_TYPES).find((j) => j.companyId === id);
  const rows = [...log].reverse();
  const jobs = workLogByCompany(log);
  return (
    <div data-testid="owt-worklog">
      <h4 className="owt__sub">일 기록 · {student?.nickname} <small>(최근 {MAX_WORK_LOG}번까지 · 학생 화면에는 안 보여요)</small></h4>
      {rows.length === 0 ? <p className="settings__help">아직 일한 기록이 없어요.</p> : (
        <>
          {jobs.length > 0 && (
            <div className="owt__scroll">
              <table className="owt__table owt__table--plain" data-testid="owt-jobs">
                <thead><tr><th>일</th><th>한 횟수</th><th>끝까지</th><th>처음 정확도</th><th>요즘 정확도 (최근 3번)</th><th>도움 없이 끝냄</th></tr></thead>
                <tbody>
                  {jobs.map((j) => (
                    <tr key={j.companyId}>
                      <th scope="row">{jobOf(j.companyId)?.icon} {jobOf(j.companyId)?.name ?? companyName(j.companyId)}</th>
                      <td>{j.count}번</td><td>{j.finished}번</td><td>{n(j.first, '점')}</td><td>{n(j.recent, '점')}</td><td>{j.alone}번</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
          <div className="owt__scroll" style={{ marginTop: '.8em' }}>
            <table className="owt__table owt__table--plain" data-testid="owt-log">
              <thead><tr><th>날짜</th><th>무엇</th><th>어디</th><th>정확도</th><th>틀림</th><th>힌트 누름</th><th>정답 보여 줌</th><th>시간</th><th>끝까지</th></tr></thead>
              <tbody>
                {(all ? rows : rows.slice(0, FIRST)).map((e, i) => (
                  <tr key={`${e.at}-${i}`}>
                    <td>{when(e.at)}</td><td>{WORK_WHERE[e.where]}</td><td>{jobOf(e.companyId)?.icon} {companyName(e.companyId)}</td>
                    <td>{n(e.acc, '점')}</td><td>{n(e.wrong, '번')}</td><td>{n(e.hints, '번')}</td><td>{n(e.shown, '번')}</td><td>{n(e.sec, '초')}</td>
                    <td>{e.done ? '○' : '그만둠'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <p className="owt__logbtns">
            {rows.length > FIRST && <button type="button" className="cbm__csv" onClick={() => setAll((x) => !x)}>{all ? '최근 것만 보기' : `모두 보기 (${rows.length}번)`}</button>}
            <button type="button" className="cbm__csv" data-testid="owt-log-csv" onClick={() => downloadCsv(workLogToCsv(log, { studentName: student?.nickname, companyName }), `일기록_${student?.nickname}.csv`)}>일 기록 내려받기 (엑셀)</button>
          </p>
        </>
      )}
    </div>
  );
}
