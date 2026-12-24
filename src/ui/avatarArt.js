// 커스텀 캐릭터 그림. 보통은 새 그림(avatarPaint.js, 2026-12-22)을 쓰고, 아래 종이인형 SVG는 그림 파일을 못 읽었을 때만
// 같은 머리(head) 부품을 4가지 모습에 그대로 겹쳐서 늘 같은 얼굴이 되게 한다.
//   portrait = 얼굴(정사각형), work = 출근복 서 있기, sleep = 잠옷 서 있기, seated = 버스에 앉기 (모두 3:4)
// 결과는 SVG 글(avatarSvg) 또는 data URL(avatarUrl). <img>·SVG <image>·캔버스 어디서나 그대로 쓴다.
// 바깥 서버로 아무것도 보내지 않음 (그림은 기기 안에서 만듦)
import { avatarOption, normalizeAvatar } from '../engine/avatar.js';
import { PAINT_BOX, paintSvg, paintVersion } from './avatarPaint.js';

// ── 색 도우미 ──
const hex = (c) => [1, 3, 5].map((i) => parseInt(c.slice(i, i + 2), 16));
const toHex = (rgb) => `#${rgb.map((v) => Math.max(0, Math.min(255, Math.round(v))).toString(16).padStart(2, '0')).join('')}`;
/** amt < 0 = 어둡게, amt > 0 = 밝게 (0~1) */
export function shade(c, amt) {
  const t = amt < 0 ? 0 : 255;
  const p = Math.abs(amt);
  return toHex(hex(c).map((v) => v + (t - v) * p));
}

const LINE = 'stroke-linejoin="round" stroke-linecap="round"';
const fillStroke = (fill, w = 2.2, amt = -0.32) => `fill="${fill}" stroke="${shade(fill, amt)}" stroke-width="${w}" ${LINE}`;

// ── 머리(얼굴+머리카락). 원점 = 얼굴 가운데, 얼굴 폭 ≈ 72, 정수리 ≈ -62, 턱 ≈ 45 ──
function hairBack(style, c) {
  const f = fillStroke(c, 2.2, -0.35);
  switch (style) {
    case 'curly': {
      const dots = [[0, -44, 22], [-22, -40, 18], [22, -40, 18], [-36, -22, 14], [36, -22, 14], [-12, -54, 16], [14, -54, 16], [-40, -6, 10], [40, -6, 10]];
      return `<g ${f}>${dots.map(([x, y, r]) => `<circle cx="${x}" cy="${y}" r="${r}"/>`).join('')}</g><g fill="${c}">${dots.map(([x, y, r]) => `<circle cx="${x}" cy="${y}" r="${r - 1.6}"/>`).join('')}</g>`;
    }
    case 'bob':
      return `<path ${f} d="M-46,-8 C-50,-50 -22,-64 0,-64 C22,-64 50,-50 46,-8 L47,30 C42,38 30,38 26,31 L-26,31 C-30,38 -42,38 -47,30 Z"/>`;
    case 'long':
      return `<path ${f} d="M-45,-10 C-50,-52 -22,-64 0,-64 C22,-64 50,-52 45,-10 C47,20 50,50 54,80 C34,90 -34,90 -54,80 C-50,50 -47,20 -45,-10 Z"/>`;
    case 'pony':
      return `<path ${f} d="M30,-40 C52,-40 60,-14 56,12 C54,30 58,46 50,62 C44,46 40,28 40,10 C40,-8 36,-22 26,-30 Z"/>`
        + `<path ${f} d="M-42,-8 C-46,-46 -22,-62 0,-62 C22,-62 46,-46 42,-8 Z"/>`;
    case 'part':
    case 'short':
    default:
      return `<path ${f} d="M-41,-4 C-46,-44 -22,-62 0,-62 C22,-62 46,-44 41,-4 Z"/>`;
  }
}

