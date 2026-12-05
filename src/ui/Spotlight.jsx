import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { holeRect, blockerRects, bubblePlacement } from './spotlightGeometry.js';
import './spotlight.css';

// 튜토리얼 스포트라이트 (M2 검토 반영 — M2에서는 원리 검증, 완성은 M7 튜토리얼)
// - 화면 전체를 0.6 정도로 어둡게, 지금 눌러야 할 곳만 밝게 (깜빡임 없음)
// - 대상 주변 4개 막이 터치를 막고, 대상 자리는 비워 두어 실제 버튼이 그대로 눌린다
// - 막을 누르면: 2초 쿨다운 후 onOutsidePress(부드러운 재안내)
// - 구석 일시정지 버튼은 z-index로 항상 위 → 막히지 않음 (hud.css)
// - 좌표는 무대(.stage) 기준, ResizeObserver·회전·스크롤 때 다시 계산
// target: CSS 선택자(무대 안) 또는 요소
const OUTSIDE_COOLDOWN = 2000;

export default function Spotlight({ target, message, onOutsidePress, dim = 0.6, padding = 12 }) {
  const ref = useRef(null);
  const [geo, setGeo] = useState(null);
  const lastOutside = useRef(-Infinity);
  const [nudge, setNudge] = useState(0);

  const measure = useCallback(() => {
    const host = ref.current?.closest('.stage');
    if (!host) return;
    const el = typeof target === 'string' ? host.querySelector(target) : target;
    if (!el) { setGeo(null); return; }
    const sr = host.getBoundingClientRect();
    const tr = el.getBoundingClientRect();
    const hole = holeRect(tr, sr, padding);
    setGeo({ hole, w: sr.width, h: sr.height, place: bubblePlacement(hole, sr.height) });
  }, [target, padding]);

  useLayoutEffect(() => { measure(); }, [measure]);
  useEffect(() => {
    const host = ref.current?.closest('.stage');
    const ro = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(measure) : null;
    if (host && ro) ro.observe(host);
    window.addEventListener('resize', measure);
    window.addEventListener('orientationchange', measure);
    const t = setInterval(measure, 500); // 대상이 늦게 나타나거나 움직이는 경우 대비
    return () => {
      ro?.disconnect();
      window.removeEventListener('resize', measure);
      window.removeEventListener('orientationchange', measure);
      clearInterval(t);
    };
  }, [measure]);

  const outside = (e) => {
    e.preventDefault();
    const now = performance.now();
    if (now - lastOutside.current < OUTSIDE_COOLDOWN) return;
    lastOutside.current = now;
    setNudge((n) => n + 1);
    onOutsidePress?.();
  };

  return (
    <div ref={ref} className="spotlight" aria-hidden={geo ? undefined : true}>
      {geo && (
        <>
          <svg className="spotlight__veil" width={geo.w} height={geo.h} aria-hidden="true">
            <defs>
              <mask id="spotlight-mask">
                <rect x="0" y="0" width={geo.w} height={geo.h} fill="white" />
                <rect x={geo.hole.left} y={geo.hole.top} width={geo.hole.width} height={geo.hole.height} rx="18" fill="black" />
              </mask>
            </defs>
            <rect x="0" y="0" width={geo.w} height={geo.h} fill={`rgba(10,14,22,${dim})`} mask="url(#spotlight-mask)" />
            <rect
              key={nudge}
              className={`spotlight__ring ${nudge ? 'spotlight__ring--nudge' : ''}`}
              x={geo.hole.left} y={geo.hole.top} width={geo.hole.width} height={geo.hole.height} rx="18"
              fill="none" stroke="#ffd36b" strokeWidth="4"
            />
          </svg>
          {blockerRects(geo.hole, geo.w, geo.h).map((b) => (
            <div key={b.key} className="spotlight__blocker" style={{ left: b.left, top: b.top, width: b.width, height: b.height }} onPointerDown={outside} />
          ))}
          {message && (
            <div
              className={`spotlight__bubble spotlight__bubble--${geo.place}`}
              style={{
                left: Math.min(Math.max(geo.hole.left + geo.hole.width / 2, geo.w * 0.2), geo.w * 0.8),
                top: geo.place === 'below' ? geo.hole.top + geo.hole.height + 16 : geo.hole.top - 16,
              }}
              role="status"
            >
              {message}
            </div>
          )}
        </>
      )}
    </div>
  );
}
