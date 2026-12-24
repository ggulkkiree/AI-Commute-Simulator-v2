import { useEffect, useRef } from 'react';
import { markOf, wayOf } from '../../engine/busView.js';

// 문 밖의 3D 풍경을 무대 크기 그대로 그리는 자리 (street3d/outside.js). 앞의 그림(현관·버스 안)이 문 모양으로 뚫려 있어 그 틈으로 보임
// - kind 'home' 현관문 밖 / 'stop' 버스 뒷문 밖(stopId의 건물). 3D를 못 쓰면 onFlat() → 부르는 쪽이 예전 그림
const loadTools = (() => { let p = null; return () => { p ??= import('./outside.js').catch((e) => { p = null; throw e; }); return p; }; })();

export default function OutsideStage({ kind, stopId = '', sky = null, open = false, still = false, onWalk, onFlat, className = '' }) {
  const ref = useRef(null); const view = useRef(null);
  const live = useRef(null); live.current = { open, still, onWalk, onFlat };
  useEffect(() => {
    let dead = false; const el = ref.current;
    const calm = Boolean(el.closest('.stage--reduce-motion')) || matchMedia('(prefers-reduced-motion: reduce)').matches;
    loadTools().then(async (t) => {
      const v = await t.makeOutside(el, { kind, mark: markOf(stopId), around: wayOf(stopId), rain: sky === 'rain', calm, onWalk: (w) => live.current.onWalk?.(w, t.DOOR_D) });
      if (dead) { v.dispose(); return; }
      view.current = v; v.set({ open: live.current.open, still: live.current.still }); el.classList.add('is-ready');
    }).catch(() => { if (!dead) live.current.onFlat?.(); });
    return () => { dead = true; view.current?.dispose(); view.current = null; };
  }, [kind, stopId]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { view.current?.set({ open, still }); }, [open, still]);
  return <canvas ref={ref} className={`outside ${className}`} aria-hidden="true" />;
}
