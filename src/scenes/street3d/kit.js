import {
  BufferAttribute, BufferGeometry, CanvasTexture, CircleGeometry, Color, DoubleSide, Group, Mesh, MeshBasicMaterial, PlaneGeometry, RepeatWrapping, SRGBColorSpace, TextureLoader, Vector3,
} from 'three';
import { FRONT } from '../../engine/realSize.js';
import FRONTS from './fronts.json';
import { dice } from './traffic.js';

// 거리의 재료 (2026-12-25 선생님 QA '원근감이 없어'): 길·보도·건물·나무를 실제 크기(m)로 놓음 → 가까운 것은 크게, 먼 것은 작게 저절로 보임
// - 건물: 앞모습 그림(public/town/front, 제미나이)을 둘레선(fronts.json)대로 두께 있게 세움. 옆면은 그 자리 그림의 색
// - 건물의 크기는 engine/realSize.js의 FRONT 하나로만 정함 (장면마다 다른 크기로 보이지 않게)
// - 땅은 그림 파일 없이 그려서 만듦. 색은 정류장 그림(stop-empty.webp)에서 잰 것
// 자리: x = 오른쪽, y = 위, 멀어질수록 z가 작아짐(three.js) — 여기 함수들은 멀어지는 거리 d를 받음
const URL0 = import.meta.env?.BASE_URL ?? '/';
/** 나무 그림 아래쪽을 땅에 묻는 만큼(키의 비율): tree 그림의 흙 동그라미는 위에서 본 것이라 눈높이에서는 공처럼 보임 → 묻고, 흙은 바닥에 따로 놓음 */
const SINK = { tree: .17, fringe: .015 };
/** 건물의 옆벽 [벽 왼쪽, 벽 오른쪽 (그림 너비의 비율), 벽 높이 (그림 키의 비율), 벽 모양, 벽 색, 벽 위: 1 = 뒤로 낮아지는 지붕, 2 = 앞쪽에만 선 탑] */
const WALLS = {
  apartment: [.02, .98, .74, 'flats', '#e9dec6'], villa: [.02, .98, .82, 'flats', '#a5523b'], cityhall: [.02, .98, .52, 'flats', '#d8c6a0'], bank: [.05, .95, .74, 'flats', '#e6d39c'], public: [.03, .92, .62, 'flats', '#8e979f'],
  bakery: [.14, .92, .52, 'hanok', '#f3e8d6', 1], hanok: [.11, .93, .52, 'hanok', '#f3e8d6', 1], hanok2: [.11, .93, .80, 'hanok', '#f3e8d6', 1], library: [.11, .93, .50, 'hanok', '#f3e8d6', 1],
  cafe: [.10, .90, .58, 'shop', '#efe2ca', 1], community: [.03, .95, .56, 'shop', '#efeee9', 1], laundry: [.05, .76, .62, 'shop', '#a7d2e4', 1], shop: [.08, .90, .62, 'shop', '#efa58b', 1], pharmacy: [.02, .98, .66, 'shop', '#a6d6ea'], store: [.03, .97, .56, 'shop', '#a8d8c5'],
  factory: [0, .98, .48, 'brick', '#ad5140', 1], church: [.04, .96, .40, 'brick', '#b0604a', 2],
};
const TOWER = 2.8; // 탑의 두께(m)
const tone = (hex, k) => `#${new Color(hex).multiplyScalar(k).getHexString()}`;
/** 옆벽 그림: 가로 w × 세로 h (m) */
function wallPicture(style, color, w, h) {
  const P = Math.min(64, 640 / Math.max(w, h)); const c = document.createElement('canvas'); c.width = Math.round(w * P); c.height = Math.round(h * P); const g = c.getContext('2d'); g.scale(P, P); const r = dice(Math.round(w * 31 + h * 7));
  const box = (x, y, a, b, f) => { g.fillStyle = f; g.fillRect(x, y, a, b); };
  const pane = (x, y, a, b, frame) => { box(x - .1, y - .1, a + .2, b + .2, frame); const l = g.createLinearGradient(x, y, x + a, y + b); l.addColorStop(0, '#8fb4c4'); l.addColorStop(.5, '#5d8294'); l.addColorStop(1, '#7ea5b6'); g.fillStyle = l; g.fillRect(x, y, a, b); box(x + a / 2 - .035, y, .07, b, frame); box(x - .16, y + b + .08, a + .32, .1, tone(frame, .86)); };
  box(0, 0, w, h, color);
  if (style === 'brick' || color === '#a5523b') for (let y = 0; y < h; y += .24) { box(0, y, w, .03, tone(color, .8)); for (let x = (Math.round(y / .24) % 2) * .25; x < w; x += .5) { box(x, y, .03, .24, tone(color, .82)); if (r() > .8) box(x + .03, y + .03, .47, .21, tone(color, .9)); } }
  if (style === 'flats') {
    const n = Math.max(1, Math.round(h / 3)); const f = h / n;
    for (let i = 0; i < n; i += 1) { box(0, i * f, w, .14, tone(color, .88)); const y = i * f + f * .30; pane(w * .24 - .6, y, 1.2, 1.2, '#efe9dc'); pane(w * .72 - .45, y + .1, .9, .95, '#efe9dc'); }
    box(w * .49, 0, .12, h, tone(color, .72)); box(0, h - .7, w, .7, tone(color, .74));
  } else if (style === 'hanok') {
    const wood = '#7a4a2b'; const n = Math.max(1, Math.round(h / 2.9)); const f = h / n;
    for (let i = 0; i < n; i += 1) { box(0, i * f, w, .26, wood); box(0, i * f + f * .52, w, .16, wood); }
    for (const x of [0, w / 3 - .1, (w * 2) / 3 - .1, w - .26]) box(x, 0, .26, h, wood);
    for (let i = 0; i < n; i += 1) { const x = w / 2 - .62; const y = i * f + .5; box(x, y, 1.24, f * .52 - .56, '#5d3820'); box(x + .09, y + .09, 1.06, f * .52 - .74, '#f0dfbf'); for (let k = 1; k < 5; k += 1) box(x + .09 + k * .21, y, .035, f * .52 - .56, '#5d3820'); }
    box(0, h - .5, w, .5, '#b7afa3'); for (let x = .4; x < w; x += .8) box(x, h - .5, .03, .5, '#938b80'); box(0, h - .26, w, .025, '#938b80');
  } else if (style === 'shop') { pane(w * .3 - .7, h * .30, 1.4, 1.15, '#fbf8ef'); box(w * .68, h * .42, .95, .72, '#dfe2e2'); g.strokeStyle = '#8f989c'; g.lineWidth = .05; g.beginPath(); g.arc(w * .68 + .4, h * .42 + .36, .25, 0, 7); g.stroke(); box(0, h - .55, w, .55, tone(color, .74)); } else pane(w / 2 - .6, h * .34, 1.2, 1.5, '#e8dfce');
  const eave = g.createLinearGradient(0, 0, 0, 1.3); eave.addColorStop(0, 'rgba(38,28,30,.42)'); eave.addColorStop(1, 'rgba(38,28,30,0)'); g.fillStyle = eave; g.fillRect(0, 0, w, 1.3);
  const t = new CanvasTexture(c); t.colorSpace = SRGBColorSpace; t.anisotropy = 8; return t;
}

