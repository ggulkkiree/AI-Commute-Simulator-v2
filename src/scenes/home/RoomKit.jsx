import { useEffect, useRef } from 'react';
import { CardPic } from '../../ui/Haebot.jsx';
import { useSpeech } from '../../ui/useSpeech.jsx';
import { usePaused } from '../../ui/pausedContext.js';
import { sfx } from '../../ui/sfx.js';
import { meReact } from '../../ui/react.js';
import { formatClock } from '../../engine/clock.js';
import './room.css';

// 집·회사 장면이 함께 쓰는 조각 (선생님 2026-12-24: '글씨를 줄이고, 선택을 많이')
// 화면 가득한 방 그림 앞에서 → 그림(시계·물건·날씨)을 보고 → 큰 그림 카드를 눌러 고른다. 글은 한두 낱말만, 설명은 말과 자막으로
const URL0 = import.meta.env?.BASE_URL ?? '/';

/** back = 그림 대신 뒤에 놓을 것 (버스 안 창가 자리처럼 살아 있는 배경) · sky = 오늘 날씨 (창문이 있는 그림이면 창밖에 보임) */
export function Room({ bg, back = null, sky = null, label, className = '', children }) {
  return (
    <main className={`room ${className}`} aria-label={label}>
      {back ?? <img className="room__bg" src={`${URL0}images/scenes/v4/${bg}.webp`} alt="" draggable="false" />}
      <WindowWeather id={sky} art={bg} />
      {children}
    </main>
  );
}

/** 창밖 날씨: 집 그림의 창유리 자리에만 그리고, 방 전체도 그 날씨의 빛으로 (비 오는 날 아침인데 창밖이 맑던 것, 사람 눈 QA 2026-12-25)
 *  at = 창문이 있는 네모 [왼쪽, 위, 너비, 높이], glass = 유리 (1600×900 그림에서 잰 자리 — 커튼·화분·전등은 비켜 감) */
