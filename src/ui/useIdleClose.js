import { useEffect, useRef } from 'react';

const IDLE_MS = 5 * 60 * 1000;
// 지우기·복원 확인, 편집 화면처럼 하던 일이 열려 있으면 바로 닫지 않음. 그래도 끝없이 열어 두지는 않게 더 긴 한도
const BUSY_IDLE_MS = 30 * 60 * 1000;
const EVENTS = ['pointerdown', 'pointermove', 'keydown', 'touchstart', 'wheel'];

/**
 * 선생님 설정 자동 잠금: 열어 둔 채 5분 동안 누르기·키·터치가 없으면 조용히 닫음 (학생에게 보이는 말 없음).
 * 다시 들어가면 지금처럼 길게 누르기 → PIN을 거침. busy(ref) = 하던 일이 열려 있음
 */
export function useIdleClose(open, busy, onClose) {
  const live = useRef(onClose); live.current = onClose;
  useEffect(() => {
    if (!open) return undefined;
    let last = Date.now();
    const touch = () => { last = Date.now(); };
    const check = () => { if (Date.now() - last >= (busy.current ? BUSY_IDLE_MS : IDLE_MS)) live.current(); };
    for (const ev of EVENTS) document.addEventListener(ev, touch, { capture: true, passive: true });
    const t = setInterval(check, 10_000);
    document.addEventListener('visibilitychange', check); // 숨긴 탭에서 돌아왔을 때도 바로 확인
    return () => {
      for (const ev of EVENTS) document.removeEventListener(ev, touch, { capture: true });
      clearInterval(t);
      document.removeEventListener('visibilitychange', check);
    };
  }, [open, busy]);
}
