// 오픈월드 3D 마을: 자리 배치와 길 찾기 (순수 함수 — 화면은 src/scenes/openWorld/Town3D.jsx)
// 좌표: x 오른쪽, z 아래쪽(보는 사람 쪽). 건물 앞(문)은 모두 +z 쪽

export const TOWN_BOUNDS = { minX: -20, maxX: 20, minZ: -16, maxZ: 25 };

/** 건물: id = 회사 id (또는 home). npcDx = 문 앞에서 맞아 주는 사람 자리 (없으면 사람 없음) */
export const TOWN_PLACES = [
  { id: 'home', icon: '🏠', name: '우리 집', x: -13, z: -12 },
  { id: 'job-center', icon: '🏫', name: '햇살 취업센터', x: 0, z: -12, npcDx: 2, npcTop: 'beige' },
  { id: 'blue-library', icon: '📚', name: '푸른 도서관', x: 13, z: -12, npcDx: 2, npcTop: 'navy' },
  { id: 'sunshine-bakery', icon: '🥐', name: '햇살 베이커리', x: -13, z: 0, doorDx: 1.5, npcDx: -.8, npcTop: 'pink' },
  { id: 'byeolbit-cafe', icon: '☕', name: '별빛 카페', x: 0, z: 0, doorDx: -1.5, npcDx: .5, npcTop: 'beige' },
  { id: 'haessal-mart', icon: '🛒', name: '햇살 마트', x: 13, z: 0, npcDx: -1.4, npcTop: 'green' },
  { id: 'pogeun-laundry', icon: '🧺', name: '포근 세탁소', x: -13, z: 12, doorDx: 1.6, npcDx: 0, npcTop: 'sky' },
  { id: 'banjjak-clean', icon: '🧹', name: '반짝 청소', x: 0, z: 12, npcDx: 2, npcTop: 'gray' },
  { id: 'green-logistics', icon: '🚚', name: '초록 물류', x: 13, z: 12, doorDx: 2.1, npcDx: -1, npcTop: 'green' },
];

/** 길: 가운데 x,z 와 크기 */
export const TOWN_ROADS = [
  { x: 0, z: -6.8, w: 38, d: 2.8 },
  { x: 0, z: 5.2, w: 38, d: 2.8 },
  { x: 0, z: 17.2, w: 38, d: 2.8 },
  { x: -6.5, z: 5.2, w: 2.8, d: 26.8 },
  { x: 6.5, z: 5.2, w: 2.8, d: 26.8 },
];

/** 소품: r = 지나갈 수 없는 반지름 (0이면 그냥 지나감) */
export const TOWN_PROPS = [
  ...[[-18.5, -12, 'tree'], [-18.4, 1, 'pine'], [-18.6, 11, 'blossom'], [18.6, -11, 'pine'], [18.5, 1.5, 'tree'], [18.6, 12, 'tree'],
    [-9.2, -13, 'blossom'], [9.2, -13, 'tree'], [-4.1, -1, 'tree'], [4.1, -1, 'blossom'], [-9.1, 11, 'tree'], [9, 11, 'pine'], [-4.1, 11.5, 'pine'], [4.1, 11.5, 'tree'],
    [-18, 22.5, 'tree'], [18, 22.5, 'blossom'], [-11, 22.8, 'tree'], [-6.5, 23.4, 'blossom'], [13.5, 23, 'pine']].map(([x, z, kind]) => ({ kind, x, z, r: .6 })),
  ...[[-9, -9.1], [4, -9.1], [-9, 2.9], [9, 2.9], [-4, 14.9], [9, 14.9]].map(([x, z]) => ({ kind: 'lamp', x, z, r: .3 })),
  ...[[-17.5, -8.9], [17.4, 3], [-17.4, 15], [3.8, 19.6], [-3.8, 19.6], [14, 20], [17, 19.6], [-9.2, 8.3], [9.4, 8]].map(([x, z]) => ({ kind: 'flowers', x, z, r: 0 })),
  { kind: 'fountain', x: 0, z: 22, r: 2.1 },
  { kind: 'bench', x: -3.4, z: 22.4, r: .9 },
  { kind: 'bench', x: 3.4, z: 22.4, r: .9 },
  { kind: 'busstop', x: 8, z: 21, r: 1.7 },
  { kind: 'bus', x: 8, z: 18.1, r: 0, box: [4.7, 1.9] },
];

const HALF_W = 3.3;
const BODY = .4; // 걷는 사람 반지름

/** 그 건물에 갔을 때 서는 자리 (문 앞) */
export function standPoint(place) {
  return { x: place.x + (place.doorDx ?? 0), z: place.z + 4.1 };
}

/** 지나갈 수 없는 네모들. 건물 뒤 1.6만큼은 건물에 가려 안 보이므로 못 들어감 */
const BLOCKS = [
  ...TOWN_PLACES.map((p) => ({ x0: p.x - HALF_W, x1: p.x + HALF_W, z0: p.z - 4, z1: p.z + 3.1 })),
  ...TOWN_PROPS.filter((p) => p.box).map((p) => ({ x0: p.x - p.box[0] / 2, x1: p.x + p.box[0] / 2, z0: p.z - p.box[1] / 2, z1: p.z + p.box[1] / 2 })),
];
const ROUND = TOWN_PROPS.filter((p) => p.r > 0);

export function isFree(x, z) {
  const b = TOWN_BOUNDS;
  if (x < b.minX + BODY || x > b.maxX - BODY || z < b.minZ + BODY || z > b.maxZ - BODY) return false;
  if (BLOCKS.some((r) => x > r.x0 - BODY && x < r.x1 + BODY && z > r.z0 - BODY && z < r.z1 + BODY)) return false;
  return !ROUND.some((p) => Math.hypot(x - p.x, z - p.z) < p.r + BODY);
}

