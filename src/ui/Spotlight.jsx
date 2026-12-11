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

const SUBTITLE_SHARE = 0.13; // 무대 아래 13%는 자막 자리 → 말풍선이 겹치지 않게

// blocking=false: 막 없이 어둡게+말풍선만(대상 밖도 조작 가능 — 끌기 단계 등, M6 검토)
// onHolePress: 밝힌 자리를 누르면 호출(누르는 버튼이 아닌 대상 — 표지판·전광판 — 을 '봤어요'로 넘길 때)
// actionLabel/onAction: 말풍선 안 버튼 ([다음]) — 보기만 하는 단계는 이 버튼으로 넘김 (M6 결과 검토: 표지판·전광판을 누르는 습관 방지)
// keep: 어둡게 덮지 않고 같이 보여 줄 곳(선택자 목록) — 누를 수는 없음. 예: 갈 곳을 밝힐 때 '나'도 보이게 (3자 검토 2026-12-10)
export default function Spotlight({ target, keep, message, onOutsidePress, onHolePress, blocking = true, dim = 0.6, paddingEm = 0.75, actionLabel, onAction }) {
  const ref = useRef(null);
  const bubbleRef = useRef(null);
  const [geo, setGeo] = useState(null);
  const lastOutside = useRef(-Infinity);
  const [nudge, setNudge] = useState(0);

  const findTarget = useCallback((host) => (typeof target === 'string' ? host.querySelector(target) : target), [target]);

  const measure = useCallback(() => {
    const host = ref.current?.closest('.stage');
    if (!host) return;
    const el = findTarget(host);
    if (!el) { setGeo((g) => (g === null ? g : null)); return; }
    const sr = host.getBoundingClientRect();
    const tr = el.getBoundingClientRect();
    // 여유도 글자 크기(em) 비례 → 화면 크기가 달라도 같은 비율 (BigButton 미끄러짐 허용과 단위 맞춤)
    const pad = (parseFloat(getComputedStyle(host).fontSize) || 16) * paddingEm;
    const hole = holeRect(tr, sr, pad);
    const extra = (keep ?? []).filter((sel) => sel !== target).map((sel) => host.querySelector(sel)).filter(Boolean)
      .map((k) => holeRect(k.getBoundingClientRect(), sr, pad * 0.5));
    const next = { hole, extra, w: sr.width, h: sr.height,
      place: bubblePlacement(hole, sr.height * (1 - SUBTITLE_SHARE), bubbleRef.current?.scrollHeight ?? 120) };
    const same = (a, b) => a.left === b.left && a.top === b.top && a.width === b.width && a.height === b.height;
    setGeo((g) => (g && g.w === next.w && g.h === next.h && g.place === next.place && same(g.hole, hole)
      && g.extra.length === extra.length && g.extra.every((r, i) => same(r, extra[i])) ? g : next));
  }, [findTarget, paddingEm, keep, target]);

  // 키보드·스위치 탐색: 대상·말풍선(다음 버튼)·구석 일시정지 말고는 포커스가 가지 않게
  // - 대상에서 Tab으로 벗어나면 말풍선 버튼으로, 그 밖에서 오면 대상으로 (둘 사이를 오감)
  // - 대상이 포커스를 못 받으면(표지판 그림 등) 안쪽 버튼 → 말풍선 버튼 순으로, 둘 다 없으면 그대로 둠(뺏지 않음)
  useEffect(() => {
    const host = ref.current?.closest('.stage');
    if (!host) return undefined;
    let redirecting = false;
    const FOCUSABLE = 'button, [href], input, select, textarea, [tabindex]:not([tabindex="-1"])';
    const tryFocus = (node) => {
      if (!node) return false;
      try { node.focus?.({ preventScroll: true }); } catch { return false; }
      return document.activeElement === node;
    };
    const onFocus = (e) => {
      if (redirecting) return;
      const t = e.target;
      const el = findTarget(host);
      if (!el || el.contains(t) || ref.current?.contains(t) || t.closest?.('.hud__pause') || t.closest?.('.pause, .gate, .settings, .modal')) return;
      const action = ref.current?.querySelector('.spotlight__action, .spotlight__hole');
      const from = e.relatedTarget;
      redirecting = true;
      try {
        if (action && from && el.contains(from) && tryFocus(action)) return;
        if (tryFocus(el)) return;
        if (tryFocus(el.querySelector?.(FOCUSABLE))) return;
        tryFocus(action);
      } finally {
        redirecting = false;
      }
    };
    host.addEventListener('focusin', onFocus);
    return () => host.removeEventListener('focusin', onFocus);
  }, [findTarget]);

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

  const bubbleX = geo ? Math.min(Math.max(geo.hole.left + geo.hole.width / 2, geo.w * 0.2), geo.w * 0.8) : 0;

  return (
    <div ref={ref} className="spotlight" aria-hidden={geo ? undefined : true}>
      {/* 대상을 찾기 전에도 화면 전체를 막아 엉뚱한 곳이 눌리지 않게 */}
      {!geo && blocking && <div className="spotlight__blocker" style={{ inset: 0 }} onPointerDown={(e) => e.preventDefault()} />}
      {geo && (
        <>
          <svg className="spotlight__veil" width={geo.w} height={geo.h} aria-hidden="true" style={blocking ? undefined : { pointerEvents: 'none' }}>
            <defs>
              <mask id="spotlight-mask">
                <rect x="0" y="0" width={geo.w} height={geo.h} fill="white" />
                <rect x={geo.hole.left} y={geo.hole.top} width={geo.hole.width} height={geo.hole.height} rx="18" fill="black" />
                {geo.extra.map((r, i) => <rect key={i} x={r.left} y={r.top} width={r.width} height={r.height} rx="18" fill="black" />)}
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
          {blocking && blockerRects(geo.hole, geo.w, geo.h).map((b) => (
            <div key={b.key} className="spotlight__blocker" style={{ left: b.left, top: b.top, width: b.width, height: b.height }} onPointerDown={outside} />
          ))}
          {onHolePress && (
            <div className="spotlight__blocker spotlight__hole" style={{ left: geo.hole.left, top: geo.hole.top, width: geo.hole.width, height: geo.hole.height, background: 'transparent' }}
              onPointerDown={(e) => { e.preventDefault(); onHolePress(); }}
              tabIndex={0}
              onKeyDown={(e) => {
                if (e.key !== 'Enter' && e.key !== ' ' && e.key !== 'Spacebar') return;
                e.preventDefault();
                if (!e.repeat) onHolePress();
              }}
              role="button" aria-label={message ? `${message} 확인` : '확인'} />
          )}
          {message && (
            <div
              ref={bubbleRef}
              className={`spotlight__bubble spotlight__bubble--${geo.place}`}
              style={{
                left: bubbleX,
                maxWidth: `min(34em, ${Math.min(bubbleX, geo.w - bubbleX) * 2 - 16}px)`,
                maxHeight: Math.max(0, geo.place === 'below'
                  ? geo.h * (1 - SUBTITLE_SHARE) - geo.hole.top - geo.hole.height - 20
                  : geo.hole.top - 20),
                top: geo.place === 'below' ? geo.hole.top + geo.hole.height + 16 : geo.hole.top - 16,
              }}
              role="status"
            >
              <span className="spotlight__message">{message}</span>
              {actionLabel && (
                <button type="button" className="spotlight__action" onClick={onAction}>{actionLabel}</button>
              )}
            </div>
          )}
        </>
      )}
    </div>
  );
}
