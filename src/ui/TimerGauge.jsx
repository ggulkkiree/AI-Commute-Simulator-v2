import { progress } from '../engine/sceneTimer.js';
import './timerGauge.css';

// 부드러운 남은 시간 게이지 (숫자 카운트다운·경고음 없음, M3 검토)
// 제한 없음이면 그리지 않는다.
export default function TimerGauge({ timer, label = '버스가 기다리는 시간' }) {
  const p = progress(timer);
  if (p === null) return null;
  return (
    <div className="timer-gauge" role="progressbar" aria-label={label} aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round((1 - p) * 100)}>
      <span className="timer-gauge__fill" style={{ transform: `scaleX(${1 - p})` }} />
      {timer.paused || timer.holds > 0 ? <span className="timer-gauge__paused">멈춤</span> : null}
    </div>
  );
}
