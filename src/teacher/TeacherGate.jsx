import { useState } from 'react';
import BigButton from '../ui/BigButton.jsx';
import { useAppState } from '../storage/useAppState.jsx';
import { setPin, hasPin, checkPin, checkRecovery, isWeakPin, registerAttempt, lockedFor, PIN_LENGTH } from '../engine/teacherLock.js';
import './teacherGate.css';

// 교사 잠금 화면 (M2 검토 반영)
// - 처음: PIN 만들기(두 번 입력) → 6자리 복구 번호를 한 번 보여 줌
// - 다음부터: PIN 입력. 5번 틀리면 30초 쉬기
// - PIN을 잊으면: 복구 번호 → 새 PIN
// - 숫자 버튼은 연타 방지를 짧게(80ms): 1-1-2-2 같은 입력이 씹히지 않게
let lockState = { fails: 0, until: 0 }; // 화면을 닫았다 열어도 유지

export default function TeacherGate({ onUnlock, onCancel }) {
  const { state, setDevice } = useAppState();
  const device = state?.device;
  const [mode, setMode] = useState(hasPin(device) ? 'enter' : 'create');
  const [digits, setDigits] = useState('');
  const [first, setFirst] = useState(null);
  const [message, setMessage] = useState('');
  const [recovery, setRecovery] = useState(null);
  const need = mode === 'recover' ? 6 : PIN_LENGTH;

  const titles = {
    create: first ? 'PIN을 한 번 더 눌러 주세요' : '선생님 PIN 4자리를 만들어 주세요',
    enter: '선생님 PIN을 눌러 주세요',
    recover: '복구 번호 6자리를 눌러 주세요',
    shown: '복구 번호를 적어 두세요',
  };

  const finish = (value) => {
    const now = Date.now();
    if (mode === 'enter') {
      const wait = lockedFor(lockState, now);
      if (wait) { setMessage(`${Math.ceil(wait / 1000)}초 뒤에 다시 해 주세요.`); return; }
      const ok = checkPin(device, value);
      lockState = registerAttempt(lockState, ok, now);
      if (ok) { onUnlock(); return; }
      const w2 = lockedFor(lockState, now);
      setMessage(w2 ? '여러 번 틀렸어요. 30초 뒤에 다시 해 주세요.' : 'PIN이 맞지 않아요.');
      return;
    }
    if (mode === 'recover') {
      if (checkRecovery(device, value)) { setMode('create'); setFirst(null); setMessage('새 PIN을 만들어 주세요.'); }
      else setMessage('복구 번호가 맞지 않아요.');
      return;
    }
    // create
    if (!first) {
      if (isWeakPin(value)) { setMessage('0000, 1234처럼 쉬운 번호는 쓸 수 없어요.'); return; }
      setFirst(value); setMessage('');
      return;
    }
    if (value !== first) { setFirst(null); setMessage('두 번 누른 번호가 달라요. 처음부터 다시 만들어요.'); return; }
    const { device: next, recoveryCode } = setPin(device, value);
    setDevice(next);
    setRecovery(recoveryCode);
    setMode('shown');
  };

  const press = (d) => {
    const next = (digits + d).slice(0, need);
    setDigits(next);
    if (next.length === need) { setDigits(''); finish(next); }
  };

  return (
    <div className="gate" role="dialog" aria-modal="true" aria-label="선생님 잠금">
      <div className="gate__panel">
        <p className="gate__kicker">선생님 전용</p>
        <h2 className="gate__title">{titles[mode]}</h2>

        {mode === 'shown' ? (
          <>
            <p className="gate__recovery" aria-label={`복구 번호 ${recovery.split('').join(' ')}`}>{recovery}</p>
            <p className="gate__help">PIN을 잊으면 이 번호로 새 PIN을 만들 수 있어요. 이 화면을 닫으면 다시 볼 수 없어요. 학생이 보지 않는 곳에 적어 두세요.</p>
            <BigButton ariaLabel="적어 두었어요" onPress={onUnlock}>적어 두었어요</BigButton>
          </>
        ) : (
          <>
            <div className="gate__dots" aria-label={`${digits.length}자리 입력됨`}>
              {Array.from({ length: need }, (_, i) => <span key={i} className={i < digits.length ? 'is-on' : ''} />)}
            </div>
            <p className="gate__msg" role="alert">{message}</p>
            <div className="gate__pad">
              {['1', '2', '3', '4', '5', '6', '7', '8', '9'].map((d) => (
                <BigButton key={d} size="sub" variant="ghost" debounceMs={80} ariaLabel={`숫자 ${d}`} onPress={() => press(d)}>{d}</BigButton>
              ))}
              <BigButton size="sub" variant="ghost" debounceMs={80} ariaLabel="한 자리 지우기" onPress={() => setDigits((x) => x.slice(0, -1))}>지우기</BigButton>
              <BigButton size="sub" variant="ghost" debounceMs={80} ariaLabel="숫자 0" onPress={() => press('0')}>0</BigButton>
              <BigButton size="sub" variant="ghost" debounceMs={80} ariaLabel="취소" onPress={onCancel}>취소</BigButton>
            </div>
            {mode === 'enter' && (
              <button type="button" className="gate__forgot" onClick={() => { setMode('recover'); setDigits(''); setMessage(''); }}>
                PIN을 잊었어요
              </button>
            )}
          </>
        )}
      </div>
    </div>
  );
}
