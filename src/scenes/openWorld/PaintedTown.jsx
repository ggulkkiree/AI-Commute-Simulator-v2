import { useEffect, useRef, useState } from 'react';
import { AVATAR_PART_IDS } from '../../engine/avatar.js';
import { avatarUrl } from '../../ui/avatarArt.js';
import PicIcon from '../../ui/PicIcon.jsx';
import { BUS_STOP, CITY_FRONT, CITY_SIZE, cityHeight, cityNear, cityPath, citySlide, spotsOf } from '../../engine/cityWorld.js';

// 오픈월드 동네 한 곳 (2026-12-22): 그림 위를 내 캐릭터가 걸어 다니며 일터나 버스 정류장에 찾아감. 동네를 오가는 것은 CityWorld.jsx
// - 그림: public/town/<동네>.webp. 자리·길은 engine/cityWorld.js
// - 걷기: 이름표 누르기 · 땅 누르기 · 화살표 키. 막힌 곳은 돌아감
// - 움직임 줄이기: 동네 전체를 보는 멈춘 화면, 걸음 흔들림·구름 없음
const { w: MW, h: MH } = CITY_SIZE;
const SPEED = 150; // 1초에 가는 거리 (그림 위)
const NEAR = 1.1; // 가까이 볼 때 크기 (뒤쪽 풍남문·전동성당·청연루가 보이게)
const LOW = 372; // 카메라가 내려가는 끝: 정류장에 서도 뒤쪽 풍경이 잘리지 않게
const KEYS = { ArrowUp: [0, -1], ArrowDown: [0, 1], ArrowLeft: [-1, 0], ArrowRight: [1, 0] };
const poly = (shape) => `polygon(${shape.map(([x, z]) => `${((x / MW) * 100).toFixed(3)}% ${((z / MH) * 100).toFixed(3)}%`).join(', ')})`;
const clamp = (v, a, b) => (a > b ? (a + b) / 2 : Math.min(b, Math.max(a, v)));

