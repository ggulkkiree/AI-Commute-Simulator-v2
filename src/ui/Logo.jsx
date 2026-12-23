import './logo.css';

// 앱 로고 '햇살시 출근 시뮬레이터' (2026-12-23): 글꼴 파일 없이 자모를 둥근 선으로 직접 그림. '이'의 동그라미가 웃는 해
// 글자 한 칸 = 100×100. 획이 많은 글자는 조금 가늘게
const HAET = ['M27,8 H41', 'M13,21 H55', 'M34,31 a10,10 0 1 0 .1,0', 'M69,8 V58', 'M89,5 V61', 'M69,33 H89', 'M50,66 Q46,85 23,94', 'M51,73 Q59,88 79,94'];
const SAL = ['M35,9 Q33,34 12,47', 'M35,21 Q42,38 57,45', 'M75,5 V56', 'M75,30 H92', 'M25,66 H76 V79 H25 V93 H79'];
const SI = ['M36,13 Q34,58 9,84', 'M37,38 Q46,68 63,80', 'M85,6 V95'];
const CHUL = ['M42,5 H58', 'M23,17 H77', 'M50,18 Q46,34 21,42', 'M52,25 Q60,37 79,42', 'M7,54 H93', 'M50,54 V64', 'M26,69 H75 V81 H26 V94 H78'];
const GEUN = ['M23,11 H77 Q77,28 70,40', 'M7,54 H93', 'M25,68 V91 H79'];
const MYUL = ['M27,7 H73 V34 H27 Z', 'M7,47 H93', 'M35,47 V60', 'M65,47 V60', 'M26,69 H75 V81 H26 V94 H78'];
const RE = ['M9,15 H42 V47 H11 V82 H46', 'M55,46 H70', 'M70,9 V90', 'M91,5 V95'];
const I = ['M85,6 V95'];
const TEO = ['M52,13 H13 V83 H55', 'M13,48 H47', 'M65,46 H85', 'M85,6 V95'];

// 획, x, y, 크기, 굵기, 색
const LETTERS = [
  [HAET, 260, 6, 0.96, 12, 'sun'], [SAL, 362, 6, 0.96, 12, 'sun'], [SI, 462, 6, 0.96, 14, 'sun'],
  [CHUL, 4, 126, 1.04, 11.5, 'leaf'], [GEUN, 114, 126, 1.04, 14, 'leaf'],
  [SI, 254, 126, 1.04, 14, 'sky'], [MYUL, 362, 126, 1.04, 11.5, 'sky'], [RE, 471, 126, 1.04, 13.5, 'sky'], [I, 596, 126, 1.04, 14, 'sky'], [TEO, 708, 126, 1.04, 14, 'sky'],
];
const EXTRA = { shade: 21, edge: 16, face: 0 };
const RAYS = Array.from({ length: 10 }, (_, i) => i * 36);

function Letters({ layer }) {
  return LETTERS.map(([strokes, x, y, s, w, color], i) => (
    <g key={i} className="logo__pop" style={{ '--i': i }}>
      <g transform={`translate(${x} ${y + (layer === 'shade' ? 6 : 0)}) scale(${s})`} className={`logo__${layer} logo__${color}`} strokeWidth={w + EXTRA[layer]}>
        {strokes.map((d) => <path key={d} d={d} />)}
      </g>
    </g>
  ));
}

export default function Logo() {
  return (
    <svg className="logo" viewBox="-16 -10 852 260" role="img" aria-label="햇살시 출근 시뮬레이터">
      <Letters layer="shade" />
      <Letters layer="edge" />
      <Letters layer="face" />
      {/* '이'의 동그라미 = 웃는 해 */}
      <g className="logo__pop" style={{ '--i': 8 }}>
        <g transform="translate(630 178)">
          <circle r="39.5" cy="6" fill="#5b3412" />
          <circle r="39" fill="#fff" />
          {RAYS.map((r) => <rect key={r} x="-3.8" y="-35.5" width="7.6" height="11" rx="3.8" fill="#ff9a1f" transform={`rotate(${r})`} />)}
          <circle r="24" fill="#ffc62e" />
          <circle cx="-8" cy="-3.5" r="3" fill="#5b3412" />
          <circle cx="8" cy="-3.5" r="3" fill="#5b3412" />
          <path d="M-7.5,5 Q0,13.5 7.5,5" style={{ stroke: '#5b3412', strokeWidth: 3.2 }} />
          <circle cx="-15" cy="4" r="3.4" fill="#ff8f6b" opacity=".75" />
          <circle cx="15" cy="4" r="3.4" fill="#ff8f6b" opacity=".75" />
        </g>
      </g>
    </svg>
  );
}
