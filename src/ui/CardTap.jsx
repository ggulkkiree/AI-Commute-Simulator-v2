import { useEffect, useRef, useState } from 'react';
import { isInputGuarded } from './inputGuard.js';
import './cardTap.css';

// 교통카드 찍기 (2026-12-24: 글 안내 대신 카드 하나만 — 누르면 단말기로 날아가고, 끌어서 대도 됨)
// - mode: 'board'(앞문·타는 곳: "삑, 감사합니다") | 'alight'(뒷문·내리는 곳: "삑, 하차입니다")
// - 끌었을 때는 카드와 단말기가 '겹치면' 찍힘 (손가락 위치가 아니라 카드 자리 + 여유). 빗나가면 카드가 제자리로
// - onBeep(문장)·onMiss(문장): 소리·자막은 부르는 쪽에서 / onDone(): 찍힌 뒤 0.9초 뒤
// - spot: 해봇이 가리킬 자리(data-spot) = 카드
export const CARD_TEXT = {
  board: { where: '앞문 · 타는 곳', ok: '승차 완료', beep: '삑, 감사합니다.' },
  alight: { where: '뒷문 · 내리는 곳', ok: '하차 완료', beep: '삑, 하차입니다.' },
};
const FLY_MS = 430;
const TAP_SLOP = 10; // 이만큼도 안 움직였으면 끌기가 아니라 누르기

const overlaps = (a, b, slop = 16) => a.left < b.right + slop && a.right > b.left - slop && a.top < b.bottom + slop && a.bottom > b.top - slop;

export default function CardTap({ mode = 'board', spot, disabled = false, onBeep, onDone, onMiss }) {
  const text = CARD_TEXT[mode];
  const [done, setDone] = useState(false);
  const [drag, setDrag] = useState(null); // { dx, dy, fly }
  const start = useRef(null);
  const terminalRef = useRef(null);
  const cardRef = useRef(null);
  const timers = useRef([]);
  useEffect(() => () => timers.current.forEach(clearTimeout), []);
  const later = (fn, ms) => timers.current.push(setTimeout(fn, ms));

  const succeed = () => {
    setDone(true);
    onBeep?.(text.beep);
    later(() => onDone?.(), 900);
  };
  const fly = () => { // 카드가 단말기로 날아가 찍힘
    if (done || disabled || drag?.fly || isInputGuarded()) return;
    const t = terminalRef.current?.getBoundingClientRect();
    const c = cardRef.current?.getBoundingClientRect();
    if (!t || !c) { succeed(); return; }
    setDrag({ dx: t.left + t.width / 2 - c.left - c.width / 2, dy: t.top + t.height * .62 - c.top - c.height / 2, fly: true });
    later(succeed, FLY_MS);
  };
  const down = (e) => {
    if (done || disabled || drag?.fly || e.isPrimary === false) return;
    try { e.currentTarget.setPointerCapture?.(e.pointerId); } catch { /* 무시 */ }
    start.current = { x: e.clientX, y: e.clientY, id: e.pointerId, far: 0 };
  };
  const move = (e) => {
    const s = start.current;
    if (!s || s.id !== e.pointerId) return;
    const dx = e.clientX - s.x; const dy = e.clientY - s.y;
    s.far = Math.max(s.far, Math.hypot(dx, dy));
    if (s.far > TAP_SLOP) setDrag({ dx, dy });
  };
  const up = (e) => {
    const s = start.current;
    if (!s || s.id !== e.pointerId) return;
    start.current = null;
    if (s.far <= TAP_SLOP) { setDrag(null); fly(); return; }
    const t = terminalRef.current?.getBoundingClientRect();
    const c = cardRef.current?.getBoundingClientRect(); // 끌린 위치 그대로 (transform 반영)
    if (t && c && overlaps(c, t)) { succeed(); return; }
    setDrag(null);
    onMiss?.('카드를 단말기에 대요.');
  };

  return (
    <div className={`card-tap card-tap--${mode} ${done ? 'is-done' : ''}`} role="group" aria-label={`교통카드 찍기 (${text.where})`}>
      <div ref={terminalRef} className={`card-tap__terminal ${done ? 'is-ok' : ''} ${drag ? 'is-target' : ''}`} role="status">
        {done ? <><b className="card-tap__check" aria-hidden="true">✓</b><b>{text.ok}</b></> : <b>카드를 대 주세요</b>}
      </div>
      <button
        ref={cardRef} type="button" className={`card-tap__card ${drag ? (drag.fly ? 'is-flying' : 'is-dragging') : ''}`} data-spot={spot} data-busy={drag || done ? '' : undefined} aria-label="교통카드 찍기" disabled={disabled || undefined}
        style={drag ? { transform: `translate(${drag.dx}px, ${drag.dy}px) rotate(-6deg)${drag.fly ? ' scale(.72)' : ''}` } : undefined}
        onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={() => { start.current = null; setDrag(null); }}
        onClick={(e) => { if (e.detail === 0) fly(); }} /* 키보드·스위치 */
      >
        <span className="card-tap__chip" aria-hidden="true" />
        <span>교통카드</span>
      </button>
    </div>
  );
}
