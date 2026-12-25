import { CanvasTexture, Group, Mesh, MeshBasicMaterial, PlaneGeometry, RepeatWrapping, SRGBColorSpace } from 'three';
import { CARS, CURB, DASH, FRONT, LAMP, LINE, roadOf, STOP, WALK } from '../../engine/realSize.js';
import { loadCars, makeCar } from './cars.js';
import { makeKit, skyPicture } from './kit.js';
import { makeProps } from './props.js';
import { fitStage, isWeak, makeStage } from './stage.js';
import { crossingLanes, makeTraffic, middleOf, stepTraffic, warmTraffic } from './traffic.js';

// 문 밖 (2026-12-25 선생님 QA: '문 밖이 바로 한옥마을이라서 웃기지 않아? 너무 원근감이 없어!')
// - home: 우리 집 현관문. 아파트 2층 복도 → 난간 → 아래로 화단·보도·찻길 → 길 건너 동네. 문이 열리면 앞으로 걸어 나감
// - stop: 버스 뒷문과 양옆 창문. 버스와 연석 사이의 틈 → 보도 → 광장 → 그 정류장을 알아보는 건물 (버스 바닥에서 본 높이). 왼쪽 = 버스 앞 = 정류장 표지판이 있는 쪽
// 카메라 숫자는 안쪽 그림(home-hall.webp · bus-rear.webp)에서 잰 것: 지평선은 바닥 선들이 모이는 줄, 문까지의 거리는 문턱 줄과 문 높이. 길·건물의 크기는 engine/realSize.js
export const CAMS = { home: { W: 1280, H: 720, f: 900, h: 1.28, yh: 310 }, stop: { W: 1280, H: 720, f: 900, h: 1.1, yh: 360 } };
const SILL = { px: 657, thick: .08 };    // 버스 뒷문의 문턱: 그림 속 줄(px), 두께(m)
export const DOOR_D = 3.52;        // 현관문까지 (m)
export const WALK_OUT = 3.0;       // 문을 나서며 걷는 거리
export const OUT_MS = 2900;        // 문 열기 + 나서기
const OPEN_MS = 750;               // 문이 이만큼 열린 뒤에 걷기 시작
/** 문이 열린 지 ms: 앞으로 걸어간 거리 (m) */
export const walkedOut = (ms) => { const t = Math.max(0, Math.min(1, (ms - OPEN_MS) / (OUT_MS - OPEN_MS))); return WALK_OUT * t * t * (3 - 2 * t); };

