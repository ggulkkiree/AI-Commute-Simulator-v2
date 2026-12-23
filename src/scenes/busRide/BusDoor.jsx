import { useEffect, useState } from 'react';
import { avatarUrl } from '../../ui/avatarArt.js';
import './busDoor.css';

// 버스 문 앞 (튜토리얼을 더 실감 나게, 선생님 2026-12-23): 문이 스르륵 열리고, 단말기에 카드를 찍음
// - mode 'board' = 길에서 앞문을 봄(기사님·계단) / 'alight' = 버스 안에서 뒷문을 봄(열리면 밖이 보임)
// - children = 단말기·카드(CardTap)나 버튼
const URL0 = import.meta.env.BASE_URL;
const DRIVER = { skin: 'medium', hair: 'short', hairColor: 'darkBrown', top: 'sky', glasses: 'thin' };
const EMPTY = { src: 'images/scenes/v4/stop-empty.webp', x: null };
/** 동네 그림에서 가게와 보도까지만(찻길은 빼고), x 자리가 가운데 오게 */
function Street({ view, shift = 0, wide, className }) {
  if (view.x == null) return <img className={`${className} is-plain`} src={`${URL0}${view.src}`} alt="" draggable="false" />;
  const w = wide; // 창 폭의 몇 배로 그리나
  const left = Math.min(0, Math.max(1 - w, .5 - Math.min(1, Math.max(0, view.x + shift)) * w));
  return <img className={className} src={`${URL0}${view.src}`} alt="" draggable="false" style={{ width: `${w * 100}%`, left: `${left * 100}%` }} />;
}
const Leaves = () => <><span className="bus-door__leaf is-l" /><span className="bus-door__leaf is-r" /></>;

