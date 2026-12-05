import { useMemo, useRef, useState } from 'react';
import { createPressGate } from './inputGuard.js';
import './bigbutton.css';

// 큰 터치 버튼 (M2 계획·검토 반영)
// - size: 'main'(학생 주 행동, 기준 무대 ≈104px) | 'sub'(보조, ≈76px)
// - variant: 'primary' | 'ghost' | 'danger'(교사 화면 전용)
// - ariaLabel 필수 (없으면 개발 중 경고)
// - 연타 방지(debounceMs, 기본 700ms) + 화면 전환 직후 전역 입력 가드
// - Pointer Events + isPrimary(멀티터치·손바닥 무시) + setPointerCapture
// - 누른 채 조금 미끄러져도(slop) 눌림 인정: 버튼 밖으로 1.5em 이상 벗어날 때만 취소
// - reveal: 정답 위치 강조(가나다 '직접 안내')
export default function BigButton({
  children, onPress, ariaLabel, variant = 'primary', size = 'main', disabled = false,
  reveal = false, debounceMs = 700, className = '', icon = null, ...rest
}) {
  if (!ariaLabel && import.meta.env?.DEV) {
    // eslint-disable-next-line no-console
    console.warn('BigButton: ariaLabel이 없어요', children);
  }
  const accept = useMemo(() => createPressGate(debounceMs), [debounceMs]);
  const [pressed, setPressed] = useState(false);
  const active = useRef(null);

  const down = (e) => {
    if (disabled || e.isPrimary === false) return;
    try { e.currentTarget.setPointerCapture?.(e.pointerId); } catch { /* 일부 기기·보조기기에서 실패해도 눌림은 처리 */ }
    active.current = { id: e.pointerId };
    setPressed(true);
  };
  const up = (e) => {
    if (!active.current || active.current.id !== e.pointerId) return;
    active.current = null;
    setPressed(false);
    const r = e.currentTarget.getBoundingClientRect();
    const slop = parseFloat(getComputedStyle(e.currentTarget).fontSize) * 1.5 || 24;
    const inside = e.clientX >= r.left - slop && e.clientX <= r.right + slop && e.clientY >= r.top - slop && e.clientY <= r.bottom + slop;
    if (inside && accept()) onPress?.(e);
  };
  const cancel = () => { active.current = null; setPressed(false); };
  // 키보드·스위치 접근(보조기기): Enter/Space
  const key = (e) => {
    if (disabled) return;
    if ((e.key === 'Enter' || e.key === ' ') && accept()) { e.preventDefault(); onPress?.(e); }
  };

  const cls = [
    'big-btn', `big-btn--${variant}`, `big-btn--${size}`,
    pressed && 'big-btn--pressed', reveal && 'big-btn--reveal', className,
  ].filter(Boolean).join(' ');

  return (
    <button
      type="button"
      className={cls}
      aria-label={ariaLabel}
      aria-disabled={disabled || undefined}
      disabled={disabled}
      onPointerDown={down}
      onPointerUp={up}
      onPointerCancel={cancel}
      onKeyDown={key}
      onContextMenu={(e) => e.preventDefault()}
      {...rest}
    >
      {icon && <span className="big-btn__icon" aria-hidden="true">{icon}</span>}
      <span className="big-btn__label">{children}</span>
    </button>
  );
}
