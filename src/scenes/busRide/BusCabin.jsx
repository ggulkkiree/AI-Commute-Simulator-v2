import { useEffect, useImperativeHandle, useRef, useState } from 'react';
import { CAM, FRONTS, ROAD, SEAT_CAM, project as projectWith, visible } from '../../engine/busView.js';
import { DASH } from '../../engine/realSize.js';
import { loadRidePhysics } from '../../engine/ridePhysics.js';
import WeatherFall from '../../ui/WeatherFall.jsx';
import { sfx, useLoop } from '../../ui/sfx.js';
import './busCabin.css';

// 버스 안에서 보는 화면 (선생님 2026-12-23: '버스 타고 갈 때 전처럼 버스 내부에서 보는 걸로')
// - 버스 안 그림의 창문을 뚫고, 그 뒤에서 거리가 실제 원근으로 지나감 (출근 연습·오픈월드가 함께 씀)
// - 거리는 3D (street3d/ride.js, 선생님 2026-12-25 '다른 것들도 평면으로 지나가고'). 못 쓰거나 아직 못 받았으면 아래 paint()의 그림 거리
// - 부르는 쪽이 view.current.draw(pos, items, sec, 빠르기, 지난 시간)으로 버스가 온 거리를 알려 줌
// - 흔들림(2026-12-24): 빠르기 → C++(wasm)로 버스·손잡이·승객·내 머리의 움직임 계산 → three.js로 버스 안 그림을 흔듦(cabinWarp.js).
//   WebGL이 없거나 '움직임 줄이기'면 멈춘 그림(img)을 그대로 씀
// - seat: 'stand' = 통로에 서서 / 'sit' = 오른쪽 창가에 앉아서 (선생님 2026-12-24: 의자가 그림과 따로 떠 있던 것을 앉은 눈높이 그림으로)
const URL0 = import.meta.env.BASE_URL;
// 창밖 그림의 크기: 보이는 크기에 맞춰 또렷하게(큰 화면일수록 크게), 버벅이는 컴퓨터에서는 작게 그려 가볍게
const SMALL = .7;
const SLOW_SEC = 1 / 36; // 한 장 그리는 사이가 이보다 길면 버벅이는 것
const WEAK_SEC = 1 / 10;
let slow = false; // 한 번 버벅였으면 앱을 다시 열 때까지 작게
const sharpness = (el) => (slow ? SMALL : Math.min(1, Math.max(SMALL, ((el?.clientWidth ?? 0) * (window.devicePixelRatio || 1)) / CAM.w)));
const cache = new Map();
function picture(url) {
  if (!cache.has(url)) { const im = new Image(); im.src = url; cache.set(url, im); }
  return cache.get(url);
}
const pic = (name) => picture(`${URL0}town/front/${name}.webp`); // 길에서 본 앞모습 (안내판의 작은 그림은 town/map: 같은 건물)
const ready = (im) => im.complete && im.naturalWidth > 0;

