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

export default function Modal({ open, label, children, closeLabel = '확인했어요', onClose, width = '44%' }) {
  const ref = useRef(null);
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;

  useEffect(() => {
    if (!open) return undefined;
    const before = document.activeElement;
    const btn = ref.current?.querySelector('button');
    if (btn) btn.focus?.(); else ref.current?.focus?.({ preventScroll: true }); // 버튼이 없으면 카드에 초점 → 키 처리가 모달 안에서
    return () => {
      // 돌아갈 곳이 아직 화면에 있을 때만 (장면이 바뀌어 사라졌으면 그대로)
      if (before && before !== document.body && before.isConnected && typeof before.focus === 'function') {
        try { before.focus({ preventScroll: true }); } catch { /* 무시 */ }
      }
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
          <BigButton className="modal__close" ariaLabel={closeLabel} onPress={close}>
            {closeLabel}
          </BigButton>
        )}
      </div>
    </div>
  );
}
