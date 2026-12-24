import { useEffect, useRef } from 'react';
import BigButton from './BigButton.jsx';
import { guardInput } from './inputGuard.js';
import './modal.css';

// 모달 (내 출근 카드, 설정 등)
// - 열릴 때 첫 버튼에 초점(보조기기), 닫힐 때 전환 가드
// - 바깥을 눌러도 닫히지 않음 (실수로 닫히는 것 방지). 닫기 버튼으로만 닫는다
// - 키보드·스위치: Tab/Shift+Tab은 모달 안에서만 돎. Escape는 닫기 버튼이 있을 때만(꼭 봐야 하는 모달은 닫히지 않음)
// - 닫히면 열기 전에 초점이 있던 곳으로 돌려 줌
const FOCUSABLE = 'button:not([disabled]), [href], input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';

/** 모달이 닫힌 뒤 돌아갈 곳이 없을 때: 다른 곳이 이미 초점을 가져갔으면 그대로, 아니면 무대 안 첫 버튼 → 무대 */
export function focusStageFallback(closedCard) {
  if (typeof document === 'undefined') return;
  const now = document.activeElement;
  if (now && now !== document.body && now.isConnected && !closedCard?.contains(now)) return;
  const stage = document.querySelector('.stage');
  if (!stage) return;
  const first = [...stage.querySelectorAll(FOCUSABLE)].find((n) => !closedCard?.contains(n) && n.getClientRects().length > 0);
  try {
    if (first) { first.focus({ preventScroll: true }); return; }
    if (!stage.hasAttribute('tabindex')) stage.setAttribute('tabindex', '-1');
    stage.focus({ preventScroll: true });
  } catch { /* 무시 */ }
}

export default function Modal({ open, label, children, closeLabel = '확인했어요', onClose, reveal = false, width = '44%' }) {
  const ref = useRef(null);
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;

  useEffect(() => {
    if (!open) return undefined;
    const before = document.activeElement;
    const btn = ref.current?.querySelector('button');
    if (btn) btn.focus?.(); else ref.current?.focus?.({ preventScroll: true }); // 버튼이 없으면 카드에 초점 → 키 처리가 모달 안에서
    const card = ref.current;
    return () => {
      // 돌아갈 곳이 아직 화면에 있으면 그곳으로
      if (before && before !== document.body && before.isConnected && typeof before.focus === 'function') {
        try { before.focus({ preventScroll: true }); return; } catch { /* 아래로 */ }
      }
      // 사라졌으면(장면이 바뀜 등) 초점이 <body>로 떨어져 키보드 사용자가 길을 잃지 않게: 무대 안 첫 버튼, 없으면 무대
      focusStageFallback(card);
    };
  }, [open]);

  const close = () => { guardInput(400); onCloseRef.current?.(); };

  const onKeyDown = (e) => {
    if (e.key === 'Escape' || e.key === 'Esc') {
      if (!onCloseRef.current) return;
      e.preventDefault();
      e.stopPropagation();
      close();
      return;
    }
    if (e.key !== 'Tab') return;
    const card = ref.current;
    if (!card) return;
    const items = [...card.querySelectorAll(FOCUSABLE)].filter((n) => n.getClientRects().length > 0);
    if (items.length === 0) { e.preventDefault(); return; }
    const first = items[0];
    const last = items[items.length - 1];
    const active = document.activeElement;
    if (e.shiftKey && (active === first || !card.contains(active))) { e.preventDefault(); last.focus(); }
    else if (!e.shiftKey && (active === last || !card.contains(active))) { e.preventDefault(); first.focus(); }
  };

  if (!open) return null;
  return (
    <div className="modal" role="dialog" aria-modal="true" aria-label={label} onKeyDown={onKeyDown}>
      <div ref={ref} className="modal__card" style={{ width, outline: 'none' }} tabIndex={-1}>
        {children}
        {onClose && (
          <BigButton className="modal__close" ariaLabel={closeLabel} reveal={reveal} onPress={close}>
            {closeLabel}
          </BigButton>
        )}
      </div>
    </div>
  );
}
