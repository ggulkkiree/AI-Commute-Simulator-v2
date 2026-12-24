// 걷는 동네를 진짜 거리로 옮기는 설계도 — 순수 계산 (three.js 없음, tests/scenes/townPlan.test.js)
// 지도 자료(data/world/maps)는 그대로 두고, 지도 한 칸을 U미터로 보아 찻길·인도·횡단보도·건물 자리를 정함.
// 자리(m): x = 동쪽, y = 남쪽 (지도와 같은 방향)
import { dice } from './traffic.js';

export const U = .09;                 // 지도 한 칸 = 9cm → 4차로 9m, 인도 4m, 한 블록 35m쯤
const OUT = 64;                       // 지도 밖으로 더 이어 그리는 거리
const SETBACK = .7;                   // 인도와 가게 사이
/** 건물 그림의 자연스러운 너비(m) */
export const WIDTH = { apartment: 12.5, villa: 10.5, bakery: 10.5, cafe: 8.6, library: 13, store: 9.4, pharmacy: 8.6, bank: 9.6, public: 11.5, community: 12, shop: 7.4, hanok: 9.6, hanok2: 10.4, laundry: 7.8, church: 8.6, cityhall: 13, factory: 12, market: 11, station: 14 };
const FILL = ['hanok', 'shop', 'hanok2', 'laundry', 'hanok', 'villa', 'shop', 'hanok2'];
const isH = (r) => r.w > r.h;
const cut = (from, to, holes) => { // [from, to]에서 holes를 뺀 나머지
  const out = []; let at = from;
  for (const [a, b] of [...holes].sort((p, q) => p[0] - q[0])) { if (a > at) out.push([at, Math.min(a, to)]); at = Math.max(at, b); if (at >= to) break; }
  if (at < to) out.push([at, to]);
  return out.filter(([a, b]) => b - a > .01);
};
const hits = (a, b, pad = 0) => a.x0 < b.x1 + pad && a.x1 > b.x0 - pad && a.y0 < b.y1 + pad && a.y1 > b.y0 - pad;

/** 정류장 표지판에서 버스를 기다리며 서는 자리까지 (m, 버스가 가는 쪽으로) */
export const WAIT = 9.6;

