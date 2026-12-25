import { useEffect, useMemo, useState } from 'react';
import { carState } from '../../engine/street.js';
import { startTicker } from '../../ui/ticker.js';
import { CarArt } from '../../ui/PicIcon.jsx';
import { planTown } from '../street3d/townPlan.js';
import { passersAt } from '../street3d/traffic.js';

// 신호 없는 작은 길을 지나가는 차 (M8, E3 Lv.3) — 지도 SVG 안에 그림
// 자기 타이머로만 다시 그려서 지도 전체가 매 프레임 다시 그려지지 않게 한다.
// 차의 자리는 3D 거리와 같은 것(passersAt)을 지도의 자리로 바꿔 씀. 위험 구간은 엔진 street.js

// showDanger: 빨간 위험 원 — 가 수준은 끔 (차만 보고 판단 = 실제 도로에 가깝게, 선생님 결정 2026-12-06)
export default function CarLayer({ map, stream, tRef, paused, showDanger = true }) {
  const [t, setT] = useState(0);
  const town = useMemo(() => planTown(map), [map]);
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
      {showDanger && Object.keys(stream.plan).filter((id) => carState(stream.plan, id, t).danger).map((id) => {
        const e = map.edges.find((x) => x.id === id); const a = node(e.a); const b = node(e.b);
        return <circle key={id} cx={(a.x + b.x) / 2} cy={(a.y + b.y) / 2} r={Math.hypot(b.x - a.x, b.y - a.y) / 2 + 18} fill="none" stroke="#ef4444" strokeWidth="6" strokeDasharray="14 10" opacity=".8" />;
      })}
      {passersAt(town, stream, t).map((c) => {
        const p = town.onMap(c); const deg = (c.turn * 180) / Math.PI; // 차 그림은 왼쪽을 봄 → 오른쪽으로 가면 뒤집고, 세로 찻길이면 돌림 (M8 결과 검토 1-3)
        return <g key={c.id} transform={Math.cos(c.turn) > .001 ? `translate(${p.x},${p.y}) rotate(${deg}) scale(-1,1)` : `translate(${p.x},${p.y}) rotate(${deg - 180})`}><CarArt kind={c.kind} /></g>;
      })}
    </g>
  );
}
