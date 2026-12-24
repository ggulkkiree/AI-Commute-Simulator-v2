import { signBox, signLines, stopLabelBox } from '../../engine/signLines.js';
import { useMemo, useState } from 'react';
import './mapView.css';

// 누를 수 있는 지점 하나 — 터치·마우스(click)와 키보드·스위치(Enter·Space) 모두 같은 이동
// SVG 요소는 브라우저마다 outline이 안 보일 수 있어 초점 링을 직접 그림
function TapNode({ n, onPress, next = false }) {
  const [focused, setFocused] = useState(false);
  const onKeyDown = (e) => {
    if (e.key !== 'Enter' && e.key !== ' ' && e.key !== 'Spacebar') return;
    e.preventDefault();
    if (e.repeat) return;
    onPress();
  };
  return (
    <g
      className={`map-view__tap ${next ? 'is-next' : ''}`}
      transform={`translate(${n.x}, ${n.y})`}
      onClick={onPress}
      onKeyDown={onKeyDown}
      onFocus={(e) => {
        // 손가락으로 눌러 생긴 초점에는 링을 그리지 않음 (키보드·스위치 초점만)
        let visible = true;
        try { visible = e.currentTarget.matches(':focus-visible'); } catch { /* 옛 브라우저: 항상 표시 */ }
        setFocused(visible);
      }}
      onBlur={() => setFocused(false)}
      tabIndex={0}
      role="button"
      aria-label={`${n.label ?? '이 지점'}까지 걷기`}
    >
      <circle r="58" fill="rgba(255,255,255,.001)" />
      {focused && <circle r="34" fill="none" stroke="#1d2433" strokeWidth="6" />}
      {focused && <circle r="34" fill="none" stroke="#ffd36b" strokeWidth="3" />}
      <circle className="map-view__tap-ring" r="30" fill="rgba(255,157,58,.3)" />
      <circle r="23" fill="#fff" stroke="#e56f00" strokeWidth="7" data-spot={next ? 'walk-next' : undefined} />
      <circle r="8" fill="#e56f00" />
    </g>
  );
}

// 위에서 내려다본 넓은 동네 지도 (SVG, 지도 단위 1600×900)
// 동네 배치는 실제처럼, 인도·횡단보도·간판·캐릭터는 도식적으로 크게 (M4 검토)
// 그리기 층: 땅 → 인도 띠(연석) → 차도 → 차선·정지선 → 횡단보도 → 골목 → 건물(그림자·지붕·간판) → 나무 → 정류장 쉘터·표지 → 신호등 → 안내 → 캐릭터
// props:
//   map          지도 데이터 (roads[].sidewalk = 인도 띠 폭, lanes = 차로 수)
//   stops        정류장 데이터 (이름·방면)
//   signalState  { [signalId]: { phase: 'green'|'flash'|'red', remain } }
//   character    { x, y } | null, characterImg
//   targetNodeId 목적지 노드 (가 수준: 목적지 표시)
//   footsteps    [nodeId...] 발자국 화살표 (다 수준)
//   tapNodes     [nodeId...] 누를 수 있는 다음 교차점 (가까운 지점 누르기)
//   nextNodeId   그중 목적지로 가는 다음 교차점 (처음 배우기의 해봇이 가리킴: data-spot="walk-next")
//   onTapNode(nodeId)
//   blocked      막힌 길 id (공사)
// 건물·나무 그림 (2026-12-22, 나노바나나 → scripts/avatar/cut_map_art.py): [가로, 세로]
const ART = { apartment: [246, 302], shop: [257, 236], store: [281, 217], pharmacy: [238, 209], public: [285, 230], bank: [280, 257], park: [282, 236],
  bakery: [287, 215], cafe: [289, 229], library: [300, 238], community: [303, 203], villa: [279, 269] }; // 버스 안 '내릴 곳' 그림과 같은 건물 (지도 자료의 art)
const URL0 = import.meta.env?.BASE_URL ?? '/';
const artUrl = (k) => `${URL0}town/map/${k}.webp`;
const isH = (r) => r.w > r.h;

