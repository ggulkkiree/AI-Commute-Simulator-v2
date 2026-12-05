import { useEffect, useRef } from 'react';
import BigButton from './BigButton.jsx';
import { guardInput } from './inputGuard.js';
import './modal.css';

// 모달 (내 출근 카드, 설정 등)
// - 열릴 때 첫 버튼에 초점(보조기기), 닫힐 때 전환 가드
// - 바깥을 눌러도 닫히지 않음 (실수로 닫히는 것 방지). 닫기 버튼으로만 닫는다
export default function Modal({ open, label, children, closeLabel = '확인했어요', onClose, width = '44%' }) {
  const ref = useRef(null);
  useEffect(() => {
    if (open) ref.current?.querySelector('button')?.focus?.();
  }, [open]);
  if (!open) return null;
  return (
    <div className="modal" role="dialog" aria-modal="true" aria-label={label}>
      <div ref={ref} className="modal__card" style={{ width }}>
        {children}
        {onClose && (
          <BigButton className="modal__close" ariaLabel={closeLabel} onPress={() => { guardInput(400); onClose(); }}>
            {closeLabel}
          </BigButton>
        )}
      </div>
    </div>
  );
}
