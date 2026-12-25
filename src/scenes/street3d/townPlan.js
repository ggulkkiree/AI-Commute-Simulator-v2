// 걷는 동네를 진짜 거리로 옮기는 설계도 — 순수 계산 (three.js 없음, tests/scenes/townPlan.test.js)
// - 지도 자료(data/world/maps)는 알아보기 쉽게 그린 약도라 길 너비가 제각각이고 정류장이 횡단보도에 바짝 붙어 있음 → 찻길·인도·횡단보도는 실제 크기(engine/realSize.js)로 바꾸고, 정류장은 버스가 횡단보도에서 떨어져 설 만큼 띄우고, 나머지 집터는 지도 한 칸 = U미터
// - 길에 놓는 것(신호등·가로등·화분·표지판·쉼터·공사 울타리)의 자리도 모두 여기서 정함 → 서로 겹치거나 길을 막으면 시험이 알려 줌
// 자리(m): x = 동쪽, y = 남쪽 (지도와 같은 방향)
import { BUS, CURB, DASH, EDGE, FRONT, LAMP, LINE, LOW, roadOf, STOP, WALK, ZEBRA } from '../../engine/realSize.js';
import { dice } from './traffic.js';

const U = .09;                        // 집터: 지도 한 칸 = 9cm → 한 블록 35m쯤
const OUT = 64;                       // 지도 밖으로 더 이어 그리는 거리
const SETBACK = .7;                   // 인도와 가게 사이
const FLARE = .6;                     // 낮춘 턱의 양옆 비탈
const GUTTER = .35;                   // 연석 옆 물길
const CROWN = { tree: 2.6, fringe: 3.4 }; // 나무줄기에서 이만큼(잎의 반지름) 안에는 기둥(신호등·가로등·길 이름)이 없게: 잎에 묻히지 않게
const FILL = ['hanok', 'shop', 'hanok2', 'laundry', 'hanok', 'villa', 'shop', 'hanok2'];
const isH = (r) => r.w > r.h;
const cut = (from, to, holes) => { // [from, to]에서 holes를 뺀 나머지
  const out = []; let at = from;
  for (const [a, b] of [...holes].sort((p, q) => p[0] - q[0])) { if (a > at) out.push([at, Math.min(a, to)]); at = Math.max(at, b); if (at >= to) break; }
  if (at < to) out.push([at, to]);
  return out.filter(([a, b]) => b - a > .01);
};
const hits = (a, b, pad = 0) => a.x0 < b.x1 + pad && a.x1 > b.x0 - pad && a.y0 < b.y1 + pad && a.y1 > b.y0 - pad;
const inside = (q, x, y) => x > q.x0 && x < q.x1 && y > q.y0 && y < q.y1;
const around = (x, y, a, b) => ({ x0: x - a / 2, x1: x + a / 2, y0: y - b / 2, y1: y + b / 2 });

/** 지도의 한 축을 거리(m)로 바꾸는 자 [지도 → m, m → 지도]. bands = 이 축을 가로지르는 길들 { at, w, sw, lanes }, apart = 떨어뜨릴 두 자리 { from, to, least m } (자리는 지도 단위) */
function rulerOf(bands, apart = []) {
  const real = new Map(bands.flatMap((b) => [[b.at, WALK], [b.at + b.w, roadOf(b.lanes).width], [b.at + b.w + b.sw, WALK]])); // 그 자리에서 끝나는 인도·찻길의 실제 너비
  const marks = [[0, 0]];
  for (const u of [...new Set([...bands.map((b) => b.at - b.sw), ...real.keys(), ...apart.flatMap((a) => [a.from, a.to])])].sort((p, q) => p - q)) {
    const [v, m] = marks.at(-1); marks.push([u, Math.max(m + (real.get(u) ?? (u - v) * U), ...apart.filter((a) => a.to === u).map((a) => marks.find((q) => q[0] === a.from)[1] + a.least))]);
  }
  const read = (from, to, slope) => (x) => { let i = marks.length - 1; while (i > 0 && marks[i][from] > x) i -= 1; const m0 = marks[i]; const m1 = marks[i + 1]; return m0[to] + (x - m0[from]) * (m1 ? (m1[to] - m0[to]) / (m1[from] - m0[from]) : slope); };
  return [read(0, 1, U), read(1, 0, 1 / U)];
}