/** 공사로 막힌 횡단보도: 줄무늬 가림막 + 고깔 (글을 못 읽어도 막힌 길인 줄 알게) */
const STRIPE = [-62, -34, -6, 22, 50];
function RoadWork({ x, y }) {
  const cone = (cx) => (
    <g key={cx} transform={`translate(${cx}, 26)`}>
      <path d="M-15 14h30v6h-30z" fill="#c94f12" /><path d="M-9 14L-3-16h6L9 14z" fill="#f2701d" /><path d="M-6.500 1h13l1.500 7h-16z" fill="#fff" />
    </g>
  );
  return (
    <g transform={`translate(${x}, ${y})`} className="map-view__work">
      <ellipse cx="0" cy="44" rx="78" ry="10" fill="rgba(30,34,44,.35)" />
      <path d="M-50-26v66M50-26v66" stroke="#59616e" strokeWidth="8" strokeLinecap="round" />
      {[-34, -4].map((by) => (
        <g key={by} transform={`translate(0, ${by})`}>
          <clipPath id={`rw${by}`}><rect x="-68" y="0" width="136" height="22" rx="5" /></clipPath>
          <rect x="-68" y="0" width="136" height="22" rx="5" fill="#fff" />
          <g clipPath={`url(#rw${by})`}>{STRIPE.map((sx) => <path key={sx} d={`M${sx} 22l12-22h14l-12 22z`} fill="#f2701d" />)}</g>
          <rect x="-68" y="0" width="136" height="22" rx="5" fill="none" stroke="#8a4a16" strokeWidth="2.500" />
        </g>
      ))}
      {cone(-88)}{cone(88)}
      <circle cx="-50" cy="-44" r="8" fill="#ffcf3f" stroke="#a86b00" strokeWidth="2" /><circle cx="50" cy="-44" r="8" fill="#ffcf3f" stroke="#a86b00" strokeWidth="2" />
    </g>
  );
}

// 가로·세로 도로가 겹치는 교차로 사각형
function intersectionsOf(roads) {
  const out = [];
  for (const a of roads.filter(isH)) for (const b of roads.filter((r) => !isH(r))) {
    const x0 = Math.max(a.x, b.x); const x1 = Math.min(a.x + a.w, b.x + b.w);
    const y0 = Math.max(a.y, b.y); const y1 = Math.min(a.y + a.h, b.y + b.h);
    if (x0 < x1 && y0 < y1) out.push({ h: a, v: b, x0, x1, y0, y1 });
  }
  return out;
}

// 구간 [from,to]에서 막힌 구간들(교차로+횡단보도 자리)을 뺀 나머지
function openSpans(from, to, cuts) {
  const sorted = [...cuts].sort((p, q) => p[0] - q[0]);
  const spans = []; let cur = from;
  for (const [c0, c1] of sorted) { if (c0 > cur) spans.push([cur, Math.min(c0, to)]); cur = Math.max(cur, c1); }
  if (cur < to) spans.push([cur, to]);
  return spans;
}

