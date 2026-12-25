import {
  CanvasTexture, Color, CustomBlending, DoubleSide, Group, Mesh, MeshBasicMaterial, MeshPhysicalMaterial, MeshStandardMaterial, OneFactor, OneMinusSrcAlphaFactor, PlaneGeometry, SRGBColorSpace, TextureLoader,
} from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { makeStage as makeAnyStage } from '../street3d/stage.js';
export { fitStage, isWeak } from '../street3d/stage.js';
import { BUS, CAM } from './road.js';

// 3D 버스 (2026-12-25 선생님 '그냥 사진이 가까워지는 거잖아, 3D 블렌더로'): 블렌더로 만든 모형을 정류장 그림의 길 위에 올림
// - 모형: public/models/bus.glb (scripts/blender/build_bus.py), 칠: bus-<노선 종류>.webp (paint_bus.py). 모두 직접 만든 것
// - 번호: 앞 전광판과 옆 전광판에 그때그때 글자를 그려 넣음
const URL0 = import.meta.env?.BASE_URL ?? '/';
const LED = '#ffb020';

let modelPromise = null;
const wraps = new Map();
const pictures = new TextureLoader();
/** 모형과 칠을 미리 받아 둠. 못 받으면 다음에 다시 */
export function loadBus(type = 'trunk') {
  modelPromise ??= new GLTFLoader().loadAsync(`${URL0}models/bus.glb`).catch((e) => { modelPromise = null; throw e; });
  if (!wraps.has(type)) {
    wraps.set(type, pictures.loadAsync(`${URL0}models/bus-${type}.webp`).then((t) => { t.flipY = false; t.colorSpace = SRGBColorSpace; t.anisotropy = 8; return t; })
      .catch((e) => { wraps.delete(type); throw e; }));
  }
  return Promise.all([modelPromise, wraps.get(type)]);
}

/** 유리: 안은 어둡게 비치고, 비친 하늘은 흐려지지 않고 그대로 (보통 반투명은 비친 것까지 흐려짐) */
function glassMaterial() {
  const m = new MeshPhysicalMaterial({ color: '#10191f', roughness: .05, metalness: 0, transparent: true, opacity: .56, side: DoubleSide, depthWrite: false, envMapIntensity: .8, specularIntensity: 1, ior: 1.6 });
  m.blending = CustomBlending; m.blendSrc = OneFactor; m.blendDst = OneMinusSrcAlphaFactor; m.blendSrcAlpha = OneFactor; m.blendDstAlpha = OneMinusSrcAlphaFactor;
  m.onBeforeCompile = (s) => {
    s.fragmentShader = s.fragmentShader.replace('#include <opaque_fragment>', `
      float shine = clamp(max(max(totalSpecular.r, totalSpecular.g), totalSpecular.b), 0., 1.);
      gl_FragColor = vec4(totalDiffuse * diffuseColor.a + totalSpecular, diffuseColor.a + (1. - diffuseColor.a) * shine * .7);`);
  };
  return m;
}

/** 전광판 글자: 번호는 크게, 가는 곳은 작게. 번호는 언제나 잘리지 않게 줄여서 맞춤 */
function drawLed(canvas, number, dest) {
  const g = canvas.getContext('2d'); const { width: W, height: H } = canvas;
  g.fillStyle = '#0b0c0e'; g.fillRect(0, 0, W, H);
  g.textBaseline = 'middle'; g.fillStyle = LED; g.shadowColor = 'rgba(255,170,30,.75)'; g.shadowBlur = H * .09;
  const num = (px) => { g.font = `900 ${px}px Consolas, "D2Coding", "Malgun Gothic", monospace`; return g.measureText(number).width; };
  const to = (px) => { g.font = `800 ${px}px "Malgun Gothic", "Apple SD Gothic Neo", sans-serif`; return dest ? g.measureText(dest).width : 0; };
  let a = H * .98; let b = H * .40; const gap = dest ? W * .035 : 0;
  while (num(a) + gap + to(b) > W * .95 && b > H * .26) b *= .94;
  while (num(a) + gap + to(b) > W * .95) a *= .96;
  const w1 = num(a); const x = (W - w1 - gap - to(b)) / 2;
  num(a); g.fillText(number, x, H * .54);
  if (dest) { to(b); g.fillText(dest, x + w1 + gap, H * .56); }
}

