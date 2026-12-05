import { useMemo } from 'react';
import './mapView.css';

// 위에서 내려다본 넓은 동네 지도 (SVG, 지도 단위 1600×900)
// 동네 배치는 실제처럼, 인도·횡단보도·간판·캐릭터는 도식적으로 크게 (M4 검토)
// props:
//   map          지도 데이터
//   stops        정류장 데이터 (이름·방면)
//   signalState  { [signalId]: { phase: 'green'|'flash'|'red', remain } }
//   character    { x, y, heading } | null, characterImg
//   targetNodeId 목적지 노드 (가 수준: 목적지 표시)
//   footsteps    [nodeId...] 발자국 화살표 (다 수준)
//   tapNodes     [nodeId...] 누를 수 있는 다음 교차점 (가까운 지점 누르기)
//   onTapNode(nodeId)
//   blocked      막힌 길 id (공사)
const SIDEWALK_W = 34;
const ROOF = { apartment: '#c9b79c', shop: '#e8a87c', store: '#7cc6a4', pharmacy: '#9fc3e8', public: '#c7c2e0', bank: '#e6cf7a' };

export default function MapView({ map, stops = [], signalState = {}, character = null, characterImg, targetNodeId = null, footsteps = [], tapNodes = [], onTapNode, blocked = [], children, svgRef }) {
  const node = useMemo(() => new Map(map.nodes.map((n) => [n.id, n])), [map]);
  const stopNodes = Object.entries(map.places?.stops ?? {}).map(([stopId, nodeId]) => ({ stop: stops.find((s) => s.id === stopId), n: node.get(nodeId), stopId }));
  const blockedSet = new Set(blocked);

  return (
    <svg ref={svgRef} className="map-view" viewBox={`0 0 ${map.size.w} ${map.size.h}`} preserveAspectRatio="xMidYMid meet" role="img" aria-label={`${map.name} 지도`}>
      <rect x="0" y="0" width={map.size.w} height={map.size.h} fill="#cfe3b8" />

      {/* 차도 */}
      {map.roads.map((r) => (
        <g key={r.id}>
          <rect x={r.x} y={r.y} width={r.w} height={r.h} fill="#7d838c" />
          {r.w > r.h
            ? <line x1={r.x} y1={r.y + r.h / 2} x2={r.x + r.w} y2={r.y + r.h / 2} stroke="#f2c94c" strokeWidth="4" strokeDasharray="0" />
            : <line x1={r.x + r.w / 2} y1={r.y} x2={r.x + r.w / 2} y2={r.y + r.h} stroke="#f2c94c" strokeWidth="4" />}
          {/* 우측 통행 방향 화살표 */}
          {r.w > r.h && (
            <>
              <text x={r.x + 120} y={r.y + r.h * 0.32} className="map-view__arrow">← 시청 방면</text>
              <text x={r.x + r.w - 360} y={r.y + r.h * 0.82} className="map-view__arrow">중앙시장 방면 →</text>
            </>
          )}
          <text x={r.w > r.h ? r.x + 640 : r.x + r.w / 2} y={r.w > r.h ? r.y + r.h / 2 + 8 : 60} className="map-view__road-name" textAnchor="middle">{r.name}</text>
        </g>
      ))}

      {/* 인도·골목 */}
      {map.edges.filter((e) => e.kind !== 'crosswalk').map((e) => {
        const a = node.get(e.a); const b = node.get(e.b);
        return <line key={e.id} x1={a.x} y1={a.y} x2={b.x} y2={b.y} stroke={e.kind === 'alley' ? '#e9e1d2' : '#f4efe6'} strokeWidth={e.kind === 'alley' ? SIDEWALK_W * 0.8 : SIDEWALK_W} strokeLinecap="round" />;
      })}

      {/* 횡단보도 줄무늬 + 신호등(건너편 인도) */}
      {map.edges.filter((e) => e.kind === 'crosswalk').map((e) => {
        const a = node.get(e.a); const b = node.get(e.b);
        const len = Math.hypot(b.x - a.x, b.y - a.y);
        const ux = (b.x - a.x) / len; const uy = (b.y - a.y) / len;
        const stripes = [];
        for (let d = 18; d < len - 10; d += 22) {
          const cx = a.x + ux * d; const cy = a.y + uy * d;
          stripes.push(<line key={d} x1={cx - uy * 30} y1={cy + ux * 30} x2={cx + uy * 30} y2={cy - ux * 30} stroke="#ffffff" strokeWidth="11" />);
        }
        const sig = e.signalId ? signalState[e.signalId] : null;
        return (
          <g key={e.id} className={blockedSet.has(e.id) ? 'is-blocked' : ''}>
            {stripes}
            {blockedSet.has(e.id) && <text x={(a.x + b.x) / 2} y={(a.y + b.y) / 2} className="map-view__blocked" textAnchor="middle">공사 중</text>}
            {e.signalId && [a, b].map((p, i) => (
              <g key={i} transform={`translate(${p.x + uy * 46}, ${p.y - ux * 46})`}>
                <rect x="-11" y="-20" width="22" height="40" rx="5" fill="#222" />
                <circle cx="0" cy="-9" r="7" fill={sig?.phase === 'red' ? '#ff4d4d' : '#4a2020'} />
                <circle cx="0" cy="9" r="7" fill={sig && sig.phase !== 'red' ? '#3ddc84' : '#1f3d2a'} className={sig?.phase === 'flash' ? 'map-view__flash' : ''} />
              </g>
            ))}
          </g>
        );
      })}

      {/* 건물 + 간판 */}
      {map.buildings.map((b) => (
        <g key={b.id}>
          <rect x={b.x} y={b.y} width={b.w} height={b.h} rx="10" fill={ROOF[b.kind] ?? '#ddd'} stroke="#8a7a66" strokeWidth="3" />
          <rect x={b.x + 12} y={b.y + b.h - 44} width={b.w - 24} height="34" rx="6" fill="#ffffff" stroke="#5b6476" strokeWidth="2" />
          <text x={b.x + b.w / 2} y={b.y + b.h - 20} className="map-view__sign" textAnchor="middle">{b.name}</text>
        </g>
      ))}

      {map.trees.map(([x, y], i) => <circle key={i} cx={x} cy={y} r="22" fill="#7fb069" stroke="#5f8f4e" strokeWidth="3" />)}

      {/* 집 */}
      {map.places?.home && (() => {
        const n = node.get(map.places.home);
        return <g transform={`translate(${n.x}, ${n.y})`}><circle r="22" fill="#fff" stroke="#e56f00" strokeWidth="4" /><text y="9" textAnchor="middle" className="map-view__icon">🏠</text></g>;
      })()}

      {/* 정류장 표지 (파란 버스 아이콘 + 이름 + 방면) */}
      {stopNodes.map(({ stop, n, stopId }) => (
        <g key={stopId} transform={`translate(${n.x}, ${n.y})`}>
          <circle r="24" fill="#1a4fd6" stroke="#fff" strokeWidth="4" />
          <text y="9" textAnchor="middle" className="map-view__icon">🚌</text>
          <g transform={`translate(0, ${n.y > 480 ? 62 : -72})`}>
            <rect x="-95" y="-24" width="190" height="52" rx="8" fill="#fff" stroke="#1a4fd6" strokeWidth="3" />
            <text y="-3" textAnchor="middle" className="map-view__stop-name">{stop?.name ?? stopId}</text>
            <text y="19" textAnchor="middle" className="map-view__stop-toward">{stop?.toward}</text>
          </g>
        </g>
      ))}

      {/* 목적지 표시 */}
      {targetNodeId && (() => {
        const n = node.get(targetNodeId);
        return <circle cx={n.x} cy={n.y} r="40" fill="none" stroke="#e56f00" strokeWidth="6" strokeDasharray="10 8" className="map-view__target" />;
      })()}

      {/* 발자국 화살표 */}
      {footsteps.length > 1 && (
        <polyline points={footsteps.map((id) => `${node.get(id).x},${node.get(id).y}`).join(' ')} fill="none" stroke="#e56f00" strokeWidth="8" strokeDasharray="2 22" strokeLinecap="round" opacity=".8" />
      )}

      {/* 누를 수 있는 다음 교차점 (터치 영역 크게) */}
      {tapNodes.map((id) => {
        const n = node.get(id);
        return (
          <g key={id} className="map-view__tap" transform={`translate(${n.x}, ${n.y})`} onClick={() => onTapNode?.(id)} role="button" aria-label={`${n.label ?? '이 지점'}까지 걷기`}>
            <circle r="48" fill="rgba(255,255,255,.001)" />
            <circle r="20" fill="#fff" stroke="#e56f00" strokeWidth="6" />
          </g>
        );
      })}

      {/* 캐릭터 (발밑 후광 링) */}
      {character && (
        <g transform={`translate(${character.x}, ${character.y})`} className="map-view__me">
          <circle r="40" fill="rgba(255,138,31,.25)" stroke="#ff8a1f" strokeWidth="4" />
          <clipPath id="me-clip"><circle r="30" /></clipPath>
          <circle r="31" fill="#fff" />
          {characterImg && <image href={characterImg} x="-32" y="-26" width="64" height="64" clipPath="url(#me-clip)" preserveAspectRatio="xMidYMin slice" />}
          <text y="62" textAnchor="middle" className="map-view__me-label">나</text>
        </g>
      )}
      {children}
    </svg>
  );
}
