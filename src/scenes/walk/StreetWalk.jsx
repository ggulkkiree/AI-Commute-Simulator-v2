import { useEffect, useMemo, useRef, useState } from 'react';
import CamMap, { MiniMap, UmbrellaPole, UmbrellaTop } from './CamMap.jsx';
import { avatarUrl } from '../../ui/avatarArt.js';
import WeatherFall from '../../ui/WeatherFall.jsx';
import { Burst } from '../../ui/TurnCards.jsx';
import { carState } from '../../engine/street.js';
import './streetWalk.css';

// 거리에서 걷기 (2026-12-25 선생님 '진짜 시중에 판매되고 있는 게임의 퀄리티로'): 지도 위의 말 대신, 내 캐릭터 뒤에서 진짜 거리를 봄
// - 받는 것은 CamMap(위에서 본 지도)과 똑같고, 걷기 규칙·채점·신호는 WalkScene이 그대로 정함. 여기는 보여 주기와 누르기만
// - 거리는 street3d/town.js. 다 세워질 때까지, 그리고 3D를 못 쓰는 컴퓨터에서는 CamMap
// - 동그라미: 설 때마다 갈 수 있는 쪽(앞·왼쪽·오른쪽·뒤)에 하나씩. 걷는 동안에는 없음
const URL0 = import.meta.env.BASE_URL;
const POSES = ['work', 'back1', 'back2'];
const IDLE_MS = 5200; // 오래 서 있으면 나를 돌아봄
/** 길에서 만나는 이웃들 (꾸미기 부품으로 그림 — 우리 반 학생이 아님) */
const FOLK = [
  { skin: 'light', hair: 'bob', hairColor: 'black', top: 'navy', glasses: 'none' }, { skin: 'fair', hair: 'part', hairColor: 'darkBrown', top: 'gray', glasses: 'thin' }, { skin: 'medium', hair: 'curly', hairColor: 'black', top: 'green', glasses: 'none' },
  { skin: 'light', hair: 'long', hairColor: 'lightBrown', top: 'pink', glasses: 'none' }, { skin: 'fair', hair: 'short', hairColor: 'black', top: 'sky', glasses: 'round' }, { skin: 'tan', hair: 'pony', hairColor: 'darkBrown', top: 'beige', glasses: 'none' },
];
const FOLK_POSES = ['side1', 'side2', 'walk1', 'walk2', 'back1', 'back2'];
const drawn = new Map();
const drawFolk = (a) => { // 그림을 작은 캔버스로 (한 번만)
  const key = JSON.stringify(a);
  if (!drawn.has(key)) drawn.set(key, Promise.all(FOLK_POSES.map(async (p) => { const im = new Image(); im.src = avatarUrl(a, p); await im.decode(); const c = document.createElement('canvas'); c.width = 210; c.height = 280; c.getContext('2d').drawImage(im, 0, 0, 210, 280); return [p, c]; })).then(Object.fromEntries));
  return drawn.get(key);
};
let toolsPromise = null;
const loadTools = () => { toolsPromise ??= import('../street3d/town.js').catch((e) => { toolsPromise = null; throw e; }); return toolsPromise; };
/** 걷기 전에 미리 받아 두기 */
export const warmTown = () => loadTools().then((t) => t.loadTown()).catch(() => null);

// 세워 둔 거리 하나를 아껴 씀: 안내 그림을 보는 동안 미리 세우고(기다림 없이 바로 거리), 다음 판에도 같은 거리면 그대로 씀
let spare = null; // { key, el, made }
const KEEP_MS = 90000;
const cloudy = (sky) => sky === 'rain' || sky === 'snow';
const build = ({ map, stops, sky, calm, goal }) => {
  const el = document.createElement('canvas'); el.className = 'street-walk__view'; el.setAttribute('aria-hidden', 'true');
  const made = loadTools().then(async (t) => ({ t, w: await t.makeTown(el, { map, stops, rain: cloudy(sky), calm, goal }) })); made.catch(() => {});
  return { key: keyOf({ map, stops, sky, calm, goal }), el, made };
};
const keyOf = ({ map, stops, sky, calm, goal }) => JSON.stringify([map.id, map.name, map.buildings.map((b) => b.name), Object.keys({ ...map.places.stops, ...map.places.closedStops }).map((id) => stops.find((s) => s.id === id)), cloudy(sky), Boolean(calm), goal]);
const drop = (x) => { clearTimeout(x?.timer); x?.made.then(({ w }) => w.dispose()).catch(() => {}); };
/** 걷기 안내 그림이 나올 때 부름 */
export function prepareTown(o) { if (spare?.key === keyOf(o)) return; const old = spare; spare = build(o); drop(old); }
function take(o) { const x = spare?.key === keyOf(o) ? spare : null; if (x) { clearTimeout(x.timer); spare = null; } return x ?? build(o); }
function giveBack(x) { if (spare) { drop(x); return; } spare = x; x.el.remove(); x.timer = setTimeout(() => { if (spare === x) spare = null; drop(x); }, KEEP_MS); }
/** 정류장·회사 이름판에서 '내 것'으로 보일 것과 막힌 길 (미리 세울 때와 걸을 때가 같아야 함) */
export const townGoal = ({ stopId = null, map, toCompany = false, blockedEdgeId = null }) => ({ stop: toCompany ? null : stopId, building: toCompany ? map.buildings?.find((x) => x.company)?.id ?? null : null, blocked: blockedEdgeId ? [blockedEdgeId] : [] });