const WINDOWS = {
  'room-morning': { at: [1160, 0, 440, 470], glass: ['M1185 60 1303 38V426L1212 418 1210 375 1185 360Z', 'M1347 24 1533 0 1548 100 1565 200 1600 285V380L1585 375 1530 325 1500 298 1478 312 1445 370V385L1500 402 1480 425 1450 440 1347 432Z'] },
  'room-wake': { at: [1118, 0, 482, 470], glass: ['M1158 28 1338 13V452L1222 447 1216 398 1184 374 1150 374 1124 398V216L1140 140 1155 50Z', 'M1368 9 1522 0 1526 60 1532 110 1545 185 1568 245 1596 288 1560 318 1552 299 1540 295 1526 311 1516 335 1492 352 1474 380 1472 391 1490 399 1488 447 1465 447 1450 424 1436 446 1412 452 1416 462 1368 461Z'] },
  'do-wash': { at: [0, 60, 170, 430], glass: ['M20 70 151 98V474L76 478 74 440 66 415 74 398 60 378 40 378 20 392Z'] },
  'do-shower': { at: [0, 170, 120, 340], glass: ['M8 177 104 200V452L100 470V498L8 505Z'] },
  'do-dress': { at: [1310, 25, 290, 375], glass: ['M1328 66 1424 50V204L1325 216Z', 'M1465 43 1530 33 1540 90 1552 140 1567 190 1464 200Z', 'M1322 226 1424 218V392L1338 393 1334 366 1322 352Z', 'M1464 214 1570 203 1583 236 1590 262 1588 300 1580 340 1570 393 1542 392 1536 374 1492 373 1484 392H1464Z'] },
  'do-breakfast': { at: [140, 45, 365, 305], glass: ['M194 52 317 65 319 312 288 312 284 290 262 268 232 266 222 280 196 262 180 268 170 290 150 296 146 262 164 222 182 160 190 100Z', 'M339 67 496 84V262L482 250 468 252 454 244 448 262 428 270 430 300 412 300 398 312 380 304 362 320V340H341Z'] },
};
const SKY = { rain: ['#6d8098', '#a9b8c8', .9], snow: ['#b9c6d6', '#f3f7fb', .93], dust: ['#c9ab6a', '#e8d9b0', .88], cold: ['#9cc9ee', '#eef8ff', .62], hot: ['#ff9b45', '#ffe08a', .5] };
export function WindowWeather({ id, art }) {
  const sky = SKY[id];
  const win = WINDOWS[art];
  if (!sky || !win) return null;
  const [x0, y0, w, h] = win.at; const k = Math.max(w / 440, h / 470); // 아래 그림들은 room-morning 창문 크기로 그려 두고, 다른 창문에는 옮겨 맞춤
  const spots = Array.from({ length: 34 }, (_, i) => [1170 + ((i * 131) % 430), (i * 89) % 460, .7 + ((i * 7) % 5) / 7]);
  return (
    <>
      <span className={`room__light is-${id}`} aria-hidden="true" />
      <svg className="room__window" viewBox="0 0 1600 900" preserveAspectRatio="none" aria-hidden="true">
        <defs><linearGradient id="win-sky" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor={sky[0]} /><stop offset="1" stopColor={sky[1]} /></linearGradient><clipPath id="win-panes">{win.glass.map((d) => <path key={d} d={d} />)}</clipPath></defs>
        <g clipPath="url(#win-panes)"><g transform={`translate(${x0} ${y0}) scale(${k}) translate(-1160 0)`}>
          <rect x="1160" y="0" width="440" height="470" fill="url(#win-sky)" opacity={sky[2]} />
          {id === 'hot' && <circle cx={1160 + (w / k) * .64} cy="120" r={Math.min(74, (w / k) * .24)} fill="#fff3b0" stroke="#ff7a2a" strokeWidth="12" />}
          {['rain', 'snow', 'dust'].includes(id) && <g fill={id === 'dust' ? '#b8954f' : id === 'rain' ? '#56677e' : '#dfe8f1'} opacity=".7"><ellipse cx="1240" cy="52" rx="120" ry="46" /><ellipse cx="1440" cy="40" rx="150" ry="58" /><ellipse cx="1560" cy="84" rx="90" ry="40" /></g>}
          {id === 'rain' && <g className="win-fall" stroke="#e3f1ff" strokeWidth="5" strokeLinecap="round">{[0, -460].map((o) => spots.map(([x, y, k]) => <path key={`${o}-${x}-${y}`} d={`M${x} ${y + o}l${-9 * k} ${44 * k}`} opacity={k} />))}</g>}
          {id === 'snow' && <g className="win-fall is-slow" fill="#fff">{[0, -460].map((o) => spots.map(([x, y, k]) => <circle key={`${o}-${x}-${y}`} cx={x} cy={y + o} r={7 * k} />))}</g>}
          {id === 'cold' && <g stroke="#fff" strokeWidth="6" strokeLinecap="round" opacity=".95">{[[1225, 100, 34], [1380, 90, 44], [1500, 250, 38], [1390, 350, 30], [1262, 340, 32]].map(([x, y, r]) => [0, 60, 120].map((a) => <path key={`${x}-${a}`} d={`M${x} ${y - r}V${y + r}`} transform={`rotate(${a} ${x} ${y})`} />))}</g>}
          {id === 'dust' && <g className="wx-sway" stroke="#a88545" strokeWidth="9" strokeLinecap="round" fill="none" opacity=".75">{[150, 220, 290].map((y) => <path key={y} d={`M1190 ${y}c50-34 90 34 140 0s90 34 140 0 90 34 140 0`} />)}</g>}
        </g></g>
      </svg>
    </>
  );
}

/** 장면 공통: 상태 알리기(할 일 ✓) · 말하기 · 도움 버튼 · 끝나면 잠깐 뒤 onFinish */
export function useSceneShell(state, dispatch, { hintSignal, hintAction = { type: 'ASK_HINT' }, summary, onFinish, onSceneState, text, sayKey = 0, hintText, done = state.done, endMs = 1100 }) {
  const speech = useSpeech();
  useEffect(() => { onSceneState?.(state); }, [state]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { if (text) speech.say(text, { force: true }); }, [text, sayKey]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { // 힌트를 누를 때마다 '지금 무엇을 볼지·누를지'를 말함
    if (!state.asks || !hintText) return;
    const t = hintText(state) ?? text;
    if (t) speech.say(t, { force: true });
  }, [state.asks]); // eslint-disable-line react-hooks/exhaustive-deps
  const lastHint = useRef(hintSignal);
  useEffect(() => {
    if (hintSignal === lastHint.current) return;
    lastHint.current = hintSignal;
    dispatch(typeof hintAction === 'function' ? hintAction() : hintAction);
  }, [hintSignal]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { if (done) { sfx.play('good'); meReact(true); } }, [done]);
  useEffect(() => { if (state.wrongAttempts > 0) sfx.play('no'); }, [state.wrongAttempts]);
  const finished = useRef(false);
  const paused = usePaused(); // 쉬는 동안에는 다음 장면으로 넘어가지 않음
  useEffect(() => {
    if (!done || finished.current || paused) return undefined;
    const t = setTimeout(() => { finished.current = true; onFinish?.(summary(state)); }, endMs);
    return () => clearTimeout(t);
  }, [done, paused]); // eslint-disable-line react-hooks/exhaustive-deps
  return speech;
}

