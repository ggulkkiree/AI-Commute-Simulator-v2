import { useEffect, useLayoutEffect, useMemo, useRef } from 'react';
import * as THREE from 'three';

const EMPTY = [];
const NONE = {};
const ORANGE = '#ef801b';
const FONT = "bold 48px 'Pretendard', 'Noto Sans KR', sans-serif";
const ROOF = {
  apartment: ['#e9dcc6', '#cdb894'], shop: ['#f6c3a0', '#e39c6e'],
  store: ['#a9e0c4', '#6fbf98'], pharmacy: ['#c4dcf3', '#8fb7e0'],
  public: ['#dcd8ef', '#b2abd6'], bank: ['#f3e2a2', '#d9bf5f'],
  park: ['#bfe3a6', '#93c977'],
};
const hiddenButton = {
  position: 'absolute', width: 1, height: 1, padding: 0, margin: -1,
  overflow: 'hidden', clipPath: 'inset(50%)', whiteSpace: 'nowrap', border: 0,
};
const anchorStyle = { position: 'absolute', pointerEvents: 'none', opacity: 0 };
const isH = (road) => road.w > road.h;

// 그룹별 자원을 한 번씩 정리한다.
function clearGroup(group) {
  const geometries = new Set(); const materials = new Set(); const textures = new Set();
  group.traverse((object) => {
    if (object.geometry) geometries.add(object.geometry);
    for (const material of [].concat(object.material ?? [])) {
      materials.add(material);
      for (const value of Object.values(material)) if (value?.isTexture) textures.add(value);
    }
  });
  textures.forEach((texture) => texture.dispose());
  materials.forEach((material) => material.dispose());
  geometries.forEach((geometry) => geometry.dispose());
  group.clear();
}

function mesh(parent, geometry, color, x, height, z, options = {}) {
  const object = new THREE.Mesh(geometry, new THREE.MeshStandardMaterial({
    color, roughness: 0.85, ...options,
  }));
  object.position.set(x, height, z);
  object.castShadow = true;
  object.receiveShadow = true;
  parent.add(object);
  return object;
}

function box(parent, x, z, width, depth, height, color, bottom = 0, options) {
  return mesh(parent, new THREE.BoxGeometry(width, height, depth), color,
    x, bottom + height / 2, z, options);
}

function line(parent, x0, z0, x1, z1, width, color, top = 1.5) {
  const length = Math.hypot(x1 - x0, z1 - z0);
  if (!length) return;
  const object = box(parent, (x0 + x1) / 2, (z0 + z1) / 2,
    length, width, 0.3, color, top - 0.3);
  object.rotation.y = -Math.atan2(z1 - z0, x1 - x0);
  object.castShadow = false;
  return object;
}

function disc(parent, radius, color, height = 4, inner = 0, overlay = false) {
  const object = mesh(parent, inner
    ? new THREE.RingGeometry(inner, radius, 48)
    : new THREE.CircleGeometry(radius, 40), color, 0, height, 0, {
    side: THREE.DoubleSide, depthTest: !overlay, depthWrite: !overlay,
  });
  object.rotation.x = -Math.PI / 2;
  object.castShadow = false;
  if (overlay) object.renderOrder = 4;
  return object;
}

function canvasTexture(canvas) {
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
}

// 큰 한글 간판은 카메라를 향하게 한다.
function sign(parent, lines, x, height, z, width, options = {}) {
  const { background = '#ffffff', color = '#27354a', border = '#44546b', big = false } = options;
  const canvas = document.createElement('canvas');
  const context = canvas.getContext('2d');
  context.font = FONT.replace('48px', '60px');
  canvas.width = Math.ceil(Math.max(lines.length > 1 ? (big ? 520 : 560) : 40,
    ...lines.map((text) => context.measureText(String(text ?? '')).width)) + 48);
  canvas.height = lines.length * 92;
  context.fillStyle = background;
  context.fillRect(0, 0, canvas.width, canvas.height);
  context.strokeStyle = border; context.lineWidth = 18;
  context.strokeRect(9, 9, canvas.width - 18, canvas.height - 18);
  context.textAlign = 'center'; context.textBaseline = 'middle';
  lines.forEach((text, index) => {
    context.font = FONT.replace('48px', index === 1 && !big ? '48px' : '60px');
    context.fillStyle = index === 1 ? border : color;
    context.fillText(String(text ?? ''), canvas.width / 2,
      canvas.height * (index + 0.5) / lines.length, canvas.width - 36);
  });
  const sprite = new THREE.Sprite(new THREE.SpriteMaterial({
    map: canvasTexture(canvas), depthTest: false, depthWrite: false, toneMapped: false,
  }));
  sprite.position.set(x, height, z);
  sprite.scale.set(width, width * canvas.height / canvas.width, 1);
  sprite.renderOrder = 8;
  parent.add(sprite);
  return sprite;
}