function hairFront(style, c) {
  const f = fillStroke(c, 2, -0.35);
  const hl = shade(c, 0.28);
  switch (style) {
    case 'short':
      return `<path ${f} d="M-39,-4 C-41,-40 -20,-58 2,-58 C24,-58 42,-42 39,-4 C35,-18 29,-26 20,-30 C14,-22 4,-22 -2,-30 C-8,-22 -20,-22 -24,-30 C-31,-24 -36,-16 -39,-4 Z"/>`
        + `<path fill="none" stroke="${hl}" stroke-width="3" ${LINE} d="M-18,-48 C-8,-53 6,-53 16,-48"/>`;
    case 'part':
      return `<path ${f} d="M-39,-2 C-42,-42 -20,-59 2,-59 C26,-59 43,-42 39,-2 C37,-18 32,-28 22,-33 C8,-27 -10,-30 -14,-46 C-20,-34 -29,-20 -39,-2 Z"/>`
        + `<path fill="none" stroke="${shade(c, -0.35)}" stroke-width="2" ${LINE} d="M-14,-46 C-13,-52 -12,-56 -10,-58"/>`
        + `<path fill="none" stroke="${hl}" stroke-width="3" ${LINE} d="M2,-50 C12,-51 22,-46 28,-40"/>`;
    case 'curly': {
      const dots = [[-27, -30, 11], [-13, -36, 12], [3, -37, 12], [19, -33, 11], [31, -24, 9], [-35, -18, 8]];
      return `<g ${f}>${dots.map(([x, y, r]) => `<circle cx="${x}" cy="${y}" r="${r}"/>`).join('')}</g><g fill="${c}">${dots.map(([x, y, r]) => `<circle cx="${x}" cy="${y}" r="${r - 1.5}"/>`).join('')}</g>`
        + `<g fill="none" stroke="${hl}" stroke-width="2.4" ${LINE}><path d="M-17,-42 q4,-3 8,0"/><path d="M0,-44 q4,-3 8,0"/></g>`;
    }
    case 'bob':
      return `<path ${f} d="M-41,-4 C-43,-44 -20,-59 0,-59 C20,-59 43,-44 41,-4 C38,-12 36,-18 33,-22 C20,-20 -20,-20 -33,-22 C-36,-18 -38,-12 -41,-4 Z"/>`
        + `<path ${f} d="M-46,-12 C-44,4 -42,20 -42,31 L-35,31 C-36,16 -37,2 -37,-12 Z"/><path ${f} d="M46,-12 C44,4 42,20 42,31 L35,31 C36,16 37,2 37,-12 Z"/>`
        + `<path fill="none" stroke="${hl}" stroke-width="3" ${LINE} d="M-20,-50 C-6,-55 10,-55 22,-49"/>`;
    case 'long':
      return `<path ${f} d="M-40,-2 C-43,-44 -20,-60 0,-60 C20,-60 43,-44 40,-2 C36,-20 26,-32 4,-36 C2,-40 1,-46 0,-54 C-1,-46 -2,-40 -4,-36 C-26,-32 -36,-20 -40,-2 Z"/>`
        + `<path ${f} d="M-44,-14 C-42,14 -44,40 -48,62 L-38,60 C-36,36 -36,10 -37,-14 Z"/><path ${f} d="M44,-14 C42,14 44,40 48,62 L38,60 C36,36 36,10 37,-14 Z"/>`
        + `<path fill="none" stroke="${hl}" stroke-width="3" ${LINE} d="M-26,-46 C-18,-52 -8,-55 -2,-55"/>`;
    case 'pony':
      return `<path ${f} d="M-39,-2 C-42,-42 -20,-59 2,-59 C26,-59 43,-42 39,-4 C34,-20 24,-30 8,-32 C-8,-32 -24,-26 -39,-2 Z"/>`
        + `<circle cx="34" cy="-36" r="5" fill="${shade(c, 0.45)}" stroke="${shade(c, -0.3)}" stroke-width="1.6"/>`
        + `<path fill="none" stroke="${hl}" stroke-width="3" ${LINE} d="M-14,-50 C-2,-54 12,-53 22,-48"/>`;
    default:
      return '';
  }
}