const picTile = (w, h, draw) => { const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d'), w, h); const t = new CanvasTexture(c); t.wrapS = RepeatWrapping; t.colorSpace = SRGBColorSpace; t.anisotropy = 8; return t; };

function homeView({ kit, props, add, scene }) {
  const { flat, block, building, tree, own } = kit; const G = -3.15; // 2층 복도에서 땅까지
  // 복도 (2층)
  scene.add(flat('slab', -14, 14, 2.4, 5));
  add(block(28, .24, .16, '#d8d0c4'), 0, 5.06); add(block(28, .20, 2.7, '#efe9df'), 0, 3.8, 2.52);
  const bars = picTile(64, 128, (g, w, h) => { g.clearRect(0, 0, w, h); const s = g.createLinearGradient(24, 0, 40, 0); s.addColorStop(0, '#a4adb4'); s.addColorStop(.4, '#e9edf0'); s.addColorStop(1, '#7d868d'); g.fillStyle = s; g.fillRect(25, 0, 13, h); });
  bars.repeat.set(28 / .15, 1); const rail = new Mesh(own(new PlaneGeometry(28, .84)), own(new MeshBasicMaterial({ map: own(bars), transparent: true, alphaTest: .4 }))); add(rail, 0, 5.06, .66);
  add(block(28, .07, .085, '#8f989f'), 0, 5.06, 1.07); for (let x = -12.6; x < 14; x += 1.8) add(block(.06, .86, .06, '#99a2a9'), x, 5.04, .22);
  // 아래: 화단 → 보도 → 4차로 → 건너편 보도와 가게
  const road = roadOf(4); const near = 18; const far = near + road.width; const mid = near + road.half; const Y = G - CURB + .012; const S = 70;
  scene.add(flat('grass', -S, S, 5.2, near - WALK, G), flat('walk', -S, S, near - WALK, near, G), flat('road', -S, S, near, far, G - CURB), flat('walk', -S, S, far, far + WALK, G), flat('slab', -S, S, far + WALK, far + 26, G), flat('grass', -160, 160, far + 26, 240, G - .02));
  add(block(140, .85, .7, '#6f9b50'), 0, near - WALK - .4, G);
  for (const [d, s] of [[near, 1], [far, -1]]) { add(block(140, CURB, .2, '#d9cdc4'), 0, d, G - CURB); const [a, b] = [d + s * .1, d + s * .22].sort((p, q) => p - q); scene.add(flat(null, -S, S, a, b, Y - .003, { color: '#5f565b' })); }
  const line = (at, a, b, key, o) => scene.add(flat(key, a, b, mid - at - LINE / 2, mid - at + LINE / 2, Y, o));
  for (const at of road.center) line(at, -S, S, null, { color: '#e8b23a' }); for (const at of road.edges) line(at, -S, S, 'paint'); for (const at of road.dashes) for (let x = -64; x < 64; x += DASH.step) line(at, x, x + DASH.on, 'paint');
  const row = (names, x, d) => { let at = x; for (const n of names) { add(building(n, { depth: 9 }), at + FRONT[n] / 2, d, G); at += FRONT[n] + 1.2; } };
  row(['store', 'bakery', 'hanok', 'cafe', 'pharmacy', 'hanok2'], -23.4, far + WALK + .7); row(['library', 'villa', 'shop', 'apartment', 'hanok2'], -30, far + 23);
  add(building('church', { depth: 6 }), 5.4, far + 74, G);
  for (const [name, x, d, h] of [['tree', -4.3, 11, 5.6], ['fringe', 7.6, 11.6, 5.4], ['tree', 15, 11, 5.6], ['fringe', -13, 11.6, 5.4], ['tree', -1.4, far + 1.2, 6.2], ['fringe', 12.4, far + 1.2, 6], ['tree', -14, far + 1.2, 6.2], ['tree', 26, far + 1.2, 6.2], ['tree', 9.4, far + 17, 6.6]]) add(tree(name, h, { pit: d > near }), x, d, G);
  const lamp = props.lamp(LAMP.main); for (const x of [-9.2, 5.6, 21]) add(lamp.clone(), x, far + .62, G);
  return { place: (c) => [middleOf(c), G - CURB, mid - c.lane.at] }; // 차가 놓일 자리 (오른쪽, 높이, 앞쪽)
}

function stopView({ kit, props, add, scene, mark, around }) {
  const { flat, block, building, tree } = kit; const G = -.13; /* 낮게 앉은 버스 바닥에서 보도까지 */ const { f, h, yh } = CAMS.stop; const side0 = (h * f) / (SILL.px - yh) + SILL.thick; const curb = side0 + STOP.gap; // side0 = 버스 옆면
  const green = ['park', 'pavilion', 'village', 'fringe', 'factory'].includes(mark);
  const w = FRONT[mark] ?? 9; const far = Math.max(17, w * 2.7); const paved = green ? curb + WALK + 2 : far + 21; // 큰 건물은 멀리 (문 너비에 한눈에 들어오게)
  scene.add(flat('road', -30, 30, side0 - 1, curb, G - CURB), flat('walk', -60, 60, curb, curb + WALK, G), flat('slab', -60, 60, curb + WALK, paved, G), flat('grass', -160, 160, paved, 240, G - .015));
  if (green) scene.add(flat('walk', .9, 3.7, paved, far - 1, G + .005));
  add(block(60, CURB, .2, '#d9cdc4'), 0, curb, G - CURB); scene.add(flat(null, -30, 30, curb - .22, curb - .1, G - CURB + .009, { color: '#5f565b' }));
  scene.add(flat('guide', -60, 60, curb + 1.2, curb + 1.5, G + .006, { turn: true }), flat('dots', .5, 1.4, curb + .3, curb + 1.2, G + .006));
  add(building(mark, { depth: 5 }), 2.25, far, G); add(kit.shade(w * 1.1, 1.6, .28), 2.25, far - .3, G);
  const side = around.filter((x) => x && x !== mark && x !== 'fringe'); const [a, b, c] = [side[0] ?? 'hanok', side[1] ?? 'shop', side[2] ?? 'store']; const beside = (n, s) => 2.25 + s * (w / 2 + FRONT[n] / 2 + 1.6);
  const [left, right] = [beside(a, -1), beside(b, 1)]; add(building(a), left, far + 2, G); add(building(b), right, far + 2, G); add(building(c), 7.5, far + 21, G); add(building(a), -5, far + 24, G);
  add(building(c), left - FRONT[a] / 2 - FRONT[c] / 2 - 1.6, far + 3, G); add(building(a), right + FRONT[b] / 2 + FRONT[a] / 2 + 1.6, far + 3, G); // 창문으로 보이는 더 옆
  for (const [name, x, d, h] of [['tree', -2.6, curb + WALK + 5.2, 5.8], ['tree', 7.4, curb + WALK + 6.2, 5.8], ['tree', beside(a, -1) + 1, far - 1.5, 5.8], ['fringe', beside(b, 1), far - 1.5, 5.6]]) add(tree(name, h, { pit: d < paved }), x, d, G);
  const pole = props.stopPole('#1f55c4'); pole.rotation.y = Math.PI / 2.6; add(pole, -3.35, curb + 4, G); add(kit.shade(.8, .6, .4), -3.35, curb + 4, G); // 정류장 표지판: 왼쪽 창문으로 보임 (내리는 문 앞은 비워 둠)
  add(kit.shade(44, 4.4, .5), 0, side0, G + .004); // 버스가 드리운 그늘 → 문턱과 보도가 떨어져 보임
  return null;
}

/** @param kind 'home' | 'stop', mark·around = 정류장을 알아보는 건물과 둘레 건물 (busView.js) */
export async function makeOutside(canvas, { kind, mark = 'shop', around = [], rain = false, calm = false, onWalk }) {
  if (isWeak()) throw new Error('느린 컴퓨터 → 그림으로');
  const cam = CAMS[kind]; const cars3 = kind === 'home' ? await loadCars() : null;
  const stage = makeStage(canvas, { cam, rain, clear: false, fog: kind === 'home' ? [30, 260] : [24, 190] }); const kit = makeKit(); const props = makeProps(kit); const { scene, camera } = stage;
  const add = (o, x = 0, d = 0, y = 0) => { o.position.x += x; o.position.z -= d; o.position.y += y; scene.add(o); return o; };
  scene.background = kit.own(skyPicture(cam.W, cam.H, cam.yh, { rain, seed: kind === 'home' ? 23 : 31 }));
  const made = (kind === 'home' ? homeView : stopView)({ kit, props, add, scene, mark, around });
  const flow = made ? warmTraffic(makeTraffic(crossingLanes(4), { seed: 4 })) : null; const models = [];
  if (flow) for (const c of flow.cars) { const m = makeCar(cars3, c); const g = new Group(); g.add(m.root, kit.under(c.len, CARS[c.kind].width)); scene.add(g); models.push({ ...m, g }); }
  const put = () => flow?.cars.forEach((c, i) => { const [x, y, d] = made.place(c); const m = models[i]; m.g.position.set(x, y, -d); m.g.rotation.y = c.lane.dir > 0 ? Math.PI : 0; m.pose(c.roll, c.a); });
  let raf = 0; let prev = 0; let dirty = true; let openAt = null; let gone = 0; let still = false;
  const fit = fitStage(stage, canvas, cam, () => { dirty = true; });
  const loop = (t) => {
    raf = requestAnimationFrame(loop);
    const took = prev ? t - prev : 16; prev = t; const live = openAt !== null && flow && !still && !calm;
    if (!live && !dirty) return;
    if (live) { stepTraffic(flow, Math.min(.05, took / 1000)); gone += took; fit.watch(took); }
    const walk = kind === 'home' && !calm ? walkedOut(gone) : 0;
    camera.position.set(0, cam.h + (walk ? Math.abs(Math.sin(walk * 4.4)) * .03 : 0), -walk);
    onWalk?.(walk); // 앞의 현관 그림도 같은 만큼 다가옴
    put(); dirty = false; stage.draw();
  };
  await kit.ready(); put(); stage.draw(); raf = requestAnimationFrame(loop);
  return {
    stage,
    set(x) { if (x.open && openAt === null) openAt = performance.now(); if (x.still !== undefined) still = x.still; dirty = true; },
    dispose() { cancelAnimationFrame(raf); fit.stop(); models.forEach((m) => m.dispose()); kit.dispose(); stage.dispose(); },
  };
}