function tree(parent, x, z) {
  mesh(parent, new THREE.CylinderGeometry(5, 7, 30, 8), '#a87b51', x, 15, z);
  mesh(parent, new THREE.SphereGeometry(24, 10, 8), '#82be66', x, 43, z);
  mesh(parent, new THREE.SphereGeometry(18, 10, 8), '#a4d783', x - 10, 53, z - 3);
}

function openSpans(from, to, cuts) {
  const spans = []; let cursor = from;
  for (const [start, end] of cuts.sort((a, b) => a[0] - b[0])) {
    if (start > cursor) spans.push([cursor, Math.min(start, to)]);
    cursor = Math.max(cursor, end);
  }
  if (cursor < to) spans.push([cursor, to]);
  return spans;
}

function roadDetails(group, map) {
  const crossings = [];
  for (const h of map.roads.filter(isH)) for (const v of map.roads.filter((r) => !isH(r))) {
    if (Math.max(h.x, v.x) < Math.min(h.x + h.w, v.x + v.w)
      && Math.max(h.y, v.y) < Math.min(h.y + h.h, v.y + v.h)) crossings.push({ h, v });
  }
  // 인도는 차도 영역을 제외해 교차로를 덮지 않는다.
  for (const road of map.roads) {
    const horizontal = isH(road); const sw = road.sidewalk ?? 44;
    const rect = horizontal
      ? { x: road.x, y: road.y - sw, w: road.w, h: road.h + 2 * sw }
      : { x: road.x - sw, y: road.y, w: road.w + 2 * sw, h: road.h };
    const xs = [rect.x, rect.x + rect.w]; const zs = [rect.y, rect.y + rect.h];
    for (const r of map.roads) {
      xs.push(...[r.x, r.x + r.w].filter((x) => x > rect.x && x < rect.x + rect.w));
      zs.push(...[r.y, r.y + r.h].filter((z) => z > rect.y && z < rect.y + rect.h));
    }
    xs.sort((a, b) => a - b); zs.sort((a, b) => a - b);
    for (let i = 1; i < xs.length; i++) for (let j = 1; j < zs.length; j++) {
      const x = (xs[i - 1] + xs[i]) / 2; const z = (zs[j - 1] + zs[j]) / 2;
      if (xs[i] === xs[i - 1] || zs[j] === zs[j - 1]) continue;
      if (map.roads.some((r) => x > r.x && x < r.x + r.w && z > r.y && z < r.y + r.h)) continue;
      box(group, x, z, xs[i] - xs[i - 1], zs[j] - zs[j - 1], 3, '#eee8dc');
    }
  }
  map.roads.forEach((r) => box(group, r.x + r.w / 2, r.y + r.h / 2, r.w, r.h, 1, '#5d6571'));
  for (const r of map.roads) {
    const horizontal = isH(r); const sw = r.sidewalk ?? 44;
    const junctions = crossings.filter((c) => horizontal ? c.h === r : c.v === r);
    const cuts = junctions.map(({ h, v }) => horizontal
      ? [v.x - sw, v.x + v.w + sw] : [h.y - sw, h.y + h.h + sw]);
    const spans = openSpans(horizontal ? r.x : r.y, horizontal ? r.x + r.w : r.y + r.h, cuts);
    const center = horizontal ? r.y + r.h / 2 : r.x + r.w / 2;
    const stripe = (a, b, offset, width, color) => horizontal
      ? line(group, a, center + offset, b, center + offset, width, color)
      : line(group, center + offset, a, center + offset, b, width, color);
    for (const [a, b] of spans) {
      for (const offset of horizontal && r.lanes >= 4 ? [-3, 3] : [0]) stripe(a, b, offset, 2.5, '#ffd566');
      if (horizontal && r.lanes >= 4) for (const offset of [-r.h / 4, r.h / 4]) {
        for (let start = a; start < b; start += 36) stripe(start, Math.min(start + 20, b), offset, 2, '#fafafa');
      }
    }
    for (const { h, v } of junctions) {
      if (horizontal) {
        line(group, v.x - sw - 8, center + 4, v.x - sw - 8, r.y + r.h - 2, 5, '#ffffff');
        line(group, v.x + v.w + sw + 8, r.y + 2, v.x + v.w + sw + 8, center - 4, 5, '#ffffff');
      } else {
        line(group, r.x + 2, h.y - sw - 8, center - 4, h.y - sw - 8, 5, '#ffffff');
        line(group, center + 4, h.y + h.h + sw + 8, r.x + r.w - 2, h.y + h.h + sw + 8, 5, '#ffffff');
      }
    }
    const nameCuts = junctions.map(({ h, v }) => horizontal
      ? [v.x - 60, v.x + v.w + 60] : [h.y - 60, h.y + h.h + 60]);
    const names = openSpans(horizontal ? r.x : r.y, horizontal ? r.x + r.w : r.y + r.h, nameCuts);
    const middle = (horizontal ? map.size.w : map.size.h) / 2;
    const distance = ([a, b]) => Math.max(a - middle, middle - b, 0);
    const span = names.filter(([a, b]) => b - a > 120).sort((a, b) => distance(a) - distance(b))[0] ?? names[0];
    if (span) {
      const mid = (span[0] + span[1]) / 2;
      sign(group, [r.name], horizontal ? mid : center, 23, horizontal ? center : mid,
        r.name.length * 22 + 38, { background: '#2356c4', color: '#ffffff', border: '#ffffff' });
    }
  }
  const main = map.roads.find((r) => r.towardWest || r.towardEast) ?? map.roads.find(isH);
  if (main) {
    sign(group, [`← ${main.towardWest ?? '시청 방면'}`], main.x + 190, 14,
      main.y + main.h * 0.25, 230, { background: '#5d6571', color: '#ffffff', border: '#5d6571' });
    sign(group, [`${main.towardEast ?? '중앙시장 방면'} →`], main.x + main.w - 190, 14,
      main.y + main.h * 0.83, 250, { background: '#5d6571', color: '#ffffff', border: '#5d6571' });
  }
  return main;
}

