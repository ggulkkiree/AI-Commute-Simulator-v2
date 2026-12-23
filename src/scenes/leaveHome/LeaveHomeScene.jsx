import { useEffect, useRef, useState } from 'react';
import { avatarUrl } from '../../ui/avatarArt.js';
import { useSpeech } from '../../ui/useSpeech.jsx';
import { guardInput } from '../../ui/inputGuard.js';
import './leaveHome.css';

// 처음 배우기의 첫 장면: 우리 집 현관 (선생님 2026-12-23: '튜토리얼을 더 리얼하게')
// 교통카드를 챙기고 → 문을 열면 우리 동네가 보이고 → 밖으로. 틀릴 것이 없음 (카드를 안 챙기면 문 대신 카드를 알려 줌)
const URL0 = import.meta.env.BASE_URL;
const OUT_MS = 2300;

export default function LeaveHomeScene({ avatar, clock = 480, paused = false, hintSignal = 0, onCoachEvent, onFinish }) {
  const speech = useSpeech();
  const [card, setCard] = useState(false);
  const [open, setOpen] = useState(false);
  const live = useRef({}); live.current = { onCoachEvent, onFinish };
  const emit = (ev) => live.current.onCoachEvent?.(ev);
  useEffect(() => { emit('home:start'); }, []);

  const take = () => { if (paused || card) return; setCard(true); emit('home:card'); };
  const door = () => {
    if (paused || open) return;
    if (!card) { speech.say('교통카드부터 챙겨요.', { force: true }); return; }
    setOpen(true); emit('home:door');
  };
  useEffect(() => { // 문이 열리고 밖으로 (잠시 쉬는 동안에는 기다림)
    if (!open || paused) return undefined;
    const t = setTimeout(() => { guardInput(400); emit('home:left'); live.current.onFinish?.({ left: true }); }, OUT_MS);
    return () => clearTimeout(t);
  }, [open, paused]);

  const lastHint = useRef(hintSignal);
  useEffect(() => {
    if (hintSignal === lastHint.current) return;
    lastHint.current = hintSignal;
    speech.say(card ? '문을 눌러요.' : '신발장 위의 교통카드를 눌러요.', { force: true });
  }, [hintSignal]); // eslint-disable-line react-hooks/exhaustive-deps

  const min = ((Math.round(clock) % 720) + 720) % 720;
  return (
    <section className={`leave-home ${open ? 'is-open' : ''}`} aria-label="우리 집 현관">
      <svg className="leave-home__room" viewBox="0 0 1600 900" preserveAspectRatio="none" aria-hidden="true">
        <defs>
          <linearGradient id="lh-wall" x2="0" y2="1"><stop stopColor="#fbf3e4" /><stop offset="1" stopColor="#ecdcc3" /></linearGradient>
          <radialGradient id="lh-lamp"><stop stopColor="#fff6d8" stopOpacity=".95" /><stop offset="1" stopColor="#fff6d8" stopOpacity="0" /></radialGradient>
          <linearGradient id="lh-floor" x2="0" y2="1"><stop stopColor="#cdbfae" /><stop offset="1" stopColor="#b7a792" /></linearGradient>
          <linearGradient id="lh-cab" x2="1" y2="0"><stop stopColor="#ffffff" /><stop offset="1" stopColor="#eae6de" /></linearGradient>
        </defs>
        <rect width="1600" height="900" fill="url(#lh-wall)" /><ellipse cx="800" cy="70" rx="620" ry="300" fill="url(#lh-lamp)" />
        <rect x="690" y="0" width="220" height="16" rx="8" fill="#e9dcc3" /><rect x="700" y="12" width="200" height="16" rx="8" fill="#fffbe9" />
        <path d="M0 752h1600v148H0z" fill="url(#lh-floor)" /><path d="M0 742h1600v16H0z" fill="#a98f72" />
        <path d="M0 820h1600M230 758l-120 142M520 758l-60 142M800 758v142M1080 758l60 142M1370 758l120 142" stroke="#a3937e" strokeWidth="3" opacity=".6" />
        <ellipse cx="800" cy="826" rx="250" ry="40" fill="#7d9a86" /><ellipse cx="800" cy="826" rx="226" ry="31" fill="none" stroke="#dfe9dd" strokeWidth="4" strokeDasharray="12 9" />
        <g><ellipse cx="1118" cy="816" rx="62" ry="12" fill="#000" opacity=".12" /><g transform="translate(26 -18)"><path d="M1062 812q-6-34 12-46l20 4 18 20q30 6 32 22z" fill="#fff" stroke="#c9ccd2" strokeWidth="3" /><path d="M1062 806h82v9h-82z" fill="#ff9f4a" /><path d="M1092 772l18 6M1098 780l18 6" stroke="#6d8fc7" strokeWidth="4" /></g><path d="M1062 812q-6-34 12-46l20 4 18 20q30 6 32 22z" fill="#fff" stroke="#c9ccd2" strokeWidth="3" /><path d="M1062 806h82v9h-82z" fill="#ff9f4a" /><path d="M1092 772l18 6M1098 780l18 6" stroke="#6d8fc7" strokeWidth="4" /></g>
        <ellipse cx="312" cy="780" rx="230" ry="16" fill="#000" opacity=".12" /><rect x="100" y="452" width="424" height="326" rx="12" fill="url(#lh-cab)" stroke="#d6cfc2" strokeWidth="4" /><rect x="88" y="436" width="448" height="24" rx="8" fill="#c79a66" />
        <path d="M241 462v312M383 462v312" stroke="#dcd6ca" strokeWidth="5" /><g fill="#b9b2a4"><rect x="222" y="590" width="8" height="56" rx="4" /><rect x="253" y="590" width="8" height="56" rx="4" /><rect x="395" y="590" width="8" height="56" rx="4" /></g>
        <path d="M130 436l10-62h64l10 62z" fill="#e7835a" /><g fill="#5fae6c"><path d="M172 376q-62-20-58-92 50 12 58 92z" /><path d="M172 376q62-20 58-92-50 12-58 92z" /><path d="M172 376q-26-62 0-122 26 60 0 122z" fill="#7cc383" /></g>
        <g transform="translate(506 236) scale(.74) translate(-330 -190)"><circle cx="330" cy="190" r="82" fill="#fff" stroke="#8a6b4c" strokeWidth="12" /><g fill="#8a7a68"><circle cx="330" cy="128" r="5" /><circle cx="392" cy="190" r="5" /><circle cx="330" cy="252" r="5" /><circle cx="268" cy="190" r="5" /></g>
        <g stroke="#33404d" strokeLinecap="round"><path d="M330 190v-34" strokeWidth="10" transform={`rotate(${min / 2} 330 190)`} /><path d="M330 190v-54" strokeWidth="6" transform={`rotate(${(min % 60) * 6} 330 190)`} /></g><circle cx="330" cy="190" r="7" fill="#e56f00" /></g>
        <rect x="1168" y="138" width="292" height="520" rx="146" fill="#a9794e" /><rect x="1184" y="154" width="260" height="488" rx="130" fill="#dfeef2" />
        <g><path d="M1500 610h84v150q0 14-14 14h-56q-14 0-14-14z" fill="#6e8a9c" /><path d="M1522 612V440q0-16 14-16t14 16" fill="none" stroke="#5a4636" strokeWidth="9" /><path d="M1514 640l16-150 18 150z" fill="#e5a23a" /></g>
      </svg>
      <div className="leave-home__mirror" aria-hidden="true"><img src={avatarUrl(avatar, 'work')} alt="" draggable="false" /></div>
      <div className="leave-home__frame">
        <img className="leave-home__street" src={`${URL0}town/haessal-dong.webp`} alt="" draggable="false" />
        <button type="button" className="leave-home__door" data-testid="home-door" aria-label="현관문 열기" disabled={open} onClick={door}>
          <span className="leave-home__lock" aria-hidden="true" /><span className="leave-home__lever" aria-hidden="true" /><span className="leave-home__grip" data-spot="home-door" aria-hidden="true" />
        </button>
      </div>
      <button type="button" className={`leave-home__card ${card ? 'is-taken' : ''}`} data-spot="home-card" data-testid="home-card" aria-label="교통카드 챙기기" disabled={card} onClick={take}>
        <span className="card-tap__chip" aria-hidden="true" /><span>교통카드</span>
      </button>
      {card && !open && <p className="leave-home__got">교통카드를 챙겼어요 ✓</p>}
    </section>
  );
}
