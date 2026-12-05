import IllustrationIcon from './IllustrationIcon.jsx';
import { formatMinutesAsTime, parseTimeToMinutes } from '../utils/time.js';

function safeMinutes(value) {
  if (typeof value === 'number' && Number.isFinite(value)) return value;
  return parseTimeToMinutes(value);
}

export default function GameTimeHUD({
  currentTime,
  targetTime,
  timeDelta = 0,
  compact = false,
  className = '',
}) {
  const current = safeMinutes(currentTime);
  const target = safeMinutes(targetTime);
  const remaining = Math.max(0, target - current);

  return (
    <div
      className={`game-time-hud ${compact ? 'game-time-hud--compact' : ''} ${className}`}
      aria-label={`현재 시각 ${formatMinutesAsTime(current)}, 출근 시간 ${formatMinutesAsTime(target)}, 남은 시간 ${remaining}분`}
    >
      <div className="game-time-hud__item">
        <IllustrationIcon name="clock" size="sm" decorative />
        <span>현재 시각</span>
        <strong>{formatMinutesAsTime(current)}</strong>
      </div>
      <div className="game-time-hud__item">
        <IllustrationIcon name="office" size="sm" decorative />
        <span>출근 시간</span>
        <strong>{formatMinutesAsTime(target)}</strong>
      </div>
      <div className="game-time-hud__item game-time-hud__item--remaining">
        <span>남은 시간</span>
        <strong>{remaining}분</strong>
      </div>
      {timeDelta > 0 ? (
        <span className="game-time-hud__delta" role="status">
          +{timeDelta}분
        </span>
      ) : null}
    </div>
  );
}
