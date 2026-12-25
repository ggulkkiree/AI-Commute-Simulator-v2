import { Group, Mesh, MeshBasicMaterial, PlaneGeometry } from 'three';
import { FRONTS, ROAD, SEE, visible } from '../../engine/busView.js';
import { CARS as SIZE, CURB, DASH, LINE } from '../../engine/realSize.js';
import { loadCars, makeCar } from './cars.js';
import { makeKit, skyPicture } from './kit.js';
import { board, busMark, makeProps } from './props.js';
import { isWeak, makeStage } from './stage.js';

// 버스 창밖 거리 3D (2026-12-25 선생님 '다른 것들도 평면으로 지나가고'). 무엇이 어디에 서는지는 그대로 engine/busView.js가 정하고, 여기서는 입체로 그리기만 함
// - items = [{ kind: 'wall' 건물 | 'fence' 돌담 | 'tree' | 'stop' 정류장 | 'river', x, z, w, pic, ... }], z = 길 위의 자리(m)
// - BusCabin이 pos(버스가 온 거리)를 알려 주면 카메라가 그만큼 앞으로. 맞은편 차로에는 3D 차가 옴
const LOOP = 40; // 땅 무늬가 되풀이되는 길이 (모든 무늬가 이 길이에 맞음)
const CARS = [['sedan', 1], ['hatch', 2], ['truck', 0]];
const SIGN = { trunk: '#1f5fc4', goal: '#d95f00' };

/** 정류장: 쉼터와 이름 표지판(동그란 버스 표시 + 이름판, 늘 나를 봄) */
function busStop(kit, props, { name, goal }, side) {
  const { block, own } = kit; const g = new Group(); const put = (o, x, d, y = 0) => { o.position.set(x, y, -d); g.add(o); return o; };
  put(props.shelter(), -.35, 6).rotation.y = -Math.PI / 2; // 찻길(왼쪽)을 봄
  const font = '900 74px "Pretendard", "Malgun Gothic", "Noto Sans KR", sans-serif'; const ruler = document.createElement('canvas').getContext('2d'); ruler.font = font; const w = Math.max(300, ruler.measureText(name).width + 90);
  const t = own(board(w, 330, (q) => {
    const color = goal ? SIGN.goal : SIGN.trunk; busMark(q, w / 2, 92, 90, color);
    q.fillStyle = '#fff'; q.beginPath(); q.roundRect(0, 196, w, 134, 32); q.fill(); q.fillStyle = color; q.beginPath(); q.roundRect(10, 206, w - 20, 114, 26); q.fill();
    q.fillStyle = '#fff'; q.font = font; q.textAlign = 'center'; q.textBaseline = 'middle'; q.fillText(name, w / 2, 266);
  }));
  const k = 1.27 / 330; const plate = new Mesh(own(new PlaneGeometry(w * k, 330 * k)), own(new MeshBasicMaterial({ map: t, transparent: true, alphaTest: .4, fog: false })));
  put(block(.1, 1.75, .1, '#56606c'), side, 0); put(block(.42, .06, .42, '#6b747c'), side, 0); put(plate, side, -.07, 2.24);
  g.add(kit.spots([{ x: side, z: 0, w: .9, d: .9 }, { x: -.35, z: -6, w: 3.2, d: 7.4 }]));
  return g;
}

