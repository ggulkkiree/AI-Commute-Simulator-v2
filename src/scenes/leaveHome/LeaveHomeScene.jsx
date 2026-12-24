import { useEffect, useRef, useState } from 'react';
import { sfx } from '../../ui/sfx.js';
import { useSpeech } from '../../ui/useSpeech.jsx';
import { guardInput } from '../../ui/inputGuard.js';
import TurnCards from '../../ui/TurnCards.jsx';
import OutsideStage from '../street3d/OutsideStage.jsx';
import './leaveHome.css';

// 처음 배우기의 첫 장면: 우리 집 현관 (선생님 2026-12-23: '튜토리얼을 더 리얼하게', 2026-12-24: '글씨 대신 플레이로, 선택을 많이')
// 버스를 탈 때 무엇이 있어야 하는지 그림 카드에서 고르고 → 문을 열면 아파트 복도 난간 너머로 찻길과 동네가 내려다보이고 → 걸어서 밖으로
// (2026-12-25 선생님 QA '문 밖이 바로 한옥마을이라서 웃김, 원근감이 없음' → 현관 그림의 문을 뚫고 그 뒤에 3D 바깥. 못 쓰는 컴퓨터는 예전 그림 = flat)
const URL0 = import.meta.env.BASE_URL;
const OUT_MS = 2900; // street3d/outside.js OUT_MS와 같은 값
const ITEMS = {
  card: { id: 'card', img: 'buscard', label: '교통카드', spot: 'home-card' },
  mug: { id: 'mug', img: 'mug', label: '컵' },
  remote: { id: 'remote', img: 'remote', label: '리모컨' },
  brush: { id: 'brush', img: 'brush', label: '빗' },
};
const CHOICES = { da: ['mug', 'card'], na: ['mug', 'card', 'remote'], ga: ['brush', 'mug', 'card', 'remote'] }; // 도움이 많이 필요할수록 적게

export default function LeaveHomeScene({ level = 'na', clock = 480, paused = false, onCoachEvent, onFinish }) {
  const speech = useSpeech();
  const [card, setCard] = useState(false);
  const [open, setOpen] = useState(false);
  const [flat, setFlat] = useState(false);
  const inside = useRef(null);
  const walk = (m, door) => { const el = inside.current; if (el) { el.style.transform = m ? `scale(${door / (door - m)})` : ''; el.style.opacity = m > 2.6 ? Math.max(0, 1 - (m - 2.6) / .4) : ''; } }; // 걸어간 만큼 문이 다가옴
  const live = useRef({}); live.current = { onCoachEvent, onFinish };
  const emit = (ev) => live.current.onCoachEvent?.(ev);
  const timers = useRef([]);
  useEffect(() => { emit('home:start'); return () => timers.current.forEach(clearTimeout); }, []);
  const later = (fn, ms) => timers.current.push(setTimeout(fn, ms));
  const packed = useRef(false); // 카드를 챙긴 것이 기록된 뒤에만 문이 열림 (차례가 뒤바뀌지 않게)

  const pick = (id) => {
    if (id !== 'card') { emit('home:wrong'); return false; }
    emit('home:picked');
    later(() => setCard(true), 420); // 고른 카드가 떠오른 모습을 잠깐 보여 줌
    later(() => { packed.current = true; emit('home:card'); }, 900);
    return true;
  };
  const door = () => {
    if (paused || open) return;
    if (!card) { speech.say('교통카드부터 챙겨요.', { force: true }); return; }
    if (!packed.current) return;
    setOpen(true); sfx.play('open'); emit('home:door');
    speech.say('다녀오겠습니다!', { force: true });
  };
  useEffect(() => { // 문이 열리고 밖으로 (잠시 쉬는 동안에는 기다림)
    if (!open || paused) return undefined;
    const t = setTimeout(() => { guardInput(400); emit('home:left'); live.current.onFinish?.({ left: true }); }, OUT_MS);
    return () => clearTimeout(t);
  }, [open, paused]);

  const min = ((Math.round(clock) % 720) + 720) % 720;
  return (
    <section className={`leave-home ${open ? 'is-open' : ''} ${flat ? '' : 'is-3d'}`} aria-label="우리 집 현관">
      {!flat && <OutsideStage kind="home" open={open} still={paused} onWalk={walk} onFlat={() => setFlat(true)} />}
      <div className="leave-home__inside" ref={inside}>
      <img className="leave-home__room" src={`${URL0}images/scenes/v4/home-hall.webp`} alt="" draggable="false" decoding="sync" />
      <svg className="leave-home__clock" viewBox="0 0 200 200" aria-hidden="true">
        <circle cx="104" cy="106" r="86" fill="#000" opacity=".12" /><circle cx="100" cy="100" r="84" fill="#fffdf7" stroke="#8a5f3c" strokeWidth="13" />
        <g fill="#7d6c5a">{[0, 30, 60, 90, 120, 150, 180, 210, 240, 270, 300, 330].map((d) => <circle key={d} cx="100" cy="34" r={d % 90 ? 3 : 5.5} transform={`rotate(${d} 100 100)`} />)}</g>
        <g stroke="#33404d" strokeLinecap="round"><path d="M100 100v-36" strokeWidth="10" transform={`rotate(${min / 2} 100 100)`} /><path d="M100 100v-56" strokeWidth="6" transform={`rotate(${(min % 60) * 6} 100 100)`} /></g><circle cx="100" cy="100" r="7" fill="#e56f00" />
      </svg>
      <div className="leave-home__mirror" aria-hidden="true" />
      <div className="leave-home__frame">
        {flat && <img className="leave-home__street" src={`${URL0}town/haessal-dong.webp`} alt="" draggable="false" />}
        <button type="button" className="leave-home__door" data-testid="home-door" aria-label="현관문 열기" disabled={open} onClick={door}>
          <img src={`${URL0}images/scenes/v4/home-door.webp`} alt="" draggable="false" decoding="sync" /><span className="leave-home__grip" data-spot="home-door" aria-hidden="true" />
        </button>
      </div>
      </div>
      {!card && !paused && <TurnCards label="무엇이 있어야 할까요?" cards={(CHOICES[level] ?? CHOICES.na).map((k) => ITEMS[k])} onPick={pick} />}
      {card && <img className="leave-home__got" src={`${URL0}images/cards/card.webp`} alt="챙긴 교통카드" draggable="false" />}
    </section>
  );
}