function tile(size, draw, meters) {
  const c = document.createElement('canvas'); c.width = size; c.height = size;
  draw(c.getContext('2d'), size);
  const t = new CanvasTexture(c); t.wrapS = RepeatWrapping; t.wrapT = RepeatWrapping; t.colorSpace = SRGBColorSpace; t.anisotropy = 8; t.userData.meters = meters;
  return t;
}
const speckle = (g, s, rnd, n, colors, r0, r1) => { for (let i = 0; i < n; i += 1) { g.fillStyle = colors[Math.floor(rnd() * colors.length)]; const r = r0 + rnd() * (r1 - r0); const x = rnd() * s; const y = rnd() * s; for (const [dx, dy] of [[0, 0], [s, 0], [-s, 0], [0, s], [0, -s]]) { g.beginPath(); g.arc(x + dx, y + dy, r, 0, 7); g.fill(); } } };

export const TILES = {
  road: () => tile(512, (g, s) => { const r = dice(3); g.fillStyle = '#82777a'; g.fillRect(0, 0, s, s); speckle(g, s, r, 26, ['rgba(108,98,102,.10)', 'rgba(158,148,146,.10)'], 40, 100); speckle(g, s, r, 5200, ['rgba(92,83,86,.35)', 'rgba(160,150,148,.30)', 'rgba(120,110,112,.35)'], .5, 1.5); }, 5),
  walk: () => tile(512, (g, s) => {
    const r = dice(9); g.fillStyle = '#b79c8b'; g.fillRect(0, 0, s, s);
    const h = s / 8; const w = s / 4;
    for (let j = 0; j < 8; j += 1) for (let i = -1; i < 5; i += 1) { const q = r(); g.fillStyle = q > .66 ? '#e2c8b5' : q > .33 ? '#dbbfab' : '#d5b8a4'; g.beginPath(); g.roundRect(i * w + (j % 2 ? w / 2 : 0) + 1.6, j * h + 1.6, w - 3.2, h - 3.2, 4); g.fill(); }
    speckle(g, s, r, 900, ['rgba(120,92,78,.16)', 'rgba(255,244,232,.18)'], .8, 2.4);
  }, 1.9),
  guide: () => tile(256, (g, s) => { g.fillStyle = '#c8912f'; g.fillRect(0, 0, s, s); g.fillStyle = '#eeb549'; g.fillRect(3, 3, s - 6, s - 6); for (let i = 0; i < 4; i += 1) { g.fillStyle = '#b9811f'; g.beginPath(); g.roundRect(24, 26 + i * 56, s - 48, 25, 12); g.fill(); g.fillStyle = '#ffd173'; g.beginPath(); g.roundRect(24, 22 + i * 56, s - 48, 21, 10); g.fill(); } }, .6),
  dots: () => tile(256, (g, s) => { g.fillStyle = '#c8912f'; g.fillRect(0, 0, s, s); g.fillStyle = '#eeb549'; g.fillRect(3, 3, s - 6, s - 6); for (let i = 0; i < 6; i += 1) for (let j = 0; j < 6; j += 1) { const x = 24 + i * 41.5; const y = 24 + j * 41.5; g.fillStyle = '#b9811f'; g.beginPath(); g.arc(x, y + 2.5, 11, 0, 7); g.fill(); g.fillStyle = '#ffd173'; g.beginPath(); g.arc(x, y, 10, 0, 7); g.fill(); } }, .6),
  slab: () => tile(512, (g, s) => { const r = dice(21); g.fillStyle = '#cfc7bb'; g.fillRect(0, 0, s, s); speckle(g, s, r, 1500, ['rgba(120,112,102,.16)', 'rgba(255,252,246,.25)'], .6, 1.9); g.strokeStyle = 'rgba(132,122,110,.55)'; g.lineWidth = 3; g.strokeRect(0, 0, s, s); }, 1),
  grass: () => tile(512, (g, s) => { const r = dice(33); g.fillStyle = '#9fc06f'; g.fillRect(0, 0, s, s); speckle(g, s, r, 60, ['rgba(120,160,80,.22)', 'rgba(190,214,130,.22)'], 24, 70); speckle(g, s, r, 2600, ['rgba(96,138,62,.35)', 'rgba(206,226,148,.35)'], .7, 2); }, 7),
  paint: () => tile(256, (g, s) => { const r = dice(17); g.fillStyle = '#f1ede6'; g.fillRect(0, 0, s, s); speckle(g, s, r, 340, ['rgba(130,119,122,.20)', 'rgba(255,255,255,.4)'], .8, 3.2); }, 2),
};

