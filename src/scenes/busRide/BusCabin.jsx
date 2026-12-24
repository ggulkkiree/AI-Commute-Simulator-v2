import { useEffect, useImperativeHandle, useRef, useState } from 'react';
import { CAM, SEAT_CAM, project as projectWith, visible } from '../../engine/busView.js';
import { loadRidePhysics } from '../../engine/ridePhysics.js';
import './busCabin.css';

// 버스 안에서 보는 화면 (선생님 2026-12-23: '버스 타고 갈 때 전처럼 버스 내부에서 보는 걸로')
// - 버스 안 그림의 창문을 뚫고, 그 뒤에서 거리가 실제 원근으로 지나감 (출근 연습·오픈월드가 함께 씀)
// - 부르는 쪽이 view.current.draw(pos, items, sec, 빠르기, 지난 시간)으로 버스가 온 거리를 알려 줌
// - 흔들림(2026-12-24): 빠르기 → C++(wasm)로 버스·손잡이·승객·내 머리의 움직임 계산 → three.js로 버스 안 그림을 흔듦(cabinWarp.js).
//   WebGL이 없거나 '움직임 줄이기'면 멈춘 그림(img)을 그대로 씀
// - seat: 'stand' = 통로에 서서 / 'sit' = 오른쪽 창가에 앉아서 (선생님 2026-12-24: 의자가 그림과 따로 떠 있던 것을 앉은 눈높이 그림으로)
const URL0 = import.meta.env.BASE_URL;
const K = .7; // 창밖은 조금 작게 그려 가볍게
const PICS = ['apartment', 'bank', 'church', 'factory', 'fringe', 'gate', 'hanok', 'hanok2', 'market', 'park', 'pavilion', 'pharmacy', 'public', 'shop', 'store', 'tree'];
const cache = new Map();
function picture(url) {
  if (!cache.has(url)) { const im = new Image(); im.src = url; cache.set(url, im); }
  return cache.get(url);
}
const pic = (name) => picture(`${URL0}town/map/${name}.webp`);
const ready = (im) => im.complete && im.naturalWidth > 0;

