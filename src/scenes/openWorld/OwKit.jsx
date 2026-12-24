import BigButton from '../../ui/BigButton.jsx';
import { CardPic } from '../../ui/Haebot.jsx';
import { ClockFace } from '../home/RoomKit.jsx';
import { districtOf } from '../../engine/cityWorld.js';
import '../home/room.css';
import './owPages.css';

// 오픈월드 화면이 함께 쓰는 조각 (선생님 2026-12-24: '글씨를 줄이고 그림으로')
// 동네 그림 앞의 흰 판 + 이름표 하나 + 큰 그림 칸. 칸을 누르면 그 뜻을 읽어 준다 (글을 못 읽어도 확인할 수 있게)
const URL0 = import.meta.env?.BASE_URL ?? '/';
export const won = (n) => `${Number(n).toLocaleString('ko-KR')}원`;
export const minOf = (hhmm) => { const [h, m] = String(hhmm).split(':').map(Number); return h * 60 + m; };

/** 가게·회사 그림 (동네 그림에서 잘라 냄) */
export const PlacePic = ({ id, className }) => <CardPic img={`place-${id}`} className={className} />;

/**
 * 한 화면: 뒤에 그 동네(또는 회사 안) 그림, 가운데 흰 판, 판 위에 걸친 이름표
 * at = 뒤 그림이 될 곳(회사 id), room = 회사 안 그림(office 등), side = 판을 오른쪽에(왼쪽에 사람 자리), back = 왼쪽 위 되돌아가기
 */
export function OwPage({ at = 'home', room = null, title, pic = null, tone = '', side = false, className = '', before = null, foot = null, back = null, backLabel = '동네 지도로', backGlow = false, children, ...rest }) {
  const src = room ? `images/scenes/v4/${room}.webp` : `town/${districtOf(at).id}.webp`;
  return (
    <main className={`owp ${side ? 'is-side' : ''} ${tone ? `is-${tone}` : ''} ${className}`} {...rest}>
      <img className="owp__bg" src={`${URL0}${src}`} alt="" draggable="false" />
      {before}
      {back && <div className="owp__back"><BigButton size="sub" variant="ghost" ariaLabel={backLabel} data-testid="ow-back" reveal={backGlow} onPress={back}><Icon name="back" /></BigButton></div>}
      <section className="owp__panel">
        {title && <h1 className="owp__title">{pic}{title}</h1>}
        {children}
        {foot && <div className="owp__foot">{foot}</div>}
      </section>
    </main>
  );
}

/** 그림 칸 하나: 그림 + 짧은 말. 누르면 읽어 줌 */
export function Fact({ pic, label, sub = null, mark = null, tone = '', say, text, className = '', ...rest }) {
  return (
    <button type="button" className={`owp__fact ${tone ? `is-${tone}` : ''} ${className}`} aria-label={text} onClick={() => say?.(text, { force: true })} {...rest}>
      {pic}{label != null && <b>{label}</b>}{sub}
      {mark && <i className={`owp__mark is-${mark}`} aria-hidden="true">{mark === 'ok' ? '✓' : mark === 'star' ? '★' : '!'}</i>}
    </button>
  );
}

/** 아침 · 낮 · 저녁 · 밤 */
const dayPart = (m) => (m >= 300 && m < 720 ? 'sunrise' : m < 1020 && m >= 720 ? 'sun' : m >= 1020 && m < 1200 ? 'sunset' : 'moon');
/** 시계 칸 그림: 시각 + 아침·낮·저녁·밤 그림 */
export function TimePic({ time, wedge = 0 }) {
  const m = typeof time === 'number' ? time : minOf(time);
  const pm = m >= 720;
  return (
    <span className={`card-pic is-time ${pm ? 'is-pm' : ''}`}>
      <ClockFace min={wedge ? 0 : m} wedge={wedge} />
      {!wedge && <Icon name={dayPart(m)} />}
    </span>
  );
}