function glassesSvg(kind) {
  switch (kind) {
    case 'round':
      return `<g fill="rgba(255,255,255,.18)" stroke="#2d2a2e" stroke-width="2.4"><circle cx="-14" cy="3" r="11"/><circle cx="14" cy="3" r="11"/></g><path d="M-3,2 Q0,-1 3,2 M-25,1 L-36,-2 M25,1 L36,-2" fill="none" stroke="#2d2a2e" stroke-width="2.2" ${LINE}/>`;
    case 'square':
      return `<g fill="rgba(255,255,255,.18)" stroke="#2d2a2e" stroke-width="2.6"><rect x="-26" y="-6" width="22" height="17" rx="4"/><rect x="4" y="-6" width="22" height="17" rx="4"/></g><path d="M-4,1 Q0,-2 4,1 M-26,0 L-36,-3 M26,0 L36,-3" fill="none" stroke="#2d2a2e" stroke-width="2.4" ${LINE}/>`;
    case 'thin':
      return `<g fill="rgba(255,255,255,.15)" stroke="#b08a3e" stroke-width="1.6"><ellipse cx="-14" cy="3" rx="11" ry="9.5"/><ellipse cx="14" cy="3" rx="11" ry="9.5"/></g><path d="M-3,1 Q0,-1.5 3,1 M-25,1 L-36,-2 M25,1 L36,-2" fill="none" stroke="#b08a3e" stroke-width="1.6" ${LINE}/>`;
    default:
      return '';
  }
}

function face(skin, hairC) {
  const line = shade(skin, -0.3);
  const brow = shade(hairC, -0.1);
  return `<ellipse cx="-36" cy="4" rx="6.5" ry="10" fill="${skin}" stroke="${line}" stroke-width="2"/>`
    + `<ellipse cx="36" cy="4" rx="6.5" ry="10" fill="${skin}" stroke="${line}" stroke-width="2"/>`
    + `<path fill="${skin}" stroke="${line}" stroke-width="2.2" ${LINE} d="M-36,-8 C-37,-40 -20,-52 0,-52 C20,-52 37,-40 36,-8 C36,14 29,31 15,41 C8,46 -8,46 -15,41 C-29,31 -36,14 -36,-8 Z"/>`
    // 눈썹
    + `<path fill="none" stroke="${brow}" stroke-width="3.2" ${LINE} d="M-21,-12 Q-14,-16 -7,-13 M7,-13 Q14,-16 21,-12"/>`
    // 눈 (검은 눈동자 + 반짝임 + 윗눈꺼풀)
    + `<g><ellipse cx="-14" cy="4" rx="4.6" ry="6" fill="#2f2420"/><ellipse cx="14" cy="4" rx="4.6" ry="6" fill="#2f2420"/>`
    + `<circle cx="-12.4" cy="1.6" r="1.7" fill="#fff"/><circle cx="15.6" cy="1.6" r="1.7" fill="#fff"/>`
    + `<path fill="none" stroke="#2f2420" stroke-width="2.2" ${LINE} d="M-20,-1.5 Q-14,-5 -8,-2 M8,-2 Q14,-5 20,-1.5"/></g>`
    // 볼·코·입
    + `<ellipse cx="-23" cy="17" rx="6.5" ry="3.8" fill="#f08f86" opacity=".32"/><ellipse cx="23" cy="17" rx="6.5" ry="3.8" fill="#f08f86" opacity=".32"/>`
    + `<path fill="none" stroke="${line}" stroke-width="2" ${LINE} d="M-1,12 Q1,16 -2,18"/>`
    + `<path fill="#fff" stroke="#9c4a42" stroke-width="2" ${LINE} d="M-8,26 Q0,34 8,26 Q0,28.5 -8,26 Z"/>`;
}

/** 머리 뒤 / 앞을 나눠서 돌려줌 (뒤 = 몸보다 먼저, 앞 = 몸 다음) */
function head(a, x, y, s) {
  const skin = avatarOption('skin', a.skin).color;
  const hc = avatarOption('hairColor', a.hairColor).color;
  const t = `transform="translate(${x} ${y}) scale(${s})"`;
  return {
    back: `<g ${t}>${hairBack(a.hair, hc)}</g>`,
    front: `<g ${t}>${face(skin, hc)}${hairFront(a.hair, hc)}${glassesSvg(a.glasses)}</g>`,
  };
}