function buildWorld(group, map, nodes, stops, blocked, stopStyle) {
  box(group, map.size.w / 2, map.size.h / 2, map.size.w * 4, map.size.h * 4, 3, '#cfe3b8', -3); // 땅은 지도 밖까지 넓게 (허공에 뜬 판처럼 안 보이게)
  const main = roadDetails(group, map);
  const signals = [];
  for (const edge of map.edges) {
    const a = nodes.get(edge.a); const b = nodes.get(edge.b);
    if (!a || !b) continue;
    const length = Math.hypot(b.x - a.x, b.y - a.y);
    if (!length) continue;
    const ux = (b.x - a.x) / length; const uz = (b.y - a.y) / length;
    if (edge.kind === 'alley') line(group, a.x, a.y, b.x, b.y, 30, '#e7dfcf', 3.4);
    if (edge.kind === 'crosswalk') {
      for (let d = 24; d < length - 20; d += 16) {
        const x = a.x + ux * d; const z = a.y + uz * d;
        line(group, x - uz * 20, z + ux * 20, x + uz * 20, z - ux * 20, 9, '#f7f7f2', 3.7);
      }
      if (edge.signalId) for (const [index, point] of [a, b].entries()) {
        const back = index === 0 ? -1 : 1;
        const pole = new THREE.Group();
        pole.position.set(point.x + ux * back * 14 + uz * 30, 3, point.y + uz * back * 14 - ux * 30);
        group.add(pole);
        mesh(pole, new THREE.CylinderGeometry(3, 4, 42, 8), '#657381', 0, 21, 0);
        // 머리도 기울여 두 전구가 위쪽 카메라에서 잘 보이게 한다.
        const head = new THREE.Group(); head.position.y = 49; head.rotation.x = -Math.PI * 50 / 180;
        pole.add(head);
        box(head, 0, 0, 21, 12, 38, '#263341', -19);
        const red = mesh(head, new THREE.SphereGeometry(6, 12, 8), '#542e30', 0, 9, 7);
        const green = mesh(head, new THREE.SphereGeometry(6, 12, 8), '#254536', 0, -9, 7);
        const glow = mesh(head, new THREE.RingGeometry(23, 27, 40), '#3ddc84', 0, 0, 9, {
          side: THREE.DoubleSide, transparent: true, opacity: 0.65, depthWrite: false, toneMapped: false,
        });
        glow.castShadow = false;
        signals.push({ edgeId: edge.id, signalId: edge.signalId, pole, red, green, glow });
      }
    }
    if (blocked.includes(edge.id)) {
      for (const fraction of [0.2, 0.8]) {
        const barrier = new THREE.Group();
        barrier.position.set(a.x + (b.x - a.x) * fraction, 3, a.y + (b.y - a.y) * fraction);
        barrier.rotation.y = -Math.atan2(uz, ux) + Math.PI / 2;
        group.add(barrier);
        for (const x of [-24, 24]) box(barrier, x, 0, 5, 12, 27, '#f18a27');
        for (let i = 0; i < 8; i++) box(barrier, -28 + i * 8, 0, 8, 7, 13,
          i % 2 ? '#ffffff' : '#f18a27', 17);
      }
      sign(group, ['공사 중'], (a.x + b.x) / 2, 65, (a.y + b.y) / 2, 130, { border: ORANGE });
    }
  }
  for (const b of map.buildings ?? EMPTY) {
    const [roof, wall] = ROOF[b.kind] ?? ROOF.shop;
    const height = b.kind === 'park' ? 3 : b.kind === 'apartment' ? 140 : b.kind === 'public' ? 90 : 60;
    box(group, b.x + b.w / 2, b.y + b.h / 2, b.w, b.h, height, wall);
    box(group, b.x + b.w / 2, b.y + b.h / 2, b.w + 3, b.h + 3, 4, roof, height);
    if (b.kind === 'park') [0.2, 0.5, 0.8].forEach((t) => tree(group, b.x + b.w * t, b.y + b.h * 0.38));
    else for (let x = b.x + 24; x < b.x + b.w - 12; x += 42) {
      box(group, x, b.y + b.h + 0.6, 18, 1, 18, '#eff8fa', height - 25);
    }
    sign(group, [b.name], b.x + b.w / 2, b.kind === 'park' ? 25 : height * 0.48,
      b.y + b.h + 5, Math.max(130, Math.min(b.w - 12, b.name.length * 27 + 28)));
  }
  for (const [x, z] of map.trees ?? EMPTY) tree(group, x, z);
  const home = nodes.get(map.places?.home);
  if (home) {
    const building = map.buildings?.find((b) => home.x >= b.x && home.x <= b.x + b.w
      && home.y >= b.y && home.y <= b.y + b.h);
    const x = home.x - 46; const z = building ? building.y + building.h + 28 : home.y;
    box(group, x, z, 38, 32, 27, '#ffce83', 3);
    const roof = mesh(group, new THREE.ConeGeometry(33, 22, 4), '#ed8733', x, 41, z);
    roof.rotation.y = Math.PI / 4;
    box(group, x, z + 16.5, 10, 1, 17, '#a46b43', 3);
  }
  for (const [stopId, nodeId] of Object.entries(map.places?.stops ?? NONE)) {
    const n = nodes.get(nodeId); if (!n) continue;
    const stop = stops.find((s) => s.id === stopId);
    const style = stopStyle[stopId] ?? NONE;
    const north = n.y < (main?.y ?? 480); const z = n.y + (north ? 14 : -14);
    box(group, n.x, z, 102, 28, 7, '#3c75e6', 52);
    for (const x of [n.x - 44, n.x + 44]) box(group, x, z, 5, 7, 49, '#4b7bd5', 3);
    box(group, n.x, z - 8, 90, 3, 26, '#accce9', 22);
    box(group, n.x, z, 78, 12, 5, '#3970c8', 18);
    mesh(group, new THREE.CylinderGeometry(3, 3, 76, 8), '#2356c4', n.x + 59, 41, n.y);
    sign(group, [stop?.name ?? stopId, stop?.toward ?? '버스 정류장'], n.x, 108,
      n.y + (north ? -30 : 35), style.big ? 260 : 230,
      { border: style.color ?? '#2356c4', big: style.big });
  }
  return signals;
}

