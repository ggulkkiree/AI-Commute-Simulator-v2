import { useEffect, useRef, useState } from 'react';
import { AVATAR_PART_IDS } from '../../engine/avatar.js';
import { avatarUrl } from '../../ui/avatarArt.js';
import { PAINTED_FRONT, PAINTED_PLACES, PAINTED_SIZE, paintedHeight, paintedNear, paintedPath, paintedSlide } from '../../engine/paintedTown.js';

// 오픈월드 그림 마을 (2026-12-22, 선생님 요청 '디자인 입혀 보자'): 그림 위를 내 캐릭터가 걸어 다니며 일터에 찾아감
// - 그림: public/town/town.webp (나노바나나로 그림). 자리·길은 engine/paintedTown.js
// - 걷기: 이름표 누르기 · 땅 누르기 · 화살표 키. 막힌 곳은 돌아감
// - 움직임 줄이기: 마을 전체를 보는 멈춘 화면, 걸음 흔들림·구름·물결 없음
const { w: MW, h: MH } = PAINTED_SIZE;
const SPEED = 105; // 1초에 가는 거리 (그림 위)
const NEAR = 1.5; // 가까이 볼 때 크기
const WIDE = 0.8;
const KEYS = { ArrowUp: [0, -1], ArrowDown: [0, 1], ArrowLeft: [-1, 0], ArrowRight: [1, 0] };
const SRC = `${import.meta.env.BASE_URL}town/town.webp`;
const placeAt = (id) => PAINTED_PLACES.find((p) => p.id === id);
const poly = (shape) => `polygon(${shape.map(([x, z]) => `${((x / MW) * 100).toFixed(3)}% ${((z / MH) * 100).toFixed(3)}%`).join(', ')})`;
const clamp = (v, a, b) => (a > b ? (a + b) / 2 : Math.min(b, Math.max(a, v)));