// 왼쪽만 그리고 오른쪽은 거울로 (가운데 x = 150)
const both = (svg, cx = 150) => `${svg}<g transform="translate(${cx * 2} 0) scale(-1 1)">${svg}</g>`;

function neck(skin, cx, y0, y1, w = 9) {
  return `<path ${fillStroke(skin, 2, -0.3)} d="M${cx - w},${y0} L${cx - w},${y1} L${cx + w},${y1} L${cx + w},${y0} Z"/>`
    + `<path fill="${shade(skin, -0.12)}" d="M${cx - w},${y0 + 2} Q${cx},${y0 + 10} ${cx + w},${y0 + 2} L${cx + w},${y0 + 7} Q${cx},${y0 + 14} ${cx - w},${y0 + 7} Z"/>`;
}

// ── 출근복: 색 재킷(카디건) + 흰 셔츠 + 짙은 바지 + 갈색 구두, 어깨에 메는 가방 ──
function workBody(a) {
  const skin = avatarOption('skin', a.skin).color;
  const top = avatarOption('top', a.top).color;
  const pants = '#3a4152';
  const shoe = '#4a342a';
  const sleeve = shade(top, -0.06);
  return [
    // 다리
    both(`<path ${fillStroke(pants, 2.2, -0.35)} d="M124,196 L149,196 L147,364 L129,364 C127,300 124,250 124,196 Z"/>`),
    both(`<path ${fillStroke(shoe, 2, -0.4)} d="M128,360 L148,360 C150,366 150,372 149,378 L120,378 C118,370 122,363 128,360 Z"/>`),
    // 몸통(셔츠 → 재킷)
    `<path ${fillStroke('#ffffff', 2, -0.18)} d="M128,96 L172,96 L176,206 L124,206 Z"/>`,
    both(`<path ${fillStroke(top, 2.2)} d="M140,95 C128,96 114,99 106,104 C98,109 97,120 97,130 L100,208 L146,208 L146,150 C143,132 141,112 140,95 Z"/>`),
    both(`<path fill="#fff" stroke="#d6d6d6" stroke-width="1.6" ${LINE} d="M140,94 L150,108 L144,118 L136,100 Z"/>`),
    both(`<path fill="none" stroke="${shade(top, -0.3)}" stroke-width="2" ${LINE} d="M141,104 L134,130 L146,150"/>`),
    `<circle cx="150" cy="166" r="2.6" fill="${shade(top, -0.35)}"/><circle cx="150" cy="186" r="2.6" fill="${shade(top, -0.35)}"/>`,
    // 팔
    both(`<path ${fillStroke(sleeve, 2.2)} d="M106,104 C94,108 89,120 88,136 L84,198 L102,201 L106,146 Z"/>`),
    both(`<path ${fillStroke(skin, 2, -0.3)} d="M85,198 C82,206 85,216 93,217 C101,217 103,208 101,200 Z"/>`),
    // 가방 끈 + 가방 (오른쪽 어깨 → 왼쪽 허리)
    `<path fill="none" stroke="#5b4636" stroke-width="5" ${LINE} d="M186,104 L118,196"/>`,
    `<rect x="96" y="186" width="40" height="30" rx="6" ${fillStroke('#7a5a42', 2, -0.35)}/><path d="M100,196 L132,196" stroke="#5b4636" stroke-width="2"/>`,
    neck(skin, 150, 82, 100),
  ].join('');
}

