import PicIcon from './PicIcon.jsx';
import './haebot.css';

// 해봇: 처음 배우기를 함께하는 도우미 로봇 (로고의 웃는 해, 블렌더로 만듦 — scripts/blender/build_haebot.py)
// 그림 한 장(가로 8컷 × 세로 자세 6줄)을 넘겨 움직임을 만든다. 움직임 줄이기면 첫 컷만
export const BOT_POSES = ['idle', 'talk', 'wave', 'point', 'cheer', 'fly']; // 줄 차례 = pack_haebot.py 의 POSES
const URL0 = import.meta.env?.BASE_URL ?? '/';

export function BotSprite({ pose = 'idle', className = '' }) {
  const row = Math.max(0, BOT_POSES.indexOf(pose));
  return (
    <span className={`bot-sprite is-${BOT_POSES[row]} ${className}`} aria-hidden="true">
      <i style={{ '--row': row, backgroundImage: `url(${URL0}images/haebot/haebot.webp)` }} />
    </span>
  );
}

/** 눌러 보이는 흰 장갑 손 (손가락 끝 = 왼쪽 위). 손가락 끝이 x·y(무대 %)에 닿게 놓음 */
export function BotHand({ x, y, className = '' }) {
  return (
    <span className={`bot-hand ${className}`} style={{ left: `${x}%`, top: `${y}%` }} aria-hidden="true">
      <u /><u />
      <img src={`${URL0}images/haebot/hand.webp`} alt="" draggable="false" />
    </span>
  );
}

/** 카드 그림: img(images/cards) · item(물건, images/items) · num(버스 번호판 숫자) · icon(직접 그린 작은 그림) · emoji(그린 그림이 아직 없을 때) */
export function CardPic({ img, item, num, icon, emoji, className = '' }) {
  if (icon) return <span className={`card-pic is-drawn ${className}`}><PicIcon name={icon} /></span>;
  if (num) return <span className={`card-pic is-num ${className}`}><b>{num}</b></span>;
  if (emoji) return <span className={`card-pic is-emoji ${className}`} aria-hidden="true"><b>{emoji}</b></span>;
  return <span className={`card-pic ${className}`}><img src={`${URL0}images/${item ? `items/${item}` : `cards/${img}`}.webp`} alt="" draggable="false" decoding="sync" /></span>; // sync: 카드와 그림이 꼭 함께 나타나게
}
