// 캐릭터 그림: 나노바나나로 그린 밑그림을 귀엽게(큰 머리·짧은 몸, 2026-12-23) 줄이고 층으로 나눠 색만 갈아끼움
// - 층: base(흰 티·바지·신발) → skin(목·손) → top(윗옷) → head(맨얼굴) → 눈·코·입 → 안경 → hair. 만드는 도구는 scripts/avatar/split_layers.py
// - 피부는 색을 곱하고, 윗옷·머리는 어두움~밝음을 고른 색의 그늘~빛으로 바꿈
// - 그림은 앱 안의 파일(public/avatars)에서만 읽음. 바깥으로 보내는 것 없음
import { avatarOption } from '../engine/avatar.js';

const HAIR = ['short', 'part', 'curly', 'bob', 'long', 'pony'];
export const PAINT_BOX = {
  portrait: [240, 240], work: [300, 400], sleep: [300, 400], seated: [300, 400],
  // 걷기: walk = 앞모습(출근복 그림에서 다리만 번갈아 올림), back = 뒷모습(다리만 좌우로 뒤집어 두 걸음), side = 오른쪽으로 가는 옆모습(왼쪽은 화면에서 뒤집음)
  walk1: [300, 400], walk2: [300, 400], back1: [300, 400], back2: [300, 400], side1: [300, 400], side2: [300, 400],
};
const SOURCE = { walk1: 'work', walk2: 'work', back1: 'back', back2: 'back' };
// 두 눈 가운데 자리 (턱은 58 아래, 눈 사이 80 — 얼굴 그림과 전신의 얼굴 크기가 같음)
const FACE = { portrait: [120, 148], work: [150, 167], sleep: [150, 167], seated: [150, 175] };
const SKIN_REF = [224, 174, 141]; // 밑그림 피부의 가운데 색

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

function tint(id, color, light = 1) {
  // 밝은 피부는 조금만 밝게 (다 밝히면 볼과 이마가 하얗게 날아감)
  const k = hex(color).map((v, i) => { const m = (v * 0.93) / SKIN_REF[i]; return ((m > 1 ? 1 + (m - 1) * 0.6 : m) * light).toFixed(3); });
  return `<filter id="${id}" color-interpolation-filters="sRGB"><feColorMatrix type="matrix" values="${k[0]} 0 0 0 0 0 ${k[1]} 0 0 0 0 0 ${k[2]} 0 0 0 0 0 1 0"/></filter>`;
}

// 얼굴 (2026-12-23, 선생님 '차라리 귀여운 걸로'): 반짝이는 동그란 눈, 발그레한 볼, 작게 웃는 입. 원점 = 두 눈 가운데
const FACE_DEFS = '<radialGradient id="bl"><stop offset="0" stop-color="#ff7d80" stop-opacity=".62"/><stop offset=".55" stop-color="#ff7d80" stop-opacity=".36"/><stop offset="1" stop-color="#ff7d80" stop-opacity="0"/></radialGradient>'
  + '<linearGradient id="ey" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#23140f"/><stop offset=".6" stop-color="#3a211a"/><stop offset="1" stop-color="#7a4a35"/></linearGradient>';
const eye = (x, y, rx, ry) => `<ellipse cx="${x}" cy="${y}" rx="${rx}" ry="${ry}" fill="url(#ey)"/>`
  + `<ellipse cx="${x - rx * 0.3}" cy="${y - ry * 0.4}" rx="${rx * 0.4}" ry="${rx * 0.44}" fill="#fff"/><circle cx="${x + rx * 0.36}" cy="${y + ry * 0.4}" r="${rx * 0.18}" fill="#fff" opacity=".85"/>`;
