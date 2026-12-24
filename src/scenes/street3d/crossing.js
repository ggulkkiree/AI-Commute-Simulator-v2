import { CanvasTexture, Group, Mesh, MeshBasicMaterial, PlaneGeometry, SRGBColorSpace } from 'three';
import { loadCars, makeCar } from './cars.js';
import { makeKit, skyPicture } from './kit.js';
import { fitStage, isWeak, makeStage } from './stage.js';
import { CROSSWALK, LANE, LANES, makeTraffic, placeOf, ROAD, stepTraffic, warmTraffic } from './traffic.js';

// 횡단보도 앞 3D (2026-12-25 선생님 QA: '차량이 반대쪽 인도에서 운행', '반대편이 너무 가까워 보여')
// 실제 크기: 4차로 13m, 건너편 신호등 17m, 가게 24m. 카메라 = 보도에 선 내 눈
export const CAM = { W: 1280, H: 720, f: 950, h: 1.5, yh: 262 };
/** 건너편 신호등 머리가 무대에서 보이는 자리 (px) — 크게 보여 주는 창의 꼬리표가 가리킴 */
export const POLE = { x: 3.15, d: ROAD.far + .55, top: 3.35 };
export const poleAt = () => [CAM.W / 2 + (POLE.x * CAM.f) / POLE.d, CAM.yh + ((CAM.h - POLE.top + .62) * CAM.f) / POLE.d];
export const WALK_MS = 3400;     // 건너는 모습
const WALK_M = 8.2;              // 그동안 걸어 나가는 거리

export const loadCrossing = () => loadCars();

const STAND = new Path2D('M12 2.2a2.6 2.6 0 1 1 0 5.200 2.600 2.600 0 0 1 0-5.200zM8.600 8.600h6.800c.900 0 1.500.700 1.500 1.500v5.400h-1.900v6.500h-2.300v-6h-1.400v6H9v-6.500H7.100v-5.400c0-.800.600-1.500 1.500-1.500z');
const STEP = new Path2D('M13.200 2.200a2.500 2.500 0 1 1 0 5 2.500 2.500 0 0 1 0-5zM10.200 8.300l3.500.300 2 2.900 2.600 1-.700 1.800-3.300-1.200-1-1.300-.700 3.200 2.500 2.700.900 4.300h-2.300l-.800-3.400-2.900-2.700-1 3.200-3.300 3-1.500-1.500 2.800-2.700 1.500-5.500-1.600 1-.600 2.400-1.900-.500.800-3.400z');
export function signalFace() { // 작은 신호등 얼굴 (빨강 = 서 있는 사람, 초록 = 걷는 사람)
  const c = document.createElement('canvas'); c.width = 96; c.height = 220; const g = c.getContext('2d'); const t = new CanvasTexture(c); t.colorSpace = SRGBColorSpace;
  return { t, show(go) {
    g.fillStyle = '#191c1e'; g.fillRect(0, 0, 96, 220);
    for (const [y, on, color, dim, who] of [[10, !go, '#ff4a46', '#3b2324', STAND], [114, go, '#35f295', '#1c3a2d', STEP]]) { g.fillStyle = on ? (go ? '#0a3b24' : '#4a0f10') : '#22272a'; g.beginPath(); g.roundRect(8, y, 80, 96, 10); g.fill(); g.save(); g.translate(4, y + 4); g.scale(3.65, 3.65); g.fillStyle = on ? color : dim; g.fill(who); g.restore(); }
    t.needsUpdate = true;
  } };
}

