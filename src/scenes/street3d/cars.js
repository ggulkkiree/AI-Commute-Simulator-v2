import { Color, DoubleSide, Group, MeshBasicMaterial, MeshPhysicalMaterial, MeshStandardMaterial, SRGBColorSpace, TextureLoader } from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';

// 길에 다니는 3D 자동차 (블렌더로 만든 모형: scripts/blender/build_cars3d.py, 칠: paint_cars.py). 바퀴는 간 만큼 구름
const URL0 = import.meta.env?.BASE_URL ?? '/';
export const PAINTS = ['#f3f1ec', '#2f3a4a', '#7fb5bf', '#c9cdd1', '#a33b34', '#e58a55', '#f0a51e']; // 6 = 택시
const WHEELS = { hatch: [-1.27, 1.25, .325, .79], sedan: [-1.42, 1.40, .33, .80], van: [-1.52, 1.50, .35, .85], truck: [-1.72, 1.36, .34, .78] }; // 앞, 뒤, 반지름, 좌우 (car_shapes.py)
const ROOF = 1.47;

let modelPromise = null;
export function loadCars() {
  modelPromise ??= Promise.all([
    new GLTFLoader().loadAsync(`${URL0}models/cars.glb`),
    ...Object.keys(WHEELS).map((k) => new TextureLoader().loadAsync(`${URL0}models/car-${k}.webp`).then((t) => { t.flipY = false; t.colorSpace = SRGBColorSpace; t.anisotropy = 8; return [k, t]; })),
  ]).then(([gltf, ...skins]) => ({ parts: Object.fromEntries(gltf.scene.children.map((o) => [o.name, o])), skins: Object.fromEntries(skins) })).catch((e) => { modelPromise = null; throw e; });
  return modelPromise;
}

/** 칠 그림의 투명도로 재질을 나눔: 1 = 칠(차 색을 입힘), .5 = 유리(반들거림), 0 = 고무·등 */
function skinMaterial(map, color) {
  const m = new MeshPhysicalMaterial({ map, roughness: .4, clearcoat: .6, clearcoatRoughness: .1, envMapIntensity: .7, vertexColors: true });
  const tint = { value: new Color(color) };
  m.onBeforeCompile = (s) => {
    s.uniforms.uTint = tint;
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nuniform vec3 uTint; float carGlass = 0.; float carRest = 0.;')
      .replace('#include <map_fragment>', `
        vec4 skin = texture2D(map, vMapUv); float isPaint = smoothstep(.7, .95, skin.a); carGlass = smoothstep(.25, .45, skin.a) * (1. - smoothstep(.55, .7, skin.a)); carRest = 1. - smoothstep(.05, .3, skin.a);
        diffuseColor.rgb *= mix(skin.rgb, skin.rgb * uTint, isPaint);`)
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor = mix(mix(roughnessFactor, .07, carGlass), .6, carRest);')
      .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance += (1. - smoothstep(0., .06, skin.a)) * smoothstep(.5, .85, skin.r) * skin.rgb * .5;');
  };
  return m;
}

export function makeCar({ parts, skins }, { kind, tint = 0, taxi = false }) {
  const made = []; const own = (x) => { made.push(x); return x; }; const root = new Group(); const tilt = new Group(); root.add(tilt);
  const paint = PAINTS[tint] ?? PAINTS[0];
  const mats = {
    skin: own(skinMaterial(skins[kind], paint)), part: own(new MeshPhysicalMaterial({ color: paint, roughness: .4, clearcoat: .6, vertexColors: true, envMapIntensity: .7 })),
    dark: own(new MeshStandardMaterial({ color: '#17191c', roughness: .9, envMapIntensity: .25, side: DoubleSide })), rubber: own(new MeshStandardMaterial({ color: '#202226', roughness: .92, envMapIntensity: .5 })),
    rim: own(new MeshStandardMaterial({ color: '#cdd3d8', roughness: .3, metalness: .7 })), plate: own(new MeshStandardMaterial({ color: taxi ? '#f3c22e' : '#f2f3f0', roughness: .5 })),
    box: own(new MeshPhysicalMaterial({ color: '#f4f2ec', roughness: .45, clearcoat: .3, vertexColors: true, envMapIntensity: .6 })), sign: own(new MeshBasicMaterial({ color: taxi ? '#ffe9a6' : '#d8281f', toneMapped: false })),
  };
  const dress = (src) => { const o = src.clone(true); o.traverse((m) => { if (m.isMesh) { m.material = mats[m.material.name] ?? mats.dark; m.frustumCulled = false; } }); return o; };
  tilt.add(dress(parts[kind]));
  if (taxi) { const s = dress(parts.taxi); s.position.set(.1, ROOF - .02, 0); tilt.add(s); }
  const [a, b, r, side] = WHEELS[kind]; const wheels = [];
  for (const x of [a, b]) for (const s of [-1, 1]) { const hub = new Group(); hub.position.set(x, r, s * side); if (s < 0) hub.rotation.y = Math.PI; const w = dress(parts.wheel); w.scale.set(r, r, .36); hub.add(w); root.add(hub); wheels.push([w, s]); }
  return {
    root,
    /** roll = 굴러간 거리(m), a = 빨라지는 정도 (멈출 때 앞이 숙여짐). 모형의 앞은 -x */
    pose(roll, acc = 0) { wheels.forEach(([w, s]) => { w.rotation.z = (s * roll) / r; }); tilt.rotation.z = Math.max(-.022, Math.min(.03, -acc * .0045)) * -1; },
    dispose() { made.forEach((x) => x.dispose()); },
  };
}