export default function BusCabin({ viewRef, moving = false, seat = 'stand', sky = null, children }) {
  const canvasRef = useRef(null);
  const solidRef = useRef(null); // 3D 거리 캔버스
  const solid = useRef(null);
  const [deep, setDeep] = useState(false); // 3D 거리가 준비됨
  const warpRef = useRef(null); // three.js 캔버스 자리
  const swing = useRef(null); // { ride: 흔들림 계산, warp: 그리는 것 }
  const [live, setLive] = useState(false);
  const last = useRef(null);
  const frames = useRef({ n: 0, sec: 0 });
  useLoop('rain', sky === 'rain' ? .8 : 0); useEffect(() => () => sfx.loop('engine', 0), []);
  const fit = () => { // 창밖 캔버스를 알맞은 크기로 (크기가 바뀌면 그림이 지워지므로 다시 그림)
    const c = canvasRef.current; if (!c) return;
    const w = Math.round(CAM.w * sharpness(c));
    if (c.width === w) return;
    c.width = w; c.height = Math.round((w * CAM.h) / CAM.w); solid.current?.size(w, c.height);
    if (last.current) draw(...last.current);
  };
  const watch = (dt) => { // 달리는 동안 45장마다: 버벅이면 작게
    const f = frames.current; f.n += 1; f.sec += dt;
    if (f.n < 45) return;
    if (!slow && f.sec / f.n > SLOW_SEC) { slow = true; fit(); } else if (slow && solid.current && f.sec / f.n > WEAK_SEC) { solid.current.dispose(); solid.current = null; setDeep(false); import('../street3d/stage.js').then((m) => m.setWeak()); } // 작게 그려도 버벅이면 그림 거리로
    f.n = 0; f.sec = 0;
  };
  const draw = (pos, items, sec = 0, v = null, dt = 0) => {
    last.current = [pos, items, sec];
    if (v > 0 && dt > 0) watch(dt);
    sfx.loop('engine', v > 0 ? .28 + (.5 * v) / 11 : .2); // 달리는 빠르기만큼
    const ctx = canvasRef.current?.getContext('2d');
    const w = swing.current;
    let tilt = null;
    if (w) {
      if (v != null) { if (!w.on) { w.on = true; w.ride.cruise(v); } w.ride.step(v, dt); } else if (!sec && w.on) { w.on = false; w.ride.reset(w.warp.straps, w.warp.people, 7); } // sec 0 = 움직임 줄이기: 기울어진 채 멈추지 않게
      tilt = w.ride.out;
      w.warp.render(tilt, pos);
    }
    const cam = seatRef.current === 'sit' ? SEAT_CAM : CAM;
    if (solid.current) solid.current.draw(pos, items, sec, cam, tilt); else if (ctx) paint(ctx, pos, items, sec, cam, tilt);
  };
  useEffect(() => { // 3D 거리 준비
    let off = false; const el = solidRef.current;
    const lost = () => { solid.current?.dispose(); solid.current = null; setDeep(false); };
    el.addEventListener('webglcontextlost', lost);
    import('../street3d/ride.js').then(async ({ makeRide }) => {
      const r = await makeRide(el, { rain: sky === 'rain' });
      if (off) { r.dispose(); return; }
      const c = canvasRef.current; r.size(c.width, c.height); solid.current = r;
      if (last.current) draw(...last.current);
      setDeep(true);
    }).catch(() => { solid.current = null; });
    return () => { off = true; el.removeEventListener('webglcontextlost', lost); solid.current?.dispose(); solid.current = null; };
  }, []); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { // 흔들림 준비 (three.js와 C++ 계산기를 그때 받아 옴)
    const box = warpRef.current;
    if (!box || box.closest('.stage--reduce-motion') || matchMedia('(prefers-reduced-motion: reduce)').matches) return undefined;
    let off = false;
    const canvas = document.createElement('canvas');
    const lost = () => { swing.current = null; setLive(false); };
    canvas.addEventListener('webglcontextlost', lost);
    box.append(canvas);
    (async () => {
      const [{ createCabinWarp }, ride] = await Promise.all([import('./cabinWarp.js'), loadRidePhysics(`${URL0}wasm/ride.wasm`)]);
      if (off) return;
      const warp = await createCabinWarp(canvas, seat, URL0);
      if (off) { warp.dispose(); return; }
      ride.reset(warp.straps, warp.people, 7);
      swing.current = { ride, warp, on: false };
      warp.render(ride.out);
      setLive(true);
    })().catch(() => { swing.current = null; }); // WebGL이 없으면 멈춘 그림 그대로
    return () => {
      off = true;
      canvas.removeEventListener('webglcontextlost', lost);
      swing.current?.warp.dispose();
      swing.current = null;
      setLive(false); // 다음 것이 준비될 때까지 멈춘 그림
      canvas.remove();
    };
  }, [seat]);
  const seatRef = useRef(seat); seatRef.current = seat;
  useEffect(() => { fit(); window.addEventListener('resize', fit); return () => window.removeEventListener('resize', fit); }, []); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { if (last.current) draw(...last.current); }, [seat]); // eslint-disable-line react-hooks/exhaustive-deps
  useImperativeHandle(viewRef, () => ({ draw, kick: (power) => swing.current?.ride.kick(power) }), []); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { // 그림이 늦게 오면 다시 그림
    const list = [...FRONTS.map(pic), picture(`${URL0}images/scenes/v4/car.svg`)].filter((im) => !ready(im));
    const again = () => { if (last.current) draw(...last.current); };
    list.forEach((im) => im.addEventListener('load', again));
    return () => list.forEach((im) => im.removeEventListener('load', again));
  }, []); // eslint-disable-line react-hooks/exhaustive-deps
  return (
    <div className={`cabin is-${seat} ${moving ? 'is-moving' : ''} ${live ? 'is-live' : ''}`}>
      <canvas ref={canvasRef} className="cabin__out" width={Math.round(CAM.w * SMALL)} height={Math.round(CAM.h * SMALL)} aria-hidden="true" />
      <canvas ref={solidRef} className={`cabin__out is-solid ${deep ? 'is-ready' : ''}`} aria-hidden="true" />
      <WeatherFall id={sky} glass />
      <img className="cabin__in" src={`${URL0}images/scenes/v4/${seat === 'sit' ? 'bus-seat' : 'bus-cabin'}.webp`} alt={seat === 'sit' ? '버스 창가 자리에 앉아 있어요. 창밖으로 거리가 지나가요' : '버스 안. 창밖으로 거리가 지나가요'} draggable="false" />
      <span ref={warpRef} className="cabin__live" aria-hidden="true" />
      {children}
    </div>
  );
}

