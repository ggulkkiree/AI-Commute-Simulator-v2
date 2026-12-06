import { useEffect, useState } from 'react';
import { carState } from '../../engine/street.js';
import { startTicker } from '../../ui/ticker.js';

// 신호 없는 횡단보도를 지나가는 차 (M8, E3 Lv.3) — 지도 SVG 안에 그림
// 자기 타이머로만 다시 그려서 지도 전체가 매 프레임 다시 그려지지 않게 한다.
// 차는 횡단보도와 수직인 찻길을 따라 progress 0→1로 지나감 (0.15~0.80 = 위험 구간: 엔진 street.js)
const ICON = { car: '🚗', bus: '🚌', truck: '🚚' };
const REACH = 230; // 횡단보도 가운데에서 차가 나타나고 사라지는 거리 (지도 단위)

export default function CarLayer({ map, plan, tRef, paused }) {
  const [t, setT] = useState(0);
  useEffect(() => {
    if (paused) return undefined;
    let last = -1;
    return startTicker(() => {
      const now = Math.round(tRef.current * 20) / 20;
      if (now !== last) { last = now; setT(now); }
    });
  }, [paused, tRef]);
  const node = (id) => map.nodes.find((n) => n.id === id);
  return (
    <g className="car-layer" pointerEvents="none">
      {Object.keys(plan).map((cwId) => {
        const e = map.edges.find((x) => x.id === cwId);
        if (!e) return null;
        const a = node(e.a); const b = node(e.b);
        const mx = (a.x + b.x) / 2; const my = (a.y + b.y) / 2;
        const len = Math.hypot(b.x - a.x, b.y - a.y) || 1;
        const rx = -(b.y - a.y) / len; const ry = (b.x - a.x) / len; // 찻길 방향 = 횡단보도에 수직
        const st = carState(plan, cwId, t);
        return (
          <g key={cwId}>
            {st.danger && <circle cx={mx} cy={my} r={len / 2 + 18} fill="none" stroke="#ef4444" strokeWidth="6" strokeDasharray="14 10" opacity=".8" />}
            {st.cars.map((c) => {
              const s = (c.dir === 'L' ? 1 : -1) * (c.progress * 2 - 1) * REACH;
              return <text key={c.carId} x={mx + rx * s} y={my + ry * s + 22} fontSize="64" textAnchor="middle"
                transform={c.dir === 'L' ? undefined : `scale(-1,1) translate(${-2 * (mx + rx * s)},0)`}>{ICON[c.kind] ?? ICON.car}</text>;
            })}
          </g>
        );
      })}
    </g>
  );
}
