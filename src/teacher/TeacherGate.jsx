import { useEffect, useState } from 'react';
import BigButton from '../ui/BigButton.jsx';
import { useAppState } from '../storage/useAppState.jsx';
import { setPin, hasPin, checkPin, checkRecovery, isWeakPin, registerAttempt, lockedFor, PIN_LENGTH, loadLock, saveLock, browserLockStorages } from '../engine/teacherLock.js';
import './teacherGate.css';

// 교사 잠금 화면 (M2 검토 반영, M2 결과 검토로 보강)
// - 처음: 비밀번호 만들기(두 번 입력) → 6자리 복구 번호를 한 번 보여 줌(3자리씩 띄어)
// - 다음부터: 비밀번호 입력. 비밀번호·복구 번호 모두 5번 틀리면 30초 쉬기(잠겨 있으면 열자마자 안내)
// - 비밀번호를 잊으면: 복구 번호 → 새 비밀번호. 성공하면 틀린 횟수 초기화
// - 학생이 실수로 들어왔을 때 바로 나갈 수 있게 '돌아가기'를 키패드와 떨어진 곳에
// - 숫자 버튼은 연타 방지를 짧게(80ms)
// 틀린 횟수·쉬는 시간: 화면을 닫았다 열어도, 새로고침해도 유지 (sessionStorage+localStorage 'haessal-v3-pinlock')
// 보안 장치가 아니라 장난 방지. 저장소를 지우면 풀림
let lockState = loadLock(browserLockStorages(), Date.now());
const setLock = (next) => { lockState = next; saveLock(browserLockStorages(), next); };
export function resetTeacherLockForTests() { setLock({ fails: 0, until: 0 }); }

const spaced = (code) => `${code.slice(0, 3)} ${code.slice(3)}`;

export default function TeacherGate({ onUnlock, onCancel }) {
  const { state, setDevice } = useAppState();
  const device = state?.device;
  const [mode, setMode] = useState(hasPin(device) ? 'enter' : 'create');
  const [digits, setDigits] = useState('');
  const [first, setFirst] = useState(null);
  const [message, setMessage] = useState(() => {
    // 다른 탭에서 잠긴 경우도 반영 (더 엄한 쪽)
    const stored = loadLock(browserLockStorages(), Date.now());
    lockState = { fails: Math.max(lockState.fails, stored.fails), until: Math.max(lockState.until, stored.until) };
    const wait = lockedFor(lockState, Date.now());
    return wait ? `여러 번 틀려서 잠시 잠겼어요. ${Math.ceil(wait / 1000)}초 뒤에 다시 해 주세요.` : '';
  });
  const [recovery, setRecovery] = useState(null);
  const [recovered, setRecovered] = useState(false); // 복구 번호를 맞혔음 → 전의 비밀번호가 있어도 새로 만들기
  const need = mode === 'recover' ? 6 : PIN_LENGTH;

  // 기기 정보가 늦게 들어와도 PIN이 있으면 '만들기'로 덮어쓰지 않게
  useEffect(() => {
    if (mode === 'create' && !first && !recovered && hasPin(device)) setMode('enter');
  }, [device, mode, first, recovered]);

  const titles = {
    create: first ? '비밀번호를 한 번 더 눌러 주세요' : '선생님 비밀번호(PIN) 4자리를 만들어 주세요',
    enter: '선생님 비밀번호(PIN)를 눌러 주세요',
    recover: '복구 번호 6자리를 눌러 주세요',
    shown: '복구 번호를 적어 두세요',
  };

  const tooMany = (now) => {
    const wait = lockedFor(lockState, now);
    if (wait) setMessage(`여러 번 틀려서 잠시 잠겼어요. ${Math.ceil(wait / 1000)}초 뒤에 다시 해 주세요.`);
    return wait > 0;
  };

  const finish = (value) => {
    const now = Date.now();
    if (mode === 'enter' || mode === 'recover') {
      if (tooMany(now)) return;
      const ok = mode === 'enter' ? checkPin(device, value) : checkRecovery(device, value);
      setLock(registerAttempt(lockState, ok, now));
      if (ok && mode === 'enter') { onUnlock(); return; }
      if (ok) { setRecovered(true); setMode('create'); setFirst(null); setMessage('새 비밀번호를 만들어 주세요.'); return; }
      if (!tooMany(now)) setMessage(mode === 'enter' ? '비밀번호가 맞지 않아요.' : '복구 번호가 맞지 않아요.');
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
    setLock({ fails: 0, until: 0 });
    setRecovery(recoveryCode);
    setMode('shown');
  };

  const press = (d) => {
    if (lockedFor(lockState, Date.now()) && mode !== 'create') { tooMany(Date.now()); return; }
    const next = (digits + d).slice(0, need);
    setDigits(next);
    if (next.length === need) { setDigits(''); finish(next); }
  };

  return (
    <div className="gate" role="dialog" aria-modal="true" aria-label="선생님 잠금">
      <div className="gate__panel">
        <div className="gate__top">
          <p className="gate__kicker">선생님 전용</p>
          {mode !== 'shown' && (
            <BigButton size="sub" variant="ghost" ariaLabel="돌아가기" onPress={onCancel} className="gate__back">← 돌아가기</BigButton>
          )}
        </div>
        <h2 className="gate__title">{titles[mode]}</h2>

        {mode === 'shown' ? (
          <>
            <p className="gate__recovery" aria-label={`복구 번호 ${recovery.split('').join(' ')}`}>{spaced(recovery)}</p>
            <p className="gate__help">비밀번호를 잊으면 이 번호로 새 비밀번호를 만들 수 있어요. 이 화면을 닫으면 다시 볼 수 없어요. 학생이 보지 않는 곳에 적어 두세요.</p>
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
              <span />
              <BigButton size="sub" variant="ghost" debounceMs={80} ariaLabel="숫자 0" onPress={() => press('0')}>0</BigButton>
              <BigButton size="sub" variant="ghost" debounceMs={80} ariaLabel="한 자리 지우기" onPress={() => setDigits((x) => x.slice(0, -1))}>⌫</BigButton>
            </div>
            {mode === 'enter' && (
              <button type="button" className="gate__forgot" onClick={() => { setMode('recover'); setDigits(''); setMessage(''); }}>
                비밀번호를 잊었어요
              </button>
            )}
            {mode === 'recover' && (
              <button type="button" className="gate__forgot" onClick={() => { setMode('enter'); setDigits(''); setMessage(''); }}>
                비밀번호 입력으로 돌아가기
              </button>
            )}
          </>
        )}
      </div>
    </div>
  );
}
