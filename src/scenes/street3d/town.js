import { BackSide, BufferAttribute, BufferGeometry, CanvasTexture, CylinderGeometry, DoubleSide, Group, Matrix4, Mesh, MeshBasicMaterial, MirroredRepeatWrapping, PlaneGeometry, Points, PointsMaterial, SRGBColorSpace, Vector3 } from 'three';
import { loadCars, makeCar } from './cars.js';
import { signalFace } from './crossing.js';
import { makeKit, skyPicture } from './kit.js';
import { fitStage, isWeak, makeStage } from './stage.js';
import { between, planTown, U, WAIT, WIDTH } from './townPlan.js';
import { dice } from './traffic.js';

// 걷는 동네 3D (2026-12-25 선생님 '파는 게임처럼'): 지도 그대로의 거리를, 내 캐릭터 뒤에서 따라가며 봄
// - 무엇이 어디에 서는지는 townPlan.js. 여기서는 세우고 그림. 캐릭터와 누르는 단추는 화면 위(StreetWalk.jsx)에 얹음
export const CAM = { W: 1280, H: 720, f: 860, h: 3.05, yh: 212 }; // 캐릭터보다 조금 높은 눈
export const BACK = 8.4;    // 캐릭터 뒤로 물러난 거리
const LIFT = .14;           // 인도 높이
export const TALL = 1.95;   // 캐릭터 키 (귀엽게 조금 크게)
const TAU = Math.PI * 2;
export const wrap = (a) => { const r = ((a + Math.PI) % TAU + TAU) % TAU - Math.PI; return r === -Math.PI ? Math.PI : r; };
const URL0 = import.meta.env?.BASE_URL ?? '/';
/** 걷기 전에 미리: 차 모형과 건물 그림 */
export const loadTown = () => { for (const n of [...Object.keys(WIDTH), 'tree', 'fringe']) { const im = new Image(); im.src = `${URL0}town/front/${n}.webp`; } return loadCars(); };

