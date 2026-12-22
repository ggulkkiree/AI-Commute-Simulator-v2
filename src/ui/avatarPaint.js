// 캐릭터 그림 (2026-12-22, 선생님 요청으로 새 디자인): 나노바나나로 그린 밑그림을 층으로 나눠 색만 갈아끼움
// - 층: base(눈·흰 티·바지·신발) → skin → top(윗옷) → 안경 → hair. 만드는 도구는 scripts/avatar/split_layers.py
// - 피부는 색을 곱하고(볼 빨간색이 남음), 윗옷·머리는 어두움~밝음을 고른 색의 그늘~빛으로 바꿈
// - 그림은 앱 안의 파일(public/avatars)에서만 읽음. 바깥으로 보내는 것 없음
import { avatarOption } from '../engine/avatar.js';

const HAIR = ['short', 'part', 'curly', 'bob', 'long', 'pony'];
export const PAINT_BOX = {
  portrait: [240, 240], work: [300, 400], sleep: [300, 400], seated: [300, 400],
  // 걷기: 출근복 그림에서 다리만 번갈아 올림 (1·2 = 왼발·오른발). back = 뒷모습
  walk1: [300, 400], walk2: [300, 400], back1: [300, 400], back2: [300, 400],
};
const SOURCE = { walk1: 'work', walk2: 'work', back1: 'work', back2: 'work' };
// 안경 자리: [왼눈 x, 오른눈 x, y, 테 반지름] — 옆모습은 렌즈 하나
const EYES = {
  portrait: [88.4, 150.8, 130.5, 21], work: [125.5, 172, 96, 15], sleep: [126.2, 171.6, 96, 15], seated: [127.4, 173.4, 107, 15],
};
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

function tint(id, color) {
  // 밝은 피부는 조금만 밝게 (다 밝히면 볼과 이마가 하얗게 날아감)
  const k = hex(color).map((v, i) => { const m = (v * 0.93) / SKIN_REF[i]; return (m > 1 ? 1 + (m - 1) * 0.6 : m).toFixed(3); });
  return `<filter id="${id}" color-interpolation-filters="sRGB"><feColorMatrix type="matrix" values="${k[0]} 0 0 0 0 0 ${k[1]} 0 0 0 0 0 ${k[2]} 0 0 0 0 0 1 0"/></filter>`;
}

function glasses(kind, eyes) {
  if (kind === 'none' || !eyes) return '';
  const [x0, x1, y, r] = eyes;
  const s = r / 15;
  const line = { round: ['#2f2a2c', 2.6], square: ['#2f2a2c', 3], thin: ['#c39a45', 1.8] }[kind];
  if (!line) return '';
  const [color, w] = line;
  const lens = (x) => (kind === 'square'
    ? `<rect x="${x - r * 1.05}" y="${y - r * 0.82}" width="${r * 2.1}" height="${r * 1.66}" rx="${r * 0.36}"/>`
    : `<circle cx="${x}" cy="${y}" r="${r}"/>`);
  const e = r * (kind === 'square' ? 1.05 : 1);
  const arms = `<path d="M${x0 + e},${y - r * 0.12} Q${(x0 + x1) / 2},${y - r * 0.42} ${x1 - e},${y - r * 0.12} M${x0 - e},${y - r * 0.15} L${x0 - e - r * 0.75},${y - r * 0.3} M${x1 + e},${y - r * 0.15} L${x1 + e + r * 0.75},${y - r * 0.3}"/>`;
  const all = (extra) => `<g fill="none" stroke-linecap="round" ${extra}>${lens(x0)}${lens(x1)}${arms}</g>`;
  return `<g fill="#fff" opacity=".13">${lens(x0)}${lens(x1)}</g>`
    + all(`stroke="#3a1f12" stroke-opacity=".18" stroke-width="${(w + 1.2) * s}" transform="translate(0 ${1.6 * s})"`)
    + all(`stroke="${color}" stroke-width="${w * s}"`)
    + all(`stroke="#fff" stroke-opacity=".28" stroke-width="${w * 0.3 * s}" transform="translate(0 ${-0.5 * s})"`);
}

