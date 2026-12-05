import { useCallback, useEffect, useRef, useState } from 'react';
import { startTimer, advance, pauseTimer, resumeTimer, holdTimer, releaseTimer, ensureRemaining } from '../engine/sceneTimer.js';

// 장면 타이머 훅: requestAnimationFrame으로 흐르고,
// - paused(잠시 쉬기) 또는 화면이 숨으면 멈춤
// - hold()/release(): 되묻기·힌트·카드 보기 동안 멈춤
// - onDone: 시간이 다 되면 한 번 호출
export function useSceneTimer({ kind, timing, paused, onDone, runKey }) {
  const [timer, setTimer] = useState(() => startTimer(kind, timing));
  const doneRef = useRef(onDone);
  doneRef.current = onDone;
  const fired = useRef(false);

  // 새 구간(runKey 바뀜)이면 새 타이머
  useEffect(() => { setTimer(startTimer(kind, timing)); fired.current = false; }, [kind, timing, runKey]);

  // 잠시 쉬기 반영
  useEffect(() => { setTimer((t) => (paused ? pauseTimer(t) : t.paused ? resumeTimer(t) : t)); }, [paused]);

  // 화면이 숨으면 멈춤
  const [hidden, setHidden] = useState(typeof document !== 'undefined' && document.visibilityState === 'hidden');
  useEffect(() => {
    const on = () => setHidden(document.visibilityState === 'hidden');
    document.addEventListener('visibilitychange', on);
    return () => document.removeEventListener('visibilitychange', on);
  }, []);

  useEffect(() => {
    if (paused || hidden) return undefined;
    let raf = 0;
    let last = performance.now();
    const loop = (now) => {
      const dt = now - last;
      last = now;
      setTimer((t) => advance(t, dt));
      raf = requestAnimationFrame(loop);
    };
    raf = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(raf);
  }, [paused, hidden]);

  useEffect(() => {
    if (timer.done && !fired.current) { fired.current = true; doneRef.current?.(); }
  }, [timer.done]);

  const hold = useCallback(() => setTimer(holdTimer), []);
  const release = useCallback(() => setTimer((t) => releaseTimer(t)), []);
  const guaranteeAtLeast = useCallback((ms) => setTimer((t) => ensureRemaining(t, ms)), []);
  return { timer, hold, release, guaranteeAtLeast };
}