const wrap = (a) => { const t = Math.PI * 2; return ((a + Math.PI) % t + t) % t - Math.PI; };
const turnName = (a) => (Math.abs(a) < .7 ? 'front' : Math.abs(a) > 2.3 ? 'back' : a < 0 ? 'left' : 'right');
const SAY = { front: '앞으로', left: '왼쪽으로', right: '오른쪽으로', back: '뒤로' };
const nodeAt = (map, p) => map.nodes.find((n) => Math.hypot(n.x - p.x, n.y - p.y) < 4)?.id ?? null;

/** 길 가운데에 멈춰 서 있는가 (0.7초 동안 자리가 그대로) */
function useStuck(p, moving) {
  const [stuck, setStuck] = useState(false);
  useEffect(() => { setStuck(false); if (!moving) return undefined; const t = setTimeout(() => setStuck(true), 700); return () => clearTimeout(t); }, [p.x, p.y, moving]);
  return stuck;
}
/** 고를 차례에 오래 가만히 있는가 */
function useIdle(turn, key) {
  const [idle, setIdle] = useState(false);
  useEffect(() => { setIdle(false); if (!turn) return undefined; const t = setTimeout(() => setIdle(true), IDLE_MS); return () => clearTimeout(t); }, [turn, key]);
  return idle;
}

