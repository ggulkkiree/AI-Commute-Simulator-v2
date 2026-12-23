import { BufferAttribute, BufferGeometry, CustomBlending, DoubleSide, LinearFilter, LinearMipmapLinearFilter, Mesh, OneFactor, OneMinusSrcAlphaFactor, OrthographicCamera, PlaneGeometry, Scene, ShaderMaterial, TextureLoader, Vector2, Vector3, Vector4, WebGLRenderer } from 'three';

// 버스 안 그림을 three.js로 흔듦. 얼마나 흔들릴지는 흔들림 계산(native/ride_physics.cpp, C++)이 정하고, 여기서는 그림에 옮기기만 함
// - 손잡이: 그림에서 떼어 낸 조각(scripts/cabin/cut_straps.py)을 봉에 매단 자리에서 3차원으로 돌림. 노란 기둥은 손잡이 앞에 한 번 더 그림
// - 사람: 허리에서 기울어짐 (그림을 그물에 입혀 그 둘레만 부드럽게 당김)
// - 내 머리: 서면 버스 안이 다가오고, 흔들리면 비켜남. 달리면 길가 그늘이 앞에서 뒤로 아주 옅게 지나감
// 자리는 모두 1672×941 그림에서 잰 px
const W = 1672;
const H = 941;
const SEATS = {
  stand: {
    pic: 'bus-cabin-plate', hang: 'bus-cabin-straps', vp: [875, 370], f: 900,
    // [봉에 매단 자리 x, y, 조각의 왼쪽, 위, 오른쪽, 아래]
    straps: [
      [650, 140, 623, 145, 674, 234], [690, 171, 672, 175, 711, 254], [1102, 105, 1079, 109, 1134, 213], [1050, 157, 1031, 158, 1071, 245],
      [1017, 186, 999, 186, 1033, 260], [1247, -28, 1213, -20, 1289, 132], [1345, -120, 1293, -20, 1405, 38], [1532, -130, 1476, -20, 1591, 100],
    ],
    front: [1130, 90, 1152, 474], // 손잡이보다 앞에 있는 기둥
    // [허리 x, y, 머리 x, y, 꽉 따라 움직이는 둘레, 안 움직이는 둘레]
    people: [[677, 469, 667, 355, 48, 69], [1233, 469, 1219, 341, 56, 83], [1016, 403, 1016, 357, 27, 44]],
  },
  sit: {
    pic: 'bus-seat', vp: [728, 294], f: 950,
    straps: [],
    people: [[183, 496, 180, 371, 53, 77], [407, 447, 404, 336, 41, 63], [980, 475, 980, 379, 56, 80], [573, 416, 567, 328, 17, 25]],
  },
};
const N = 12;
const BODY = 0.55; // 허리에서 머리까지 (m)
const HANG = 0.26; // 봉에서 손잡이 끝까지 (m)
const NEAR = 2.2; // 내 머리가 움직일 때 기준이 되는 거리 (m)
const ZOOM = 1.04; // 가만히 있을 때 조금 크게 (흔들려도 그림 끝이 안 보이게). busCabin.css의 .cabin__in 과 같은 값

