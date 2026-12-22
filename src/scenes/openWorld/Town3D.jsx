import { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { avatarOption, normalizeAvatar, AVATAR_PRESETS } from '../../engine/avatar.js';
import { TOWN_PLACES, TOWN_PROPS, TOWN_ROADS, TOWN_BOUNDS, standPoint, findPath, placeNear, slide } from '../../engine/town.js';

// 오픈월드 3D 마을 (2026-12-22, 선생님 요청): 내 캐릭터가 걸어 다니며 일터에 찾아감
// - 모형: public/town/town.glb (블렌더로 직접 만듦 — scripts/blender/build_town.py). 바깥 서버에서 받는 것 없음
// - 걷기: 건물 이름 누르기 · 땅 누르기 · 화살표 키. 막힌 곳은 알아서 돌아감 (engine/town.js)
// - 카메라 방향은 늘 같음 (빙빙 돌면 어지러움). 움직임 줄이기를 켜면 마을 전체를 보는 멈춘 카메라
let modelPromise = null;
function loadModels() {
  if (!modelPromise) {
    modelPromise = new GLTFLoader().loadAsync(`${import.meta.env.BASE_URL}town/town.glb`).then((g) => {
      const parts = {};
      g.scene.children.forEach((o) => { parts[o.name] = o; });
      return parts;
    }).catch((e) => { modelPromise = null; throw e; });
  }
  return modelPromise;
}

const SPEED = 5.2;
const NEAR = { offset: [0, 16, 14.5], look: 1 };
const KEYS = { ArrowUp: [0, -1], ArrowDown: [0, 1], ArrowLeft: [-1, 0], ArrowRight: [1, 0] };
const paint = new THREE.MeshLambertMaterial({ vertexColors: true });
const lambert = (color) => new THREE.MeshLambertMaterial({ color });

function clonePart(parts, name) {
  const src = parts[name];
  if (!src) return new THREE.Group();
  const o = src.clone(true);
  o.traverse((m) => { if (m.isMesh) { m.castShadow = true; m.receiveShadow = true; m.material = paint; } });
  return o;
}

/** 학생이 고른 모습(avatar)대로 사람 만들기 */
function buildPerson(parts, rawAvatar, made) {
  const a = normalizeAvatar(rawAvatar);
  const colors = { skin: avatarOption('skin', a.skin).color, hair: avatarOption('hairColor', a.hairColor).color, top: avatarOption('top', a.top).color };
  const mats = {};
  const group = new THREE.Group();
  const add = (name) => {
    const src = parts[name];
    if (!src) return null;
    const o = src.clone(true);
    o.traverse((m) => {
      if (!m.isMesh) return;
      const key = m.material.name;
      if (!mats[key]) {
        mats[key] = colors[key] ? lambert(colors[key]) : new THREE.MeshLambertMaterial({ color: m.material.color });
        if (key === 'hair') mats[key].side = THREE.DoubleSide;
        made.push(mats[key]);
      }
      m.material = mats[key];
      m.castShadow = true;
    });
    group.add(o);
    return o;
  };
  add('c_body'); add('c_head'); add(`c_hair_${a.hair}`);
  if (a.glasses !== 'none') add(`c_glasses_${a.glasses}`);
  const limbs = { armL: add('c_armL'), armR: add('c_armR'), legL: add('c_legL'), legR: add('c_legR') };
  return { group, limbs };
}

function roundedRect(w, h, r) {
  const s = new THREE.Shape();
  const x = -w / 2;
  const y = -h / 2;
  s.moveTo(x + r, y); s.lineTo(x + w - r, y); s.quadraticCurveTo(x + w, y, x + w, y + r);
  s.lineTo(x + w, y + h - r); s.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
  s.lineTo(x + r, y + h); s.quadraticCurveTo(x, y + h, x, y + h - r);
  s.lineTo(x, y + r); s.quadraticCurveTo(x, y, x + r, y);
  return s;
}

function buildGround(scene, made) {
  const own = (x) => { made.push(x); return x; };
  const b = TOWN_BOUNDS;
  const cx = (b.minX + b.maxX) / 2;
  const cz = (b.minZ + b.maxZ) / 2;
  const slab = (w, d, r, depth, color, y) => {
    const geo = own(new THREE.ExtrudeGeometry(roundedRect(w, d, r), { depth, bevelEnabled: true, bevelSize: .5, bevelThickness: .5, bevelSegments: 3, curveSegments: 10 }));
    const m = new THREE.Mesh(geo, own(lambert(color)));
    m.rotation.x = -Math.PI / 2;
    m.position.set(cx, y - depth - .5, cz);
    m.receiveShadow = true;
    scene.add(m);
    return m;
  };
  const w = b.maxX - b.minX;
  const d = b.maxZ - b.minZ;
  slab(w + 5, d + 5, 7, .8, '#f6e2b3', -.5); // 모래사장
  const grass = slab(w + 1, d + 1, 5, .6, '#a9dd94', 0);
  const flat = (geo, color, x, z, y) => {
    const m = new THREE.Mesh(own(geo), own(lambert(color)));
    m.rotation.x = -Math.PI / 2;
    m.position.set(x, y, z);
    m.receiveShadow = true;
    scene.add(m);
  };
  TOWN_ROADS.forEach((r) => flat(new THREE.ShapeGeometry(roundedRect(r.w + .5, r.d + .5, .9)), '#fff6e3', r.x, r.z, .012));
  TOWN_ROADS.forEach((r) => flat(new THREE.ShapeGeometry(roundedRect(r.w, r.d, .7)), '#e8d3b0', r.x, r.z, .024));
  // 문 앞에서 큰길까지
  TOWN_PLACES.forEach((p) => flat(new THREE.PlaneGeometry(1.7, 2.4), '#e8d3b0', p.x + (p.doorDx ?? 0), p.z + 4.2, .02));
  flat(new THREE.CircleGeometry(3.6, 32), '#f3e3c6', 0, 22, .02); // 분수 광장
  return grass;
}

export default function Town3D({ avatar, places, targetId, startAt, reduceMotion = false, paused = false, onNear, onFail }) {
  const canvasRef = useRef(null);
  const labelRefs = useRef({});
  const api = useRef(null);
  const [ready, setReady] = useState(false);
  const [wide, setWide] = useState(reduceMotion); // 마을 전체 보기
  const live = useRef({});
  live.current = { paused, wide, targetId, onNear, onFail, reduceMotion };

  useEffect(() => {
    const canvas = canvasRef.current;
    const box = canvas.parentElement;
    let renderer;
    try {
      renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
    } catch {
      live.current.onFail?.();
      return undefined;
    }
    let dead = false;
    let raf = 0;
    const made = [];
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.5));
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    const scene = new THREE.Scene();
    scene.background = new THREE.Color('#a8def2');
    const camera = new THREE.PerspectiveCamera(34, 2, 1, 200);
    scene.add(new THREE.HemisphereLight('#ffffff', '#d9ecc9', 2.1));
    const sun = new THREE.DirectionalLight('#fff3d9', 2);
    sun.castShadow = true;
    sun.shadow.mapSize.set(2048, 2048);
    Object.assign(sun.shadow.camera, { left: -30, right: 30, top: 30, bottom: -30, near: 1, far: 90 });
    sun.shadow.normalBias = .05;
    sun.position.set(-14, 34, 24);
    sun.target.position.set(0, 0, 4);
    scene.add(sun, sun.target);
    const grass = buildGround(scene, made);

    const pos = { ...(startAt ?? standPoint(TOWN_PLACES[0])) };
    let path = [];
    let keys = {};
    let near; // 아직 알리지 않음
    let person = null;
    let arrow = null;
    let heading = 0;
    let stride = 0;
    const npcs = [];
    const clouds = [];
    const camAt = new THREE.Vector3(pos.x, 0, pos.z);
    const size = { w: 1, h: 1, em: 16 };
    const v = new THREE.Vector3();

    const resize = () => {
      size.w = box.clientWidth || 1;
      size.h = box.clientHeight || 1;
      size.em = size.w / 80; // 무대 1em
      renderer.setSize(size.w, size.h, false);
      camera.aspect = size.w / size.h;
      camera.updateProjectionMatrix();
    };
    const observer = new ResizeObserver(resize);
    observer.observe(box);
    resize();

    api.current = {
      goTo(id) { const p = TOWN_PLACES.find((x) => x.id === id); if (p) path = findPath(pos, standPoint(p)); },
      position: () => ({ ...pos }),
    };

    const placeCamera = (dt) => {
      if (live.current.wide) {
        // 가로·세로 중 모자란 쪽에 맞춰 마을이 다 보이게
        const t = Math.tan((camera.fov * Math.PI) / 360);
        const dist = Math.max(27 / t, 24 / (t * camera.aspect)); // 위 상태 줄·아래 버튼 자리를 빼고도 다 보이게
        camera.position.set(0, dist * .8, 5 + dist * .6);
        camera.lookAt(0, 0, 5);
        return;
      }
      const k = dt > 0 && !live.current.reduceMotion ? 1 - Math.exp(-dt * 5) : 1;
      camAt.x += (pos.x - camAt.x) * k;
      camAt.z += (pos.z - camAt.z) * k;
      const x = THREE.MathUtils.clamp(camAt.x, -9, 9);
      camera.position.set(x + NEAR.offset[0], NEAR.offset[1], camAt.z + NEAR.offset[2]);
      camera.lookAt(x, NEAR.look, camAt.z - .8);
    };

    const placeLabels = () => {
      for (const p of TOWN_PLACES) {
        const el = labelRefs.current[p.id];
        if (!el) continue;
        v.set(p.x, 3.1, p.z + 2.9).project(camera);
        let x = (v.x * .5 + .5) * size.w;
        let y = (-v.y * .5 + .5) * size.h;
        const hw = el.offsetWidth / 2 + 4;
        const hh = el.offsetHeight / 2 + 4;
        let show = x > hw * .5 && x < size.w - hw * .5 && y > hh * .5 && y < size.h - 11 * size.em; // 아래 버튼 자리에는 안 보임
        if (p.id === live.current.targetId) { // 오늘 갈 곳은 화면 밖이어도 가장자리에 보여 줌
          show = true;
          x = THREE.MathUtils.clamp(x, hw, size.w - hw);
          y = THREE.MathUtils.clamp(y, (x + hw > size.w - 13 * size.em && !live.current.reduceMotion ? 13.4 : 10) * size.em + hh, size.h - 11.4 * size.em - hh); // 위 상태 줄·아래 버튼에 가리지 않게
        }
        el.style.visibility = show ? 'visible' : 'hidden';
        el.style.transform = `translate(-50%, -50%) translate(${x.toFixed(1)}px, ${y.toFixed(1)}px)`;
      }
    };

    const tell = (id) => { if (id !== near) { near = id; live.current.onNear?.(id); } };

    let lastT = performance.now();
    const frame = (now) => {
      if (dead) return;
      raf = requestAnimationFrame(frame);
      const dt = Math.min(.05, (now - lastT) / 1000);
      lastT = now;
      if (live.current.paused) return;
      const calm = live.current.reduceMotion;
      let mx = 0;
      let mz = 0;
      Object.keys(keys).forEach((k) => { mx += KEYS[k][0]; mz += KEYS[k][1]; });
      let moving = false;
      if (mx || mz) {
        path = [];
        const l = Math.hypot(mx, mz);
        const n = slide(pos, (mx / l) * SPEED * dt, (mz / l) * SPEED * dt);
        moving = n.x !== pos.x || n.z !== pos.z;
        heading = Math.atan2(mx, mz);
        Object.assign(pos, n);
      } else if (path.length) {
        let left = SPEED * dt;
        while (left > 0 && path.length) {
          const dx = path[0].x - pos.x;
          const dz = path[0].z - pos.z;
          const d = Math.hypot(dx, dz);
          if (d > .01) heading = Math.atan2(dx, dz);
          if (d <= left) { Object.assign(pos, path.shift()); left -= d; } else { pos.x += (dx / d) * left; pos.z += (dz / d) * left; left = 0; }
        }
        moving = true;
        if (!path.length) heading = placeNear(pos) ? Math.PI : heading; // 다 왔으면 건물 쪽 보기
      }
      if (!path.length && !(mx || mz)) tell(placeNear(pos));
      else if (near && placeNear(pos) !== near) tell(null);
      if (person) {
        const g = person.group;
        let turn = heading - g.rotation.y;
        turn = Math.atan2(Math.sin(turn), Math.cos(turn));
        g.rotation.y += calm ? turn : turn * Math.min(1, dt * 12);
        stride = moving ? stride + dt * 11 : 0;
        const s = calm ? 0 : Math.sin(stride) * .75;
        g.position.set(pos.x, calm ? 0 : Math.abs(Math.sin(stride)) * .1, pos.z);
        person.limbs.legL.rotation.x = s;
        person.limbs.legR.rotation.x = -s;
        person.limbs.armL.rotation.x = -s;
        person.limbs.armR.rotation.x = s;
      }
      if (arrow) {
        const p = TOWN_PLACES.find((x) => x.id === live.current.targetId);
        arrow.visible = Boolean(p) && near !== p.id;
        if (p) { const s = standPoint(p); arrow.position.set(s.x, 1.2 + (calm ? 0 : Math.sin(now / 260) * .22), s.z + .3); }
      }
      if (!calm) {
        // 문 앞 사람: 학생이 가까이 오면 손 흔들기
        npcs.forEach((n) => {
          const close = Math.hypot(pos.x - n.x, pos.z - n.z) < 5;
          const up = n.limbs.armR.rotation;
          up.z += ((close ? 2.3 + Math.sin(now / 130) * .3 : 0) - up.z) * Math.min(1, dt * 8);
        });
        clouds.forEach((c, i) => { c.position.x += dt * (.25 + i * .06); if (c.position.x > 34) c.position.x = -34; });
      }
      placeCamera(dt);
      renderer.render(scene, camera);
      placeLabels();
    };

    loadModels().then((parts) => {
      if (dead) return;
      TOWN_PLACES.forEach((p) => {
        const o = clonePart(parts, `b_${p.id}`);
        o.position.set(p.x, 0, p.z);
        scene.add(o);
        if (p.npcDx === undefined) return;
        const i = TOWN_PLACES.indexOf(p);
        const n = buildPerson(parts, { ...AVATAR_PRESETS[i % AVATAR_PRESETS.length], top: p.npcTop }, made);
        n.x = p.x + p.npcDx;
        n.z = p.z + 3.3;
        n.group.position.set(n.x, 0, n.z);
        scene.add(n.group);
        npcs.push(n);
      });
      TOWN_PROPS.forEach((p) => {
        const o = clonePart(parts, `p_${p.kind}`);
        o.position.set(p.x, 0, p.z);
        scene.add(o);
      });
      [[-22, -20], [6, -23], [24, -16]].forEach(([x, z]) => {
        const c = clonePart(parts, 'p_cloud');
        c.traverse((m) => { m.castShadow = false; });
        c.position.set(x, 3.5, z);
        scene.add(c);
        clouds.push(c);
      });
      arrow = clonePart(parts, 'p_arrow');
      arrow.scale.setScalar(.8);
      scene.add(arrow);
      person = buildPerson(parts, avatar, made);
      scene.add(person.group);
      setReady(true);
      raf = requestAnimationFrame(frame);
    }).catch(() => { if (!dead) live.current.onFail?.(); });

    const ray = new THREE.Raycaster();
    const onTap = (e) => {
      const r = canvas.getBoundingClientRect();
      ray.setFromCamera(new THREE.Vector2(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1), camera);
      const all = ray.intersectObjects(scene.children, true)[0];
      if (!all) return;
      // 건물을 눌렀으면 그 건물 문 앞으로
      const b = TOWN_PLACES.find((p) => Math.abs(all.point.x - p.x) < 3.4 && Math.abs(all.point.z - p.z) < 3.2 && all.object !== grass);
      path = findPath(pos, b ? standPoint(b) : { x: all.point.x, z: all.point.z });
    };
    const typing = (el) => !!el && (el.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(el.tagName));
    const onKeyDown = (e) => {
      if (!KEYS[e.key] || e.altKey || e.ctrlKey || e.metaKey || typing(e.target) || live.current.paused) return;
      e.preventDefault();
      keys[e.key] = true;
    };
    const onKeyUp = (e) => { delete keys[e.key]; };
    const stopKeys = () => { keys = {}; };
    const onLost = (e) => { e.preventDefault(); live.current.onFail?.(); };
    canvas.addEventListener('click', onTap);
    canvas.addEventListener('webglcontextlost', onLost);
    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    window.addEventListener('blur', stopKeys);
    return () => {
      dead = true;
      cancelAnimationFrame(raf);
      observer.disconnect();
      canvas.removeEventListener('click', onTap);
      canvas.removeEventListener('webglcontextlost', onLost);
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
      window.removeEventListener('blur', stopKeys);
      scene.traverse((o) => { if (o.isMesh) o.geometry.dispose(); }); // 모형 자체는 남겨 다음에 다시 씀 (그래픽 메모리만 비움)
      made.forEach((x) => x.dispose());
      sun.shadow.dispose();
      renderer.dispose();
    };
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  return (
    <div className="ow-town" data-testid="ow-town">
      <canvas ref={canvasRef} className="ow-town__canvas" aria-hidden="true" />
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
