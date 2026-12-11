import { useEffect, useRef, useState } from 'react';
import { startTicker } from './ticker.js';
import './pause.css';

// 잠시 쉬기 화면 (M2 검토 반영: 일시정지 + 선생님 메뉴 입구를 하나로)
// [계속하기] [학생 바꾸기] [선생님 설정: 1.5초 길게 누르기, 진행 링 표시]
const HOLD_MS = 1500;

export default function PauseOverlay({ open, onResume, onSwitchStudent, onTeacher }) {
  if (!open) return null;
  return (
    <div className="pause" role="dialog" aria-modal="true" aria-label="잠시 쉬기">
      <div className="pause__panel">
        <p className="pause__kicker">잠시 쉬기</p>
        <h2 className="pause__title">잠깐 멈췄어요</h2>
        <p className="pause__body">준비되면 계속해요. 시계도 멈춰 있어요.</p>
        <div className="pause__actions">
          <button type="button" className="pause__btn pause__btn--primary" onClick={onResume} aria-label="계속하기">
            계속하기
          </button>
          <button type="button" className="pause__btn" onClick={onSwitchStudent} aria-label="학생 바꾸기">
            학생 바꾸기
          </button>
        </div>
        <HoldButton onHold={onTeacher} />
      </div>
    </div>
  );
}

function HoldButton({ onHold }) {
  const [progress, setProgress] = useState(0);
  const timer = useRef(null);
  const start = useRef(0);

  // rAF가 멈춘 창·웹뷰에서도 진행되도록 공용 틱 사용 (ui/ticker.js)
  const stop = () => {
    timer.current?.();
    timer.current = null;
    setProgress(0);
  };
  const run = () => {
    start.current = performance.now();
    timer.current?.();
    timer.current = startTicker(() => {
      const p = Math.min(1, (performance.now() - start.current) / HOLD_MS);
      setProgress(p);
      if (p >= 1) { stop(); keyHeld.current = null; onHold?.(); }
    });
  };
  const begin = (e) => {
    if (e.isPrimary === false) return;
    try { e.currentTarget.setPointerCapture?.(e.pointerId); } catch { /* 무시 */ }
    run();
  };
  // 키보드·스위치: Enter나 Space를 1.5초 누르고 있으면 같은 진입 (떼면 취소, 자동 반복 키는 무시)
  // 짧게 눌러 click이 생겨도 아무 일 없음(이 버튼에는 onClick이 없음)
  const keyHeld = useRef(null);
  const isHoldKey = (k) => k === 'Enter' || k === ' ' || k === 'Spacebar';
  const onKeyDown = (e) => {
    if (!isHoldKey(e.key)) return;
    e.preventDefault();
    if (e.repeat || keyHeld.current) return;
    keyHeld.current = e.key;
    run();
  };
  const onKeyUp = (e) => {
    if (!isHoldKey(e.key)) return;
    e.preventDefault();
    if (keyHeld.current !== e.key) return;
    keyHeld.current = null;
    stop();
  };
  const onBlur = () => { if (keyHeld.current) { keyHeld.current = null; stop(); } };
  useEffect(() => () => timer.current?.(), []);
  const deg = Math.round(progress * 360);
  return (
    <button
      type="button"
      className="pause__hold"
      aria-label="선생님 설정 (1.5초 길게 누르기)"
      onPointerDown={begin}
      onPointerUp={stop}
      onPointerCancel={stop}
      onKeyDown={onKeyDown}
      onKeyUp={onKeyUp}
      onBlur={onBlur}
      onContextMenu={(e) => e.preventDefault()}
    >
      <span className="pause__ring" style={{ background: `conic-gradient(var(--brand) ${deg}deg, rgba(29,36,51,.12) ${deg}deg)` }}>
        <span className="pause__ring-inner">⚙</span>
      </span>
      <span>선생님 설정 · 길게 누르기</span>
    </button>
  );
}
