import { useEffect, useRef, useState } from 'react';
import { BotHand, BotSprite, CardPic } from './Haebot.jsx';
import TurnCards from './TurnCards.jsx';
import { isInputGuarded } from './inputGuard.js';
import './coachGuide.css';

// 해봇 차례를 그리는 곳 (진행은 useGuide): 해봇+말풍선 → 손 시범 → 내 차례(빛나는 테두리·가리키는 손·해봇 카드)
// 내 차례에는 아무것도 막지 않음 — 학생은 장면의 진짜 버튼을 누름

/** 무대 안에서 selector가 있는 자리 (%). 움직이는 것도 따라감 */
function useSpot(ref, selector) {
  const [box, setBox] = useState(null);
  useEffect(() => {
    if (!selector) { setBox(null); return undefined; }
    const read = () => {
      const stage = ref.current?.closest('.stage');
      const el = stage?.querySelector(selector);
      const s = stage?.getBoundingClientRect(); const r = el?.getBoundingClientRect();
      if (!r?.width || !s?.width || el.dataset.busy != null) { setBox(null); return; } // 이미 누른 것(날아가는 카드)은 더 가리키지 않음
      const b = { x: ((r.left - s.left) / s.width) * 100, y: ((r.top - s.top) / s.height) * 100, w: (r.width / s.width) * 100, h: (r.height / s.height) * 100 };
      setBox((o) => (o && Math.abs(o.x - b.x) + Math.abs(o.y - b.y) + Math.abs(o.w - b.w) + Math.abs(o.h - b.h) < .2 ? o : b));
    };
    read();
    const t = setInterval(read, 120);
    return () => clearInterval(t);
  }, [ref, selector]);
  return box;
}

export default function CoachGuide({ step, phase, message, target, cards = null, onSkip, onEvent, reduceMotion = false }) {
  const ref = useRef(null);
  const [hi, setHi] = useState(false);
  const live = useRef({}); live.current = { onEvent };
  const demo = phase === 'demo';
  const turn = phase === 'turn';
  const box = useSpot(ref, demo || (turn && (step?.glow || step?.point)) ? target : null);
  useEffect(() => { setHi(false); }, [step?.id]);
  useEffect(() => { // 보여 주기만 하는 단계는 저절로 다음으로
    if (!turn || !step?.show) return undefined;
    const t = setTimeout(() => live.current.onEvent?.('guide:shown'), 60);
    return () => clearTimeout(t);
  }, [turn, step?.id, step?.show]);
  useEffect(() => { // 인사: 해봇이 신나게 뛰고 나서 다음으로
    if (!hi) return undefined;
    const t = setTimeout(() => live.current.onEvent?.('bot:hi'), 1300);
    return () => clearTimeout(t);
  }, [hi]);
  if (!step) return null;

  const greet = Boolean(step.hi) && (phase === 'bot' || turn); // 인사: 말하는 동안에도 해봇을 누르면 바로 인사
  const talking = !greet && (phase === 'bot' || phase === 'leave');
  const pics = step.pics ?? (step.pic ? [step.pic] : []);
  const cx = box ? box.x + box.w / 2 : 0; const cy = box ? box.y + box.h / 2 : 0;
  return (
    <div className={`guide is-${phase} ${greet ? 'is-greet' : ''} ${reduceMotion ? 'is-calm' : ''}`} ref={ref} data-testid="guide" data-step={step.id} data-rung={step.rung ?? 0}>
      {(talking || demo || greet) && <div className={`guide__shield ${talking || greet ? 'is-dim' : ''}`} onPointerDown={onSkip} aria-hidden="true" />}
      {(talking || greet) && (
        <div className={`guide__bot ${phase === 'leave' ? 'is-out' : 'is-in'} ${greet ? 'is-hi' : ''}`}>
          {greet ? (
            <button type="button" data-spot="haebot" className="guide__hi" aria-label="해봇과 인사하기" disabled={hi} onClick={() => { if (!isInputGuarded()) setHi(true); }}><BotSprite pose={hi ? 'cheer' : 'wave'} /></button>
          ) : <BotSprite pose={phase === 'leave' ? 'fly' : step.bot ?? 'talk'} />}
        </div>
      )}
      {((talking && phase === 'bot') || (greet && !hi)) && (
        <div className="guide__say" role="status">
          {(pics.length > 0 || step.num) && <span className="guide__pics">{step.num ? <CardPic num={step.num} /> : pics.map((p) => <CardPic key={p} img={p} />)}</span>}
          <p>{message}</p>
        </div>
      )}
      {demo && box && <BotHand x={cx} y={cy} className="is-demo" />}
      {turn && box && !greet && (step.glow || step.point) && <span className="guide__ring" style={{ left: `${box.x}%`, top: `${box.y}%`, width: `${box.w}%`, height: `${box.h}%` }} aria-hidden="true" />}
      {turn && box && step.point && !hi && <BotHand x={cx} y={cy} className="is-point" />}
      {turn && cards && (
        <TurnCards
          label={message ?? '골라요'} cards={cards.map((c) => ({ ...c, aria: c.aria ?? (c.num ? `${c.num}번` : c.label), spot: `pick-${c.id}` }))}
          onPick={(id) => { const ok = Boolean(cards.find((c) => c.id === id)?.ok); live.current.onEvent?.(ok ? 'pick:ok' : 'pick:no'); return ok; }}
        />
      )}
    </div>
  );
}

/** 해냈을 때 반짝: 혼자 해내면 크게, 도움을 받았으면 조용히 (강한 칭찬은 혼자 해냈을 때만) */
export function Praise({ n, strong }) {
  if (!n) return null;
  return (
    <div className={`praise ${strong ? 'is-strong' : ''}`} key={n} aria-hidden="true">
      {strong && <span className="praise__bot"><BotSprite pose="cheer" /></span>}
      {Array.from({ length: strong ? 9 : 3 }, (_, i) => <i key={i} style={{ '--a': `${(360 / (strong ? 9 : 3)) * i - 90}deg` }}>★</i>)}
    </div>
  );
}
