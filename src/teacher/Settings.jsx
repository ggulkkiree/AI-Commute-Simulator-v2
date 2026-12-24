import { useEffect, useMemo, useState } from 'react';
import { useAppState } from '../storage/useAppState.jsx';
import { ROUTINE_ACTIVITIES, routineTotal, newNickname } from '../engine/records.js';
import { setOpenWorldOverride } from '../engine/openWorld.js';
import { supportLevels, speechRateOf } from '../data/supportLevels.js';
import BigButton from '../ui/BigButton.jsx';
import { downloadBackup, readBackupFile, downloadCorruptCopy } from '../storage/backup.js';
import { readBeforeRestore, listCorruptCopies, readCorruptCopy, removeCorruptCopies } from '../storage/localStore.js';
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
const SHOW_SFX_VOLUME = false; // 효과음 재생이 생기면 true (아래 '효과음 크기' 주석)
const TIMING_LABEL ={ normal: '보통', slow: '느리게', unlimited: '제한 없음' };

/** 별명 칸: 쓰는 동안에는 쓴 그대로 보이고(띄어쓰기·다 지우기도 됨), 저장은 다듬은 말로. 비워 두고 나가면 전의 별명으로 */
function NicknameInput({ value, onSave }) {
  const [draft, setDraft] = useState(null);
  return (
    <input className="settings__input" value={draft ?? value} maxLength={20} aria-label="학생 별명"
      onChange={(e) => { setDraft(e.target.value); if (e.target.value.trim()) onSave(e.target.value); }}
      onBlur={() => setDraft(null)} />
  );
}

/** 지울 학생 한 명에 딸린 것 (지우기 확인 화면에 그대로 보여 줌) */
function deleteSummary(state, s) {
  const records = state.records.filter((r) => r.studentId === s.id).length;
  const day = s.openWorld?.day ?? 0;
  return {
    records,
    checkpoint: Boolean(state.checkpoints?.[s.id]),
    openWorld: day > 0 ? `${day}일째까지 진행` : s.openWorld?.job ? '직장 정보 있음' : '진행 없음',
  };
}