export const Hearts = ({ value }) => {
  const n = Math.round(Math.max(0, Math.min(100, value)) / 20);
  return <span className="owp__hearts" aria-hidden="true">{[0, 1, 2, 3, 4].map((i) => <Icon key={i} name="heart" className={i < n ? 'is-on' : ''} />)}</span>;
};
export const Stars = ({ n, max = 3 }) => <span className="owp__stars" aria-hidden="true">{Array.from({ length: max }, (_, i) => <i key={i} className={i < n ? 'is-on' : ''}>★</i>)}</span>;
/** 정확도 → 별 (숫자 점수는 선생님 화면에서) */
export const accStars = (acc) => (acc >= 90 ? 3 : acc >= 70 ? 2 : 1);

/** 돈 그림: 만 원짜리 종이돈 n장 (진짜 지폐가 아니라 놀이 돈) + 동전 */
export function Money({ bills = 1, coins = 0 }) {
  const n = Math.max(0, Math.min(6, bills));
  return (
    <span className="card-pic is-money" aria-hidden="true">
      <svg viewBox="0 0 120 120">
        {Array.from({ length: n }, (_, i) => {
          const r = (i - (n - 1) / 2) * (n > 3 ? 11 : 14);
          return <g key={i} transform={`rotate(${r} 60 108)`}><rect x="18" y={34 + Math.abs(r) * .08} width="84" height="44" rx="6" fill="#8fd3a4" stroke="#2f8a55" strokeWidth="4" /><circle cx="60" cy="56" r="13" fill="#e9f8ee" stroke="#2f8a55" strokeWidth="3" /><text x="60" y="62" textAnchor="middle" fontSize="17" fontWeight="900" fill="#1f6b3f">만</text></g>;
        })}
        {Array.from({ length: Math.min(3, coins) }, (_, i) => <g key={i}><ellipse cx={42 + i * 18} cy={98 - (i % 2) * 7} rx="14" ry="13" fill="#ffd04a" stroke="#c98a12" strokeWidth="4" /><text x={42 + i * 18} y={103 - (i % 2) * 7} textAnchor="middle" fontSize="14" fontWeight="900" fill="#8a5a00">원</text></g>)}
      </svg>
    </span>
  );
}