/** 거리 하나에서 쓰는 재료를 모아 두고 끝나면 한꺼번에 치움 */
export function makeKit() {
  const made = []; const own = (x) => { made.push(x); return x; }; const loader = new TextureLoader(); const maps = new Map(); const waits = [];
  const picture = (name) => {
    if (!maps.has(name)) { waits.push(new Promise((ok) => { const t = own(loader.load(`${URL0}${name}`, ok, undefined, () => ok(null))); t.colorSpace = SRGBColorSpace; t.anisotropy = 8; maps.set(name, t); })); }
    return maps.get(name);
  };
  const mats = {};
  const mat = (key) => { mats[key] ??= own(new MeshBasicMaterial({ map: own(TILES[key]()) })); return mats[key]; };
  /** 땅 위의 네모: 왼쪽 x0 ~ 오른쪽 x1, 가까운 d0 ~ 먼 d1 (m) */
  const flat = (key, x0, x1, d0, d1, y = 0, { turn = false, color = null, meters = null, cell = 24 } = {}) => {
    const g = own(new BufferGeometry()); const m = color ? (mats[`c-${color}`] ??= own(new MeshBasicMaterial({ color }))) : mat(key); const k = color ? 1 : meters ?? m.map.userData.meters;
    // 멀리 뻗은 땅은 잘게 나눔 (안개와 그림 자리가 비뚤어지지 않게)
    const nx = Math.max(1, Math.ceil((x1 - x0) / cell)); const nd = Math.max(1, Math.ceil((d1 - d0) / cell)); const pos = []; const uv = []; const idx = [];
    for (let i = 0; i <= nd; i += 1) for (let j = 0; j <= nx; j += 1) { const x = x0 + ((x1 - x0) * j) / nx; const d = d0 + ((d1 - d0) * i) / nd; pos.push(x, y, -d); uv.push(...(turn ? [d / k, x / k] : [x / k, d / k])); }
    for (let i = 0; i < nd; i += 1) for (let j = 0; j < nx; j += 1) { const a = i * (nx + 1) + j; idx.push(a, a + 1, a + nx + 2, a, a + nx + 2, a + nx + 1); }
    g.setAttribute('position', new BufferAttribute(new Float32Array(pos), 3)); g.setAttribute('uv', new BufferAttribute(new Float32Array(uv), 2)); g.setIndex(idx);
    return new Mesh(g, m);
  };
  /** 비탈진 땅: 잘게 나눠 높이를 따라감. up(x, d) = 그 자리의 높이 */
  const drape = (key, x0, x1, d0, d1, up, o) => {
    const m = flat(key, x0, x1, d0, d1, 0, { cell: .3, ...o }); const p = m.geometry.attributes.position; const [cx, cd] = [(x0 + x1) / 2, (d0 + d1) / 2];
    for (let i = 0; i < p.count; i += 1) { const [x, d] = [p.getX(i), -p.getZ(i)]; p.setY(i, up(x + (cx - x) * 1e-3, d + (cd - d) * 1e-3)); } // 가장자리는 안쪽 땅의 높이로
    return m;
  };
  /** 색칠한 상자 (연석·기둥): 면마다 밝기를 다르게. h2 = 오른쪽(+x) 끝의 높이가 다를 때 (비스듬한 연석) */
  const block = (w, h, d, color, h2 = h) => {
    const c = new Color(color); const v = []; const col = []; const [x, z] = [w / 2, d / 2];
    const face = (a, b, e, f, k) => { for (const p of [a, b, e, a, e, f]) { v.push(...p); col.push(c.r * k, c.g * k, c.b * k); } };
    face([-x, h, z], [x, h2, z], [x, h2, -z], [-x, h, -z], 1); face([-x, 0, z], [x, 0, z], [x, h2, z], [-x, h, z], .74);
    face([-x, 0, -z], [-x, 0, z], [-x, h, z], [-x, h, -z], .82); face([x, 0, z], [x, 0, -z], [x, h2, -z], [x, h2, z], .62); face([x, 0, -z], [-x, 0, -z], [-x, h, -z], [x, h2, -z], .7); face([-x, 0, -z], [x, 0, -z], [x, 0, z], [-x, 0, z], .8);
    const g = own(new BufferGeometry()); g.setAttribute('position', new BufferAttribute(new Float32Array(v), 3)); g.setAttribute('color', new BufferAttribute(new Float32Array(col), 3));
    mats.solid ??= own(new MeshBasicMaterial({ vertexColors: true }));
    return new Mesh(g, mats.solid);
  };
  /** 건물: 앞모습 그림 + 뒤로 depth(m)만큼 두께. 앞이 +z를 봄, 바닥 가운데가 0 */
  const building = (name, { depth = 7, both = false } = {}) => {
    const width = FRONT[name] ?? 9;
    const f = FRONTS[name]; const k = width / f.w; const height = f.h * k; const group = new Group();
    mats[`f-${name}`] ??= own(new MeshBasicMaterial({ map: picture(`town/front/${name}.webp`), transparent: true, alphaTest: .35 }));
    const front = new Mesh(own(new PlaneGeometry(width, height)), mats[`f-${name}`]);
    front.position.y = height / 2; group.add(front);
    if (both) { const back = new Mesh(front.geometry, front.material); back.position.set(0, height / 2, -depth); back.rotation.y = Math.PI; group.add(back); }
    const wall = WALLS[name]; const tall = wall ? wall[2] * height : 0; const [wl, wr] = wall ? [(wall[0] - .5) * width, (wall[1] - .5) * width] : [0, 0];
    if (wall) for (const [x, turn] of [[wl - .025, -1], [wr + .025, 1]]) { // 옆벽
      const key = `w-${name}-${depth.toFixed(1)}-${tall.toFixed(1)}`; mats[key] ??= own(new MeshBasicMaterial({ map: own(wallPicture(wall[3], wall[4], depth, tall)), color: '#e6e0de' }));
      const m = new Mesh(own(new PlaneGeometry(depth, tall)), mats[key]); m.position.set(x, tall / 2, -depth / 2); m.rotation.y = (turn * Math.PI) / 2; group.add(m);
    }
    if (wall && !both) { // 뒷벽 (뒤에서 보면 속이 비어 보이던 것)
      const key = `b-${name}-${width.toFixed(1)}`; mats[key] ??= own(new MeshBasicMaterial({ map: own(wallPicture(wall[3], wall[4], wr - wl, tall)), color: '#d9d3d2' }));
      const m = new Mesh(own(new PlaneGeometry(wr - wl, tall)), mats[key]); m.position.set((wl + wr) / 2, tall / 2, -depth - .02); m.rotation.y = Math.PI; group.add(m);
    }
    // 벽 높이까지는 벽 너비로만 뒤로 뻗고(화분·간판이 길게 늘어나지 않게), 지붕은 뒤로 갈수록 낮아짐
    const v = []; const col = []; const n = f.p.length;
    const at = ([x, y]) => { const X = (x - f.w / 2) * k; const Y = (f.h - y) * k; return wall && Y < tall ? [Math.min(wr, Math.max(wl, X)), Y] : [X, Y]; };
    const rear = ([x, y]) => (y <= tall || !wall?.[5] ? [x, y, -depth] : wall[5] === 2 ? [x, y, -TOWER] : [x, tall + (y - tall) * .12, -depth]);
    for (let i = 0; i < n; i += 1) {
      const a = at(f.p[i]); const b = at(f.p[(i + 1) % n]); const len = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
      const up = Math.abs(b[0] - a[0]) / len;                    // 1 = 지붕처럼 누운 면, 0 = 벽처럼 선 면
      const c = new Color(`#${f.c[i]}`).multiplyScalar(.52 + .34 * up); const z0 = -.03;
      const a2 = rear(a); const b2 = rear(b);
      for (const [p, z] of [[a, z0], [b, z0], [b2, b2[2]], [a, z0], [b2, b2[2]], [a2, a2[2]]]) { v.push(p[0], p[1], z); col.push(c.r, c.g, c.b); }
    }
    const g = own(new BufferGeometry()); g.setAttribute('position', new BufferAttribute(new Float32Array(v), 3)); g.setAttribute('color', new BufferAttribute(new Float32Array(col), 3));
    mats.side ??= own(new MeshBasicMaterial({ vertexColors: true, side: DoubleSide }));
    group.add(new Mesh(g, mats.side)); group.userData = { width, height, depth, tall };
    return group;
  };
  /** 나무: 나를 보는 그림 한 장 (cross = 서로 엇갈린 두 장). pit = 돌바닥에 심은 나무: 네모난 흙 자리 */
  const tree = (name, height, { cross = false, pit = false } = {}) => {
    const f = FRONTS[name]; const w = (height * f.w) / f.h; const group = new Group();
    mats[`t-${name}`] ??= own(new MeshBasicMaterial({ map: picture(`town/front/${name}.webp`), transparent: true, alphaTest: .4, side: DoubleSide }));
    for (let i = 0; i < (cross ? 2 : 1); i += 1) { const m = new Mesh(own(new PlaneGeometry(w, height)), mats[`t-${name}`]); m.position.y = height * (.5 - (SINK[name] ?? 0) - (pit && name === 'fringe' ? .03 : 0)); m.rotation.y = (i * Math.PI) / 2; group.add(m); }
    if (pit) for (const [r, up, color] of [[.98, .010, '#bdb1a5'], [.84, .014, '#8f6f4c']]) group.add(flat(null, -r, r, -r, r, up, { color })); else if (SINK[name] > .05) { mats.soil ??= own(new MeshBasicMaterial({ color: '#8f6f4c' })); const soil = new Mesh(own(new CircleGeometry(w * .20, 28)), mats.soil); soil.rotation.x = -Math.PI / 2; soil.position.y = .012; group.add(soil); }
    group.add(shade(w * .62, w * .36, .30));
    return group;
  };
  /** 바닥의 둥근 그늘 */
  function shade(w, d, alpha = .35) {
    if (!mats.shade) { mats.unit = own(new PlaneGeometry(1, 1)); const c = document.createElement('canvas'); c.width = 128; c.height = 128; const g = c.getContext('2d'); const r = g.createRadialGradient(64, 64, 4, 64, 64, 63); r.addColorStop(0, 'rgba(30,26,36,1)'); r.addColorStop(.55, 'rgba(30,26,36,.72)'); r.addColorStop(1, 'rgba(30,26,36,0)'); g.fillStyle = r; g.fillRect(0, 0, 128, 128); mats.shade = own(new CanvasTexture(c)); }
    const m = new Mesh(mats.unit, mats[`s-${alpha}`] ??= own(new MeshBasicMaterial({ map: mats.shade, transparent: true, opacity: alpha, depthWrite: false })));
    m.scale.set(w, d, 1); m.rotation.x = -Math.PI / 2; m.position.y = .02; m.renderOrder = 1;
    return m;
  }
  /** 여러 물건의 발밑 그늘을 한 번에: list = [{ x, z, y 땅 높이, w, d }] */
  const spots = (list, alpha = .34) => {
    shade(1, 1); const pos = []; const uv = []; const idx = [];
    for (const { x, z, y = 0, w, d } of list) { const n = pos.length / 3; for (const [a, b] of [[-1, 1], [1, 1], [1, -1], [-1, -1]]) { pos.push(x + (a * w) / 2, y + .018, z + (b * d) / 2); uv.push((a + 1) / 2, (b + 1) / 2); } idx.push(n, n + 1, n + 2, n, n + 2, n + 3); }
    const g = own(new BufferGeometry()); g.setAttribute('position', new BufferAttribute(new Float32Array(pos), 3)); g.setAttribute('uv', new BufferAttribute(new Float32Array(uv), 2)); g.setIndex(idx);
    const m = new Mesh(g, own(new MeshBasicMaterial({ map: mats.shade, transparent: true, opacity: alpha, depthWrite: false }))); m.renderOrder = 1; return m;
  };
  /** 차 밑의 그늘: 몸통 모양으로 진하고 가장자리만 부드러움 → 옆에서 봐도 바퀴가 땅에 닿아 보임 */
  const under = (length, width) => {
    if (!mats.under) {
      const c = document.createElement('canvas'); c.width = 320; c.height = 160; const g = c.getContext('2d');
      for (const [blur, alpha, grow] of [[15, .42, 10], [7, .5, 0], [4, .55, -9]]) { g.filter = `blur(${blur}px)`; g.fillStyle = `rgba(20,20,30,${alpha})`; g.beginPath(); g.roundRect(36 - grow, 34 - grow, 248 + grow * 2, 92 + grow * 2, 22); g.fill(); }
      mats.under = own(new MeshBasicMaterial({ map: own(new CanvasTexture(c)), transparent: true, depthWrite: false }));
    }
    const m = new Mesh(own(new PlaneGeometry((length * 320) / 248, (width * 160) / 92)), mats.under); m.rotation.x = -Math.PI / 2; m.position.y = .012; m.renderOrder = 1;
    return m;
  };
  /** 색칠한 상자들을 한 번에 그리게 합침 (유리처럼 다른 재료는 그대로 둠) */
  const bake = (group) => {
    group.updateMatrixWorld(true); const pos = []; const col = []; const v = new Vector3(); const out = new Group(); const rest = [];
    group.traverse((m) => {
      if (!m.isMesh) return; const c = m.geometry.attributes.color; if (!c) { rest.push(m); return; }
      const p = m.geometry.attributes.position; for (let i = 0; i < p.count; i += 1) { v.fromBufferAttribute(p, i).applyMatrix4(m.matrixWorld); pos.push(v.x, v.y, v.z); col.push(c.getX(i), c.getY(i), c.getZ(i)); }
    });
    const g = own(new BufferGeometry()); g.setAttribute('position', new BufferAttribute(new Float32Array(pos), 3)); g.setAttribute('color', new BufferAttribute(new Float32Array(col), 3));
    mats.solid ??= own(new MeshBasicMaterial({ vertexColors: true })); out.add(new Mesh(g, mats.solid)); for (const m of rest) out.attach(m);
    return out;
  };
  /** 같은 재료의 땅 조각들을 한 번에 그리게 합침 */
  const pave = (list) => {
    const by = new Map(); for (const m of list) { if (!by.has(m.material)) by.set(m.material, []); by.get(m.material).push(m); }
    return [...by].map(([material, ms]) => {
      const pos = []; const uv = []; const idx = [];
      for (const { geometry: g } of ms) { const n = pos.length / 3; for (const x of g.attributes.position.array) pos.push(x); for (const x of g.attributes.uv.array) uv.push(x); for (const i of g.index.array) idx.push(i + n); }
      const g = own(new BufferGeometry()); g.setAttribute('position', new BufferAttribute(new Float32Array(pos), 3)); g.setAttribute('uv', new BufferAttribute(new Float32Array(uv), 2)); g.setIndex(idx); return new Mesh(g, material);
    });
  };
  return { own, flat, drape, block, building, tree, shade, spots, under, bake, pave, picture, ready: () => Promise.all(waits), dispose() { made.forEach((x) => x.dispose()); } };
}