export default function PaintedTown({ avatar, places, targetId, startId, reduceMotion = false, paused = false, onNear, onFail }) {
  const boxRef = useRef(null);
  const worldRef = useRef(null);
  const meRef = useRef(null);
  const imgRef = useRef(null);
  const labelRefs = useRef({});
  const api = useRef(null);
  const [ready, setReady] = useState(false);
  const [wide, setWide] = useState(reduceMotion);
  const [nearId, setNearId] = useState(null);
  const live = useRef({});
  const poses = Object.fromEntries(['work', 'walk1', 'walk2', 'back1', 'back2'].map((p) => [p, avatarUrl(avatar, p)]));
  live.current = { paused, wide, targetId, onNear, reduceMotion, poses };

  useEffect(() => {
    const box = boxRef.current;
    const world = worldRef.current;
    const start = placeAt(startId) ?? PAINTED_PLACES[0];
    const pos = { x: start.x, z: start.z };
    let path = [];
    let keys = {};
    let near;
    let face = 'work';
    let lean = 0;
    let step = 0;
    let shown = '';
    let raf = 0;
    const size = { w: 1, h: 1, em: 16, fit: 1 };
    const cam = { x: pos.x, z: pos.z, s: 0 };
    const resize = () => {
      size.w = box.clientWidth || 1;
      size.h = box.clientHeight || 1;
      size.em = size.w / 80;
      size.fit = Math.max(size.w / MW, size.h / MH); // 그림이 무대를 꽉 채우는 크기
      cam.s = 0; // 크기가 바뀌면 바로 맞춤
    };
    const observer = new ResizeObserver(resize);
    observer.observe(box);
    resize();

    api.current = {
      goTo(id) { const p = placeAt(id); if (p) path = paintedPath(pos, { x: p.x, z: p.z }); },
      tap(e) {
        const r = box.getBoundingClientRect();
        const k = r.width / size.w; // 무대가 줄어 보일 때
        const x = ((e.clientX - r.left) / k - size.w / 2) / cam.s + cam.x;
        const z = ((e.clientY - r.top) / k - size.h / 2) / cam.s + cam.z;
        path = paintedPath(pos, { x, z });
      },
    };
    const tell = (id) => { if (id !== near) { near = id; setNearId(id); live.current.onNear?.(id); } };

    const draw = (dt) => {
      const { wide: w, reduceMotion: calm } = live.current;
      const s = size.fit * (w ? WIDE : NEAR);
      const hw = size.w / 2 / s;
      const hh = size.h / 2 / s;
      // 가까이: 캐릭터를 따라감 (위 상태 줄·아래 버튼 자리를 빼고 그림 안에서만)
      const tx = w ? MW / 2 : clamp(pos.x, hw, MW - hw);
      const tz = w ? MH / 2 - 8 : clamp(pos.z - 18, hh - 46, MH - hh + 70);
      const k = calm || !cam.s ? 1 : 1 - Math.exp(-dt * 5);
      cam.x += (tx - cam.x) * k;
      cam.z += (tz - cam.z) * k;
      cam.s = cam.s ? cam.s + (s - cam.s) * k : s;
      world.style.transform = `translate(${(size.w / 2 - cam.x * cam.s).toFixed(2)}px, ${(size.h / 2 - cam.z * cam.s).toFixed(2)}px) scale(${cam.s.toFixed(4)})`;
      const me = meRef.current;
      const h = paintedHeight(pos.z);
      const bob = calm || !path.length && !step ? 0 : Math.abs(Math.sin(step)) * 2.4;
      const pose = live.current.poses[face];
      if (shown !== pose) { imgRef.current.src = pose; shown = pose; }
      me.style.height = `${h}px`;
      me.style.transform = `translate(${pos.x.toFixed(2)}px, ${pos.z.toFixed(2)}px) translate(-50%, -97%)`;
      me.style.zIndex = Math.round(pos.z);
      imgRef.current.style.transform = `translateY(${-bob.toFixed(2)}px) rotate(${calm ? 0 : lean}deg)`;
      for (const p of PAINTED_PLACES) {
        const el = labelRefs.current[p.id];
        if (!el) continue;
        let x = (p.tag[0] - cam.x) * cam.s + size.w / 2;
        let y = (p.tag[1] - cam.z) * cam.s + size.h / 2;
        const lw = el.offsetWidth / 2 + 4;
        const lh = el.offsetHeight / 2 + 4;
        let show = x > lw * .5 && x < size.w - lw * .5 && y > 8.6 * size.em && y < size.h - 11.4 * size.em;
        if (w || p.id === live.current.targetId) { // 오늘 갈 곳은 화면 밖이어도 가장자리에
          show = true;
          x = clamp(x, lw, size.w - lw);
          const zoomSide = x + lw > size.w - 14 * size.em && !live.current.reduceMotion;
          y = clamp(y, (zoomSide ? 13.4 : 9.4) * size.em + lh, size.h - 11.4 * size.em - lh);
        }
        el.style.visibility = show ? 'visible' : 'hidden';
        el.style.transform = `translate(-50%, -50%) translate(${x.toFixed(1)}px, ${y.toFixed(1)}px)`;
      }
    };

    let lastT = performance.now();
    const frame = (now) => {
      raf = requestAnimationFrame(frame);
      const dt = Math.min(.05, (now - lastT) / 1000);
      lastT = now;
      if (live.current.paused) return;
      let mx = 0;
      let mz = 0;
      Object.keys(keys).forEach((k) => { mx += KEYS[k][0]; mz += KEYS[k][1]; });
      const from = { ...pos };
      if (mx || mz) {
        path = [];
        const l = Math.hypot(mx, mz);
        Object.assign(pos, paintedSlide(pos, (mx / l) * SPEED * dt, (mz / l) * SPEED * dt));
      } else {
        let left = SPEED * dt;
        while (left > 0 && path.length) {
          const d = Math.hypot(path[0].x - pos.x, path[0].z - pos.z);
          if (d <= left) { Object.assign(pos, path.shift()); left -= d; } else {
            pos.x += ((path[0].x - pos.x) / d) * left;
            pos.z += ((path[0].z - pos.z) / d) * left;
            left = 0;
          }
        }
      }
      const dx = pos.x - from.x;
      const dz = pos.z - from.z;
      if (dx || dz) {
        step += dt * 9.5;
        const other = !live.current.reduceMotion && Math.sin(step) < 0; // 두 걸음을 번갈아
        face = `${dz < 0 && Math.abs(dz) > Math.abs(dx) * .8 ? 'back' : 'walk'}${other ? 2 : 1}`;
        lean = Math.abs(dx) > Math.abs(dz) ? Math.sign(dx) * 4 : 0; // 옆으로 갈 때는 그쪽으로 살짝 기울임
      } else if (!path.length) { face = 'work'; lean = 0; step = 0; }
      if (!path.length && !(mx || mz)) tell(paintedNear(pos));
      else if (near && paintedNear(pos) !== near) tell(null);
      draw(dt);
    };
    raf = requestAnimationFrame(frame);

    const typing = (el) => !!el && (el.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(el.tagName));
    const onKeyDown = (e) => {
      if (!KEYS[e.key] || e.altKey || e.ctrlKey || e.metaKey || typing(e.target) || live.current.paused) return;
      e.preventDefault();
      keys[e.key] = true;
    };
    const onKeyUp = (e) => { delete keys[e.key]; };
    const stopKeys = () => { keys = {}; };
    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    window.addEventListener('blur', stopKeys);
    return () => {
      cancelAnimationFrame(raf);
      observer.disconnect();
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
      window.removeEventListener('blur', stopKeys);
    };
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const target = placeAt(targetId);
  return (
    <div ref={boxRef} className={`ow-town ow-paint ${reduceMotion ? 'is-calm' : ''}`} data-testid="ow-town">
      <div ref={worldRef} className="ow-paint__world" style={{ width: MW, height: MH, visibility: ready ? 'visible' : 'hidden' }} onClick={(e) => { if (!paused) api.current?.tap(e); }}>
        <img src={SRC} alt="" className="ow-paint__map" draggable="false" onLoad={() => setReady(true)} onError={() => onFail?.()} />
        <span className="ow-paint__smoke" style={{ left: 422, top: 72 }} aria-hidden="true"><i /><i /><i /></span>
        {ready && PAINTED_FRONT.map((f) => <img key={f.shape[0].join()} src={SRC} alt="" className="ow-paint__front" draggable="false" style={{ zIndex: f.base, clipPath: poly(f.shape) }} />)}
        {PAINTED_PLACES.filter((p) => p.npc).map((p) => (
          <div key={p.id} className={`ow-paint__who ${nearId === p.id ? 'is-hello' : ''}`} style={{ height: paintedHeight(p.npc[1]) * .95, transform: `translate(${p.npc[0]}px, ${p.npc[1]}px) translate(-50%, -97%)`, zIndex: p.npc[1] }} aria-hidden="true">
            <img src={avatarUrl(Object.fromEntries(AVATAR_PART_IDS.map((k, i) => [k, p.look[i]])), 'work')} alt="" draggable="false" />
            <span className="ow-paint__hi">👋</span>
          </div>
        ))}
        {target && nearId !== targetId && <span className="ow-paint__arrow" style={{ left: target.x, top: target.z - 16 }} aria-hidden="true" />}
        <div ref={meRef} className="ow-paint__who ow-paint__me" aria-hidden="true"><img ref={imgRef} alt="" draggable="false" /><b className="ow-paint__tag">나</b></div>
        <span className="ow-paint__cloud" aria-hidden="true" />
      </div>
      {!ready && <p className="ow-town__wait">마을을 불러와요…</p>}
      <div className={`ow-town__labels ${ready ? '' : 'is-off'} ${wide ? 'is-wide' : ''}`}>
        {places.map((p) => (
          <button key={p.id} type="button" ref={(el) => { labelRefs.current[p.id] = el; }}
            className={`ow-town__label ${p.id === targetId ? 'is-target' : ''} ${p.mine ? 'is-mine' : ''}`}
            data-testid={`ow-go-${p.id}`} aria-label={`${p.name}${p.id === targetId ? ', 오늘 갈 곳' : ''}. 걸어가기`}
            onClick={() => api.current?.goTo(p.id)}>
            <span aria-hidden="true">{p.icon}</span> {p.name}
            {p.id === targetId && <small>오늘 갈 곳</small>}
          </button>
        ))}
      </div>
      {!reduceMotion && ready && (
        <button type="button" className="ow-town__zoom" aria-pressed={wide} data-testid="ow-town-zoom" onClick={() => setWide((x) => !x)}>
          {wide ? '🔍 가까이 보기' : '🗺️ 마을 전체 보기'}
        </button>
      )}
    </div>
  );
}
