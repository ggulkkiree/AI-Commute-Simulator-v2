import {
  BufferAttribute, BufferGeometry, CanvasTexture, Color, DoubleSide, Group, Mesh, MeshBasicMaterial, PlaneGeometry, RepeatWrapping, SRGBColorSpace, TextureLoader,
} from 'three';
import FRONTS from './fronts.json';
import { dice } from './traffic.js';

// 거리의 재료 (2026-12-25 선생님 QA '원근감이 없어'): 길·보도·건물·나무를 실제 크기(m)로 놓음 → 가까운 것은 크게, 먼 것은 작게 저절로 보임
// - 건물: 앞모습 그림(public/town/front, 제미나이)을 둘레선(fronts.json)대로 두께 있게 세움. 옆면은 그 자리 그림의 색
// - 땅은 그림 파일 없이 그려서 만듦. 색은 정류장 그림(stop-empty.webp)에서 잰 것
// 자리: x = 오른쪽, y = 위, 멀어질수록 z가 작아짐(three.js) — 여기 함수들은 멀어지는 거리 d를 받음
const URL0 = import.meta.env?.BASE_URL ?? '/';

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
  const flat = (key, x0, x1, d0, d1, y = 0, { turn = false, color = null, meters = null } = {}) => {
    const g = own(new BufferGeometry()); const m = color ? own(new MeshBasicMaterial({ color })) : mat(key); const k = color ? 1 : meters ?? m.map.userData.meters;
    // 멀리 뻗은 땅은 잘게 나눔 (안개와 그림 자리가 비뚤어지지 않게)
    const nx = Math.max(1, Math.ceil((x1 - x0) / 24)); const nd = Math.max(1, Math.ceil((d1 - d0) / 24)); const pos = []; const uv = []; const idx = [];
    for (let i = 0; i <= nd; i += 1) for (let j = 0; j <= nx; j += 1) { const x = x0 + ((x1 - x0) * j) / nx; const d = d0 + ((d1 - d0) * i) / nd; pos.push(x, y, -d); uv.push(...(turn ? [d / k, x / k] : [x / k, d / k])); }
    for (let i = 0; i < nd; i += 1) for (let j = 0; j < nx; j += 1) { const a = i * (nx + 1) + j; idx.push(a, a + 1, a + nx + 2, a, a + nx + 2, a + nx + 1); }
    g.setAttribute('position', new BufferAttribute(new Float32Array(pos), 3)); g.setAttribute('uv', new BufferAttribute(new Float32Array(uv), 2)); g.setIndex(idx);
    return new Mesh(g, m);
  };
  /** 색칠한 상자 (연석·기둥): 면마다 밝기를 다르게 */
  const block = (w, h, d, color) => {
    const c = new Color(color); const v = []; const col = []; const [x, y, z] = [w / 2, h, d / 2];
    const face = (a, b, e, f, k) => { for (const p of [a, b, e, a, e, f]) { v.push(...p); col.push(c.r * k, c.g * k, c.b * k); } };
    face([-x, y, z], [x, y, z], [x, y, -z], [-x, y, -z], 1); face([-x, 0, z], [x, 0, z], [x, y, z], [-x, y, z], .74);
    face([-x, 0, -z], [-x, 0, z], [-x, y, z], [-x, y, -z], .82); face([x, 0, z], [x, 0, -z], [x, y, -z], [x, y, z], .62); face([x, 0, -z], [-x, 0, -z], [-x, y, -z], [x, y, -z], .7); face([-x, 0, -z], [x, 0, -z], [x, 0, z], [-x, 0, z], .8);
    const g = own(new BufferGeometry()); g.setAttribute('position', new BufferAttribute(new Float32Array(v), 3)); g.setAttribute('color', new BufferAttribute(new Float32Array(col), 3));
    mats.solid ??= own(new MeshBasicMaterial({ vertexColors: true }));
    return new Mesh(g, mats.solid);
  };
  /** 건물: 앞모습 그림 + 뒤로 depth(m)만큼 두께. 앞이 +z를 봄, 바닥 가운데가 0 */
  const building = (name, width, depth = 7) => {
    const f = FRONTS[name]; const k = width / f.w; const height = f.h * k; const group = new Group();
    const front = new Mesh(own(new PlaneGeometry(width, height)), own(new MeshBasicMaterial({ map: picture(`town/front/${name}.webp`), transparent: true, alphaTest: .35 })));
    front.position.y = height / 2; group.add(front);
    const v = []; const col = []; const at = ([x, y]) => [(x - f.w / 2) * k, (f.h - y) * k]; const n = f.p.length;
    for (let i = 0; i < n; i += 1) {
      const a = at(f.p[i]); const b = at(f.p[(i + 1) % n]); const len = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
      const up = Math.abs(b[0] - a[0]) / len;                    // 1 = 지붕처럼 누운 면, 0 = 벽처럼 선 면
      const c = new Color(`#${f.c[i]}`).multiplyScalar(.52 + .34 * up); const z0 = -.03; const z1 = -depth;
      for (const [p, z] of [[a, z0], [b, z0], [b, z1], [a, z0], [b, z1], [a, z1]]) { v.push(p[0], p[1], z); col.push(c.r, c.g, c.b); }
    }
    const g = own(new BufferGeometry()); g.setAttribute('position', new BufferAttribute(new Float32Array(v), 3)); g.setAttribute('color', new BufferAttribute(new Float32Array(col), 3));
    mats.side ??= own(new MeshBasicMaterial({ vertexColors: true, side: DoubleSide }));
    group.add(new Mesh(g, mats.side)); group.userData = { width, height, depth };
    return group;
  };
  /** 나무: 서로 엇갈린 그림 두 장 (어느 쪽에서 봐도 납작하지 않게). near = 나를 보는 한 장만 */
  const tree = (name, height, { cross = false } = {}) => {
    const f = FRONTS[name]; const w = (height * f.w) / f.h; const group = new Group();
    mats[`t-${name}`] ??= own(new MeshBasicMaterial({ map: picture(`town/front/${name}.webp`), transparent: true, alphaTest: .4, side: DoubleSide }));
    for (let i = 0; i < (cross ? 2 : 1); i += 1) { const m = new Mesh(own(new PlaneGeometry(w, height)), mats[`t-${name}`]); m.position.y = height / 2; m.rotation.y = (i * Math.PI) / 2; group.add(m); }
    group.add(shade(w * .62, w * .36, .30));
    return group;
  };
  /** 바닥의 둥근 그늘 */
  function shade(w, d, alpha = .35) {
    if (!mats.shade) { const c = document.createElement('canvas'); c.width = 128; c.height = 128; const g = c.getContext('2d'); const r = g.createRadialGradient(64, 64, 4, 64, 64, 63); r.addColorStop(0, 'rgba(30,26,36,1)'); r.addColorStop(.55, 'rgba(30,26,36,.72)'); r.addColorStop(1, 'rgba(30,26,36,0)'); g.fillStyle = r; g.fillRect(0, 0, 128, 128); mats.shade = own(new CanvasTexture(c)); }
    const m = new Mesh(own(new PlaneGeometry(w, d)), own(new MeshBasicMaterial({ map: mats.shade, transparent: true, opacity: alpha, depthWrite: false })));
    m.rotation.x = -Math.PI / 2; m.position.y = .02; m.renderOrder = 1;
    return m;
  }
  const lamp = (height = 7, reach = 1.6) => { const group = new Group(); const pole = block(.14, height, .14, '#8b949c'); const arm = block(reach, .09, .09, '#8b949c'); arm.position.set(reach / 2, height - .1, 0); const head = block(.62, .12, .24, '#dfe5ea'); head.position.set(reach, height - .16, 0); group.add(pole, arm, head); return group; };
  return { own, flat, block, building, tree, shade, lamp, picture, ready: () => Promise.all(waits), dispose() { made.forEach((x) => x.dispose()); } };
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
