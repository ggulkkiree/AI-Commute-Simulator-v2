// 세워 둔 3D 동네 하나를 아껴 씀 (걷기와 정류장이 함께 씀)
// - 안내 그림을 보는 동안 미리 세우고(기다림 없이 바로 거리), 걷기 → 정류장 → 다음 판으로 넘어가도 같은 동네면 그대로 씀
// - three.js와 거리 코드는 처음 쓸 때 받아 옴
let toolsPromise = null;
const loadTools = () => { toolsPromise ??= import('./town.js').catch((e) => { toolsPromise = null; throw e; }); return toolsPromise; };
/** 걷기 전에 미리 받아 두기 */
export const warmTown = () => loadTools().then((t) => t.loadTown()).catch(() => null);

let spare = null; // { key, el, made: Promise<{ t, w }> }
const KEEP_MS = 90000;
const cloudy = (sky) => sky === 'rain' || sky === 'snow';
const keyOf = ({ map, stops, sky, calm, goal }) => JSON.stringify([map.id, map.name, map.buildings.map((b) => b.name), Object.keys({ ...map.places.stops, ...map.places.closedStops }).map((id) => stops.find((s) => s.id === id)), cloudy(sky), Boolean(calm), goal]);
function build(o) {
  if (import.meta.env?.DEV) { window.__towns = [...(window.__towns ?? []), keyOf(o)]; }
  const el = document.createElement('canvas'); el.className = 'street-walk__view'; el.setAttribute('aria-hidden', 'true');
  const made = loadTools().then(async (t) => ({ t, w: await t.makeTown(el, { map: o.map, stops: o.stops, rain: cloudy(o.sky), calm: o.calm, goal: o.goal }) })); made.catch(() => {});
  const x = { key: keyOf(o), el, made, done: null }; // done = 다 세워진 것 (기다리지 않고 바로 쓰게)
  made.then((r) => { x.done = r; }).catch(() => {});
  return x;
}

export const dropTown = (x) => { clearTimeout(x?.timer); x?.made.then(({ w }) => w.dispose()).catch(() => {}); };
/** 미리 세워 두기. o = { map, stops, sky, calm, goal } */
export function prepareTown(o) { if (spare?.key === keyOf(o)) return; const old = spare; spare = build(o); dropTown(old); }
/** 꺼내 쓰기 (없으면 지금 세움). 다 쓰면 giveBackTown */
export function takeTown(o) { const x = spare?.key === keyOf(o) ? spare : null; if (x) { clearTimeout(x.timer); spare = null; } return x ?? build(o); }
export function giveBackTown(x) { x.el.remove(); if (spare) { dropTown(x); return; } spare = x; x.timer = setTimeout(() => { if (spare === x) spare = null; dropTown(x); }, KEEP_MS); }
/** 정류장·회사 이름판에서 '내 것'으로 보일 것과 막힌 길 (미리 세울 때와 쓸 때가 같아야 그대로 씀) */
export const townGoal = ({ stopId = null, map, toCompany = false, blockedEdgeId = null }) => ({ stop: toCompany ? null : stopId, building: toCompany ? map.buildings?.find((x) => x.company)?.id ?? null : null, blocked: blockedEdgeId ? [blockedEdgeId] : [] });