export default function PaintedTown({ district, avatar, labels, targetId, startId, reduceMotion = false, paused = false, onNear, onFail }) {
  const SRC = `${import.meta.env.BASE_URL}town/${district.id}.webp`;
  const spots = spotsOf(district);
  const placeAt = (id) => spots.find((p) => p.id === id);
  const boxRef = useRef(null);
  const worldRef = useRef(null);
  const meRef = useRef(null);
  const imgRef = useRef(null);
  const labelRefs = useRef({});
  const api = useRef(null);
  const [ready, setReady] = useState(false);
  const [nearId, setNearId] = useState(null);
  const live = useRef({});
  const poses = Object.fromEntries(['work', 'walk1', 'walk2', 'back1', 'back2', 'side1', 'side2'].map((p) => [p, avatarUrl(avatar, p)]));
  live.current = { paused, targetId, onNear, reduceMotion, poses };
  // 걷는 그림을 미리 한 장짜리 그림으로 구워 둠 → 걸음마다 바꿔도 느린 태블릿에서 깜박이거나 끊기지 않게
  const baked = useRef({});
  const poseKey = poses.work;
  useEffect(() => {
    let off = false;
    baked.current = {};
    Object.entries(live.current.poses).forEach(([name, url]) => {
      const pic = new Image();
      pic.onload = () => {
        if (off) return;
        try {
          const c = document.createElement('canvas');
          c.width = 360;
          c.height = 480;
          c.getContext('2d').drawImage(pic, 0, 0, 360, 480);
          baked.current[name] = c.toDataURL('image/png');
        } catch { /* 못 구우면 원래 그림 그대로 */ }
      };
      pic.src = url;
    });
    return () => { off = true; };
  }, [poseKey]);

  useEffect(() => {
    const box = boxRef.current;
    const world = worldRef.current;
    const start = placeAt(startId) ?? spots[0];
    const pos = { x: start.x, z: start.z };
    let path = [];
    let keys = {};
    let near;
    let face = 'work';
    let flip = false; // 옆모습은 오른쪽으로 걷는 그림 하나 → 왼쪽은 뒤집음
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
      goTo(id) { const p = placeAt(id); if (id === near && !path.length) live.current.onNear?.(id); else if (p) path = cityPath(pos, { x: p.x, z: p.z }); },
      tap(e) {
        const r = box.getBoundingClientRect();
        const k = r.width / size.w; // 무대가 줄어 보일 때
        const x = ((e.clientX - r.left) / k - size.w / 2) / cam.s + cam.x;
        const z = ((e.clientY - r.top) / k - size.h / 2) / cam.s + cam.z;
        path = cityPath(pos, { x, z });
      },
    };
    const tell = (id) => { if (id !== near) { near = id; setNearId(id); live.current.onNear?.(id); } };

    const draw = (dt) => {
      const { reduceMotion: calm } = live.current;
      const w = calm; // 동네 전체가 한 화면에
      const s = size.fit * (w ? 1 : NEAR);
      const hw = size.w / 2 / s;
      const hh = size.h / 2 / s;
      // 가까이: 캐릭터를 따라감 (위 상태 줄·아래 버튼 자리를 빼고 그림 안에서만)
      const tx = w ? MW / 2 : clamp(pos.x, hw, MW - hw);
      const tz = w ? MH / 2 : clamp(pos.z - 62, hh, Math.max(hh, Math.min(LOW, MH - hh)));
      const k = calm || !cam.s ? 1 : 1 - Math.exp(-dt * 5);
      cam.x += (tx - cam.x) * k;
      cam.z += (tz - cam.z) * k;
      cam.s = cam.s ? cam.s + (s - cam.s) * k : s;
      world.style.transform = `translate(${(size.w / 2 - cam.x * cam.s).toFixed(2)}px, ${(size.h / 2 - cam.z * cam.s).toFixed(2)}px) scale(${cam.s.toFixed(4)})`;
      const me = meRef.current;
      const h = cityHeight(pos.z);
      const bob = calm || !path.length && !step ? 0 : Math.abs(Math.sin(step)) * 2.4;
      const pose = baked.current[face] ?? live.current.poses[face];
      if (shown !== pose) { imgRef.current.src = pose; shown = pose; }
      me.style.height = `${h}px`;
      me.style.transform = `translate(${pos.x.toFixed(2)}px, ${pos.z.toFixed(2)}px) translate(-50%, -97%)`;
      me.style.zIndex = Math.round(pos.z);
      imgRef.current.style.transform = `translateY(${-bob.toFixed(2)}px) scaleX(${flip ? -1 : 1})`;
      for (const p of spots) {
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
          const zoomSide = x + lw > size.w - 14 * size.em;
          y = clamp(y, (zoomSide || x - lw < 12 * size.em ? 13.4 : 9.4) * size.em + lh, size.h - 11.4 * size.em - lh);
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
        Object.assign(pos, citySlide(pos, (mx / l) * SPEED * dt, (mz / l) * SPEED * dt));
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
        const side = Math.abs(dz) <= Math.abs(dx) * 1.2;
        face = `${side ? 'side' : dz < 0 ? 'back' : 'walk'}${other ? 2 : 1}`;
        flip = side && dx < 0;
      } else if (!path.length) { face = 'work'; flip = false; step = 0; }
      if (!path.length && !(mx || mz)) tell(cityNear(district, pos));
      else if (near && cityNear(district, pos) !== near) tell(null);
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
        {ready && CITY_FRONT.map((f) => <img key={f.shape[0].join()} src={SRC} alt="" className="ow-paint__front" draggable="false" style={{ zIndex: f.base, clipPath: poly(f.shape) }} />)}
        {spots.filter((p) => p.npc).map((p) => (
          <div key={p.id} className={`ow-paint__who ${nearId === p.id ? 'is-hello' : ''}`} style={{ height: cityHeight(p.npc[1]) * .97, transform: `translate(${p.npc[0]}px, ${p.npc[1]}px) translate(-50%, -97%)`, zIndex: p.npc[1] }} aria-hidden="true">
            <img src={avatarUrl(Object.fromEntries(AVATAR_PART_IDS.map((k, i) => [k, p.look[i]])), 'work')} alt="" draggable="false" />
            <span className="ow-paint__hi"><PicIcon name="hand" /></span>
          </div>
        ))}
        {target && nearId !== targetId && <span className="ow-paint__arrow" style={{ left: target.x, top: target.z - 16 }} aria-hidden="true" />}
        <div ref={meRef} className="ow-paint__who ow-paint__me" aria-hidden="true"><img ref={imgRef} alt="" draggable="false" /><b className="ow-paint__tag">나</b></div>
        <span className="ow-paint__cloud" aria-hidden="true" />
      </div>
      {!ready && <p className="ow-town__wait">마을을 불러와요…</p>}
      <div className={`ow-town__labels ${ready ? '' : 'is-off'}`}>
        {labels.map((p) => (
          <button key={p.id} type="button" ref={(el) => { labelRefs.current[p.id] = el; }}
            className={`ow-town__label ${p.id === targetId ? 'is-target' : ''} ${p.mine ? 'is-mine' : ''} ${p.id === BUS_STOP ? 'is-stop' : ''}`}
            data-testid={`ow-go-${p.id}`} aria-label={`${p.name}${p.note ? `, ${p.note}` : ''}. 걸어가기`}
            onClick={() => api.current?.goTo(p.id)}>
            {p.name}
            {p.note && <small>{p.note}</small>}
          </button>
        ))}
      </div>
    </div>
  );
}