// ── 잠옷: 옷 색을 밝게 + 물방울 무늬, 슬리퍼 ──
function sleepBody(a) {
  const skin = avatarOption('skin', a.skin).color;
  const pj = shade(avatarOption('top', a.top).color, 0.55);
  const dot = shade(avatarOption('top', a.top).color, 0.15);
  const dots = (pts) => pts.map(([x, y]) => `<circle cx="${x}" cy="${y}" r="3" fill="${dot}"/>`).join('');
  return [
    both(`<path ${fillStroke(pj, 2.2, -0.3)} d="M122,196 L149,196 L148,362 L126,362 C124,300 121,250 122,196 Z"/>`),
    both(dots([[132, 226], [140, 262], [131, 298], [139, 334]])),
    both(`<path ${fillStroke(skin, 2, -0.3)} d="M129,360 L146,360 L147,368 L128,368 Z"/>`),
    both(`<path ${fillStroke('#9fb7c9', 2, -0.35)} d="M124,366 L150,366 C152,371 152,376 150,379 L118,379 C116,373 119,368 124,366 Z"/>`),
    both(`<path ${fillStroke(pj, 2.2, -0.3)} d="M150,96 C134,96 116,99 107,104 C99,109 98,120 98,130 L102,214 L150,214 Z"/>`),
    both(dots([[118, 132], [132, 160], [116, 186], [136, 200]])),
    `<path fill="none" stroke="${shade(pj, -0.3)}" stroke-width="2" ${LINE} d="M150,104 L150,214"/>`,
    `<circle cx="150" cy="140" r="2.6" fill="#fff" stroke="${shade(pj, -0.3)}"/><circle cx="150" cy="170" r="2.6" fill="#fff" stroke="${shade(pj, -0.3)}"/><circle cx="150" cy="198" r="2.6" fill="#fff" stroke="${shade(pj, -0.3)}"/>`,
    both(`<path fill="${shade(pj, -0.12)}" stroke="${shade(pj, -0.3)}" stroke-width="2" ${LINE} d="M136,96 L150,112 L132,112 C130,104 132,99 136,96 Z"/>`),
    both(`<path ${fillStroke(pj, 2.2, -0.3)} d="M107,104 C95,108 90,120 89,136 L86,200 L104,202 L107,146 Z"/>`),
    both(`<path ${fillStroke(skin, 2, -0.3)} d="M87,200 C84,208 87,217 95,218 C103,218 105,209 103,202 Z"/>`),
    neck(skin, 150, 82, 100),
  ].join('');
}

// ── 버스에 앉기 (정면): 허벅지가 앞으로, 손은 무릎 위 ──
function seatedBody(a) {
  const skin = avatarOption('skin', a.skin).color;
  const top = avatarOption('top', a.top).color;
  const pants = '#3a4152';
  const shoe = '#4a342a';
  const sleeve = shade(top, -0.06);
  return [
    // 의자 가장자리 (엉덩이 양옆으로 보임)
    `<rect x="84" y="196" width="132" height="30" rx="10" ${fillStroke('#5d82b3', 2.2, -0.35)}/>`,
    // 아랫다리 + 구두 (무릎을 살짝 벌림)
    both(`<path ${fillStroke(pants, 2.2, -0.35)} d="M114,240 L142,240 L140,330 L120,330 Z"/>`),
    both(`<path ${fillStroke(shoe, 2, -0.4)} d="M119,326 L141,326 C143,332 143,338 142,344 L111,344 C109,336 113,329 119,326 Z"/>`),
    // 허벅지: 앞으로 나와 짧게 보임, 윗면은 밝게
    both(`<path ${fillStroke(shade(pants, 0.14), 2.2, -0.45)} d="M120,198 L150,198 L150,232 C150,246 141,252 130,252 C118,252 110,244 111,232 Z"/>`),
    both(`<path fill="none" stroke="${shade(pants, -0.3)}" stroke-width="2" ${LINE} d="M116,236 Q130,244 146,236"/>`),
    // 몸통
    `<path ${fillStroke('#ffffff', 2, -0.18)} d="M128,96 L172,96 L176,200 L124,200 Z"/>`,
    both(`<path ${fillStroke(top, 2.2)} d="M140,95 C128,96 114,99 106,104 C98,109 97,120 97,130 L102,204 L146,204 L146,150 C143,132 141,112 140,95 Z"/>`),
    both(`<path fill="#fff" stroke="#d6d6d6" stroke-width="1.6" ${LINE} d="M140,94 L150,108 L144,118 L136,100 Z"/>`),
    both(`<path fill="none" stroke="${shade(top, -0.3)}" stroke-width="2" ${LINE} d="M141,104 L134,130 L146,150"/>`),
    `<circle cx="150" cy="166" r="2.6" fill="${shade(top, -0.35)}"/><circle cx="150" cy="186" r="2.6" fill="${shade(top, -0.35)}"/>`,
    // 팔: 어깨 → 팔꿈치 → 무릎 위 손
    both(`<path ${fillStroke(sleeve, 2.2)} d="M106,104 C94,108 89,120 88,136 L89,176 C90,190 98,200 108,208 L118,222 L132,214 L120,196 C112,188 108,180 107,170 L108,140 Z"/>`),
    both(`<path ${fillStroke(skin, 2, -0.3)} d="M117,216 C114,228 121,236 131,235 C140,234 141,223 134,215 Z"/>`),
    neck(skin, 150, 82, 100),
  ].join('');
}

