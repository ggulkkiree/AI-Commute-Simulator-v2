import { BackSide, BufferAttribute, BufferGeometry, CanvasTexture, CylinderGeometry, DoubleSide, Group, Matrix4, Mesh, MeshBasicMaterial, MirroredRepeatWrapping, PlaneGeometry, Points, PointsMaterial, SRGBColorSpace, Vector3 } from 'three';
import { CARS, CURB, PERSON, ZEBRA, zebraBars } from '../../engine/realSize.js';
import { carState } from '../../engine/street.js';
import { loadCars, makeCar } from './cars.js';
import { makeKit, skyPicture } from './kit.js';
import { board, busMark, fitText, makeProps, signalFace } from './props.js';
import { fitStage, isWeak, makeStage } from './stage.js';
import { between, planTown } from './townPlan.js';
import { crossesSoon, dice, makeTraffic, middleOf, mustStop, passersAt, stepTraffic, townLanes, warmTraffic } from './traffic.js';

// 걷는 동네 3D (2026-12-25 선생님 '파는 게임처럼'): 지도 그대로의 거리를, 내 캐릭터 뒤에서 따라가며 봄
// - 무엇이 어디에 서는지는 townPlan.js, 차가 어떻게 달리는지는 traffic.js, 크기는 engine/realSize.js. 여기서는 세우고 그리기만 함
// - 캐릭터와 누르는 단추는 화면 위(StreetWalk.jsx)에 얹음
/** 캐릭터 뒤에서 조금 높이 보는 눈: up = 발밑에서 눈까지, BACK = 물러난 거리. 실제 사람 키(PERSON)인 캐릭터가 화면에서 200px, 발이 524px에 옴 (streetWalk.css) */
export const CAM = { W: 1280, H: 720, f: 860, up: 2.65, yh: 212 };
export const BACK = 7.31;
const TAU = Math.PI * 2;
export const wrap = (a) => { const r = ((a + Math.PI) % TAU + TAU) % TAU - Math.PI; return r === -Math.PI ? Math.PI : r; };
const URL0 = import.meta.env?.BASE_URL ?? '/';
const PICTURES = ['apartment', 'villa', 'bakery', 'cafe', 'library', 'store', 'pharmacy', 'bank', 'public', 'community', 'shop', 'hanok', 'hanok2', 'laundry', 'tree', 'fringe'];
/** 걷기 전에 미리: 차 모형과 건물 그림 */
export const loadTown = () => { for (const n of PICTURES) { const im = new Image(); im.src = `${URL0}town/front/${n}.webp`; } return loadCars(); };
const breathe = () => new Promise((ok) => { setTimeout(ok, 0); }); // 한꺼번에 하다가 화면이 멈추지 않게 숨 돌리기

const TURN = { s: 0, n: Math.PI, e: Math.PI / 2, w: -Math.PI / 2 }; // 앞(+z)이 그쪽을 보게
/** 가게 앞면 간판 자리 [왼쪽(-)·오른쪽(+), 높이 (그림 키의 비율), 너비 (건물 너비의 비율)] */
const SIGN_AT = { store: [0, .70, .40], pharmacy: [-.27, .735, .32], shop: [0, .645, .46], cafe: [0, .665, .36], bank: [0, .745, .36], public: [-.03, .665, .34], community: [-.16, .60, .30], library: [0, .50, .30], villa: [0, .235, .30], apartment: [0, .80, .34], bakery: [0, .66, .34] };
const FLOWER = [['#e4572e', '#f7b32b'], ['#e86aa6', '#fff1f5'], ['#f2c230', '#f58f29']];
const PASSER = { car: [['sedan', 4], ['hatch', 2]], bus: [['van', 1]], truck: [['truck', 0]] }; // 작은 길을 지나는 차의 모형 [모양, 색]