/** 걷기 도구: 걸을 수 있는 땅(isFree)만 알려 주면 길 찾기·미끄러지기를 만들어 줌 (3D 마을과 그림 마을이 같이 씀) */
export function createWalker({ bounds, cell: CELL, isFree }) {
  /** 두 점 사이가 뚫려 있나 */
  function clearLine(a, b) {
    const n = Math.max(1, Math.ceil(Math.hypot(b.x - a.x, b.z - a.z) / (CELL * .4)));
    for (let i = 0; i <= n; i += 1) {
      if (!isFree(a.x + ((b.x - a.x) * i) / n, a.z + ((b.z - a.z) * i) / n)) return false;
    }
    return true;
  }

  const COLS = Math.round((bounds.maxX - bounds.minX) / CELL) + 1;
  const ROWS = Math.round((bounds.maxZ - bounds.minZ) / CELL) + 1;
  const at = (i) => ({ x: bounds.minX + (i % COLS) * CELL, z: bounds.minZ + Math.floor(i / COLS) * CELL });
  let freeCells = null;
  const cells = () => {
    if (!freeCells) freeCells = Array.from({ length: COLS * ROWS }, (_, i) => { const p = at(i); return isFree(p.x, p.z); });
    return freeCells;
  };

  /** 가장 가까운 빈 칸. reach = 곧게 걸어서 닿을 수 있는 칸만 (첫걸음·마지막 걸음이 울타리를 뚫지 않게) */
  function nearestCell(p, reach = false) {
    const free = cells();
    let best = -1;
    let bd = Infinity;
    for (let i = 0; i < free.length; i += 1) {
      if (!free[i]) continue;
      const c = at(i);
      const d = (c.x - p.x) ** 2 + (c.z - p.z) ** 2;
      if (d < bd && (!reach || clearLine(p, c))) { bd = d; best = i; }
    }
    return best < 0 && reach ? nearestCell(p) : best;
  }

  const STEPS = [[1, 0, 1], [-1, 0, 1], [0, 1, 1], [0, -1, 1], [1, 1, 1.42], [1, -1, 1.42], [-1, 1, 1.42], [-1, -1, 1.42]];

  /** 길 찾기: from → to 로 걸을 점 목록 (from 은 빼고). 막힌 곳을 누르면 가장 가까운 빈 자리까지 */
  function findPath(from, to) {
    const goal = isFree(to.x, to.z) ? { x: to.x, z: to.z } : at(nearestCell(to));
    if (clearLine(from, goal)) return [goal];
    const free = cells();
    const s = nearestCell(from, true);
    const g = nearestCell(goal, true);
    const goalAt = at(g);
    const cost = new Map([[s, 0]]);
    const prev = new Map();
    const closed = new Set();
    const open = [[0, s]];
    while (open.length) {
      let k = 0;
      for (let i = 1; i < open.length; i += 1) if (open[i][0] < open[k][0]) k = i;
      const [, cur] = open.splice(k, 1)[0];
      if (cur === g) break;
      if (closed.has(cur)) continue;
      closed.add(cur);
      const cx = cur % COLS;
      const cz = Math.floor(cur / COLS);
      for (const [dx, dz, w] of STEPS) {
        const nx = cx + dx;
        const nz = cz + dz;
        if (nx < 0 || nz < 0 || nx >= COLS || nz >= ROWS) continue;
        const n = nz * COLS + nx;
        if (!free[n] || (dx && dz && (!free[cz * COLS + nx] || !free[nz * COLS + cx]))) continue;
        if (!clearLine(at(cur), at(n))) continue; // 칸과 칸 사이 모서리도 막히면 안 됨
      const c = cost.get(cur) + w;
        if (c >= (cost.get(n) ?? Infinity)) continue;
        cost.set(n, c);
        prev.set(n, cur);
        const p = at(n);
        open.push([c + Math.hypot(p.x - goalAt.x, p.z - goalAt.z) / CELL, n]);
      }
    }
    if (g !== s && !prev.has(g)) return [];
    const pts = [goal];
    for (let c = g; c !== undefined; c = prev.get(c)) pts.unshift(at(c));
    // 꺾이는 곳만 남기기 (곧게 갈 수 있으면 건너뜀)
    const out = [];
    let cur = from;
    let i = 0;
    while (i < pts.length) {
      let j = pts.length - 1;
      while (j > i && !clearLine(cur, pts[j])) j -= 1;
      out.push(pts[j]);
      cur = pts[j];
      i = j + 1;
    }
    return out;
  }

  /** 화살표 키로 걷기: 막히면 옆으로 미끄러짐 */
  function slide(pos, dx, dz) {
    if (isFree(pos.x + dx, pos.z + dz)) return { x: pos.x + dx, z: pos.z + dz };
    if (dx && isFree(pos.x + dx, pos.z)) return { x: pos.x + dx, z: pos.z };
    if (dz && isFree(pos.x, pos.z + dz)) return { x: pos.x, z: pos.z + dz };
    return pos;
  }

  return { clearLine, findPath, slide };
}

export const { clearLine, findPath, slide } = createWalker({ bounds: TOWN_BOUNDS, cell: .5, isFree });

/** 지금 서 있는 곳이 어느 건물 앞인지 (없으면 null) */
export function placeNear(pos, radius = 1.7) {
  let best = null;
  let bd = radius;
  for (const p of TOWN_PLACES) {
    const s = standPoint(p);
    const d = Math.hypot(pos.x - s.x, pos.z - s.z);
    if (d <= bd) { bd = d; best = p.id; }
  }
  return best;
}