function RoadMarkings({ road, crossings }) {
  const sw = road.sidewalk ?? 44;
  const els = [];
  if (isH(road)) {
    const cuts = crossings.filter((c) => c.h === road).map((c) => [c.v.x - sw, c.v.x + c.v.w + sw]);
    const cy = road.y + road.h / 2;
    for (const [x0, x1] of openSpans(road.x, road.x + road.w, cuts)) {
      if (road.lanes >= 4) {
        els.push(<line key={`c1${x0}`} x1={x0} y1={cy - 3} x2={x1} y2={cy - 3} className="map-view__center" />);
        els.push(<line key={`c2${x0}`} x1={x0} y1={cy + 3} x2={x1} y2={cy + 3} className="map-view__center" />);
        for (const ly of [road.y + road.h / 4, road.y + (road.h * 3) / 4]) els.push(<line key={`l${x0}-${ly}`} x1={x0} y1={ly} x2={x1} y2={ly} className="map-view__lane" />);
      } else els.push(<line key={`c${x0}`} x1={x0} y1={cy} x2={x1} y2={cy} className="map-view__center" />);
    }
    // 정지선: 우측 통행 — 서쪽에서 오는 차(아래 반쪽)는 교차로 서쪽에, 동쪽에서 오는 차(위 반쪽)는 동쪽에
    for (const c of crossings.filter((k) => k.h === road)) {
      els.push(<line key={`s1${c.v.x}`} x1={c.v.x - sw - 8} y1={cy + 4} x2={c.v.x - sw - 8} y2={road.y + road.h - 2} className="map-view__stopline" />);
      els.push(<line key={`s2${c.v.x}`} x1={c.v.x + c.v.w + sw + 8} y1={road.y + 2} x2={c.v.x + c.v.w + sw + 8} y2={cy - 4} className="map-view__stopline" />);
    }
  } else {
    const cuts = crossings.filter((c) => c.v === road).map((c) => [c.h.y - sw, c.h.y + c.h.h + sw]);
    const cx = road.x + road.w / 2;
    for (const [y0, y1] of openSpans(road.y, road.y + road.h, cuts)) {
      els.push(<line key={`c${y0}`} x1={cx} y1={y0} x2={cx} y2={y1} className="map-view__center" />);
    }
    // 북쪽에서 오는 차(서쪽 반쪽)는 교차로 북쪽에, 남쪽에서 오는 차(동쪽 반쪽)는 남쪽에
    for (const c of crossings.filter((k) => k.v === road)) {
      els.push(<line key={`s1${c.h.y}`} x1={road.x + 2} y1={c.h.y - sw - 8} x2={cx - 4} y2={c.h.y - sw - 8} className="map-view__stopline" />);
      els.push(<line key={`s2${c.h.y}`} x1={cx + 4} y1={c.h.y + c.h.h + sw + 8} x2={road.x + road.w - 2} y2={c.h.y + c.h.h + sw + 8} className="map-view__stopline" />);
    }
  }
  return <g>{els}</g>;
}

// 걷기 시작 그림(view)에서만: 지도 밖이 빈 풀밭으로 보이지 않게 끝에 닿은 길을 바깥으로 잇고, 이름 없는 집과 나무를 놓음
const OUT = 1400;
const NEAR = 264; // 화면 가득 걷기(bleed): 화면이 지도 밖으로 나갈 수 있는 만큼만 (engine/walkCam.js EDGES보다 조금 크게)
function carryOn(r, { w, h }, out) {
  if (isH(r)) { const x0 = r.x <= 0 ? -out : r.x; return { ...r, x: x0, w: (r.x + r.w >= w ? w + out : r.x + r.w) - x0 }; }
  const y0 = r.y <= 0 ? -out : r.y; return { ...r, y: y0, h: (r.y + r.h >= h ? h + out : r.y + r.h) - y0 };
}
const OUT_KINDS = ['shop', 'apartment', 'store', 'apartment', 'public'];
function outsideTown({ size: { w, h } }, roads) {
  const clear = (x, y) => roads.every((r) => { const m = (r.sidewalk ?? 44) + 12; return x + 80 < r.x - m || x - 80 > r.x + r.w + m || y + 12 < r.y - m || y - 130 > r.y + r.h + m; });
  const out = [];
  for (let y = -240; y < h + 700; y += 210) for (let x = -680; x < w + 760; x += 200) {
    if (x > -90 && x < w + 90 && y > -20 && y < h + 120) continue;
    if (clear(x, y)) out.push({ x, y, kind: OUT_KINDS[Math.abs(Math.round(x / 200) * 3 + Math.round(y / 210) * 2) % OUT_KINDS.length], tree: (Math.round(x / 200) + Math.round(y / 210)) % 3 === 0 });
  }
  return out;
}