/** 학생 지우기 2단계 확인: ① 무엇이 지워지는지 + 백업 ② 별명(또는 '지우기')을 적어야 빨간 버튼이 켜짐 */
// extras: { corruptCount, beforeRestore } — 기기에 따로 둔 사본에서도 함께 지워지는 것 (미리 알림)
function DeletePanel({ state, ids, extras, onCancel, onDelete }) {
  const [step, setStep] = useState(1);
  const [typed, setTyped] = useState('');
  const [backedUp, setBackedUp] = useState(false);
  const [reason, setReason] = useState(null);
  const targets = state.students.filter((x) => ids.includes(x.id));
  const single = targets.length === 1;
  const name = (x) => x.nickname.trim() || '(별명 없음)';
  const expected = single && targets[0].nickname.trim() ? targets[0].nickname.trim() : '지우기';
  const ready = typed.trim() === expected;
  const title = single ? `'${name(targets[0])}' 학생 지우기` : `학생 ${targets.length}명 지우기`;

  return (
    <div className="settings__modal">
      <div className="settings__modal-panel" role="dialog" aria-modal="true" aria-labelledby="settings-delete-title">
        <h3 id="settings-delete-title">{title}</h3>
        {step === 1 ? (
          <>
            <p>아래 내용이 이 기기에서 <b>모두 지워져요.</b></p>
            <ul className="settings__del-list">
              {targets.map((x) => {
                const d = deleteSummary(state, x);
                return (
                  <li key={x.id}>
                    <b>{name(x)}</b>
                    <span>연습 기록 {d.records}판</span>
                    <span>이어하기 {d.checkpoint ? '있음' : '없음'}</span>
                    <span>오픈월드 {d.openWorld}</span>
                    <span>설정·모습</span>
                  </li>
                );
              })}
            </ul>
            {(extras?.beforeRestore || extras?.corruptCount > 0) && (
              <p className="settings__help">
                이 기기에 따로 둔 사본에서도 함께 지워요:
                {extras.beforeRestore ? ' 백업으로 바꾸기 전 사본 속 이 학생 내용' : ''}
                {extras.beforeRestore && extras.corruptCount > 0 ? ',' : ''}
                {extras.corruptCount > 0 ? ` 망가진 저장 원본 사본 ${extras.corruptCount}개(안을 고칠 수 없어 통째로)` : ''}.
              </p>
            )}
            <p className="settings__del-warn">지운 뒤에는 되돌릴 수 없어요. 나중에 다시 보려면 먼저 백업을 받아 두세요.</p>
            <div className="settings__backup-row">
              <BigButton size="sub" ariaLabel="먼저 백업 받기" onPress={() => { downloadBackup(state); setBackedUp(true); }}>먼저 백업 받기</BigButton>
              <BigButton size="sub" variant="ghost" ariaLabel="다음" onPress={() => setStep(2)}>다음</BigButton>
              <BigButton size="sub" variant="ghost" ariaLabel="지우기 취소" onPress={onCancel}>취소</BigButton>
            </div>
            {backedUp && <p className="settings__help" role="status">백업 파일을 저장했어요. 다운로드 폴더를 확인해 주세요.</p>}
          </>
        ) : (
          <>
            {!single && (
              <div className="settings__del-names">
                <p>지울 학생 {targets.length}명이 맞는지 한 번 더 봐 주세요.</p>
                <ul>{targets.map((x) => <li key={x.id}><b>{name(x)}</b></li>)}</ul>
              </div>
            )}
            <p>
              정말 지우려면 아래 칸에 똑같이 적어 주세요{expected !== '지우기' ? '(학생 별명)' : ''}:{' '}
              <b className="settings__del-word">{expected}</b>
            </p>
            <input
              className="settings__input settings__del-input"
              value={typed}
              maxLength={20}
              autoComplete="off"
              aria-label={`확인 글자: ${expected}`}
              onChange={(e) => { setTyped(e.target.value); setReason(null); }}
            />
            {reason && <p className="settings__warn" role="alert">{reason}</p>}
            <div className="settings__backup-row">
              <BigButton size="sub" variant="danger" disabled={!ready} ariaLabel={single ? '학생 지우기' : `${targets.length}명 지우기`}
                onPress={() => { const r = onDelete(ids); if (r) setReason(r); }}>
                {single ? '지우기' : `${targets.length}명 지우기`}
              </BigButton>
              <BigButton size="sub" variant="ghost" ariaLabel="이전" onPress={() => { setStep(1); setTyped(''); setReason(null); }}>이전</BigButton>
              <BigButton size="sub" variant="ghost" ariaLabel="지우기 취소" onPress={onCancel}>취소</BigButton>
            </div>
          </>
        )}
      </div>
    </div>
  );
}

