import { CanvasTexture, DoubleSide, Group, Mesh, MeshBasicMaterial, PlaneGeometry, SRGBColorSpace } from 'three';
import { SIGNAL, ZEBRA } from '../../engine/realSize.js';

// 길가에 서는 것들: 쉼터·정류장 표지판·가로등·보행 신호등·길 이름·공사 울타리 (걷는 동네·횡단보도·버스 창밖·문 밖이 함께 씀 → 어디서나 같은 크기)
// 모두 찻길 쪽이 +z, 발밑이 0. 크기는 engine/realSize.js
const FONT = '"Pretendard", "Malgun Gothic", "Noto Sans KR", sans-serif';
/** 글자나 표시를 그린 판의 그림 */
export function board(w, h, draw) { const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d'), w, h); const t = new CanvasTexture(c); t.colorSpace = SRGBColorSpace; t.anisotropy = 8; return t; }
/** 너비 max에 맞을 때까지 줄여서 쓰는 글자 */
export const fitText = (g, text, x, y, max, px, weight = 900) => { let s = px; do { g.font = `${weight} ${s}px ${FONT}`; s -= 3; } while (g.measureText(text).width > max && s > 12); g.fillText(text, x, y); };
/** 동그란 버스 표시 */
export function busMark(g, x, y, r, color) {
  const dot = (a, b, c, f) => { g.fillStyle = f; g.beginPath(); g.arc(a, b, c, 0, 7); g.fill(); };
  dot(x, y, r, '#fff'); dot(x, y, r * .89, color); g.fillStyle = '#fff'; g.beginPath(); g.roundRect(x - r * .48, y - r * .54, r * .96, r * .9, r * .15); g.fill(); g.fillRect(x - r * .37, y + r * .30, r * .2, r * .2); g.fillRect(x + r * .17, y + r * .30, r * .2, r * .2);
  g.fillStyle = color; g.fillRect(x - r * .37, y - r * .40, r * .74, r * .38); dot(x - r * .29, y + r * .15, r * .08, color); dot(x + r * .29, y + r * .15, r * .08, color);
}

const STAND = 'M12 2.2a2.6 2.6 0 1 1 0 5.200 2.600 2.600 0 0 1 0-5.200zM8.600 8.600h6.800c.900 0 1.500.700 1.500 1.500v5.400h-1.900v6.500h-2.300v-6h-1.400v6H9v-6.500H7.100v-5.400c0-.800.600-1.500 1.500-1.500z';
const STEP = 'M13.200 2.200a2.500 2.500 0 1 1 0 5 2.500 2.500 0 0 1 0-5zM10.200 8.300l3.500.300 2 2.900 2.600 1-.700 1.800-3.300-1.200-1-1.300-.700 3.200 2.500 2.700.900 4.300h-2.300l-.800-3.400-2.900-2.700-1 3.200-3.300 3-1.500-1.500 2.800-2.700 1.500-5.500-1.600 1-.600 2.400-1.900-.500.800-3.400z';
/** 보행 신호등의 얼굴 (빨강 = 서 있는 사람, 초록 = 걷는 사람) */
export function signalFace() {
  const c = document.createElement('canvas'); c.width = 96; c.height = 220; const g = c.getContext('2d'); const t = new CanvasTexture(c); t.colorSpace = SRGBColorSpace;
  return { t, show(go) {
    g.fillStyle = '#191c1e'; g.fillRect(0, 0, 96, 220);
    for (const [y, on, color, dim, who] of [[10, !go, '#ff4a46', '#3b2324', STAND], [114, go, '#35f295', '#1c3a2d', STEP]]) { g.fillStyle = on ? (go ? '#0a3b24' : '#4a0f10') : '#22272a'; g.beginPath(); g.roundRect(8, y, 80, 96, 10); g.fill(); g.save(); g.translate(4, y + 4); g.scale(3.65, 3.65); g.fillStyle = on ? color : dim; g.fill(new Path2D(who)); g.restore(); }
    t.needsUpdate = true;
  } };
}

export function makeProps({ own, block, bake }) {
  const group = () => { const g = new Group(); return { g, put(o, x = 0, y = 0, z = 0) { o.position.set(x, y, z); g.add(o); return o; } }; };
  /** 앞뒤로 같은 그림이 보이는 얇은 판 (옆면이 길을 따라 걷는 사람 쪽) */
  const plate = (map, w, h) => { const m = own(new MeshBasicMaterial({ map, transparent: true, alphaTest: .4 })); const geo = own(new PlaneGeometry(w, h)); const g = new Group(); for (const s of [1, -1]) { const p = new Mesh(geo, m); p.position.x = s * .035; p.rotation.y = (s * Math.PI) / 2; g.add(p); } return g; };
  return {
    /** 정류장 쉼터: 지붕·기둥 넷·긴 의자·뒤 유리 (긴 쪽 w = x) */
    shelter({ w = 6.2, d = 1.7 } = {}) {
      const { g, put } = group(); const [px, pz] = [w / 2 - .35, d / 2 - .2];
      for (const x of [-px, px]) for (const z of [-pz, pz]) put(block(.11, 2.5, .11, '#4d5a5e'), x, 0, z);
      put(block(3.6, .08, .44, '#a8713f'), -.3, .42, .3 - pz); for (const x of [-1.8, 1.2]) put(block(.1, .42, .36, '#7c6248'), x, 0, .3 - pz);
      put(block(w, .13, d, '#59616a'), 0, 2.5); put(block(w - .5, .24, d - .55, '#4b535c'), 0, 2.63); put(block(w - .3, .12, .28, '#3f464e'), 0, 2.87);
      put(new Mesh(own(new PlaneGeometry(px * 2, 2)), own(new MeshBasicMaterial({ color: '#d2e8ec', transparent: true, opacity: .42, side: DoubleSide, depthWrite: false }))), 0, 1.3, -pz);
      return bake(g);
    },
    /** 정류장 표지판 기둥: 동그란 버스 표시와 노선판 */
    stopPole(color) {
      const { g, put } = group(); put(block(.08, 2.75, .08, '#56606c')); put(block(.34, .05, .34, '#6b747c'));
      const face = own(board(160, 300, (c, w) => { busMark(c, w / 2, 76, 72, color); c.fillStyle = '#fff'; c.beginPath(); c.roundRect(18, 160, w - 36, 136, 10); c.fill(); c.fillStyle = color; c.fillRect(18, 160, w - 36, 26); c.fillStyle = '#9aa6b2'; for (let i = 0; i < 4; i += 1) c.fillRect(34, 202 + i * 22, i % 2 ? 66 : 88, 9); }));
      put(plate(face, .62, 1.16), 0, 2.1); return bake(g);
    },
    /** 가로등: 팔이 찻길 위로 */
    lamp({ tall, arm }) {
      const { g, put } = group(); put(block(.16, tall, .16, '#59636c')); put(block(.3, .5, .3, '#4b545c')); put(block(.09, .09, arm, '#59636c'), 0, tall - .1, arm / 2); put(block(.26, .12, .6, '#f3ead0'), 0, tall - .2, arm);
      return bake(g);
    },
    /** 보행 신호등: 얼굴(look 재료)이 +z를 봄 */
    signal(look) {
      const { g, put } = group(); put(block(.11, SIGNAL.up + .1, .11, '#59636c')); put(block(.3, .12, .3, '#4b545c')); put(block(SIGNAL.wide, SIGNAL.tall, .18, '#22262a'), 0, SIGNAL.up);
      const out = bake(g); const face = new Mesh(own(new PlaneGeometry(SIGNAL.wide - .05, SIGNAL.tall - .06)), look); face.position.set(0, SIGNAL.up + SIGNAL.tall / 2, .1); out.add(face); out.userData.face = face; return out;
    },
    /** 길 이름 기둥: h = 동서로 뻗은 길, v = 남북으로 뻗은 길의 이름 재료 */
    nameSign(h, v) {
      const { g, put } = group(); put(block(.09, 3.4, .09, '#6c757d')); const out = bake(g); const geo = own(new PlaneGeometry(1.3, .36));
      for (const [look, y, base] of [[h, 3.2, 0], [v, 2.78, Math.PI / 2]]) for (const k of [0, Math.PI]) { const m = new Mesh(geo, look); m.position.set(Math.sin(base + k) * .07, y, Math.cos(base + k) * .07); m.rotation.y = base + k; out.add(m); }
      return out;
    },
    /** 횡단보도를 막는 공사 울타리 (긴 쪽 = x) */
    barrier() {
      const { g, put } = group(); const w = ZEBRA.half * 2 - 1.1; const n = 6; /* 양 끝의 고깔까지 횡단보도 너비 안에 */
      for (let i = 0; i < n; i += 1) for (const y of [.45, .85]) put(block(w / n, .24, .08, i % 2 ? '#fff6ee' : '#f2701d'), -w / 2 + (i + .5) * (w / n), y);
      for (const x of [-w / 2 + .2, w / 2 - .2]) put(block(.08, 1.05, .34, '#7d868d'), x);
      for (const x of [-w / 2 - .3, w / 2 + .3]) for (const [r, y, h, c] of [[.4, 0, .06, '#c94f12'], [.26, .06, .26, '#f2701d'], [.19, .32, .12, '#fff'], [.12, .44, .2, '#f2701d']]) put(block(r, h, r, c), x, y);
      return bake(g);
    },
  };
}