const HEAD = `
#define N ${N}
uniform vec3 uHead; uniform vec3 uCam; varying vec2 vUv; varying vec2 vAt;
void place(vec2 p) {
  vAt = position.xy - uCam.xy;
  p = uCam.xy + (p - uCam.xy) * uHead.z + uHead.xy;
  gl_Position = vec4(p.x / ${W}. * 2. - 1., 1. - p.y / ${H}. * 2., 0., 1.);
  vUv = vec2(position.x / ${W}., 1. - position.y / ${H}.);
}`;
const PLATE = `${HEAD}
uniform vec4 uSeg[N]; uniform vec4 uMat[N];
void main() {
  vec2 p = position.xy; vec2 d = vec2(0.);
  for (int i = 0; i < N; i++) {
    vec2 a = uSeg[i].xy; vec2 ab = uSeg[i].zw - a; vec2 r = p - a;
    float q = length(r - ab * clamp(dot(r, ab) / max(dot(ab, ab), 1e-6), 0., 1.));
    float w = 1. - smoothstep(uMat[i].z, uMat[i].w, q);
    d += w * vec2(uMat[i].x * r.x - uMat[i].y * r.y, uMat[i].y * r.x + uMat[i].x * r.y);
  }
  place(p + d);
}`;
const STRAP = `${HEAD}
attribute float aPart; uniform vec3 uPivot[N]; uniform vec2 uSwing[N];
void main() {
  int i = int(aPart + .5);
  vec3 P = uPivot[i]; float th = uSwing[i].x; float ph = uSwing[i].y;
  float k = P.z / uCam.z; // 그 거리에서 1px이 몇 m인지
  vec2 r = (position.xy - P.xy) * k;
  vec2 q = vec2(r.x * cos(ph) + r.y * sin(ph), r.y * cos(ph) - r.x * sin(ph));
  vec2 c = (P.xy - uCam.xy) * k;
  place(uCam.xy + uCam.z * vec2(c.x + q.x, c.y + q.y * cos(th)) / (P.z + q.y * sin(th)));
}`;
const PAINT = `
uniform sampler2D uMap; uniform float uPos; varying vec2 vUv; varying vec2 vAt;
float hash(float n) { return fract(sin(n * 91.7) * 4375.5); }
void main() {
  vec4 c = texture2D(uMap, vUv);
  float far = 950. / max(abs(vAt.x) + abs(vAt.y) * .5, 60.); // 앞뒤로 얼마나 먼 자리인지
  float x = (uPos + far * 1.6) / 22.; float i = floor(x); float t = smoothstep(0., 1., fract(x));
  c.rgb *= 1. + (mix(hash(i), hash(i + 1.), t) - .5) * .1;
  gl_FragColor = c;
}`;

function strapQuads(straps) {
  const pos = []; const part = []; const index = [];
  straps.forEach(([, , x0, y0, x1, y1], i) => {
    const at = pos.length / 3; const rows = 6;
    for (let r = 0; r <= rows; r += 1) for (const x of [x0, x1]) { pos.push(x, y0 + ((y1 - y0) * r) / rows, 0); part.push(i); }
    for (let r = 0; r < rows; r += 1) { const k = at + r * 2; index.push(k, k + 1, k + 2, k + 1, k + 3, k + 2); }
  });
  const g = new BufferGeometry();
  g.setAttribute('position', new BufferAttribute(new Float32Array(pos), 3));
  g.setAttribute('aPart', new BufferAttribute(new Float32Array(part), 1));
  g.setIndex(index);
  return g;
}