// stopStyle: { [stopId]: { color, big } } — 정류장 카드 색 배지(다 수준 짝짓기)·큰 방면 글자(나 수준) (M6 검토, 길 건너편 고르기)
export default function MapView({ map, stops = [], signalState = {}, character = null, characterImg, targetNodeId = null, footsteps = [], tapNodes = [], nextNodeId = null, onTapNode, blocked = [], children, svgRef, stopStyle = {}, nearCrosswalks = [], view = null, bleed = false }) {
  const node = useMemo(() => new Map(map.nodes.map((n) => [n.id, n])), [map]);
  const wide = Boolean(view);
  const out = wide ? OUT : bleed ? NEAR : 0; // 지도 밖으로 길과 잔디를 잇는 만큼
  const roads = useMemo(() => (out ? map.roads.map((r) => carryOn(r, map.size, out)) : map.roads), [map, out]);
  const outside = useMemo(() => (wide ? outsideTown(map, roads) : []), [map, roads, wide]);
  const crossings = useMemo(() => intersectionsOf(roads), [roads]);
  const stopNodes = Object.entries({ ...map.places?.stops, ...map.places?.closedStops }).map(([stopId, nodeId]) => ({ stop: stops.find((s) => s.id === stopId), n: node.get(nodeId), stopId }));
  const blockedSet = new Set(blocked);
  const mainRoad = map.roads.find((r) => r.towardWest || r.towardEast) ?? map.roads.find(isH);
  // 걷기 시작 그림에서는 이름표를 갈 곳에만 (작은 글씨가 서로 가리지 않게): 갈 곳이 정류장이 아니면 거기서 가장 가까운 건물의 간판
  const goal = wide ? node.get(targetNodeId) : null;
  const goalStop = goal ? stopNodes.find(({ n }) => n === goal)?.stopId : null;
  const far = (b) => Math.hypot(Math.max(b.x - goal.x, 0, goal.x - b.x - b.w), Math.max(b.y - goal.y, 0, goal.y - b.y - b.h));
  const goalBuilding = goal && !goalStop ? [...map.buildings].sort((p, q) => far(p) - far(q))[0] : null;
  const zoom = wide ? 1.5 : 1;

  return (
    <svg ref={svgRef} className="map-view" viewBox={view ?? `0 0 ${map.size.w} ${map.size.h}`} preserveAspectRatio="xMidYMid meet" role="img" aria-label={`${map.name} 지도`}>
      <defs>
        <pattern id="mv-paving" width="22" height="22" patternUnits="userSpaceOnUse">
          <rect width="22" height="22" fill="#efe2cd" />
          <path d="M0 0H22M0 11H22M0 0V11M11 11V22" stroke="#dccbb0" strokeWidth="1.4" />
        </pattern>
        <pattern id="mv-grass" width="120" height="120" patternUnits="userSpaceOnUse">
          <rect width="120" height="120" fill="#a9cf83" />
          <g fill="#9ac475"><ellipse cx="28" cy="30" rx="26" ry="13" /><ellipse cx="92" cy="82" rx="30" ry="15" /></g>
          <g stroke="#7fb05d" strokeWidth="2.4" strokeLinecap="round" fill="none"><path d="M60 22l-3-8M63 22l1-9M66 22l5-7" /><path d="M20 94l-3-8M23 94l1-9M26 94l5-7" /></g>
          <circle cx="98" cy="28" r="2.8" fill="#fff" /><circle cx="50" cy="66" r="2.8" fill="#ffe08a" />
        </pattern>
        <linearGradient id="mv-shade" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#fff" stopOpacity=".2" /><stop offset="1" stopColor="#38502a" stopOpacity=".12" /></linearGradient>
        <filter id="mv-soft" x="-10%" y="-10%" width="130%" height="130%"><feGaussianBlur stdDeviation="4" /></filter>
      </defs>

      {/* 땅 */}
      <rect x={-out} y={-out} width={map.size.w + out * 2} height={map.size.h + out * 2} fill="url(#mv-grass)" />
      {!wide && <rect x={-out} y={-out} width={map.size.w + out * 2} height={map.size.h + out * 2} fill="url(#mv-shade)" />}

      {/* 인도 띠 (보도블록 + 바깥 경계) */}
      {roads.map((r) => {
        const sw = r.sidewalk ?? 44;
        return isH(r)
          ? <rect key={`sw-${r.id}`} x={r.x} y={r.y - sw} width={r.w} height={r.h + sw * 2} fill="url(#mv-paving)" stroke="#fbf5e9" strokeWidth="5" />
          : <rect key={`sw-${r.id}`} x={r.x - sw} y={r.y} width={r.w + sw * 2} height={r.h} fill="url(#mv-paving)" stroke="#fbf5e9" strokeWidth="5" />;
      })}

      {/* 차도 + 연석 */}
      {roads.map((r) => <rect key={`rd-${r.id}`} x={r.x} y={r.y} width={r.w} height={r.h} fill="#6b7280" />)}
      {roads.map((r) => (isH(r)
        ? <g key={`cb-${r.id}`}><line x1={r.x} y1={r.y} x2={r.x + r.w} y2={r.y} className="map-view__curb" /><line x1={r.x} y1={r.y + r.h} x2={r.x + r.w} y2={r.y + r.h} className="map-view__curb" /></g>
        : <g key={`cb-${r.id}`}><line x1={r.x} y1={r.y} x2={r.x} y2={r.y + r.h} className="map-view__curb" /><line x1={r.x + r.w} y1={r.y} x2={r.x + r.w} y2={r.y + r.h} className="map-view__curb" /></g>))}
      {/* 교차로 안은 차도색으로 다시 덮어 연석 선 지우기 */}
      {crossings.map((c, i) => <rect key={`ix${i}`} x={c.x0} y={c.y0} width={c.x1 - c.x0} height={c.y1 - c.y0} fill="#6b7280" />)}
      {roads.map((r) => <RoadMarkings key={`mk-${r.id}`} road={r} crossings={crossings} />)}

      {/* 방향 안내 (우측 통행) + 도로 이름 */}
      {mainRoad && !wide && (
        <>
          <text x={mainRoad.x + 70} y={mainRoad.y + mainRoad.h * 0.3} className="map-view__arrow">← {mainRoad.towardWest ?? '시청 방면'}</text>
          <text x={mainRoad.x + mainRoad.w - 70} y={mainRoad.y + mainRoad.h * 0.86} className="map-view__arrow" textAnchor="end">{mainRoad.towardEast ?? '중앙시장 방면'} →</text>
        </>
      )}
      {!wide && map.roads.map((r) => {
        const open = isH(r)
          ? openSpans(r.x, r.x + r.w, crossings.filter((c) => c.h.id === r.id).map((c) => [c.v.x - 60, c.v.x + c.v.w + 60]))
          : openSpans(r.y, r.y + r.h, crossings.filter((c) => c.v.id === r.id).map((c) => [c.h.y - 60, c.h.y + c.h.h + 60]));
        // 지도 가운데에 가장 가까운 빈 구간 (가장자리의 방향 안내와 겹치지 않게)
        const center = isH(r) ? map.size.w / 2 : map.size.h / 2;
        const dist = ([p0, p1]) => (center >= p0 && center <= p1 ? 0 : Math.min(Math.abs(center - p0), Math.abs(center - p1)));
        const longest = open.filter(([p0, p1]) => p1 - p0 > 120).sort((p, q) => dist(p) - dist(q))[0] ?? open[0] ?? [0, 0];
        const mid = (longest[0] + longest[1]) / 2;
        // 도로명 표지판처럼 파란 이름판 (차선 위에 겹치지 않게 바탕을 깔기)
        const w = r.name.length * 22 + 28;
        const [cx, cy] = isH(r) ? [mid, r.y + r.h / 2] : [r.x + r.w / 2, mid];
        return (
          <g key={`nm-${r.id}`} transform={`translate(${cx}, ${cy})`}>
            <rect x={-w / 2} y="-17" width={w} height="34" rx="6" fill="#2356c4" stroke="#fff" strokeWidth="2.5" />
            <text y="7" className="map-view__road-name" textAnchor="middle">{r.name}</text>
          </g>
        );
      })}

      {/* 횡단보도 (차가 다니는 방향과 나란한 흰 막대) */}
      {map.edges.filter((e) => e.kind === 'crosswalk').map((e) => {
        const a = node.get(e.a); const b = node.get(e.b);
        const len = Math.hypot(b.x - a.x, b.y - a.y);
        const ux = (b.x - a.x) / len; const uy = (b.y - a.y) / len;
        const stripes = [];
        for (let d = 24; d < len - 20; d += 16) {
          const cx = a.x + ux * d; const cy = a.y + uy * d;
          stripes.push(<line key={d} x1={cx - uy * 20} y1={cy + ux * 20} x2={cx + uy * 20} y2={cy - ux * 20} stroke="#f7f7f2" strokeWidth="9" />);
        }
        return (
          <g key={e.id} className={blockedSet.has(e.id) ? 'is-blocked' : ''}>
            {stripes}
            {blockedSet.has(e.id) && <RoadWork x={(a.x + b.x) / 2} y={(a.y + b.y) / 2} />}
          </g>
        );
      })}

      {/* 골목 */}
      {map.edges.filter((e) => e.kind === 'alley').map((e) => {
        const a = node.get(e.a); const b = node.get(e.b);
        return <line key={e.id} x1={a.x} y1={a.y} x2={b.x} y2={b.y} stroke="#e7dfcf" strokeWidth="30" strokeLinecap="round" />;
      })}

      {outside.map(({ x, y, kind, tree }) => {
        const [aw, ah] = ART[kind]; const w = 150; const h = (w * ah) / aw;
        return (
          <g key={`${x},${y}`}>
            <ellipse cx={x + 8} cy={y - 4} rx={w * .48} ry={h * .16} fill="rgba(45,50,35,.3)" filter="url(#mv-soft)" />
            <image href={artUrl(kind)} x={x - w / 2} y={y - h} width={w} height={h} />
            {tree && <image href={artUrl('tree')} x={x + 60} y={y - 60} width="48" height="65" />}
          </g>
        );
      })}

      {/* 건물: 터 → 그림자 → 건물 그림 → 간판 (뒤쪽 건물부터 그려 앞 건물이 위에 옴) */}
      {[...map.buildings].sort((p, q) => p.y + p.h - (q.y + q.h)).map((b) => {
        // Reserve sign lines at the largest text size, keeping each label inside its building.
        const { lines, squeeze } = signLines(b.name, b.w);
        const signY = signBox(b).y;
        const kind = [b.art, b.kind].find((k) => ART[k]) ?? 'shop';
        const [aw, ah] = ART[kind];
        // 그림은 간판 바로 위에. 뒷길 인도를 가리지 않게 터 위로는 조금만 나감
        const room = signY + 10 - (b.y - 26);
        const w = Math.min(b.w - 12, (room * aw) / ah);
        const h = (w * ah) / aw;
        const many = kind === 'public' || kind === 'park' ? Math.max(1, Math.floor((b.w - 12) / (w * 1.12))) : 1;
        return (
        <g key={b.id}>
          <rect x={b.x} y={b.y} width={b.w} height={b.h} rx="16" fill={kind === 'park' ? '#8fc46e' : '#e9dfcd'} stroke="#fbf5e9" strokeWidth="4" />
          {Array.from({ length: Math.min(many, kind === 'park' ? 3 : 1) }, (_, i, all = Math.min(many, kind === 'park' ? 3 : 1)) => {
            const cx = b.x + (b.w * (i + 1)) / (all + 1);
            return (
              <g key={i}>
                <ellipse cx={cx + 8} cy={signY + 2} rx={w * .48} ry={h * .16} fill="rgba(45,50,35,.3)" filter="url(#mv-soft)" />
                <image href={artUrl(kind)} x={cx - w / 2} y={signY + 10 - h} width={w} height={h} />
              </g>
            );
          })}
          {kind !== 'park' && b.w > w + 110 && [b.x + 30, b.x + b.w - 30].map((tx) => <image key={tx} href={artUrl('tree')} x={tx - 24} y={signY - 58} width="48" height="65" />)}
          {!wide && <rect x={b.x + 10} y={signY} width={b.w - 20} height={lines.length * 30 + 8} rx="12" fill="#ffffff" stroke="#3b4458" strokeWidth="2" />}
          {!wide && <text y={signY + 27} className="map-view__sign" textAnchor="middle" style={squeeze < 1 ? { fontSize: `calc(20px * var(--text-scale, 1) * ${squeeze.toFixed(2)})` } : undefined}>
            {lines.map((line, i) => <tspan key={i} x={b.x + b.w / 2} dy={i ? 30 : 0}>{line}</tspan>)}
          </text>}
        </g>
        );
      })}

      {/* 가로수 */}
      {[...map.trees].sort((p, q) => p[1] - q[1]).map(([x, y], i) => (
        <g key={i}>
          <ellipse cx={x + 6} cy={y + 13} rx="18" ry="8" fill="rgba(40,60,30,.28)" />
          <image href={artUrl('tree')} x={x - 21} y={y - 41} width="42" height="57" />
        </g>
      ))}

      {/* 집 */}
      {map.places?.home && (() => {
        const n = node.get(map.places.home);
        return <g transform={`translate(${n.x}, ${n.y - 16})`}><circle r="24" fill="#fff" stroke="#e56f00" strokeWidth="5" /><path d="M-14 1 0-12 14 1M-9-3V11H9V-3" fill="#ffe3c2" stroke="#e56f00" strokeWidth="4" strokeLinecap="round" strokeLinejoin="round" /></g>;
      })()}

      {/* 정류장: 쉘터(차도 쪽) + 파란 표지 + 이름·방면 카드 */}
      {stopNodes.map(({ stop, n, stopId }) => {
        const road = mainRoad;
        const north = road ? n.y < road.y : n.y < 480;
        const shelterY = north ? n.y + 6 : n.y - 22;
        const tag = stopLabelBox({ x: 0, y: 0 }, north, stopStyle[stopId]?.big);
        return (
          <g key={stopId}>
            <rect x={n.x - 50} y={shelterY} width="100" height="16" rx="4" fill="#2b5fd9" stroke="#fff" strokeWidth="2" />
            <g transform={`translate(${n.x}, ${n.y}) scale(${goalStop === stopId ? zoom : 1})`}>
              <circle r="31" fill="#fff" stroke="#1a4fd6" strokeWidth="6" />
              <clipPath id={`stop-${stopId}`}><circle r="27" /></clipPath>
              <image href={`${URL0}images/cards/stop.webp`} x="-29" y="-29" width="58" height="58" clipPath={`url(#stop-${stopId})`} />
              {(!goal || goalStop === stopId) && <g transform={`translate(0, ${tag.y + 24})`}>
                <rect x={tag.x} y="-24" width={tag.w} height={tag.h} rx="8" fill="#fff" stroke={stopStyle[stopId]?.color ?? '#1a4fd6'} strokeWidth={stopStyle[stopId]?.color ? 6 : 3} />
                {stopStyle[stopId]?.color && <circle cx="-80" cy="2" r="10" fill={stopStyle[stopId].color} />}
                <text y="-3" textAnchor="middle" className="map-view__stop-name">{stop?.name ?? stopId}</text>
                <text y={stopStyle[stopId]?.big ? 25 : 19} textAnchor="middle" className={`map-view__stop-toward ${stopStyle[stopId]?.big ? 'is-big' : ''}`}>{stop?.toward}</text>
              </g>}
            </g>
          </g>
        );
      })}

      {/* 보행 신호등 (횡단보도 양끝, 차도 바깥쪽) */}
      {map.edges.filter((e) => e.kind === 'crosswalk' && e.signalId).map((e) => {
        const a = node.get(e.a); const b = node.get(e.b);
        const len = Math.hypot(b.x - a.x, b.y - a.y);
        const ux = (b.x - a.x) / len; const uy = (b.y - a.y) / len;
        const sig = signalState[e.signalId];
        // 가까이 간 횡단보도의 신호등은 크게 + 지금 색으로 둘레 빛 (선생님 QA 2026-12-09: 신호등이 잘 안 보임)
        const near = nearCrosswalks.includes(e.id);
        const lit = sig?.phase === 'red' ? '#ff4d4d' : '#3ddc84';
        return [a, b].map((p, i) => {
          const back = i === 0 ? -1 : 1; // 횡단보도 바깥쪽(인도 쪽)으로
          return (
            <g key={`${e.id}-${i}`} transform={`translate(${p.x + ux * back * 14 + uy * 30}, ${p.y + uy * back * 14 - ux * 30})${near ? ' scale(1.9)' : ''}`}>
              {near && <rect x="-13" y="-21" width="26" height="42" rx="7" fill="none" stroke={lit} strokeWidth="3" opacity=".9" />}
              <rect x="-9" y="-17" width="18" height="34" rx="4" fill="#1f2328" />
              <circle cx="0" cy="-8" r="5.5" fill={sig?.phase === 'red' ? '#ff4d4d' : '#4a2020'} />
              <circle cx="0" cy="8" r="5.5" fill={sig && sig.phase !== 'red' ? '#3ddc84' : '#1f3d2a'} className={sig?.phase === 'flash' ? 'map-view__flash' : ''} />
            </g>
          );
        });
      })}

      {/* 목적지 표시 */}
      {targetNodeId && (() => {
        const n = node.get(targetNodeId);
        const b = map.buildings?.find((x) => x.company && n.x >= x.x && n.x <= x.x + x.w && n.y >= x.y && n.y <= x.y + x.h); // 회사: 건물 둘레에 (간판을 가리지 않게)
        if (b) return <rect x={b.x - 10} y={b.y - 10} width={b.w + 20} height={b.h + 20} rx="26" fill="none" stroke="#e56f00" strokeWidth={7 * zoom} strokeDasharray="16 11" className="map-view__target" data-spot="walk-target" />;
        return <circle cx={n.x} cy={n.y} r={38 * zoom} fill="none" stroke="#e56f00" strokeWidth="6" strokeDasharray="10 8" className="map-view__target" data-spot="walk-target" />;
      })()}
      {goalBuilding && (() => {
        const w = goalBuilding.name.length * 22 + 40;
        return (
          <g transform={`translate(${goal.x}, ${goal.y - 94}) scale(1.4)`}>
            <rect x={-w / 2} y="-23" width={w} height="42" rx="14" fill="#fff" stroke="#e56f00" strokeWidth="4" />
            <text y="8" className="map-view__sign" textAnchor="middle">{goalBuilding.name}</text>
          </g>
        );
      })()}

      {/* 발자국 화살표 */}
      {footsteps.length > 1 && (
        <polyline points={footsteps.map((id) => `${node.get(id).x},${node.get(id).y}`).join(' ')} fill="none" stroke="#e56f00" strokeWidth="8" strokeDasharray="2 22" strokeLinecap="round" opacity=".85" />
      )}

      {/* 누를 수 있는 다음 교차점 (터치 영역 크게) */}
      {tapNodes.length > 0 && <g data-spot="walk-taps">{tapNodes.map((id) => {
        const n = node.get(id);
        return <TapNode key={id} n={n} next={id === nextNodeId} onPress={() => onTapNode?.(id)} />;
      })}</g>}

      {/* 캐릭터 (발밑 후광 링) */}
      {character && (
        <g transform={`translate(${character.x}, ${character.y}) scale(${zoom})`} className="map-view__me" data-spot="walk-me">
          <circle r="38" fill="rgba(255,138,31,.25)" stroke="#ff8a1f" strokeWidth="4" />
          <clipPath id="me-clip"><circle r="29" /></clipPath>
          <circle r="30" fill="#fff" />
          {characterImg && <image href={characterImg} x="-31" y="-25" width="62" height="62" clipPath="url(#me-clip)" preserveAspectRatio="xMidYMin slice" />}
          <text y="58" textAnchor="middle" className="map-view__me-label">나</text>
        </g>
      )}
      {children}
    </svg>
  );
}
