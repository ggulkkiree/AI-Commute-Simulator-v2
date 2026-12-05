import { useEffect, useRef, useState } from 'react';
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

  const stop = () => {
    cancelAnimationFrame(timer.current);
    timer.current = null;
    setProgress(0);
  };
  const tick = () => {
    const p = Math.min(1, (performance.now() - start.current) / HOLD_MS);
    setProgress(p);
    if (p >= 1) {
      stop();
      onHold?.();
      return;
    }
    timer.current = requestAnimationFrame(tick);
  };
  const begin = (e) => {
    if (e.isPrimary === false) return;
    try { e.currentTarget.setPointerCapture?.(e.pointerId); } catch { /* 무시 */ }
    start.current = performance.now();
    timer.current = requestAnimationFrame(tick);
  };
  useEffect(() => () => cancelAnimationFrame(timer.current), []);

  const deg = Math.round(progress * 360);
  return (
    <button
      type="button"
      className="pause__hold"
      aria-label="선생님 설정 (1.5초 길게 누르기)"
      onPointerDown={begin}
      onPointerUp={stop}
      onPointerCancel={stop}
      onContextMenu={(e) => e.preventDefault()}
    >
      <span className="pause__ring" style={{ background: `conic-gradient(var(--brand) ${deg}deg, rgba(29,36,51,.12) ${deg}deg)` }}>
        <span className="pause__ring-inner">⚙</span>
      </span>
      <span>선생님 설정 · 길게 누르기</span>
    </button>
  );
}