/** 바늘 시계. min = 자정부터 분 (null이면 물음표), smooth = 바늘이 부드럽게 돎(시간이 앞으로만 갈 때) */
export function ClockFace({ min, smooth = false, wedge = 0 }) {
  const m = smooth ? min : ((Math.round(min ?? 0) % 720) + 720) % 720;
  const a = (wedge * 6 - 90) * Math.PI / 180;
  return (
    <svg className={`clock-face ${smooth ? 'is-smooth' : ''}`} viewBox="0 0 200 200" aria-hidden="true">
      <circle cx="100" cy="100" r="91" fill="#fffef9" stroke="#2f7de1" strokeWidth="14" />
      {wedge > 0 && <path d={`M100 100V26A74 74 0 ${wedge > 30 ? 1 : 0} 1 ${100 + 74 * Math.cos(a)} ${100 + 74 * Math.sin(a)}z`} fill="#ffb84d" />}
      <g fill="#33404d" fontSize="25" fontWeight="800" textAnchor="middle" fontFamily="inherit">{[1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12].map((h) => { const r = h * Math.PI / 6; return <text key={h} x={100 + 66 * Math.sin(r)} y={109 - 66 * Math.cos(r)}>{h}</text>; })}</g>
      {min == null
        ? <text x="100" y="131" fontSize="92" fontWeight="900" textAnchor="middle" fill="#e56f00" stroke="#fffef9" strokeWidth="14" paintOrder="stroke" fontFamily="inherit">?</text>
        : <><path className="clock-face__h" d="M100 104V68" stroke="#e5484d" strokeWidth="14" strokeLinecap="round" style={{ transform: `rotate(${m / 2}deg)` }} /><path className="clock-face__m" d="M100 106V50" stroke="#1d2433" strokeWidth="8" strokeLinecap="round" style={{ transform: `rotate(${m * 6}deg)` }} /><circle cx="100" cy="100" r="9" fill="#1d2433" /></>}
    </svg>
  );
}
/** 자명종 (종 두 개 달린 시계) */
export function AlarmClock({ min, on = true, ringing = false }) {
  const bell = (x, r) => <g transform={`translate(${x} 34) rotate(${r})`}><path d="M-30 14a30 30 0 0 1 60 0z" fill="#ffc233" stroke="#c98a12" strokeWidth="5" strokeLinejoin="round" /><circle cy="-19" r="7" fill="#c98a12" /></g>;
  return (
    <div className={`alarm-clock ${on ? 'is-on' : ''} ${ringing ? 'is-ringing' : ''}`}>
      <svg viewBox="0 0 200 214" aria-hidden="true">
        <path d="M64 24a40 30 0 0 1 72 0" fill="none" stroke="#c98a12" strokeWidth="8" strokeLinecap="round" />
        <path d="M46 184 30 206M154 184l16 22" stroke="#c98a12" strokeWidth="15" strokeLinecap="round" />
        {bell(52, -28)}{bell(148, 28)}<circle cx="100" cy="122" r="84" fill="#3d86e0" stroke="#255fae" strokeWidth="5" />
        {ringing && <g fill="none" stroke="#ff8a1f" strokeWidth="6" strokeLinecap="round"><path d="M8 34a44 44 0 0 0-8 26M192 34a44 44 0 0 1 8 26M-8 22a66 66 0 0 0-12 40M208 22a66 66 0 0 1 12 40" /></g>}
      </svg>
      <ClockFace min={min} />
    </div>
  );
}
/** 카드에 넣는 시계 그림 */
export const clockPic = (min) => <span className="card-pic is-clock"><ClockFace min={min} /></span>;
/** 타이머: 시각을 알려 주는 시계와 헷갈리지 않게 — 위에 단추, 바늘은 하나, 숫자는 0·15·30·45, 그만큼 색칠 (2026-12-24) */
export function TimerFace({ n }) {
  const m = Math.min(Math.max(n, 0), 59.9);
  const at = (min, r) => { const a = (min * 6 - 90) * Math.PI / 180; return [100 + r * Math.cos(a), 110 + r * Math.sin(a)]; };
  const [x, y] = at(m, 70);
  return (
    <svg className="clock-face is-timer" viewBox="0 0 200 200" aria-hidden="true">
      <path d="M100 24V8M84 8h32" stroke="#3c4a5e" strokeWidth="13" strokeLinecap="round" /><path d="M160 46l11-11" stroke="#3c4a5e" strokeWidth="12" strokeLinecap="round" />
      <circle cx="100" cy="110" r="80" fill="#fffef9" stroke="#3c4a5e" strokeWidth="13" />
      {m > 0 && <path d={`M100 110V40A70 70 0 ${m > 30 ? 1 : 0} 1 ${x} ${y}z`} fill="#ff9f2e" />}
      <g stroke="#3c4a5e" strokeWidth="5" strokeLinecap="round">{Array.from({ length: 12 }, (_, i) => { const [a, b] = at(i * 5, 71); const [c, d] = at(i * 5, i % 3 ? 65 : 60); return <path key={i} d={`M${a} ${b}L${c} ${d}`} />; })}</g>
      <g fill="#1d2433" fontSize="24" fontWeight="900" textAnchor="middle" fontFamily="inherit">{[0, 15, 30, 45].map((v) => { const [a, b] = at(v, 43); return <text key={v} x={a} y={b + 8.500}>{v}</text>; })}</g>
      {(() => { const [a, b] = at(m, 62); return <path d={`M100 110L${a} ${b}`} stroke="#d3322f" strokeWidth="9" strokeLinecap="round" />; })()}
      <circle cx="100" cy="110" r="10" fill="#1d2433" />
    </svg>
  );
}
/** '몇 분' 그림 */
export const minutesPic = (n) => <span className="card-pic is-clock"><TimerFace n={n} /></span>;
/** 보내기: 종이비행기 */
export const SendIcon = () => <svg className="send-icon" viewBox="0 0 48 48" aria-hidden="true"><path d="M4 22 44 5 33 43 22 30z" fill="currentColor" stroke="currentColor" strokeWidth="3" strokeLinejoin="round" /><path d="M22 30 40 10" stroke="var(--brand-btn-deep, #c25400)" strokeWidth="3.500" strokeLinecap="round" /></svg>;