export default function BusCabin({ viewRef, moving = false, seat = 'stand', children }) {
  const canvasRef = useRef(null);
  const warpRef = useRef(null); // three.js 캔버스 자리
  const swing = useRef(null); // { ride: 흔들림 계산, warp: 그리는 것 }
  const [live, setLive] = useState(false);
  const last = useRef(null);
  const draw = (pos, items, sec = 0, v = null, dt = 0) => {
    last.current = [pos, items, sec];
    const ctx = canvasRef.current?.getContext('2d');
    const w = swing.current;
    let tilt = null;
    if (w) {
      if (v != null) { if (!w.on) { w.on = true; w.ride.cruise(v); } w.ride.step(v, dt); }
      tilt = w.ride.out;
      w.warp.render(tilt, pos);
    }
    if (ctx) paint(ctx, pos, items, sec, seatRef.current === 'sit' ? SEAT_CAM : CAM, tilt);
  };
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
      canvas.remove();
    };
  }, [seat]);
  const seatRef = useRef(seat); seatRef.current = seat;
  useEffect(() => { if (last.current) draw(...last.current); }, [seat]); // eslint-disable-line react-hooks/exhaustive-deps
  useImperativeHandle(viewRef, () => ({ draw, kick: (power) => swing.current?.ride.kick(power) }), []); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { // 그림이 늦게 오면 다시 그림
    const list = [...PICS.map(pic), picture(`${URL0}images/scenes/v4/car.svg`)].filter((im) => !ready(im));
    const again = () => { if (last.current) draw(...last.current); };
    list.forEach((im) => im.addEventListener('load', again));
    return () => list.forEach((im) => im.removeEventListener('load', again));
  }, []); // eslint-disable-line react-hooks/exhaustive-deps
  return (
    <div className={`cabin is-${seat} ${moving ? 'is-moving' : ''} ${live ? 'is-live' : ''}`}>
      <canvas ref={canvasRef} className="cabin__out" width={Math.round(CAM.w * K)} height={Math.round(CAM.h * K)} aria-hidden="true" />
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
  ctx.setTransform(K, 0, 0, K, 0, 0);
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
  flat(ctx, '#d9d0c2', 2.6, 9.5, NEAR, FAR);
  flat(ctx, '#d9d0c2', -13.5, -8.4, NEAR, FAR);
  flat(ctx, '#7d828b', -8.4, 2.6, NEAR, FAR);
  flat(ctx, '#f0ebe0', 2.6, 2.85, NEAR, FAR);
  flat(ctx, '#f0ebe0', -8.65, -8.4, NEAR, FAR);
  flat(ctx, '#e9b93c', -1.98, -1.82, NEAR, FAR);
  for (let z = 8 - (pos % 8); z < 90; z += 8) flat(ctx, '#f4f4f0', -5.2, -5.05, Math.max(NEAR, z), Math.max(NEAR, z + 3.2));
  for (let z = 3 - (pos % 3); z < 60; z += 3) if (z > NEAR) flat(ctx, 'rgba(120,105,85,.22)', 2.85, 9.5, z, z + .1); // 보도 줄눈

  const list = visible(items, pos);
  for (const it of list.filter((x) => x.kind === 'river')) river(ctx, it, pos);
  let hazed = false;
  const haze = () => { hazed = true; ctx.globalAlpha = 1; const [, y] = project(0, 9, 48); ctx.fillStyle = 'rgba(223,240,248,.3)'; ctx.fillRect(0, y - 90, cam.w, cam.vy - y + 90 + 26); };
  let cars = sec > 0 ? [0, 1, 2].map((i) => ({ kind: 'car', x: i % 2 ? -3.7 : -6.7, z: pos + 118 - ((sec * 9 + pos + i * 47) % 141) })) : [];
  const drawCars = (from) => { cars = cars.filter((c) => { if (c.z < from) return true; wall(ctx, picture(`${URL0}images/scenes/v4/car.svg`), c.x, c.z, 4.6, 0, pos, 1.55); return false; }); };
  for (const it of list) {
    const z = it.z - pos;
    if (!hazed && z < 48) haze();
    drawCars(it.z + 6);
    ctx.globalAlpha = Math.min(1, Math.max(0, (126 - z) / 26));
    if (it.kind === 'wall') wall(ctx, pic(it.pic), it.x, it.z, it.w, 0, pos);
    else if (it.kind === 'tree') tree(ctx, it, z);
    else if (it.kind === 'stop') { if (it.born != null) ctx.globalAlpha = Math.min(1, (sec - it.born) / .4 + (sec ? .15 : 1)); stop(ctx, it, z); }
  }
  ctx.globalAlpha = 1;
  drawCars(-Infinity);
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
  const [x, y] = project(it.x, 0, z);
  ctx.fillStyle = '#56606c'; ctx.fillRect(x - .05 * k, y - 2.95 * k, .1 * k, 2.95 * k);
  // 이름판
  ctx.font = `900 ${.28 * k}px "Pretendard", "Noto Sans KR", sans-serif`;
  const w = Math.max(1.5 * k, ctx.measureText(it.name).width + .4 * k);
  ctx.fillStyle = '#fff'; round(ctx, x - w / 2 - .05 * k, y - 3.35 * k, w + .1 * k, .7 * k, .16 * k);
  ctx.fillStyle = it.goal ? '#d95f00' : '#1f5fc4'; round(ctx, x - w / 2, y - 3.3 * k, w, .6 * k, .13 * k);
  ctx.fillStyle = '#fff'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.fillText(it.name, x, y - 2.99 * k);
}
function round(ctx, x, y, w, h, r) { ctx.beginPath(); ctx.roundRect(x, y, w, h, r); ctx.fill(); }
function river(ctx, it, pos) {
  const a = Math.max(NEAR, it.z - pos); const b = it.z + it.len - pos;
  if (b <= a) return;
  for (const [x1, x2] of [[2.85, 160], [-160, -8.65]]) {
    flat(ctx, '#6cbfe0', x1, x2, a, b);
    for (let i = 0; i < 6; i += 1) { const z = it.z + 2 + i * 3.4 - pos; if (z > a) flat(ctx, 'rgba(255,255,255,.4)', x1 > 0 ? 6 + i * 3 : -20 - i * 4, x1 > 0 ? 9 + i * 4 : -14 - i * 3, z, z + .25); }
  }
  for (const x of [2.95, -8.75]) { // 다리 난간
    quad(ctx, '#e8e2d6', [project(x, .85, a), project(x, 1.05, a), project(x, 1.05, b), project(x, .85, b)]);
    for (let z = it.z; z <= it.z + it.len; z += 2) { const d = z - pos; if (d > a) quad(ctx, '#e8e2d6', [project(x, 0, d), project(x, .9, d), project(x, .9, d + .3), project(x, 0, d + .3)]); }
  }
}
