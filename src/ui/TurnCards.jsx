import { useEffect, useMemo, useRef, useState } from 'react';
import { createPressGate } from './inputGuard.js';
import { CardPic } from './Haebot.jsx';
import { useSpeech } from './useSpeech.jsx';
import { sfx } from './sfx.js';
import { meReact } from './react.js';
import './turnCards.css';

// 내 차례: 큰 그림 카드 2~5장에서 하나를 고름 (선생님 2026-12-24: '글씨 대신 플레이로, 학생의 선택을 많이, 턴제 느낌으로')
// - cards: [{ id, img | item | num | icon | emoji | node, label, aria, spot, mark, tone, say }] — 글은 한두 낱말, 그림만 봐도 고를 수 있게
//   say: 카드마다 작은 스피커가 붙어 고르지 않고 먼저 들어 볼 수 있음 (인사말처럼 말로 고르는 것)
//   mark: 'wait' 손바닥(기다려요) · 'go' 화살표(가요) — 그림이 비슷할 때 붙이는 큰 표시, tone: 'red' | 'green' 이면 그 색
// - onPick(id)가 false를 돌려주면 '아니에요' (카드가 한 번 흔들리고 그대로 — 잃는 것은 없음)
// - glow: 도움 사다리 마지막에 밝힐 카드 id
// - pace: 연달아 누르기(찍기)를 막는 사이 시간. 흔들리는 동안에는 받지 않음
const SHAKE_MS = 650;
const MARKS = {
  wait: <g fill="#fff"><rect x="11.5" y="14" width="5.6" height="20" rx="2.8" /><rect x="18.2" y="8.5" width="5.6" height="24" rx="2.8" /><rect x="24.9" y="7.5" width="5.6" height="24" rx="2.8" /><rect x="31.6" y="11.5" width="5.6" height="22" rx="2.8" /><path d="M37.2 24v8c0 6.5-4.6 10.5-11 10.5-5.6 0-8.6-2.4-11.6-7L8.300 27.200c-1.100-1.900 1.300-4 3.100-2.700l5.200 4.100V24z" /></g>,
  go: <path d="M24 6.500 38.500 22H30v19H18V22H9.500z" fill="#fff" />,
};

/** 사방으로 터지는 별 (맞은 카드, 갈 곳에 닿았을 때) */
export const Burst = ({ className = '' }) => <span className={`burst ${className}`} aria-hidden="true">{Array.from({ length: 12 }, (_, i) => <i key={i} style={{ '--a': `${i * 30}deg`, '--c': ['#ffb52e', '#ff7d5c', '#5cc48a', '#5aa9f0'][i % 4], '--w': `${(i % 3) * .05}s` }}>★</i>)}</span>;

/** 소리 듣기 표시 (여러 곳에서 같은 모양) */
export const SpeakerIcon = () => <svg viewBox="0 0 48 48" aria-hidden="true"><path d="M7 18h8L27 8v32L15 30H7z" fill="currentColor" /><path d="M33 17a10 10 0 0 1 0 14M38 11a18 18 0 0 1 0 26" fill="none" stroke="currentColor" strokeWidth="4" strokeLinecap="round" /></svg>;

export default function TurnCards({ cards, onPick, glow = null, label = '골라요', className = '', disabled = false, ...rest }) {
  const speech = useSpeech();
  const [no, setNo] = useState(null); // { id, n }
  const [picked, setPicked] = useState(null);
  const [cheer, setCheer] = useState(false); // 맞은 카드에서 별이 터짐
  const accept = useMemo(() => createPressGate(SHAKE_MS), []);
  const timer = useRef(null);
  useEffect(() => () => clearTimeout(timer.current), []);
  const setKey = cards.map((c) => c.id).join();
  useEffect(() => { setPicked(null); setNo(null); }, [setKey]);

  const pick = (id) => {
    if (disabled || picked || !accept()) return;
    speech.hush(); // 골랐으면 앞의 말은 그침
    const ok = onPick?.(id);
    sfx.play(ok === false ? 'no' : ok === true ? 'good' : 'pop'); // 맞고 틀림이 없는 고르기는 '퐁'만
    if (typeof ok === 'boolean') meReact(ok);
    setCheer(ok === true);
    if (ok === false) {
      setNo((x) => ({ id, n: (x?.n ?? 0) + 1 }));
      clearTimeout(timer.current);
      timer.current = setTimeout(() => setNo((x) => (x ? { ...x, id: null } : x)), SHAKE_MS);
    } else setPicked(id);
  };
  return (
    <div className={`turn is-${cards.length} ${className}`} role="group" aria-label={label} {...rest}>
      {cards.map((c, i) => {
        const card = <button
          key={c.id} type="button" data-spot={c.spot} data-card={c.id} aria-label={c.aria ?? c.label} disabled={disabled || undefined}
          className={`turn__card ${glow === c.id ? 'is-glow' : ''} ${no?.id === c.id ? 'is-no' : ''} ${picked === c.id ? 'is-picked' : ''} ${picked && picked !== c.id ? 'is-off' : ''}`}
          style={{ '--i': i }} onClick={() => pick(c.id)}
        >
          {c.node ?? <CardPic img={c.img} item={c.item} num={c.num} icon={c.icon} emoji={c.emoji} />}
          {c.mark && <i className={`turn__mark ${c.tone ? `is-${c.tone}` : ''}`} aria-hidden="true"><svg viewBox="0 0 48 48">{MARKS[c.mark]}</svg></i>}
          {c.label && <b>{c.label}</b>}
          {cheer && picked === c.id && <Burst />}
        </button>;
        if (!c.say) return card;
        return (
          <div key={c.id} className="turn__slot">
            {card}
            <button type="button" className="turn__say" aria-label={`${c.label ?? c.aria} 들어 보기`} disabled={disabled || undefined} onClick={() => speech.say(c.say, { force: true })}>
              <SpeakerIcon />
            </button>
          </div>
        );
      })}
    </div>
  );
}