const brows = (hairColor, d) => `<path d="${d}" fill="none" stroke="rgb(${hex(hairColor).map((v, i) => Math.round(v * 0.62 + [74, 48, 38][i] * 0.38)).join(',')})" stroke-width="3.5" stroke-linecap="round"/>`;
function frontFace([x, y], hairColor) {
  return `<g transform="translate(${x} ${y})"><g fill="url(#bl)"><ellipse cx="-50" cy="21" rx="19" ry="13"/><ellipse cx="50" cy="21" rx="19" ry="13"/></g>`
    + brows(hairColor, 'M-48,-23 Q-41,-28.5 -32.5,-26 M48,-23 Q41,-28.5 32.5,-26')
    + eye(-40, 0, 9.6, 12.6) + eye(40, 0, 9.6, 12.6)
    + '<ellipse cx="0" cy="11.5" rx="3.6" ry="2.4" fill="#c9694f" opacity=".5"/>'
    + '<path d="M-10.5,20.5 Q0,23.5 10.5,20.5 Q9.5,34.5 0,34.5 Q-9.5,34.5 -10.5,20.5 Z" fill="#94383a"/>'
    + '<path d="M-7,30.6 Q0,24.6 7,30.6 Q4.4,34.5 0,34.5 Q-4.4,34.5 -7,30.6 Z" fill="#ff8f8f"/></g>';
}
const sideFace = (hairColor) => '<ellipse cx="203" cy="188" rx="15" ry="12" fill="url(#bl)"/>'
  + brows(hairColor, 'M207,143.5 Q213,138.5 219.5,141') + eye(214, 167, 6.8, 12.4)
  + '<path d="M217,191 Q222,198 230,194.5" fill="none" stroke="#94383a" stroke-width="2.8" stroke-linecap="round"/>';

const RIM = { round: ['#2f2a2c', 3], square: ['#2f2a2c', 3.4], thin: ['#c39a45', 2.2] };
function frontGlasses(kind, [x, y]) {
  const rim = RIM[kind];
  if (!rim) return '';
  const lens = [-40, 40].map((cx) => (kind === 'square'
    ? `<rect x="${cx - 22}" y="-18" width="44" height="36" rx="8"/>`
    : `<circle cx="${cx}" cy="0" r="21"/>`)).join('');
  const e = kind === 'square' ? 22 : 21;
  const arms = `<path d="M${e - 40},-3 Q0,-9 ${40 - e},-3 M${-40 - e},-4 L-72,-8 M${40 + e},-4 L72,-8"/>`;
  return `<g transform="translate(${x} ${y})"><g fill="#fff" opacity=".14">${lens}</g><g fill="none" stroke="${rim[0]}" stroke-width="${rim[1]}" stroke-linecap="round">${lens}${arms}</g></g>`;
}
// 옆모습 안경: 렌즈 하나와 귀로 가는 다리
function sideGlasses(kind) {
  const rim = RIM[kind];
  if (!rim) return '';
  const lens = kind === 'square' ? '<rect x="202" y="149" width="24" height="35" rx="6"/>' : '<ellipse cx="214" cy="167" rx="12" ry="19"/>';
  return `<g fill="#fff" opacity=".14">${lens}</g><g fill="none" stroke="${rim[0]}" stroke-width="${rim[1]}" stroke-linecap="round">${lens}<path d="M202,163 L160,168"/></g>`;
}

// 버스 의자 (앉은 모습 뒤)
const SEAT = '<defs><linearGradient id="se" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#7ea6dc"/><stop offset="1" stop-color="#4f7bb8"/></linearGradient></defs>'
  + '<rect x="58" y="200" width="184" height="140" rx="28" fill="url(#se)"/><rect x="70" y="212" width="160" height="112" rx="20" fill="#fff" opacity=".12"/>'
  + '<rect x="50" y="318" width="200" height="38" rx="18" fill="#46709f"/><rect x="50" y="316" width="200" height="27" rx="13.5" fill="#6d97d0"/>';