/** canvas에 버스 안을 그림. 그림을 다 받으면 { straps, people, render(out, pos), dispose } — WebGL이 없으면 오류를 던짐(부르는 쪽이 멈춘 그림을 그대로 씀) */
export async function createCabinWarp(canvas, seat, base) {
  const S = SEATS[seat];
  const renderer = new WebGLRenderer({ canvas, alpha: true, antialias: false, premultipliedAlpha: true, powerPreference: 'low-power' });
  renderer.setClearColor(0x000000, 0);
  const loader = new TextureLoader();
  const load = (name) => loader.loadAsync(`${base}images/scenes/v4/${name}.webp`).then((map) => { map.premultiplyAlpha = true; map.minFilter = LinearMipmapLinearFilter; map.magFilter = LinearFilter; return map; });
  const maps = await Promise.all([load(S.pic), S.hang && load(S.hang)].filter(Boolean)).catch((e) => { renderer.dispose(); throw e; });

  const fill = (make) => Array.from({ length: N }, (_, i) => make(i));
  const shared = { uHead: { value: new Vector3(0, 0, ZOOM) }, uCam: { value: new Vector3(...S.vp, S.f) }, uPos: { value: 0 } };
  const seg = fill((i) => (S.people[i] ? new Vector4(...S.people[i].slice(0, 4)) : new Vector4(-9999, -9999, -9999, -9998)));
  const mat = fill((i) => new Vector4(0, 0, S.people[i]?.[4] ?? 0, S.people[i]?.[5] ?? 1));
  const pivot = fill((i) => { const p = S.straps[i]; return p ? new Vector3(p[0], p[1], (HANG * S.f) / (p[5] - p[1])) : new Vector3(0, 0, 1); });
  const swing = fill(() => new Vector2());
  const paint = (vertexShader, map, uniforms) => new ShaderMaterial({
    vertexShader, fragmentShader: PAINT, transparent: true, depthTest: false, depthWrite: false, side: DoubleSide,
    blending: CustomBlending, blendSrc: OneFactor, blendDst: OneMinusSrcAlphaFactor,
    uniforms: { ...shared, ...uniforms, uMap: { value: map } },
  });
  const plate = paint(PLATE, maps[0], { uSeg: { value: seg }, uMat: { value: mat } });
  const plane = (x0, y0, x1, y1, nx, ny) => new PlaneGeometry(x1 - x0, y1 - y0, nx, ny).translate((x0 + x1) / 2, (y0 + y1) / 2, 0);
  const layers = [[plane(0, 0, W, H, 168, 94), plate]];
  if (S.hang) layers.push([strapQuads(S.straps), paint(STRAP, maps[1], { uPivot: { value: pivot }, uSwing: { value: swing } })]);
  if (S.front) layers.push([plane(...S.front, 2, 24), plate]);
  const scene = new Scene();
  layers.forEach(([g, m], i) => { const mesh = new Mesh(g, m); mesh.frustumCulled = false; mesh.renderOrder = i; scene.add(mesh); });
  const camera = new OrthographicCamera(-1, 1, 1, -1, 0, 1);

  // 사람: 머리가 앞뒤 th·좌우 ph 만큼 기울면 그림에서는 어디로 가는지 → 그만큼 돌리고 늘리는 값 (복소수 나눗셈: 새 자리 ÷ 처음 자리)
  const lean = (i, th, ph) => {
    const s = seg[i];
    const ax = s.z - s.x; const ay = s.w - s.y;
    const z = (BODY * S.f) / Math.hypot(ax, ay); const k = z / S.f;
    const tz = z + BODY * Math.sin(th);
    const bx = S.vp[0] + (S.f * ((s.x - S.vp[0]) * k + ax * k + BODY * Math.sin(ph))) / tz - s.x;
    const by = S.vp[1] + (S.f * ((s.y - S.vp[1]) * k + ay * k * Math.cos(th) * Math.cos(ph))) / tz - s.y;
    const q = ax * ax + ay * ay;
    mat[i].x = (bx * ax + by * ay) / q - 1; mat[i].y = (by * ax - bx * ay) / q;
  };
  const lim = (x, m) => Math.max(-m, Math.min(m, x));
  let w = 0;
  return {
    straps: S.straps.length, people: S.people.length,
    render(o, pos = 0) {
      const width = Math.min(W, Math.round((canvas.clientWidth || 1280) * Math.min(1.25, devicePixelRatio || 1)));
      if (width !== w) { w = width; renderer.setSize(w, Math.round((w * 9) / 16), false); }
      S.straps.forEach((_, i) => swing[i].set(o[6 + i * 2], o[7 + i * 2]));
      S.people.forEach((_, j) => { const i = S.straps.length + j; lean(j, o[6 + i * 2], o[7 + i * 2]); });
      shared.uHead.value.set(lim((-S.f * o[3]) / NEAR, 11), lim((S.f * o[4]) / NEAR, 8), ZOOM + Math.max(-.018, Math.min(.075, o[5] / NEAR)));
      shared.uPos.value = pos % 22000;
      renderer.render(scene, camera);
    },
    dispose() { layers.forEach(([g, m]) => { g.dispose(); m.dispose(); }); maps.forEach((m) => m.dispose()); renderer.dispose(); renderer.forceContextLoss(); },
  };
}
