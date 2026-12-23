import { PicMark } from '../../ui/PicIcon.jsx';

// 일감 그림 (벡터): 번호 스티커가 붙은 책, 동네 스티커가 붙은 상자. 글씨를 못 읽어도 색과 표시로 같은 것을 찾을 수 있게

/** 책: 표지 색 + 번호 스티커 */
export function BookArt({ color, num }) {
  return (
    <span className="card-pic is-art">
      <svg viewBox="0 0 120 120" aria-hidden="true">
        <path d="M34 92h58v14H34a7 7 0 0 1 0-14z" fill="#fffaf0" stroke="#3a3226" strokeWidth="2.500" />
        <path d="M40 97h50M40 101h50" stroke="#d8cbb2" strokeWidth="1.500" />
        <path d="M30 12h58a6 6 0 0 1 6 6v74H34a8 8 0 0 0-8 8V16a4 4 0 0 1 4-4z" fill={color} stroke="#3a3226" strokeWidth="2.500" strokeLinejoin="round" />
        <path d="M37 13v78" stroke="#000" strokeOpacity=".22" strokeWidth="3" /><path d="M44 18h42" stroke="#fff" strokeOpacity=".4" strokeWidth="3" strokeLinecap="round" />
        <rect x="42" y="34" width="46" height="32" rx="5" fill="#fffef8" stroke="#3a3226" strokeWidth="2" />
        <text x="65" y="58" textAnchor="middle" fontSize="24" fontWeight="900" fill="#1d2433">{num}</text>
      </svg>
    </span>
  );
}

/** 택배 상자: 동네 색 스티커(표시 그림 PicIcon 이름 + 동네 이름). damaged = 찌그러지고 찢어진 상자 */
export function BoxArt({ color, mark, name, damaged = false }) {
  return (
    <span className="card-pic is-art">
      <svg viewBox="0 0 120 120" aria-hidden="true">
        <g transform={damaged ? 'rotate(5 60 70)' : undefined} strokeLinejoin="round" stroke="#5b3a16" strokeWidth="2.500">
          {damaged
            ? <><path d="M14 44 58 34l20 8 26-2-4 60-34 8-30-6-20 2z" fill="#c98f4e" /><path d="M14 44 30 26l28 8 24-10 22 16-26 2-20-8z" fill="#dba865" /></>
            : <><path d="M14 42h92v64H14z" fill="#d29a58" /><path d="M14 42 28 24h64l14 18z" fill="#e3b476" /></>}
          <path d={damaged ? 'M52 35l4 71 12-3-5-65z' : 'M53 24h14v18l-1 14H54l-1-14z'} fill="#f0dcb4" />
          {damaged && <><path d="M18 58l14-8 4 10 12-4-6 14 8 8-14 2-4 12-8-10z" fill="#6b431b" /><path d="M96 48l-8 10 8 6-10 12M84 100l4-10" fill="none" /></>}
        </g>
        <g transform={damaged ? 'translate(4 2)' : undefined}>
          <rect x="31" y="59" width="72" height="38" rx="7" fill={color} stroke="#fffef8" strokeWidth="3" />
          {mark && <PicMark name={mark} x={46} y={79} size={18} />}<text x="79" y="85" textAnchor="middle" fontSize="18" fontWeight="900" fill="#fff" stroke="#1d2433" strokeWidth="3" paintOrder="stroke">{name}</text>
        </g>
      </svg>
    </span>
  );
}