/** 여러 상자를 한 번에 그리게 합침 (색칠한 상자만) */
function bake(group, own, material) {
  group.updateMatrixWorld(true); const pos = []; const col = []; const v = new Vector3();
  group.traverse((m) => { if (!m.isMesh) return; const p = m.geometry.attributes.position; const c = m.geometry.attributes.color; for (let i = 0; i < p.count; i += 1) { v.fromBufferAttribute(p, i).applyMatrix4(m.matrixWorld); pos.push(v.x, v.y, v.z); col.push(c.getX(i), c.getY(i), c.getZ(i)); } });
  const g = own(new BufferGeometry()); g.setAttribute('position', new BufferAttribute(new Float32Array(pos), 3)); g.setAttribute('color', new BufferAttribute(new Float32Array(col), 3));
  return new Mesh(g, material);
}
/** 같은 재료의 땅 조각들을 한 번에 그리게 합침 */
function pave(list, own) {
  const by = new Map(); for (const m of list) { if (!by.has(m.material)) by.set(m.material, []); by.get(m.material).push(m); }
  return [...by].map(([material, ms]) => {
    const pos = []; const uv = []; const idx = [];
    for (const m of ms) { const g = m.geometry; const n = pos.length / 3; const p = g.attributes.position.array; const u = g.attributes.uv.array; for (const x of p) pos.push(x); for (const x of u) uv.push(x); for (const i of g.index.array) idx.push(i + n); }
    const g = own(new BufferGeometry()); g.setAttribute('position', new BufferAttribute(new Float32Array(pos), 3)); g.setAttribute('uv', new BufferAttribute(new Float32Array(uv), 2)); g.setIndex(idx); return new Mesh(g, material);
  });
}
const breathe = () => new Promise((ok) => { setTimeout(ok, 0); }); // 한꺼번에 하다가 화면이 멈추지 않게 숨 돌리기
const FONT = '"Pretendard", "Malgun Gothic", "Noto Sans KR", sans-serif';
function board(w, h, draw) { const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d'), w, h); const t = new CanvasTexture(c); t.colorSpace = SRGBColorSpace; t.anisotropy = 8; return t; }
const fitText = (g, text, x, y, max, px, weight = 900) => { let s = px; do { g.font = `${weight} ${s}px ${FONT}`; s -= 3; } while (g.measureText(text).width > max && s > 12); g.fillText(text, x, y); };
function busMark(g, x, y, r, color) { g.fillStyle = '#fff'; g.beginPath(); g.arc(x, y, r, 0, 7); g.fill(); g.fillStyle = color; g.beginPath(); g.arc(x, y, r * .89, 0, 7); g.fill(); g.fillStyle = '#fff'; g.beginPath(); g.roundRect(x - r * .48, y - r * .54, r * .96, r * .9, r * .15); g.fill(); g.fillRect(x - r * .37, y + r * .30, r * .2, r * .2); g.fillRect(x + r * .17, y + r * .30, r * .2, r * .2); g.fillStyle = color; g.fillRect(x - r * .37, y - r * .40, r * .74, r * .38); g.beginPath(); g.arc(x - r * .29, y + r * .15, r * .08, 0, 7); g.arc(x + r * .29, y + r * .15, r * .08, 0, 7); g.fill(); }

/** 신호 없는 횡단보도를 지나는 차들의 지금 자리 (지도 칸). 때는 engine/street.js 가 정함 */
const REACH = 230;
export function passersAt(map, plan, state) {
  const cars = []; const danger = [];
  for (const id of Object.keys(plan)) {
    const e = map.edges.find((x) => x.id === id); if (!e) continue;
    const [a, b] = [e.a, e.b].map((n) => map.nodes.find((x) => x.id === n)); const len = Math.hypot(b.x - a.x, b.y - a.y) || 1; const rx = -(b.y - a.y) / len; const ry = (b.x - a.x) / len; const st = state(id); if (st.danger) danger.push(id);
    for (const c of st.cars) { const s = c.dir === 'L' ? 1 : -1; const d = s * (c.progress * 2 - 1) * REACH; const k = 26 * s; cars.push({ x: (a.x + b.x) / 2 + rx * d - ry * -k * .0 + (Math.abs(rx) > .5 ? 0 : k * -1 * Math.sign(ry)), y: (a.y + b.y) / 2 + ry * d + (Math.abs(rx) > .5 ? k * Math.sign(rx) : 0), angle: Math.atan2(ry * s, rx * s), roll: c.progress * 2 * REACH * U }); }
  }
  return { cars, danger };
}

/** 세워 두기만 하고, go()를 부르면 움직이기 시작함 (rest() = 쉼). @returns { go, rest, jump, follow, taps, set, trail, crowd, passing, dispose } */
export async function makeTown(canvas, { map, stops = [], rain = false, calm = false, goal = null }) {
  if (isWeak()) throw new Error('느린 컴퓨터 → 지도로');
  const cars3 = await loadCars();
  const plan = planTown(map); const kit = makeKit(); const { flat, block, building, tree, shade, own } = kit;
  const stage = makeStage(canvas, { cam: CAM, rain, clear: false, fog: [44, 128], sun: [8, 9, 5] }); const { scene, camera } = stage;
  const mist = rain ? '#c6d0d6' : '#d9ecf5'; scene.fog.color.set(mist);
  const add = (o, x = 0, y = 0, up = 0, turn = 0) => { o.position.set(x, up, y); o.rotation.y = turn; scene.add(o); return o; };
  const plain = own(new MeshBasicMaterial({ vertexColors: true })); const solids = new Group(); const post = (o, x, y, up = LIFT, turn = 0) => { o.position.set(x, up, y); o.rotation.y = turn; solids.add(o); };

  // ── 하늘: 나를 둘러싼 둥근 벽 (돌아서면 하늘도 함께 돎) ──
  const sky = own(skyPicture(2048, 760, 640, { rain, seed: 61 })); sky.wrapS = MirroredRepeatWrapping; sky.repeat.set(4, 1); sky.offset.x = .5; // 이음매가 길 쪽(동서남북)에 오지 않게
  const dome = new Mesh(own(new CylinderGeometry(190, 190, 110, 48, 1, true)), own(new MeshBasicMaterial({ map: sky, side: BackSide, fog: false, depthWrite: false }))); dome.renderOrder = -5; scene.add(dome);
  const cap = new Mesh(own(new PlaneGeometry(420, 420)), own(new MeshBasicMaterial({ color: rain ? '#93a4b4' : '#2f92ea', fog: false }))); cap.rotation.x = Math.PI / 2; scene.add(cap);

  // ── 땅 ──
  const floor = []; const lay = (m) => floor.push(m);
  const rect = (key, q, up, o) => lay(flat(key, q.x0, q.x1, -q.y1, -q.y0, up, o));
  lay(flat('grass', -240, 380, -360, 260, -.04, { meters: 9 }));
  for (const q of plan.ground) { if (q.kind === 'road') rect('road', q, 0, { meters: 5 }); else if (q.kind === 'walk') rect('walk', q, LIFT, { meters: 2 }); else rect('grass', q, LIFT - .01, { meters: 8 }); }
  for (const q of plan.yards) rect('slab', q, LIFT + .004, { meters: 1.6 });
  for (const b of plan.blocks) { // 가게 앞 띠
    const band = 1.5; for (const [on, q] of [[b.n, { ...b, y1: b.y0 + band }], [b.s, { ...b, y0: b.y1 - band }], [b.w, { ...b, x1: b.x0 + band }], [b.e, { ...b, x0: b.x1 - band }]]) if (on) rect('slab', q, LIFT + .002, { meters: 1.6 });
  }
  for (const q of plan.lines) lay(q.kind === 'gold' ? flat(null, q.x0, q.x1, -q.y1, -q.y0, .012, { color: rain ? '#c9a13c' : '#e8b23a' }) : flat('paint', q.x0, q.x1, -q.y1, -q.y0, .012));
  for (const c of plan.curbs) post(block(c.h ? c.to - c.from : .2, LIFT, c.h ? .2 : c.to - c.from, c.low ? '#c4b8ad' : '#d9cdc4'), c.h ? (c.from + c.to) / 2 : c.at, c.h ? c.at : (c.from + c.to) / 2, .002);
  for (const c of plan.crossings) {
    const bar = (a, b, m, n, key, up, o) => lay(c.along === 'x' ? flat(key, a, b, -n, -m, up, o) : flat(key, m, n, -b, -a, up, o));
    for (let p = c.from + .3; p + .45 < c.to; p += .95) bar(p, p + .5, c.c - c.half, c.c + c.half, 'paint', .014);
    for (const [p, q] of [[c.from - .95, c.from - .3], [c.to + .3, c.to + .95]]) bar(p, q, c.c - c.half, c.c + c.half, 'dots', LIFT + .008);
  }

  await breathe();

  const nearby = []; // 나와 카메라 사이에 오면 감추는 것들 (기둥·돌출 간판)

  // ── 건물 ──
  const TURN = { s: 0, n: Math.PI, e: Math.PI / 2, w: -Math.PI / 2 }; const houses = [];
  const skirt = own(board(8, 64, (g, w, h) => { const l = g.createLinearGradient(0, 0, 0, h); l.addColorStop(0, 'rgba(40,30,34,.42)'); l.addColorStop(1, 'rgba(40,30,34,0)'); g.fillStyle = l; g.fillRect(0, 0, w, h); })); const skirtMat = own(new MeshBasicMaterial({ map: skirt, transparent: true, depthWrite: false }));
  /** 가게 앞면 간판 자리 [왼쪽(-)·오른쪽(+), 높이 (그림 키의 비율), 너비 (건물 너비의 비율)] */
  const SIGN_AT = { store: [0, .70, .40], pharmacy: [-.27, .735, .32], shop: [0, .645, .46], cafe: [0, .665, .36], bank: [0, .745, .36], public: [-.03, .665, .34], community: [-.16, .60, .30], library: [0, .50, .30], villa: [0, .235, .30], apartment: [0, .80, .34], bakery: [0, .66, .34] };
  const namePlate = (text, mine) => own(board(512, 150, (g, w, h) => { g.fillStyle = mine ? '#d95f00' : '#2f4a63'; g.beginPath(); g.roundRect(0, 0, w, h, 26); g.fill(); g.fillStyle = '#fffdf6'; g.beginPath(); g.roundRect(9, 9, w - 18, h - 18, 19); g.fill(); g.fillStyle = mine ? '#c14f00' : '#22384d'; g.textAlign = 'center'; g.textBaseline = 'middle'; fitText(g, text, w / 2, h / 2 + 4, w - 44, 82); }));
  for (const [i, l] of plan.lots.entries()) {
    if (i % 30 === 29) await breathe();
    const g = building(l.pic, l.w, l.depth, { both: l.both }); add(g, l.x, l.y, LIFT, TURN[l.face]); houses.push({ g, box: l.box, mark: l.mark });
    const sk = new Mesh(own(new PlaneGeometry(l.w * .94, 1.25)), skirtMat); sk.rotation.x = -Math.PI / 2; sk.position.set(0, .012, .62); sk.renderOrder = 1; g.add(sk);
    if (l.name && !(l.mark && l.both && l.x < plan.at.get(map.places.home)?.x)) { // 돌출 간판: 걸어오는 사람이 읽게 벽에서 튀어나옴
      const mine = goal?.building === l.id; const t = namePlate(l.name, mine); const m = own(new MeshBasicMaterial({ map: t, transparent: true, alphaTest: .4 })); const w = 1.95; const h = .57; const at = Math.min(3.1, g.userData.tall * .74);
      const flag = new Group(); const p = new Mesh(own(new PlaneGeometry(w, h)), m); p.rotation.y = Math.PI / 2; const q = new Mesh(p.geometry, m); q.position.x = -.01; q.rotation.y = -Math.PI / 2; flag.add(p, q);
      g.updateMatrixWorld(true); flag.position.copy(g.localToWorld(new Vector3(-l.w * .5 + .55, at, w / 2 + .12))); flag.rotation.y = TURN[l.face]; scene.add(flag); nearby.push(flag);
      const [fx, fy, fw] = SIGN_AT[l.pic] ?? [0, .62, .3]; const wide = Math.max(2.1, l.w * fw) * (mine ? 1.15 : 1); const front = new Mesh(own(new PlaneGeometry(wide, (wide * 150) / 512)), m); front.position.set(l.w * fx, g.userData.height * fy, .14); g.add(front);
    }
  }
  for (const f of plan.fences) { const flatOn = f.face === 's' || f.face === 'n'; const c = block(flatOn ? f.w : .3, 1.35, flatOn ? .3 : f.w, '#d8ccb6'); const t = block(flatOn ? f.w : .62, .26, flatOn ? .62 : f.w, '#59626c'); post(c, f.x, f.y); post(t, f.x, f.y, LIFT + 1.35); }

  // ── 나무·공원·화분·가로등 ──
  const greens = []; const plant = (name, x, y, h) => { const t = tree(name, h); add(t, x, y, LIFT); greens.push(t); };
  plan.gardens.forEach((p, i) => plant(i % 3 === 1 ? 'fringe' : 'tree', p.x, p.y, p.h));
  for (const p of plan.parks) {
    rect('grass', p, LIFT + .01, { meters: 6 }); const w = p.x1 - p.x0; const d = p.y1 - p.y0; const s = p.face === 's' ? 1 : -1; const front = s > 0 ? p.y1 : p.y0;
    for (const [i, [a, b]] of [[.10, .35], [.30, .7], [.52, .42], [.72, .72], [.90, .36], [.2, .95], [.62, .95]].entries()) plant(i % 3 === 2 ? 'fringe' : 'tree', p.x0 + w * a, front - s * Math.min(d - 1, 2.2 + d * b * .8), 4.6 + (i % 2) * .7);
    for (const a of [.22, .42, .62, .8]) { post(block(1.7, .09, .5, '#a8713f'), p.x0 + w * a, front - s * 1.5, LIFT + .42); post(block(1.7, .5, .08, '#a8713f'), p.x0 + w * a, front - s * 1.78, LIFT + .56); for (const k of [-.7, .7]) post(block(.09, .42, .42, '#5d6469'), p.x0 + w * a + k, front - s * 1.5); }
    post(block(3.4, .9, .14, '#7c5a3c'), (p.x0 + p.x1) / 2, front - s * .55, LIFT + .5); for (const k of [-1.5, 1.5]) post(block(.14, .6, .14, '#5b4330'), (p.x0 + p.x1) / 2 + k, front - s * .55);
    for (const k of [0, Math.PI]) add(new Mesh(own(new PlaneGeometry(3.2, .74)), own(new MeshBasicMaterial({ map: namePlate(p.name, false) }))), (p.x0 + p.x1) / 2, front - s * .55 + (k ? -.09 : .09), LIFT + .95, k);
  }
  const FLOWER = [['#e4572e', '#f7b32b'], ['#e86aa6', '#fff1f5'], ['#f2c230', '#f58f29']]; const rnd = dice(77);
  for (const p of plan.pots) {
    const [a, b] = p.h ? [1.5, .5] : [.5, 1.5]; post(block(a, .42, b, '#b98a5c'), p.x, p.y); post(block(a - .1, .12, b - .1, '#5f8f46'), p.x, p.y, LIFT + .42);
    for (let i = 0; i < 6; i += 1) { const k = -.6 + i * .24; const c = FLOWER[p.tone][i % 2]; post(block(.17, .17 + rnd() * .1, .17, c), p.x + (p.h ? k : (rnd() - .5) * .2), p.y + (p.h ? (rnd() - .5) * .2 : k), LIFT + .52); }
  }
  const lampPost = (() => { const g = new Group(); g.add(block(.13, 4.6, .13, '#59636c')); const arm = block(1, .08, .08, '#59636c'); arm.position.set(-.5, 4.5, 0); const head = block(.5, .13, .22, '#f3ead0'); head.position.set(-.95, 4.42, 0); g.add(arm, head); return bake(g, own, plain).geometry; })();
  for (const p of plan.lamps) { const m = new Mesh(lampPost, plain); add(m, p.x, p.y, LIFT, { s: Math.PI / 2, n: -Math.PI / 2, e: Math.PI, w: 0 }[p.turn]); nearby.push(m); }

  // ── 길 이름 ──
  const street = new Map(); const nameOf = (n) => { if (!street.has(n)) street.set(n, own(new MeshBasicMaterial({ map: own(board(420, 116, (g, w, h) => { g.fillStyle = '#fff'; g.beginPath(); g.roundRect(0, 0, w, h, 18); g.fill(); g.fillStyle = '#1f4fb4'; g.beginPath(); g.roundRect(7, 7, w - 14, h - 14, 13); g.fill(); g.fillStyle = '#fff'; g.textAlign = 'center'; g.textBaseline = 'middle'; fitText(g, n, w / 2, h / 2 + 3, w - 40, 66); })) }))); return street.get(n); };
  const plateGeo = own(new PlaneGeometry(1.45, .40));
  for (const q of plan.signs) { const g = new Group(); g.add(block(.1, 3.5, .1, '#6c757d')); add(g, q.x, q.y, LIFT); nearby.push(g); for (const [n, up, base] of [[q.h, 3.35, 0], [q.v, 2.82, Math.PI / 2]]) for (const k of [0, Math.PI]) { const m = new Mesh(plateGeo, nameOf(n)); const t = base + k; m.position.set(Math.sin(t) * .07, up, Math.cos(t) * .07); m.rotation.y = t; g.add(m); } }

  // ── 신호등 ──
  const faces = { red: signalFace(), green: signalFace() }; faces.red.show(false); faces.green.show(true); own(faces.red.t); own(faces.green.t);
  const lamp = Object.fromEntries(['red', 'green'].map((k) => [k, own(new MeshBasicMaterial({ map: faces[k].t, fog: false, toneMapped: false }))])); const lampGeo = own(new PlaneGeometry(.46, 1.06)); const lights = [];
  for (const p of plan.poles) {
    const t = p.along === 'x' ? (p.look > 0 ? Math.PI / 2 : -Math.PI / 2) : p.look > 0 ? 0 : Math.PI; const dx = Math.sin(t); const dy = Math.cos(t);
    const g = new Group(); g.add(block(.12, 3.3, .12, '#7d868d')); const head = block(.56, 1.18, .22, '#22262a'); head.position.y = 2.28; head.rotation.y = t; g.add(head);
    const m = new Mesh(lampGeo, lamp.red); m.position.set(dx * .13, 2.87, dy * .13); m.rotation.y = t; g.add(m); add(g, p.x, p.y, LIFT); nearby.push(g); lights.push({ m, id: p.signal, g, dx, dy });
  }

  // ── 정류장 ──
  const signs = []; const huts = [];
  const drawStop = (s, look) => board(620, 420, (g, w) => {
    const color = look?.color ?? (s.mine ? '#d95f00' : '#1f5fc4'); busMark(g, w / 2, 92, 90, color); const big = look?.big;
    g.fillStyle = '#fff'; g.beginPath(); g.roundRect(0, 192, w, 226, 34); g.fill(); g.fillStyle = color; g.beginPath(); g.roundRect(9, 201, w - 18, 208, 27); g.fill(); g.fillStyle = '#fff'; g.textAlign = 'center'; g.textBaseline = 'middle';
    fitText(g, s.name, w / 2, big ? 246 : 266, w - 56, big ? 62 : 84); if (s.toward) { g.fillStyle = big ? '#ffe9a8' : '#e7f0ff'; fitText(g, s.toward, w / 2, big ? 338 : 356, w - 56, big ? 88 : 52, big ? 900 : 700); }
  });
  for (const s of plan.stops) {
    const info = stops.find((x) => x.id === s.id); const k = s.south ? 1 : -1; const X = (dx) => s.x + dx; const Y = s.y + k * 1.15; // 인도 안쪽(찻길 반대쪽)에 쉼터
    const parts = new Group(); const part = (o, x, y, up) => { o.position.set(x, up, y); parts.add(o); };
    for (const dx of [-2.7, 2.7]) for (const dy of [-.62, .62]) part(block(.11, 2.5, .11, '#4d5a5e'), dx, dy, 0);
    part(block(3.6, .1, .46, '#a8713f'), -.4, k * .28, .45); for (const dx of [-1.9, 1.1]) part(block(.1, .45, .36, '#7c6248'), dx, k * .28, 0);
    part(block(6.2, .13, 1.9, '#59616a'), 0, 0, 2.5); part(block(5.7, .28, 1.3, '#4b535c'), 0, 0, 2.63); part(block(5.9, .14, .3, '#3f464e'), 0, 0, 2.91);
    const hut = new Group(); hut.add(bake(parts, own, plain)); const glass = new Mesh(own(new PlaneGeometry(5.4, 2)), own(new MeshBasicMaterial({ color: '#d2e8ec', transparent: true, opacity: .42, side: DoubleSide, depthWrite: false }))); glass.position.set(0, 1.3, k * .62); hut.add(glass); add(hut, s.x, Y, LIFT); huts.push(hut);
    const mast = new Group(); mast.add(block(.1, 2.3, .1, '#56606c')); add(mast, X(3.7), s.y - k * 1.25, LIFT); nearby.push(mast);
    const it = { ...s, name: info?.name ?? '정류장', toward: s.closed ? null : info?.toward, mine: goal?.stop === s.id }; const m = own(new MeshBasicMaterial({ map: own(drawStop(it)), transparent: true, alphaTest: .3, fog: false }));
    const p = new Mesh(own(new PlaneGeometry(2.5, 1.69)), m); add(p, X(3.7), s.y - k * 1.25, LIFT + 2.95); signs.push({ p, m, it });
  }

  // ── 공사로 막힌 횡단보도 ──
  const works = new Group(); const block2 = (list) => { solids.remove(works); for (const id of list) { const c = plan.crossings.find((x) => x.id === id); if (!c) continue; for (const e of [c.from + .7, c.to - .7]) { const w = (a, b) => (c.along === 'x' ? [e, c.c + a, b] : [c.c + a, e, b]); for (let i = 0; i < 6; i += 1) for (const up of [.55, .95]) { const [x, y] = w(-1.75 + i * .7, 0); const m = block(c.along === 'x' ? .1 : .7, .26, c.along === 'x' ? .7 : .1, i % 2 ? '#fff6ee' : '#f2701d'); m.position.set(x, up, y); works.add(m); } for (const a of [-2.15, 2.15]) { const [x, y] = w(a, 0); for (const [r, up, h, col] of [[.42, 0, .07, '#c94f12'], [.28, .07, .26, '#f2701d'], [.2, .33, .12, '#fff'], [.13, .45, .2, '#f2701d']]) { const m = block(r, h, r, col); m.position.set(x, up, y); works.add(m); } } } } solids.add(works); };
  block2(goal?.blocked ?? []);
  scene.add(bake(solids, own, plain), ...pave(floor, own)); await breathe();

  // ── 누르는 동그라미(바닥)·발자국 ──
  const ringArt = own(board(256, 256, (g) => { const l = g.createRadialGradient(128, 128, 10, 128, 128, 126); l.addColorStop(0, 'rgba(255,170,70,.85)'); l.addColorStop(.62, 'rgba(255,150,50,.42)'); l.addColorStop(1, 'rgba(255,150,50,0)'); g.fillStyle = l; g.fillRect(0, 0, 256, 256); g.lineWidth = 13; g.strokeStyle = 'rgba(255,255,255,.95)'; g.beginPath(); g.arc(128, 128, 88, 0, 7); g.stroke(); }));
  const rings = Array.from({ length: 5 }, () => { const m = new Mesh(own(new PlaneGeometry(1.9, 1.9)), own(new MeshBasicMaterial({ map: ringArt, transparent: true, depthWrite: false, fog: false }))); m.renderOrder = 4; m.visible = false; const g = new Group(); m.rotation.x = -Math.PI / 2; g.add(m); g.visible = false; scene.add(g); return { g, m }; });
  const foot = own(board(64, 96, (g) => { g.fillStyle = '#ff8a1f'; g.beginPath(); g.ellipse(32, 34, 17, 26, 0, 0, 7); g.fill(); g.beginPath(); g.ellipse(32, 78, 12, 13, 0, 0, 7); g.fill(); })); const footMat = own(new MeshBasicMaterial({ map: foot, transparent: true, depthWrite: false, fog: false })); const footGeo = own(new PlaneGeometry(.42, .63)); let trail = null;

  // ── 차: 큰길을 오가며 신호에 섬 ──
  const lanes = []; const big = plan.roads.find((r) => r.h && r.lanes >= 4);
  if (big && !calm) {
    const lw = (big.y1 - big.y0) / 4; const vs = plan.roads.filter((r) => !r.h); const span = big.x1 - big.x0; const kinds = [['sedan', 1], ['hatch', 2], ['van', 3], ['sedan', 4], ['truck', 0], ['hatch', 5], ['sedan', 6]]; let n = 0;
    for (let i = 0; i < 4; i += 1) {
      const dir = i < 2 ? -1 : 1; const y = big.y0 + lw * (i + .5);
      const lines = vs.map((v) => { const c = plan.crossings.filter((k) => k.road === big && k.signal).sort((a, b) => Math.abs(a.c - (v.x0 + v.x1) / 2) - Math.abs(b.c - (v.x0 + v.x1) / 2))[0]; return { signal: c?.signal ?? null, s: dir > 0 ? v.x0 - v.sw - 1.5 - big.x0 : big.x1 - (v.x1 + v.sw + 1.5) }; }).filter((l) => l.signal).sort((a, b) => a.s - b.s);
      const cars = []; for (let s = 14 + i * 9; s < span - 10; s += 46 + rnd() * 26) { const [kind, tint] = kinds[n % kinds.length]; n += 1; const m = makeCar(cars3, { kind, tint, taxi: tint === 6 }); const g = new Group(); g.add(m.root); const sh = shade(4.9, 2.2, .5); sh.position.y = .02; g.add(sh); scene.add(g); cars.push({ m, g, s, v: 7.5, len: 4.7, roll: 0 }); }
      lanes.push({ dir, y, lines, cars, v0: 7.6 + (i % 2) * .9 });
    }
  }
  const flowTurn = { sedan: null }; void flowTurn;
  const drive = (dt, halt) => { for (const L of lanes) { if (L.off) continue; const row = [...L.cars].sort((a, b) => b.s - a.s); const span = big.x1 - big.x0; row.forEach((c, i) => { const lead = row[i - 1]; let room = lead ? lead.s - lead.len - c.s : Infinity; for (const l of L.lines) if (halt(l.signal)) { const d = l.s - c.s; if (d > -.4 && d > (c.v * c.v) / 12 - .6 && d < room) room = d; } const want = Math.min(L.v0, Math.sqrt(Math.max(0, 2 * 3.2 * (room - 1.4)))); c.v += Math.max(-7 * dt, Math.min(2.4 * dt, want - c.v)); c.v = Math.max(0, c.v); c.s += c.v * dt; c.roll += c.v * dt; if (c.s > span) { const tail = Math.min(...row.map((k) => k.s)); c.s = Math.min(0, tail - 9); } }); } };
  const park = () => { for (const L of lanes) for (const c of L.cars) { const x = L.dir > 0 ? big.x0 + c.s - c.len / 2 : big.x1 - c.s + c.len / 2; c.g.position.set(x, .01, L.y); c.g.rotation.y = L.dir > 0 ? Math.PI : 0; c.m.pose(c.roll); } };
  // 신호 없는 횡단보도를 지나는 차 (engine/street.js가 정한 때에)
  const passers = []; const passing = (list) => { list.forEach((p, i) => { if (!passers[i]) { const [kind, tint] = [['sedan', 4], ['truck', 0], ['van', 1]][i % 3]; const m = makeCar(cars3, { kind, tint }); const g = new Group(); g.add(m.root); const sh = shade(4.9, 2.2, .5); sh.position.y = .02; g.add(sh); scene.add(g); passers[i] = { m, g }; } const c = passers[i]; c.g.visible = true; c.g.position.set(p.x * U, .01, p.y * U); c.g.rotation.y = Math.PI - p.angle; c.m.pose(p.roll); }); for (let i = list.length; i < passers.length; i += 1) if (passers[i]) passers[i].g.visible = false; };

  const alarm = own(new MeshBasicMaterial({ color: '#ff3b30', transparent: true, opacity: .45, depthWrite: false })); const alarms = plan.crossings.filter((c) => !c.signal).map((c) => { const m = c.along === 'x' ? flat(null, c.from, c.to, -c.c - c.half, -c.c + c.half, .02, { color: '#ff3b30' }) : flat(null, c.c - c.half, c.c + c.half, -c.to, -c.from, .02, { color: '#ff3b30' }); m.material = alarm; m.visible = false; m.renderOrder = 2; scene.add(m); return { id: c.id, m }; });

  // ── 길을 걷는 이웃들 (우리 반 캐릭터와 같은 그림체) ──
  const folk = []; const FOLK_TALL = 1.9; const folkGeo = own(new PlaneGeometry(FOLK_TALL * .75, FOLK_TALL));
  const crowd = (people) => {
    const near = new Set(plan.stops.map((s) => s.node)); const paths = map.edges.filter((e) => e.kind === 'sidewalk' && !near.has(e.a) && !near.has(e.b)).map((e) => ({ a: plan.at.get(e.a), b: plan.at.get(e.b) })).filter((e) => Math.hypot(e.a.x - e.b.x, e.a.y - e.b.y) > 9).sort((p, q) => Math.hypot((p.a.x + p.b.x) / 2 - me.x, (p.a.y + p.b.y) / 2 - me.y) - Math.hypot((q.a.x + q.b.x) / 2 - me.x, (q.a.y + q.b.y) / 2 - me.y));
    people.forEach((art) => {
      const i = folk.length; const p = paths[i % paths.length]; if (!p) return; /* 가까운 인도마다 한 명씩 */ const tex = Object.fromEntries(Object.entries(art).map(([k, c]) => { const t = own(new CanvasTexture(c)); t.colorSpace = SRGBColorSpace; return [k, t]; }));
      const m = new Mesh(folkGeo, own(new MeshBasicMaterial({ map: tex.side1, transparent: true, alphaTest: .4, side: DoubleSide }))); m.position.y = FOLK_TALL * .47; const g = new Group(); g.add(m, shade(.9, .5, .4)); scene.add(g);
      const len = Math.hypot(p.b.x - p.a.x, p.b.y - p.a.y); folk.push({ g, m, tex, p, len, d: (len * ((i * 37) % 100)) / 100, dir: i % 2 ? 1 : -1, v: 1.15 + (i % 3) * .14, was: '' });
    });
  };
  const stroll = (dt) => { for (const f of folk) {
    f.d += f.dir * f.v * dt; if (f.d > f.len) { f.d = f.len; f.dir = -1; } else if (f.d < 0) { f.d = 0; f.dir = 1; }
    const ux = (f.p.b.x - f.p.a.x) / f.len; const uy = (f.p.b.y - f.p.a.y) / f.len; const side = .95 * f.dir; const x = f.p.a.x + ux * f.d - uy * side; const y = f.p.a.y + uy * f.d + ux * side; f.g.position.set(x, LIFT, y); f.m.rotation.y = -yaw - Math.PI / 2;
    const ahead = (ux * Math.cos(yaw) + uy * Math.sin(yaw)) * f.dir; const right = (-ux * Math.sin(yaw) + uy * Math.cos(yaw)) * f.dir; const two = 1 + (Math.floor((f.d * 1.7) % 2 + 2) % 2); const pose = Math.abs(ahead) > .72 ? `${ahead > 0 ? 'back' : 'walk'}${two}` : `side${two}`;
    if (pose !== f.was) { f.was = pose; f.m.material.map = f.tex[pose]; } f.m.scale.x = pose.startsWith('side') && right < 0 ? -1 : 1; f.m.position.y = FOLK_TALL * .47 + (two === 2 ? .03 : 0); f.g.visible = Math.hypot(x - cam.x, y - cam.y) > 3.4;
  } };
  const PETALS = 70; let petals = null;
  if (!rain && !calm) {
    const xyz = new Float32Array(PETALS * 3); for (let i = 0; i < PETALS; i += 1) { xyz[i * 3] = (rnd() - .5) * 26; xyz[i * 3 + 1] = rnd() * 6; xyz[i * 3 + 2] = (rnd() - .5) * 26; }
    const g = own(new BufferGeometry()); g.setAttribute('position', new BufferAttribute(xyz, 3)); const t = own(board(32, 32, (q) => { q.translate(16, 16); q.rotate(.7); q.fillStyle = '#fffdf4'; q.beginPath(); q.ellipse(0, 0, 12, 6, 0, 0, 7); q.fill(); }));
    petals = new Points(g, own(new PointsMaterial({ map: t, size: .13, transparent: true, alphaTest: .3, depthWrite: false, fog: false }))); petals.frustumCulled = false; scene.add(petals);
  }
  const drift = (dt) => { if (!petals) return; const p = petals.geometry.attributes.position; for (let i = 0; i < PETALS; i += 1) { let x = p.getX(i) + dt * (.5 + Math.sin(clock * .9 + i) * .45); let y = p.getY(i) - dt * (.34 + (i % 5) * .05); let z = p.getZ(i) + dt * Math.cos(clock * .7 + i * 2) * .4; if (y < .16) y = 5.6 + (i % 7) * .2; const wrapAt = (v, c) => (v - c > 13 ? v - 26 : v - c < -13 ? v + 26 : v); x = wrapAt(x, me.x); z = wrapAt(z, me.y); p.setXYZ(i, x, y, z); } p.needsUpdate = true; };

  // ── 카메라 ──
  let onFrame = null; let onWeak = null; // 보여 주는 쪽(StreetWalk)이 go()로 알려 줌
  let before = null; let standing = null; const anchor = new Group(); scene.add(anchor); // 정류장에 서서 볼 때: anchor = 내 발밑, 내가 보는 쪽이 앞(-z)
  const lens = (c) => { camera.fov = (2 * Math.atan(c.H / 2 / c.f) * 180) / Math.PI; camera.setViewOffset(c.W, c.H, 0, c.H / 2 - c.yh, c.W, c.H); camera.updateProjectionMatrix(); };
  const me = { x: 0, y: 0 }; let yaw = 0; let want = 0; let first = true; let state = {}; let taps = []; let moving = false;
  const cam = { x: 0, y: 0 }; const m4 = new Matrix4(); const v3 = new Vector3();
  const face = (t) => { t.rotation.y = Math.atan2(cam.x - t.position.x, cam.y - t.position.z); };
  const watchBus = () => { // 정류장에서: 버스가 오는 길 앞의 기둥·간판만 비켜 줌
    const { x, y, h } = standing; const fx = Math.cos(yaw); const fy = Math.sin(yaw); cam.x = x; cam.y = y; camera.position.set(x, h, y); camera.rotation.set(0, -yaw - Math.PI / 2, 0); dome.position.set(x, 40.6, y); cap.position.set(x, 95, y); camera.updateMatrixWorld();
    const inWay = (o, wide = 0) => { const dx = o.position.x - x; const dy = o.position.z - y; const f = dx * fx + dy * fy; const r = -dx * fy + dy * fx; return f > -1 && f < 26 && r > -2.9 - wide && r < 7; };
    for (const q of houses) q.g.visible = !between(cam, cam, q.box, .6); for (const g of nearby) g.visible = !inWay(g); for (const l of lights) if ((x - l.g.position.x) * l.dx + (y - l.g.position.z) * l.dy < 0) l.g.visible = false; /* 등을 돌린 신호등: 안내판 옆에 검은 판만 보여서 */ for (const t of greens) { t.visible = !inWay(t, 1.2); face(t); }
    for (const s of signs) s.p.visible = false; /* 내 정류장 이름은 화면의 표지판으로 */ for (const q of huts) q.visible = true;
  };
  const aim = () => {
    if (standing) { watchBus(); return; }
    const fx = Math.cos(yaw); const fy = Math.sin(yaw); const rx = -fy; const ry = fx; // 앞, 오른쪽 (지도 방향)
    cam.x = me.x - fx * BACK; cam.y = me.y - fy * BACK;
    camera.position.set(cam.x, CAM.h, cam.y); camera.rotation.set(0, -yaw - Math.PI / 2, 0); dome.position.set(cam.x, 40.6, cam.y); cap.position.set(cam.x, 95, cam.y); camera.updateMatrixWorld(); m4.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse.copy(camera.matrixWorld).invert());
    for (const h of houses) h.g.visible = !between(cam, me, h.box);
    for (const t of greens) { const d = Math.hypot(t.position.x - cam.x, t.position.z - cam.y); const f = (t.position.x - cam.x) * fx + (t.position.z - cam.y) * fy; t.visible = !(f > -1 && f < BACK + 1 && d < BACK + 2 && Math.abs((t.position.x - cam.x) * rx + (t.position.z - cam.y) * ry) < 2.6); t.rotation.y = Math.atan2(cam.x - t.position.x, cam.y - t.position.z); }
    for (const g of nearby) { const dx = g.position.x - cam.x; const dy = g.position.z - cam.y; const f = dx * fx + dy * fy; g.visible = !(f > -1 && f < BACK + .6 && Math.abs(dx * rx + dy * ry) < 3.1); }
    for (const s of signs) { const d = Math.hypot(s.p.position.x - cam.x, s.p.position.z - cam.y); s.p.rotation.y = Math.atan2(cam.x - s.p.position.x, cam.y - s.p.position.z); const k = Math.min(2.6, Math.max(1, d / 13)); s.p.scale.setScalar(k); s.p.position.y = LIFT + 2.1 + .85 * k; const f = (s.p.position.x - cam.x) * fx + (s.p.position.z - cam.y) * fy; s.p.visible = f > BACK - .8; }
    for (const h of huts) { const dx = h.position.x - cam.x; const dy = h.position.z - cam.y; const f = dx * fx + dy * fy; h.visible = !(f > -4 && f < BACK - 2.4 && Math.abs(dx * rx + dy * ry) < 4); }
  };
  /** 거리의 한 점(m) → 화면 비율(0~1)과 앞쪽 거리 */
  const project = (x, y, up = 0) => { v3.set(x, up, y).applyMatrix4(m4); const d = (x - cam.x) * Math.cos(yaw) + (y - cam.y) * Math.sin(yaw); return { x: (v3.x + 1) / 2, y: (1 - v3.y) / 2, d }; };
  /** 동그라미 자리: 갈 쪽에. 앞은 조금 멀리·높이(내 머리 위로 보이게), 옆은 내 옆, 뒤는 내 발밑 왼쪽 */
  const spotOf = (t) => {
    const a = wrap(t.angle - yaw); const k = Math.abs(a); const s = Math.min(1, Math.max(0, (k - .35) / .85)); const b = Math.min(1, Math.max(0, (k - 2.05) / .6));
    const r = Math.min(8.6 + (3.05 - 8.6) * s, Math.max(2.6, t.dist * U)) * (1 - b) + 1.5 * b; const top = rain ? 2.32 : 1.72; const up = (top + (1.05 - top) * s) * (1 - b) + .45 * b; /* 비 오는 날은 우산 위로 */ const slide = 1.75 * b;
    return { x: me.x + Math.cos(t.angle) * r + Math.sin(yaw) * slide, y: me.y + Math.sin(t.angle) * r - Math.cos(yaw) * slide, up };
  };

  let raf = 0; let prev = 0; let clock = 0; let dirty = true;
  const fit = fitStage(stage, canvas, CAM, () => { dirty = true; }, () => onWeak?.(false));
  canvas.addEventListener('webglcontextlost', () => onWeak?.(true)); // 그래픽이 끊기면 지도로
  const loop = (now) => {
    raf = requestAnimationFrame(loop); const took = prev ? now - prev : 16; prev = now; const dt = Math.min(.05, took / 1000); if (state.still && !dirty) return;
    const gap = wrap(want - yaw); if (first || calm) { yaw = want; first = false; } else yaw = wrap(yaw + Math.max(-3.6 * dt, Math.min(3.6 * dt, gap * (1 - Math.exp(-7 * dt)) + Math.sign(gap) * Math.min(Math.abs(gap), .25 * dt))));
    if (!state.still) { clock += dt; if (!calm) { drive(dt, (id) => (state.signals?.[id]?.phase ?? 'red') !== 'red'); if (moving || Math.abs(gap) > .01) fit.watch(took); } }
    if (!state.still && !calm) { stroll(dt); drift(dt); dome.rotation.y += dt * .0035; for (const [i, t] of greens.entries()) t.children[0].rotation.z = Math.sin(clock * 1.15 + i * 1.7) * .011; }
    park(); aim(); before?.(now, took);
    taps.forEach((t, i) => { const r = rings[i]; const p = spotOf(t); r.g.visible = Math.abs(wrap(t.angle - yaw)) > .7; r.m.visible = true; r.g.position.set(p.x, LIFT + .03, p.y); const s = 1 + (calm ? 0 : Math.sin(clock * 4.2 + i) * .05) + (t.next ? .12 : 0); r.m.scale.setScalar(s); r.m.material.opacity = state.dim && !t.next ? .55 : 1; });
    for (let i = taps.length; i < rings.length; i += 1) rings[i].g.visible = false;
    stage.draw(); dirty = false; onFrame?.({ project, spotOf, taps, me, yaw, turning: Math.abs(gap) > .05 });
  };
  await kit.ready(); aim();
  for (const h of houses) h.g.visible = true; // 그림을 조금씩 올려 두기 (처음 볼 때 끊기지 않게)
  const maps = new Set(); scene.traverse((m) => { if (m.material?.map) maps.add(m.material.map); }); let n = 0; for (const t of maps) { stage.renderer.initTexture(t); n += 1; if (n % 6 === 0) await breathe(); }
  await stage.renderer.compileAsync(scene, camera); aim(); stage.draw();
  return {
    plan, project, U,
    anchor,
    /** 정류장에 서서 버스가 오는 쪽을 봄. view = { cam: { W, H, f, h, yh }, turn, lane } (bus3d/road.js) */
    stand(id, { cam: c, turn, lane }) {
      const s = plan.stops.find((q) => q.id === id); const r = plan.roads.filter((q) => q.h).sort((a, b) => Math.abs(s.y - (a.y0 + a.y1) / 2) - Math.abs(s.y - (b.y0 + b.y1) / 2))[0]; const k = s.south ? 1 : -1; const curb = s.south ? r.y1 : r.y0;
      yaw = (s.south ? Math.PI : 0) + turn; want = yaw; first = false; standing = { x: s.x + k * WAIT, y: curb + k * (lane - 1.45), h: c.h }; lens(c); scene.fog.near = 62; scene.fog.far = 168;
      anchor.position.set(standing.x, 0, standing.y); anchor.rotation.y = -yaw - Math.PI / 2; taps = []; me.x = standing.x; me.y = standing.y; moving = true;
      state.signals = {}; for (const l of lights) l.m.material = lamp.red; /* 걷는 신호는 빨간불 = 차가 다님 */
      for (const L of lanes) { L.off = L.dir === k; for (const q of L.cars) q.g.visible = !L.off; } dirty = true;
    },
    go(on = {}) { onFrame = on.onFrame; onWeak = on.onWeak; before = on.before ?? null; cancelAnimationFrame(raf); prev = 0; first = true; raf = requestAnimationFrame(loop); },
    rest() {
      if (standing) { standing = null; moving = false; lens(CAM); scene.fog.near = 44; scene.fog.far = 128; for (const L of lanes) { L.off = false; for (const q of L.cars) q.g.visible = true; } }
      before = null; cancelAnimationFrame(raf); onFrame = null; onWeak = null; taps = []; if (trail) scene.remove(trail); trail = null; passing([]); alarms.forEach((a) => { a.m.visible = false; }); Object.assign(state, { still: false }); },
    /** 바로 그 자리로 (걸어가지 않고) */
    jump(p, heading) { me.x = p.x * U; me.y = p.y * U; want = heading; yaw = heading; first = true; dirty = true; },
    get folks() { return folk.length; },
    /** 캐릭터 자리(지도 칸)와 볼 쪽 */
    follow(p, heading, walking = false) { me.x = p.x * U; me.y = p.y * U; moving = walking; if (heading != null) want = heading; dirty = true; },
    get yaw() { return want; },
    taps(list) { taps = list.slice(0, rings.length); dirty = true; },
    set(x) { if (x.signals) for (const l of lights) l.m.material = (x.signals[l.id]?.phase ?? 'red') === 'red' ? lamp.red : lamp.green; if (x.stopStyle && x.stopStyle !== state.stopStyle) for (const s of signs) { const t = own(drawStop(s.it, x.stopStyle[s.it.id])); s.m.map = t; s.m.needsUpdate = true; } Object.assign(state, x); dirty = true; },
    trail(nodes) { if (trail) scene.remove(trail); trail = null; if (nodes.length < 2) return; trail = new Group(); let left = false; for (let i = 0; i + 1 < nodes.length; i += 1) { const a = plan.at.get(nodes[i]); const b = plan.at.get(nodes[i + 1]); const len = Math.hypot(b.x - a.x, b.y - a.y); const t = Math.atan2(b.y - a.y, b.x - a.x); for (let d = 1.4; d < len - .3; d += 1.05) { left = !left; const o = left ? .24 : -.24; const m = new Mesh(footGeo, footMat); const g = new Group(); m.rotation.x = -Math.PI / 2; g.add(m); const x = a.x + Math.cos(t) * d - Math.sin(t) * o; const y = a.y + Math.sin(t) * d + Math.cos(t) * o; const onRoad = plan.roads.some((r) => x > r.x0 && x < r.x1 && y > r.y0 && y < r.y1); g.position.set(x, (onRoad ? .03 : LIFT) + .02, y); g.rotation.y = -t - Math.PI / 2; m.renderOrder = 3; trail.add(g); } } scene.add(trail); dirty = true; },
    crowd(people) { crowd(people); stroll(0); dirty = true; },
    passing(list, danger = []) { passing(list); for (const a of alarms) a.m.visible = danger.includes(a.id); },
    stage,
    dispose() { cancelAnimationFrame(raf); fit.stop(); lanes.forEach((L) => L.cars.forEach((c) => c.m.dispose())); passers.forEach((c) => c?.m.dispose()); kit.dispose(); stage.dispose(); },
  };
}