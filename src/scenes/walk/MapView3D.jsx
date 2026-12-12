import { useEffect, useLayoutEffect, useMemo, useRef } from 'react';
import * as THREE from 'three';
import {
  groundPose, turnToward, easeInOutCubic, nearFade, segmentHitsRect, clampBillboardWidth, approach,
} from './groundCamera.js';

const EMPTY = [];
const NONE = {};
const ORANGE = '#ef801b';
const FONT = "bold 48px 'Pretendard', 'Noto Sans KR', sans-serif";
const ROOF = {
  apartment: ['#e9dcc6', '#cdb894'], shop: ['#f6c3a0', '#e39c6e'],
  store: ['#a9e0c4', '#6fbf98'], pharmacy: ['#c4dcf3', '#8fb7e0'],
  public: ['#e2dfd5', '#d7d4cb'], bank: ['#f3e2a2', '#d9bf5f'],
  park: ['#bfe3a6', '#93c977'],
};
const hiddenButton = {
  position: 'absolute', width: 1, height: 1, padding: 0, margin: -1,
  overflow: 'hidden', clipPath: 'inset(50%)', whiteSpace: 'nowrap', border: 0,
};
const anchorStyle = { position: 'absolute', pointerEvents: 'none', opacity: 0 };
const isH = (road) => road.w > road.h;
const SIGN_STYLE = {
  apartment: { color: '#515d70', face: '#f5f1e8', icon: 'apartment' },
  shop: { color: '#775243', face: '#fff4e8', icon: 'bag', short: '상점' },
  store: { color: '#166961', face: '#edf9f4', icon: 'bag', short: '가게' },
  pharmacy: { color: '#20623e', face: '#f0faed', icon: 'pharmacy', short: '약국' },
  bank: { color: '#293955', face: '#f2f4fa', icon: 'bank', short: '은행' },
  post: { color: '#a84025', face: '#fff2e8', icon: 'post', short: '우체국' },
  cafe: { color: '#684632', face: '#fff4e6', icon: 'cafe', short: '카페' },
  bakery: { color: '#795428', face: '#fff6df', icon: 'bread', short: '빵집' },
  snack: { color: '#98400c', face: '#fff4df', icon: 'snack', short: '분식' },
  flower: { color: '#923b63', face: '#fff0f5', icon: 'flower', short: '꽃집' },
  stationery: { color: '#285b87', face: '#eef7ff', icon: 'pencil', short: '문구' },
  school: { color: '#4e6476', face: '#f4f2e8', icon: 'school' },
  library: { color: '#4e6476', face: '#f4f2e8', icon: 'book', short: '서점' },
  public: { color: '#4e6476', face: '#f4f2e8', icon: 'public' },
  park: { color: '#42632c', face: '#f3f8e8', icon: 'park' },
};

function buildingStyle(b) {
  const identity = `${b.id} ${b.name}`;
  const type = /post|우체국/.test(identity) ? 'post'
    : /cafe|카페/.test(identity) ? 'cafe'
      : /bakery|베이커리|빵집/.test(identity) ? 'bakery'
        : /snack|분식/.test(identity) ? 'snack'
          : /flower|꽃집/.test(identity) ? 'flower'
            : /stationery|문구/.test(identity) ? 'stationery'
              : /school|학교/.test(identity) ? 'school'
                : /library|bookshop|도서관|서점/.test(identity) ? 'library' : b.kind;
  return SIGN_STYLE[type] ?? SIGN_STYLE.shop;
}