function portraitBody(a) {
  const skin = avatarOption('skin', a.skin).color;
  const top = avatarOption('top', a.top).color;
  return [
    neck(skin, 120, 170, 200, 15),
    `<path ${fillStroke('#ffffff', 2, -0.18)} d="M92,192 L148,192 L152,240 L88,240 Z"/>`,
    both(`<path ${fillStroke(top, 2.4)} d="M104,190 C80,192 52,198 40,208 C30,216 26,228 24,240 L120,240 L120,228 C112,214 106,202 104,190 Z"/>`, 120),
    both(`<path fill="#fff" stroke="#d6d6d6" stroke-width="2" ${LINE} d="M104,188 L119,206 L111,220 L96,196 Z"/>`, 120),
  ].join('');
}

const W = { portrait: 240, work: 300, sleep: 300, seated: 300 };
const H = { portrait: 240, work: 400, sleep: 400, seated: 400 };

/** SVG 글 한 장 */
export function avatarSvg(avatar, pose = 'work') {
  const a = normalizeAvatar(avatar);
  const painted = paintSvg(a, PAINT_BOX[pose] ? pose : 'work') ?? paintSvg(a, 'work');
  if (painted) return painted;
  const p = W[pose] ? pose : 'work';
  let body; let h;
  if (p === 'portrait') { h = head(a, 120, 116, 1.4); body = portraitBody(a); }
  else {
    h = head(a, 150, 58, 0.72);
    body = p === 'sleep' ? sleepBody(a) : p === 'seated' ? seatedBody(a) : workBody(a);
  }
  // 앉은 모습은 바닥 그림자를 넓게
  const shadow = p === 'portrait' ? '' : `<ellipse cx="150" cy="${p === 'seated' ? 346 : 380}" rx="${p === 'seated' ? 50 : 44}" ry="7" fill="rgba(0,0,0,.14)"/>`;
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${W[p] * 2}" height="${H[p] * 2}" viewBox="0 0 ${W[p]} ${H[p]}">${shadow}${h.back}${body}${h.front}</svg>`;
}

/** 그림 파일을 읽는 동안의 빈 자리 (크기는 같게). 옛 종이인형이 잠깐 보였다가 바뀌면 다른 사람처럼 보여서 (2026-12-24) */
const blankSvg = (p) => `<svg xmlns="http://www.w3.org/2000/svg" width="${(W[p] ?? 300) * 2}" height="${(H[p] ?? 400) * 2}"></svg>`;

const cache = new Map();
/** data URL (같은 모습은 한 번만 만듦) */
export function avatarUrl(avatar, pose = 'work') {
  const a = normalizeAvatar(avatar);
  const key = `${paintVersion()}|${pose}|${Object.values(a).join('.')}`;
  let url = cache.get(key);
  if (!url) {
    url = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(paintVersion() ? avatarSvg(a, pose) : blankSvg(pose))}`;
    if (cache.size > 120) cache.clear();
    cache.set(key, url);
  }
  return url;
}