/** 정류장과 같은 큰길의 횡단보도 사이: 버스 앞(또는 뒤)이 횡단보도에서 STOP.clear만큼 떨어지게 (지도의 x축) */
function roomForBus(map, bands) {
  const node = new Map(map.nodes.map((n) => [n.id, n])); const hs = map.roads.filter(isH);
  return Object.values({ ...map.places.stops, ...map.places.closedStops }).map((id) => node.get(id)).flatMap((s) => {
    const road = hs.map((r) => [r, Math.abs(s.y - r.y - r.h / 2)]).sort((a, b) => a[1] - b[1])[0][0]; const k = s.y > road.y + road.h / 2 ? 1 : -1;
    return map.edges.filter((e) => e.kind === 'crosswalk').map((e) => [node.get(e.a), node.get(e.b)]).filter(([a, b]) => a.x === b.x && (a.y - road.y) * (b.y - road.y) < 0).map(([{ x }]) => {
      const band = bands.find((b) => x > b.at - b.sw && x < b.at + b.w + b.sw); const west = x < s.x; // 사거리의 횡단보도는 인도 띠 전체, 길 가운데의 횡단보도는 그 자리에서 반 너비
      const edge = !band ? x : west ? (x > band.at ? band.at + band.w + band.sw : band.at) : x < band.at ? band.at - band.sw : band.at + band.w;
      const least = STOP.clear + (band ? 0 : ZEBRA.half) + (west === k > 0 ? BUS.length - STOP.nose : STOP.nose); return west ? { from: edge, to: s.x, least } : { from: s.x, to: edge, least };
    });
  });
}