function makeCharacter(parent) {
  const group = new THREE.Group(); parent.add(group);
  const halo = disc(group, 32, ORANGE, 4, 0, true);
  halo.material.transparent = true; halo.material.opacity = 0.24;
  disc(group, 34, ORANGE, 4.2, 30, true);
  const body = mesh(group, new THREE.CapsuleGeometry(12, 17, 4, 10), ORANGE, 0, 23, 0,
    { depthTest: false, depthWrite: false });
  body.renderOrder = 12;
  const head = new THREE.Sprite(new THREE.SpriteMaterial({ depthTest: false, depthWrite: false, toneMapped: false }));
  head.position.y = 49; head.scale.set(35, 35, 1); head.renderOrder = 13; group.add(head);
  sign(group, ['나'], 0, 83, 0, 36, { border: ORANGE }).renderOrder = 14;
  return { group, head };
}

// 얼굴은 원형 캔버스에 잘라 넣고 흰 테두리를 남긴다.
function faceTexture(image) {
  const canvas = document.createElement('canvas'); canvas.width = 256; canvas.height = 256;
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = '#ffffff'; ctx.beginPath(); ctx.arc(128, 128, 126, 0, Math.PI * 2); ctx.fill();
  ctx.save(); ctx.beginPath(); ctx.arc(128, 128, 112, 0, Math.PI * 2); ctx.clip();
  ctx.fillStyle = '#ffe0b5'; ctx.fillRect(0, 0, 256, 256);
  if (image) {
    const side = Math.min(image.naturalWidth, image.naturalHeight);
    ctx.drawImage(image, (image.naturalWidth - side) / 2, 0, side, side, 16, 16, 224, 224);
  } else {
    ctx.fillStyle = '#493829';
    for (const x of [92, 164]) { ctx.beginPath(); ctx.arc(x, 112, 9, 0, Math.PI * 2); ctx.fill(); }
    ctx.strokeStyle = '#b96943'; ctx.lineWidth = 8;
    ctx.beginPath(); ctx.arc(128, 147, 30, 0.1, Math.PI - 0.1); ctx.stroke();
  }
  ctx.restore();
  return canvasTexture(canvas);
}

