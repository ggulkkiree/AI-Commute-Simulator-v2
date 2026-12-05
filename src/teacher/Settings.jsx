import { useState } from 'react';
import { useAppState } from '../storage/useAppState.jsx';
import { ROUTINE_ACTIVITIES, routineTotal } from '../engine/records.js';
import { supportLevels } from '../data/supportLevels.js';
import BigButton from '../ui/BigButton.jsx';
import './settings.css';

// 선생님 설정 (M2): 학생별 가/나/다, 나의 아침 루틴, 감각 설정, 타이밍 여유
// 교사 키패드·숫자 조절 버튼은 연타 방지를 짧게(100ms) — M2 검토
const TIMING_LABEL = { normal: '보통', slow: '느리게', unlimited: '제한 없음' };

export default function Settings({ onClose }) {
  const { state, updateStudent, addStudent, persistent } = useAppState();
  const [sid, setSid] = useState(state?.activeStudentId ?? state?.students[0]?.id);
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
      </div>
    </div>
  );
}