export default function StreetWalk({ calm = false, start = 0, goal = null, traffic = null, still = false, cheer = false, onReady, goalBox = null, children, ...rest }) {
  const { map, stops, character, avatar, dir, moving, stepN = 0, signalState, stopStyle, footsteps = [], tapNodes = [], nextNodeId = null, onTapNode, blocked = [], mini, miniTarget, targetNodeId, sky } = rest;
  const holder = useRef(null); const town = useRef(null); const tools = useRef(null); const box = useRef(null); const pin = useRef(null);
  const [state, setState] = useState('load'); // load 세우는 중 / on 거리 / flat 지도
  const heading = useRef(start);
  const node = useMemo(() => new Map(map.nodes.map((n) => [n.id, n])), [map]);
  const cross = useMemo(() => new Set(map.edges.filter((e) => e.kind === 'crosswalk').flatMap((e) => [`${e.a}|${e.b}`, `${e.b}|${e.a}`])), [map]);
  const live = useRef(null); live.current = { traffic, target: targetNodeId ? node.get(targetNodeId) : null, at: character };

  // 놓인 자리를 화면으로: 동그라미 단추와 갈 곳 표시 (장마다, 리액트를 거치지 않고 바로)
  const place = ({ project, spotOf, taps }) => {
    const el = box.current; if (!el) return;
    for (const t of taps) {
      const b = el.querySelector(`[data-to="${t.id}"]`); if (!b) continue;
      const s = spotOf(t); const p = project(s.x, s.y, s.up + .14);
      b.style.transform = `translate(${p.x * 80}em, ${p.y * 45}em) translate(-50%, -50%)`; b.style.visibility = p.d > .5 ? 'visible' : 'hidden';
    }
    const { traffic: cars, target } = live.current; const U = town.current?.U ?? 0;
    if (cars) { const s = tools.current.passersAt(map, cars.plan, (id) => carState(cars.plan, id, cars.tRef.current)); town.current?.passing(s.cars, cars.showDanger ? s.danger : []); }
    const q = pin.current; if (!q) return;
    const p = target && project(target.x * U, target.y * U, 4.7); const on = p && p.d > 9 && p.x > .19 && p.x < .97 && p.y > .02 && p.y < .9;
    q.style.visibility = on ? 'visible' : 'hidden';
    if (on) q.style.transform = `translate(${p.x * 80}em, ${Math.max(p.y, .22) * 45}em) translate(-50%, -100%) scale(${Math.min(1.1, Math.max(.62, 16 / p.d))})`;
  };
  useEffect(() => {
    let dead = false; let broken = false; const mine = take({ map, stops, sky, calm, goal });
    mine.made.then(({ t, w }) => {
      if (dead) return; tools.current = t; town.current = w; if (import.meta.env.DEV) window.__town = w;
      holder.current.append(mine.el); w.jump(live.current.at, heading.current);
      w.go({ onFrame: (x) => { if (!dead) place(x); }, onWeak: () => { broken = true; if (!dead) setState('flat'); } });
      setState('on'); onReady?.(true);
    }).catch(() => { broken = true; if (!dead) setState('flat'); });
    return () => { dead = true; town.current?.rest(); town.current = null; onReady?.(false); if (broken) drop(mine); else giveBack(mine); };
  }, [map]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { if (state === 'flat') { town.current?.rest(); town.current = null; onReady?.(false); } }, [state]); // eslint-disable-line react-hooks/exhaustive-deps

  const on = state === 'on';
  if (moving && (dir.x || dir.y)) heading.current = Math.atan2(dir.y, dir.x);
  const stuck = useStuck(character, moving); // 길 가운데에서 멈췄으면(쉬었다 온 때) 앞뒤 어디로 갈지 고르게
  const choices = useMemo(() => {
    if (moving && !stuck) return [];
    const here = nodeAt(map, character);
    return tapNodes.map((id) => {
      const n = node.get(id); const angle = Math.atan2(n.y - character.y, n.x - character.x);
      return { id, angle, dist: Math.hypot(n.x - character.x, n.y - character.y), next: id === nextNodeId, to: turnName(wrap(angle - heading.current)), zebra: cross.has(`${here}|${id}`), name: n.label ?? '이 지점' };
    });
  }, [tapNodes.join(), moving, stuck, nextNodeId, character.x, character.y]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { town.current?.follow(character, heading.current, moving); });
  useEffect(() => { town.current?.taps(choices); }, [choices, on]);
  useEffect(() => { town.current?.set({ signals: signalState, stopStyle, still }); }, [signalState, stopStyle, still, on]);
  useEffect(() => { // 동네가 보인 다음에 이웃들이 하나씩 나옴
    if (!on || town.current?.folks) return undefined; let off = false;
    const t = setTimeout(async () => { for (const a of [...FOLK, FOLK[3], FOLK[1]]) { try { const art = await drawFolk(a); if (off) return; town.current?.crowd([art]); await new Promise((ok) => { setTimeout(ok, 120); }); } catch (e) { if (import.meta.env.DEV) console.error(e); return; } } }, 500);
    return () => { off = true; clearTimeout(t); };
  }, [on]);
  const path = footsteps.join();
  useEffect(() => { if (!moving) town.current?.trail(footsteps); }, [path, moving, on]); // eslint-disable-line react-hooks/exhaustive-deps
  const look = useIdle(choices.length > 0, tapNodes.join()); // 오래 서 있으면 나를 봄
  const pose = cheer ? 'work' : moving ? `back${1 + (stepN % 2)}` : look ? 'work' : 'back1';

  return (
    <div className="street-walk">
      {!on && <CamMap {...rest} goal={goalBox}>{children}</CamMap>}
      {state !== 'flat' && <div ref={holder} className={`street-walk__stage ${on ? 'is-on' : ''}`} />}
      {on && (
        <>
          <i className={`street-light is-${sky}`} aria-hidden="true" />
          <span ref={pin} className="street-pin" aria-hidden="true"><img src={`${URL0}images/cards/${miniTarget?.img ?? 'stop'}.webp`} alt="" draggable="false" /></span>
          <span className={`street-me ${moving ? 'is-moving' : ''} ${cheer ? 'is-cheer' : ''}`} data-spot="walk-me">
            <i className="street-me__shadow" />
            <span className="street-me__body" style={moving ? { transform: `translateY(${stepN % 2 ? -3 : 0}%) rotate(${stepN % 2 ? .9 : -.9}deg)` } : undefined}>
              {sky === 'rain' && <UmbrellaPole />}
              {POSES.map((p) => <img key={p} src={avatarUrl(avatar, p)} alt="" draggable="false" className={p === pose ? 'is-on' : ''} />)}
              {sky === 'rain' && <UmbrellaTop />}
            </span>
          </span>
          {cheer && <Burst className="is-street" />}
          <WeatherFall id={sky} part="lines" />
          <div ref={box} className="street-walk__taps">
            {choices.map((c) => (
              <button key={c.id} type="button" data-to={c.id} className={`map-view__tap street-tap is-${c.to} ${c.next ? 'is-next' : ''}`} data-spot={c.next ? 'walk-next' : undefined}
                aria-label={`${SAY[c.to]}. ${c.name}까지 걷기`} onClick={() => { heading.current = c.angle; onTapNode?.(c.id); }}>
                <svg viewBox="0 0 100 100" aria-hidden="true">
                  <circle cx="50" cy="50" r="45" fill="#fffdf8" stroke="#e56f00" strokeWidth="8" />
                  {c.to === 'back'
                    ? <><path d="M32 76V46a18 18 0 0 1 36 0v4" fill="none" stroke="#e56f00" strokeWidth="11" strokeLinecap="round" /><path d="M54 50h28L68 70z" fill="#e56f00" stroke="#e56f00" strokeWidth="4" strokeLinejoin="round" /></>
                    : <><path d="M50 76V36" stroke="#e56f00" strokeWidth="13" strokeLinecap="round" /><path d="M27 47 50 22 73 47z" fill="#e56f00" stroke="#e56f00" strokeWidth="7" strokeLinejoin="round" /></>}
                </svg>
                {c.zebra && <i className="street-tap__zebra" />}
              </button>
            ))}
          </div>
          {mini && <MiniMap map={map} stops={stops} targetNodeId={targetNodeId} blocked={blocked} character={character} target={miniTarget} />}
        </>
      )}
    </div>
  );
}
