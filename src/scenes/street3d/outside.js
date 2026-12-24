import { CanvasTexture, Group, Mesh, MeshBasicMaterial, PlaneGeometry, RepeatWrapping, SRGBColorSpace } from 'three';
import { loadCars, makeCar } from './cars.js';
import { makeKit, skyPicture } from './kit.js';
import { fitStage, isWeak, makeStage } from './stage.js';
import { LANE, makeTraffic, placeOf, ROAD, stepTraffic, warmTraffic } from './traffic.js';

// 문 밖 (2026-12-25 선생님 QA: '문 밖이 바로 한옥마을이라서 웃기지 않아? 너무 원근감이 없어!')
// - home: 우리 집 현관문. 아파트 2층 복도 → 난간 → 아래로 화단·보도·찻길 → 길 건너 동네. 문이 열리면 앞으로 걸어 나감
// - stop: 버스 뒷문. 버스와 연석 사이의 틈 → 보도 → 광장 → 그 정류장을 알아보는 건물 (버스 바닥에서 본 높이)
// 카메라 숫자는 안쪽 그림(home-hall.webp · bus-rear.webp)에서 잰 것: 문턱 줄과 문 높이로 거리를 맞춤
export const CAMS = { home: { W: 1280, H: 720, f: 900, h: 1.28, yh: 310 }, stop: { W: 1280, H: 720, f: 900, h: 1.5, yh: 240 } };
export const DOOR_D = 3.52;        // 현관문까지 (m)
export const WALK_OUT = 3.0;       // 문을 나서며 걷는 거리
export const OUT_MS = 2900;        // 문 열기 + 나서기
const OPEN_MS = 750;               // 문이 이만큼 열린 뒤에 걷기 시작
/** 문이 열린 지 ms: 앞으로 걸어간 거리 (m) */
export const walkedOut = (ms) => { const t = Math.max(0, Math.min(1, (ms - OPEN_MS) / (OUT_MS - OPEN_MS))); return WALK_OUT * t * t * (3 - 2 * t); };