/** 날씨 그림 (그림이 조금씩 움직임) */
export function WeatherArt({ id = 'sunny' }) {
  const sun = (cx, cy, r, c = '#ffc233', ray = '#ff9d2e') => (
    <g><g className="wx-spin" style={{ transformOrigin: `${cx}px ${cy}px` }} stroke={ray} strokeWidth={r * .2} strokeLinecap="round">{Array.from({ length: 10 }, (_, i) => <path key={i} d={`M${cx} ${cy - r * 1.28}v${-r * .34}`} transform={`rotate(${i * 36} ${cx} ${cy})`} />)}</g><circle cx={cx} cy={cy} r={r} fill={c} stroke={ray} strokeWidth={r * .09} /></g>
  );
  const cloud = (fill, edge) => <path d="M34 72a19 19 0 0 1 2-38 27 27 0 0 1 51-5 21 21 0 0 1 3 43z" fill={fill} stroke={edge} strokeWidth="3" strokeLinejoin="round" />;
  const thermo = (x, c, h) => <g><rect x={x} y="18" width="16" height="66" rx="8" fill="#fff" stroke="#56627a" strokeWidth="3.500" /><circle cx={x + 8} cy="90" r="14" fill={c} stroke="#56627a" strokeWidth="3.500" /><path d={`M${x + 8} 88v${-h}`} stroke={c} strokeWidth="8" strokeLinecap="round" /></g>;
  const flake = (x, y, k = 1) => <g key={`${x}-${y}`} transform={`translate(${x} ${y}) scale(${k})`} stroke="#4f9be8" strokeWidth={k > 2 ? 1.8 : 3} strokeLinecap="round">{[0, 60, 120].map((r) => <path key={r} d="M0-9V9M-3.500-6.500 0-3.500 3.500-6.500M-3.500 6.500 0 3.500 3.500 6.500" transform={`rotate(${r})`} fill="none" />)}</g>;
  const art = {
    sunny: sun(60, 60, 27),
    rain: <>{cloud('#c3cedd', '#7f8da3')}<g className="wx-fall" stroke="#2f7de1" strokeWidth="5.500" strokeLinecap="round">{[[38, 84], [58, 92], [78, 84], [48, 104], [70, 106]].map(([x, y]) => <path key={x} d={`M${x} ${y}l-4 9`} />)}</g></>,
    hot: <>{sun(46, 50, 23, '#ff7a45', '#e5484d')}{thermo(86, '#e5484d', 54)}</>,
    cold: <>{flake(42, 58, 2.700)}{thermo(86, '#2f7de1', 14)}</>,
    dust: <>{cloud('#e3cf9f', '#a98a4c')}<g className="wx-sway" stroke="#b8934a" strokeWidth="6" strokeLinecap="round" fill="none"><path d="M18 86c10-7 18 7 28 0s18 7 28 0 18 7 26 0" /><path d="M26 102c10-7 18 7 28 0s18 7 28 0" /></g></>,
    snow: <>{cloud('#e4ecf5', '#8fa1b8')}<g className="wx-fall">{[[36, 88], [60, 98], [84, 88]].map(([x, y]) => flake(x, y, .95))}</g></>,
  }[id];
  return <svg className={`wx wx--${id}`} viewBox="0 0 120 120" aria-hidden="true">{art ?? sun(60, 60, 27)}</svg>;
}

