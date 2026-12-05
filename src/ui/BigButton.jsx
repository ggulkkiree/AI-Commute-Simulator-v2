import { useEffect, useMemo, useRef, useState } from 'react';
import { createPressGate } from './inputGuard.js';
import './bigbutton.css';

// 큰 터치 버튼 (M2 계획·검토 반영, M2 결과 검토로 보강)
// - size: 'main'(학생 주 행동, 기준 무대 ≈104px) | 'sub'(보조, ≈76px)
// - variant: 'primary' | 'ghost' | 'danger'(교사 화면 전용)
// - ariaLabel 필수 (없으면 개발 중 경고)
// - 연타 방지(debounceMs, 기본 700ms) + 화면 전환 직후 전역 입력 가드
// - Pointer Events: isPrimary만, 마우스는 왼쪽 버튼만, setPointerCapture
// - 누른 채 1.5em까지 미끄러져도 눌림 인정. 그 밖으로 나가면 눌림 모양이 바로 풀림(뗄 때 아무 일 없음을 미리 보여 줌)
// - 보조기기(VoiceOver·TalkBack·스위치)는 pointer 없이 click만 보낼 수 있음 → click 폴백 (포인터로 이미 처리한 click은 무시)
// - 키보드: Enter/Space, 꾹 눌러 반복은 무시
// - pressOn="click": iOS 오디오 잠금 해제처럼 'click' 제스처가 꼭 필요한 버튼 (시작하기)
export default function BigButton({
  children, onPress, ariaLabel, variant = 'primary', size = 'main', disabled = false,
  reveal = false, debounceMs = 700, className = '', icon = null, pressOn = 'pointer', ...rest
}) {
  if (!ariaLabel && import.meta.env?.DEV) {
    // eslint-disable-next-line no-console
    console.warn('BigButton: ariaLabel이 없어요', children);
  }
  const accept = useMemo(() => createPressGate(debounceMs), [debounceMs]);
  const [pressed, setPressed] = useState(false);
  const active = useRef(null);
  const handledByPointer = useRef(false);

  useEffect(() => { if (disabled) { active.current = null; setPressed(false); } }, [disabled]);

  const within = (el, x, y) => {
    const r = el.getBoundingClientRect();
    const slop = parseFloat(getComputedStyle(el).fontSize) * 1.5 || 24;
    return x >= r.left - slop && x <= r.right + slop && y >= r.top - slop && y <= r.bottom + slop;
  };
  const fire = (e) => { if (!disabled && accept()) onPress?.(e); };

  const down = (e) => {
    if (disabled || e.isPrimary === false) return;
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    try { e.currentTarget.setPointerCapture?.(e.pointerId); } catch { /* 일부 기기·보조기기에서 실패해도 눌림은 처리 */ }
    active.current = { id: e.pointerId, inside: true };
    setPressed(true);
  };
  const move = (e) => {
    const a = active.current;
    if (!a || a.id !== e.pointerId) return;
    const inside = within(e.currentTarget, e.clientX, e.clientY);
    if (inside !== a.inside) { a.inside = inside; setPressed(inside); }
  };
  const up = (e) => {
    const a = active.current;
    if (!a || a.id !== e.pointerId) return;
    active.current = null;
    setPressed(false);
    if (pressOn === 'click') return; // click 이벤트에서 처리
    handledByPointer.current = true;
    setTimeout(() => { handledByPointer.current = false; }, 500);
    if (within(e.currentTarget, e.clientX, e.clientY)) fire(e);
  };
  const cancel = () => { active.current = null; setPressed(false); };
  const click = (e) => {
    if (handledByPointer.current) { handledByPointer.current = false; return; }
    fire(e); // 보조기기 click 또는 pressOn="click"
  };
  const key = (e) => {
    if (e.key !== 'Enter' && e.key !== ' ') return;
    e.preventDefault(); // Space 스크롤·기본 click 막기 (거절돼도)
    if (e.repeat) return;
    handledByPointer.current = true; // 뒤따르는 기본 click 중복 방지
    setTimeout(() => { handledByPointer.current = false; }, 500);
    fire(e);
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
      onPointerMove={move}
      onPointerUp={up}
      onPointerCancel={cancel}
      onLostPointerCapture={cancel}
      onClick={click}
      onKeyDown={key}
      onContextMenu={(e) => e.preventDefault()}
      {...rest}
    >
      {icon && <span className="big-btn__icon" aria-hidden="true">{icon}</span>}
      <span className="big-btn__label">{children}</span>
    </button>
  );
}