// 표정 (2026-12-22, 선생님 '얼굴이 너무 단호해 보여'): 가늘고 둥근 눈썹 + 웃는 입. 얼굴 그림(240×240) 자리에 그리고 전신은 줄여서 얹음
const FACE_AT = { portrait: '', work: 'translate(148.7 96) scale(.744) translate(-119.6 -130.2)', seated: 'translate(150.3 106.7) scale(.744) translate(-119.6 -130.2)' };
FACE_AT.sleep = FACE_AT.work;
function smile(at, hairColor) {
  const brow = `rgb(${hex(hairColor).map((v, i) => Math.round(v * 0.62 + [74, 48, 38][i] * 0.38)).join(',')})`;
  return `<g transform="${at}"><radialGradient id="bl"><stop offset="0" stop-color="#ff7466" stop-opacity=".34"/><stop offset="1" stop-color="#ff7466" stop-opacity="0"/></radialGradient><g fill="url(#bl)"><ellipse cx="75" cy="153" rx="19" ry="13"/><ellipse cx="164" cy="153" rx="19" ry="13"/></g>`
    + `<g fill="none" stroke="${brow}" stroke-width="4" stroke-linecap="round"><path d="M75,105.5 Q85,97.5 99.5,101.5"/><path d="M164.2,105.5 Q154.2,97.5 139.7,101.5"/></g>`
    + '<path d="M105,164.4 Q119.6,168.6 134.2,164.4 Q131.6,178.4 119.6,178.4 Q107.6,178.4 105,164.4 Z" fill="#8d3a36"/>'
    + '<path d="M107.6,165.4 Q119.6,168.6 131.6,165.4 Q130,170.6 119.6,170.6 Q109.2,170.6 107.6,165.4 Z" fill="#fff"/>'
    + '<path d="M111.8,176.2 Q119.6,171.6 127.4,176.2 Q124.2,178.4 119.6,178.4 Q115,178.4 111.8,176.2 Z" fill="#f08c85"/>'
    + '<g fill="none" stroke="#a5533f" stroke-width="1.7" stroke-linecap="round" opacity=".75"><path d="M102.8,162.6 Q103.4,164.6 105.4,165"/><path d="M136.4,162.6 Q135.8,164.6 133.8,165"/></g></g>';
}

// 버스 의자 (앉은 모습 뒤)
const SEAT = '<defs><linearGradient id="se" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#7ea6dc"/><stop offset="1" stop-color="#4f7bb8"/></linearGradient></defs>'
  + '<rect x="62" y="168" width="176" height="140" rx="26" fill="url(#se)"/><rect x="74" y="180" width="152" height="112" rx="18" fill="#fff" opacity=".12"/>'
  + '<rect x="54" y="286" width="192" height="42" rx="18" fill="#46709f"/><rect x="54" y="284" width="192" height="30" rx="15" fill="#6d97d0"/>';

// 뒷모습의 머리: 얼굴 자리를 머리카락으로 덮음 (짧은 머리는 목덜미가 보임)
const NAPE = {
  short: 131, part: 130, curly: 130, bob: 150, long: 204, pony: 130,
};
function backHead(hair, skin) {
  const y = NAPE[hair];
  const wide = y > 140 ? 44 : 40;
  return `<ellipse cx="149" cy="134" rx="17" ry="11" fill="${skin}"/>`
    + `<g filter="url(#h)"><path d="M104,82 C104,48 122,32 149,32 C176,32 194,48 194,82 C195,104 ${149 + wide + 4},${y - 16} ${149 + wide - 6},${y - 4} C${149 + 18},${y + 5} ${149 - 18},${y + 5} ${149 - wide + 6},${y - 4} C${149 - wide - 4},${y - 16} 103,104 104,82 Z" fill="url(#hb)"/>`
    + `<path d="M128,60 C124,82 126,${y - 26} 130,${y - 8} M149,54 C148,80 149,${y - 24} 149,${y - 6} M170,60 C174,82 172,${y - 26} 168,${y - 8}" fill="none" stroke="#3c3c3c" stroke-opacity=".35" stroke-width="2.4" stroke-linecap="round"/>`
    + (hair === 'pony' ? '<path d="M138,42 C126,70 130,120 148,160 C166,122 172,70 160,42 Z" fill="url(#hb)"/>' : '')
    + '</g>';
}
const BACK_DEFS = '<radialGradient id="hb" cx=".42" cy=".28" r=".8"><stop offset="0" stop-color="#b4b4b4"/><stop offset=".5" stop-color="#808080"/><stop offset="1" stop-color="#3a3a3a"/></radialGradient>'
  + '<linearGradient id="tb" x1="0" x2="1" y1="0" y2="0"><stop offset="0" stop-color="#6e6e6e"/><stop offset=".5" stop-color="#929292"/><stop offset="1" stop-color="#6e6e6e"/></linearGradient>'
  + '<clipPath id="be"><rect x="60" y="60" width="47" height="80"/><rect x="191" y="60" width="50" height="80"/><rect x="60" y="225" width="180" height="90"/></clipPath>';