/** 세워 두기만 하고, go()를 부르면 움직이기 시작함 (rest() = 쉼). @returns { go, rest, jump, follow, taps, set, trail, crowd, passing, dispose } */
export async function makeTown(canvas, { map, stops = [], rain = false, calm = false, goal = null }) {
  if (isWeak()) throw new Error('느린 컴퓨터 → 지도로');
  const cars3 = await loadCars();
  const plan = planTown(map); const { heightAt, place } = plan; const kit = makeKit(); const { flat, block, building, tree, shade, own } = kit; const props = makeProps(kit); const rnd = dice(77);
  const stage = makeStage(canvas, { cam: { ...CAM, h: CAM.up }, rain, clear: false, fog: [44, 128], sun: [8, 9, 5] }); const { scene, camera } = stage;
  const mist = rain ? '#c6d0d6' : '#d9ecf5'; scene.fog.color.set(mist);
  const add = (o, x = 0, y = 0, up = 0, turn = 0) => { o.position.set(x, up, y); o.rotation.y = turn; scene.add(o); return o; };
  const solids = new Group(); const post = (o, x, y, up = CURB, turn = 0) => { o.position.set(x, up, y); o.rotation.y = turn; solids.add(o); }; const dark = []; // dark = 발밑 그늘
  const nearby = []; // 나와 카메라 사이에 오면 감추는 것들 (기둥·돌출 간판)
  const onFoot = (o, w = .8, d = w) => { o.add(shade(w, d, .4)); return o; }; // 감출 때 함께 감춰지는 발밑 그늘

  // ── 하늘: 나를 둘러싼 둥근 벽 (돌아서면 하늘도 함께 돎) ──
  const sky = own(skyPicture(2048, 760, 640, { rain, seed: 61 })); sky.wrapS = MirroredRepeatWrapping; sky.repeat.set(4, 1); sky.offset.x = .5; // 이음매가 길 쪽(동서남북)에 오지 않게
  const dome = new Mesh(own(new CylinderGeometry(190, 190, 110, 48, 1, true)), own(new MeshBasicMaterial({ map: sky, side: BackSide, fog: false, depthWrite: false }))); dome.renderOrder = -5; scene.add(dome);
  const cap = new Mesh(own(new PlaneGeometry(420, 420)), own(new MeshBasicMaterial({ color: rain ? '#93a4b4' : '#2f92ea', fog: false }))); cap.rotation.x = Math.PI / 2; scene.add(cap);

  // ── 땅 ──
  const floor = []; const lay = (m) => floor.push(m);
  const rect = (key, q, up, o) => lay(flat(key, q.x0, q.x1, -q.y1, -q.y0, up, o));
  const drape = (key, q, up, o) => lay(kit.drape(key, q.x0, q.x1, -q.y1, -q.y0, (x, d) => heightAt(x, -d) + up, o)); // 턱을 낮춘 비탈
  lay(flat('grass', -240, 380, -360, 260, -.04, { meters: 9 }));
  for (const q of plan.ground) { if (q.kind === 'road') rect('road', q, 0, { meters: 5 }); else if (q.kind === 'walk') rect('walk', q, CURB, { meters: 2 }); else if (q.kind === 'ramp') drape('walk', q, 0, { meters: 2 }); else rect('grass', q, CURB - .01, { meters: 8 }); }
  for (const q of plan.yards) rect('slab', q, CURB + .004, { meters: 1.6 });
  for (const b of plan.blocks) { // 가게 앞 띠
    const band = 1.5; for (const [on, q] of [[b.n, { ...b, y1: b.y0 + band }], [b.s, { ...b, y0: b.y1 - band }], [b.w, { ...b, x1: b.x0 + band }], [b.e, { ...b, x0: b.x1 - band }]]) if (on) rect('slab', q, CURB + .002, { meters: 1.6 });
  }
  for (const q of plan.gutters) rect(null, q, .006, { color: '#9b9090' });
  for (const q of plan.lines) rect(q.kind === 'gold' ? null : 'paint', q, .012, q.kind === 'gold' ? { color: rain ? '#c9a13c' : '#e8b23a' } : undefined);
  for (const c of plan.curbs) {
    const mid = (c.from + c.to) / 2; const low = Math.max(c.up0, c.up1) < CURB; post(block(c.to - c.from, c.up0, .2, low ? '#c4b8ad' : '#d9cdc4', c.up1), c.h ? mid : c.at, c.h ? c.at : mid, .002, c.h ? 0 : -Math.PI / 2);
    if (!low) { const [a, b] = [c.at + c.toRoad * .1, c.at + c.toRoad * .2].sort((p, q) => p - q); rect(null, c.h ? { x0: c.from, x1: c.to, y0: a, y1: b } : { x0: a, x1: b, y0: c.from, y1: c.to }, .009, { color: '#5f565b' }); } // 연석 밑의 그늘 → 턱이 보임
  }
  for (const c of plan.crossings) {
    const at = (a, b) => (c.along === 'x' ? { x0: a, x1: b, y0: c.c - c.half, y1: c.c + c.half } : { x0: c.c - c.half, x1: c.c + c.half, y0: a, y1: b });
    for (const p of zebraBars(c.to - c.from)) rect('paint', at(c.from + p, c.from + p + ZEBRA.bar), .014);
    for (const [a, b] of [[c.from - .95, c.from - .35], [c.to + .35, c.to + .95]]) drape('dots', at(a, b), .008);
  }
  await breathe();

  // ── 건물 ──
  const houses = [];
  const skirt = own(board(8, 64, (g, w, h) => { const l = g.createLinearGradient(0, 0, 0, h); l.addColorStop(0, 'rgba(40,30,34,.42)'); l.addColorStop(1, 'rgba(40,30,34,0)'); g.fillStyle = l; g.fillRect(0, 0, w, h); })); const skirtMat = own(new MeshBasicMaterial({ map: skirt, transparent: true, depthWrite: false }));
  const namePlate = (text, mine) => own(board(512, 150, (g, w, h) => { g.fillStyle = mine ? '#d95f00' : '#2f4a63'; g.beginPath(); g.roundRect(0, 0, w, h, 26); g.fill(); g.fillStyle = '#fffdf6'; g.beginPath(); g.roundRect(9, 9, w - 18, h - 18, 19); g.fill(); g.fillStyle = mine ? '#c14f00' : '#22384d'; g.textAlign = 'center'; g.textBaseline = 'middle'; fitText(g, text, w / 2, h / 2 + 4, w - 44, 82); }));
  for (const [i, l] of plan.lots.entries()) {
    if (i % 30 === 29) await breathe();
    const g = building(l.pic, { depth: l.depth, both: l.both }); add(g, l.x, l.y, CURB, TURN[l.face]); houses.push({ g, box: l.box, mark: l.mark });
    const sk = new Mesh(own(new PlaneGeometry(l.w * .94, 1.25)), skirtMat); sk.rotation.x = -Math.PI / 2; sk.position.set(0, .012, .62); sk.renderOrder = 1; g.add(sk);
    if (l.name && !(l.mark && l.both && l.x < plan.at.get(map.places.home)?.x)) { // 돌출 간판: 걸어오는 사람이 읽게 벽에서 튀어나옴
      const mine = goal?.building === l.id; const m = own(new MeshBasicMaterial({ map: namePlate(l.name, mine), transparent: true, alphaTest: .4 })); const [w, h] = [1.7, .5]; const at = Math.min(3.1, g.userData.tall * .74);
      const flag = new Group(); const p = new Mesh(own(new PlaneGeometry(w, h)), m); p.rotation.y = Math.PI / 2; const q = new Mesh(p.geometry, m); q.position.x = -.01; q.rotation.y = -Math.PI / 2; flag.add(p, q);
      g.updateMatrixWorld(true); flag.position.copy(g.localToWorld(new Vector3(-l.w * .5 + .55, at, w / 2 + .12))); flag.rotation.y = TURN[l.face]; scene.add(flag); nearby.push(flag);
      const [fx, fy, fw] = SIGN_AT[l.pic] ?? [0, .62, .3]; const wide = Math.max(2.1, l.w * fw) * (mine ? 1.15 : 1); const front = new Mesh(own(new PlaneGeometry(wide, (wide * 150) / 512)), m); front.position.set(l.w * fx, g.userData.height * fy, .14); g.add(front);
    }
  }
  for (const f of plan.fences) { const flatOn = f.face === 's' || f.face === 'n'; post(block(flatOn ? f.w : .3, 1.35, flatOn ? .3 : f.w, '#d8ccb6'), f.x, f.y); post(block(flatOn ? f.w : .62, .26, flatOn ? .62 : f.w, '#59626c'), f.x, f.y, CURB + 1.35); }

  // ── 나무·공원·화분·가로등·길 이름 ──
  const greens = []; const plant = (name, x, y, h, pit = false) => { const t = tree(name, h, { pit }); add(t, x, y, CURB); greens.push(t); };
  for (const p of plan.gardens) plant(p.kind, p.x, p.y, p.h, p.pit);
  for (const p of plan.parks) {
    rect('grass', p, CURB + .01, { meters: 6 }); const w = p.x1 - p.x0; const d = p.y1 - p.y0; const s = p.face === 's' ? 1 : -1; const front = s > 0 ? p.y1 : p.y0;
    for (const [i, [a, b]] of [[.10, .35], [.30, .7], [.52, .42], [.72, .72], [.90, .36], [.2, .95], [.62, .95]].entries()) plant(i % 3 === 2 ? 'fringe' : 'tree', p.x0 + w * a, front - s * Math.min(d - 1, 2.6 + d * b * .8), 5.6 + (i % 2) * .8);
    for (const a of [.22, .42, .62, .8]) { post(block(1.7, .09, .5, '#a8713f'), p.x0 + w * a, front - s * 1.5, CURB + .42); post(block(1.7, .5, .08, '#a8713f'), p.x0 + w * a, front - s * 1.78, CURB + .56); for (const k of [-.7, .7]) post(block(.09, .42, .42, '#5d6469'), p.x0 + w * a + k, front - s * 1.5); }
    post(block(3.4, .9, .14, '#7c5a3c'), (p.x0 + p.x1) / 2, front - s * .55, CURB + .5); for (const k of [-1.5, 1.5]) post(block(.14, .6, .14, '#5b4330'), (p.x0 + p.x1) / 2 + k, front - s * .55);
    for (const k of [0, Math.PI]) add(new Mesh(own(new PlaneGeometry(3.2, .74)), own(new MeshBasicMaterial({ map: namePlate(p.name, false) }))), (p.x0 + p.x1) / 2, front - s * .55 + (k ? -.09 : .09), CURB + .95, k);
  }
  for (const p of plan.pots) {
    const [a, b] = p.h ? [1.5, .5] : [.5, 1.5]; post(block(a, .42, b, '#b98a5c'), p.x, p.y); post(block(a - .1, .12, b - .1, '#5f8f46'), p.x, p.y, CURB + .42); dark.push({ x: p.x, z: p.y, y: CURB, w: a + .5, d: b + .5 });
    for (let i = 0; i < 6; i += 1) { const k = -.6 + i * .24; post(block(.17, .17 + rnd() * .1, .17, FLOWER[p.tone][i % 2]), p.x + (p.h ? k : (rnd() - .5) * .2), p.y + (p.h ? (rnd() - .5) * .2 : k), CURB + .52); }
  }
  const lampOf = new Map();
  for (const p of plan.lamps) { if (!lampOf.has(p.tall)) lampOf.set(p.tall, props.lamp(p)); nearby.push(add(onFoot(lampOf.get(p.tall).clone()), p.x, p.y, CURB, TURN[p.turn])); }
  const street = new Map(); const nameOf = (n) => { if (!street.has(n)) street.set(n, own(new MeshBasicMaterial({ map: own(board(420, 116, (g, w, h) => { g.fillStyle = '#fff'; g.beginPath(); g.roundRect(0, 0, w, h, 18); g.fill(); g.fillStyle = '#1f4fb4'; g.beginPath(); g.roundRect(7, 7, w - 14, h - 14, 13); g.fill(); g.fillStyle = '#fff'; g.textAlign = 'center'; g.textBaseline = 'middle'; fitText(g, n, w / 2, h / 2 + 3, w - 40, 66); })) }))); return street.get(n); };
  for (const q of plan.signs) nearby.push(add(onFoot(props.nameSign(nameOf(q.h), nameOf(q.v)), .6), q.x, q.y, CURB));

  // ── 보행 신호등 ──
  const faces = { red: signalFace(), green: signalFace() }; faces.red.show(false); faces.green.show(true); own(faces.red.t); own(faces.green.t);
  const lamp = Object.fromEntries(['red', 'green'].map((k) => [k, own(new MeshBasicMaterial({ map: faces[k].t, fog: false, toneMapped: false }))])); const lights = [];
  for (const p of plan.poles) {
    const t = TURN[p.along === 'x' ? (p.look > 0 ? 'e' : 'w') : p.look > 0 ? 's' : 'n']; const g = add(onFoot(props.signal(lamp.red)), p.x, p.y, heightAt(p.x, p.y), t);
    nearby.push(g); lights.push({ m: g.userData.face, id: p.signal });
  }

  // ── 정류장: 쉼터와 표지판 기둥은 실제 크기, 이름표는 멀리서도 찾게 쉼터 위에 떠 있는 표시 ──
  const labels = []; const huts = []; const labelGeo = own(new PlaneGeometry(2.4, (2.4 * 470) / 620));
  const drawLabel = (s, look) => own(board(620, 470, (g, w) => {
    const color = look?.color ?? (s.mine ? '#d95f00' : '#1f5fc4'); const big = look?.big; busMark(g, w / 2, 92, 90, color);
    for (const [f, e] of [['#fff', 0], [color, 9]]) { g.fillStyle = f; g.beginPath(); g.roundRect(e, 192 + e, w - e * 2, 226 - e * 2, 34 - e); g.fill(); g.beginPath(); g.moveTo(w / 2 - 46 + e * 1.4, 416 - e); g.lineTo(w / 2, 468 - e * 1.6); g.lineTo(w / 2 + 46 - e * 1.4, 416 - e); g.fill(); }
    g.fillStyle = '#fff'; g.textAlign = 'center'; g.textBaseline = 'middle';
    fitText(g, s.name, w / 2, big ? 246 : 266, w - 56, big ? 62 : 84); if (s.toward) { g.fillStyle = big ? '#ffe9a8' : '#e7f0ff'; fitText(g, s.toward, w / 2, big ? 338 : 356, w - 56, big ? 88 : 52, big ? 900 : 700); }
  }));
  for (const s of plan.stops) {
    const info = stops.find((x) => x.id === s.id); const it = { ...s, name: info?.name ?? '정류장', toward: s.closed ? null : info?.toward, mine: goal?.stop === s.id }; const turn = s.k > 0 ? Math.PI : 0; // 찻길 쪽을 봄
    huts.push(add(onFoot(props.shelter(s.hut), s.hut.w + 1.6, s.hut.d + 1.4), s.hut.x, s.hut.y, CURB, turn)); nearby.push(add(onFoot(props.stopPole(it.mine ? '#d95f00' : '#1f5fc4')), s.pole.x, s.pole.y, CURB, turn));
    const m = own(new MeshBasicMaterial({ map: drawLabel(it), transparent: true, alphaTest: .3, fog: false })); labels.push({ p: add(new Mesh(labelGeo, m), s.hut.x, s.hut.y), m, it });
  }
  for (const b of plan.barriers(goal?.blocked ?? [])) { add(props.barrier(), b.x, b.y, heightAt(b.x, b.y), b.along === 'x' ? Math.PI / 2 : 0); dark.push({ x: b.x, z: b.y, y: heightAt(b.x, b.y), w: b.along === 'x' ? 1 : 4.6, d: b.along === 'x' ? 4.6 : 1 }); }
  scene.add(kit.bake(solids), ...kit.pave(floor), kit.spots(dark)); await breathe();

  // ── 누르는 동그라미(바닥)·발자국 ──
  const ringArt = own(board(256, 256, (g) => { const l = g.createRadialGradient(128, 128, 10, 128, 128, 126); l.addColorStop(0, 'rgba(255,170,70,.85)'); l.addColorStop(.62, 'rgba(255,150,50,.42)'); l.addColorStop(1, 'rgba(255,150,50,0)'); g.fillStyle = l; g.fillRect(0, 0, 256, 256); g.lineWidth = 13; g.strokeStyle = 'rgba(255,255,255,.95)'; g.beginPath(); g.arc(128, 128, 88, 0, 7); g.stroke(); }));
  const rings = Array.from({ length: 5 }, () => { const m = new Mesh(own(new PlaneGeometry(1.66, 1.66)), own(new MeshBasicMaterial({ map: ringArt, transparent: true, depthWrite: false, fog: false }))); m.renderOrder = 4; m.visible = false; const g = new Group(); m.rotation.x = -Math.PI / 2; g.add(m); g.visible = false; scene.add(g); return { g, m }; });
  const foot = own(board(64, 96, (g) => { g.fillStyle = '#ff8a1f'; g.beginPath(); g.ellipse(32, 34, 17, 26, 0, 0, 7); g.fill(); g.beginPath(); g.ellipse(32, 78, 12, 13, 0, 0, 7); g.fill(); })); const footMat = own(new MeshBasicMaterial({ map: foot, transparent: true, depthWrite: false, fog: false })); const footGeo = own(new PlaneGeometry(.37, .55)); let trail = null;

  // ── 차 ──
  const state = {}; let busy = null; // busy = 차가 다니는 작은 길의 지금 { stream, t }
  const vehicle = ({ kind, tint, taxi }) => { const m = makeCar(cars3, { kind, tint, taxi }); const g = new Group(); g.add(m.root, kit.under(CARS[kind].length, CARS[kind].width)); scene.add(g); return { m, g }; };
  /** 사람이 건너는 불이 켜지거나 작은 길의 차가 사거리를 지나면 → 큰길의 차는 정지선 앞에 섬 */
  const closed = (q) => q.crossings.some((c) => mustStop(state.signals?.[c.signal])) || Boolean(busy && q.met === busy.stream.road && crossesSoon(plan, busy.stream, q.road, busy.t));
  const traffic = calm ? null : warmTraffic(makeTraffic(townLanes(plan), { seed: 77, space: [40, 26] }), () => true, 12); const models = traffic?.cars.map((c) => ({ ...vehicle(c), c })) ?? [];
  const park = () => { for (const { m, g, c } of models) { g.position.set(middleOf(c), 0, c.lane.road.across(c.lane.at)); g.rotation.y = c.lane.dir > 0 ? Math.PI : 0; m.pose(c.roll, c.a); } };
  const passers = new Map(); const idle = []; // 작은 길을 지나는 차: 차마다 제 모형을 끝까지 씀
  const alarm = own(new MeshBasicMaterial({ color: '#ff3b30', transparent: true, opacity: .45, depthWrite: false }));
  const alarms = plan.crossings.filter((c) => !c.signal).map((c) => { const m = c.along === 'x' ? flat(null, c.from, c.to, -c.c - c.half, -c.c + c.half, .02, { color: '#ff3b30' }) : flat(null, c.c - c.half, c.c + c.half, -c.to, -c.from, .02, { color: '#ff3b30' }); m.material = alarm; m.visible = false; m.renderOrder = 2; scene.add(m); return { id: c.id, m }; });
  const passing = (stream, t, warn) => {
    busy = stream ? { stream, t } : null; const now = stream ? passersAt(plan, stream, t) : []; const here = new Set(now.map((c) => c.id));
    for (const [id, v] of passers) if (!here.has(id)) { v.g.visible = false; idle.push(v); passers.delete(id); }
    now.forEach((c) => {
      let v = passers.get(c.id);
      if (!v) { const looks = PASSER[c.kind] ?? PASSER.car; const [kind, tint] = looks[Number(c.id.match(/\d+$/)?.[0] ?? 0) % looks.length]; const i = idle.findIndex((x) => x.kind === kind); v = i >= 0 ? idle.splice(i, 1)[0] : { ...vehicle({ kind, tint }), kind }; v.g.visible = true; passers.set(c.id, v); }
      v.g.position.set(c.x, 0, c.y); v.g.rotation.y = Math.PI - c.turn; v.m.pose(c.roll);
    });
    for (const a of alarms) a.m.visible = Boolean(stream && warn && carState(stream.plan, a.id, t).danger);
  };

  // ── 길을 걷는 이웃들 (우리 반 캐릭터와 같은 그림체) ──
  const folk = []; const TALL = PERSON * .98; const folkGeo = own(new PlaneGeometry(TALL * .75, TALL)); const LINE_OFF = .75; // 인도 가운데에서 비켜 걷는 만큼 (화분과 나를 피해서)
  const crowd = (people) => {
    const near = new Set(plan.stops.map((s) => s.node)); const paths = map.edges.filter((e) => e.kind === 'sidewalk' && !near.has(e.a) && !near.has(e.b)).map((e) => ({ a: plan.at.get(e.a), b: plan.at.get(e.b) })).filter((e) => Math.hypot(e.a.x - e.b.x, e.a.y - e.b.y) > 9).sort((p, q) => Math.hypot((p.a.x + p.b.x) / 2 - me.x, (p.a.y + p.b.y) / 2 - me.y) - Math.hypot((q.a.x + q.b.x) / 2 - me.x, (q.a.y + q.b.y) / 2 - me.y));
    people.forEach((art) => {
      const i = folk.length; const p = paths[i % paths.length]; if (!p) return; /* 가까운 인도마다 한 명씩 */ const tex = Object.fromEntries(Object.entries(art).map(([k, c]) => { const t = own(new CanvasTexture(c)); t.colorSpace = SRGBColorSpace; return [k, t]; }));
      const m = new Mesh(folkGeo, own(new MeshBasicMaterial({ map: tex.side1, transparent: true, alphaTest: .4, side: DoubleSide }))); m.position.y = TALL * .47; const g = new Group(); g.add(m, shade(.85, .5, .45)); scene.add(g);
      const len = Math.hypot(p.b.x - p.a.x, p.b.y - p.a.y); folk.push({ g, m, tex, p, len, d: (len * ((i * 37) % 100)) / 100, dir: i % 2 ? 1 : -1, v: 1.15 + (i % 3) * .14, was: '' });
    });
  };
  const stroll = (dt) => { for (const f of folk) {
    f.d += f.dir * f.v * dt; if (f.d > f.len) { f.d = f.len; f.dir = -1; } else if (f.d < 0) { f.d = 0; f.dir = 1; }
    const ux = (f.p.b.x - f.p.a.x) / f.len; const uy = (f.p.b.y - f.p.a.y) / f.len; const side = LINE_OFF * f.dir; const x = f.p.a.x + ux * f.d - uy * side; const y = f.p.a.y + uy * f.d + ux * side; f.g.position.set(x, heightAt(x, y), y); f.m.rotation.y = -yaw - Math.PI / 2;
    const ahead = (ux * Math.cos(yaw) + uy * Math.sin(yaw)) * f.dir; const right = (-ux * Math.sin(yaw) + uy * Math.cos(yaw)) * f.dir; const two = 1 + (Math.floor((f.d * 1.7) % 2 + 2) % 2); const pose = Math.abs(ahead) > .72 ? `${ahead > 0 ? 'back' : 'walk'}${two}` : `side${two}`;
    if (pose !== f.was) { f.was = pose; f.m.material.map = f.tex[pose]; } f.m.scale.x = pose.startsWith('side') && right < 0 ? -1 : 1; f.m.position.y = TALL * .47 + (two === 2 ? .03 : 0); f.g.visible = Math.hypot(x - cam.x, y - cam.y) > 3;
  } };
  const PETALS = 70; let petals = null;
  if (!rain && !calm) {
    const xyz = new Float32Array(PETALS * 3); for (let i = 0; i < PETALS; i += 1) { xyz[i * 3] = (rnd() - .5) * 26; xyz[i * 3 + 1] = rnd() * 6; xyz[i * 3 + 2] = (rnd() - .5) * 26; }
    const g = own(new BufferGeometry()); g.setAttribute('position', new BufferAttribute(xyz, 3)); const t = own(board(32, 32, (q) => { q.translate(16, 16); q.rotate(.7); q.fillStyle = '#fffdf4'; q.beginPath(); q.ellipse(0, 0, 12, 6, 0, 0, 7); q.fill(); }));
    petals = new Points(g, own(new PointsMaterial({ map: t, size: .12, transparent: true, alphaTest: .3, depthWrite: false, fog: false }))); petals.frustumCulled = false; scene.add(petals);
  }
  const drift = (dt) => { if (!petals) return; const p = petals.geometry.attributes.position; for (let i = 0; i < PETALS; i += 1) { let x = p.getX(i) + dt * (.5 + Math.sin(clock * .9 + i) * .45); let y = p.getY(i) - dt * (.34 + (i % 5) * .05); let z = p.getZ(i) + dt * Math.cos(clock * .7 + i * 2) * .4; if (y < .16) y = 5.6 + (i % 7) * .2; const wrapAt = (v, c) => (v - c > 13 ? v - 26 : v - c < -13 ? v + 26 : v); x = wrapAt(x, me.x); z = wrapAt(z, me.y); p.setXYZ(i, x, y, z); } p.needsUpdate = true; };

  // ── 카메라 ──
  let onFrame = null; let onWeak = null; // 보여 주는 쪽(StreetWalk)이 go()로 알려 줌
  let before = null; let standing = null; const anchor = new Group(); scene.add(anchor); // 정류장에 서서 볼 때: anchor = 내 발밑의 찻길 높이, 버스가 오는 쪽이 앞(-z), 찻길 쪽이 +x
  const lens = (c) => { camera.fov = (2 * Math.atan(c.H / 2 / c.f) * 180) / Math.PI; camera.setViewOffset(c.W, c.H, 0, c.H / 2 - c.yh, c.W, c.H); camera.updateProjectionMatrix(); };
  const me = { x: 0, y: 0 }; let yaw = 0; let want = 0; let first = true; let taps = []; let moving = false;
  const cam = { x: 0, y: 0 }; const m4 = new Matrix4(); const v3 = new Vector3();
  const look = (h) => { camera.position.set(cam.x, h, cam.y); camera.rotation.set(0, -yaw - Math.PI / 2, 0); dome.position.set(cam.x, 40.6, cam.y); cap.position.set(cam.x, 95, cam.y); camera.updateMatrixWorld(); };
  const face = (t) => { t.rotation.y = Math.atan2(cam.x - t.position.x, cam.y - t.position.z); };
  /** 카메라에서 잰 자리 [앞, 오른쪽, 거리] */
  const from = (o) => { const dx = o.position.x - cam.x; const dy = o.position.z - cam.y; const fx = Math.cos(yaw); const fy = Math.sin(yaw); return [dx * fx + dy * fy, -dx * fy + dy * fx, Math.hypot(dx, dy)]; };
  const watchBus = () => { // 정류장에서: 버스가 오는 길 앞의 기둥·간판만 비켜 줌
    cam.x = standing.x; cam.y = standing.y; look(standing.h);
    const inWay = (o, wide = 0) => { const [f, r] = from(o); return f > -1 && f < 26 && r > -2.9 - wide && r < 7; };
    for (const q of houses) q.g.visible = !between(cam, cam, q.box, .6); for (const g of nearby) g.visible = !inWay(g); for (const t of greens) { t.visible = !inWay(t, 1.2); face(t); }
    for (const s of labels) s.p.visible = false; /* 내 정류장 이름은 화면의 표지판으로 */ for (const q of huts) q.visible = true;
  };
  const aim = () => {
    if (standing) { watchBus(); return; }
    cam.x = me.x - Math.cos(yaw) * BACK; cam.y = me.y - Math.sin(yaw) * BACK; look(heightAt(me.x, me.y) + CAM.up); m4.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse.copy(camera.matrixWorld).invert());
    for (const h of houses) h.g.visible = !between(cam, me, h.box);
    for (const t of greens) { const [f, r, d] = from(t); t.visible = !(f > -1 && f < BACK + 1 && d < BACK + 2 && Math.abs(r) < 2.8); face(t); }
    for (const g of nearby) { const [f, r] = from(g); g.visible = !(f > -1 && f < BACK + .6 && Math.abs(r) < 2.8); }
    for (const s of labels) { const [f, , d] = from(s.p); face(s.p); const k = Math.min(2.6, Math.max(.62, d / 11.5)); /* 가까이서나 멀리서나 화면에서는 같은 크기 */ s.p.scale.setScalar(k); s.p.position.y = CURB + 3.15 + (labelGeo.parameters.height * k) / 2; s.p.visible = f > BACK - .8; }
    for (const h of huts) { const [f, r] = from(h); h.visible = !(f > -4 && f < BACK - 2.2 && Math.abs(r) < 3.8); }
  };
  /** 거리의 한 점(m) → 화면 비율(0~1)과 앞쪽 거리 */
  const project = (x, y, up = 0) => { v3.set(x, up, y).applyMatrix4(m4); const d = (x - cam.x) * Math.cos(yaw) + (y - cam.y) * Math.sin(yaw); return { x: (v3.x + 1) / 2, y: (1 - v3.y) / 2, d }; };
  /** 동그라미 자리: 갈 쪽에. 앞은 조금 멀리·높이(내 머리 위로 보이게), 옆은 내 옆, 뒤는 내 발밑 왼쪽 */
  const spotOf = (t) => {
    const a = wrap(t.angle - yaw); const k = Math.abs(a); const s = Math.min(1, Math.max(0, (k - .35) / .85)); const b = Math.min(1, Math.max(0, (k - 2.05) / .6)); const n = plan.at.get(t.id);
    const r = Math.min(7.5 - 4.84 * s, Math.max(2.27, Math.hypot(n.x - me.x, n.y - me.y))) * (1 - b) + 1.31 * b; const top = rain ? 2.02 : 1.5; /* 비 오는 날은 우산 위로 */ const up = (top + (.92 - top) * s) * (1 - b) + .39 * b; const slide = 1.53 * b;
    return { x: me.x + Math.cos(t.angle) * r + Math.sin(yaw) * slide, y: me.y + Math.sin(t.angle) * r - Math.cos(yaw) * slide, up: heightAt(me.x, me.y) + up };
  };

  let raf = 0; let prev = 0; let clock = 0; let dirty = true;
  const fit = fitStage(stage, canvas, CAM, () => { dirty = true; }, () => onWeak?.(false));
  canvas.addEventListener('webglcontextlost', () => onWeak?.(true)); // 그래픽이 끊기면 지도로
  const loop = (now) => {
    raf = requestAnimationFrame(loop); const took = prev ? now - prev : 16; prev = now; const dt = Math.min(.05, took / 1000); if (state.still && !dirty) return;
    const gap = wrap(want - yaw); if (first || calm) { yaw = want; first = false; } else yaw = wrap(yaw + Math.max(-3.6 * dt, Math.min(3.6 * dt, gap * (1 - Math.exp(-7 * dt)) + Math.sign(gap) * Math.min(Math.abs(gap), .25 * dt))));
    if (!state.still) { clock += dt; if (!calm) { stepTraffic(traffic, dt, closed); if (moving || Math.abs(gap) > .01) fit.watch(took); } }
    if (!state.still && !calm) { stroll(dt); drift(dt); dome.rotation.y += dt * .0035; for (const [i, t] of greens.entries()) t.children[0].rotation.z = Math.sin(clock * 1.15 + i * 1.7) * .011; }
    park(); aim(); before?.(now, took);
    taps.forEach((t, i) => { const r = rings[i]; const p = spotOf(t); r.g.visible = Math.abs(wrap(t.angle - yaw)) > .7; r.m.visible = true; r.g.position.set(p.x, heightAt(p.x, p.y) + .03, p.y); const s = 1 + (calm ? 0 : Math.sin(clock * 4.2 + i) * .05) + (t.next ? .12 : 0); r.m.scale.setScalar(s); r.m.material.opacity = state.dim && !t.next ? .55 : 1; });
    for (let i = taps.length; i < rings.length; i += 1) rings[i].g.visible = false;
    stage.draw(); dirty = false; onFrame?.({ project, spotOf, taps, me, yaw, turning: Math.abs(gap) > .05 });
  };
  await kit.ready(); aim();
  for (const h of houses) h.g.visible = true; // 그림을 조금씩 올려 두기 (처음 볼 때 끊기지 않게)
  const maps = new Set(); scene.traverse((m) => { if (m.material?.map) maps.add(m.material.map); }); let n = 0; for (const t of maps) { stage.renderer.initTexture(t); n += 1; if (n % 6 === 0) await breathe(); }
  await stage.renderer.compileAsync(scene, camera); aim(); stage.draw();
  const move = (p) => { const q = place(p); me.x = q.x; me.y = q.y; dirty = true; };
  return {
    plan, project, place, anchor, stage,
    /** 정류장에 서서 버스가 오는 쪽을 봄. cam = 눈 { W, H, f, h 찻길에서 잰 높이, yh }, turn = 찻길 쪽으로 돌린 만큼 (bus3d/road.js TOWN_VIEW) */
    stand(id, { cam: c, turn }) {
      const s = plan.stops.find((q) => q.id === id); const back = s.k > 0 ? Math.PI : 0;
      yaw = back + turn; want = yaw; first = false; standing = { ...s.wait, h: c.h }; lens(c); scene.fog.near = 62; scene.fog.far = 168;
      anchor.position.set(s.wait.x, 0, s.wait.y); anchor.rotation.y = -back - Math.PI / 2; taps = []; me.x = s.wait.x; me.y = s.wait.y; moving = true;
      state.signals = {}; for (const l of lights) l.m.material = lamp.red; /* 걷는 신호는 빨간불 = 차가 다님 */
      for (const { g, c: car } of models) g.visible = car.lane.dir !== s.k; /* 버스가 가는 쪽은 버스만 */ dirty = true;
    },
    go(on = {}) { onFrame = on.onFrame; onWeak = on.onWeak; before = on.before ?? null; cancelAnimationFrame(raf); prev = 0; first = true; raf = requestAnimationFrame(loop); },
    rest() {
      if (standing) { standing = null; moving = false; lens(CAM); scene.fog.near = 44; scene.fog.far = 128; for (const { g } of models) g.visible = true; }
      before = null; cancelAnimationFrame(raf); onFrame = null; onWeak = null; taps = []; if (trail) scene.remove(trail); trail = null; passing(null); Object.assign(state, { still: false });
    },
    /** 바로 그 자리로 (걸어가지 않고). p = 지도의 자리 */
    jump(p, heading) { move(p); want = heading; yaw = heading; first = true; },
    get folks() { return folk.length; },
    /** 캐릭터 자리(지도의 자리)와 볼 쪽 */
    follow(p, heading, walking = false) { move(p); moving = walking; if (heading != null) want = heading; },
    get yaw() { return want; },
    taps(list) { taps = list.slice(0, rings.length); dirty = true; },
    set(x) { if (x.signals) for (const l of lights) l.m.material = (x.signals[l.id]?.phase ?? 'red') === 'red' ? lamp.red : lamp.green; if (x.stopStyle && x.stopStyle !== state.stopStyle) for (const s of labels) { s.m.map = drawLabel(s.it, x.stopStyle[s.it.id]); s.m.needsUpdate = true; } Object.assign(state, x); dirty = true; },
    trail(nodes) {
      if (trail) scene.remove(trail); trail = null; if (nodes.length < 2) return; trail = new Group(); let left = false;
      for (let i = 0; i + 1 < nodes.length; i += 1) {
        const a = plan.at.get(nodes[i]); const b = plan.at.get(nodes[i + 1]); const len = Math.hypot(b.x - a.x, b.y - a.y); const t = Math.atan2(b.y - a.y, b.x - a.x);
        for (let d = 1.4; d < len - .3; d += 1.05) { left = !left; const o = left ? .22 : -.22; const m = new Mesh(footGeo, footMat); const g = new Group(); m.rotation.x = -Math.PI / 2; g.add(m); const x = a.x + Math.cos(t) * d - Math.sin(t) * o; const y = a.y + Math.sin(t) * d + Math.cos(t) * o; g.position.set(x, heightAt(x, y) + .025, y); g.rotation.y = -t - Math.PI / 2; m.renderOrder = 3; trail.add(g); }
      }
      scene.add(trail); dirty = true;
    },
    crowd(people) { crowd(people); stroll(0); dirty = true; },
    /** 신호 없는 작은 길의 차들 (engine/street.js planRoad), warn = 위험할 때 횡단보도를 빨갛게. null = 없음 */
    passing(stream, t = 0, warn = false) { passing(stream, t, warn); },
    dispose() { cancelAnimationFrame(raf); fit.stop(); for (const v of [...models, ...passers.values(), ...idle]) v.m.dispose(); kit.dispose(); stage.dispose(); },
  };
}