/** 등과 해 무늬 그림 (둥근 조각의 가운데 = 그림의 가운데) */
function disc(draw) {
  const c = document.createElement('canvas'); c.width = 256; c.height = 256;
  const g = c.getContext('2d'); g.translate(128, 128); draw(g);
  const t = new CanvasTexture(c); t.flipY = false; t.colorSpace = SRGBColorSpace; t.anisotropy = 4;
  return t;
}
const lampPic = (lit) => disc((g) => {
  g.fillStyle = '#0d0f12'; g.fillRect(-128, -128, 256, 256);
  const bowl = g.createRadialGradient(0, 0, 10, 0, 0, 118); bowl.addColorStop(0, '#f4f7fa'); bowl.addColorStop(.55, '#aeb8c0'); bowl.addColorStop(.9, '#69747d'); bowl.addColorStop(1, '#2a3036');
  g.fillStyle = bowl; g.beginPath(); g.arc(0, 0, 118, 0, 7); g.fill();
  for (let k = 0; k < 24; k += 1) { g.save(); g.rotate((k * Math.PI) / 12); g.fillStyle = k % 2 ? 'rgba(255,255,255,.16)' : 'rgba(20,28,36,.14)'; g.beginPath(); g.moveTo(0, 0); g.lineTo(112, -14); g.lineTo(112, 14); g.fill(); g.restore(); }
  if (lit) { const glow = g.createRadialGradient(0, 0, 4, 0, 0, 104); glow.addColorStop(0, '#ffffff'); glow.addColorStop(.38, '#fff7dc'); glow.addColorStop(.7, 'rgba(255,238,190,.55)'); glow.addColorStop(1, 'rgba(255,232,180,0)'); g.fillStyle = glow; g.beginPath(); g.arc(0, 0, 112, 0, 7); g.fill(); } else { g.fillStyle = '#56616a'; g.beginPath(); g.arc(0, 0, 26, 0, 7); g.fill(); g.fillStyle = '#e8eef2'; g.beginPath(); g.arc(-6, -6, 12, 0, 7); g.fill(); }
});
const sunPic = () => disc((g) => {
  g.fillStyle = '#ffffff'; g.fillRect(-128, -128, 256, 256); g.fillStyle = '#ffb81f';
  for (let k = 0; k < 12; k += 1) { g.save(); g.rotate((k * Math.PI) / 6); g.beginPath(); g.roundRect(62, -9, 40, 18, 9); g.fill(); g.restore(); }
  g.beginPath(); g.arc(0, 0, 50, 0, 7); g.fill();
});

/** 바닥 그늘: 차 밑은 진하고 가장자리는 부드럽게, 해가 오른쪽에 있어 왼쪽(문 쪽)으로 조금 길게 */
function shadeTexture() {
  const c = document.createElement('canvas'); c.width = 256; c.height = 640;
  const g = c.getContext('2d'); const px = 640 / 14; // 14m
  const slab = (blur, alpha, grow, dx) => { g.save(); g.filter = `blur(${blur}px)`; g.fillStyle = `rgba(18,22,32,${alpha})`; const w = (BUS.width + grow) * px; const h = (BUS.length + grow) * px; g.fillRect(128 - w / 2 + dx, 320 - h / 2, w, h); g.restore(); };
  slab(22, .36, .6, -14); slab(9, .55, .1, -4); slab(5, .7, -.35, 0);
  const t = new CanvasTexture(c); t.colorSpace = SRGBColorSpace;
  return t;
}