/** @returns { draw(pos, items, sec, cam, tilt), size(w, h), dispose } */
export async function makeRide(canvas, { rain = false }) {
  if (isWeak()) throw new Error('느린 컴퓨터 → 그림으로');
  const cars3 = await loadCars();
  const first = { W: 1672, H: 941, f: 900, h: 2.3, yh: 370 };
  const stage = makeStage(canvas, { cam: first, rain, clear: false, fog: [44, SEE + 6], sun: [5, 9, 4] }); const kit = makeKit(); const { scene, camera, renderer } = stage;
  const { flat, block, building, tree } = kit; const props = makeProps(kit);
  scene.fog.color.set(rain ? '#c3ccd3' : '#d9ecf5');
  scene.background = kit.own(skyPicture(1672, 941, first.yh + 6, { rain, seed: 47 }));
  FRONTS.forEach((n) => kit.picture(`town/front/${n}.webp`));

  // 땅: 버스를 따라가되 무늬는 제자리 (LOOP씩 건너뜀). 버스는 연석 쪽 차로 가운데 = 0
  const ground = new Group(); const A = -LOOP; const B = 5 * LOOP; scene.add(ground); const { curb, walk } = ROAD;
  ground.add(flat('road', curb[0], curb[1], A, B, 0, { meters: 5 }), flat('walk', curb[1], walk[1], A, B, CURB, { meters: 2 }), flat('walk', walk[0], curb[0], A, B, CURB, { meters: 2 }), flat('grass', walk[1], 170, A, B, .1, { meters: 8 }), flat('grass', -170, walk[0], A, B, .1, { meters: 8 }));
  for (const [x, s] of [[curb[0], 1], [curb[1], -1]]) { const c = block(.2, CURB, B - A, '#d9cdc4'); c.position.set(x, .002, -(A + B) / 2); const [a, b] = [x + s * .1, x + s * .22].sort((p, q) => p - q); ground.add(c, flat(null, a, b, A, B, .006, { color: '#5f565b' })); }
  const line = (x, a, b, key, o) => ground.add(flat(key, x - LINE / 2, x + LINE / 2, a, b, .008, o));
  for (const x of ROAD.center) line(x, A, B, null, { color: '#e8b23a' }); for (const x of ROAD.edges) line(x, A, B, 'paint'); for (const x of ROAD.dashes) for (let z = A; z < B; z += DASH.step) line(x, z, z + DASH.on, 'paint');

  const cars = CARS.map(([kind, tint]) => { const m = makeCar(cars3, { kind, tint }); const g = new Group(); g.add(m.root, kit.under(SIZE[kind].length, SIZE[kind].width)); g.rotation.y = Math.PI / 2; scene.add(g); return { ...m, g }; });

  // 길가의 것들: 보이기 시작하면 세우고, 지나가면 치움
  const stood = new Map();
  const front = (pic, right) => { const b = building(pic, { depth: 8 }); b.rotation.y = right ? -Math.PI / 2 : Math.PI / 2; return b; };
  function raise(it, sitting) {
    const g = new Group(); const right = it.x > 0; g.userData = { pic: it.pic };
    if (it.kind === 'wall') {
      if (it.pic === 'fringe') { const t = tree('fringe', 6.2); t.position.z = -it.w / 2; g.add(t); g.userData.face = t; } else {
        const yard = right ? [walk[1] - it.x, .3] : [-.3, walk[0] - it.x]; g.add(flat('slab', yard[0], yard[1], -.7, it.w + .7, .13, { meters: 1.6 }));
        const b = front(it.pic, right); b.position.z = -it.w / 2; b.position.y = .13; g.add(b); g.userData.house = b;
      }
    } else if (it.kind === 'fence') { const c = block(.3, 1.6, it.w, '#d8ccb6'); const cap = block(.62, .3, it.w, '#59626c'); c.position.z = -it.w / 2; cap.position.set(0, 1.6, -it.w / 2); g.add(c, cap); } else if (it.kind === 'tree') { const t = tree('tree', it.h); g.add(t); g.userData.face = t; g.position.y = .15; } else if (it.kind === 'stop') { g.add(busStop(kit, props, it, sitting ? 1.1 : 0)); g.position.y = CURB; } else if (it.kind === 'river') {
      for (const [a, b] of [[curb[1] + .35, 170], [-170, curb[0] - .35]]) g.add(flat(null, a, b, 0, it.len, .16, { color: rain ? '#86a9b8' : '#62b9de' }));
      for (const x of [curb[1] + .35, curb[0] - .35]) { const r = block(.12, .12, it.len, '#efe9dd'); r.position.set(x, .95, -it.len / 2); g.add(r); for (let z = 0; z <= it.len; z += 2) { const p = block(.14, 1, .14, '#e3dccf'); p.position.set(x, .1, -z); g.add(p); } }
      for (let i = 0; i < 9; i += 1) for (const s of [1, -1]) g.add(flat(null, s > 0 ? 6 + i * 4 : -26 - i * 4, s > 0 ? 9 + i * 5 : -20 - i * 3, 1.5 + ((i * 3.7) % (it.len - 3)), 1.75 + ((i * 3.7) % (it.len - 3)), .18, { color: '#c4e6f4' }));
    }
    g.position.x = it.kind === 'river' ? 0 : it.x; g.position.z = -it.z; scene.add(g);
    return g;
  }
  const fade = (g, a) => g.traverse((m) => { if (!m.isMesh) return; if (a >= 1) { if (m.userData.solid) { m.material = m.userData.solid; m.userData.solid = null; } return; } if (!m.userData.solid) { m.userData.solid = m.material; m.material = kit.own(m.material.clone()); m.material.transparent = true; } m.material.opacity = a * (m.userData.solid.opacity ?? 1); });
  let sat = null;
  return {
    size(w, h) { renderer.setPixelRatio(1); renderer.setSize(w, h, false); },
    draw(pos, items, sec, cam, tilt) {
      const sitting = Boolean(cam.side); if (sat !== sitting) { stood.forEach((g) => scene.remove(g)); stood.clear(); sat = sitting; }
      const vx = cam.vx + (tilt ? cam.f * tilt[2] * .35 : 0); const vy = cam.vy + (tilt ? cam.f * (tilt[1] - tilt[0] * .25) : 0);
      camera.fov = (2 * Math.atan(cam.h / 2 / cam.f) * 180) / Math.PI; camera.aspect = cam.w / cam.h; camera.setViewOffset(cam.w, cam.h, cam.w / 2 - vx, cam.h / 2 - vy, cam.w, cam.h);
      camera.position.set(cam.side ?? 0, cam.eye, -pos);
      ground.position.z = -Math.floor(pos / LOOP) * LOOP;
      const now = new Set(visible(items, pos));
      for (const [it, g] of stood) if (!now.has(it)) { scene.remove(g); stood.delete(it); }
      for (const it of now) {
        let g = stood.get(it);
        if (g && it.kind === 'wall' && g.userData.pic !== it.pic) { scene.remove(g); g = null; }        // 정류장 건물로 바뀜
        if (!g) { g = raise(it, sitting); stood.set(it, g); }
        if (g.userData.face) g.userData.face.rotation.y = Math.atan2(camera.position.x - g.position.x, camera.position.z - (g.position.z + g.userData.face.position.z));
        if (it.gone != null) { const a = sec ? Math.max(0, 1 - (sec - it.gone) / .5) : 0; g.visible = a > 0; if (a > 0) fade(g, a); } else if (it.born != null) fade(g, sec ? Math.min(1, (sec - it.born) / .5) : 1);
      }
      cars.forEach((c, i) => { const d = 118 - ((sec * 9 + pos + i * 47) % 141); c.g.visible = sec > 0 && d > -12; c.g.position.set(ROAD.oncoming[i % 2], 0, -(pos + d)); c.pose(sec * 9); });
      stage.draw();
    },
    dispose() { cars.forEach((c) => c.dispose()); kit.dispose(); stage.dispose(); },
  };
}
