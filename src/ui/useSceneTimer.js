import { useCallback, useEffect, useRef, useState } from 'react';
import { usePageHidden } from './usePageHidden.js';
import { MAX_DT, startTimer, advance, pauseTimer, resumeTimer, holdTimer, releaseTimer, ensureRemaining } from '../engine/sceneTimer.js';

// 장면 타이머 훅: requestAnimationFrame으로 흐르고,
// - paused(잠시 쉬기) 또는 화면이 숨으면 멈춤
// - hold()/release(): 되묻기·힌트·카드 보기 동안 멈춤
// - onDone: 시간이 다 되면 한 번 호출
const TICK = 80; // 화면에 알리는 간격(ms). 남은 시간 막대는 CSS가 부드럽게 이음 → 장면 전체를 1초에 60번 다시 그리지 않음

export function useSceneTimer({ kind, timing, paused, onDone, runKey }) {
  const [timer, setTimer] = useState(() => startTimer(kind, timing));
  const doneRef = useRef(onDone);
  doneRef.current = onDone;
  const fired = useRef(false);

  // 새 구간(runKey 바뀜)이면 새 타이머. 그리기 전에 바로 바꿈: 앞 구간의 '0초 남음'이 한 번이라도 새 구간에 보이면
  // 버스 창밖에 다음 정류장이 번쩍 나타났다 사라짐 (안티그래비티 검사 2026-12-24)
  const key = `${kind}|${timing}|${runKey}`;
  const [forKey, setForKey] = useState(key);
  if (forKey !== key) { setForKey(key); setTimer(paused ? pauseTimer(startTimer(kind, timing)) : startTimer(kind, timing)); }

  // 잠시 쉬기 반영
  useEffect(() => { setTimer((t) => (paused ? pauseTimer(t) : t.paused ? resumeTimer(t) : t)); }, [paused]);

  // 화면이 숨으면 멈춤
  const hidden = usePageHidden();

  useEffect(() => {
    if (paused || hidden) return undefined;
    let raf = 0;
    let last = performance.now();
    let gone = 0;
    const loop = (now) => {
      gone += Math.min(MAX_DT, Math.max(0, now - last));
      last = now;
      if (gone >= TICK) {
        const ms = gone;
        gone = 0;
        setTimer((t) => { let next = t; for (let rest = ms; rest > 0; rest -= MAX_DT) next = advance(next, rest); return next; });
      }
      raf = requestAnimationFrame(loop);
    };
    raf = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(raf);
  }, [paused, hidden]);

  useEffect(() => { // 쉬기·되묻기와 꼭 겹쳤으면 알리지 않음 (돌아오면 조금 더 줌: resumeTimer)
    if (!timer.done) { fired.current = false; return; }
    if (paused || timer.paused || fired.current) return;
    fired.current = true;
    doneRef.current?.();
  }, [timer.done, timer.paused, paused]);

  const hold = useCallback(() => setTimer(holdTimer), []);
  const release = useCallback(() => setTimer((t) => releaseTimer(t)), []);
  const guaranteeAtLeast = useCallback((ms) => setTimer((t) => ensureRemaining(t, ms)), []);
  return { timer, hold, release, guaranteeAtLeast };
}