/** SVG 글 한 장. 밑그림이 아직 없으면 null */
export function paintSvg(a, pose) {
  const p = art?.[a.hair]?.[SOURCE[pose] ?? pose];
  if (!p) return null;
  const [w, h] = PAINT_BOX[pose];
  const top = avatarOption('top', a.top).color;
  const lift = a.hair === 'pony' && pose !== 'portrait' && pose !== 'seated' ? 6 : 0; // 묶은 머리는 꼭대기까지 보이게 6만큼 내려 그림
  const img = (k, f) => `<image${lift ? ` y="-${lift}"` : ''} href="data:image/webp;base64,${p[k]}" width="${w}" height="${h}"${f ? ` filter="url(#${f})"` : ''}/>`;
  const back = pose.startsWith('back');
  const skinColor = avatarOption('skin', a.skin).color;
  let base = img('base');
  if (SOURCE[pose]) {
    const up = pose.endsWith('1') ? [-11, 0] : [0, -11];
    const leg = (side, dy) => `<g clip-path="url(#l${side})" transform="translate(0 ${dy})">${img('base')}</g>`;
    base = `<clipPath id="l0"><rect x="60" y="276" width="89" height="124"/></clipPath><clipPath id="l1"><rect x="149" y="276" width="90" height="124"/></clipPath>`
      + `<clipPath id="lb"><rect y="${back ? 262 : 0}" width="300" height="${back ? 16 : 278}"/></clipPath>`
      + leg(0, up[0]) + leg(1, up[1]) + `<g clip-path="url(#lb)">${img('base')}</g>`;
  }
  const body = back
    ? `${BACK_DEFS}${base}<g clip-path="url(#be)">${img('skin', 's')}</g>${img('top', 't')}`
      + '<g filter="url(#t)"><path d="M112,152 C118,143 134,140 149,140 C164,140 180,143 186,152 L190,272 C170,277 128,277 108,272 Z" fill="url(#tb)"/></g>'
      + backHead(a.hair, skinColor) + img('hair', 'h')
    : base + img('skin', 's') + smile(FACE_AT[SOURCE[pose] ?? pose], avatarOption('hairColor', a.hairColor).color) + img('top', 't') + glasses(a.glasses, EYES[SOURCE[pose] ?? pose]) + img('hair', 'h');
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${w * 2}" height="${h * 2}" viewBox="0 0 ${w} ${h}"><defs>`
    + tint('s', avatarOption('skin', a.skin).color)
    + tone('t', top, pose === 'sleep' ? [0, 0.42, 0.86] : [-0.42, 0, 0.26])
    + tone('h', avatarOption('hairColor', a.hairColor).color, [-0.5, 0.05, 0.36])
    + '</defs>'
    + (pose === 'portrait' ? '' : `<ellipse cx="150" cy="388" rx="56" ry="7.5" fill="#1b2430" opacity=".16"/>`)
    + (pose === 'seated' ? SEAT : '')
    + (lift ? `<g transform="translate(0 ${lift})">${body}</g>` : body)
    + '</svg>';
}