const ICON = {
  sun: <g><circle cx="24" cy="24" r="9.500" fill="#ffc233" stroke="#e08a00" strokeWidth="2.500" /><g stroke="#ff9d2e" strokeWidth="4" strokeLinecap="round">{Array.from({ length: 8 }, (_, i) => <path key={i} d="M24 9V4.500" transform={`rotate(${i * 45} 24 24)`} />)}</g></g>,
  sunset: <g><path d="M10 33a14 14 0 0 1 28 0z" fill="#ff7a3a" stroke="#c4470f" strokeWidth="2.500" /><g stroke="#ff9d2e" strokeWidth="4" strokeLinecap="round"><path d="M24 13V8M10 19l-3.500-3.500M38 19l3.500-3.500" /></g><path d="M4 33.500h40M10 40h28" stroke="#c4470f" strokeWidth="4" strokeLinecap="round" /></g>,
  sunrise: <g><path d="M10 33a14 14 0 0 1 28 0z" fill="#ffc233" stroke="#e08a00" strokeWidth="2.500" /><g stroke="#ff9d2e" strokeWidth="4" strokeLinecap="round"><path d="M10 19l-3.500-3.500M38 19l3.500-3.500" /></g><path d="M24 4l6.500 8h-13z" fill="#ff9d2e" stroke="#ff9d2e" strokeWidth="2" strokeLinejoin="round" /><path d="M4 33.500h40M10 40h28" stroke="#3f8f5c" strokeWidth="4" strokeLinecap="round" /></g>,
  moon: <path d="M33 6a18.500 18.500 0 1 0 9.500 25A15.500 15.500 0 0 1 33 6z" fill="#ffe08a" stroke="#8a6a1a" strokeWidth="2.600" strokeLinejoin="round" />,
  heart: <path d="M24 41S6 30.500 6 18.500C6 12 10.500 8 15.500 8c4 0 7 2.300 8.500 5.500C25.500 10.300 28.500 8 32.500 8 37.500 8 42 12 42 18.500 42 30.500 24 41 24 41z" fill="currentColor" />,
  piggy: <g stroke="#b8506e" strokeWidth="2.600" strokeLinejoin="round"><path d="M12 36v5h6v-4h10v4h6v-6l5-4 4-1v-8l-4-1c-1.500-4-4-6.500-7-8l1-6-7 3c-9-1-19 3.500-19 14 0 5 2 9 5 12z" fill="#ff9db4" /><circle cx="33" cy="22" r="1.800" fill="#5b2435" stroke="none" /><path d="M19 15h9" strokeLinecap="round" fill="none" /></g>,
  calendar: <g><rect x="6" y="9" width="36" height="33" rx="5" fill="#fffef9" stroke="#33404d" strokeWidth="3" /><path d="M6 18V14a5 5 0 0 1 5-5h26a5 5 0 0 1 5 5v4z" fill="#e5484d" stroke="#33404d" strokeWidth="3" /><path d="M15 5v7M33 5v7" stroke="#33404d" strokeWidth="4" strokeLinecap="round" /><g fill="#9aa6b5"><rect x="12" y="23" width="6" height="5" rx="1" /><rect x="21" y="23" width="6" height="5" rx="1" /><rect x="30" y="23" width="6" height="5" rx="1" /><rect x="12" y="32" width="6" height="5" rx="1" /><rect x="21" y="32" width="6" height="5" rx="1" /></g></g>,
  payday: <g><rect x="4" y="7" width="33" height="31" rx="5" fill="#fffef9" stroke="#33404d" strokeWidth="3" /><path d="M4 16V12a5 5 0 0 1 5-5h23a5 5 0 0 1 5 5v4z" fill="#e5484d" stroke="#33404d" strokeWidth="3" /><path d="M13 4v6M28 4v6" stroke="#33404d" strokeWidth="3.500" strokeLinecap="round" /><circle cx="32" cy="32" r="12.500" fill="#ffd04a" stroke="#c98a12" strokeWidth="3.500" /><text x="32" y="37" textAnchor="middle" fontSize="14" fontWeight="900" fill="#8a5a00">원</text></g>,
  mail: <g><path d="M24 27v16" stroke="#8a5a2b" strokeWidth="6" strokeLinecap="round" /><path d="M6 30V19a10 10 0 0 1 10-10h17a9 9 0 0 1 9 9v12z" fill="#e5484d" stroke="#8f2226" strokeWidth="2.800" strokeLinejoin="round" /><path d="M6 30V19a10 10 0 0 1 20 0v11z" fill="#ff7a72" stroke="#8f2226" strokeWidth="2.800" strokeLinejoin="round" /><path d="M11 21h10" stroke="#5e1215" strokeWidth="3.500" strokeLinecap="round" /><path d="M34 18V7h7v5h-7" fill="#ffd04a" stroke="#8f2226" strokeWidth="2.500" strokeLinejoin="round" /></g>,
  map: <g stroke="#33404d" strokeWidth="2.800" strokeLinejoin="round"><path d="M5 12l12-5 14 5 12-5v29l-12 5-14-5-12 5z" fill="#dff0d0" /><path d="M17 7v29M31 12v29" fill="none" /><path d="M10 26c5-6 9 4 14-3s8-3 13-6" fill="none" stroke="#e5484d" strokeWidth="3.500" strokeLinecap="round" /></g>,
  up: <path d="M24 5 41 24H31v18H17V24H7z" fill="#1f9d6b" stroke="#126b47" strokeWidth="2.500" strokeLinejoin="round" />,
  down: <path d="M24 43 7 24h10V6h14v18h10z" fill="#e08a00" stroke="#9a5b00" strokeWidth="2.500" strokeLinejoin="round" />,
  same: <g fill="#5b6b80"><rect x="8" y="14" width="32" height="8" rx="4" /><rect x="8" y="27" width="32" height="8" rx="4" /></g>,
  mic: <g><rect x="16" y="4" width="16" height="25" rx="8" fill="#e5484d" stroke="#8f2226" strokeWidth="2.800" /><path d="M9 22a15 15 0 0 0 30 0M24 37v7M15 44h18" fill="none" stroke="#33404d" strokeWidth="4.500" strokeLinecap="round" /></g>,
  ear: <path d="M15 21c0-8 5-13 11-13s11 5 11 12c0 8-7 9-8 14-.8 4-3 8-8 8-4 0-7-3-7-7M21 21c0-4 2-7 5-7s5 3 5 6c0 4-6 4-6 8" fill="#ffd9bd" stroke="#8a4b22" strokeWidth="3.200" strokeLinecap="round" strokeLinejoin="round" />,
  tap: <path d="M18 27V11a4 4 0 0 1 8 0v11l12 3.500c2.500.8 3.500 2.500 3 5l-2 10H20l-9-11c-2-3 1.500-6 4.500-3.500z" fill="#fff" stroke="#33404d" strokeWidth="3" strokeLinejoin="round" />,
  ask: <text x="24" y="38" textAnchor="middle" fontSize="40" fontWeight="900" fill="#e56f00">?</text>,
  again: <path d="M39 24a15 15 0 1 1-4.500-10.700M40 5v10H30" fill="none" stroke="currentColor" strokeWidth="5" strokeLinecap="round" strokeLinejoin="round" />,
  back: <path d="M27 9 12 24l15 15M13 24h26" fill="none" stroke="currentColor" strokeWidth="6" strokeLinecap="round" strokeLinejoin="round" />,
  lock: <g><path d="M15 22v-6a9 9 0 0 1 18 0v6" fill="none" stroke="#8a94a8" strokeWidth="5" /><rect x="9" y="21" width="30" height="21" rx="5" fill="#a9b4c4" stroke="#76839a" strokeWidth="2.500" /><circle cx="24" cy="31" r="3.500" fill="#5b6b80" /></g>,
  warn: <g><path d="M24 5 45 42H3z" fill="#ffc233" stroke="#a86400" strokeWidth="3" strokeLinejoin="round" /><path d="M24 18v11" stroke="#5e3600" strokeWidth="5" strokeLinecap="round" /><circle cx="24" cy="36" r="2.800" fill="#5e3600" /></g>,
};
/** 직접 그린 작은 그림 (이모지는 기기마다 달라 보여서 쓰지 않음) */
export const Icon = ({ name, className = '' }) => <svg className={`ow-icon ${className}`} viewBox="0 0 48 48" aria-hidden="true">{ICON[name]}</svg>;
/** 들어 보기 단추 */
export const Listen = ({ text, say, label = '다시 듣기' }) => (
  <button type="button" className="owp__listen" aria-label={label} onClick={() => say?.(text, { force: true })}>
    <svg viewBox="0 0 48 48" aria-hidden="true"><path d="M7 18h8L27 8v32L15 30H7z" fill="currentColor" /><path d="M33 17a10 10 0 0 1 0 14M38 11a18 18 0 0 1 0 26" fill="none" stroke="currentColor" strokeWidth="4" strokeLinecap="round" /></svg>
  </button>
);
/** 카드 크기의 작은 그림 */
export const IconPic = ({ name }) => <span className="card-pic is-icon"><Icon name={name} /></span>;

/** 배지: 받은 것은 금빛 메달 안에 그림, 아직이면 흐린 그림 + 자물쇠 */
export const Medal = ({ children, got = true }) => <span className={`owp__medal ${got ? 'is-got' : ''}`} aria-hidden="true">{children}{!got && <Icon name="lock" />}</span>;
