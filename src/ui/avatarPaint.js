// 캐릭터 그림: 선생님이 고른 제미나이 밑그림(2026-12-24)을 층으로 나눠 색만 갈아끼움
// - 층: base(그림 전체, 머리·윗옷 자리는 잿빛) → skin(피부) → top(윗옷) → 안경 → hair. 얼굴은 밑그림 그대로. 만드는 도구는 scripts/avatar/split_layers.py
// - 피부는 색을 곱하고, 윗옷·머리는 어두움~밝음을 고른 색의 그늘~빛으로 바꿈
// - 그림은 앱 안의 파일(public/avatars)에서만 읽음. 바깥으로 보내는 것 없음
import { avatarOption } from '../engine/avatar.js';

const HAIR = ['short', 'part', 'curly', 'bob', 'long', 'pony'];
export const PAINT_BOX = {
  portrait: [240, 240], work: [300, 400], sleep: [300, 400], seated: [300, 400],
  // 걷기: walk = 앞모습, back = 뒷모습(둘 다 다리만 좌우로 뒤집어 두 걸음), side = 오른쪽으로 가는 옆모습(왼쪽은 화면에서 뒤집음)
  walk1: [300, 400], walk2: [300, 400], back1: [300, 400], back2: [300, 400], side1: [300, 400], side2: [300, 400],
};
const SOURCE = { walk1: 'walk', walk2: 'walk', back1: 'back', back2: 'back' };
const SKIN_REF = [255, 216, 183]; // 밑그림 피부의 가운데 색

let art = null;
let version = 0;
const listeners = new Set();
export const paintVersion = () => version;
export const onPaint = (fn) => { listeners.add(fn); return () => listeners.delete(fn); };

let loading = null;
/** 앱을 열 때 한 번. 못 읽은 머리 모양은 예전 그림(avatarArt.js)으로 보임 */
export function loadPaint(base = '/') {
  loading ??= Promise.all(HAIR.map(async (h) => {
    try {
      const r = await fetch(`${base}avatars/${h}.json`);
      return r.ok ? [h, await r.json()] : null;
    } catch { return null; }
  })).then((list) => { setPaint(Object.fromEntries(list.filter(Boolean))); });
  return loading;
}
export function setPaint(next) {
  art = next;
  version += 1;
  listeners.forEach((fn) => fn());
}

const hex = (c) => [1, 3, 5].map((i) => parseInt(c.slice(i, i + 2), 16));
const mix = (rgb, amt) => rgb.map((v) => (v + ((amt < 0 ? 0 : 255) - v) * Math.abs(amt)) / 255);

/** 어두움·가운데·밝음 → 고른 색의 그늘·제 색·빛 */
function tone(id, color, [lo, mid, hi]) {
  const c = hex(color);
  const t = [mix(c, lo), mix(c, mid), mix(c, hi)];
  return `<filter id="${id}" color-interpolation-filters="sRGB"><feComponentTransfer>${['R', 'G', 'B'].map((ch, i) => `<feFunc${ch} type="table" tableValues="${t.map((x) => x[i].toFixed(3)).join(' ')}"/>`).join('')}</feComponentTransfer></filter>`;
}

function tint(id, color) {
  // 밝은 피부는 조금만 밝게 (다 밝히면 볼과 이마가 하얗게 날아감)
  const k = hex(color).map((v, i) => { const m = v / SKIN_REF[i]; return ((m > 1 ? 1 + (m - 1) * 0.6 : m)).toFixed(3); });
  return `<filter id="${id}" color-interpolation-filters="sRGB"><feColorMatrix type="matrix" values="${k[0]} 0 0 0 0 0 ${k[1]} 0 0 0 0 0 ${k[2]} 0 0 0 0 0 1 0"/></filter>`;
}

