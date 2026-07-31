import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import IllustrationIcon from './IllustrationIcon.jsx';
import SafeImage from './SafeImage.jsx';
import StudentVisual from './StudentVisual.jsx';

function SceneEffects({ sceneType }) {
  if (sceneType?.startsWith('sleep-')) {
    return (
      <>
        <div className="scene-sequence__sleep-breath" aria-hidden="true" />
        <div className="scene-sequence__sleep-z" aria-hidden="true">
          <span>Z</span><span>z</span><span>z</span>
        </div>
      </>
    );
  }

  if (sceneType === 'activity-shower') {
    return (
      <div className="scene-sequence__shower-effects" aria-hidden="true">
        <span /><span /><span /><span /><span />
        <div className="scene-sequence__steam scene-sequence__steam--one" />
        <div className="scene-sequence__steam scene-sequence__steam--two" />
      </div>
    );
  }

  if (sceneType === 'activity-brush') {
    return (
      <div className="scene-sequence__brush-effects" aria-hidden="true">
        <span /><span /><span /><span />
      </div>
    );
  }

  if (sceneType === 'activity-clothes') {
    return (
      <div className="scene-sequence__sparkles" aria-hidden="true">
        <span>✦</span><span>✦</span><span>✦</span>
      </div>
    );
  }

  return null;
}

export default function SceneSequence({
  frames,
  active,
  frameDuration = 1200,
  onComplete,
  allowSkip = true,
  student,
  className = '',
}) {
  const safeFrames = useMemo(() => frames ?? [], [frames]);
  const [index, setIndex] = useState(0);
  const completedRef = useRef(false);
  const complete = useCallback(() => {
    if (completedRef.current) return;
    completedRef.current = true;
    onComplete?.();
  }, [onComplete]);

  useEffect(() => {
    if (!active) {
      setIndex(0);
      completedRef.current = false;
      return undefined;
    }
    if (safeFrames.length === 0) {
      complete();
      return undefined;
    }
    const reduceMotion = window.matchMedia?.(
      '(prefers-reduced-motion: reduce)',
    ).matches;
    const delay = reduceMotion ? 180 : frameDuration;
    const timeout = window.setTimeout(() => {
      if (index >= safeFrames.length - 1) complete();
      else setIndex((value) => value + 1);
    }, delay);
    return () => window.clearTimeout(timeout);
  }, [active, complete, frameDuration, index, safeFrames]);

  if (!active || safeFrames.length === 0) return null;
  const frame = safeFrames[index];
  const sceneType = frame.sceneType ?? 'default';

  return (
    <div
      className={`scene-sequence scene-sequence--${sceneType} ${className}`}
      role="dialog"
      aria-modal="true"
      aria-label={frame.title}
    >
      {frame.image ? (
        <SafeImage
          src={frame.image}
          decorative
          className="absolute inset-0 h-full w-full object-cover"
          fallbackClassName="absolute inset-0 bg-gradient-to-br from-indigo-950 to-sky-700"
        />
      ) : (
        <div className={`absolute inset-0 ${frame.backgroundClass ?? 'bg-slate-950'}`} />
      )}
      {student && frame.studentVisual ? (
        <StudentVisual
          student={student}
          pose={frame.studentVisual.pose}
          outfit={frame.studentVisual.outfit}
          expression={frame.studentVisual.expression}
          className="scene-sequence__student"
          decorative
        />
      ) : null}
      <SceneEffects sceneType={sceneType} />
      <div className="scene-sequence__lighting" aria-hidden="true" />
      <div className="scene-sequence__shade" />
      <div className="scene-sequence__caption">
        <IllustrationIcon name={frame.icon ?? 'sparkles'} size="lg" decorative />
        <div>
          <strong>{frame.title}</strong>
          {frame.description ? <p>{frame.description}</p> : null}
        </div>
        {frame.timeLabel ? <span className="scene-sequence__time-label">{frame.timeLabel}</span> : null}
      </div>
      <div className="scene-sequence__progress" aria-hidden="true">
        {safeFrames.map((item, frameIndex) => (
          <span
            key={`${item.title}-${frameIndex}`}
            className={frameIndex <= index ? 'is-active' : ''}
          />
        ))}
      </div>
      {allowSkip ? (
        <button type="button" className="scene-sequence__skip" onClick={complete}>
          장면 건너뛰기
        </button>
      ) : null}
    </div>
  );
}
