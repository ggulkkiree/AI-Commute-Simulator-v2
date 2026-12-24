import { useEffect, useRef, useState } from 'react';
import { isInputGuarded } from './inputGuard.js';
import { sfx } from './sfx.js';
import './cardTap.css';

// 교통카드 찍기 (2026-12-24: 글 안내 대신 카드 하나만 — 누르면 단말기로 날아가고, 끌어서 대도 됨)
// - mode: 'board'(앞문·타는 곳: 삑 소리 + "감사합니다") | 'alight'(뒷문·내리는 곳: 삑 소리 + "하차입니다")
// - 끌었을 때는 카드와 단말기가 '겹치면' 찍힘 (손가락 위치가 아니라 카드 자리 + 여유). 빗나가면 카드가 제자리로
// - onBeep(문장)·onMiss(문장): 소리·자막은 부르는 쪽에서 / onDone(): 찍힌 뒤 0.9초 뒤
// - onBusy(): 카드를 만지고 있음 (해봇의 도움 시계를 다시 셈 — 천천히 끄는 동안 끼어들지 않게)
// - deny: 찍었지만 안 됨(잔액 부족) → 초록 ✓ 대신 빨간 ✕
// - spot: 해봇이 가리킬 자리(data-spot) = 카드 / glow: 힌트를 누르면 카드가 반짝
export const CARD_TEXT = {
  board: { where: '앞문 · 타는 곳', ok: '승차 완료', beep: '감사합니다.' },
  alight: { where: '뒷문 · 내리는 곳', ok: '하차 완료', beep: '하차입니다.' },
};
const FLY_MS = 430;
const TAP_SLOP = 10; // 이만큼도 안 움직였으면 끌기가 아니라 누르기

const overlaps = (a, b, slop = 16) => a.left < b.right + slop && a.right > b.left - slop && a.top < b.bottom + slop && a.bottom > b.top - slop;

export default function CardTap({ mode = 'board', spot, disabled = false, glow = false, deny = false, onBeep, onDone, onMiss, onBusy }) {
  const text = CARD_TEXT[mode];
  const [done, setDone] = useState(false);
  const [drag, setDrag] = useState(null); // { dx, dy, fly }
  const start = useRef(null);
  const terminalRef = useRef(null);
  const cardRef = useRef(null);
  const live = useRef({}); live.current = { onDone };
  const upAt = useRef(-Infinity); // 손을 뗀 시각: 바로 뒤에 오는 click은 같은 누름
  const busyAt = useRef(-Infinity);
  const busy = () => { if (performance.now() - busyAt.current > 900) { busyAt.current = performance.now(); onBusy?.(); } };

  const succeed = () => {
    setDone(true); sfx.play(deny ? 'cardNo' : 'card');
    onBeep?.(text.beep);
  };
  // 날아가는 중·찍힌 뒤: 잠시 쉬기 중에는 그 자리에서 기다림
  const flying = Boolean(drag?.fly);
  useEffect(() => {
    if (disabled || done || !flying) return undefined;
    const t = setTimeout(succeed, FLY_MS);
    return () => clearTimeout(t);
  }, [flying, done, disabled]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    if (disabled || !done) return undefined;
    const t = setTimeout(() => live.current.onDone?.(), 900);
    return () => clearTimeout(t);
  }, [done, disabled]);
  useEffect(() => { if (disabled && start.current) { start.current = null; setDrag(null); } }, [disabled]); // 끄는 중에 쉬기를 누르면 카드는 제자리로
  const fly = () => { // 카드가 단말기로 날아가 찍힘
    if (done || disabled || drag?.fly || isInputGuarded()) return;
    const t = terminalRef.current?.getBoundingClientRect();
    const c = cardRef.current?.getBoundingClientRect();
    busy();
    if (!t || !c) { succeed(); return; }
    setDrag({ dx: t.left + t.width / 2 - c.left - c.width / 2, dy: t.top + t.height * .62 - c.top - c.height / 2, fly: true });
  };
  const down = (e) => {
    if (done || disabled || drag?.fly || e.isPrimary === false) return;
    try { e.currentTarget.setPointerCapture?.(e.pointerId); } catch { /* 무시 */ }
    busy();
    start.current = { x: e.clientX, y: e.clientY, id: e.pointerId, far: 0 };
  };
  const move = (e) => {
    const s = start.current;
    if (!s || s.id !== e.pointerId) return;
    const dx = e.clientX - s.x; const dy = e.clientY - s.y;
    busy();
    s.far = Math.max(s.far, Math.hypot(dx, dy));
    if (s.far > TAP_SLOP) setDrag({ dx, dy });
  };
  const up = (e) => {
    const s = start.current;
    if (!s || s.id !== e.pointerId) return;
    start.current = null; upAt.current = performance.now();
    if (s.far <= TAP_SLOP) { setDrag(null); fly(); return; }
    const t = terminalRef.current?.getBoundingClientRect();
    const c = cardRef.current?.getBoundingClientRect(); // 끌린 위치 그대로 (transform 반영)
    if (t && c && overlaps(c, t)) { succeed(); return; }
    setDrag(null);
    onMiss?.('카드를 단말기에 대요.');
  };

  return (
    <div className={`card-tap card-tap--${mode} ${done ? 'is-done' : ''}`} role="group" aria-label={`교통카드 찍기 (${text.where})`}>
      <div ref={terminalRef} className={`card-tap__terminal ${done ? (deny ? 'is-deny' : 'is-ok') : ''} ${drag ? 'is-target' : ''}`} role="status">
        {done ? <><b className="card-tap__check" aria-hidden="true">{deny ? '✕' : '✓'}</b><b>{deny ? '잔액 부족' : text.ok}</b></> : <b>카드를<br />대 주세요</b>}
      </div>
      <button
        ref={cardRef} type="button" className={`card-tap__card ${drag ? (drag.fly ? 'is-flying' : 'is-dragging') : glow && !done ? 'is-glow' : ''}`} data-spot={spot} data-busy={drag || done ? '' : undefined} aria-label="교통카드 찍기" disabled={disabled || undefined}
        style={drag ? { transform: `translate(${drag.dx}px, ${drag.dy}px) rotate(-6deg)${drag.fly ? ' scale(.72)' : ''}` } : undefined}
        onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={() => { start.current = null; setDrag(null); }}
        onClick={() => { if (performance.now() - upAt.current > 500) fly(); }} /* 키보드·스위치·화면 읽어 주기 */
      >
        <svg className="card-tap__bus" viewBox="0 0 48 44" aria-hidden="true"><path d="M9 3h30a5 5 0 0 1 5 5v25a3 3 0 0 1-3 3h-2v3a3 3 0 0 1-6 0v-3H15v3a3 3 0 0 1-6 0v-3H7a3 3 0 0 1-3-3V8a5 5 0 0 1 5-5z" fill="#fff" /><rect x="9" y="8" width="30" height="13" rx="2.500" fill="#3b69c9" /><circle cx="13" cy="28.500" r="3" fill="#3b69c9" /><circle cx="35" cy="28.500" r="3" fill="#3b69c9" /></svg>
        <span>교통카드</span>
      </button>
    </div>
  );
}
