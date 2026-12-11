import { useState } from 'react';
import { useAppState } from '../storage/useAppState.jsx';
import { ROUTINE_ACTIVITIES, routineTotal } from '../engine/records.js';
import { setOpenWorldOverride } from '../engine/openWorld.js';
import { supportLevels } from '../data/supportLevels.js';
import BigButton from '../ui/BigButton.jsx';
import { downloadBackup, readBackupFile } from '../storage/backup.js';
import { tryPlanCommute } from '../engine/commutePlan.js';
import { formatClock } from '../engine/clock.js';
import { world } from '../data/index.js';
import TodayPractice from './TodayPractice.jsx';
import OpenWorldOverview from './OpenWorldOverview.jsx';
import RecentRecords from './RecentRecords.jsx';
import CbmChart from './CbmChart.jsx';
import Editor from './Editor.jsx';
import { diffCount } from '../engine/customData.js';
import AvatarEditor from '../ui/AvatarEditor.jsx';
import { avatarUrl } from '../ui/avatarArt.js';
import './settings.css';

// 선생님 설정 (M2): 학생별 가/나/다, 나의 아침 루틴, 감각 설정, 타이밍 여유
// 교사 키패드·숫자 조절 버튼은 연타 방지를 짧게(100ms) — M2 검토
const TIMING_LABEL = { normal: '보통', slow: '느리게', unlimited: '제한 없음' };

