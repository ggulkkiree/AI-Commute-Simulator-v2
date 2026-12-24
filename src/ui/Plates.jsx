import { CardPic } from './Haebot.jsx';
import './plates.css';

// 내 버스 번호와 눈앞의 버스 번호를 나란히 (글 설명 대신 숫자 두 개, 선생님 2026-12-24)
// same: null = 아직 묻는 중(?), true = 같아요(=), false = 달라요(≠)
export default function Plates({ mine, other, same = null, className = '' }) {
  return (
    <div className={`plates ${className}`} role="img" aria-label={`내 버스 ${mine}번, 이 버스 ${other}번`}>
      <span><CardPic num={mine} /><small>내 버스</small></span>
      <b className={same == null ? '' : same ? 'is-same' : 'is-diff'} aria-hidden="true">{same == null ? '?' : same ? '=' : '≠'}</b>
      <span><CardPic num={other} /><small>이 버스</small></span>
    </div>
  );
}

/** 늘 보이는 '내 버스' 번호판 (작게). num '?' = 아직 확인하기 전 (처음 배우기) */
export function MyNumber({ num, className = '', label = '내 버스' }) {
  return <div className={`my-number ${className}`} role="img" aria-label={num === '?' ? `${label} 번호를 확인해요` : `${label} ${num}번`}><small>{label}</small><CardPic num={num} /></div>;
}
