import { Group, Mesh, MeshBasicMaterial, PlaneGeometry } from 'three';
import { CARS, CURB, DASH, EDGE, FRONT, LAMP, LINE, LOW, roadOf, WALK, ZEBRA, zebraBars } from '../../engine/realSize.js';
import { loadCars, makeCar } from './cars.js';
import { CAM, farOf, NEAR, POLE, WALK_M, WALK_MS } from './crossingPlan.js';
import { makeKit, skyPicture } from './kit.js';
import { makeProps, signalFace } from './props.js';
import { fitStage, isWeak, makeStage } from './stage.js';
import { crossingLanes, makeTraffic, middleOf, stepTraffic, warmTraffic } from './traffic.js';

// 횡단보도 앞 3D (2026-12-25 선생님 QA: '차량이 반대쪽 인도에서 운행', '반대편이 너무 가까워 보여')
// - 지금 건너는 길의 차로 수(lanes)대로 만듦: 큰길 4차로, 작은 길 2차로. 크기는 engine/realSize.js, 내 눈과 길의 자리는 crossingPlan.js

export const loadCrossing = () => loadCars();

/** empty = 차 없이 (그림으로 찍어 둘 때). @returns { still(멈춤), set({ go, hold, walking }), dispose } */
export async function makeCrossing(canvas, { lanes = 4, empty = false, rain = false, calm = false, floorLight = false, go: startGo = false, onWeak }) {
  if (isWeak()) throw new Error('느린 컴퓨터 → 그림으로');
  const cars3 = await loadCars();
  const stage = makeStage(canvas, { cam: CAM, rain, clear: false, fog: [34, 230] }); const kit = makeKit(); const props = makeProps(kit); const { scene, camera } = stage;
  const { flat, building, block, tree, own } = kit; const add = (o, x = 0, d = 0, y = 0) => { o.position.x += x; o.position.z -= d; o.position.y += y; scene.add(o); return o; };
  scene.background = own(skyPicture(CAM.W, CAM.H, CAM.yh, { rain }));
  const road = roadOf(lanes); const F = farOf(lanes); const mid = NEAR + road.half; const { half } = ZEBRA; const S = 46;

  // 땅: 내 보도 → 연석 → 찻길 → 연석 → 건너편 보도. 횡단보도 앞은 턱이 비탈로 낮아짐
  const slope = (x, d) => { const deep = d < mid ? NEAR - d : d - F; if (deep < 0) return -CURB; return (LOW - CURB) * Math.max(0, 1 - Math.max(deep / ZEBRA.ramp, (Math.abs(x) - half) / .6)); };
  const wide = half + .6;
  for (const [a, b, c, e] of [[-4, NEAR - ZEBRA.ramp, NEAR - ZEBRA.ramp, NEAR], [F + ZEBRA.ramp, F + WALK, F, F + ZEBRA.ramp]]) {
    scene.add(flat('walk', -S, S, a, b), flat('walk', -S, -wide, c, e), flat('walk', wide, S, c, e), kit.drape('walk', -wide, wide, c, e, slope));
  }
  scene.add(flat('road', -S, S, NEAR, F, -CURB), flat('slab', -S, S, F + WALK, F + 34), flat('grass', -200, 200, F + 34, 240, -.02));
  for (const d of [NEAR, F]) {
    const low = LOW + .015; for (const [a, b, h, h2] of [[-S, -wide, CURB, CURB], [-wide, -half, CURB, low], [-half, half, low, low], [half, wide, low, CURB], [wide, S, CURB, CURB]]) add(block(b - a, h, .2, h + h2 > .1 ? '#d9cdc4' : '#c4b8ad', h2), (a + b) / 2, d, .002 - CURB);
    const s = d === NEAR ? 1 : -1; for (const [a, b] of [[-S, -wide], [wide, S]]) { const [p, q] = [d + s * .1, d + s * .2].sort((x, y) => x - y); const [g, h] = [d, d + s * .35].sort((x, y) => x - y); scene.add(flat(null, a, b, g, h, .006 - CURB, { color: '#9b9090' }), flat(null, a, b, p, q, .009 - CURB, { color: '#5f565b' })); }
  }
  // 길 위의 선: 차로 자리(가운데에서 +가 내 쪽) → d
  const Y = .012 - CURB; const back = half + ZEBRA.clear + ZEBRA.stop; const gold = { color: rain ? '#c9a13c' : '#e8b23a' };
  for (const p of zebraBars(road.width)) scene.add(flat('paint', -half, half, NEAR + p, NEAR + p + ZEBRA.bar, Y));
  for (const s of [-1, 1]) {
    const line = (from, to, at, key, o) => scene.add(flat(key, ...(s < 0 ? [-to, -from] : [from, to]), mid - at - LINE / 2, mid - at + LINE / 2, Y, o));
    for (const at of road.center) line(half, S, at, null, gold); for (const at of road.edges) line(half, S, at, 'paint'); for (const at of road.dashes) for (let x = back + 1; x < S; x += DASH.step) line(x, x + DASH.on, at, 'paint');
    const [a, b] = s < 0 ? [mid - road.half + EDGE, mid - .3] : [mid + .3, mid + road.half - EDGE]; scene.add(flat('paint', ...(s < 0 ? [-back, -half - ZEBRA.clear] : [half + ZEBRA.clear, back]), a, b, Y)); // 정지선: 가까운 쪽 차는 왼쪽에서, 먼 쪽 차는 오른쪽에서 옴
  }
  for (const [a, b, c, e] of [[NEAR - .95, NEAR - .35, -4, NEAR - .95], [F + .35, F + .95, F + .95, F + WALK]]) scene.add(kit.drape('dots', -half, half, a, b, (x, d) => slope(x, d) + .006), kit.drape('guide', -.3, .3, c, e, (x, d) => slope(x, d) + .006, { turn: true }));

  // 건너편: 신호등·가로등·나무·가게, 그 뒤의 동네
  const face = signalFace(); own(face.t); add(props.signal(own(new MeshBasicMaterial({ map: face.t, fog: false, toneMapped: false }))), POLE, F + .55);
  const lamp = props.lamp(lanes >= 4 ? LAMP.main : LAMP.side); for (const x of [-11.5, 13.5]) add(lamp.clone(), x, F + .62);
  const row = (names, x, d) => { let at = x; for (const n of names) { add(building(n, { depth: 8 }), at + FRONT[n] / 2, d); at += FRONT[n] + .8; } };
  row(['shop', 'bakery', 'hanok'], -31.8, F + WALK + .7); row(['store', 'cafe', 'pharmacy', 'laundry'], .3, F + WALK + .7);
  for (const [name, x, d] of [['shop', -4.4, 24.4], ['hanok2', 3.4, 30.4], ['villa', 17, 30.4], ['apartment', -26, 35.4], ['library', -13, 43], ['church', -2.2, 96]]) add(building(name, { depth: name === 'church' ? 4 : 8 }), x, F + d);
  for (const [name, x, d, h] of [['tree', -16.4, 1.2, 6.2], ['fringe', -6.3, 1.2, 6], ['tree', 8.9, 1.2, 6.2], ['fringe', 19.6, 1.2, 6], ['tree', -1.6, 41, 7], ['tree', 9.5, 22, 7], ['tree', -7.6, 19, 6.6]]) add(tree(name, h, { pit: true }), x, F + d);
  scene.add(kit.spots([{ x: POLE, z: -F - .55, w: .8, d: .8 }, ...[-11.5, 13.5].map((x) => ({ x, z: -F - .62, w: .9, d: .9 }))]));

  // 바닥 신호등 (처음 배우기·다 수준): 보도 끝에 빨강·초록 불빛이 켜짐 — 요즘 횡단보도에 실제로 있음
  const strip = floorLight ? new Mesh(own(new PlaneGeometry(half * 2, .075)), own(new MeshBasicMaterial({ color: '#ff3d3a', toneMapped: false }))) : null;
  if (strip) { strip.rotation.x = -Math.PI / 2; add(strip, 0, NEAR - .2, slope(0, NEAR - .2) + .012); }

  // 차: 신호를 지키며 제 차로로
  const now = { go: startGo, hold: startGo, walking: false, still: false }; const closed = () => now.hold;
  const flow = warmTraffic(makeTraffic(empty ? [] : crossingLanes(lanes), { seed: 1 + Math.floor(Math.random() * 900) }), closed); if (calm) flow.cars.forEach((c) => { c.v = 0; });
  const models = flow.cars.map((c) => { const m = makeCar(cars3, c); const g = new Group(); g.add(m.root, kit.under(c.len, CARS[c.kind].width)); scene.add(g); return { ...m, g }; });
  const put = () => flow.cars.forEach((c, i) => {
    const x = middleOf(c); const d = mid - c.lane.at; const m = models[i]; const ahead = d + camera.position.z; m.g.visible = Math.abs(x) - 3.5 < ahead * .76 + 2 || ahead < 3;
    m.g.position.set(x, -CURB, -d); m.g.rotation.y = c.lane.dir > 0 ? Math.PI : 0; m.pose(c.roll, c.a);
  });
  face.show(now.go);

  let raf = 0; let prev = 0; let dirty = true; let walked = 0;
  const fit = fitStage(stage, canvas, CAM, () => { dirty = true; }, onWeak);
  const loop = (t) => {
    raf = requestAnimationFrame(loop);
    const took = prev ? t - prev : 16; prev = t; const dt = Math.min(.05, took / 1000);
    if (now.still && !dirty) return;
    if (calm && !dirty) return;
    if (!now.still && !calm) { stepTraffic(flow, dt, closed); fit.watch(took); }
    if (now.walking && !now.still && !calm) walked = Math.min(1, walked + (dt * 1000) / WALK_MS);
    const k = walked < .15 ? (walked * walked) / .3 : walked - .075; const step = (walked * WALK_MS) / 1000 * Math.PI * 3.5; const gone = (k / .925) * WALK_M; // 1초에 1.75걸음
    camera.position.set(walked ? Math.sin(step / 2) * .035 : 0, CAM.h + (walked ? slope(0, gone) + Math.abs(Math.sin(step / 2)) * .05 - .02 : 0), -gone); // 턱을 내려서면 눈높이도 그만큼 낮아짐
    put(); dirty = false; stage.draw();
  };
  await kit.ready(); put(); stage.draw(); raf = requestAnimationFrame(loop);
  return {
    set(x) {
      if (x.go !== undefined && x.go !== now.go) { face.show(x.go); if (strip) strip.material.color.set(x.go ? '#2ff08e' : '#ff3d3a'); }
      else if (strip) strip.material.color.set((x.go ?? now.go) ? '#2ff08e' : '#ff3d3a');
      const held = now.hold; Object.assign(now, x); if (calm && now.hold !== held) warmTraffic(flow, closed, 9);
      dirty = true;
    },
    flow, stage,
    dispose() { cancelAnimationFrame(raf); fit.stop(); models.forEach((m) => m.dispose()); kit.dispose(); stage.dispose(); },
  };
}