/** 위에 붙는 작은 표지: 날씨·회사 (그림 + 한 낱말) */
export const Sign = ({ pic, weather, name, glow = false, ...rest }) => (
  <div className={`room-sign ${glow ? 'is-glow' : ''}`} {...rest}>{weather ? <WeatherArt id={weather} /> : <CardPic img={pic} />}<b>{name}</b></div>
);

const SHORT = { coat: '겉옷', snack: '과자', 'work-gloves': '장갑' };
export const itemLabel = (it) => SHORT[it?.id] ?? it?.name ?? '';

/** 물건 카드 (여러 개 고를 때): 누르면 on ↔ off */
export function ItemTile({ id, name, on = false, glow = false, off = false, no = 0, mark = '✓', children, ...rest }) {
  return (
    <button type="button" className={`tile ${on ? 'is-on' : ''} ${glow ? 'is-glow' : ''} ${off ? 'is-off' : ''} ${no ? `is-no-${no % 2}` : ''}`} data-item={id} {...rest}>
      {children ?? <CardPic item={id} />}<b>{name}</b>{on && <i aria-hidden="true">{mark}</i>}
    </button>
  );
}

/** 열린 가방: 넣은 물건이 주머니에 들어가 보임. onTake가 있으면 눌러서 꺼냄(locked는 못 꺼냄). glow = 지금 꺼내야 하는 물건 */
export function OpenBag({ items, locked = [], onTake, glow = [], label = '가방', ...rest }) {
  return (
    <section className="open-bag" aria-label={`${label}: ${items.length ? items.map((x) => x.name).join(', ') : '비어 있어요'}`} {...rest}>
      <img src={`${URL0}images/items/open-bag.webp`} alt="" draggable="false" />
      {items.map((it, i) => (locked.includes(it.id) || !onTake
        ? <span key={it.id} className="open-bag__in" data-at={i} role="img" aria-label={it.name}><CardPic item={it.id} /></span>
        : <button key={it.id} type="button" className={`open-bag__in ${glow.includes(it.id) ? 'is-glow' : ''}`} data-item={it.id} data-at={i} aria-label={`${it.name} 빼기`} onClick={() => onTake(it.id)}><CardPic item={it.id} /></button>))}
    </section>
  );
}

/** 계획 한 칸: 그림 + 바늘 시계 + 숫자 시각 (ask = 지금 묻는 칸: 점선 테두리) */
export function PlanStop({ pic, name, min, glow = false, ask = false, ...rest }) {
  return (
    <li className={`plan__stop ${glow ? 'is-glow' : ''} ${ask ? 'is-ask' : ''}`} aria-label={`${name} ${min == null ? '아직 몰라요' : formatClock(min)}`} {...rest}>
      <ClockFace min={min ?? null} /><div><CardPic img={pic} /><b>{min == null ? '?' : formatClock(min)}</b><span>{name}</span></div>
    </li>
  );
}
