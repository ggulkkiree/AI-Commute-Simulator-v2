// 직접 그린 작은 그림 (2026-12-24): 이모지는 기기마다 모양이 달라 보여서, 학생 화면에서는 우리 그림만 씀
const PALM = <><rect x="11.500" y="14" width="5.600" height="20" rx="2.800" /><rect x="18.200" y="8.500" width="5.600" height="24" rx="2.800" /><rect x="24.900" y="7.500" width="5.600" height="24" rx="2.800" /><rect x="31.600" y="11.500" width="5.600" height="22" rx="2.800" /><path d="M37.200 24v8c0 6.500-4.600 10.500-11 10.500-5.600 0-8.600-2.400-11.600-7L8.300 27.200c-1.100-1.900 1.300-4 3.100-2.700l5.200 4.100V24z" /></>;
const PIC = {
  // 손 흔들기
  hand: <g strokeLinejoin="round" strokeLinecap="round"><g transform="rotate(12 24 26) translate(1.500 2.500) scale(.94)"><g fill="#8a4b22" stroke="#8a4b22" strokeWidth="4.600">{PALM}</g><g fill="#ffd9bd">{PALM}</g></g><path d="M4 17c0-4 1.500-7 4-9.500M43.500 31c-.5 4-2.200 7-5 9.300" fill="none" stroke="#e08a00" strokeWidth="3.400" /></g>,
  // 알림(확성기)
  horn: <g stroke="#8a4b00" strokeWidth="2.800" strokeLinejoin="round" strokeLinecap="round"><path d="M12.500 29l3 12h6.500l-3-12z" fill="#e5484d" /><path d="M6 19.500v9h7.500L32 38V10L13.500 19.500z" fill="#ffb02e" /><path d="M37 18.500a8 8 0 0 1 0 11M41.500 13.500a15.500 15.500 0 0 1 0 21" fill="none" stroke="#e08a00" strokeWidth="3.600" /></g>,
  // 길 공사(막는 판)
  work: <g><path d="M12 25v17M36 25v17M7 42h10M31 42h10" stroke="#5a4634" strokeWidth="4.600" strokeLinecap="round" /><rect x="3.500" y="12" width="41" height="16" rx="3.500" fill="#ffc42e" /><path d="M8 28 18 12h8L16 28zM23 28l10-16h8L31 28z" fill="#33363d" /><rect x="3.500" y="12" width="41" height="16" rx="3.500" fill="none" stroke="#5a4634" strokeWidth="2.800" /><circle cx="12" cy="8.500" r="3.800" fill="#ff8a2a" stroke="#5a4634" strokeWidth="2.200" /><circle cx="36" cy="8.500" r="3.800" fill="#ff8a2a" stroke="#5a4634" strokeWidth="2.200" /></g>,
  clock: <g><circle cx="24" cy="24" r="18.500" fill="#fff" stroke="#2f7de1" strokeWidth="5" /><path d="M24 13.500V24l7.500 5" fill="none" stroke="#1d2433" strokeWidth="4.400" strokeLinecap="round" strokeLinejoin="round" /></g>,
  // 눌러서 걷기: 동그라미를 손가락으로 / 끌어서 걷기: 손가락을 따라 이어진 길
  press: <g strokeLinejoin="round"><circle cx="19" cy="15" r="11.500" fill="#fff3cf" stroke="#ff8a1f" strokeWidth="4" /><path d="M17 31V16a3.800 3.800 0 0 1 7.600 0v10l10.500 3c2.500.7 3.700 2.400 3.200 4.900L36.500 43H20l-8-9.500c-1.900-2.700 1.300-5.300 4-3.200z" fill="#fff" stroke="#33404d" strokeWidth="2.800" /></g>,
  drag: <g strokeLinejoin="round" strokeLinecap="round"><path d="M5 38c3-14 8-22 16-25" fill="none" stroke="#ff8a1f" strokeWidth="4.600" strokeDasharray=".1 7.600" /><path d="M22 31V15a3.800 3.800 0 0 1 7.600 0v10l9.500 3c2.500.7 3.700 2.400 3.200 4.900L40.500 43H25l-8-9.500c-1.900-2.700 1.300-5.300 4-3.200z" fill="#fff" stroke="#33404d" strokeWidth="2.800" /></g>,
  // 지역 표시(상자·칸의 흰 무늬)
  sun: <g fill="#fff"><circle cx="24" cy="24" r="9.500" /><g stroke="#fff" strokeWidth="4.600" strokeLinecap="round">{Array.from({ length: 8 }, (_, i) => <path key={i} d="M24 9V5" transform={`rotate(${i * 45} 24 24)`} />)}</g></g>,
  star: <path d="M24 4.500l6 12.700 13.500 1.900-9.800 9.700 2.400 13.800L24 36l-12.100 6.600 2.400-13.800-9.800-9.700L18 17.200z" fill="#fff" stroke="#fff" strokeWidth="2.500" strokeLinejoin="round" />,
  city: <path d="M5 43V20h10V9l9-5 9 5v7h10v27h-8v-7h-5v7z M12 26h4v4h-4zM22 13h4v4h-4zM22 22h4v4h-4zM22 31h4v4h-4zM34 22h4v4h-4zM34 30h4v4h-4zM12 34h4v4h-4z" fill="#fff" fillRule="evenodd" />,
};
export const picNames = Object.keys(PIC);
export default function PicIcon({ name, className = '' }) { return <svg className={`pic-icon ${className}`} viewBox="0 0 48 48" aria-hidden="true">{PIC[name]}</svg>; }
/** 다른 그림(svg) 안에 넣을 때 */
export const PicMark = ({ name, x, y, size }) => <svg x={x - size / 2} y={y - size / 2} width={size} height={size} viewBox="0 0 48 48">{PIC[name]}</svg>;