export function planTown(map) {
  const bands = (h) => map.roads.filter((r) => isH(r) === h).map((r) => ({ at: h ? r.y : r.x, w: h ? r.h : r.w, sw: r.sidewalk ?? 44, lanes: r.lanes ?? 2 }));
  const [X, mapX] = rulerOf(bands(false), roomForBus(map, bands(false))); const [Y, mapY] = rulerOf(bands(true));
  /** 지도의 점 → 거리의 점 (onMap = 거꾸로) */
  const place = (p) => ({ x: X(p.x), y: Y(p.y) }); const onMap = (p) => ({ x: mapX(p.x), y: mapY(p.y) });
  const W = X(map.size.w); const H = Y(map.size.h); const at = new Map(map.nodes.map((n) => [n.id, place(n)]));

  const roads = map.roads.map((r) => {
    const h = isH(r); const q = { id: r.id, name: r.name, h, lanes: r.lanes ?? 2, section: roadOf(r.lanes ?? 2), x0: X(r.x), x1: X(r.x + r.w), y0: Y(r.y), y1: Y(r.y + r.h) };
    if (h) { if (r.x <= 0) q.x0 = -OUT; if (r.x + r.w >= map.size.w) q.x1 = W + OUT; } else { if (r.y <= 0) q.y0 = -OUT; if (r.y + r.h >= map.size.h) q.y1 = H + OUT; }
    const mid = h ? (q.y0 + q.y1) / 2 : (q.x0 + q.x1) / 2;
    /** 단면의 자리(roadOf) → 동네의 자리: 동쪽·남쪽으로 가는 차의 오른쪽이 + */
    q.across = (p) => (h ? mid + p : mid - p); q.mid = mid; q.span = h ? [q.x0, q.x1] : [q.y0, q.y1];
    return q;
  });
  const hs = roads.filter((r) => r.h); const vs = roads.filter((r) => !r.h);
  const crossOf = (r) => (r.h ? vs : hs).map((q) => ({ id: q.id, from: q.h ? q.y0 : q.x0, to: q.h ? q.y1 : q.x1 })); // 이 길을 가로지르는 길들
  const side = (r) => (r.h ? { x0: r.x0, x1: r.x1, y0: r.y0 - WALK, y1: r.y1 + WALK } : { x0: r.x0 - WALK, x1: r.x1 + WALK, y0: r.y0, y1: r.y1 });

  // ── 횡단보도: along = 사람이 건너는 축, from·to = 양쪽 연석, c = 가운데 줄 ──
  const crossings = map.edges.filter((e) => e.kind === 'crosswalk').map((e) => {
    const a = at.get(e.a); const b = at.get(e.b); const along = Math.abs(a.x - b.x) > Math.abs(a.y - b.y) ? 'x' : 'y'; const mid = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
    const r = roads.find((q) => (along === 'x' ? !q.h : q.h) && inside(q, mid.x, mid.y));
    return r && { id: e.id, a, b, along, road: r, signal: e.signalId ?? null, half: ZEBRA.half, from: along === 'x' ? r.x0 : r.y0, to: along === 'x' ? r.x1 : r.y1, c: along === 'x' ? mid.y : mid.x };
  }).filter(Boolean);

  // ── 땅의 높이: 찻길 0, 인도 CURB, 횡단보도 앞은 비탈로 낮아짐 ──
  const ends = crossings.flatMap((c) => [[c.from, -1], [c.to, 1]].map(([curb, out]) => ({ along: c.along, curb, out, c: c.c })));
  const dipAt = (x, y) => { let most = 0; for (const e of ends) { const [p, q] = e.along === 'x' ? [x, y] : [y, x]; const deep = (p - e.curb) * e.out; if (deep > -.001) most = Math.max(most, 1 - Math.max(deep / ZEBRA.ramp, (Math.abs(q - e.c) - ZEBRA.half) / FLARE)); } return most; };
  const heightAt = (x, y) => (roads.some((r) => inside(r, x, y)) ? 0 : CURB - (CURB - LOW) * dipAt(x, y));

  // ── 땅: 찻길 / 인도 / 턱을 낮춘 곳 / 집터 ──
  const cuts = (list, a, b, k0, k1, more = []) => [...new Set([a, b, ...more, ...list.flatMap((r) => [r[k0] - WALK, r[k0], r[k1], r[k1] + WALK])])].sort((p, q) => p - q);
  const [ramp, wide] = [ZEBRA.ramp, ZEBRA.half + FLARE]; const dipCuts = (axis) => crossings.flatMap((c) => (c.along === axis ? [c.from - ramp, c.to + ramp] : [c.c - wide, c.c + wide]));
  const gx = cuts(vs, -OUT, W + OUT, 'x0', 'x1', dipCuts('x')); const gy = cuts(hs, -OUT, H + OUT, 'y0', 'y1', dipCuts('y'));
  const kindAt = (x, y) => (roads.some((r) => inside(r, x, y)) ? 'road' : roads.some((r) => inside(side(r), x, y)) ? (dipAt(x, y) > 0 ? 'ramp' : 'walk') : 'block');
  const ground = [];
  for (let j = 0; j + 1 < gy.length; j += 1) {
    let run = null;
    for (let i = 0; i + 1 < gx.length; i += 1) {
      const kind = kindAt((gx[i] + gx[i + 1]) / 2, (gy[j] + gy[j + 1]) / 2);
      if (run?.kind === kind) run.x1 = gx[i + 1]; else { run = { kind, x0: gx[i], x1: gx[i + 1], y0: gy[j], y1: gy[j + 1] }; ground.push(run); }
    }
  }
  const free = (list, bps, k0, k1) => bps.slice(1).map((b, i) => [bps[i], b]).filter(([a, b]) => { const m = (a + b) / 2; return !list.some((r) => m > r[k0] - WALK && m < r[k1] + WALK); });
  const blocks = free(vs, cuts(vs, -OUT, W + OUT, 'x0', 'x1'), 'x0', 'x1').flatMap(([x0, x1]) => free(hs, cuts(hs, -OUT, H + OUT, 'y0', 'y1'), 'y0', 'y1').map(([y0, y1]) => ({ x0, x1, y0, y1, w: x0 > -OUT, e: x1 < W + OUT, n: y0 > -OUT, s: y1 < H + OUT })));

  // ── 보행 신호등: 건널목 양 끝에서 건너편 사람을 봄 ──
  const poles = crossings.filter((c) => c.signal).flatMap((c) => {
    const other = (c.along === 'x' ? hs : vs).map((r) => r.mid).sort((p, q) => Math.abs(p - c.c) - Math.abs(q - c.c))[0] ?? c.c;
    const off = c.c + (Math.sign(c.c - other) || 1) * (c.half + .5);
    return [[c.from - .55, 1], [c.to + .55, -1]].map(([p, look]) => ({ signal: c.signal, x: c.along === 'x' ? p : off, y: c.along === 'x' ? off : p, along: c.along, look }));
  });

  // ── 정류장: 버스는 표지판을 STOP.nose만큼 지나서 섬. k = 버스가 가는 쪽 (1 동쪽, -1 서쪽), 인도 안쪽도 같은 부호 ──
  const nearH = (p) => hs.map((r) => ({ r, d: p.y < r.mid ? r.y0 - p.y : p.y - r.y1 })).sort((a, b) => a.d - b.d)[0].r;
  const stops = Object.entries({ ...map.places.stops, ...map.places.closedStops }).map(([id, node]) => {
    const p = at.get(node); const road = nearH(p); const k = p.y > road.mid ? 1 : -1; const curb = k > 0 ? road.y1 : road.y0; const nose = p.x + k * STOP.nose; const tail = nose - k * BUS.length; const [near, far] = [curb - k * STOP.gap, curb - k * (STOP.gap + BUS.width)];
    return {
      id, node, x: p.x, y: p.y, k, curb, road, closed: Boolean(map.places.closedStops?.[id]),
      pole: { x: p.x + k * 3.2, y: curb + k * .5 }, hut: { x: p.x, y: curb + k * 3.1, w: 6.2, d: 1.7 }, wait: { x: p.x + k * STOP.wait, y: curb + k * STOP.back },
      bus: { x0: Math.min(nose, tail), x1: Math.max(nose, tail), y0: Math.min(near, far), y1: Math.max(near, far) }, bay: [Math.min(nose + k * 4, tail - k * 5), Math.max(nose + k * 4, tail - k * 5)],
    };
  });

  // ── 길 위의 선·정지선·연석·물길 ──
  const lines = []; const curbs = []; const gutters = []; const stopLines = []; const back = ZEBRA.clear + ZEBRA.stop;
  for (const r of roads) {
    const cross = crossOf(r); const mine = crossings.filter((c) => c.road === r); const [k0, k1] = r.span; const bandsOf = mine.map((c) => [c.c - c.half, c.c + c.half]);
    const put = (kind, a, b, p, q) => { const [c, d] = [Math.min(r.across(p), r.across(q)), Math.max(r.across(p), r.across(q))]; lines.push(r.h ? { kind, x0: a, x1: b, y0: c, y1: d } : { kind, x0: c, x1: d, y0: a, y1: b }); };
    const line = (kind, a, b, p) => put(kind, a, b, p - LINE / 2, p + LINE / 2);
    for (const [a, b] of cut(k0, k1, [...cross.map((c) => [c.from - WALK, c.to + WALK]), ...bandsOf])) for (const p of r.section.center) line('gold', a, b, p); // 중앙선은 횡단보도 바로 앞까지
    for (const [a, b] of cut(k0, k1, [...cross.map((c) => [c.from - WALK - back, c.to + WALK + back]), ...bandsOf.map(([p, q]) => [p - back, q + back])])) { // 차로 점선은 정지선까지
      for (const p of r.section.dashes) for (let s = a + 1; s + DASH.on < b; s += DASH.step) line('white', s, s + DASH.on, p);
    }
    for (const p of r.section.edges) { // 길 가장자리 선: 버스가 서는 곳에서는 끊김
      const bays = stops.filter((s) => s.road === r && Math.sign(r.across(p) - r.mid) === s.k).map((s) => s.bay);
      for (const [a, b] of cut(k0, k1, [...cross.map((c) => [c.from - WALK, c.to + WALK]), ...bandsOf, ...bays])) line('white', a, b, p);
    }
    for (const dir of [1, -1]) for (const c of mine) { // 정지선: 횡단보도 앞, 사거리를 지나서 있는 횡단보도면 그 사거리 앞. at = 차 앞 끝이 서는 자리, clear = 그 횡단보도들을 다 지난 자리 (차가 가는 쪽으로 잰 수)
      const met = cross.find((q) => { const gap = dir > 0 ? c.c - q.to : q.from - c.c; return gap > 0 && gap < WALK; });
      const start = met ? (dir > 0 ? met.from - WALK : -met.to - WALK) : dir * c.c - c.half; const stop = start - ZEBRA.clear; const clear = dir * c.c + c.half;
      const same = stopLines.find((l) => l.road === r && l.dir === dir && Math.abs(l.paint[1] - stop) < .01);
      if (same) { same.crossings.push(c); same.met ??= met?.id ?? null; same.clear = Math.max(same.clear, clear); } else stopLines.push({ road: r, dir, at: stop - ZEBRA.stop - .5, paint: [stop - ZEBRA.stop, stop], clear, crossings: [c], met: met?.id ?? null });
    }
    for (const l of stopLines.filter((q) => q.road === r)) { const [a, b] = l.dir > 0 ? l.paint : [-l.paint[1], -l.paint[0]]; put('white', a, b, l.dir * .3, l.dir * (r.section.half - EDGE)); }
    for (const s of [-1, 1]) {
      const edge = r.across(s * r.section.half); const toRoad = Math.sign(r.mid - edge); const run = cut(k0, k1, cross.map((c) => [c.from, c.to]));
      for (const [a, b] of run) {
        const stone = (p, q, up0, up1) => { if (q - p > .01) curbs.push({ h: r.h, at: edge, toRoad, from: p, to: q, up0, up1 }); }; // up0·up1 = 양 끝의 높이
        for (const [p, q] of cut(a, b, bandsOf.map(([m, n]) => [m - FLARE, n + FLARE]))) stone(p, q, CURB, CURB);
        for (const [p, q] of bandsOf) if (p < b && q > a) { stone(Math.max(a, p - FLARE), p, CURB, LOW + .015); stone(p, q, LOW + .015, LOW + .015); stone(q, Math.min(b, q + FLARE), LOW + .015, CURB); }
        const inner = edge + toRoad * GUTTER; const [c, d] = [Math.min(edge, inner), Math.max(edge, inner)]; for (const [p, q] of cut(a, b, bandsOf)) gutters.push(r.h ? { x0: p, x1: q, y0: c, y1: d } : { x0: c, x1: d, y0: p, y1: q });
      }
    }
  }

  // ── 우리 집·회사 (골목 끝의 건물) ──
  const lots = []; const yards = []; const gardens = []; const kept = []; // kept = 비워 둘 자리
  const inner = map.places.company ? [['company', map.places.company]] : []; if (map.places.home) inner.push(['home', map.places.home]);
  const main = (b) => map.buildings.find((x) => x[b]);
  for (const [what, id] of inner) {
    const n = at.get(id); const gates = map.edges.filter((e) => e.kind === 'alley' && (e.a === id || e.b === id)).map((e) => at.get(e.a === id ? e.b : e.a)); if (!gates.length) continue;
    const b = main(what); const pic = b?.art ?? b?.kind ?? 'villa'; const w = FRONT[pic] ?? 10;
    const g = gates[0]; const dir = Math.abs(g.x - n.x) > Math.abs(g.y - n.y) ? { x: Math.sign(g.x - n.x), y: 0 } : { x: 0, y: Math.sign(g.y - n.y) }; // 문이 보는 쪽 = 골목 어귀 쪽
    const block = blocks.find((q) => inside(q, n.x, n.y)) ?? blocks[0];
    if (gates.length > 1) { // 앞뒤로 길이 난 아파트 단지: 길 양옆에 한 동씩
      const depth = Math.min(6.4, block.y1 - block.y0 - 5); const front = n.y + .8;
      for (const s of [-1, 1]) lots.push({ pic, w, depth, x: n.x + s * (w / 2 + 2.5), y: front, face: 's', both: true, name: b?.name, mark: what, id: b?.id });
      kept.push({ x0: n.x - w - 3.2, x1: n.x + w + 3.2, y0: block.y0, y1: block.y1 }); yards.push({ x0: n.x - w - 3, x1: n.x + w + 3, y0: block.y0, y1: block.y1 });
      for (const [x, y] of [[-w - .8, 5.2], [w + .8, 5.2], [-5.4, 5.6], [5.4, 5.6]]) gardens.push({ x: n.x + x, y: front + y, h: 5.7, pit: true });
      continue;
    }
    const px = n.x - dir.x * .9; const py = n.y - dir.y * .9; const room = dir.x ? (dir.x > 0 ? n.x - block.x0 : block.x1 - n.x) : dir.y > 0 ? n.y - block.y0 : block.y1 - n.y;
    const depth = Math.max(4, Math.min(8, room - 1.2));
    lots.push({ pic, w, depth, x: px, y: py, face: dir.y > 0 ? 's' : dir.y < 0 ? 'n' : dir.x > 0 ? 'e' : 'w', name: b?.name, mark: what, id: b?.id });
    const half = w / 2 + 2.4;
    const plaza = dir.x ? { x0: dir.x > 0 ? px - depth - .5 : block.x0, x1: dir.x > 0 ? block.x1 : px + depth + .5, y0: py - half, y1: py + half } : { x0: px - half, x1: px + half, y0: dir.y > 0 ? py - depth - .5 : block.y0, y1: dir.y > 0 ? block.y1 : py + depth + .5 };
    kept.push(plaza); yards.push(plaza);
    const reach = dir.x ? Math.abs(g.x - n.x) : Math.abs(g.y - n.y); // 광장 양옆의 나무 (pit = 돌바닥에 낸 흙 자리)
    for (const s of [-1, 1]) for (const t of [.35, .8]) gardens.push({ ...(dir.x ? { x: n.x + dir.x * reach * t, y: py + s * (half - 1.9) } : { x: px + s * (half - 1.9), y: n.y + dir.y * reach * t }), h: 5.6, pit: true });
  }

  // ── 이름 있는 건물: 지도에서 가장 가까운 길을 보고 섬 ──
  const box = (l) => (l.face === 's' ? { x0: l.x - l.w / 2, x1: l.x + l.w / 2, y0: l.y - l.depth, y1: l.y } : l.face === 'n' ? { x0: l.x - l.w / 2, x1: l.x + l.w / 2, y0: l.y, y1: l.y + l.depth }
    : l.face === 'e' ? { x0: l.x - l.depth, x1: l.x, y0: l.y - l.w / 2, y1: l.y + l.w / 2 } : { x0: l.x, x1: l.x + l.depth, y0: l.y - l.w / 2, y1: l.y + l.w / 2 });
  const deep = (q) => Math.min(7, (q.y1 - q.y0) / 2 - .5);
  const stand = (q, face, along) => (face === 's' ? { x: along, y: q.y1 - SETBACK } : face === 'n' ? { x: along, y: q.y0 + SETBACK } : face === 'e' ? { x: q.x1 - SETBACK, y: along } : { x: q.x0 + SETBACK, y: along });
  const parks = [];
  for (const b of map.buildings) {
    if (b.home || b.company) continue;
    const [bx0, bx1, by0, by1] = [X(b.x), X(b.x + b.w), Y(b.y), Y(b.y + b.h)]; const cx = (bx0 + bx1) / 2; const cy = (by0 + by1) / 2; const q = blocks.find((k) => inside(k, cx, cy)); if (!q) continue;
    const bigRoad = (face) => hs.some((r) => r.lanes >= 4 && ((face === 's' && Math.abs(r.y0 - WALK - q.y1) < .1) || (face === 'n' && Math.abs(r.y1 + WALK - q.y0) < .1))); // 큰길 쪽을 먼저 봄
    const face = [['s', q.s, q.y1 - by1], ['n', q.n, by0 - q.y0], ['e', q.e, q.x1 - bx1], ['w', q.w, bx0 - q.x0]].filter((g) => g[1]).map((g) => [g[0], g[2] - (bigRoad(g[0]) ? 3 : 0)]).sort((p, r) => p[1] - r[1])[0]?.[0]; if (!face) continue;
    const pic = b.art ?? b.kind;
    if (pic === 'park') { const p = { x0: Math.max(q.x0, bx0), x1: Math.min(q.x1, bx1), y0: Math.max(q.y0, face === 'n' ? q.y0 : Y(b.y - 40)), y1: Math.min(q.y1, face === 's' ? q.y1 : Y(b.y + b.h + 40)), face, name: b.name }; parks.push(p); kept.push(p); continue; }
    const w = FRONT[pic] ?? 9; const flat = face === 'n' || face === 's'; const depth = flat ? Math.max(4, deep(q)) : Math.min(7, (q.x1 - q.x0) / 2 - .5);
    const along = flat ? Math.min(Math.max(cx, q.x0 + w / 2 + .2), q.x1 - w / 2 - .2) : Math.min(Math.max(cy, q.y0 + w / 2 + .2), q.y1 - w / 2 - .2);
    for (const shift of [0, 2, -2, 4, -4, 7, -7, 10, -10]) {
      const l = { pic, w, depth, face, name: b.name, id: b.id, trap: b.trap, ...stand(q, face, along + shift) }; const k = box(l); if (k.x0 < q.x0 - .1 || k.x1 > q.x1 + .1 || k.y0 < q.y0 - .1 || k.y1 > q.y1 + .1) continue;
      if (!kept.some((z) => hits(k, z)) && !lots.some((z) => hits(k, box(z)))) { lots.push(l); break; }
    }
  }

  // ── 나머지 길가: 이름 없는 집들로 이어 줌 ──
  const fences = [];
  for (const s of stops) { // 정류장 쉼터 뒤: 가게 문을 막지 않게 낮은 담과 나무 (이름 있는 건물 앞이면 그대로)
    const z = around(s.x, s.curb + s.k * (WALK + 4), s.hut.w + .6, 8); if (lots.some((l) => hits(box(l), z))) continue;
    kept.push(z); fences.push({ face: s.k > 0 ? 'n' : 's', x: s.x, y: s.curb + s.k * (WALK + SETBACK), w: s.hut.w }); gardens.push({ x: s.x, y: s.curb + s.k * (WALK + 3.6), h: 5.7 });
  }
  const rnd = dice(map.id.length * 97 + 5); const used = new Set(map.buildings.filter((b) => b.company || b.trap).map((b) => b.art ?? b.kind)); const fill = FILL.filter((p) => !used.has(p)); let turn = Math.floor(rnd() * fill.length); const least = Math.min(...fill.map((p) => FRONT[p]));
  for (const q of blocks) for (const [face, on] of [['s', q.s], ['n', q.n], ['e', q.e], ['w', q.w]]) {
    if (!on) continue;
    const flat = face === 'n' || face === 's'; const row = Math.max(4, deep(q)); const depth = flat ? row : Math.min(7, (q.x1 - q.x0) / 2 - .5);
    const from = flat ? q.x0 : q.y0 + (q.n ? row + 1.2 : 0); const to = flat ? q.x1 : q.y1 - (q.s ? row + 1.2 : 0); if (to - from < 6) continue;
    const strip = (a, b) => box({ face, depth, w: b - a, ...stand(q, face, (a + b) / 2) });
    const wall = (a, b) => { // 담과 그 뒤의 나무
      if (b - a > 1.6) fences.push({ face, ...stand(q, face, (a + b) / 2), w: b - a - .3 });
      if (b - a > 4.3) gardens.push({ x: flat ? (a + b) / 2 : face === 'e' ? q.x1 - 3.6 : q.x0 + 3.6, y: flat ? (face === 's' ? q.y1 - 3.6 : q.y0 + 3.6) : (a + b) / 2, h: 5.7 });
    };
    const taken = [...kept, ...lots.map(box)].filter((k) => hits(k, strip(from, to))).map((k) => (flat ? [k.x0 - .5, k.x1 + .5] : [k.y0 - .5, k.y1 + .5]));
    for (const [a, b] of cut(from, to, taken)) {
      let p = a + .3; const row2 = []; // 같은 집이 나란히 서지 않게
      while (b - p > least) {
        const order = fill.map((_, i) => fill[(turn + i) % fill.length]).filter((x) => FRONT[x] <= b - p - .2); turn += 1;
        const pic = order.find((x) => !row2.slice(-2).includes(x)) ?? order[0] ?? null; if (!pic) break; row2.push(pic);
        const w = FRONT[pic]; lots.push({ pic, w, depth, face, ...stand(q, face, p + w / 2) }); p += w + .5 + rnd() * 1.1;
      }
      wall(p, b);
    }
  }

  // ── 가로등·꽃 화분·길 이름·공사 울타리 ──
  const busy = [...stops.flatMap((s) => [{ x: s.x, y: s.y, r: 6.5 }, { ...s.wait, r: 3 }]), ...crossings.flatMap((c) => [c.a, c.b].map((p) => ({ x: p.x, y: p.y, r: 4.2 }))), ...map.edges.filter((e) => e.kind === 'alley').flatMap((e) => [at.get(e.a), at.get(e.b)].map((p) => ({ x: p.x, y: p.y, r: 3.6 })))];
  const lamps = []; const pots = [];
  for (const r of roads) for (const s of [-1, 1]) {
    const edge = r.mid + s * r.section.half; const spots = cut(r.span[0] + 3, r.span[1] - 3, crossOf(r).map((c) => [c.from - WALK - 1, c.to + WALK + 1]));
    for (const [a, b] of spots) {
      let i = 0;
      for (let p = a + 3; p < b - 2; p += 4.6, i += 1) {
        const spot = r.h ? { x: p, y: edge + s * .62 } : { x: edge + s * .62, y: p }; if (busy.some((q) => Math.hypot(q.x - spot.x, q.y - spot.y) < q.r)) continue;
        const hides = lots.some((l) => l.name && Math.hypot(l.x - spot.x, l.y - spot.y) < 6 && Math.abs(r.h ? l.x - p : l.y - p) < l.w * .3); // 가게 간판을 가리는 자리
        if (i % 4 === 1 && !hides) lamps.push({ ...spot, turn: r.h ? (s < 0 ? 's' : 'n') : s < 0 ? 'e' : 'w', ...(r.lanes >= 4 ? LAMP.main : LAMP.side) }); else if (i % 2 === 0) pots.push({ ...spot, h: r.h, tone: i % 3 });
      }
    }
  }
  const nook = WALK - .4; // 길 이름 기둥: 모퉁이 안쪽 (점자블록과 건너는 길을 비켜서)
  const signs = hs.flatMap((h) => vs.flatMap((v) => [{ x: v.x0 - nook, y: h.y0 - nook, h: h.name, v: v.name }, { x: v.x1 + nook, y: h.y1 + nook, h: h.name, v: v.name }]));
  const thin = [...poles, ...lamps, ...signs, ...stops.map((s) => s.pole)]; const off = (q, t) => Math.hypot(Math.max(q.x0 - t.x, 0, t.x - q.x1), Math.max(q.y0 - t.y, 0, t.y - q.y1));
  for (const [i, t] of gardens.entries()) { // 나무: 기둥에서 비켜, 인도로 나오지 않게 제 집터 안에
    t.kind = i % 3 === 1 ? 'fringe' : 'tree'; const wide = CROWN[t.kind];
    for (const p of thin) { const d = Math.hypot(t.x - p.x, t.y - p.y); if (d < wide) { t.x = p.x + ((t.x - p.x) * wide) / (d || 1); t.y = p.y + ((t.y - p.y) * wide) / (d || 1); } }
    const q = blocks.reduce((a, b) => (off(b, t) < off(a, t) ? b : a)); t.x = Math.min(q.x1 - 1.3, Math.max(q.x0 + 1.3, t.x)); t.y = Math.min(q.y1 - 1.3, Math.max(q.y0 + 1.3, t.y));
  }
  /** 막힌 횡단보도의 울타리: 찻길이 아니라 양쪽 인도 끝에 */
  const barriers = (ids) => crossings.filter((c) => ids.includes(c.id)).flatMap((c) => [c.from - .5, c.to + .5].map((p) => ({ along: c.along, x: c.along === 'x' ? p : c.c, y: c.along === 'x' ? c.c : p })));
  return { size: { w: W, h: H, out: OUT }, place, onMap, heightAt, roads, ground, blocks, crossings, poles, lines, stopLines, gutters, curbs, lots: lots.map((l) => ({ ...l, box: box(l) })), yards, parks, gardens, fences, stops, lamps, pots, signs, barriers, at };
}

/** 두 점 사이를 가로막는 건물인가 (카메라와 나 사이의 건물은 잠깐 감춤) */
export function between(a, b, k, pad = .4) {
  const x0 = k.x0 - pad; const x1 = k.x1 + pad; const y0 = k.y0 - pad; const y1 = k.y1 + pad; const dx = b.x - a.x; const dy = b.y - a.y; let t0 = 0; let t1 = 1;
  for (const [p, q] of [[-dx, a.x - x0], [dx, x1 - a.x], [-dy, a.y - y0], [dy, y1 - a.y]]) { if (Math.abs(p) < 1e-9) { if (q < 0) return false; } else { const t = q / p; if (p < 0) { if (t > t1) return false; if (t > t0) t0 = t; } else { if (t < t0) return false; if (t < t1) t1 = t; } } }
  return t0 <= t1;
}
