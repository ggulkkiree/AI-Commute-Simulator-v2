import StatusPill from './StatusPill.jsx';

export default function MissionBar({
  eyebrow = '오늘의 미션',
  title,
  description,
  studentName,
  targetTime,
  currentTime,
  className = '',
  compact = false,
  trailing,
}) {
  return (
    <header
      className={`mission-bar ui-panel flex min-w-0 items-center gap-[clamp(12px,1.5vw,26px)] ${
        compact ? 'px-[2%] py-[1%]' : 'px-[2.4%] py-[1.3%]'
      } ${className}`}
    >
      <div className="min-w-0 flex-1">
        <div className="flex flex-wrap items-center gap-2">
          <p className="mini-label">{eyebrow}</p>
          {studentName ? (
            <span className="rounded-full bg-sky-100 px-3 py-1 text-[clamp(11px,.8vw,15px)] font-black text-sky-800">
              {studentName}의 출근 연습
            </span>
          ) : null}
        </div>
        <h1 className="screen-title mt-[0.25em]">{title}</h1>
        {description ? <p className="screen-copy mt-[0.25em]">{description}</p> : null}
      </div>
      <div className="flex shrink-0 items-center gap-2">
        {targetTime ? <StatusPill label="출근 시간" value={targetTime} icon="office" /> : null}
        {currentTime ? <StatusPill label="현재 시각" value={currentTime} icon="clock" tone="blue" /> : null}
        {trailing}
      </div>
    </header>
  );
}