// 지도 위의 차 (앞 = 왼쪽, 가운데가 0,0)
const wheel = (x) => <g key={x}><circle cx={x} cy="15" r="7.500" fill="#2b3038" /><circle cx={x} cy="15" r="3.200" fill="#cfd6df" /></g>;
const CAR = {
  car: <g strokeLinejoin="round"><path d="M-36 14V4c0-3 1.500-5 4.500-5.600l10-2.200 9-11.200c1.700-2 3.500-3 6.500-3H9c3 0 5.300 1 7 3l8.500 10.500 6 1.200c3.700.8 5.500 3 5.500 7V14z" fill="#e5575b" stroke="#8f2226" strokeWidth="2.600" /><path d="M-16.500-4l7-8.300c1-1.200 2.200-1.700 4-1.700H-1v10zM4-14h4.500c2 0 3.200.5 4.300 1.900L19-4H4z" fill="#d8f0ff" stroke="#8f2226" strokeWidth="2" /><circle cx="-32.500" cy="4" r="3" fill="#fff0a8" /><path d="M32 2h3.500" stroke="#ffd04a" strokeWidth="4" strokeLinecap="round" />{[-20, 20].map(wheel)}</g>,
  bus: <g strokeLinejoin="round"><rect x="-46" y="-24" width="92" height="38" rx="6" fill="#2f6fd0" stroke="#173b7a" strokeWidth="2.600" /><path d="M-46 2h92" stroke="#fff" strokeWidth="5" /><path d="M-41-18h8V-3h-8z" fill="#d8f0ff" /><path d="M-28-18h14V-4h-14zM-10-18H4V-4h-14zM8-18h14V-4H8zM26-18h14V-4H26z" fill="#d8f0ff" /><circle cx="-42.500" cy="8" r="2.800" fill="#fff0a8" />{[-28, 28].map(wheel)}</g>,
  truck: <g strokeLinejoin="round"><rect x="-14" y="-25" width="56" height="37" rx="3" fill="#f4f1e8" stroke="#5b6476" strokeWidth="2.600" /><path d="M-40 14V-2l8-13c1-1.700 2.300-2.500 4.500-2.500h11V14z" fill="#3f9b63" stroke="#1f5a38" strokeWidth="2.600" /><path d="M-35-2l6-9.500h8V-2z" fill="#d8f0ff" stroke="#1f5a38" strokeWidth="2" /><circle cx="-36.500" cy="7" r="2.800" fill="#fff0a8" />{[-26, 10, 28].map(wheel)}</g>,
};
export const CarArt = ({ kind }) => <g><ellipse cx="0" cy="21" rx="42" ry="5" fill="#141822" opacity=".22" />{CAR[kind] ?? CAR.car}</g>;