const PAINT = { roughness: .42, metalness: 0, clearcoat: .55, clearcoatRoughness: .1, envMapIntensity: .62 };
const LOOK = {
  black: { color: '#121519', roughness: .14, clearcoat: .7, clearcoatRoughness: .05 }, plastic: { color: '#363b42', roughness: .55 }, rubber: { color: '#1c1e21', roughness: .92 },
  steel: { color: '#c9ced3', roughness: .3, metalness: .8 }, dark: { color: '#0b0c0e', roughness: 1, envMapIntensity: .15 }, mirror: { color: '#dfe8ee', roughness: .04, metalness: 1 },
  marker: { color: '#ffa733', roughness: .3, emissive: '#ff9320', emissiveIntensity: .35 }, plate: { color: '#f3c22e', roughness: .5 },
  roofbox: { color: '#e9ecef', roughness: .5 }, liner: { color: '#b9bdb9', roughness: .9, envMapIntensity: .32 }, inside: { color: '#ffffff', roughness: .85, envMapIntensity: .5 },
};

/** 버스 한 대. set({number, dest, type, crowd}) → pose(순간) */
export function makeBus(gltf) {
  const root = new Group(); const tilt = new Group(); const axles = new Group(); root.add(tilt, axles); // axles = 바퀴: 몸이 숙여지고 앉아도 땅에 닿은 그대로
  const made = []; const own = (x) => { made.push(x); return x; };
  const parts = {}; const mats = {};
  const paint = own(new MeshPhysicalMaterial({ ...PAINT, color: '#ffffff', vertexColors: true }));
  const glass = own(glassMaterial());
  const ledCanvas = Object.assign(document.createElement('canvas'), { width: 1024, height: 161 });
  const sideCanvas = Object.assign(document.createElement('canvas'), { width: 512, height: 157 });
  const screen = (canvas) => { const t = own(new CanvasTexture(canvas)); t.flipY = false; t.colorSpace = SRGBColorSpace; t.anisotropy = 8; return own(new MeshBasicMaterial({ map: t, toneMapped: false })); };
  const lamp = (color, on) => own(new MeshStandardMaterial({ color: new Color(color).multiplyScalar(.45), roughness: .3, emissive: new Color(color), emissiveIntensity: on, toneMapped: false }));
  const pic = (map, more) => own(new MeshBasicMaterial({ map: own(map), toneMapped: false, ...more }));
  Object.assign(mats, { paint, glass, led: screen(ledCanvas), ledside: screen(sideCanvas), head: pic(lampPic(true)), lens: pic(lampPic(false)), badge: pic(sunPic()), drl: own(new MeshBasicMaterial({ color: '#f6fbff', toneMapped: false })), blink_r: lamp('#ff7a08', .05), blink_l: lamp('#ff7a08', .05), brake: lamp('#d9241c', .15) });
  for (const [k, v] of Object.entries(LOOK)) mats[k] = own(new (v.clearcoat ? MeshPhysicalMaterial : MeshStandardMaterial)({ ...v, vertexColors: true }));
  gltf.scene.children.forEach((src) => {
    const o = src.clone(true);
    o.traverse((m) => { if (m.isMesh) { m.material = mats[m.material.name] ?? mats.plastic; m.renderOrder = m.material === glass ? 2 : 1; m.frustumCulled = false; } });
    parts[o.name] = o; (o.name.startsWith('wheel') ? axles : tilt).add(o);
  });
  // 안에 꽉 찬 사람들 (만원 버스)
  const crowd = new Mesh(own(new PlaneGeometry(2.2, 1.5)), own(new MeshBasicMaterial({ transparent: true, visible: false, toneMapped: false })));
  crowd.position.set(0, 1.72, BUS.length / 2 - 1.02); crowd.renderOrder = 1; tilt.add(crowd);
  const shade = new Mesh(own(new PlaneGeometry(5.6, 14)), own(new MeshBasicMaterial({ map: own(shadeTexture()), transparent: true, depthWrite: false, toneMapped: false })));
  shade.rotation.x = -Math.PI / 2; shade.rotation.z = Math.PI; shade.position.y = .012; shade.renderOrder = 0; root.add(shade);

  const axle = BUS.length / 2 - BUS.front; // 모형의 가운데에서 앞바퀴까지
  for (const o of [tilt, axles, shade]) o.position.z = -axle; // 뿌리 = 앞바퀴가 닿은 땅
  const wheels = ['wheel_fr', 'wheel_fl', 'wheel_rr', 'wheel_rl'].map((n) => parts[n]).filter(Boolean);
  wheels.forEach((w) => { w.rotation.order = 'YXZ'; });
  const hinge = { door_fa: -1, door_fb: 1 }; // 앞문 두 짝이 안쪽으로 접힘
  let last = {};
  return {
    root,
    set({ number, dest = '', type, crowded = false, wrap }) {
      if (wrap && mats.paint.map !== wrap) { mats.paint.map = wrap; mats.paint.needsUpdate = true; }
      const key = `${number}|${dest}|${type}`;
      if (key !== last.key) { drawLed(ledCanvas, String(number), dest); drawLed(sideCanvas, String(number), ''); mats.led.map.needsUpdate = true; mats.ledside.map.needsUpdate = true; last.key = key; }
      if (crowded && !crowd.material.map) pictures.load(`${URL0}images/scenes/v4/bus-crowd.webp`, (t) => { t.colorSpace = SRGBColorSpace; crowd.material.map = own(t); crowd.material.needsUpdate = true; });
      crowd.material.visible = crowded;
    },
    /** m = road.js의 moment(), ms = 깜빡이·와이퍼용 시계 */
    pose(m, ms, { rain = false } = {}) {
      root.position.set(m.x, m.y, -m.z); root.rotation.set(m.lean, m.yaw, 0, 'YXZ');
      tilt.rotation.set(m.pitch, 0, m.roll); tilt.position.y = -Math.abs(m.roll) * .6;
      wheels.forEach((w, i) => { w.rotation.x = m.s / BUS.wheel; w.rotation.y = i < 2 ? m.steer : 0; });
      for (const [n, d] of Object.entries(hinge)) if (parts[n]) parts[n].rotation.y = d * m.door * 1.45;
      const on = (ms % 760) < 400;
      mats.blink_r.emissiveIntensity = m.right && on ? 1.05 : .04; mats.blink_l.emissiveIntensity = m.left && on ? 1.05 : .04;
      mats.brake.emissiveIntensity = m.brake ? 1 : .12;
      const wipe = rain ? (1 - Math.cos((ms / 1500) * Math.PI * 2)) / 2 : 0;
      if (parts.wiper_r) parts.wiper_r.rotation.z = -wipe * 1.15;
      if (parts.wiper_l) parts.wiper_l.rotation.z = -wipe * 1.15;
      return on;
    },
    dispose() { made.forEach((x) => x.dispose()); },
  };
}

/** 그림 속 담장: 보이지 않지만 그 뒤의 버스를 가림 (버스가 담장 뒤에서 나옴) */
export function makeWall({ z, px }) {
  const x0 = ((px - CAM.W / 2) * z) / CAM.f; const w = 90;
  const wall = new Mesh(new PlaneGeometry(w, 40), new MeshBasicMaterial({ colorWrite: false }));
  wall.position.set(x0 + w / 2, 12, -z); wall.renderOrder = -1;
  return wall;
}

/** 그림 위에 겹쳐 그리는 무대: 그림과 같은 원근, 그림과 같은 쪽의 햇빛 */
export const makeStage = (canvas, { rain = false } = {}) => makeAnyStage(canvas, { cam: CAM, rain });
