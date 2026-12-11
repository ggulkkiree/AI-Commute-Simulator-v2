import { useEffect, useState } from 'react';
import { useAppState } from '../storage/useAppState.jsx';

export function useReducedMotion() {
  const { active } = useAppState();
  const [media] = useState(() => typeof window !== 'undefined'
    ? window.matchMedia?.('(prefers-reduced-motion: reduce)') : null);
  const [osReduced, setOsReduced] = useState(() => media?.matches ?? false);

  useEffect(() => {
    if (!media) return;
    const update = () => setOsReduced(media.matches);
    media.addEventListener('change', update);
    update();
    return () => media.removeEventListener('change', update);
  }, [media]);

  // Same student setting that App passes to Stage's stage--reduce-motion class.
  return Boolean(active?.sensory.reduceMotion || osReduced);
}