const RIM = { round: ['#2f2a2c', 1.9], square: ['#2f2a2c', 2.1], thin: ['#c39a45', 1.5] };
/** 안경: eye = [두 눈 가운데 x, y, 눈 사이] (옆모습은 [눈 x, y, 0]). 32칸짜리 얼굴에 맞춰 그리고 얼굴 크기만큼 키움 */
function glasses(kind, eye) {
  const rim = RIM[kind];
  if (!rim || !eye) return '';
  const [x, y, gap] = eye;
  const side = !gap;
  const k = side ? 1 : gap / 32.6;
  const square = kind === 'square';
  const lens = side
    ? (square ? '<rect x="-6" y="-9.5" width="12" height="18" rx="3"/>' : '<ellipse rx="6.6" ry="10"/>')
    : [-16.3, 16.3].map((cx) => (square ? `<rect x="${cx - 11.5}" y="-9" width="23" height="18.5" rx="4.5"/>` : `<circle cx="${cx}" cy="0" r="11"/>`)).join('');
  const arms = side ? '<path d="M-6,-2 L-26,1"/>' : `<path d="M-5,-1.5 Q0,-4 5,-1.5 M${square ? -28 : -27.3},-2 L-37,-3.5 M${square ? 28 : 27.3},-2 L37,-3.5"/>`;
  return `<g transform="translate(${x} ${y}) scale(${k.toFixed(3)})"><g fill="#fff" opacity=".16">${lens}</g><g fill="none" stroke="${rim[0]}" stroke-width="${rim[1]}" stroke-linecap="round">${lens}${arms}</g></g>`;
}

// 버스 의자 (앉은 모습 뒤)
const SEAT = '<defs><linearGradient id="se" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#3d72c9"/><stop offset="1" stop-color="#1f4a9c"/></linearGradient></defs>'
  + '<rect x="70" y="142" width="160" height="150" rx="24" fill="url(#se)"/><rect x="80" y="152" width="140" height="126" rx="17" fill="#fff" opacity=".12"/>'
  + '<rect x="62" y="282" width="176" height="34" rx="16" fill="#183c82"/><rect x="62" y="280" width="176" height="24" rx="12" fill="#2f62b8"/>';

/** SVG 글 한 장. 밑그림이 아직 없으면 null */
export function paintSvg(a, pose) {
  const src = SOURCE[pose] ?? pose;
  const p = art?.[a.hair]?.[src];
  if (!p) return null;
  const [w, h] = PAINT_BOX[pose];
  const hairColor = avatarOption('hairColor', a.hairColor).color;
  const img = (k, f) => `<image href="data:image/webp;base64,${p[k]}" width="${w}" height="${h}"${f ? ` filter="url(#${f})"` : ''}/>`;
  let body = img('base') + img('skin', 's');
  if (pose === 'walk2' || pose === 'back2') { // 손 아래(다리)만 좌우로 뒤집어 다른 발을 내딛게
    const y = p.flip;
    const fade = (id, [c0, c1]) => `<linearGradient id="${id}g" gradientUnits="userSpaceOnUse" x1="0" x2="0" y1="${y}" y2="${y + 8}"><stop offset="0" stop-color="${c0}"/><stop offset="1" stop-color="${c1}"/></linearGradient><mask id="${id}" maskUnits="userSpaceOnUse" x="0" y="0" width="300" height="400"><rect width="300" height="400" fill="url(#${id}g)"/></mask>`;
    body = `<clipPath id="up"><rect width="300" height="${y + 8}"/></clipPath>${fade('dn', ['#000', '#fff'])}<g clip-path="url(#up)">${body}</g><g mask="url(#dn)"><g transform="translate(300 0) scale(-1 1)">${body}</g></g>`;
  }
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${w * 2}" height="${h * 2}" viewBox="0 0 ${w} ${h}"><defs>`
    + tint('s', avatarOption('skin', a.skin).color)
    + tone('t', avatarOption('top', a.top).color, pose === 'sleep' ? [0, 0.42, 0.86] : [-0.42, 0, 0.26])
    + tone('h', hairColor, [-0.5, 0.05, 0.36])
    + '</defs>'
    + (pose === 'portrait' ? '' : '<ellipse cx="150" cy="388" rx="54" ry="7.5" fill="#1b2430" opacity=".16"/>')
    + (pose === 'seated' ? SEAT : '')
    + body + img('top', 't') + glasses(a.glasses, p.eye) + img('hair', 'h')
    + '</svg>';
}