const picTile = (w, h, draw) => { const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d'), w, h); const t = new CanvasTexture(c); t.wrapS = RepeatWrapping; t.colorSpace = SRGBColorSpace; t.anisotropy = 8; return t; };

function homeView({ kit, add, scene }) {
  const { flat, block, building, tree, lamp, own } = kit; const G = -3.15;
  // 복도 (2층)
  scene.add(flat('slab', -14, 14, 2.4, 5));
  add(block(28, .24, .16, '#d8d0c4'), 0, 5.06); add(block(28, .20, 2.7, '#efe9df'), 0, 3.8, 2.52);
  const bars = picTile(64, 128, (g, w, h) => { g.clearRect(0, 0, w, h); const s = g.createLinearGradient(24, 0, 40, 0); s.addColorStop(0, '#a4adb4'); s.addColorStop(.4, '#e9edf0'); s.addColorStop(1, '#7d868d'); g.fillStyle = s; g.fillRect(25, 0, 13, h); });
  bars.repeat.set(28 / .15, 1); const rail = new Mesh(own(new PlaneGeometry(28, .84)), own(new MeshBasicMaterial({ map: own(bars), transparent: true, alphaTest: .4 }))); add(rail, 0, 5.06, .66);
  add(block(28, .07, .085, '#8f989f'), 0, 5.06, 1.07); for (let x = -12.6; x < 14; x += 1.8) add(block(.06, .86, .06, '#99a2a9'), x, 5.04, .22);
  // 아래: 화단 → 보도 → 4차로 → 건너편 보도와 가게
  scene.add(flat('grass', -70, 70, 5.2, 14.6, G), flat('walk', -70, 70, 14.6, 18, G), flat('road', -70, 70, 18, 31, G - .1), flat('walk', -70, 70, 31, 54, G), flat('grass', -160, 160, 54, 240, G - .02));
  add(block(140, .85, .7, '#6f9b50'), 0, 14.2, G);
  add(block(140, .16, .2, '#d9cdc4'), 0, 18, G - .1); add(block(140, .16, .2, '#d9cdc4'), 0, 31, G - .1);
  const Y = G - .092; for (const d of [24.37, 24.63]) scene.add(flat(null, -70, 70, d - .06, d + .06, Y, { color: '#e8b23a' }));
  for (const c of [18 + LANE, 18 + LANE * 3]) for (let x = -60; x < 60; x += 6) scene.add(flat('paint', x, x + 3, c - .07, c + .07, Y));
  for (const [name, x, d, w] of [['bakery', -6.6, 38, 12], ['hanok', 7.4, 38.6, 12], ['cafe', 20, 38, 9.6], ['store', -20, 38, 10], ['pharmacy', 32, 38, 10], ['villa', -13, 56, 12], ['shop', 1.2, 55, 8], ['hanok2', 14.5, 60, 13], ['apartment', 31, 66, 13], ['library', -30, 62, 15], ['church', 5.4, 104, 14]]) add(building(name, w, 9), x, d, G);
  for (const [name, x, d, h] of [['tree', -3.9, 11.4, 5.6], ['fringe', 7.6, 12.2, 5.2], ['tree', 15, 11.6, 5.6], ['fringe', -13, 12, 5.2], ['tree', -.6, 32.6, 6.2], ['fringe', 13.4, 32.6, 6], ['tree', -14, 32.6, 6.2], ['tree', 26, 32.6, 6.2], ['tree', 9.4, 50, 6.6]]) add(tree(name, h), x, d, G);
  for (const x of [-9.5, 3.6, 22]) add(lamp(6.6, 1.5), x, 31.8, G);
  return { shift: 18 - ROAD.near, ground: G - .1 }; // 차들의 길을 18m 앞으로
}

function stopView({ kit, add, scene, mark, around }) {
  const { flat, block, building, tree, own } = kit; const G = -.2; const green = ['park', 'pavilion', 'village', 'fringe', 'factory'].includes(mark);
  scene.add(flat('road', -30, 30, 2.6, 3.72, G - .17), flat('walk', -60, 60, 3.72, green ? 9.5 : 46, G), flat('grass', -160, 160, green ? 9.5 : 46, 240, G - .015));
  if (green) scene.add(flat('walk', .9, 3.7, 9.5, 24, G + .005));
  add(block(60, .17, .17, '#d9cdc4'), 0, 3.74, G - .17);
  scene.add(flat('guide', -60, 60, 4.5, 4.8, G + .006, { turn: true }), flat('dots', .55, 1.15, 3.9, 4.5, G + .006));
  const w = { gate: 6.8, park: 10.5, factory: 9.5, station: 9, apartment: 7.4, villa: 8.4, church: 6 }[mark] ?? 8.6;
  add(building(mark, w, 5), 2.25, 25, G); add(kit.shade(w * 1.1, 1.6, .28), 2.25, 24.7, G);
  const side = around.filter((x) => x && x !== mark && x !== 'fringe'); const [a, b, c] = [side[0] ?? 'hanok', side[1] ?? 'shop', side[2] ?? 'store'];
  add(building(a, 9, 7), 2.25 - w / 2 - 6, 28, G); add(building(b, 9, 7), 2.25 + w / 2 + 6, 28, G); add(building(c, 9, 7), 6.5, 47, G); add(building(a, 9, 7), -4, 50, G);
  for (const [name, x, d, h] of [['tree', -1.9, 13.5, 5], ['tree', 6.6, 14.5, 5], ['tree', -3.6, 30, 5.6], ['fringe', 8.4, 31, 5.6]]) add(tree(name, h), x, d, G);
  // 정류장 표지판
  const sign = picTile(128, 128, (g) => { g.fillStyle = '#fff'; g.beginPath(); g.arc(64, 64, 62, 0, 7); g.fill(); g.fillStyle = '#1f55c4'; g.beginPath(); g.arc(64, 64, 55, 0, 7); g.fill(); g.fillStyle = '#fff'; g.beginPath(); g.roundRect(36, 30, 56, 58, 9); g.fill(); g.fillStyle = '#1f55c4'; g.fillRect(43, 40, 42, 22); g.beginPath(); g.arc(48, 74, 5, 0, 7); g.arc(80, 74, 5, 0, 7); g.fill(); g.fillStyle = '#fff'; g.fillRect(42, 86, 9, 9); g.fillRect(77, 86, 9, 9); });
  const pole = new Group(); pole.add(block(.07, 2.0, .07, '#59636b')); const face = new Mesh(own(new PlaneGeometry(.5, .5)), own(new MeshBasicMaterial({ map: own(sign), transparent: true, alphaTest: .4 }))); face.position.set(0, 1.86, .05); pole.add(face); add(pole, -.5, 6.2, G); add(kit.shade(.5, .3, .4), -.5, 6.2, G);
  return null;
}

/** @param kind 'home' | 'stop', mark·around = 정류장을 알아보는 건물과 둘레 건물 (busView.js) */
export async function makeOutside(canvas, { kind, mark = 'shop', around = [], rain = false, calm = false, onWalk }) {
  if (isWeak()) throw new Error('느린 컴퓨터 → 그림으로');
  const cam = CAMS[kind]; const cars3 = kind === 'home' ? await loadCars() : null;
  const stage = makeStage(canvas, { cam, rain, clear: false, fog: kind === 'home' ? [30, 260] : [24, 190] }); const kit = makeKit(); const { scene, camera } = stage;
  const add = (o, x = 0, d = 0, y = 0) => { o.position.x += x; o.position.z -= d; o.position.y += y; scene.add(o); return o; };
  scene.background = kit.own(skyPicture(cam.W, cam.H, cam.yh, { rain, seed: kind === 'home' ? 23 : 31 }));
  const made = (kind === 'home' ? homeView : stopView)({ kit, add, scene, mark, around });
  const flow = made ? warmTraffic(makeTraffic(4), false) : null; const models = [];
  if (flow) for (const c of flow.cars) { const m = makeCar(cars3, c); const g = new Group(); g.add(m.root); const s = kit.shade(c.len * 1.14, 2.5, .6); s.position.y = .012; g.add(s); scene.add(g); models.push({ ...m, g }); }
  const put = () => flow?.cars.forEach((c, i) => { const p = placeOf(c); const m = models[i]; m.g.position.set(p.x, made.ground, -(p.z + made.shift)); m.g.rotation.y = p.dir > 0 ? Math.PI : 0; m.pose(c.roll, c.a); });
  let raf = 0; let prev = 0; let dirty = true; let openAt = null; let gone = 0; let still = false;
  const fit = fitStage(stage, canvas, cam, () => { dirty = true; });
  const loop = (t) => {
    raf = requestAnimationFrame(loop);
    const took = prev ? t - prev : 16; prev = t; const live = openAt !== null && flow && !still && !calm;
    if (!live && !dirty) return;
    if (live) { stepTraffic(flow, Math.min(.05, took / 1000), false); gone += took; fit.watch(took); }
    const walk = kind === 'home' && !calm ? walkedOut(gone) : 0;
    camera.position.set(0, cam.h + (walk ? Math.abs(Math.sin(walk * 4.4)) * .03 : 0), -walk);
    onWalk?.(walk); // 앞의 현관 그림도 같은 만큼 다가옴
    put(); dirty = false; stage.draw();
  };
  await kit.ready(); put(); stage.draw(); raf = requestAnimationFrame(loop);
  return {
    set(x) { if (x.open && openAt === null) openAt = performance.now(); if (x.still !== undefined) still = x.still; dirty = true; },
    dispose() { cancelAnimationFrame(raf); fit.stop(); models.forEach((m) => m.dispose()); kit.dispose(); stage.dispose(); },
  };
}