// 출근 가방 (앞모습 그림의 가방과 같은 갈색). 그림이 짧아진 만큼 같이 줄임
const BAG = {
  back: '<g transform="translate(-6 104) scale(1.04 .77)"><path d="M181,151 Q150,206 110,252" fill="none" stroke="#4a3329" stroke-width="4.5" stroke-linecap="round"/><rect x="93" y="243" width="28" height="31" rx="7" fill="#3f2b23"/><path d="M93,250 Q93,243 100,243 H114 Q121,243 121,250 V258 Q107,265 93,258 Z" fill="#553c30"/><circle cx="107" cy="260" r="1.8" fill="#c9a26a"/></g>',
  side: '<path transform="translate(-6 104) scale(1.04 .77)" d="M150,152 Q176,176 185,218" fill="none" stroke="#4a3329" stroke-width="4.5" stroke-linecap="round"/>',
};

/** SVG 글 한 장. 밑그림이 아직 없으면 null */
export function paintSvg(a, pose) {
  const src = SOURCE[pose] ?? pose;
  const p = art?.[a.hair]?.[src];
  if (!p) return null;
  const [w, h] = PAINT_BOX[pose];
  const hairColor = avatarOption('hairColor', a.hairColor).color;
  const img = (k, f) => `<image href="data:image/webp;base64,${p[k]}" width="${w}" height="${h}"${f ? ` filter="url(#${f})"` : ''}/>`;
  const kind = pose.startsWith('back') ? 'back' : pose.startsWith('side') ? 'side' : null;
  let base = img('base');
  let skin = img('skin', 's');
  if (pose.startsWith('walk')) {
    const up = pose === 'walk1' ? [-9, 0] : [0, -9];
    const leg = (side, dy) => `<g clip-path="url(#l${side})" transform="translate(0 ${dy})">${img('base')}</g>`;
    base = '<clipPath id="l0"><rect x="60" y="322" width="89" height="78"/></clipPath><clipPath id="l1"><rect x="149" y="322" width="90" height="78"/></clipPath><clipPath id="lb"><rect width="300" height="324"/></clipPath>'
      + leg(0, up[0]) + leg(1, up[1]) + `<g clip-path="url(#lb)">${img('base')}</g>`;
  } else if (pose === 'back2') { // 바지 아래만 좌우로 뒤집음
    const fade = (id, y, [c0, c1]) => `<linearGradient id="${id}g" gradientUnits="userSpaceOnUse" x1="0" x2="0" y1="${y}" y2="${y + 8}"><stop offset="0" stop-color="${c0}"/><stop offset="1" stop-color="${c1}"/></linearGradient><mask id="${id}" maskUnits="userSpaceOnUse" x="0" y="0" width="300" height="400"><rect width="300" height="400" fill="url(#${id}g)"/></mask>`;
    const flip = (part, y, id) => fade(`${id}b`, y, ['#000', '#fff']) + fade(`${id}a`, y + 5, ['#fff', '#000'])
      + `<g mask="url(#${id}a)">${part}</g><g mask="url(#${id}b)"><g transform="translate(300 0) scale(-1 1)">${part}</g></g>`;
    base = flip(base, 319, 'f');
    skin = flip(skin, 336, 'g');
  }
  const face = kind === 'back' ? '' : kind === 'side'
    ? sideFace(hairColor) + sideGlasses(a.glasses)
    : frontFace(FACE[src], hairColor) + frontGlasses(a.glasses, FACE[src]);
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${w * 2}" height="${h * 2}" viewBox="0 0 ${w} ${h}"><defs>${FACE_DEFS}`
    + tint('s', avatarOption('skin', a.skin).color, kind ? 1.07 : 1) // 옆·뒷모습 밑그림은 피부가 조금 어두움
    + tone('t', avatarOption('top', a.top).color, pose === 'sleep' ? [0, 0.42, 0.86] : [-0.42, 0, 0.26])
    + tone('h', hairColor, [-0.5, 0.05, 0.36])
    + '</defs>'
    + (pose === 'portrait' ? '' : '<ellipse cx="150" cy="388" rx="60" ry="7.5" fill="#1b2430" opacity=".16"/>')
    + (pose === 'seated' ? SEAT : '')
    + base + skin + img('top', 't') + (BAG[kind] ?? '') + img('head', 's') + face + img('hair', 'h')
    + '</svg>';
}
