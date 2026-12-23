import { useEffect, useState } from 'react';

/** 화면이 꺼졌거나 다른 탭에 가려져 있나 (그동안 시계·해봇이 혼자 흐르지 않게) */
export function usePageHidden() {
  const read = () => typeof document !== 'undefined' && document.visibilityState === 'hidden';
  const [hidden, setHidden] = useState(read);
  useEffect(() => {
    const on = () => setHidden(read());
    document.addEventListener('visibilitychange', on);
    return () => document.removeEventListener('visibilitychange', on);
  }, []);
  return hidden;
}