export default function Settings({ onClose }) {
  const { state, updateStudent, addStudent, persistent, replaceState, setAssignment, setDevice, setRecordExcluded, setCustom, updateOpenWorld } = useAppState();
  const [sid, setSid] = useState(state?.activeStudentId ?? state?.students[0]?.id);
  const [pending, setPending] = useState(null);
  const [editorOpen, setEditorOpen] = useState(false);
  const [avatarOpen, setAvatarOpen] = useState(false); // 학생 모습 꾸미기 (2026-12-11)
  if (!state) return null;
  const s = state.students.find((x) => x.id === sid) ?? state.students[0];

  const setMinutes = (activityId, minutes) => {
    const has = s.routine.some((r) => r.activityId === activityId);
    const routine = has
      ? s.routine.map((r) => (r.activityId === activityId ? { ...r, minutes } : r))
      : [...s.routine, { activityId, minutes }];
    updateStudent(s.id, { routine });
  };
  const toggleActivity = (a) => {
    const has = s.routine.some((r) => r.activityId === a.id);
    updateStudent(s.id, { routine: has ? s.routine.filter((r) => r.activityId !== a.id) : [...s.routine, { activityId: a.id, minutes: a.defaultMinutes }] });
  };

  return (
    <div className="settings" role="dialog" aria-modal="true" aria-label="선생님 설정">
      <div className="settings__panel">
        <header className="settings__head">
          <div>
            <p className="settings__kicker">선생님 설정</p>
            <h2 className="settings__title">학생별 설정</h2>
          </div>
          <BigButton size="sub" variant="ghost" ariaLabel="설정 닫기" onPress={onClose}>닫기</BigButton>
        </header>

        {!persistent && (
          <p className="settings__warn" role="alert">
            이 기기에 기록을 저장할 수 없어요(개인정보 보호 모드이거나 저장 공간 부족). 앱을 닫으면 설정이 사라질 수 있어요.
          </p>
        )}

        <div className="settings__students" role="tablist" aria-label="학생 고르기">
          {state.students.map((x) => (
            <button key={x.id} type="button" role="tab" aria-selected={x.id === s.id} className="settings__student" onClick={() => setSid(x.id)}>
              {x.nickname}
            </button>
          ))}
          <button type="button" className="settings__student settings__student--add" onClick={() => addStudent(`학생 ${state.students.length + 1}`)} aria-label="학생 추가">
            + 학생 추가
          </button>
        </div>

        <TodayPractice
          student={s}
          records={state.records}
          onAssign={(a) => setAssignment(s.id, a)}
          onNextStudent={() => { const i = state.students.findIndex((x) => x.id === s.id); setSid(state.students[(i + 1) % state.students.length].id); }}
          studentChoice={state.device.studentChoice}
          onStudentChoice={(v) => setDevice({ studentChoice: v })}
          onChoice={(choice) => updateStudent(s.id, { choice })}
          onOwOverride={(v) => updateOpenWorld(s.id, (ow) => setOpenWorldOverride(ow, v))}
        />

        <div className="settings__grid">
          <section>
            <h3>별명</h3>
            <input
              className="settings__input"
              value={s.nickname}
              maxLength={20}
              aria-label="학생 별명"
              onChange={(e) => updateStudent(s.id, { nickname: e.target.value })}
            />
            <p className="settings__help">실명 대신 별명을 써 주세요.</p>

            <h3>모습</h3>
            <div className="settings__avatar">
              <img src={avatarUrl(s.avatar, 'portrait')} alt={`${s.nickname} 모습`} draggable="false" />
              <BigButton size="sub" variant="ghost" ariaLabel="모습 바꾸기" onPress={() => setAvatarOpen(true)} data-testid="teacher-avatar-open">모습 바꾸기</BigButton>
            </div>
            <p className="settings__help">학생도 연습 홈에서 얼굴을 눌러 직접 꾸밀 수 있어요.</p>

            <h3>지원 수준</h3>
            <div className="settings__seg">
              {Object.values(supportLevels).map((lv) => (
                <button key={lv.id} type="button" aria-pressed={s.level === lv.id} onClick={() => updateStudent(s.id, { level: lv.id })}>
                  {lv.name} · {lv.description}
                </button>
              ))}
            </div>

            <h3>타이밍 여유</h3>
            <div className="settings__seg">
              {Object.entries(TIMING_LABEL).map(([k, label]) => (
                <button key={k} type="button" aria-pressed={s.timing === k} onClick={() => updateStudent(s.id, { timing: k })}>{label}</button>
              ))}
            </div>

            <h3>감각·접근성</h3>
            <label className="settings__check"><input type="checkbox" checked={s.sensory.reduceMotion} onChange={(e) => updateStudent(s.id, { sensory: { reduceMotion: e.target.checked } })} /> 움직임 줄이기</label>
            <label className="settings__check"><input type="checkbox" checked={s.sensory.highContrast} onChange={(e) => updateStudent(s.id, { sensory: { highContrast: e.target.checked } })} /> 고대비</label>
            <label className="settings__range">음성 속도 {s.sensory.speechRate.toFixed(2)}
              <input type="range" min="0.7" max="1" step="0.05" value={s.sensory.speechRate} onChange={(e) => updateStudent(s.id, { sensory: { speechRate: Number(e.target.value) } })} />
            </label>
            <label className="settings__range">음성 크기 {Math.round(s.sensory.voiceVolume * 100)}%
              <input type="range" min="0" max="1" step="0.1" value={s.sensory.voiceVolume} onChange={(e) => updateStudent(s.id, { sensory: { voiceVolume: Number(e.target.value) } })} />
            </label>
            <label className="settings__range">효과음 크기 {Math.round(s.sensory.sfxVolume * 100)}%
              <input type="range" min="0" max="1" step="0.1" value={s.sensory.sfxVolume} onChange={(e) => updateStudent(s.id, { sensory: { sfxVolume: Number(e.target.value) } })} />
            </label>
          </section>

          <section>
            <h3>나의 아침 루틴 <span className="settings__total">합계 {routineTotal(s.routine)}분</span></h3>
            <p className="settings__help">이 학생이 실제로 하는 활동만 켜고 시간을 맞춰 주세요. 출근 카드의 기상 시각이 여기서 계산돼요.</p>
            {(() => {
              const r = tryPlanCommute(world, { companyId: 'sunshine-bakery', startTime: 9 * 60, routineMinutes: routineTotal(s.routine) });
              return r.ok
                ? <p className="settings__help">예: 햇살 베이커리 9:00 출근이면 <b>{formatClock(r.plan.wakeUp)} 기상 · {formatClock(r.plan.leaveHome)} 출발</b></p>
                : <p className="settings__warn" role="alert">{r.reason}</p>;
            })()}
            <ul className="settings__routine">
              {ROUTINE_ACTIVITIES.map((a) => {
                const item = s.routine.find((r) => r.activityId === a.id);
                return (
                  <li key={a.id} className={item ? '' : 'is-off'}>
                    <label className="settings__check">
                      <input type="checkbox" checked={Boolean(item)} onChange={() => toggleActivity(a)} /> {a.name}
                    </label>
                    {item && (
                      <span className="settings__stepper">
                        <BigButton size="sub" variant="ghost" debounceMs={100} ariaLabel={`${a.name} 5분 줄이기`} onPress={() => setMinutes(a.id, Math.max(1, item.minutes - 5))}>−</BigButton>
                        <b>{item.minutes}분</b>
                        <BigButton size="sub" variant="ghost" debounceMs={100} ariaLabel={`${a.name} 5분 늘리기`} onPress={() => setMinutes(a.id, Math.min(60, item.minutes + 5))}>+</BigButton>
                      </span>
                    )}
                  </li>
                );
              })}
            </ul>
          </section>
        </div>

        <section className="settings__records settings__cbm">
          <h3>CBM 그래프 · {s.nickname} <small>(통합 단계 'CBM 측정' 판)</small></h3>
          <CbmChart student={s} records={state.records.filter((r) => r.studentId === s.id)} onPlan={(cbmPlan) => updateStudent(s.id, { cbmPlan })} />
        </section>
        <section className="settings__records">
          <h3>최근 연습 기록 · {s.nickname}</h3>
          <RecentRecords records={state.records.filter((r) => r.studentId === s.id)} onExclude={(at, v) => setRecordExcluded(s.id, at, v)} />
        </section>
        <section className="settings__records">
          <h3>오픈월드 한눈에 보기 <small>(학생을 누르면 출근 달력)</small></h3>
          <OpenWorldOverview students={state.students} companies={world.companies} selectedId={s.id} onSelect={setSid} />
        </section>

        <section className="settings__backup">
          <h3>우리 동네로 바꾸기 · 연습 추가</h3>
          <p className="settings__help">
            정류장·버스 번호·회사·담당자 이름을 학교 주변 실제 이름으로 바꾸고, 하위 환경 연습을 직접 만들 수 있어요.
            {diffCount(state.custom) > 0 ? ` 지금 ${diffCount(state.custom)}개를 바꿔 쓰고 있어요.` : ''}
          </p>
          <BigButton size="sub" variant="ghost" ariaLabel="편집 화면 열기" onPress={() => setEditorOpen(true)}>편집 화면 열기</BigButton>
        </section>
        {editorOpen && <Editor custom={state.custom} onSave={setCustom} onClose={() => setEditorOpen(false)} />}
        {avatarOpen && (
          <AvatarEditor teacher key={s.id} name={s.nickname} value={s.avatar}
            onCancel={() => setAvatarOpen(false)}
            onSave={(avatar) => { updateStudent(s.id, { avatar }); setAvatarOpen(false); }} />
        )}

        <section className="settings__backup">
          <h3>기록 백업</h3>
          <p className="settings__help">
            태블릿 브라우저는 오래 쓰지 않으면 저장된 기록을 지울 수 있어요. 주마다 한 번 백업 파일을 저장해 두세요.
            복원하면 지금 기기의 학생·기록이 백업 내용으로 바뀌어요(선생님 PIN은 그대로).
          </p>
          <div className="settings__backup-row">
            <BigButton size="sub" variant="ghost" ariaLabel="백업 파일 저장" onPress={() => downloadBackup(state)}>백업 파일 저장</BigButton>
            <label className="settings__file">
              백업 파일에서 복원
              <input
                type="file"
                accept="application/json,.json"
                aria-label="백업 파일 고르기"
                onChange={async (e) => {
                  const f = e.target.files?.[0];
                  e.target.value = '';
                  if (f) setPending(await readBackupFile(f));
                }}
              />
            </label>
          </div>
          {pending && !pending.ok && <p className="settings__warn" role="alert">{pending.reason}</p>}
          {pending?.ok && (
            <div className="settings__confirm" role="alert">
              <p>
                학생 {pending.summary.students}명, 기록 {pending.summary.records}개가 들어 있는 백업이에요.
                {pending.summary.exportedAt ? ` (저장한 날: ${new Date(pending.summary.exportedAt).toLocaleDateString('ko-KR')})` : ''}
                {' '}지금 기기의 학생·기록을 이 백업으로 바꿀까요?
              </p>
              <div className="settings__backup-row">
                <BigButton size="sub" variant="danger" ariaLabel="백업으로 바꾸기" onPress={() => { replaceState(pending.state); setPending(null); }}>백업으로 바꾸기</BigButton>
                <BigButton size="sub" variant="ghost" ariaLabel="복원 취소" onPress={() => setPending(null)}>취소</BigButton>
              </div>
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
