import {
  CanvasTexture, DirectionalLight, EquirectangularReflectionMapping, Fog, HemisphereLight, NeutralToneMapping, PerspectiveCamera, PMREMGenerator, Scene, SRGBColorSpace, WebGLRenderer,
} from 'three';

// 3D 장면들이 함께 쓰는 무대: 카메라(그림과 같은 원근), 햇빛, 차와 유리에 비치는 둘레, 버벅이는 컴퓨터에서 작게 그리기

/** 유리와 칠에 비치는 둘레 (하늘·구름·나무·길) — 그림 파일 없이 그려서 만듦 */
function surroundings(rain) {
  const c = document.createElement('canvas'); c.width = 1024; c.height = 512;
  const g = c.getContext('2d');
  const sky = g.createLinearGradient(0, 0, 0, 262);
  if (rain) { sky.addColorStop(0, '#8d9bab'); sky.addColorStop(1, '#c9d2da'); } else { sky.addColorStop(0, '#2f7fd6'); sky.addColorStop(.55, '#7fbcf0'); sky.addColorStop(1, '#e6f3fb'); }
  g.fillStyle = sky; g.fillRect(0, 0, 1024, 262);
  let r = 7; const rnd = () => { r = (r * 16807) % 2147483647; return r / 2147483647; };
  g.fillStyle = rain ? 'rgba(236,240,244,.5)' : 'rgba(255,255,255,.85)';
  for (let i = 0; i < 26; i += 1) { const x = rnd() * 1024; const y = 60 + rnd() * 150; for (let k = 0; k < 6; k += 1) { g.beginPath(); g.ellipse(x + (rnd() - .5) * 90, y + (rnd() - .5) * 14, 14 + rnd() * 30, 6 + rnd() * 10, 0, 0, 7); g.fill(); } }
  for (let x = 0; x < 1024; x += 9) { const h = 10 + rnd() * 30 + 14 * Math.sin(x / 60); g.fillStyle = rnd() > .5 ? '#8c9a7c' : '#6f7f68'; g.beginPath(); g.ellipse(x, 262, 16, Math.max(8, h), 0, 0, 7); g.fill(); }
  for (let i = 0; i < 9; i += 1) { g.fillStyle = ['#e9dcc3', '#d8c9ad', '#c9b79b'][i % 3]; g.fillRect(rnd() * 1024, 222, 46 + rnd() * 60, 40); }
  const road = g.createLinearGradient(0, 262, 0, 512); road.addColorStop(0, '#a39a97'); road.addColorStop(1, '#6f6a6b');
  g.fillStyle = road; g.fillRect(0, 262, 1024, 250);
  const t = new CanvasTexture(c); t.mapping = EquirectangularReflectionMapping; t.colorSpace = SRGBColorSpace;
  return t;
}

/**
 * @param cam { W, H, f 초점 거리(px), h 눈높이(m), yh 지평선 줄(px) } — 1280×720 무대에서 잰 값
 * @param sun 햇빛이 오는 쪽 [오른쪽, 위, 내 뒤]
 */
export function makeStage(canvas, { cam, rain = false, clear = true, fog = [45, 300], sun = [7, 9, 6] }) {
  const renderer = new WebGLRenderer({ canvas, antialias: true, alpha: clear });
  if (clear) renderer.setClearColor(0, 0);
  renderer.toneMapping = NeutralToneMapping; renderer.toneMappingExposure = 1;
  const scene = new Scene();
  const camera = new PerspectiveCamera((2 * Math.atan(cam.H / 2 / cam.f) * 180) / Math.PI, cam.W / cam.H, .12, 400);
  camera.position.set(0, cam.h, 0); camera.setViewOffset(cam.W, cam.H, 0, cam.H / 2 - cam.yh, cam.W, cam.H);
  const pm = new PMREMGenerator(renderer); const env = surroundings(rain);
  const baked = pm.fromEquirectangular(env); env.dispose(); pm.dispose();
  scene.environment = baked.texture; scene.environmentIntensity = rain ? .85 : .95;
  scene.fog = new Fog(rain ? '#b9c3cb' : '#cfe2ee', ...fog);
  scene.add(new HemisphereLight('#dcecff', '#8d8580', rain ? .75 : .6));
  const light = new DirectionalLight('#fff0d6', rain ? .5 : 2.3); light.position.set(...sun); scene.add(light, light.target);
  const lost = (e) => e.preventDefault(); canvas.addEventListener('webglcontextlost', lost);
  return {
    renderer, scene, camera,
    draw() { renderer.render(scene, camera); },
    dispose() { canvas.removeEventListener('webglcontextlost', lost); baked.dispose(); renderer.dispose(); },
  };
}

const MAX_PIXELS = 2.4e6;
let weak = false;
/** 작게 그려도 못 따라가는 컴퓨터인가 → 그다음부터는 모든 장면이 예전 그림을 씀 (앱을 다시 열 때까지) */
export const isWeak = () => weak;
export const setWeak = () => { weak = true; };
/** 화면 크기에 맞추고, 버벅이면 조금씩 작게 그림. watch(걸린 ms) = 움직이는 동안 장마다 부름. 그래도 안 되면 onWeak */
export function fitStage(stage, canvas, cam, onChange, onWeak) {
  let quality = 1; let slow = 0; let bad = 0;
  const fit = () => {
    const w = canvas.clientWidth || cam.W; const h = canvas.clientHeight || cam.H;
    const ratio = Math.min(window.devicePixelRatio || 1, 2, Math.sqrt(MAX_PIXELS / (w * h))) * quality;
    stage.renderer.setPixelRatio(Math.max(.5, ratio)); stage.renderer.setSize(w, h, false); onChange?.();
  };
  const ro = new ResizeObserver(fit); ro.observe(canvas); fit();
  return {
    watch(took) {
      if (quality <= .52 && took > 110 && took < 1500 && !weak) { bad += 1; if (bad > 14) { weak = true; onWeak?.(); } }
      if (took > 400) return; slow = took > 34 ? slow + 1 : Math.max(0, slow - .5); if (slow > 16 && quality > .5) { quality *= .8; slow = 0; fit(); }
    },
    stop() { ro.disconnect(); },
  };
}