/** 하늘과 먼 산 (늘 같은 자리에 있는 배경). yh = 지평선 줄 */
export function skyPicture(W, H, yh, { rain = false, hills = true, seed = 11 } = {}) {
  const c = document.createElement('canvas'); c.width = W; c.height = H; const g = c.getContext('2d'); const r = dice(seed);
  const sky = g.createLinearGradient(0, 0, 0, yh);
  if (rain) { sky.addColorStop(0, '#93a4b4'); sky.addColorStop(1, '#d3dbe0'); } else { sky.addColorStop(0, '#2f92ea'); sky.addColorStop(.5, '#6db8f5'); sky.addColorStop(1, '#d6eefb'); }
  g.fillStyle = sky; g.fillRect(0, 0, W, H);
  // 뭉게구름: 흰 덩이 여럿 + 아래쪽 푸른 그늘
  const puff = (x, y, s) => {
    const balls = Array.from({ length: 13 }, (_, i) => { const t = (i / 12) * 2 - 1; return [x + t * s * 1.55 + (r() - .5) * s * .3, y - (1 - t * t) * s * (.35 + r() * .5), s * (.24 + (1 - Math.abs(t)) * .34 * (.7 + r() * .5))]; });
    const q = document.createElement('canvas'); q.width = W; q.height = H; const k = q.getContext('2d');
    k.fillStyle = rain ? '#dfe5e9' : '#ffffff'; for (const [a, b, d] of balls) { k.beginPath(); k.arc(a, b, d, 0, 7); k.fill(); } k.beginPath(); k.ellipse(x, y + s * .02, s * 1.62, s * .17, 0, 0, 7); k.fill();
    k.globalCompositeOperation = 'source-atop'; const low = k.createLinearGradient(0, y - s * .75, 0, y + s * .32); low.addColorStop(0, 'rgba(170,208,238,0)'); low.addColorStop(1, rain ? 'rgba(140,154,168,.75)' : 'rgba(150,196,234,.8)'); k.fillStyle = low; k.fillRect(0, 0, W, H);
    k.fillStyle = rain ? 'rgba(236,240,243,.8)' : 'rgba(255,255,255,.85)'; for (const [a, b, d] of balls) { k.beginPath(); k.arc(a + d * .10, b - d * .30, d * .70, 0, 7); k.fill(); }
    g.save(); g.filter = 'blur(1.4px)'; g.drawImage(q, 0, 0); g.restore();
  };
  for (const [x, y, s] of [[.10, .52, .050], [.34, .34, .034], [.53, .70, .046], [.80, .44, .058], [.965, .74, .040]]) puff(x * W, y * yh, s * W);
  if (hills) for (const [top, a, b] of [[.80, rain ? '#a9b8b8' : '#9cc3c6', 5], [.90, rain ? '#8fa396' : '#7fb08a', 9]]) {
    g.fillStyle = a; g.beginPath(); g.moveTo(0, H);
    for (let x = 0; x <= W; x += 8) g.lineTo(x, yh * (top + .055 * Math.sin((x / W) * b + b) + .03 * Math.sin((x / W) * b * 2.7 + 1)));
    g.lineTo(W, H); g.fill();
  }
  const t = new CanvasTexture(c); t.colorSpace = SRGBColorSpace;
  return t;
}