let cam = CAM; // 지금 그리는 눈 (앉음/섬). paint가 한 번에 다 그리므로 겹치지 않음
const project = (x, y, z) => projectWith(x, y, z, cam);
const quad = (ctx, color, pts) => {
  ctx.fillStyle = color;
  ctx.beginPath();
  pts.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)));
  ctx.closePath();
  ctx.fill();
};
/** 땅에 누운 띠: x1~x2, z1~z2 */
const flat = (ctx, color, x1, x2, z1, z2) => quad(ctx, color, [project(x1, 0, z1), project(x2, 0, z1), project(x2, 0, z2), project(x1, 0, z2)]);
const NEAR = 1.6;
const FAR = 400;

function paint(ctx, pos, items, sec, view = CAM, tilt = null) {
  // 버스가 기울면(앞뒤·좌우) 창밖이 그만큼 어긋나 보임
  cam = tilt ? { ...view, vy: view.vy + view.f * (tilt[1] - tilt[0] * .25), vx: view.vx + view.f * tilt[2] * .35 } : view;
  const k0 = ctx.canvas.width / view.w;
  ctx.setTransform(k0, 0, 0, k0, 0, 0);
  // 하늘·구름·먼 산
  const sky = ctx.createLinearGradient(0, 0, 0, cam.vy);
  sky.addColorStop(0, '#5eb4f0'); sky.addColorStop(1, '#dff1fb');
  ctx.fillStyle = sky; ctx.fillRect(0, 0, cam.w, cam.vy + 4);
  ctx.fillStyle = 'rgba(255,255,255,.85)';
  for (const [x, y, r] of view === SEAT_CAM ? [[60, 150, 26], [95, 140, 36], [140, 152, 26], [1330, 92, 40], [1390, 72, 58], [1465, 95, 42]] : [[90, 170, 34], [130, 158, 46], [185, 172, 34], [905, 318, 9], [922, 314, 13], [942, 319, 10], [1460, 200, 36], [1510, 184, 50], [1570, 202, 36]]) { ctx.beginPath(); ctx.ellipse(x, y, r * 1.5, r * .7, 0, 0, 7); ctx.fill(); }
  const hill = (color, h, wave, shift) => {
    ctx.fillStyle = color; ctx.beginPath(); ctx.moveTo(0, cam.vy + 2);
    for (let x = 0; x <= cam.w; x += 22) ctx.lineTo(x, cam.vy - h - Math.sin(x / wave + shift) * h * .45 - Math.sin(x / (wave * .37) + shift) * h * .16);
    ctx.lineTo(cam.w, cam.vy + 2); ctx.fill();
  };
  hill('#a9cfc4', 46, 150, 1.2); hill('#8dbf97', 24, 95, 3.4);
  // 땅·길
  ctx.fillStyle = '#a5cc7e'; ctx.fillRect(0, cam.vy, cam.w, cam.h - cam.vy);
  const { curb: [cl, cr], walk: [wl, wr] } = ROAD;
  flat(ctx, '#d9d0c2', cr, wr, NEAR, FAR);
  flat(ctx, '#d9d0c2', wl, cl, NEAR, FAR);
  flat(ctx, '#7d828b', cl, cr, NEAR, FAR);
  flat(ctx, '#f0ebe0', cr, cr + .25, NEAR, FAR);
  flat(ctx, '#f0ebe0', cl - .25, cl, NEAR, FAR);
  flat(ctx, '#e9b93c', ROAD.center[0], ROAD.center[1], NEAR, FAR);
  for (const x of ROAD.dashes) for (let z = DASH.step - (pos % DASH.step); z < 90; z += DASH.step) flat(ctx, '#f4f4f0', x - .07, x + .07, Math.max(NEAR, z), Math.max(NEAR, z + DASH.on));
  for (let z = 3 - (pos % 3); z < 60; z += 3) if (z > NEAR) flat(ctx, 'rgba(120,105,85,.22)', cr + .25, wr, z, z + .1); // 보도 줄눈

  const list = visible(items, pos);
  for (const it of list) { // 건물 앞마당: 건물이 있는 곳은 보도까지 돌을 깔고, 빈 들판은 풀밭 그대로
    const a = Math.max(NEAR, it.z - pos - .7); const b = it.z - pos + it.w + .7;
    if (!['wall', 'fence'].includes(it.kind) || it.pic === 'fringe' || b <= a) continue;
    if (it.x > 0) { flat(ctx, '#e6dfd0', wr, it.x + .3, a, b); flat(ctx, 'rgba(70, 58, 44, .16)', it.x - .9, it.x + .3, a, b); }
    else { flat(ctx, '#e6dfd0', it.x - .3, wl, a, b); flat(ctx, 'rgba(70, 58, 44, .16)', it.x - .3, it.x + .9, a, b); }
  }
  for (const it of list.filter((x) => x.kind === 'river')) river(ctx, it, pos);
  let hazed = false;
  const haze = () => { hazed = true; ctx.globalAlpha = 1; const [, y] = project(0, 9, 48); ctx.fillStyle = 'rgba(223,240,248,.3)'; ctx.fillRect(0, y - 90, cam.w, cam.vy - y + 90 + 26); };
  let cars = sec > 0 ? [0, 1, 2].map((i) => ({ kind: 'car', x: ROAD.oncoming[i % 2], z: pos + 118 - ((sec * 9 + pos + i * 47) % 141) })) : [];
  const drawCars = (from) => { cars = cars.filter((c) => { if (c.z < from) return true; wall(ctx, picture(`${URL0}images/scenes/v4/car.svg`), c.x, c.z, 4.6, 0, pos, 1.55); return false; }); };
  for (const it of list) {
    const z = it.z - pos;
    if (!hazed && z < 48) haze();
    drawCars(it.z + 6);
    const far = Math.min(1, Math.max(0, (126 - z) / 26));
    const on = shown(it, sec);
    if (it.was && on < 1) { ctx.globalAlpha = far * Math.min(1, 2 - 2 * on); wall(ctx, pic(it.was), it.x, it.z, it.wasW, 0, pos); } // 바뀌는 중: 앞 그림과 겹쳐서
    ctx.globalAlpha = far * (it.was ? Math.min(1, 2 * on) : on);
    if (it.kind === 'wall') wall(ctx, pic(it.pic), it.x, it.z, it.w, 0, pos);
    else if (it.kind === 'fence') fence(ctx, it, z);
    else if (it.kind === 'tree') tree(ctx, it, z);
    else if (it.kind === 'stop') stop(ctx, it, z);
  }
  ctx.globalAlpha = 1;
  drawCars(-Infinity);
}