function createRuntime(canvas, anchors, latest) {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  renderer.toneMapping = THREE.NeutralToneMapping; // ACES는 색이 바래 보임
  renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.setClearColor('#edf5e5');
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(38, 1, 1, 20000);
  const world = new THREE.Group(); const dynamic = new THREE.Group();
  const taps = new THREE.Group(); const trail = new THREE.Group(); const target = new THREE.Group();
  scene.add(world, dynamic); dynamic.add(taps, trail, target);
  scene.add(new THREE.HemisphereLight('#fffdf0', '#a7bba0', 2.3));
  const sun = new THREE.DirectionalLight('#fff3d8', 2.5);
  sun.castShadow = true; sun.shadow.mapSize.set(2048, 2048);
  sun.shadow.normalBias = 0.8; sun.shadow.bias = -0.00015; sun.shadow.radius = 4;
  scene.add(sun, sun.target);
  const me = makeCharacter(dynamic);
  const raycaster = new THREE.Raycaster(); const pointer = new THREE.Vector2();
  const ground = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
  const hit = new THREE.Vector3(); const projected = new THREE.Vector3();
  const runtime = {
    renderer, scene, camera, world, taps, trail, target, me, signals: [], nodes: new Map(),
    map: null, width: 0, height: 0, characterPlaced: false,
  };
  // 수직에서 35° 기울임: 먼 쪽이 너무 눌리지 않게 (위에서 본 지도 감각 유지)
  const direction = new THREE.Vector3(0, Math.cos(THREE.MathUtils.degToRad(35)), Math.sin(THREE.MathUtils.degToRad(35)));
  const up = new THREE.Vector3(0, direction.z, -direction.y);
  runtime.resize = () => {
    const rect = canvas.getBoundingClientRect();
    runtime.width = rect.width; runtime.height = rect.height;
    if (!rect.width || !rect.height || !runtime.map) return;
    renderer.setSize(rect.width, rect.height, false);
    camera.aspect = rect.width / rect.height;
    const { w, h } = runtime.map.size;
    const center = new THREE.Vector3(w / 2, 0, h / 2);
    // 여백과 건물 높이를 포함한 상자의 모든 꼭짓점으로 원근 카메라를 맞춘다.
    // 지도 바닥 네모만 화면에 꽉 차게 (건물 높이·바깥 땅은 넣지 않음 → 크게 보임)
    const bounds = new THREE.Box3(new THREE.Vector3(0, 0, 20), new THREE.Vector3(w, 0, h));
    const tanV = Math.tan(THREE.MathUtils.degToRad(camera.fov / 2)) * 0.98;
    const tanH = tanV * camera.aspect;
    let distance = 1;
    for (const x of [bounds.min.x, bounds.max.x]) for (const y of [bounds.min.y, bounds.max.y]) {
      for (const z of [bounds.min.z, bounds.max.z]) {
        const offset = new THREE.Vector3(x, y, z).sub(center);
        distance = Math.max(distance, offset.dot(direction)
          + Math.max(Math.abs(offset.x) / tanH, Math.abs(offset.dot(up)) / tanV));
      }
    }
    camera.position.copy(center).addScaledVector(direction, distance);
    camera.far = Math.max(20000, distance + w + h + 1000);
    camera.lookAt(center); camera.updateProjectionMatrix(); camera.updateMatrixWorld();
  };
  runtime.build = (map, nodes, stops, blocked, stopStyle) => {
    clearGroup(world); runtime.map = map; runtime.nodes = nodes;
    runtime.signals = buildWorld(world, map, nodes, stops, blocked, stopStyle);
    const span = Math.max(map.size.w, map.size.h);
    sun.position.set(map.size.w / 2 - span * 0.3, span * 0.85, map.size.h / 2 + span * 0.4);
    sun.target.position.set(map.size.w / 2, 0, map.size.h / 2);
    Object.assign(sun.shadow.camera, { left: -span * 0.75, right: span * 0.75, top: span * 0.75,
      bottom: -span * 0.75, near: 1, far: span * 3 });
    sun.shadow.camera.updateProjectionMatrix();
    runtime.characterPlaced = false;
    runtime.resize();
  };
  runtime.toMap = (clientX, clientY) => {
    const rect = canvas.getBoundingClientRect();
    if (!runtime.map || !rect.width || !rect.height || !Number.isFinite(clientX) || !Number.isFinite(clientY)
      || clientX < rect.left || clientX > rect.right || clientY < rect.top || clientY > rect.bottom) return null;
    pointer.set((clientX - rect.left) / rect.width * 2 - 1, -(clientY - rect.top) / rect.height * 2 + 1);
    raycaster.setFromCamera(pointer, camera);
    if (!raycaster.ray.intersectPlane(ground, hit)) return null;
    return { x: hit.x, y: hit.z };
  };
  const onPointerDown = (event) => {
    if (!event.isPrimary || event.button !== 0) return;
    const point = runtime.toMap(event.clientX, event.clientY); if (!point) return;
    let nearest = null; let distance = 46;
    for (const id of latest.current.tapNodes) {
      const node = runtime.nodes.get(id); if (!node) continue;
      const d = Math.hypot(node.x - point.x, node.y - point.y);
      if (d <= distance) { distance = d; nearest = id; }
    }
    if (nearest !== null) latest.current.onTapNode?.(nearest);
  };
  canvas.addEventListener('pointerdown', onPointerDown);
  const observer = new ResizeObserver(runtime.resize); observer.observe(canvas);
  // DOM 앵커도 같은 카메라로 투영한다. 매 프레임 React 렌더는 필요 없다.
  function placeAnchor(element, points, square = false) {
    if (!element) return;
    if (!points.length || !runtime.width || !runtime.height) { element.style.display = 'none'; return; }
    let left = Infinity; let right = -Infinity; let top = Infinity; let bottom = -Infinity;
    for (const [x, y, z] of points) {
      projected.set(x, y, z).project(camera);
      const px = (projected.x + 1) * runtime.width / 2; const py = (1 - projected.y) * runtime.height / 2;
      left = Math.min(left, px); right = Math.max(right, px); top = Math.min(top, py); bottom = Math.max(bottom, py);
    }
    let width = right - left + 8; let height = bottom - top + 8;
    if (square) {
      const size = Math.max(width, height); left -= (size - width) / 2; top -= (size - height) / 2;
      width = size; height = size;
    }
    Object.assign(element.style, { display: 'block', left: `${left - 4}px`, top: `${top - 4}px`, width: `${width}px`, height: `${height}px` });
  }
  function groundBounds(x, z, radius, height = 4) {
    return [[x - radius, height, z - radius], [x + radius, height, z - radius],
      [x - radius, height, z + radius], [x + radius, height, z + radius]];
  }
  let frame; let previous = performance.now(); const started = previous;
  function animate(now) {
    frame = requestAnimationFrame(animate);
    const dt = Math.min((now - previous) / 1000, 0.1); previous = now;
    const time = (now - started) / 1000; const props = latest.current;
    me.group.visible = !!props.character;
    if (props.character) {
      const goal = new THREE.Vector3(props.character.x, 0, props.character.y);
      if (!runtime.characterPlaced) { me.group.position.copy(goal); runtime.characterPlaced = true; }
      else me.group.position.lerp(goal, 1 - Math.exp(-14 * dt));
    } else runtime.characterPlaced = false;
    for (const signal of runtime.signals) {
      const phase = props.signalState[signal.signalId]?.phase ?? 'red';
      const red = phase === 'red'; const green = phase === 'green' || (phase === 'flash' && Math.floor(time * 3) % 2 === 0);
      for (const [lamp, lit, color, dim] of [[signal.red, red, '#ff4d4d', '#542e30'], [signal.green, green, '#3ddc84', '#254536']]) {
        lamp.material.color.set(lit ? color : dim);
        lamp.material.emissive.set(lit ? color : '#000000'); lamp.material.emissiveIntensity = lit ? 1.8 : 0;
      }
      const near = props.nearCrosswalks.includes(signal.edgeId);
      signal.pole.scale.setScalar(near ? 1.8 : 1); signal.glow.visible = near;
      signal.glow.material.color.set(red ? '#ff4d4d' : '#3ddc84');
      signal.glow.material.opacity = 0.45 + Math.sin(time * 4) * 0.15;
    }
    target.rotation.y = time * 0.3; target.scale.setScalar(1 + Math.sin(time * 2.5) * 0.06);
    for (const object of taps.children) object.position.y = Math.sin(time * 2.7 + object.position.x) * 1.5;
    scene.updateMatrixWorld();
    const pos = me.group.position;
    placeAnchor(anchors.me.current, props.character ? [
      ...groundBounds(pos.x, pos.z, 35), [pos.x - 25, 95, pos.z], [pos.x + 25, 95, pos.z],
    ] : [], true);
    const targetNode = runtime.nodes.get(props.targetNodeId);
    placeAnchor(anchors.target.current, targetNode ? groundBounds(targetNode.x, targetNode.y, 43) : []);
    placeAnchor(anchors.taps.current, props.tapNodes.flatMap((id) => {
      const node = runtime.nodes.get(id); return node ? groundBounds(node.x, node.y, 24, 8) : [];
    }));
    if (runtime.width && runtime.height) renderer.render(scene, camera);
  }
  frame = requestAnimationFrame(animate);
  runtime.dispose = () => {
    cancelAnimationFrame(frame); observer.disconnect(); canvas.removeEventListener('pointerdown', onPointerDown);
    clearGroup(scene); sun.shadow.dispose(); renderer.dispose(); // forceContextLoss 금지: 개발 모드(StrictMode)에서 같은 canvas로 다시 붙을 때 컨텍스트가 죽어 빈 화면이 됨
  };
  return runtime;
}