// Canvas pictograms stay recognizable without emoji fonts or brand marks.
function signIcon(ctx, icon, x, y, size, color) {
  ctx.save(); ctx.translate(x, y); ctx.scale(size / 128, size / 128);
  ctx.fillStyle = color; ctx.beginPath(); ctx.arc(64, 64, 62, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = '#ffffff'; ctx.fillStyle = '#ffffff'; ctx.lineWidth = 7;
  ctx.lineCap = 'round'; ctx.lineJoin = 'round';
  const path = (points, close = false) => {
    ctx.beginPath(); points.forEach(([px, py], i) => i ? ctx.lineTo(px, py) : ctx.moveTo(px, py));
    if (close) ctx.closePath(); ctx.stroke();
  };
  switch (icon) {
    case 'pharmacy':
      ctx.fillRect(48, 23, 32, 82); ctx.fillRect(23, 48, 82, 32);
      ctx.fillStyle = color; ctx.font = FONT.replace('48px', '29px');
      ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText('약', 64, 65);
      break;
    case 'bank':
      ctx.beginPath(); ctx.arc(64, 64, 42, 0, Math.PI * 2); ctx.stroke();
      ctx.font = FONT.replace('48px', '62px'); ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.fillText('₩', 64, 67); break;
    case 'post':
      ctx.strokeRect(23, 37, 82, 56); path([[24, 38], [64, 68], [104, 38]]); break;
    case 'cafe':
      path([[30, 48], [34, 88], [83, 88], [88, 48]], true);
      path([[90, 53], [103, 53], [105, 70], [87, 75]]);
      path([[25, 100], [98, 100]]); path([[46, 33], [44, 23]]); path([[69, 33], [67, 23]]); break;
    case 'bread':
      ctx.beginPath(); ctx.roundRect(23, 37, 82, 56, 22); ctx.stroke();
      for (const px of [43, 64, 85]) path([[px - 4, 48], [px + 2, 63]]);
      break;
    case 'snack':
      ctx.beginPath(); ctx.arc(64, 65, 39, 0, Math.PI); ctx.closePath(); ctx.stroke();
      path([[79, 26], [44, 57]]); path([[98, 29], [56, 57]]); break;
    case 'flower':
      path([[64, 65], [64, 106]]); path([[64, 91], [85, 78]]);
      for (let i = 0; i < 5; i++) {
        const a = i * Math.PI * 2 / 5;
        ctx.beginPath(); ctx.arc(64 + Math.sin(a) * 21, 50 + Math.cos(a) * 21, 14, 0, Math.PI * 2); ctx.fill();
      }
      ctx.fillStyle = color; ctx.beginPath(); ctx.arc(64, 50, 9, 0, Math.PI * 2); ctx.fill(); break;
    case 'pencil':
      path([[31, 97], [39, 72], [86, 25], [103, 42], [56, 89], [31, 97]], true);
      path([[76, 35], [93, 52]]); break;
    case 'book':
      path([[64, 38], [26, 28], [26, 91], [64, 101], [102, 91], [102, 28], [64, 38], [64, 101]]);
      path([[37, 49], [52, 53]]); path([[76, 53], [91, 49]]); break;
    case 'apartment':
    case 'school':
    case 'public':
      if (icon === 'school') path([[22, 45], [64, 23], [106, 45]]);
      ctx.strokeRect(30, icon === 'school' ? 48 : 25, 68, icon === 'school' ? 54 : 77);
      for (const px of [46, 78]) for (const py of [55, 76]) ctx.fillRect(px - 5, py - 5, 10, 10);
      ctx.fillRect(57, 89, 14, 16); break;
    case 'park':
      path([[64, 76], [64, 105]]);
      ctx.beginPath(); ctx.arc(64, 49, 32, 0, Math.PI * 2); ctx.fill();
      path([[37, 105], [91, 105]]); break;
    default:
      path([[30, 47], [98, 47], [105, 101], [23, 101]], true);
      ctx.beginPath(); ctx.arc(64, 46, 20, Math.PI, Math.PI * 2); ctx.stroke();
  }
  ctx.restore();
}

function buildingSignTexture(name, style, anisotropy, vertical = false) {
  const canvas = document.createElement('canvas'); const ctx = canvas.getContext('2d');
  const letters = Array.from(name);
  ctx.font = FONT.replace('bold 48px', '900 160px');
  canvas.width = vertical ? 512 : THREE.MathUtils.ceilPowerOfTwo(Math.max(1024, ctx.measureText(name).width + 400));
  canvas.height = vertical ? THREE.MathUtils.ceilPowerOfTwo(350 + letters.length * 176) : 512;
  ctx.fillStyle = style.face; ctx.strokeStyle = style.color; ctx.lineWidth = 20;
  ctx.beginPath(); ctx.roundRect(12, 12, canvas.width - 24, canvas.height - 24, vertical ? 40 : 76);
  ctx.fill(); ctx.stroke();
  signIcon(ctx, style.icon, vertical ? 136 : 54, vertical ? 45 : 136, 240, style.color);
  ctx.font = FONT.replace('bold 48px', '900 160px'); ctx.textBaseline = 'middle';
  ctx.fillStyle = style.color; ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 8;
  ctx.shadowColor = '#26303c66'; ctx.shadowOffsetX = 3; ctx.shadowOffsetY = 7; ctx.shadowBlur = 3;
  const text = (value, x, y) => { ctx.strokeText(value, x, y); ctx.fillText(value, x, y); };
  if (vertical) {
    ctx.textAlign = 'center';
    letters.forEach((letter, i) => text(letter, 256, 380 + i * 176));
  } else {
    // Fill the available face with large type without stretching Korean glyphs.
    const fontSize = Math.min(340, Math.floor((canvas.width - 400) / ctx.measureText(name).width * 160));
    ctx.font = FONT.replace('bold 48px', `900 ${Math.max(160, fontSize)}px`);
    ctx.textAlign = 'center'; text(name, (canvas.width + 300) / 2, 265);
  }
  const texture = canvasTexture(canvas); texture.anisotropy = anisotropy;
  return texture;
}

// Local +Z is the entrance wall. Choose the nearest outward road, south on ties/no roads.
function buildingFront(b, roads) {
  const cx = b.x + b.w / 2; const cz = b.y + b.h / 2;
  const sides = [
    { x: cx, z: b.y + b.h, width: b.w, angle: 0, nx: 0, nz: 1 },
    { x: cx, z: b.y, width: b.w, angle: Math.PI, nx: 0, nz: -1 },
    { x: b.x + b.w, z: cz, width: b.h, angle: Math.PI / 2, nx: 1, nz: 0 },
    { x: b.x, z: cz, width: b.h, angle: -Math.PI / 2, nx: -1, nz: 0 },
  ];
  let front = sides[0]; let nearest = Infinity;
  for (const side of sides) for (const road of roads ?? EMPTY) {
    const dx = THREE.MathUtils.clamp(side.x, road.x, road.x + road.w) - side.x;
    const dz = THREE.MathUtils.clamp(side.z, road.y, road.y + road.h) - side.z;
    const distance = Math.hypot(dx, dz);
    if (dx * side.nx + dz * side.nz > 0 && distance < nearest) { front = side; nearest = distance; }
  }
  return front;
}

function buildingDetails(group, b, height, map, details, anisotropy) {
  const style = buildingStyle(b); const front = buildingFront(b, map.roads);
  const facade = new THREE.Group(); facade.position.set(front.x, 0, front.z); facade.rotation.y = front.angle;
  group.add(facade);
  const material = (color) => {
    if (!details.materials.has(color)) details.materials.set(color, new THREE.MeshStandardMaterial({ color, roughness: 0.8 }));
    return details.materials.get(color);
  };
  const block = (parent, x, y, z, w, h, d, color) => {
    const object = new THREE.Mesh(details.cube, material(color));
    object.position.set(x, y, z); object.scale.set(w, h, d);
    object.castShadow = true; object.receiveShadow = true; parent.add(object); return object;
  };
  const panel = (parent, texture, x, y, z, w, h, angle = 0) => {
    const object = new THREE.Mesh(details.plane, new THREE.MeshBasicMaterial({
      map: texture, transparent: true, toneMapped: false,
    }));
    object.position.set(x, y, z); object.scale.set(w, h, 1); object.rotation.y = angle;
    parent.add(object); return object;
  };
  const texture = buildingSignTexture(b.name, style, anisotropy);
  const signWidth = front.width * 0.9;
  const signHeight = Math.min(26, signWidth * texture.image.height / texture.image.width);
  const park = b.kind === 'park'; const apartment = b.kind === 'apartment'; const civic = b.kind === 'public';
  if (park) {
    for (const x of [-signWidth / 2 + 9, signWidth / 2 - 9]) block(facade, x, 24, 2, 7, 48, 7, '#6b6045');
    block(facade, 0, 45, 2, signWidth, 28, 6, style.color);
    panel(facade, texture, 0, 45, 5.1, signWidth - 4, 25);
  } else {
    // All repeated windows use one draw call per building, including the visible side wall.
    const rows = apartment ? 4 : civic ? 2 : 0;
    if (rows) {
      const columns = Math.max(1, Math.floor((b.w - 24) / 36));
      const sideColumns = Math.max(1, Math.floor((b.h - 20) / 36));
      const windows = new THREE.InstancedMesh(details.cube, details.glass, rows * (columns + sideColumns));
      const transform = new THREE.Object3D(); let index = 0;
      const east = b.x + b.w / 2 < map.size.w / 2;
      for (let row = 0; row < rows; row++) {
        const y = (apartment ? 24 : 48) + row * (apartment ? 28 : 25);
        for (let col = 0; col < columns; col++) {
          transform.position.set(b.x + (col + 0.5) * b.w / columns, y, b.y + b.h + 0.8);
          transform.scale.set(17, 17, 1.5); transform.updateMatrix(); windows.setMatrixAt(index++, transform.matrix);
        }
        for (let col = 0; col < sideColumns; col++) {
          transform.position.set(east ? b.x + b.w + 0.8 : b.x - 0.8, y, b.y + (col + 0.5) * b.h / sideColumns);
          transform.scale.set(1.5, 17, 17); transform.updateMatrix(); windows.setMatrixAt(index++, transform.matrix);
        }
      }
      group.add(windows);
    }
    if (apartment) {
      const east = b.x + b.w / 2 < map.size.w / 2;
      const side = new THREE.Group(); side.position.set(east ? b.x + b.w : b.x, 0, b.y + b.h * 0.68);
      side.rotation.y = east ? Math.PI / 2 : -Math.PI / 2; group.add(side);
      const vertical = buildingSignTexture(b.name, style, anisotropy, true);
      block(side, 0, height * 0.61, 2, 27, height * 0.73, 4, style.color);
      panel(side, vertical, 0, height * 0.61, 4.1, 25, height * 0.71);
    } else {
      // Entrance glass sits in a metal surround; opaque mullions keep the door clear.
      const openingWidth = front.width * (civic ? 0.36 : 0.82);
      const entranceX = civic ? front.width * 0.22 : 0;
      block(facade, entranceX, 18, 1, openingWidth + 5, 34, 3, '#52616a');
      const glass = new THREE.InstancedMesh(details.cube, details.glass, 3);
      const transform = new THREE.Object3D();
      for (let i = 0; i < 3; i++) {
        transform.position.set(entranceX + (i - 1) * openingWidth / 3, 18, 3);
        transform.scale.set(openingWidth / 3 - 3, 30, 1.5); transform.updateMatrix(); glass.setMatrixAt(i, transform.matrix);
      }
      facade.add(glass);
      block(facade, entranceX + openingWidth / 6 - 4, 17, 4.5, 2, 10, 2, '#e1e7e7');
      if (civic) {
        const plaqueWidth = Math.min(signWidth * 0.5, front.width * 0.42);
        block(facade, -front.width * 0.27, 23, 3, plaqueWidth, 19, 6, '#ada895');
        panel(facade, texture, -front.width * 0.27, 23, 6.1, plaqueWidth - 2, 17);
      }
      // The post office gets both its public entrance plaque and a street fascia.
      if (!civic || style.icon === 'post') {
        block(facade, 0, 46, 3, signWidth, signHeight + 3, 6, style.color);
        panel(facade, texture, 0, 46, 6.1, signWidth - 3, signHeight);
        block(facade, 0, 32, 6, signWidth, 4, 13, style.color);
        // A corner bracket supports a vertical blade, with correctly oriented faces on both sides.
        const corner = -front.width * 0.43;
        block(facade, corner, 47, 12, 3, 4, 24, '#53616a');
        block(facade, corner, 35, 22, 5, 40, 23, style.color);
        const key = style.short ?? b.name;
        if (!details.blades.has(key)) details.blades.set(key, buildingSignTexture(key, style, anisotropy, true));
        for (const direction of [-1, 1]) panel(facade, details.blades.get(key), corner + direction * 2.6,
          35, 22, 21, 38, direction * Math.PI / 2);
      }
    }
  }
  // Wall signs are foreshortened at the fixed overhead camera: retain every full map name.
  const label = new THREE.Sprite(new THREE.SpriteMaterial({
    map: texture, transparent: true, depthTest: false, depthWrite: false, toneMapped: false,
  }));
  const width = Math.max(140, Array.from(b.name).length * 27 + 65);
  label.name = b.name;
  label.scale.set(width, width * texture.image.height / texture.image.width, 1);
  label.position.set(b.x + b.w / 2, park ? 66 : height * 0.55 + 30, b.y + b.h + 9);
  label.renderOrder = 8; group.add(label);
  // 땅에서 보기: 간판 높이(1층 간판 바로 위)로 내리고 작게, 건물 뒤에 가려지게 (applyView)
  details.labels.push({ sprite: label, overY: label.position.y, groundY: park ? 60 : Math.min(height, 60) + 34 });
}

// 그룹별 자원을 한 번씩 정리한다.
function clearGroup(group) {
  const geometries = new Set(); const materials = new Set(); const textures = new Set();
  group.traverse((object) => {
    if (object.isInstancedMesh) object.dispose();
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

function buildWorld(group, map, nodes, stops, blocked, stopStyle, anisotropy) {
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
        signals.push({ edgeId: edge.id, signalId: edge.signalId, pole, head, red, green, glow });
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
  const details = {
    cube: new THREE.BoxGeometry(1, 1, 1), plane: new THREE.PlaneGeometry(1, 1),
    glass: new THREE.MeshStandardMaterial({ color: '#385969', roughness: 0.24, metalness: 0.2, transparent: true, opacity: 0.86 }),
    materials: new Map(), blades: new Map(), labels: [],
  };
  const buildings = [];
  const shared = () => new Set([details.glass, ...details.materials.values()]);
  for (const b of map.buildings ?? EMPTY) {
    const [roof, wall] = ROOF[b.kind] ?? ROOF.shop;
    const height = b.kind === 'park' ? 3 : b.kind === 'apartment' ? 140 : b.kind === 'public' ? 90 : 60;
    // 건물마다 묶음: 땅에서 보기에서 카메라와 캐릭터 사이를 가리면 이 건물만 흐리게
    const bg = new THREE.Group(); group.add(bg);
    box(bg, b.x + b.w / 2, b.y + b.h / 2, b.w, b.h, height, wall);
    box(bg, b.x + b.w / 2, b.y + b.h / 2, b.w + 3, b.h + 3, 4, roof, height);
    if (b.kind === 'park') [0.2, 0.5, 0.8].forEach((t) => tree(bg, b.x + b.w * t, b.y + b.h * 0.38));
    buildingDetails(bg, b, height, map, details, anisotropy);
    // 함께 쓰는 재질은 이 건물용 사본으로 (한 건물만 흐리게 할 수 있게)
    const common = shared(); const copies = new Map(); const materials = [];
    bg.traverse((object) => {
      if (!object.isMesh) return;
      if (common.has(object.material)) {
        if (!copies.has(object.material)) copies.set(object.material, object.material.clone());
        object.material = copies.get(object.material);
      }
      materials.push(object.material);
    });
    buildings.push({ rect: b, fade: makeFade([...new Set(materials)]) });
  }
  // Shared resources are disposed by clearGroup when attached; release any unused ones now.
  const usedGeometries = new Set(); const usedMaterials = new Set();
  group.traverse((object) => { usedGeometries.add(object.geometry); usedMaterials.add(object.material); });
  for (const geometry of [details.cube, details.plane]) if (!usedGeometries.has(geometry)) geometry.dispose();
  for (const material of shared()) if (!usedMaterials.has(material)) material.dispose();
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
  return { signals, labels: details.labels, buildings };
}

// 투명도 바꾸기 묶음: 처음 투명도·투명 여부를 기억했다가 1이 되면 원래대로 (불투명 그리기 순서 유지)
function makeFade(materials) {
  for (const m of materials) m.userData.fadeBase ??= { opacity: m.opacity, transparent: m.transparent, depthWrite: m.depthWrite };
  return { materials, value: 1 };
}
function setFade(fade, value) {
  if (fade.value === value) return;
  fade.value = value;
  for (const m of fade.materials) {
    const base = m.userData.fadeBase;
    const transparent = value < 1 || base.transparent;
    if (m.transparent !== transparent) { m.transparent = transparent; m.needsUpdate = true; }
    m.opacity = base.opacity * value;
    m.depthWrite = value >= 1 ? base.depthWrite : false;
  }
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
  const label = sign(group, ['나'], 0, 83, 0, 36, { border: ORANGE }); label.renderOrder = 14;
  // 땅에서 보기에서는 뒤에서 보므로 뒷머리 (얼굴 대신)
  const back = new THREE.Sprite(new THREE.SpriteMaterial({
    map: backHeadTexture(), depthTest: false, depthWrite: false, toneMapped: false,
  }));
  back.position.y = 49; back.scale.set(35, 35, 1); back.renderOrder = 13; back.visible = false; group.add(back);
  return { group, head, label, back };
}

function backHeadTexture() {
  const canvas = document.createElement('canvas'); canvas.width = 256; canvas.height = 256;
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = '#ffffff'; ctx.beginPath(); ctx.arc(128, 128, 126, 0, Math.PI * 2); ctx.fill();
  ctx.save(); ctx.beginPath(); ctx.arc(128, 128, 112, 0, Math.PI * 2); ctx.clip();
  ctx.fillStyle = '#ffe0b5'; ctx.fillRect(0, 0, 256, 256);
  ctx.fillStyle = '#493829'; ctx.beginPath(); ctx.ellipse(128, 104, 118, 112, 0, 0, Math.PI * 2); ctx.fill();
  ctx.restore();
  return canvasTexture(canvas);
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
    // 카메라: overhead = 기울여 내려다본 지도 전체 / ground = 캐릭터 뒤 눈높이 (?walk3d=ground)
    billboards: [], buildings: [], viewApplied: null, mode: null, transition: null,
    overhead: null, yaw: null, follow: new THREE.Vector3(), look: new THREE.Vector3(), targetSoft: null,
  };
  const wantPos = new THREE.Vector3(); const wantLook = new THREE.Vector3();
  const blendPos = new THREE.Vector3(); const blendLook = new THREE.Vector3();
  // 보이는 모습 바꾸기: 땅에서 보기면 이름표를 간판 높이로 작게·건물에 가려지게, 뒷머리, 누르기 동그라미 숨김
  function applyView(ground) {
    for (const bb of runtime.billboards) {
      bb.sprite.position.y = ground ? bb.groundY : bb.overY;
      bb.sprite.material.depthTest = ground;
      if (!ground) { bb.sprite.scale.copy(bb.scale); setFade(bb.fade, 1); bb.sprite.visible = true; }
    }
    me.label.visible = !ground; me.head.visible = !ground; me.back.visible = ground;
    taps.visible = !ground;
    for (const s of runtime.signals) {
      s.head.rotation.x = ground ? -THREE.MathUtils.degToRad(8) : -Math.PI * 50 / 180;
      if (!ground) { s.pole.rotation.y = 0; setFade(s.fade, 1); s.pole.visible = true; }
    }
    if (!ground) for (const b of runtime.buildings) setFade(b.fade, 1);
    runtime.viewApplied = ground;
  }
  // 땅에서 보기: 카메라 바로 앞·카메라와 캐릭터 사이의 이름표·신호등은 흐려져 사라지고, 가리는 건물은 흐리게.
  // 이름표는 화면 폭의 25%를 넘지 않게. 움직임 줄이기면 서서히가 아니라 바로 숨김/보임.
  const forward = new THREE.Vector3();
  function updateGroundProps(dt, reduced) {
    const cam = camera.position; const p = me.group.position;
    const camXZ = { x: cam.x, z: cam.z }; const meXZ = { x: p.x, z: p.z };
    const step = (fade, target) => setFade(fade, reduced ? target : approach(fade.value, target, dt));
    camera.getWorldDirection(forward);
    for (const bb of runtime.billboards) {
      const s = bb.sprite;
      step(bb.fade, nearFade(camXZ, meXZ, { x: s.position.x, z: s.position.z }));
      s.visible = bb.fade.value > 0.01;
      if (!s.visible) continue;
      const depth = (s.position.x - cam.x) * forward.x + (s.position.y - cam.y) * forward.y + (s.position.z - cam.z) * forward.z;
      const width = clampBillboardWidth(bb.scale.x * bb.factor, depth, camera.fov, camera.aspect);
      s.scale.set(width, width * bb.scale.y / bb.scale.x, 1);
    }
    for (const signal of runtime.signals) {
      step(signal.fade, nearFade(camXZ, meXZ, { x: signal.pole.position.x, z: signal.pole.position.z }));
      signal.pole.visible = signal.fade.value > 0.01;
    }
    for (const b of runtime.buildings) step(b.fade, segmentHitsRect(camXZ, meXZ, b.rect, 6) ? 0.18 : 1);
  }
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
    // 위에서 본 자리만 기억하고, 실제 카메라는 매 프레임 animate에서 (땅에서 보기·전환과 함께) 놓는다
    runtime.overhead = { pos: center.clone().addScaledVector(direction, distance), look: center, fov: 38 };
    camera.far = Math.max(20000, distance + w + h + 1000);
    camera.updateProjectionMatrix();
    runtime.invalidate();
  };
  runtime.build = (map, nodes, stops, blocked, stopStyle) => {
    clearGroup(world); runtime.map = map; runtime.nodes = nodes;
    const built = buildWorld(world, map, nodes, stops, blocked, stopStyle, renderer.capabilities.getMaxAnisotropy());
    runtime.signals = built.signals; runtime.buildings = built.buildings;
    for (const signal of runtime.signals) {
      const materials = [];
      signal.pole.traverse((object) => { if (object.isMesh && object !== signal.glow) materials.push(object.material); });
      signal.fade = makeFade(materials);
    }
    // 이름표(건물 이름)는 땅에서 보기에서 간판 높이로 작게(0.55), 다른 표지(도로 이름·정류장)는 크기 그대로
    const labelOf = new Map(built.labels.map((l) => [l.sprite, l]));
    runtime.billboards = [];
    world.traverse((object) => {
      if (!object.isSprite) return;
      const l = labelOf.get(object);
      runtime.billboards.push({
        sprite: object, scale: object.scale.clone(), overY: object.position.y,
        groundY: l ? l.groundY : object.position.y, factor: l ? 0.55 : 1, fade: makeFade([object.material]),
      });
    });
    runtime.viewApplied = null;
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
    if (latest.current.camera === 'ground') return; // 땅에서 보기: 화면 아래 화살표 버튼으로만 걷기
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
      if (projected.z > 1) { element.style.display = 'none'; return; } // 카메라 뒤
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
  // 카메라 놓기. 땅에서 보기: 캐릭터 뒤에서 천천히 따라가고(lerp), 방향은 학생이 고른 heading으로만 천천히 돌아섬.
  // 하늘↔땅 바꿀 때 2.5초(처음 들어올 때는 1초 지도를 보여 준 뒤) 부드럽게 내려옴/올라감. 움직임 줄이기: 바로 바뀜.
  function placeCamera(now, dt, ground, reduced, heading = 0) {
    if (!runtime.overhead) return;
    const p = me.group.position;
    const first = runtime.mode === null;
    runtime.yaw = runtime.yaw === null || reduced ? heading : turnToward(runtime.yaw, heading, dt);
    if (first || reduced) runtime.follow.copy(p); else runtime.follow.lerp(p, 1 - Math.exp(-6 * dt));
    let want = runtime.overhead;
    if (ground) {
      const pose = groundPose({ x: runtime.follow.x, y: runtime.follow.z }, runtime.yaw);
      want = { pos: wantPos.set(pose.pos.x, pose.pos.y, pose.pos.z), look: wantLook.set(pose.look.x, pose.look.y, pose.look.z), fov: pose.fov };
    }
    const mode = ground ? 'ground' : 'overhead';
    if (mode !== runtime.mode) {
      if (reduced) runtime.transition = null;
      else if (first) runtime.transition = ground ? { from: { ...runtime.overhead }, start: now, delay: 1000, dur: 2500 } : null;
      else runtime.transition = { from: { pos: camera.position.clone(), look: runtime.look.clone(), fov: camera.fov }, start: now, delay: 0, dur: ground ? 2500 : 1500 };
      runtime.mode = mode;
    }
    if (reduced) runtime.transition = null;
    let { pos, look, fov } = want;
    const tr = runtime.transition;
    if (tr) {
      const e = easeInOutCubic((now - tr.start - tr.delay) / tr.dur);
      pos = blendPos.lerpVectors(tr.from.pos, want.pos, e);
      look = blendLook.lerpVectors(tr.from.look, want.look, e);
      fov = tr.from.fov + (want.fov - tr.from.fov) * e;
      if (e >= 1) runtime.transition = null;
    }
    camera.position.copy(pos); runtime.look.copy(look);
    if (camera.fov !== fov) { camera.fov = fov; camera.updateProjectionMatrix(); }
    camera.lookAt(look); camera.updateMatrixWorld();
  }
  let frame = null; let previous = performance.now(); const started = previous;
  runtime.invalidate = () => {
    if (frame === null) frame = requestAnimationFrame(animate);
  };
  function animate(now) {
    frame = null;
    const dt = Math.min((now - previous) / 1000, 0.1); previous = now;
    const time = (now - started) / 1000; const props = latest.current;
    const reduced = props.reducedMotion;
    me.group.visible = !!props.character;
    if (props.character) {
      const goal = new THREE.Vector3(props.character.x, 0, props.character.y);
      if (reduced || !runtime.characterPlaced) { me.group.position.copy(goal); runtime.characterPlaced = true; }
      else me.group.position.lerp(goal, 1 - Math.exp(-14 * dt));
    } else runtime.characterPlaced = false;
    const ground = props.camera === 'ground' && !!props.character;
    if (runtime.viewApplied !== ground) applyView(ground);
    placeCamera(now, dt, ground, reduced, props.heading);
    if (ground) updateGroundProps(dt, reduced);
    for (const signal of runtime.signals) {
      // 땅에서 보기: 신호등 얼굴이 늘 카메라 쪽을 봄 (뒷면만 보이는 일 방지)
      if (ground) signal.pole.rotation.y = Math.atan2(camera.position.x - signal.pole.position.x, camera.position.z - signal.pole.position.z);
      const phase = props.signalState[signal.signalId]?.phase ?? 'red';
      const red = phase === 'red'; const green = phase === 'green' || (phase === 'flash' && (reduced || Math.floor(time * 3) % 2 === 0));
      for (const [lamp, lit, color, dim] of [[signal.red, red, '#ff4d4d', '#542e30'], [signal.green, green, '#3ddc84', '#254536']]) {
        lamp.material.color.set(lit ? color : dim);
        lamp.material.emissive.set(lit ? color : '#000000'); lamp.material.emissiveIntensity = lit ? 1.8 : 0;
      }
      const near = props.nearCrosswalks.includes(signal.edgeId);
      signal.pole.scale.setScalar(near ? 1.8 : 1); signal.glow.visible = near && (!ground || signal.fade.value >= 1);
      signal.glow.material.color.set(red ? '#ff4d4d' : '#3ddc84');
      signal.glow.material.opacity = reduced ? 0.45 : 0.45 + Math.sin(time * 4) * 0.15;
    }
    // 땅에서 보기: 목적지 표시는 돌지도 커졌다 작아지지도 않고, 바닥에 은은한 고리만 더함
    const calm = reduced || ground;
    target.rotation.y = calm ? 0 : time * 0.3;
    target.scale.setScalar(calm ? 1 : 1 + Math.sin(time * 2.5) * 0.06);
    if (runtime.targetSoft) runtime.targetSoft.visible = ground;
    for (const object of taps.children) object.position.y = reduced ? 0 : Math.sin(time * 2.7 + object.position.x) * 1.5;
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
    if (!reduced) runtime.invalidate();
  }
  runtime.invalidate();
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
  reducedMotion = false,
  camera = 'overhead', // 'ground' = 땅에서 보기 (?walk3d=ground)
  heading = 0,         // 땅에서 보기에서 바라보는 방향 (지도 좌표 atan2(dy, dx))
  tapsInside = true,   // false: 누르기 지점의 코치 자리·숨은 버튼은 바깥(GroundControls 화살표)이 맡음
}) {
  const canvasRef = useRef(null); const runtimeRef = useRef(null); const latest = useRef(null);
  const meAnchor = useRef(null); const targetAnchor = useRef(null); const tapsAnchor = useRef(null);
  const nodes = useMemo(() => new Map(map.nodes.map((node) => [node.id, node])), [map]);
  // 호출자가 매번 새 배열을 넘겨도 내용이 같으면 정적 지형을 유지한다.
  const staticKey = JSON.stringify([stops, blocked, stopStyle]);
  const tapsKey = JSON.stringify(tapNodes); const trailKey = JSON.stringify(footsteps);
  useLayoutEffect(() => {
    latest.current = { stops, blocked, stopStyle, signalState, character, targetNodeId, tapNodes, onTapNode, nearCrosswalks, footsteps, reducedMotion, camera, heading };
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
    const replace = (texture) => {
      material.map?.dispose(); material.map = texture; material.needsUpdate = true;
      runtime.invalidate();
    };
    replace(faceTexture());
    if (characterImg) {
      image = new Image(); image.crossOrigin = 'anonymous';
      image.onload = () => { if (!cancelled) replace(faceTexture(image)); };
      image.src = characterImg;
    }
    return () => { cancelled = true; if (image) image.onload = null; };
  }, [characterImg]);
  useEffect(() => {
    const group = runtimeRef.current.target; clearGroup(group); runtimeRef.current.targetSoft = null;
    const node = nodes.get(targetNodeId); group.visible = !!node;
    if (!node) return;
    group.position.set(node.x, 4.5, node.y);
    for (let i = 0; i < 16; i++) {
      const segment = mesh(group, new THREE.RingGeometry(35, 41, 5, 1, i * Math.PI / 8, Math.PI / 12),
        ORANGE, 0, 0, 0, { side: THREE.DoubleSide, depthTest: false, depthWrite: false });
      segment.rotation.x = -Math.PI / 2; segment.castShadow = false; segment.renderOrder = 3;
    }
    sign(group, ['↓'], 0, 176, 0, 48, { color: ORANGE, border: '#ffffff' }).renderOrder = 10;
    // 땅에서 보기용 은은한 바닥 고리 (깜빡이지 않음, 건물에 가려짐)
    const soft = mesh(group, new THREE.RingGeometry(44, 62, 64), ORANGE, 0, -0.5, 0, {
      side: THREE.DoubleSide, transparent: true, opacity: 0.4, depthWrite: false,
    });
    soft.rotation.x = -Math.PI / 2; soft.castShadow = false; soft.receiveShadow = false;
    soft.visible = runtimeRef.current.viewApplied === true;
    runtimeRef.current.targetSoft = soft;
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
  // Coalesce prop/geometry changes into one frame; reduced motion has no idle frames.
  useEffect(() => { runtimeRef.current.invalidate(); });
  return (
    <div className="map-view3d" style={{ position: 'relative', width: '100%', height: '100%' }}
      role="img" aria-label={`${map.name} 3D 지도`}>
      <canvas ref={canvasRef} aria-hidden="true" style={{ display: 'block', width: '100%', height: '100%', touchAction: 'none' }} />
      {/* 땅에서 보기: '나'·목적지 자리는 작은 지도가 맡음 (같은 data-spot이 두 개 생기지 않게) */}
      {camera !== 'ground' && <div ref={meAnchor} data-spot="walk-me" style={anchorStyle} />}
      {camera !== 'ground' && targetNodeId && <div ref={targetAnchor} data-spot="walk-target" style={anchorStyle} />}
      {tapsInside && tapNodes.length > 0 && <div ref={tapsAnchor} data-spot="walk-taps" style={anchorStyle} />}
      {tapsInside && tapNodes.map((id) => (
        <button key={id} type="button" style={hiddenButton}
          aria-label={`${nodes.get(id)?.label ?? '이 지점'}까지 걷기`} onClick={() => onTapNode?.(id)} />
      ))}
    </div>
  );
}
