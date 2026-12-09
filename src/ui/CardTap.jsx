import { useEffect, useRef, useState } from 'react';
import BigButton from './BigButton.jsx';
import './cardTap.css';

// 교통카드 찍기 (M3 계획·검토 반영, M3 결과 검토로 보강)
// - mode: 'board'(앞문·타는 곳: "삑, 감사합니다" / 승차 완료) | 'alight'(뒷문·내리는 곳: "삑, 하차입니다" / 하차 완료 · 문으로 내려요)
// - 카드를 끌어 단말기에 '겹치면' 찍힘 (손가락 위치가 아니라 카드와 단말기가 겹치는지 + 여유)
// - 끌기가 2번 빗나가면 '누르기로 찍기'를 안내. 누르기 버튼은 늘 있음 (tapMode면 크게 앞에)
// - onBeep(문장)·onMiss(문장): 소리·자막은 부르는 쪽에서 / onDone(): 찍힌 뒤 0.9초 뒤
export const CARD_TEXT = {
  board: { where: '앞문 · 타는 곳', ok: '승차 완료', beep: '삑, 감사합니다.' },
  alight: { where: '뒷문 · 내리는 곳', ok: '하차 완료 · 문으로 내려요', beep: '삑, 하차입니다.' },
};

const overlaps = (a, b, slop = 16) => a.left < b.right + slop && a.right > b.left - slop && a.top < b.bottom + slop && a.bottom > b.top - slop;

// spot: 튜토리얼 스포트라이트가 밝힐 자리(data-spot) — 감싸는 div는 높이가 0이라(카드 창이 absolute) 창 자체에 붙인다 (QA 2026-12-09: 첫 연습에서 카드 찍기 버튼이 막혀 진행 불가)
export default function CardTap({ mode = 'board', tapMode = false, spot, onBeep, onDone, onMiss }) {
  const text = CARD_TEXT[mode];
  const [done, setDone] = useState(false);
  const [drag, setDrag] = useState(null); // { dx, dy }
  const misses = useRef(0);
  const start = useRef(null);
  const terminalRef = useRef(null);
  const cardRef = useRef(null);
  const doneTimer = useRef(null);
  useEffect(() => () => clearTimeout(doneTimer.current), []);

  const succeed = () => {
    if (done) return;
    setDone(true);
    onBeep?.(text.beep);
    doneTimer.current = setTimeout(() => onDone?.(), 900);
  };

  const down = (e) => {
    if (done || e.isPrimary === false) return;
    try { e.currentTarget.setPointerCapture?.(e.pointerId); } catch { /* 무시 */ }
    start.current = { x: e.clientX, y: e.clientY, id: e.pointerId };
    setDrag({ dx: 0, dy: 0 });
  };
  const move = (e) => {
    if (!start.current || start.current.id !== e.pointerId) return;
    setDrag({ dx: e.clientX - start.current.x, dy: e.clientY - start.current.y });
  };
  const up = (e) => {
    if (!start.current || start.current.id !== e.pointerId) return;
    start.current = null;
    const t = terminalRef.current?.getBoundingClientRect();
    const c = cardRef.current?.getBoundingClientRect(); // 끌린 위치 그대로 (transform 반영)
    setDrag(null);
    if (t && c && overlaps(c, t)) { succeed(); return; }
    misses.current += 1;
    onMiss?.(misses.current >= 2 ? "끌기가 어려우면 아래 '누르기로 찍기'를 눌러도 돼요." : '카드를 단말기 위에 대 주세요.');
  };

  return (
    <div className={`card-tap card-tap--${mode}`} data-spot={spot} role="dialog" aria-label={`교통카드 찍기 (${text.where})`}>
      <p className="card-tap__where">{text.where}</p>
      <div ref={terminalRef} className={`card-tap__terminal ${done ? 'is-ok' : ''} ${drag ? 'is-target' : ''}`}>
        {done ? <><b>{text.ok}</b><span>{text.beep.replace('.', '')}</span></> : <><b>카드를 대 주세요</b><span>여기에 카드를 대요</span></>}
      </div>
      {!done && (
        <div className="card-tap__controls">
          <div
            ref={cardRef}
            className="card-tap__card"
            role="button"
            tabIndex={-1}
            aria-label="교통카드 (끌어서 단말기에 대기)"
            style={drag ? { transform: `translate(${drag.dx}px, ${drag.dy}px) rotate(-6deg)` } : undefined}
            onPointerDown={down}
            onPointerMove={move}
            onPointerUp={up}
            onPointerCancel={() => { start.current = null; setDrag(null); }}
          >
            <span className="card-tap__chip" aria-hidden="true" />
            <span>교통카드</span>
          </div>
          <BigButton size={tapMode ? 'main' : 'sub'} variant={tapMode ? 'primary' : 'ghost'} ariaLabel="누르기로 카드 찍기" onPress={succeed}>
            {tapMode ? '💳 카드 찍기' : '누르기로 찍기'}
          </BigButton>
        </div>
      )}
      {!done && <p className="card-tap__how">{tapMode ? "'카드 찍기'를 눌러요." : "카드를 끌어 단말기에 대요. 어려우면 '누르기로 찍기'."}</p>}
    </div>
  );
}
