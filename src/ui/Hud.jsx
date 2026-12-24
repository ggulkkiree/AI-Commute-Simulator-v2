import { formatClock } from '../engine/clock.js';
import './hud.css';

// 상단 바 (M2 검토 반영)
// - 학생용 상시 버튼은 3개만: 다시 듣기 · 힌트 · 내 카드
// - 일시정지 + 선생님 메뉴는 구석의 저대비 버튼 하나 (onPause → 잠시 쉬기 화면)
// - 시계: timing === 'unlimited'이면 강조를 낮춤. 시간 제한이 있으면 차분한 진행 막대 표시
export default function Hud({
  clock = null,            // 지금 시각 (분)
  targetTime = null,       // 출근 시각 (분)
  startTime = null,        // 이번 판 시작 시각 (분) → 진행 막대 계산
  timing = 'normal',       // 'normal' | 'slow' | 'unlimited'
  arrived = false,         // 이미 회사에 닿음 → 막대 색으로 재촉하지 않음
  onRepeat, onHint, onCard, onPause,
  hintEnabled = true,
  speaking = false,
}) {
  const showProgress = timing !== 'unlimited' && clock !== null && targetTime !== null && startTime !== null && targetTime > startTime;
  const progress = showProgress ? Math.min(1, Math.max(0, (clock - startTime) / (targetTime - startTime))) : 0;

  // 막대 색: 파랑(넉넉) → 출근 10분 전부터 주황 → 지나면 빨강. 숫자를 못 읽어도 보이게 (깜빡이지 않음)
  const rush = !showProgress || arrived ? '' : clock > targetTime ? 'is-late' : targetTime - clock <= 10 ? 'is-near' : '';

  return (
    <header className="hud">
      {clock !== null && (
        <div className={`hud__clock ${timing === 'unlimited' ? 'hud__clock--quiet' : ''} ${rush}`} aria-live="polite">
          <span className="hud__clock-label">지금</span>
          <b className="hud__clock-time">{formatClock(clock)}</b>
          {targetTime !== null && (
            <span className="hud__clock-target">
              출근 <b>{formatClock(targetTime)}</b>
            </span>
          )}
          {showProgress && (
            <span className="hud__progress" aria-hidden="true">
              <span className="hud__progress-fill" style={{ width: `${progress * 100}%` }} />
            </span>
          )}
        </div>
      )}

      <div className="hud__spacer" />

      <div className="hud__actions">
        <button type="button" className={`hud__btn ${speaking ? 'hud__btn--speaking' : ''}`} aria-label="안내 다시 듣기" onClick={onRepeat} data-spot="hud-repeat">
          <SpeakerIcon />
          <span>다시 듣기</span>
        </button>
        <button type="button" className="hud__btn" aria-label="힌트 보기" onClick={onHint} disabled={!hintEnabled} data-spot="hud-hint">
          <BulbIcon />
          <span>힌트</span>
        </button>
        <button type="button" className="hud__btn" aria-label="내 출근 카드 보기" onClick={onCard} data-spot="hud-card">
          <CardIcon />
          <span>내 카드</span>
        </button>
      </div>

      <button type="button" className="hud__pause" aria-label="잠시 쉬기 (선생님 메뉴)" onClick={onPause}>
        <span aria-hidden="true">❙❙</span>
      </button>
    </header>
  );
}

function SpeakerIcon() {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
      <path d="M11 5 6 9H3v6h3l5 4V5z" />
      <path d="M15.5 8.5a5 5 0 0 1 0 7M18.5 5.5a9 9 0 0 1 0 13" />
    </svg>
  );
}
function BulbIcon() {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
      <path d="M9 18h6M10 21h4" />
      <path d="M12 3a6 6 0 0 0-3.5 10.9c.6.5 1 1.2 1 2.1h5c0-.9.4-1.6 1-2.1A6 6 0 0 0 12 3z" />
    </svg>
  );
}
function CardIcon() {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
      <rect x="3" y="5" width="18" height="14" rx="2" />
      <path d="M7 10h6M7 14h10" />
    </svg>
  );
}