/** @returns { still(멈춤), set({ go, hold, walking }), dispose } */
export async function makeCrossing(canvas, { rain = false, calm = false, floorLight = false, go: startGo = false, onWeak }) {
  if (isWeak()) throw new Error('느린 컴퓨터 → 그림으로');
  const cars3 = await loadCars();
  const stage = makeStage(canvas, { cam: CAM, rain, clear: false, fog: [34, 230] }); const kit = makeKit(); const { scene, camera } = stage;
  const { flat, block, building, tree, lamp } = kit; const add = (o, x = 0, d = 0, y = 0) => { o.position.x += x; o.position.z -= d; o.position.y += y; scene.add(o); return o; };
  scene.background = kit.own(skyPicture(CAM.W, CAM.H, CAM.yh, { rain }));

  // 땅: 내 보도 → 연석 → 4차로 → 연석 → 건너편 보도
  const S = 46;
  scene.add(flat('walk', -S, S, -4, ROAD.near), flat('road', -S, S, ROAD.near, ROAD.far, -.10), flat('walk', -S, S, ROAD.far, 24), flat('walk', -S, S, 24, 150, 0));
  const curb = (d) => { for (const [a, b, h] of [[-S, -3.6, .16], [-3.6, 3.6, .035], [3.6, S, .16]]) add(block(b - a, h + .10, .2, '#d9cdc4'), (a + b) / 2, d, -.10); };
  curb(ROAD.near); curb(ROAD.far);
  const Y = -.092; const white = (a, b, c, d) => scene.add(flat('paint', a, b, c, d, Y)); const gold = (a, b, c, d) => scene.add(flat(null, a, b, c, d, Y, { color: rain ? '#c9a13c' : '#e8b23a' }));
  for (let d = ROAD.near + .42; d < ROAD.far - .7; d += 1) white(-CROSSWALK.half, CROSSWALK.half, d, d + .5);      // 줄무늬
  const mid = ROAD.near + LANE * 2; const stop = CROSSWALK.stop - .55;
  for (const s of [-1, 1]) {
    const span = (from, to, c, w, draw) => draw(...(s < 0 ? [-to, -from] : [from, to]), c - w / 2, c + w / 2);
    span(stop, S, mid - .13, .12, gold); span(stop, S, mid + .13, .12, gold);
    span(stop, S, ROAD.near + .3, .12, white); span(stop, S, ROAD.far - .3, .12, white);
    for (const c of [ROAD.near + LANE, ROAD.near + LANE * 3]) for (let x = stop + .9; x < S; x += 6) span(x, x + 3, c, .13, white);
  }
  white(-stop - .45, -stop, ROAD.near + .3, mid - .2); white(stop, stop + .45, mid + .2, ROAD.far - .3);            // 정지선
  scene.add(flat('dots', -3, 3, ROAD.near - .98, ROAD.near - .38, .006), flat('guide', -.3, .3, -4, ROAD.near - .98, .006, { turn: true }));
  scene.add(flat('dots', -3, 3, ROAD.far + .4, ROAD.far + 1, .006), flat('guide', -.3, .3, ROAD.far + 1, 23, .006, { turn: true }));

  // 건너편: 신호등, 가로수, 가로등, 가게, 그 뒤의 동네
  const face = signalFace(); kit.own(face.t);
  const pole = new Group(); pole.add(block(.11, POLE.top - 1.1, .11, '#7d868d')); const head = block(.62, 1.42, .2, '#22262a'); head.position.y = POLE.top - 1.36; pole.add(head);
  const look = new Mesh(kit.own(new PlaneGeometry(.54, 1.24)), kit.own(new MeshBasicMaterial({ map: face.t, fog: false, toneMapped: false }))); look.position.set(0, POLE.top - .65, .11); pole.add(look);
  add(pole, POLE.x, POLE.d); add(kit.shade(.8, .5, .4), POLE.x, POLE.d);
  for (const [name, x, d, w] of [['bakery', -24.5, 24.6, 12], ['hanok', -11.6, 25, 12.4], ['store', 4.7, 24.4, 9.6], ['cafe', 15.0, 25, 9.4], ['pharmacy', 26, 24.6, 10], ['shop', -4.4, 41, 7.4], ['hanok2', 2.6, 47, 11], ['villa', 17, 47, 12], ['apartment', -26, 52, 13], ['library', -14, 60, 15], ['church', -3.1, 112, 13]]) add(building(name, w, name === 'church' ? 4 : 8), x, d);
  for (const [name, x, d, h] of [['tree', -17.6, 18.7, 6.8], ['fringe', -6.2, 18.9, 6.4], ['tree', 9.6, 18.8, 6.9], ['fringe', 20.6, 18.8, 6.4], ['tree', -2.0, 58, 7], ['tree', 9.5, 39, 7], ['tree', -7.6, 36, 6.6]]) add(tree(name, h), x, d);
  for (const [x, s] of [[-11.9, 1], [14.2, -1]]) { const l = lamp(); if (s < 0) l.rotation.y = Math.PI; add(l, x, 17.3); }

  // 바닥 신호등 (처음 배우기·다 수준): 보도 끝에 빨강·초록 불빛이 켜짐 — 요즘 횡단보도에 실제로 있음
  const strip = floorLight ? new Mesh(kit.own(new PlaneGeometry(5.6, .075)), kit.own(new MeshBasicMaterial({ color: '#ff3d3a', toneMapped: false }))) : null;
  if (strip) { strip.rotation.x = -Math.PI / 2; add(strip, 0, ROAD.near - .20, .012); }

  // 차
  const now = { go: startGo, hold: startGo, walking: false, still: false };
  const flow = warmTraffic(makeTraffic(1 + Math.floor(Math.random() * 900)), now.hold); if (calm) flow.cars.forEach((c) => { c.v = 0; });
  const models = flow.cars.map((c) => { const m = makeCar(cars3, c); const g = new Group(); g.add(m.root); const s = kit.shade(c.len * 1.14, 2.5, .62); s.position.y = .012; g.add(s); scene.add(g); return { ...m, g }; });
  const put = () => flow.cars.forEach((c, i) => {
    const p = placeOf(c); const m = models[i]; m.g.visible = Math.abs(p.x) - 3.5 < (p.z - camera.position.z * -1) * .76 + 2 || p.z + camera.position.z < 3;
    m.g.position.set(p.x, -.10, -p.z); m.g.rotation.y = p.dir > 0 ? Math.PI : 0; m.pose(c.roll, c.a);
  });
  face.show(now.go);

  let raf = 0; let prev = 0; let dirty = true; let walked = 0;
  const fit = fitStage(stage, canvas, CAM, () => { dirty = true; }, onWeak);
  const loop = (t) => {
    raf = requestAnimationFrame(loop);
    const took = prev ? t - prev : 16; prev = t; const dt = Math.min(.05, took / 1000);
    if (now.still && !dirty) return;
    if (calm && !dirty) return;
    if (!now.still && !calm) { stepTraffic(flow, dt, now.hold); fit.watch(took); }
    if (now.walking && !now.still && !calm) walked = Math.min(1, walked + (dt * 1000) / WALK_MS);
    const k = walked < .15 ? (walked * walked) / .3 : walked - .075; const step = (walked * WALK_MS) / 1000 * Math.PI * 3.5; // 1초에 1.75걸음
    camera.position.set(walked ? Math.sin(step / 2) * .035 : 0, CAM.h + (walked ? Math.abs(Math.sin(step / 2)) * .05 - .02 : 0), -(k / .925) * WALK_M);
    put(); dirty = false; stage.draw();
  };
  await kit.ready(); put(); stage.draw(); raf = requestAnimationFrame(loop);
  return {
    set(x) {
      if (x.go !== undefined && x.go !== now.go) { face.show(x.go); if (strip) strip.material.color.set(x.go ? '#2ff08e' : '#ff3d3a'); }
      else if (strip) strip.material.color.set((x.go ?? now.go) ? '#2ff08e' : '#ff3d3a');
      if (calm && x.hold !== undefined && x.hold !== now.hold) warmTraffic(flow, x.hold, 9);
      Object.assign(now, x); dirty = true;
    },
    flow, stage, lanes: LANES,
    dispose() { cancelAnimationFrame(raf); fit.stop(); models.forEach((m) => m.dispose()); kit.dispose(); stage.dispose(); },
  };
}