export default function MapView3D({
  map, stops = EMPTY, signalState = NONE, character = null, characterImg,
  targetNodeId = null, footsteps = EMPTY, tapNodes = EMPTY, onTapNode,
  blocked = EMPTY, stopStyle = NONE, nearCrosswalks = EMPTY, apiRef,
}) {
  const canvasRef = useRef(null); const runtimeRef = useRef(null); const latest = useRef(null);
  const meAnchor = useRef(null); const targetAnchor = useRef(null); const tapsAnchor = useRef(null);
  const nodes = useMemo(() => new Map(map.nodes.map((node) => [node.id, node])), [map]);
  // 호출자가 매번 새 배열을 넘겨도 내용이 같으면 정적 지형을 유지한다.
  const staticKey = JSON.stringify([stops, blocked, stopStyle]);
  const tapsKey = JSON.stringify(tapNodes); const trailKey = JSON.stringify(footsteps);
  useLayoutEffect(() => {
    latest.current = { stops, blocked, stopStyle, signalState, character, targetNodeId, tapNodes, onTapNode, nearCrosswalks, footsteps };
  });
  useEffect(() => {
    const runtime = createRuntime(canvasRef.current, { me: meAnchor, target: targetAnchor, taps: tapsAnchor }, latest);
    runtimeRef.current = runtime;
    return () => { runtimeRef.current = null; runtime.dispose(); };
  }, []);
  useEffect(() => {
    const props = latest.current;
    runtimeRef.current.build(map, nodes, props.stops, props.blocked, props.stopStyle);
  }, [map, nodes, staticKey]);
  useEffect(() => {
    const api = { toMap: (...args) => runtimeRef.current?.toMap(...args) ?? null };
    if (apiRef) apiRef.current = api;
    return () => { if (apiRef?.current === api) apiRef.current = null; };
  }, [apiRef]);
  useEffect(() => {
    const runtime = runtimeRef.current; const material = runtime.me.head.material;
    let cancelled = false; let image;
    const replace = (texture) => { material.map?.dispose(); material.map = texture; material.needsUpdate = true; };
    replace(faceTexture());
    if (characterImg) {
      image = new Image(); image.crossOrigin = 'anonymous';
      image.onload = () => { if (!cancelled) replace(faceTexture(image)); };
      image.src = characterImg;
    }
    return () => { cancelled = true; if (image) image.onload = null; };
  }, [characterImg]);
  useEffect(() => {
    const group = runtimeRef.current.target; clearGroup(group);
    const node = nodes.get(targetNodeId); group.visible = !!node;
    if (!node) return;
    group.position.set(node.x, 4.5, node.y);
    for (let i = 0; i < 16; i++) {
      const segment = mesh(group, new THREE.RingGeometry(35, 41, 5, 1, i * Math.PI / 8, Math.PI / 12),
        ORANGE, 0, 0, 0, { side: THREE.DoubleSide, depthTest: false, depthWrite: false });
      segment.rotation.x = -Math.PI / 2; segment.castShadow = false; segment.renderOrder = 3;
    }
    sign(group, ['↓'], 0, 176, 0, 48, { color: ORANGE, border: '#ffffff' }).renderOrder = 10;
  }, [nodes, targetNodeId]);
  useEffect(() => {
    const group = runtimeRef.current.taps; clearGroup(group);
    for (const id of latest.current.tapNodes) {
      const node = nodes.get(id); if (!node) continue;
      const tap = new THREE.Group(); tap.position.set(node.x, 0, node.y); group.add(tap);
      disc(tap, 22, ORANGE, 5, 0, true); disc(tap, 19, '#ffffff', 5.3, 0, true);
    }
  }, [nodes, tapsKey]);
  useEffect(() => {
    const group = runtimeRef.current.trail; clearGroup(group);
    const path = latest.current.footsteps;
    let carry = 0;
    for (let i = 1; i < path.length; i++) {
      const a = nodes.get(path[i - 1]); const b = nodes.get(path[i]);
      if (!a || !b) { carry = 0; continue; }
      const length = Math.hypot(b.x - a.x, b.y - a.y); if (!length) continue;
      let d = carry;
      for (; d < length; d += 24) {
        const dot = disc(group, 4, ORANGE, 4, 0, true);
        dot.position.x = a.x + (b.x - a.x) * d / length;
        dot.position.z = a.y + (b.y - a.y) * d / length;
      }
      carry = d - length;
    }
  }, [nodes, trailKey]);
  return (
    <div className="map-view3d" style={{ position: 'relative', width: '100%', height: '100%' }}
      role="img" aria-label={`${map.name} 3D 지도`}>
      <canvas ref={canvasRef} aria-hidden="true" style={{ display: 'block', width: '100%', height: '100%', touchAction: 'none' }} />
      <div ref={meAnchor} data-spot="walk-me" style={anchorStyle} />
      {targetNodeId && <div ref={targetAnchor} data-spot="walk-target" style={anchorStyle} />}
      {tapNodes.length > 0 && <div ref={tapsAnchor} data-spot="walk-taps" style={anchorStyle} />}
      {tapNodes.map((id) => (
        <button key={id} type="button" style={hiddenButton}
          aria-label={`${nodes.get(id)?.label ?? '이 지점'}까지 걷기`} onClick={() => onTapNode?.(id)} />
      ))}
    </div>
  );
}
