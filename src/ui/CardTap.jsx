import { useRef, useState } from 'react';
import BigButton from './BigButton.jsx';
import './cardTap.css';

// 교통카드 찍기 (M3 계획·검토 반영)
// - mode: 'board'(앞문·타는 곳: "삑, 감사합니다" / 승차 완료) | 'alight'(뒷문·내리는 곳: "삑, 하차입니다" / 하차 완료)
// - 카드를 손가락으로 끌어 단말기에 대면 찍힘. 끌기가 어려운 학생을 위해 '누르기로 찍기' 버튼도 늘 있음
//   (tapMode=true면 누르기 버튼을 크게 앞에)
// - onBeep(문장): 소리·자막은 부르는 쪽에서 / onDone(): 찍힌 뒤 0.9초 뒤
export const CARD_TEXT = {
  board: { where: '앞문 · 타는 곳', ok: '승차 완료', beep: '삑, 감사합니다.' },
  alight: { where: '뒷문 · 내리는 곳', ok: '하차 완료', beep: '삑, 하차입니다.' },
};

export default function CardTap({ mode = 'board', tapMode = false, onBeep, onDone, onMiss }) {
  const text = CARD_TEXT[mode];
  const [done, setDone] = useState(false);
  const [drag, setDrag] = useState(null); // { dx, dy }
  const start = useRef(null);
  const terminalRef = useRef(null);

  const succeed = () => {
    if (done) return;
    setDone(true);
    onBeep?.(text.beep);
    setTimeout(() => onDone?.(), 900);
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
    const r = terminalRef.current?.getBoundingClientRect();
    const over = r && e.clientX >= r.left && e.clientX <= r.right && e.clientY >= r.top && e.clientY <= r.bottom;
    setDrag(null);
    if (over) succeed();
    else onMiss?.();
  };

  return (
    <div className={`card-tap card-tap--${mode}`} role="dialog" aria-label={`교통카드 찍기 (${text.where})`}>
      <p className="card-tap__where">{text.where}</p>
      <div ref={terminalRef} className={`card-tap__terminal ${done ? 'is-ok' : ''} ${drag ? 'is-target' : ''}`}>
        {done ? <><b>{text.ok}</b><span>{text.beep.replace('.', '')}</span></> : <><b>카드를 대 주세요</b><span>여기에 카드를 대요</span></>}
      </div>
      {!done && (
        <div className="card-tap__controls">
          <div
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
            {tapMode ? '💳 카드 대기' : '누르기로 찍기'}
          </BigButton>
        </div>
      )}
    </div>
  );
}
