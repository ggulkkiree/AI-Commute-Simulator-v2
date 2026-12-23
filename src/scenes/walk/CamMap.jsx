import { memo, useCallback, useRef } from 'react';
import MapView from './MapView.jsx';
import { frameOf, walkPose, ME_TALL } from '../../engine/walkCam.js';
import { avatarUrl } from '../../ui/avatarArt.js';
import './camMap.css';

// 화면 가득 걷기 지도 (누르며 걷기, 2026-12-24): 크게 그린 동네를 우리 반 캐릭터가 걸어감
// - 설 때마다 '나와 누를 수 있는 동그라미'가 모두 보이게 화면을 잡고(engine/walkCam.js), 걷는 동안 지도는 가만히 있음
// - 지도는 한 번만 그려 두고 통째로 옮김 → 교실 컴퓨터에서도 가벼움. 걷는 동안에는 캐릭터만 움직임
const URL0 = import.meta.env.BASE_URL;
const ART = { w: 300, h: 400 }; // 캐릭터 그림 한 장
const POSES = ['work', 'walk1', 'walk2', 'back1', 'back2', 'side1', 'side2'];

const same = (a, b) => a === b || (Array.isArray(a) && Array.isArray(b) && a.length === b.length && a.every((v, i) => v === b[i]));
const SKIP = new Set(['onTapNode', 'children']); // onTapNode는 늘 같은 함수, children은 childKey로 봄
const StillMap = memo(function StillMap({ childKey, ...p }) { return <MapView {...p} />; }, (p, n) => Object.keys({ ...p, ...n }).every((k) => SKIP.has(k) || same(p[k], n[k])));

export default function CamMap({ map, view, character, avatar, dir = { x: 0, y: 1 }, stepN = 0, moving = false, onTapNode, children, childKey, mini = false, miniTarget = null, ...rest }) {
  const tap = useRef(onTapNode); tap.current = onTapNode;
  const onTap = useCallback((id) => tap.current?.(id), []);
  const { w, h } = map.size;
  const cam = useRef(null);
  const taps = rest.tapNodes ?? [];
  if (!cam.current || (!moving && taps.length)) cam.current = frameOf(map.size, character, map.nodes.filter((n) => taps.includes(n.id)), view);
  const base = view.base; const c = cam.current; const k = base / c.w;
  const { pose, flip } = walkPose(dir.x, dir.y, stepN, moving);
  const tw = (ME_TALL * ART.w) / ART.h;
  return (
    <div className="cam-map">
      <div className="cam-map__world" style={{ width: `${(w / base) * 100}%`, aspectRatio: `${w} / ${h}`, transform: `translate3d(${(-c.x / w) * k * 100}%, ${(-c.y / h) * k * 100}%, 0) scale(${k})` }}>
        <StillMap map={map} bleed onTapNode={onTap} childKey={childKey} {...rest}>{children}</StillMap>
        <span className={`cam-map__me ${moving ? 'is-moving' : ''}`} data-spot="walk-me" style={{ width: `${(tw / w) * 100}%`, transform: `translate3d(${(character.x / tw) * 100 - 50}%, ${(character.y / ME_TALL) * 100 - 95}%, 0)` }}>
          <i className="cam-map__shadow" />
          <span className="cam-map__body" style={{ transform: `translateY(${moving && stepN % 2 ? -3.5 : 0}%) scaleX(${flip ? -1 : 1})` }}>
            {POSES.map((p) => <img key={p} src={avatarUrl(avatar, p)} alt="" draggable="false" className={p === pose ? 'is-on' : ''} />)}
          </span>
          <b className="cam-map__tag" style={{ scale: `${1 / k}` }}>나</b>
        </span>
      </div>
      {mini && ( // 작은 지도: 동네 전체에서 나와 갈 곳
        <div className="cam-map__mini" aria-hidden="true">
          <StillMap map={map} stops={rest.stops} targetNodeId={rest.targetNodeId} blocked={rest.blocked} />
          <i style={{ left: `${(character.x / w) * 100}%`, top: `${(character.y / h) * 100}%` }} />
          {miniTarget && <img src={`${URL0}images/cards/${miniTarget.img}.webp`} alt="" style={{ left: `${(miniTarget.x / w) * 100}%`, top: `${(miniTarget.y / h) * 100}%` }} />}
        </div>
      )}
    </div>
  );
}