export default function BusDoor({ mode = 'alight', busType = 'trunk', outside = EMPTY, open = true, children }) {
  const [show, setShow] = useState(false); // 붙자마자 닫힌 모습 → 열림
  useEffect(() => { const t = setTimeout(() => setShow(true), 60); return () => clearTimeout(t); }, []);
  const cls = `bus-door bus-door--${mode} ${open && show ? 'is-open' : ''}`;
  if (mode === 'board') {
    return (
      <div className={cls} style={{ '--bus': `var(--bus-${busType})` }}>
        <div className="bus-door__gap">
          <svg viewBox="0 0 900 800" preserveAspectRatio="none" aria-hidden="true">
            <rect width="900" height="800" fill="#cfd4d8" /><rect width="900" height="90" fill="#b4a99b" />
            <rect y="84" width="900" height="8" fill="#8f877c" />
          </svg>
          <span className="bus-door__window is-front"><img src={`${URL0}images/scenes/v4/stop-empty.webp`} alt="" draggable="false" /></span>
          <span className="bus-door__window is-side"><img src={`${URL0}images/scenes/v4/stop-empty.webp`} alt="" draggable="false" /></span>
          <span className="bus-door__seat" />
          <div className="bus-door__driver">
            <img src={avatarUrl(DRIVER, 'portrait')} alt="기사님" draggable="false" />
            {/* 기사 모자 — 귀여운 얼굴이라 모자가 있어야 기사님으로 보임 */}
            <svg viewBox="0 0 240 240" aria-hidden="true">
              <path d="M27,88 C16,26 62,-12 120,-12 C178,-12 224,26 213,88 Q120,66 27,88 Z" fill="#35588c" />
              <path d="M48,34 Q74,2 118,0" fill="none" stroke="#fff" strokeOpacity=".28" strokeWidth="6" strokeLinecap="round" />
              <path d="M27,82 Q120,58 213,82 L211,102 Q120,80 29,102 Z" fill="#223c63" />
              <path d="M50,96 Q120,76 190,96 Q180,117 120,113 Q60,117 50,96 Z" fill="#14233b" />
              <circle cx="120" cy="50" r="11" fill="#f2c14e" /><circle cx="120" cy="50" r="5.5" fill="#fff3cf" />
            </svg>
          </div>
          <svg className="bus-door__desk" viewBox="0 0 900 800" preserveAspectRatio="none" aria-hidden="true">
            <ellipse cx="120" cy="528" rx="92" ry="34" fill="none" stroke="#23272e" strokeWidth="17" /><path d="M120 528v70M36 528h168" stroke="#23272e" strokeWidth="13" />
            <path d="M0 560h410q22 0 22 24v150H0z" fill="#4a515c" /><path d="M0 560h410q22 0 22 24v10H0z" fill="#667080" /><rect x="34" y="622" width="150" height="70" rx="10" fill="#3b414b" />
            <path d="M560 470q0-22 22-22h170q24 0 24 24v230H560z" fill="#2a55b8" /><path d="M560 470q0-22 22-22h170q24 0 24 24v230" fill="none" stroke="#8b93a0" strokeWidth="12" />
            <path d="M0 700h900v100H0z" fill="#6a7079" /><path d="M0 700h900v13H0z" fill="#f2c230" /><path d="M0 760h900v40H0z" fill="#565c65" /><path d="M0 757h900v12H0z" fill="#f2c230" />
            <rect x="700" width="26" height="720" rx="8" fill="#f0b414" /><rect x="706" width="6" height="720" fill="#ffd966" />
          </svg>
          <Leaves />
        </div>
        <svg className="bus-door__body" viewBox="0 0 1600 900" preserveAspectRatio="none" aria-hidden="true">
          <path fillRule="evenodd" d="M0 0h1600v900H0zM330 74h900v732H330z" fill="#f3efe6" />
          <path d="M0 590h330v310H0zM1230 590h370v310H1230z" fill="var(--bus)" /><path d="M0 0h1600v62H0z" fill="var(--bus)" /><path d="M0 806h1600v94H0z" fill="#3a3f48" />
          <path d="M318 62h924v752h-24V86H342v728h-24z" fill="#23272e" />
          <rect x="1290" y="130" width="330" height="380" rx="26" fill="#23272e" /><rect x="1306" y="146" width="330" height="348" rx="16" fill="#8fb3c4" /><path d="M1400 146l-94 170v-154q0-16 16-16zM1560 146h40v30l-190 318h-60z" fill="#b9d5e0" opacity=".7" />
          <rect x="-40" y="130" width="300" height="380" rx="26" fill="#23272e" /><rect x="-40" y="146" width="284" height="348" rx="16" fill="#8fb3c4" /><path d="M90 146h70L-10 440V320z" fill="#b9d5e0" opacity=".7" />
        </svg>
        <b className="bus-door__sign">앞문 · 타는 문</b>
        {children}
      </div>
    );
  }
  return (
    <div className={cls}>
      <svg className="bus-door__body" viewBox="0 0 1600 900" preserveAspectRatio="none" aria-hidden="true">
        <defs><linearGradient id="bd-wall" x2="0" y2="1"><stop stopColor="#dadcde" /><stop offset="1" stopColor="#b9bdc3" /></linearGradient><linearGradient id="bd-low" x2="0" y2="1"><stop stopColor="#a4aab2" /><stop offset="1" stopColor="#7f858e" /></linearGradient></defs><rect width="1600" height="900" fill="url(#bd-wall)" /><rect width="1600" height="92" fill="#b4a99b" /><rect y="86" width="1600" height="10" fill="#8f877c" />
        <rect y="520" width="1600" height="290" fill="url(#bd-low)" /><rect y="514" width="1600" height="10" fill="#7d838c" /><rect y="804" width="1600" height="96" fill="#50555e" /><path d="M60 830h1480M20 866h1560" stroke="#5d636d" strokeWidth="6" />
      </svg>
      <span className="bus-door__window is-left"><Street view={outside} shift={-.27} wide={4} className="bus-door__far" /></span>
      <span className="bus-door__window is-right"><Street view={outside} shift={.36} wide={1.75} className="bus-door__far" /></span>
      <div className="bus-door__gap"><Street view={outside} wide={3.1} className="bus-door__out" /><Leaves /></div>
      <svg className="bus-door__front" viewBox="0 0 1600 900" preserveAspectRatio="none" aria-hidden="true">
        <path fillRule="evenodd" d="M264 96h612v716H264zM290 122v690h560V122z" fill="#2d323a" /><rect x="264" y="796" width="612" height="18" fill="#f2c230" />
        <rect x="944" y="0" width="28" height="900" rx="8" fill="#f0b414" /><rect x="951" y="0" width="7" height="900" fill="#ffd966" />
        <path d="M0 60h1600" stroke="#f0b414" strokeWidth="18" /><path d="M0 56h1600" stroke="#ffd966" strokeWidth="4" />
        {[90, 1120, 1300, 1480].map((x) => <g key={x} fill="none" stroke="#3a3f48"><path d={`M${x} 60v52`} strokeWidth="12" /><path d={`M${x} 112l-34 62q-4 12 10 12h48q14 0 10-12z`} strokeWidth="11" strokeLinejoin="round" /></g>)}
        <path d="M1250 900V716q0-34 34-34h400v218z" fill="#2348a8" /><path d="M1250 900V716q0-34 34-34h400" fill="none" stroke="#6f7784" strokeWidth="20" />
        <g fill="#e9964a"><rect x="1320" y="740" width="12" height="12" transform="rotate(20 1326 746)" /><rect x="1440" y="800" width="12" height="12" /><rect x="1530" y="730" width="12" height="12" /></g><g fill="#7fb4ff"><rect x="1380" y="850" width="12" height="12" /><rect x="1490" y="860" width="12" height="12" transform="rotate(30 1496 866)" /></g>
      </svg>
      <b className="bus-door__sign">뒷문 · 내리는 문</b>
      {children}
    </div>
  );
}