// onBusy(true|false): 확인 창·편집 화면이 열려 있는지 App에 알림 (자동 잠금이 하던 일을 끊지 않게)
export default function Settings({ onClose, onBusy }) {
  const { state, updateStudent, addStudent, removeStudents, persistent, storageProblem, replaceState, canUndoRestore, undoRestore, setAssignment, setDevice, setRecordExcluded, setCustom, updateOpenWorld, loadIssue, corruptTick, refreshStorageInfo } = useAppState();
  const [sid, setSid] = useState(state?.activeStudentId ?? state?.students[0]?.id);
  const [pending, setPending] = useState(null);
  const [editorOpen, setEditorOpen] = useState(false);
  const [avatarOpen, setAvatarOpen] = useState(false); // 학생 모습 꾸미기 (2026-12-11)
  const [multi, setMulti] = useState(false); // 졸업 · 여러 명 지우기
  const [picked, setPicked] = useState([]);
  const [deleteIds, setDeleteIds] = useState(null);
  const [notice, setNotice] = useState(null);
  const [restoreMsg, setRestoreMsg] = useState(null);
  const [undoAsk, setUndoAsk] = useState(false);
  const [undone, setUndone] = useState(false);
  const [restoreTick, setRestoreTick] = useState(0);
  const [corruptAsk, setCorruptAsk] = useState(false);
  const [corruptMsg, setCorruptMsg] = useState(null);
  // 복원 전 사본은 큰 JSON이라 그릴 때마다 읽지 않음 (복원·되돌리기·학생 지우기 뒤에만 다시 읽음)
  const beforeRestore = useMemo(() => (canUndoRestore && !undone ? readBeforeRestore() : null), [canUndoRestore, undone, restoreTick]); // eslint-disable-line react-hooks/exhaustive-deps
  const corruptCopies = useMemo(() => listCorruptCopies(), [corruptTick]); // eslint-disable-line react-hooks/exhaustive-deps
  // 하던 일이 열려 있으면 자동 잠금을 미룸 (지우기·복원·되돌리기·사본 지우기 확인, 편집·모습 꾸미기 화면)
  const busy = Boolean(deleteIds || pending?.ok || undoAsk || editorOpen || avatarOpen || corruptAsk);
  useEffect(() => { onBusy?.(busy); }, [busy, onBusy]);
  useEffect(() => () => onBusy?.(false), [onBusy]);
  if (!state) return null;
  const s = state.students.find((x) => x.id === sid) ?? state.students[0];
  const loadProblem = loadIssue;
  const recordsSinceRestore = beforeRestore ? state.records.filter((r) => r.at > beforeRestore.savedAt).length : 0;
  const when = (t) => new Date(t).toLocaleString('ko-KR', { dateStyle: 'short', timeStyle: 'short' });

  const askDelete = (ids) => { setNotice(null); setDeleteIds(ids); };
  const doDelete = (ids) => {
    const names = state.students.filter((x) => ids.includes(x.id)).map((x) => x.nickname.trim() || '(별명 없음)');
    const r = removeStudents(ids);
    if (r.reason) return r.reason;
    setDeleteIds(null);
    setMulti(false);
    setPicked([]);
    if (!r.state.students.some((x) => x.id === s.id)) setSid(r.state.students[0]?.id);
    const extra = [
      r.scrub?.beforeRestore === 'scrubbed' ? '백업으로 바꾸기 전 사본에서도 지웠어요.' : '',
      r.scrub?.beforeRestore === 'removed' ? '백업으로 바꾸기 전 사본도 함께 지워서, 이제 바꾸기 전으로 되돌릴 수 없어요.' : '',
      r.scrub?.corruptRemoved > 0 ? `망가진 저장 원본 사본 ${r.scrub.corruptRemoved}개도 지웠어요.` : '',
    ].filter(Boolean).join(' ');
    setRestoreTick((n) => n + 1);
    const done = names.length === 1 ? `'${names[0]}' 학생을 지웠어요.` : `학생 ${names.length}명을 지웠어요.`;
    setNotice(extra ? `${done} ${extra}` : done);
    return null;
  };
  const togglePick = (id) => setPicked((p) => (p.includes(id) ? p.filter((x) => x !== id) : [...p, id]));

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
        {loadProblem && (
          <div className="settings__warn" role="alert">
            <p>저장된 기록을 읽다가 문제가 있었어요. {loadProblem.reason}</p>
            {loadProblem.corruptKey && (
              <p>망가진 원본은 지우지 않고 이 기기에 <code>{loadProblem.corruptKey}</code> 이름으로 따로 두었어요. 아래 '망가진 저장 원본'에서 파일로 내려받을 수 있어요.</p>
            )}
            {loadProblem.corruptLost && (
              <p>저장 공간이 모자라 망가진 원본을 이 기기에 따로 두지 못하고, 새 기록을 저장하기 시작했어요. 원본은 앱을 닫기 전까지만 아래 '망가진 저장 원본'에서 파일로 내려받을 수 있어요.</p>
            )}
            <p>지금 바로 백업 파일을 저장해 두세요. 가지고 있는 백업이 있으면 아래 '백업 파일에서 복원'으로 되살릴 수 있어요.</p>
            <BigButton size="sub" variant="ghost" ariaLabel="지금 백업 파일 저장" onPress={() => downloadBackup(state)}>지금 백업 파일 저장</BigButton>
          </div>
        )}
        {persistent && !loadProblem && storageProblem && (
          <p className="settings__warn" role="alert">
            저장이 한 번 제대로 되지 않았어요(저장 공간 부족일 수 있어요). 백업 파일을 저장해 두세요.
          </p>
        )}

        <div className="settings__students" role="tablist" aria-label="학생 고르기">
          {state.students.map((x) => (
            <button key={x.id} type="button" role="tab" aria-selected={x.id === s.id} className="settings__student" onClick={() => setSid(x.id)}>
              {x.nickname}
            </button>
          ))}
          <button type="button" className="settings__student settings__student--add" onClick={() => addStudent(newNickname(state.students))} aria-label="학생 추가">
            + 학생 추가
          </button>
          <button type="button" className="settings__student settings__student--remove" aria-pressed={multi}
            onClick={() => { setMulti((m) => !m); setPicked([]); setNotice(null); }} aria-label="졸업 · 여러 명 지우기">
            {multi ? '여러 명 지우기 그만' : '졸업 · 여러 명 지우기'}
          </button>
        </div>
        {notice && <p className="settings__ok" role="status">{notice}</p>}
        {multi && (
          <div className="settings__multi">
            <p className="settings__help">지울 학생을 모두 고른 뒤 아래 버튼을 눌러 주세요. 학생은 적어도 한 명 남겨야 해요.</p>
            <div className="settings__multi-list">
              {state.students.map((x) => (
                <label key={x.id} className="settings__check settings__multi-item">
                  <input type="checkbox" checked={picked.includes(x.id)} onChange={() => togglePick(x.id)} />
                  {x.nickname.trim() || '(별명 없음)'}
                </label>
              ))}
            </div>
            <div className="settings__backup-row">
              <BigButton size="sub" variant="danger" disabled={!picked.length} ariaLabel="고른 학생 지우기" onPress={() => askDelete(picked)}>
                {picked.length ? `고른 ${picked.length}명 지우기` : '학생을 골라 주세요'}
              </BigButton>
              <BigButton size="sub" variant="ghost" ariaLabel="여러 명 지우기 그만" onPress={() => { setMulti(false); setPicked([]); }}>그만하기</BigButton>
            </div>
          </div>
        )}
        {deleteIds && (
          <DeletePanel key={deleteIds.join(',')} state={state} ids={deleteIds}
            extras={{ corruptCount: corruptCopies.length, beforeRestore: Boolean(beforeRestore) }} onCancel={() => setDeleteIds(null)} onDelete={doDelete} />
        )}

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
            <NicknameInput key={s.id} value={s.nickname} onSave={(nickname) => updateStudent(s.id, { nickname })} />
            <p className="settings__help">실명 대신 별명을 써 주세요.</p>
            <BigButton size="sub" variant="ghost" className="settings__del-btn" ariaLabel={`${s.nickname} 학생 지우기`} onPress={() => askDelete([s.id])}>학생 지우기</BigButton>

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
            <fieldset className="settings__text-size">
              <legend>글자 크기</legend>
              <div className="settings__text-options">
                {[['normal', '보통'], ['large', '크게'], ['xlarge', '아주 크게']].map(([value, label]) => (
                  <label key={value}>
                    <input type="radio" name={`text-size-${s.id}`} value={value}
                      checked={s.sensory.textSize === value}
                      onChange={() => updateStudent(s.id, { sensory: { textSize: value } })} />
                    {label}
                  </label>
                ))}
              </div>
              <p className="settings__text-sample" aria-live="polite"
                style={{ '--sample-text-scale': { normal: 1, large: 1.2, xlarge: 1.4 }[s.sensory.textSize] ?? 1 }}>가나다 8:20</p>
            </fieldset>
            <label className="settings__range">음성 속도 {speechRateOf(s).toFixed(2)}
              <input type="range" min="0.7" max="1" step="0.05" value={speechRateOf(s)} onChange={(e) => updateStudent(s.id, { sensory: { speechRate: Number(e.target.value), speechRateSet: true } })} />
            </label>
            <label className="settings__range">목소리
              <select value={s.sensory.voice} onChange={(e) => updateStudent(s.id, { sensory: { voice: e.target.value } })}>
                <option value="ai">자연스러운 목소리(AI)</option>
                <option value="device">기기 목소리</option>
              </select>
            </label>
            <p className="settings__help">자연스러운 목소리는 AI로 만든 목소리예요 (Supertonic 3, OpenRAIL-M).</p>
            <label className="settings__range">음성 크기 {Math.round(s.sensory.voiceVolume * 100)}%
              <input type="range" min="0" max="1" step="0.1" value={s.sensory.voiceVolume} onChange={(e) => updateStudent(s.id, { sensory: { voiceVolume: Number(e.target.value) } })} />
            </label>
            {/* 효과음 크기 조절은 숨김 (DESIGN.md 9장): 지금 앱에는 효과음 재생이 없어(useSpeech.jsx는 음성만, vol = 음성 크기) 움직여도 바뀌는 게 없음.
                저장값 sensory.sfxVolume(records.js DEFAULT_SENSORY 0.7)은 그대로 두고, 효과음을 넣을 때 이 조절을 다시 보이게 함 */}
            {SHOW_SFX_VOLUME && (
              <label className="settings__range">효과음 크기 {Math.round(s.sensory.sfxVolume * 100)}%
                <input type="range" min="0" max="1" step="0.1" value={s.sensory.sfxVolume} onChange={(e) => updateStudent(s.id, { sensory: { sfxVolume: Number(e.target.value) } })} />
              </label>
            )}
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
          <h3>오픈월드 한눈에 보기 <small>(학생을 누르면 출근 달력·일 기록)</small></h3>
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
                  if (f) { setRestoreMsg(null); setUndoAsk(false); setPending(await readBackupFile(f)); }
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
              {pending.problems?.length > 0 && (
                <div className="settings__fixed">
                  <b>고친 것</b>
                  <ul>{pending.problems.map((p, i) => <li key={i}>{p}</li>)}</ul>
                </div>
              )}
              <div className="settings__backup-row">
                <BigButton size="sub" variant="danger" ariaLabel="백업으로 바꾸기" onPress={() => {
                  const saved = replaceState(pending.state);
                  setPending(null);
                  setUndone(false);
                  setRestoreTick((n) => n + 1);
                  setSid(pending.state.students[0]?.id);
                  setRestoreMsg(saved ? '백업으로 바꿨어요.' : '백업으로 바꿨어요. 다만 바꾸기 전 내용을 따로 저장하지 못해서 되돌리기는 할 수 없어요.');
                }}>백업으로 바꾸기</BigButton>
                <BigButton size="sub" variant="ghost" ariaLabel="복원 취소" onPress={() => setPending(null)}>취소</BigButton>
              </div>
            </div>
          )}
          {restoreMsg && <p className="settings__ok" role="status">{restoreMsg}</p>}
          {beforeRestore && !pending && (
            <div className="settings__undo">
              {!undoAsk ? (
                <>
                  <p className="settings__help">
                    백업으로 바꾸기 전 내용을 한 칸 보관하고 있어요 ({when(beforeRestore.savedAt)}에 보관).
                    {' '}보관한 내용: 학생 {beforeRestore.state.students.length}명 · 기록 {beforeRestore.state.records.length}개
                    {' '}/ 지금: 학생 {state.students.length}명 · 기록 {state.records.length}개.
                  </p>
                  <p className="settings__help">
                    '방금 바꾼 설정 취소'가 아니에요. 되돌리면 지금 학생·기록 전체가 보관한 내용으로 바뀌고,
                    {recordsSinceRestore > 0 ? ` 바꾼 뒤에 한 연습 기록 ${recordsSinceRestore}개와` : ' 바꾼 뒤에 한 연습 기록과'} 설정은 사라져요.
                  </p>
                  <BigButton size="sub" variant="ghost" ariaLabel="백업으로 바꾸기 전으로 되돌리기" onPress={() => setUndoAsk(true)}>백업으로 바꾸기 전으로 되돌리기</BigButton>
                </>
              ) : (
                <div className="settings__confirm" role="alert">
                  <p>
                    학생·기록이 {when(beforeRestore.savedAt)}에 보관한 내용(학생 {beforeRestore.state.students.length}명 · 기록 {beforeRestore.state.records.length}개)으로 돌아가요.
                    {recordsSinceRestore > 0 ? ` 그 뒤에 한 연습 기록 ${recordsSinceRestore}개는 사라져요.` : ' 그 뒤에 한 연습 기록은 사라져요.'} 되돌리기 전에 지금 내용을 백업 파일로 저장해 두면 안전해요. 되돌릴까요?
                  </p>
                  <div className="settings__backup-row">
                    <BigButton size="sub" variant="danger" ariaLabel="되돌리기" onPress={() => {
                      const ok = undoRestore();
                      setUndoAsk(false);
                      if (ok) { setUndone(true); setSid(beforeRestore.state.students[0]?.id); }
                      setRestoreMsg(ok ? '복원하기 전으로 되돌렸어요.' : '되돌릴 내용을 읽지 못했어요. 백업 파일로 복원해 주세요.');
                    }}>되돌리기</BigButton>
                    <BigButton size="sub" variant="ghost" ariaLabel="지금 내용 백업 파일 저장" onPress={() => downloadBackup(state)}>지금 내용 백업</BigButton>
                    <BigButton size="sub" variant="ghost" ariaLabel="되돌리기 취소" onPress={() => setUndoAsk(false)}>취소</BigButton>
                  </div>
                </div>
              )}
            </div>
          )}
        </section>

        {(corruptCopies.length > 0 || corruptMsg) && (
          <section className="settings__backup">
            <h3>망가진 저장 원본</h3>
            {corruptCopies.length > 0 && (
              <>
                <p className="settings__help">
                  읽지 못한 저장 값을 지우지 않고 그대로 두었어요. 파일로 내려받아 두면 나중에 살펴볼 수 있어요.
                  학생 정보가 들어 있을 수 있으니 필요 없으면 지워 주세요.
                </p>
                <ul className="settings__corrupt-list">
                  {corruptCopies.map((c) => (
                    <li key={c.key}>
                      <span>
                        {c.savedAt ? when(c.savedAt) : '때 모름'} · {Math.max(1, Math.round(c.size / 1024))}KB
                        {c.inMemory ? ' (이 기기에 두지 못함 — 앱을 닫으면 사라져요)' : ''}
                      </span>
                      <BigButton size="sub" variant="ghost" ariaLabel={`${c.savedAt ? when(c.savedAt) : ''} 원본 파일로 내려받기`}
                        onPress={() => { const raw = readCorruptCopy(c.key); if (raw !== null) downloadCorruptCopy(raw, c.savedAt); }}>
                        파일로 내려받기
                      </BigButton>
                    </li>
                  ))}
                </ul>
                {!corruptAsk ? (
                  <BigButton size="sub" variant="ghost" ariaLabel="망가진 저장 원본 모두 지우기" onPress={() => { setCorruptMsg(null); setCorruptAsk(true); }}>모두 지우기</BigButton>
                ) : (
                  <div className="settings__confirm" role="alert">
                    <p>망가진 저장 원본 {corruptCopies.length}개를 이 기기에서 지워요. 지우면 되살릴 수 없어요. 지울까요?</p>
                    <div className="settings__backup-row">
                      <BigButton size="sub" variant="danger" ariaLabel="망가진 원본 지우기" onPress={() => {
                        const n = removeCorruptCopies();
                        setCorruptAsk(false);
                        refreshStorageInfo();
                        setCorruptMsg(`망가진 저장 원본 ${n}개를 지웠어요.`);
                      }}>지우기</BigButton>
                      <BigButton size="sub" variant="ghost" ariaLabel="원본 지우기 취소" onPress={() => setCorruptAsk(false)}>취소</BigButton>
                    </div>
                  </div>
                )}
              </>
            )}
            {corruptMsg && <p className="settings__ok" role="status">{corruptMsg}</p>}
          </section>
        )}
      </div>
    </div>
  );
}