export function planTown(map) {
  const W = map.size.w * U; const H = map.size.h * U;
  const at = new Map(map.nodes.map((n) => [n.id, { x: n.x * U, y: n.y * U }]));
  const roads = map.roads.map((r) => {
    const h = isH(r); const q = { id: r.id, name: r.name, h, lanes: r.lanes ?? 2, sw: (r.sidewalk ?? 44) * U, x0: r.x * U, x1: (r.x + r.w) * U, y0: r.y * U, y1: (r.y + r.h) * U };
    if (h) { if (r.x <= 0) q.x0 = -OUT; if (r.x + r.w >= map.size.w) q.x1 = W + OUT; } else { if (r.y <= 0) q.y0 = -OUT; if (r.y + r.h >= map.size.h) q.y1 = H + OUT; }
    return q;
  });
  const hs = roads.filter((r) => r.h); const vs = roads.filter((r) => !r.h);
  const side = (r) => (r.h ? { x0: r.x0, x1: r.x1, y0: r.y0 - r.sw, y1: r.y1 + r.sw } : { x0: r.x0 - r.sw, x1: r.x1 + r.sw, y0: r.y0, y1: r.y1 });
  const inside = (q, x, y) => x > q.x0 && x < q.x1 && y > q.y0 && y < q.y1;

  // ── 땅: 찻길 / 인도 / 집터 ──
  const cuts = (list, a, b, k0, k1) => [...new Set([a, b, ...list.flatMap((r) => [r[k0] - r.sw, r[k0], r[k1], r[k1] + r.sw])])].sort((p, q) => p - q);
  const xs = cuts(vs, -OUT, W + OUT, 'x0', 'x1'); const ys = cuts(hs, -OUT, H + OUT, 'y0', 'y1');
  const kindAt = (x, y) => (roads.some((r) => inside(r, x, y)) ? 'road' : roads.some((r) => inside(side(r), x, y)) ? 'walk' : 'block');
  const ground = [];
  for (let j = 0; j + 1 < ys.length; j += 1) {
    let run = null;
    for (let i = 0; i + 1 < xs.length; i += 1) {
      const kind = kindAt((xs[i] + xs[i + 1]) / 2, (ys[j] + ys[j + 1]) / 2);
      if (run?.kind === kind) run.x1 = xs[i + 1]; else { run = { kind, x0: xs[i], x1: xs[i + 1], y0: ys[j], y1: ys[j + 1] }; ground.push(run); }
    }
  }
  const free = (list, bps, k0, k1) => bps.slice(1).map((b, i) => [bps[i], b]).filter(([a, b]) => { const m = (a + b) / 2; return !list.some((r) => m > r[k0] - r.sw && m < r[k1] + r.sw); });
  const blocks = free(vs, xs, 'x0', 'x1').flatMap(([x0, x1]) => free(hs, ys, 'y0', 'y1').map(([y0, y1]) => ({ x0, x1, y0, y1, w: x0 > -OUT, e: x1 < W + OUT, n: y0 > -OUT, s: y1 < H + OUT })));

  // ── 횡단보도·신호등 ──
  const crossings = map.edges.filter((e) => e.kind === 'crosswalk').map((e) => {
    const a = at.get(e.a); const b = at.get(e.b); const along = Math.abs(a.x - b.x) > Math.abs(a.y - b.y) ? 'x' : 'y';
    const mid = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 }; const r = roads.find((q) => (along === 'x' ? !q.h : q.h) && inside(q, mid.x, mid.y));
    if (!r) return null;
    const half = Math.min(2.1, r.sw / 2);
    return { id: e.id, a, b, along, road: r, signal: e.signalId ?? null, half, from: along === 'x' ? r.x0 : r.y0, to: along === 'x' ? r.x1 : r.y1, c: along === 'x' ? mid.y : mid.x };
  }).filter(Boolean);
  const poles = crossings.filter((c) => c.signal).flatMap((c) => { // 건널목 양 끝: 건너편 사람을 보는 신호등
    const other = (c.along === 'x' ? hs : vs).map((r) => (r.h ? (r.y0 + r.y1) / 2 : (r.x0 + r.x1) / 2)).sort((p, q) => Math.abs(p - c.c) - Math.abs(q - c.c))[0] ?? c.c;
    const away = Math.sign(c.c - other) || 1; const off = c.c + away * (c.half + .5);
    return [[c.from - .55, 1], [c.to + .55, -1]].map(([p, look]) => ({ signal: c.signal, x: c.along === 'x' ? p : off, y: c.along === 'x' ? off : p, along: c.along, look }));
  });

  // ── 찻길의 선·연석 ──
  const lines = []; const curbs = [];
  for (const r of roads) {
    const cross = r.h ? vs : hs; const [k0, k1] = r.h ? ['x0', 'x1'] : ['y0', 'y1']; const [p0, p1] = r.h ? [r.y0, r.y1] : [r.x0, r.x1]; const mid = (p0 + p1) / 2;
    const put = (kind, a, b, c, d) => lines.push(r.h ? { kind, x0: a, x1: b, y0: c, y1: d } : { kind, x0: c, x1: d, y0: a, y1: b });
    for (const [a, b] of cut(r[k0], r[k1], cross.map((c) => [c[k0] - c.sw - .7, c[k1] + c.sw + .7]))) {
      if (r.lanes >= 4) { put('gold', a, b, mid - .19, mid - .07); put('gold', a, b, mid + .07, mid + .19); for (const q of [p0 + (p1 - p0) / 4, p0 + ((p1 - p0) * 3) / 4]) for (let s = a + 1; s + 2.4 < b; s += 5) put('white', s, s + 2.4, q - .06, q + .06); } else put('gold', a, b, mid - .07, mid + .07);
    }
    for (const c of cross) { // 정지선 (우측통행)
      if (r.h) { put('white', c[k0] - c.sw - 1.15, c[k0] - c.sw - .8, mid + .2, p1 - .2); put('white', c[k1] + c.sw + .8, c[k1] + c.sw + 1.15, p0 + .2, mid - .2); } else { put('white', c[k0] - c.sw - 1.15, c[k0] - c.sw - .8, p0 + .2, mid - .2); put('white', c[k1] + c.sw + .8, c[k1] + c.sw + 1.15, mid + .2, p1 - .2); }
    }
    const mine = crossings.filter((c) => c.road === r);
    for (const edge of [p0, p1]) for (const [a, b] of cut(r[k0], r[k1], cross.map((c) => [c[k0], c[k1]]))) {
      const low = mine.map((c) => [c.c - c.half, c.c + c.half]);
      for (const [s, e] of cut(a, b, low)) curbs.push({ h: r.h, at: edge, from: s, to: e });
      for (const [s, e] of low) if (s < b && e > a) curbs.push({ h: r.h, at: edge, from: s, to: e, low: true });
    }
  }

  // ── 우리 집·회사 (골목 끝의 건물) ──
  const lots = []; const yards = []; const gardens = []; const kept = []; // kept = 비워 둘 자리
  const inner = map.places.company ? [['company', map.places.company]] : []; if (map.places.home) inner.push(['home', map.places.home]);
  const main = (b) => map.buildings.find((x) => x[b]);
  for (const [what, id] of inner) {
    const n = at.get(id); const gates = map.edges.filter((e) => e.kind === 'alley' && (e.a === id || e.b === id)).map((e) => at.get(e.a === id ? e.b : e.a)); if (!gates.length) continue;
    const b = main(what); const pic = b?.art ?? b?.kind ?? 'villa'; const w = WIDTH[pic] ?? 10;
    const g = gates[0]; const dir = Math.abs(g.x - n.x) > Math.abs(g.y - n.y) ? { x: Math.sign(g.x - n.x), y: 0 } : { x: 0, y: Math.sign(g.y - n.y) }; // 문이 보는 쪽 = 골목 어귀 쪽
    const block = blocks.find((q) => inside(q, n.x, n.y)) ?? blocks[0];
    if (gates.length > 1) { // 앞뒤로 길이 난 아파트 단지: 길 양옆에 한 동씩
      const depth = Math.min(6.4, block.y1 - block.y0 - 5); const front = n.y + .8;
      for (const s of [-1, 1]) lots.push({ pic, w, depth, x: n.x + s * (w / 2 + 2.5), y: front, face: 's', both: true, name: b?.name, mark: what, id: b?.id });
      kept.push({ x0: n.x - w - 3.2, x1: n.x + w + 3.2, y0: block.y0, y1: block.y1 }); yards.push({ x0: n.x - w - 3, x1: n.x + w + 3, y0: block.y0, y1: block.y1 });
      for (const [x, y] of [[-w - 1.6, 5.2], [w + 1.6, 5.2], [-5.4, 5.6], [5.4, 5.6]]) gardens.push({ x: n.x + x, y: Math.min(block.y1 - 1.2, front + y), h: 4.2 });
      continue;
    }
    const px = n.x - dir.x * .9; const py = n.y - dir.y * .9; const room = dir.x ? (dir.x > 0 ? n.x - block.x0 : block.x1 - n.x) : dir.y > 0 ? n.y - block.y0 : block.y1 - n.y;
    const depth = Math.max(4, Math.min(8, room - 1.2));
    lots.push({ pic, w, depth, x: px, y: py, face: dir.y > 0 ? 's' : dir.y < 0 ? 'n' : dir.x > 0 ? 'e' : 'w', name: b?.name, mark: what, id: b?.id });
    const half = w / 2 + 1.6;
    const plaza = dir.x ? { x0: dir.x > 0 ? px - depth - .5 : block.x0, x1: dir.x > 0 ? block.x1 : px + depth + .5, y0: py - half, y1: py + half } : { x0: px - half, x1: px + half, y0: dir.y > 0 ? py - depth - .5 : block.y0, y1: dir.y > 0 ? block.y1 : py + depth + .5 };
    kept.push(plaza); yards.push(plaza);
    const reach = dir.x ? Math.abs(g.x - n.x) : Math.abs(g.y - n.y); // 광장 양옆의 나무
    for (const s of [-1, 1]) for (const t of [.35, .8]) gardens.push(dir.x ? { x: n.x + dir.x * reach * t, y: py + s * (half - .9), h: 3.9 } : { x: px + s * (half - .9), y: n.y + dir.y * reach * t, h: 3.9 });
  }

  // ── 이름 있는 건물: 지도에서 가장 가까운 길을 보고 섬 ──
  const box = (l) => (l.face === 's' ? { x0: l.x - l.w / 2, x1: l.x + l.w / 2, y0: l.y - l.depth, y1: l.y } : l.face === 'n' ? { x0: l.x - l.w / 2, x1: l.x + l.w / 2, y0: l.y, y1: l.y + l.depth }
    : l.face === 'e' ? { x0: l.x - l.depth, x1: l.x, y0: l.y - l.w / 2, y1: l.y + l.w / 2 } : { x0: l.x, x1: l.x + l.depth, y0: l.y - l.w / 2, y1: l.y + l.w / 2 });
  const deep = (q) => Math.min(7, (q.y1 - q.y0) / 2 - .5);
  const stand = (q, face, along, w, depth) => (face === 's' ? { x: along, y: q.y1 - SETBACK } : face === 'n' ? { x: along, y: q.y0 + SETBACK } : face === 'e' ? { x: q.x1 - SETBACK, y: along } : { x: q.x0 + SETBACK, y: along });
  const parks = [];
  for (const b of map.buildings) {
    if (b.home || b.company) continue;
    const cx = (b.x + b.w / 2) * U; const cy = (b.y + b.h / 2) * U; const q = blocks.find((k) => inside(k, cx, cy)); if (!q) continue;
    const gap = [['s', q.s, q.y1 - (b.y + b.h) * U], ['n', q.n, b.y * U - q.y0], ['e', q.e, q.x1 - (b.x + b.w) * U], ['w', q.w, b.x * U - q.x0]].filter((g) => g[1]).map((g) => [g[0], g[1], g[2] - (hs.some((r) => r.lanes >= 4 && ((g[0] === 's' && Math.abs(r.y0 - r.sw - q.y1) < .1) || (g[0] === 'n' && Math.abs(r.y1 + r.sw - q.y0) < .1))) ? 3 : 0)]).sort((p, r) => p[2] - r[2]); // 큰길 쪽을 먼저 봄
    const face = gap[0]?.[0]; if (!face) continue;
    const pic = b.art ?? b.kind;
    if (pic === 'park') { const p = { x0: Math.max(q.x0, b.x * U), x1: Math.min(q.x1, (b.x + b.w) * U), y0: Math.max(q.y0, face === 'n' ? q.y0 : (b.y - 40) * U), y1: Math.min(q.y1, face === 's' ? q.y1 : (b.y + b.h + 40) * U), face, name: b.name }; parks.push(p); kept.push(p); continue; }
    const w = WIDTH[pic] ?? 9; const flat = face === 'n' || face === 's'; const depth = flat ? Math.max(4, deep(q)) : Math.min(7, (q.x1 - q.x0) / 2 - .5);
    let along = flat ? Math.min(Math.max(cx, q.x0 + w / 2 + .2), q.x1 - w / 2 - .2) : Math.min(Math.max(cy, q.y0 + w / 2 + .2), q.y1 - w / 2 - .2);
    const make = (p) => ({ pic, w, depth, face, name: b.name, id: b.id, trap: b.trap, ...stand(q, face, p) });
    for (const shift of [0, 2, -2, 4, -4, 7, -7, 10, -10]) { const l = make(along + shift); const k = box(l); if (k.x0 < q.x0 - .1 || k.x1 > q.x1 + .1 || k.y0 < q.y0 - .1 || k.y1 > q.y1 + .1) continue; if (!kept.some((z) => hits(k, z)) && !lots.some((z) => hits(k, box(z)))) { lots.push(l); along = null; break; } }
  }

  // ── 나머지 길가: 이름 없는 집들로 이어 줌 ──
  const rnd = dice(map.id.length * 97 + 5); const used = new Set(map.buildings.filter((b) => b.company || b.trap).map((b) => b.art ?? b.kind)); const fill = FILL.filter((p) => !used.has(p)); let turn = Math.floor(rnd() * fill.length);
  const fences = [];
  for (const q of blocks) for (const [face, on] of [['s', q.s], ['n', q.n], ['e', q.e], ['w', q.w]]) {
    if (!on) continue;
    const flat = face === 'n' || face === 's'; const row = Math.max(4, deep(q)); const depth = flat ? row : Math.min(7, (q.x1 - q.x0) / 2 - .5);
    const from = flat ? q.x0 : q.y0 + (q.n ? row + 1.2 : 0); const to = flat ? q.x1 : q.y1 - (q.s ? row + 1.2 : 0); if (to - from < 6) continue;
    const strip = (a, b) => box({ face, depth, w: b - a, ...stand(q, face, (a + b) / 2) });
    const taken = [...kept, ...lots.map(box)].filter((k) => hits(k, strip(from, to))).map((k) => (flat ? [k.x0 - .5, k.x1 + .5] : [k.y0 - .5, k.y1 + .5]));
    for (const [a, b] of cut(from, to, taken)) {
      let p = a + .3; const row2 = []; // 같은 집이 나란히 서지 않게
      while (b - p > 6.4) {
        const order = fill.map((_, i) => fill[(turn + i) % fill.length]).filter((x) => WIDTH[x] <= b - p - .2); turn += 1;
        const pic = order.find((x) => !row2.slice(-2).includes(x)) ?? order[0] ?? null; if (!pic) break; row2.push(pic);
        const w = WIDTH[pic]; lots.push({ pic, w, depth, face, ...stand(q, face, p + w / 2) }); p += w + .5 + rnd() * 1.1;
      }
      if (b - p > 1.6) { fences.push({ face, ...stand(q, face, (p + b) / 2), w: b - p - .3 }); if (b - p > 3) gardens.push({ x: flat ? (p + b) / 2 : face === 'e' ? q.x1 - 3.4 : q.x0 + 3.4, y: flat ? (face === 's' ? q.y1 - 3.4 : q.y0 + 3.4) : (p + b) / 2, h: 4.4 }); }
    }
  }

  // ── 정류장·가로등·꽃 화분·길 이름 ──
  const nearH = (p) => hs.map((r) => ({ r, d: p.y < (r.y0 + r.y1) / 2 ? r.y0 - p.y : p.y - r.y1 })).sort((a, b) => a.d - b.d)[0].r;
  const stops = Object.entries({ ...map.places.stops, ...map.places.closedStops }).map(([id, node]) => { const p = at.get(node); const r = nearH(p); return { id, node, x: p.x, y: p.y, south: p.y > (r.y0 + r.y1) / 2, closed: Boolean(map.places.closedStops?.[id]) }; });
  const busy = [...stops.flatMap((s) => [{ x: s.x, y: s.y, r: 6.5 }, { x: s.x + (s.south ? WAIT : -WAIT), y: s.y, r: 3 }]), ...crossings.flatMap((c) => [c.a, c.b].map((p) => ({ x: p.x, y: p.y, r: 3.4 }))), ...map.edges.filter((e) => e.kind === 'alley').flatMap((e) => [at.get(e.a), at.get(e.b)].map((p) => ({ x: p.x, y: p.y, r: 3.4 })))];
  const lamps = []; const pots = [];
  for (const r of roads) for (const [edge, s] of r.h ? [[r.y0, -1], [r.y1, 1]] : [[r.x0, -1], [r.x1, 1]]) {
    const cross = r.h ? vs : hs; const [k0, k1] = r.h ? ['x0', 'x1'] : ['y0', 'y1'];
    for (const [a, b] of cut(r[k0] + 3, r[k1] - 3, cross.map((c) => [c[k0] - c.sw - 1, c[k1] + c.sw + 1]))) {
      let i = 0;
      for (let p = a + 3; p < b - 2; p += 4.6, i += 1) {
        const spot = r.h ? { x: p, y: edge + s * .62 } : { x: edge + s * .62, y: p }; if (busy.some((q) => Math.hypot(q.x - spot.x, q.y - spot.y) < q.r)) continue;
        if (i % 4 === 1) lamps.push({ ...spot, turn: r.h ? (s < 0 ? 's' : 'n') : s < 0 ? 'e' : 'w' }); else if (i % 2 === 0) pots.push({ ...spot, h: r.h, tone: i % 3 });
      }
    }
  }
  const signs = hs.flatMap((h) => vs.map((v) => ({ x: v.x0 - .7, y: h.y0 - .7, h: h.name, v: v.name, mainH: h.lanes >= 4 })).concat(vs.map((v) => ({ x: v.x1 + .7, y: h.y1 + .7, h: h.name, v: v.name, mainH: h.lanes >= 4 }))));
  return { size: { w: W, h: H, out: OUT }, roads, ground, blocks, crossings, poles, lines, curbs, lots: lots.map((l) => ({ ...l, box: box(l) })), yards, parks, gardens, fences, stops, lamps, pots, signs, at };
}

/** 두 점 사이를 가로막는 건물인가 (카메라와 나 사이의 건물은 잠깐 감춤) */
export function between(a, b, k, pad = .4) {
  const x0 = k.x0 - pad; const x1 = k.x1 + pad; const y0 = k.y0 - pad; const y1 = k.y1 + pad; const dx = b.x - a.x; const dy = b.y - a.y; let t0 = 0; let t1 = 1;
  for (const [p, q] of [[-dx, a.x - x0], [dx, x1 - a.x], [-dy, a.y - y0], [dy, y1 - a.y]]) { if (Math.abs(p) < 1e-9) { if (q < 0) return false; } else { const t = q / p; if (p < 0) { if (t > t1) return false; if (t > t0) t0 = t; } else { if (t < t0) return false; if (t < t1) t1 = t; } } }
  return t0 <= t1;
}