/** 달리는 중에 놓거나 거둔 것: 스르륵 나타나고 사라짐 (sec 0 = 멈춘 그림이라 바로) */
function shown({ born, gone }, sec) {
  if (gone != null) return sec ? Math.max(0, 1 - (sec - gone) / .5) : 0;
  return born == null || !sec ? 1 : Math.min(1, (sec - born) / .5);
}
/** 길을 따라 선 벽에 그림을 붙임 (세로로 잘게 나눠 원근을 맞춤) */
function wall(ctx, im, x, z0, w, base, pos, high) {
  if (!ready(im)) return;
  const right = x > 0;
  x -= cam.side ?? 0; // 앉은 눈은 가운데에서 비켜나 있음
  const edge = (Math.abs(x) * cam.f) / (right ? cam.w - cam.vx + 20 : cam.vx + 20); // 화면 밖으로 나가는 자리
  const a = Math.max(z0 - pos, edge);
  const b = z0 - pos + w;
  if (b <= a) return;
  const h = high ?? (w * im.naturalHeight) / im.naturalWidth;
  const s1 = cam.vx + (cam.f * x) / a; const s2 = cam.vx + (cam.f * x) / b;
  const [l, r] = s1 < s2 ? [s1, s2] : [s2, s1];
  const step = Math.max(2.8, (r - l) / 90);
  for (let sx = l; sx < r; sx += step) {
    const z = (cam.f * x) / (sx + step / 2 - cam.vx);
    const u = Math.min(.996, Math.max(0, (z - (z0 - pos)) / w));
    const k = cam.f / z;
    ctx.drawImage(im, (right ? 1 - u : u) * (im.naturalWidth - 2), 0, 2, im.naturalHeight, sx, cam.vy + (cam.eye - base - h) * k, step + .8, h * k);
  }
}
/** 건물 사이 돌담: 기와를 얹은 낮은 담 */
function fence(ctx, it, z) {
  const a = Math.max(NEAR, z); const b = z + it.w;
  if (b <= a) return;
  const x = it.x + (it.x > 0 ? .4 : -.4); const out = it.x > 0 ? -.35 : .35;
  const band = (color, y1, y2, dx = 0) => quad(ctx, color, [project(x + dx, y1, a), project(x + dx, y1, b), project(x + dx, y2, b), project(x + dx, y2, a)]);
  band('#d8ccb6', 0, 1.6);
  for (const y of [.38, .78, 1.18]) band('rgba(120, 100, 74, .38)', y, y + .05);
  for (let i = 0, d = a + .25; d < b; d += .62, i += 1) for (const [y1, y2, s] of [[0, .38, 0], [.43, .78, .31], [.83, 1.18, 0], [1.23, 1.6, .31]]) if (d + s < b) quad(ctx, 'rgba(120, 100, 74, .3)', [project(x, y1, d + s), project(x, y1, d + s + .05), project(x, y2, d + s + .05), project(x, y2, d + s)]);
  band('#59626c', 1.6, 1.98, out);
  band('#3f474f', 1.9, 2.04, out * .4);
}
function tree(ctx, it, z) {
  const im = pic('tree');
  if (z < 4 || !ready(im)) return;
  const [x, y] = project(it.x, 0, z);
  const h = (it.h * cam.f) / z; const w = (h * im.naturalWidth) / im.naturalHeight;
  if (x + w / 2 > 0 && x - w / 2 < cam.w) ctx.drawImage(im, x - w / 2, y - h, w, h);
}
function stop(ctx, it, z) {
  // 지붕과 기둥 (한옥 지붕 느낌의 정류장)
  const a = z + 3; const b = z + 9;
  if (a > NEAR) {
    const post = (x, d) => quad(ctx, '#4d5a5e', [project(x, 0, d), project(x + .12, 0, d), project(x + .12, 2.5, d), project(x, 2.5, d)]);
    quad(ctx, 'rgba(190,220,225,.55)', [project(5.6, .3, a), project(5.6, .3, b), project(5.6, 2.4, b), project(5.6, 2.4, a)]);
    quad(ctx, '#a8713f', [project(5.2, .5, a + .8), project(5.2, .5, b - .8), project(4.7, .5, b - .8), project(4.7, .5, a + .8)]);
    post(5.6, b); post(3.9, b); post(5.6, a); post(3.9, a);
    quad(ctx, '#59616a', [project(3.4, 2.5, a - .4), project(3.4, 2.5, b + .4), project(4.7, 3.3, b), project(4.7, 3.3, a)]);
    // 기와 골·용마루·처마 끝 (창밖을 스칠 때 빈 판처럼 보이지 않게)
    const roof = (t, d) => project(3.4 + 1.3 * t, 2.5 + .8 * t, d);
    for (let d = a; d < b; d += .6) quad(ctx, '#727b85', [roof(.04, d), roof(.04, d + .2), roof(.96, d + .2), roof(.96, d)]);
    quad(ctx, '#3f464e', [roof(.93, a), roof(.93, b), roof(1.04, b), roof(1.04, a)]);
    quad(ctx, '#e4ddcf', [project(3.4, 2.5, a - .4), project(3.4, 2.5, b + .4), project(3.4, 2.36, b + .4), project(3.4, 2.36, a - .4)]);
    quad(ctx, '#7c6248', [project(3.4, 2.5, a - .4), project(6.1, 2.5, a - .4), project(4.7, 3.3, a)]);
  }
  if (z < 2.4) return;
  const k = cam.f / z;
  const [x, y] = project(cam.side ? it.x + 1.1 : it.x, 0, z); // 앉아서 볼 때는 창틀에 가리지 않게 조금 옆으로
  ctx.fillStyle = '#56606c'; ctx.fillRect(x - .05 * k, y - 2.6 * k, .1 * k, 2.6 * k);
  // 동그란 버스 그림
  const dot = (r, color) => { ctx.fillStyle = color; ctx.beginPath(); ctx.arc(x, y - 2.62 * k, r * k, 0, 7); ctx.fill(); };
  dot(.36, '#fff'); dot(.32, it.goal ? '#d95f00' : '#1f5fc4');
  ctx.fillStyle = '#fff'; round(ctx, x - .17 * k, y - 2.81 * k, .34 * k, .32 * k, .05 * k);
  ctx.fillRect(x - .13 * k, y - 2.5 * k, .07 * k, .06 * k); ctx.fillRect(x + .06 * k, y - 2.5 * k, .07 * k, .06 * k);
  ctx.fillStyle = it.goal ? '#d95f00' : '#1f5fc4'; ctx.fillRect(x - .13 * k, y - 2.77 * k, .26 * k, .14 * k);
  // 이름판 (뒤에 있는 건물의 지붕·간판을 가리지 않게 낮게)
  const w = Math.max(1.5 * k, nameWidth(ctx, it.name) * .28 * k + .4 * k);
  ctx.fillStyle = '#fff'; round(ctx, x - w / 2 - .05 * k, y - 2.13 * k, w + .1 * k, .7 * k, .16 * k);
  ctx.fillStyle = it.goal ? '#d95f00' : '#1f5fc4'; round(ctx, x - w / 2, y - 2.08 * k, w, .6 * k, .13 * k);
  ctx.save();
  ctx.translate(x, y - 1.77 * k); ctx.scale(.28 * k / SIGN, .28 * k / SIGN);
  ctx.font = SIGN_FONT; ctx.fillStyle = '#fff'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.fillText(it.name, 0, 0);
  ctx.restore();
}
// 이름판 글자: 한 크기로 정해 두고 늘이고 줄여 그림 (프레임마다 글꼴을 새로 고르고 너비를 재면 느린 컴퓨터가 버벅임)
const SIGN = 40;
const SIGN_FONT = `900 ${SIGN}px "Pretendard", "Noto Sans KR", sans-serif`;
const widths = new Map();
function nameWidth(ctx, name) {
  if (widths.has(name)) return widths.get(name);
  ctx.font = SIGN_FONT;
  const w = ctx.measureText(name).width / SIGN;
  if (document.fonts?.status !== 'loading') widths.set(name, w);
  return w;
}
function round(ctx, x, y, w, h, r) { ctx.beginPath(); ctx.roundRect(x, y, w, h, r); ctx.fill(); }
function river(ctx, it, pos) {
  const a = Math.max(NEAR, it.z - pos); const b = it.z + it.len - pos;
  if (b <= a) return;
  for (const [x1, x2] of [[ROAD.curb[1] + .25, 160], [-160, ROAD.curb[0] - .25]]) {
    flat(ctx, '#6cbfe0', x1, x2, a, b);
    for (let i = 0; i < 6; i += 1) { const z = it.z + 2 + i * 3.4 - pos; if (z > a && z < b) flat(ctx, 'rgba(255,255,255,.4)', x1 > 0 ? 6 + i * 3 : -20 - i * 4, x1 > 0 ? 9 + i * 4 : -14 - i * 3, z, z + .25); }
  }
  for (const x of [ROAD.curb[1] + .35, ROAD.curb[0] - .35]) { // 다리 난간
    quad(ctx, '#e8e2d6', [project(x, .85, a), project(x, 1.05, a), project(x, 1.05, b), project(x, .85, b)]);
    for (let z = it.z; z <= it.z + it.len; z += 2) { const d = z - pos; if (d > a) quad(ctx, '#e8e2d6', [project(x, 0, d), project(x, .9, d), project(x, .9, d + .3), project(x, 0, d + .3)]); }
  }
}
