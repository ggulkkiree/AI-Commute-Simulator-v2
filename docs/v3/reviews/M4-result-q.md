# M4(지도 걷기) 결과 검토 요청

배경: 특수교육대상 전공과(성인) 학생용 출근 시뮬레이터, 태블릿 터치, 현실 그대로, 한 판 약 5분. 선생님 결정: 넓은 전체 동네 지도에서 직접 걷기, 1단계부터 교차로 4개 이상(튜토리얼만 1개), 신호는 초반 자동 멈춤 → 나중엔 스스로 기다리기. 지원 수준 가(목적지만)/나(교차점 이정표)/다(발자국·누르기).
M4 계획 검토(이전 회차)에서 반영한 것: 보행 신호 3단계(초록 7+깜빡임 5/빨강 18초), 우측 통행 정류장 배치, 노드에서만 길 갈아타기, 진입만 막고 건너는 중이면 끝까지, 신호 대기 +1분, 반대편 정류장 도착 시 계속 걷기.

## 이번에 만든 것 (요약)
1. 햇살동 지도(교차로 4개 바둑판: 햇살대로 4차로·새싹길·햇살로·꿈길, 노드 46·횡단보도 16, 큰길 교차로만 보행 신호 main/side 엇갈림, 작은 길은 신호 없는 횡단보도, 아파트 정문·뒷문, 정류장 a(남쪽, 중앙시장 방면)·b(북쪽, 시청 방면)는 꿈길 동쪽, 공사로 main-crossing이 막히면 서쪽 횡단보도로 우회). 튜토리얼 지도(교차로 1개).
2. 지도 그림: 보도블록 인도 띠·연석, 중앙선(4차로 이중)·차선 점선·우측 통행 정지선, 막대형 횡단보도, 파란 도로명판, 그림자 건물·간판, 가로수, 정류장 쉘터, 횡단보도 양끝 보행 신호등.
3. 걷기: 끌며 걷기(손가락을 지금 길에 투영, 노드에서만 갈아타기, 히스테리시스, 걸음 상한·이월) / 누르며 걷기(이웃 교차점만, 자동 길찾기 없음) / 길에서 멀리 끌면 6초 간격 안내 / 반대편 정류장 표지 읽어 주기 / 힌트=다음 교차점 이정표 / 게임 시계 = 거리×보정(+신호 대기 1분).
4. 신호: auto(빨강·깜빡임이면 대기선에서 멈춤 → 초록에 "건너요" 하고 계속), self(진입 시도 시 한 걸음 뒤로·손가락 놓기·"위험해요!"·위반 기록, 빨간불 남은 초 숨김), off(오리엔테이션). 큰 보행 신호등 위젯(건너는 도로 이름, 걷는/서 있는 사람, 건널 수 있는 남은 초).
5. 다음 마일스톤 예고: 연습 과정을 하위 환경 E1~E8 + 통합 단계로 재구성(E3 동네 걷기 Lv.1=auto, Lv.2=self·길 건너편, Lv.3=차량·공사).

## 질문
1. 현실(한국 보행 환경)과 다른 점: 신호 주기·엇갈림, 신호 없는 작은 길 횡단보도 처리, 정지선 위치, 정류장 쉘터 위치, 깜빡일 때의 규칙 문구 등.
2. 전공과 학생에게 어려울 점: 끌며 걷기 조작, 큰 신호등 위젯 정보량, 위반 시 "한 걸음 뒤로" 연출과 문구 톤, 반대편 정류장 안내.
3. 코드 버그나 빈틈(아래 코드): 교차점 떨림, 누르기와 신호 대기 상호작용, +1분 판정, 위반 반복 기록, 잠시 쉬기, 장면 시간.
4. 빠진 것(M4 범위 안에서): 우선순위 높은 것 3개만.
답은 "반드시 고칠 것 / 고치면 좋은 것 / 그대로 둘 것"으로 나눠 주세요.

## src/engine/walk.js
```js
// 지도 걷기 이동 (M4 계획·검토 반영) — 순수 함수
// 위치(pos):
//   { node: 'id' }                              노드 위에 서 있음
//   { edgeId, from: 'a', to: 'b', d }           길 위, from에서 d만큼 떨어짐(지도 단위)
// 원칙 (Antigravity 검토):
//   - 길 중간에서는 그 길 위에서만 움직이고, 노드에 닿았을 때만 손가락 방향과 가장 맞는 다음 길로 갈아탐
//     → 차도 건너뛰기·순간이동 방지
//   - 이동 상한은 거리 단위, 노드를 지나 남은 거리는 다음 길로 이월
//   - 교차점 떨림 방지: 방금 지나온 길로 바로 되돌아가려면 더 확실한 방향이 필요(히스테리시스)
//   - 횡단보도 '진입'은 canEnter(edge)로 막을 수 있지만, 이미 건너는 중이면 막지 않는다
import { dist } from './mapGraph.js';

export const ANGLE_LIMIT = Math.PI * 0.55; // 손가락 방향과 길 방향 차이가 이보다 크면 그 길로 안 감
const MIN_PULL = 6;                         // 손가락이 이만큼은 떨어져야 움직임

export const nodeOf = (g, id) => g.node.get(id);
const otherEnd = (e, id) => (e.a === id ? e.b : e.a);

/** 위치 → 지도 좌표 */
export function pointOf(g, pos) {
  if (pos.node) { const n = nodeOf(g, pos.node); return { x: n.x, y: n.y }; }
  const a = nodeOf(g, pos.from); const b = nodeOf(g, pos.to);
  const len = dist(a, b);
  const t = len === 0 ? 0 : pos.d / len;
  return { x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t };
}

/** 지금 갈 수 있는 길들 (노드면 이어진 길, 길 위면 그 길의 양쪽) */
export function exitsFrom(g, pos) {
  if (pos.node) return g.adj.get(pos.node) ?? [];
  return [{ edgeId: pos.edgeId, to: pos.to }, { edgeId: pos.edgeId, to: pos.from }];
}

/** 누를 수 있는 다음 교차점 (가까운 지점 누르기): 노드면 이웃 노드, 길 위면 양쪽 끝 */
export function tapTargets(g, pos) {
  return [...new Set(exitsFrom(g, pos).map((x) => x.to))];
}

const angleBetween = (ux, uy, vx, vy) => {
  const d = Math.hypot(ux, uy) * Math.hypot(vx, vy);
  if (d === 0) return Math.PI;
  return Math.acos(Math.max(-1, Math.min(1, (ux * vx + uy * vy) / d)));
};

/** 노드에서 손가락 방향과 가장 맞는 다음 길 고르기 (cameFrom 길은 더 확실할 때만) */
function pickExit(g, nodeId, finger, cameFromEdge) {
  const n = nodeOf(g, nodeId);
  const fx = finger.x - n.x; const fy = finger.y - n.y;
  if (Math.hypot(fx, fy) < MIN_PULL) return null;
  let best = null;
  for (const ex of g.adj.get(nodeId) ?? []) {
    const m = nodeOf(g, ex.to);
    let ang = angleBetween(fx, fy, m.x - n.x, m.y - n.y);
    if (ex.edgeId === cameFromEdge) ang += 0.35; // 되돌아가기는 약 20° 더 확실해야
    if (ang < ANGLE_LIMIT && (!best || ang < best.ang)) best = { ...ex, ang };
  }
  return best;
}

/**
 * 손가락 쪽으로 걷기 한 걸음
 * @param pos      현재 위치
 * @param finger   손가락의 지도 좌표 {x,y}
 * @param maxStep  이번에 걸을 수 있는 최대 거리(지도 단위) = 걷는 속도 × 시간
 * @param opts     { canEnter(edge) → boolean, cameFrom }
 * @returns { pos, moved, blockedBy, cameFrom }
 */
export function dragStep(g, pos, finger, maxStep, { canEnter = () => true, cameFrom = null } = {}) {
  let p = pos;
  let left = maxStep;
  let moved = 0;
  let blockedBy = null;
  let came = cameFrom;
  for (let hop = 0; hop < 4 && left > 0.01; hop++) {
    if (p.node) {
      const ex = pickExit(g, p.node, finger, came);
      if (!ex) break;
      const e = g.edge.get(ex.edgeId);
      if (e.kind === 'crosswalk' && !canEnter(e)) { blockedBy = e.id; break; } // 진입만 막음
      p = { edgeId: e.id, from: p.node, to: ex.to, d: 0 };
    }
    // 길 위: 손가락을 이 길에 투영한 지점 쪽으로
    const a = nodeOf(g, p.from); const b = nodeOf(g, p.to);
    const len = dist(a, b);
    const ux = (b.x - a.x) / len; const uy = (b.y - a.y) / len;
    const proj = Math.max(0, Math.min(len, (finger.x - a.x) * ux + (finger.y - a.y) * uy));
    const want = proj - p.d;
    if (Math.abs(want) < 0.5) break;
    const step = Math.sign(want) * Math.min(Math.abs(want), left);
    const nd = p.d + step;
    moved += Math.abs(step);
    left -= Math.abs(step);
    if (nd >= len - 0.01) { came = p.edgeId; p = { node: p.to }; continue; }  // 앞 노드 도착 → 이월
    if (nd <= 0.01) { came = p.edgeId; p = { node: p.from }; continue; }      // 뒤 노드로 돌아옴
    p = { ...p, d: nd };
    break;
  }
  return { pos: p, moved, blockedBy, cameFrom: came };
}

/** 누른 교차점 쪽으로 걷기 한 걸음 (이웃 노드·지금 길의 끝만 가능) */
export function stepToward(g, pos, targetNode, maxStep, { canEnter = () => true } = {}) {
  if (pos.node === targetNode) return { pos, moved: 0, arrived: true, blockedBy: null };
  let p = pos;
  if (p.node) {
    const ex = (g.adj.get(p.node) ?? []).find((x) => x.to === targetNode);
    if (!ex) return { pos, moved: 0, arrived: false, blockedBy: null, invalid: true };
    const e = g.edge.get(ex.edgeId);
    if (e.kind === 'crosswalk' && !canEnter(e)) return { pos, moved: 0, arrived: false, blockedBy: e.id };
    p = { edgeId: e.id, from: p.node, to: targetNode, d: 0 };
  } else if (p.to !== targetNode && p.from !== targetNode) {
    return { pos, moved: 0, arrived: false, blockedBy: null, invalid: true };
  } else if (p.from === targetNode) {
    // 뒤로 돌아가기: 방향 뒤집기
    const len = dist(nodeOf(g, p.from), nodeOf(g, p.to));
    p = { edgeId: p.edgeId, from: p.to, to: p.from, d: len - p.d };
  }
  const len = dist(nodeOf(g, p.from), nodeOf(g, p.to));
  const nd = Math.min(len, p.d + maxStep);
  const moved = nd - p.d;
  if (nd >= len - 0.01) return { pos: { node: targetNode }, moved, arrived: true, blockedBy: null };
  return { pos: { ...p, d: nd }, moved, arrived: false, blockedBy: null };
}

/** 손가락이 길에서 얼마나 떨어졌나 (지금 길·이어진 길 중 가장 가까운 거리) */
export function distanceToPath(g, pos, finger) {
  let best = Infinity;
  const segs = pos.node ? (g.adj.get(pos.node) ?? []).map((x) => [pos.node, x.to]) : [[pos.from, pos.to]];
  for (const [ia, ib] of segs) {
    const a = nodeOf(g, ia); const b = nodeOf(g, ib);
    const len2 = (b.x - a.x) ** 2 + (b.y - a.y) ** 2;
    const t = len2 === 0 ? 0 : Math.max(0, Math.min(1, ((finger.x - a.x) * (b.x - a.x) + (finger.y - a.y) * (b.y - a.y)) / len2));
    best = Math.min(best, Math.hypot(finger.x - (a.x + t * (b.x - a.x)), finger.y - (a.y + t * (b.y - a.y))));
  }
  return best;
}

/** 지금 횡단보도 위에 있나 (건너는 중이면 신호와 상관없이 끝까지) */
export function onCrosswalk(g, pos) {
  return !pos.node && g.edge.get(pos.edgeId)?.kind === 'crosswalk';
}

```

## src/engine/signals.js
```js
// 보행 신호 (M4 계획·검토 반영) — 순수 함수
// 한국 보행 신호 3단계: 초록(green) → 초록 깜빡임(flash) → 빨강(red). 깜빡이면 새로 건너지 않는다.
// 시간은 장면의 실제 초(잠시 쉬기 중엔 멈춤). offset으로 신호마다 어긋나게 시작.
//
// 신호 모드 (기획서 10-3, 재구성안 E3):
//   'auto' : 1~2단계(E3 Lv.1) — 빨간불·깜빡임이면 캐릭터가 대기선에서 자동으로 멈추고 초록불에 다시 걸어감. 실수 기록 없음
//   'self' : 3단계~(E3 Lv.2~) — 자동 멈춤 없음. 빨간불·깜빡임에 들어가려 하면 멈추고 한 걸음 뒤로 + 실수 기록, 초록불에 학생이 스스로 다시 출발
//   'off'  : 오리엔테이션 — 신호 판단 없음(늘 건널 수 있음)

export const cycleLength = (sig) => sig.cycle.green + sig.cycle.flash + sig.cycle.red;

/** 시각 t초의 신호 상태 { phase, remain(그 단계가 끝날 때까지 초), walkRemain(건널 수 있는 남은 초: 초록+깜빡임) } */
export function signalAt(sig, t) {
  const { green, flash } = sig.cycle;
  const total = cycleLength(sig);
  const u = (((t + (sig.offset ?? 0)) % total) + total) % total;
  if (u < green) return { phase: 'green', remain: green - u, walkRemain: green + flash - u };
  if (u < green + flash) return { phase: 'flash', remain: green + flash - u, walkRemain: green + flash - u };
  return { phase: 'red', remain: total - u, walkRemain: 0 };
}

/** 지도의 모든 신호 상태 { [signalId]: {...} } */
export function signalStates(map, t) {
  const out = {};
  for (const s of map.signals ?? []) out[s.id] = signalAt(s, t);
  return out;
}

/** 횡단보도에 들어가려 할 때 판단: 'go' | 'wait'(자동 멈춤) | 'violation'(스스로 지키기에서 위반) */
export function crossingDecision(mode, edge, states) {
  if (edge.kind !== 'crosswalk' || !edge.signalId || mode === 'off') return 'go';
  const st = states[edge.signalId];
  if (!st || st.phase === 'green') return 'go';
  return mode === 'auto' ? 'wait' : 'violation';
}

/** 단계의 거리 변수 수준(street.level) → 신호 모드. 0=오리엔테이션(off), 1~2=auto, 3 이상=self */
export function signalModeFor(streetLevel) {
  if (streetLevel == null || streetLevel <= 0) return 'off';
  return streetLevel >= 3 ? 'self' : 'auto';
}

/** 빨간불 남은 초를 보여 줄지 (M4 검토: 1~2단계만 보여 주고 3단계부터 숨김). 초록 남은 초는 늘 보여 줌(실제 신호등처럼) */
export const showRedRemain = (mode) => mode !== 'self';

```

## src/scenes/walk/WalkScene.jsx
```js
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import MapView from './MapView.jsx';
import { buildGraph, shortestPath, minutesPerUnit } from '../../engine/mapGraph.js';
import { pointOf, tapTargets, dragStep, stepToward, distanceToPath } from '../../engine/walk.js';
import { useSpeech } from '../../ui/useSpeech.jsx';
import { isInputGuarded } from '../../ui/inputGuard.js';
import { startTicker } from '../../ui/ticker.js';
import { signalStates, crossingDecision, showRedRemain } from '../../engine/signals.js';
import SignalWidget from './SignalWidget.jsx';
import './walkScene.css';

// 동네 걷기 장면 (기획서 10장, M4)
// 조작 두 가지: 끌며 걷기(손가락을 대고 있으면 그쪽으로 길을 따라 걸음)
//               누르며 걷기(다음 교차점 동그라미를 누르면 거기까지 걸음, '다' 기본)
// 지원 수준: 가=목적지 표시만 / 나=교차점에서 이정표 안내 / 다=발자국 화살표
// 게임 시계: 걸은 거리 × 지도 보정(분/단위) + 신호를 기다려 건넌 횟수 × 1분
// 보행 신호(signalMode): off=판단 없음 / auto=빨간불이면 자동으로 멈췄다가 초록불에 다시 걸음 / self=빨간불에 들어가려 하면 한 걸음 뒤로 + 기록
//   이미 건너는 중이면 신호가 바뀌어도 끝까지 건넘(진입만 판단)
const SPEED = 220;           // 지도 단위/초
const OFF_PATH = 170;        // 손가락이 길에서 이만큼 떨어지면 안내
const OFF_PATH_COOLDOWN = 6000;

// 횡단보도가 건너는 도로 이름 (가운데 점이 들어 있는 도로)
function roadCrossed(map, g, e) {
  const a = g.node.get(e.a); const b = g.node.get(e.b);
  const mx = (a.x + b.x) / 2; const my = (a.y + b.y) / 2;
  return map.roads.find((r) => mx >= r.x && mx <= r.x + r.w && my >= r.y && my <= r.y + r.h)?.name ?? '길';
}

export default function WalkScene({
  map, stops, support, startClock, paused, characterImg, hintSignal = 0,
  targetStopId, signalMode = 'auto', onClock, onFinish,
}) {
  const speech = useSpeech();
  const g = useMemo(() => buildGraph(map), [map]);
  const mpu = useMemo(() => minutesPerUnit(map), [map]);
  const targetNode = map.places.stops[targetStopId];
  const targetStop = stops.find((s) => s.id === targetStopId);
  const stopAtNode = useMemo(() => {
    const m = new Map();
    for (const [sid, nid] of Object.entries(map.places.stops)) m.set(nid, stops.find((s) => s.id === sid));
    return m;
  }, [map, stops]);
  const guide = support?.walk?.guide ?? 'destinationOnly';

  const [mode, setMode] = useState(support?.walk?.tapMode ? 'tap' : 'drag');
  const [pos, setPos] = useState({ node: map.places.home });
  const [walked, setWalked] = useState(0);
  const [done, setDone] = useState(false);

  const posRef = useRef(pos);
  const cameRef = useRef(null);
  const fingerRef = useRef(null);      // 끄는 중인 손가락 (지도 좌표)
  const tapRef = useRef(null);         // 누른 목적 교차점
  const walkedRef = useRef(0);
  const statsRef = useRef({ wrongStopVisits: 0, offPathHints: 0, hintsUsed: 0, modeSwitches: 0, signalWaits: 0, signalAutoStops: 0, signalViolations: [], waitMinutes: 0 });
  const lastNodeRef = useRef(map.places.home);
  const hintSaidRef = useRef(null);
  const offPathAtRef = useRef(0);
  const svgRef = useRef(null);
  // 신호: 장면 시간(초, 잠시 쉬기 중엔 멈춤)으로 흐름
  const sceneTRef = useRef(0);
  const statesRef = useRef(signalStates(map, 0));
  const [sigStates, setSigStates] = useState(statesRef.current);
  const sigKeyRef = useRef('');
  const waitingRef = useRef(null);      // auto: 신호 기다리는 횡단보도 id
  const waitSinceRef = useRef({});      // 횡단보도 앞에서 빨간불을 보기 시작한 장면 시각
  const [extraMin, setExtraMin] = useState(0);
  const canEnter = (e) => crossingDecision(signalMode, e, statesRef.current) === 'go';

  // 처음 안내
  useEffect(() => {
    const where = targetStop ? `${targetStop.name} 정류장, ${targetStop.toward}` : '정류장';
    speech.say(mode === 'tap'
      ? `${where}으로 걸어가요. 동그라미를 누르면 거기까지 걸어가요.`
      : `${where}으로 걸어가요. 가고 싶은 쪽으로 손가락을 대고 있어요.`, { id: 'walk.start' });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // 횡단보도 앞 노드에서 빨간불·깜빡임을 본 시각 기록 (기다렸다 건너면 +1분)
  function noteRedWaits() {
    const p = posRef.current;
    if (!p.node) { waitSinceRef.current = {}; return; }
    for (const { edgeId } of g.adj.get(p.node) ?? []) {
      const e = g.edge.get(edgeId);
      if (e.kind !== 'crosswalk' || !e.signalId) continue;
      if (statesRef.current[e.signalId]?.phase !== 'green') waitSinceRef.current[edgeId] ??= sceneTRef.current;
    }
  }
  // 노드 → 횡단보도로 들어서는 순간
  function enteredCrosswalk(prev, next) {
    if (!prev.node || next.node || g.edge.get(next.edgeId)?.kind !== 'crosswalk') return;
    const since = waitSinceRef.current[next.edgeId];
    if (since != null && sceneTRef.current - since >= 1) {
      statsRef.current.signalWaits += 1;
      statsRef.current.waitMinutes += 1;
      setExtraMin((m) => m + 1);
    }
    waitSinceRef.current = {};
  }
  // 신호 때문에 횡단보도에 못 들어감
  const autoSaidRef = useRef(null);
  function onSignalBlocked(edgeId) {
    const e = g.edge.get(edgeId);
    const phase = statesRef.current[e.signalId]?.phase;
    const decision = crossingDecision(signalMode, e, statesRef.current);
    if (decision === 'wait') {
      if (waitingRef.current !== edgeId) {
        waitingRef.current = edgeId;
        statsRef.current.signalAutoStops += 1;
        if (autoSaidRef.current !== edgeId + sceneTRef.current.toFixed(0)) {
          autoSaidRef.current = edgeId + sceneTRef.current.toFixed(0);
          speech.say(phase === 'flash' ? '초록불이 깜빡여요. 새로 건너지 않고 다음 초록불을 기다려요.' : '지금은 빨간불이에요. 초록불을 기다려요.', { force: true });
        }
      }
      return;
    }
    if (decision === 'violation') {
      statsRef.current.signalViolations.push({ edgeId, phase, t: Math.round(sceneTRef.current) });
      fingerRef.current = null; tapRef.current = null;
      // 한 걸음 뒤로 (지나온 인도 쪽으로)
      const p = posRef.current;
      const back = p.node && cameRef.current && g.edge.get(cameRef.current);
      if (back && back.kind !== 'crosswalk') {
        const other = back.a === p.node ? back.b : back.a;
        const np = { edgeId: back.id, from: p.node, to: other, d: 16 };
        posRef.current = np; setPos(np); lastNodeRef.current = null;
      }
      speech.say(phase === 'flash'
        ? '잠깐! 초록불이 깜빡이면 새로 건너지 않아요. 다음 초록불을 기다려요.'
        : '위험해요! 빨간불에는 건너면 안 돼요. 초록불이 되면 다시 출발해요.', { force: true });
    }
  }

  // 노드에 닿았을 때: 도착·다른 정류장·이정표 안내
  const reachNode = useCallback((id) => {
    if (lastNodeRef.current === id) return;
    lastNodeRef.current = id;
    if (id === targetNode) {
      fingerRef.current = null; tapRef.current = null;
      setDone(true);
      speech.say(`${targetStop?.name ?? ''} 정류장에 도착했어요.`, { force: true });
      return;
    }
    const other = stopAtNode.get(id);
    if (other) {
      statsRef.current.wrongStopVisits += 1;
      fingerRef.current = null; tapRef.current = null;
      const sign = `여기는 ${other.name} 정류장, ${other.toward}이에요.`;
      speech.say(guide === 'destinationOnly' ? `${sign} 내가 가는 방향이 맞나요?` : `${sign} ${targetStop?.toward ?? ''} 정류장은 길 건너편이에요.`, { force: true });
      return;
    }
    const n = g.node.get(id);
    if (guide !== 'destinationOnly' && n?.hint && hintSaidRef.current !== id) {
      hintSaidRef.current = id; // 같은 교차점에서 서성여도 한 번만
      speech.say(n.hint);
    }
  }, [g, guide, speech, stopAtNode, targetNode, targetStop]);

  // 걷기 고리 (손가락을 대고 있거나 누른 곳으로 가는 동안만)
  useEffect(() => {
    if (paused || done) return undefined;
    let last = performance.now();
    const tick = (t) => {
      const dt = Math.min(0.1, (t - last) / 1000);
      last = t;
      const step = SPEED * dt;
      sceneTRef.current += dt;
      statesRef.current = signalStates(map, sceneTRef.current);
      const key = Object.entries(statesRef.current).map(([id, s]) => id + s.phase + Math.ceil(s.remain)).join('|');
      if (key !== sigKeyRef.current) { sigKeyRef.current = key; setSigStates(statesRef.current); }
      noteRedWaits();
      // auto: 기다리던 신호가 초록이 되면 알려 주고 그대로 다시 걸음
      if (waitingRef.current) {
        const e = g.edge.get(waitingRef.current);
        if (crossingDecision(signalMode, e, statesRef.current) === 'go') { waitingRef.current = null; speech.say('초록불이에요. 건너요.', { force: true }); }
      }
      let r = null;
      const opts = { canEnter };
      if (tapRef.current) {
        r = stepToward(g, posRef.current, tapRef.current, step, opts);
        if (r.arrived || r.invalid) tapRef.current = null;
      } else if (fingerRef.current) {
        r = dragStep(g, posRef.current, fingerRef.current, step, { ...opts, cameFrom: cameRef.current });
        cameRef.current = r.cameFrom;
        // 길에서 멀리 끌면 안내
        if (distanceToPath(g, posRef.current, fingerRef.current) > OFF_PATH && t - offPathAtRef.current > OFF_PATH_COOLDOWN) {
          offPathAtRef.current = t;
          statsRef.current.offPathHints += 1;
          speech.say('하얀 길을 따라 손가락을 움직여요.', { force: true });
        }
      }
      if (r) {
        if (r.blockedBy) onSignalBlocked(r.blockedBy);
        if (r.moved > 0) {
          enteredCrosswalk(posRef.current, r.pos);
          posRef.current = r.pos;
          walkedRef.current += r.moved;
          setPos(r.pos);
          setWalked(walkedRef.current);
          if (r.pos.node) reachNode(r.pos.node);
          else lastNodeRef.current = null; // 노드를 떠나면 다시 닿을 때 안내
        }
      }
    };
    return startTicker(tick);
  }, [paused, done, g, reachNode, speech, map, signalMode]); // eslint-disable-line react-hooks/exhaustive-deps

  // 게임 시계
  const clock = startClock + walked * mpu + extraMin;
  const minute = Math.floor(clock);
  useEffect(() => { onClock?.(minute); }, [minute, onClock]);

  // 도착 → 장면 끝
  const finished = useRef(false);
  useEffect(() => {
    if (!done || finished.current) return undefined;
    finished.current = true;
    const optimal = shortestPath(g, map.places.home, targetNode)?.length ?? walkedRef.current;
    const t = setTimeout(() => onFinish?.({
      status: 'arrived',
      stopId: targetStopId,
      clock: Math.round(startClock + walkedRef.current * mpu + statsRef.current.waitMinutes),
      walked: Math.round(walkedRef.current),
      optimal: Math.round(optimal),
      detourRatio: Math.round((walkedRef.current / optimal) * 100) / 100,
      ...statsRef.current,
      signalMode,
    }), 1200);
    return () => clearTimeout(t);
  }, [done]); // eslint-disable-line react-hooks/exhaustive-deps

  // 힌트 버튼
  useEffect(() => {
    if (!hintSignal) return;
    statsRef.current.hintsUsed += 1;
    const here = posRef.current.node ?? posRef.current.to;
    const path = shortestPath(g, here, targetNode);
    const next = path?.nodes[1] ? g.node.get(path.nodes[1]) : null;
    if (next?.hint) speech.say(next.hint, { force: true });
    else speech.say(`주황색 동그라미가 ${targetStop?.name ?? ''} 정류장이에요. 하얀 길을 따라가요.`, { force: true });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [hintSignal]);

  // 잠시 쉬기 → 손가락·누르기 멈춤
  useEffect(() => { if (paused) { fingerRef.current = null; } }, [paused]);

  // 화면 좌표 → 지도 좌표
  const toMap = (e) => {
    const svg = svgRef.current;
    const ctm = svg?.getScreenCTM();
    if (!ctm) return null;
    const p = svg.createSVGPoint();
    p.x = e.clientX; p.y = e.clientY;
    const q = p.matrixTransform(ctm.inverse());
    return { x: q.x, y: q.y };
  };

  const onPointerDown = (e) => {
    if (mode !== 'drag' || paused || done || isInputGuarded()) return;
    try { e.currentTarget.setPointerCapture(e.pointerId); } catch { /* 합성 포인터 */ }
    tapRef.current = null;
    fingerRef.current = toMap(e);
  };
  const onPointerMove = (e) => { if (fingerRef.current) fingerRef.current = toMap(e) ?? fingerRef.current; };
  const onPointerUp = () => { fingerRef.current = null; };

  const onTapNode = (id) => {
    if (paused || done || isInputGuarded()) return;
    const r = stepToward(g, posRef.current, id, 0, { canEnter });
    if (r.invalid) return;
    if (r.blockedBy) {
      const decision = crossingDecision(signalMode, g.edge.get(r.blockedBy), statesRef.current);
      if (decision === 'wait') tapRef.current = id; // 자동 멈춤: 초록불이 되면 그대로 건넘
      onSignalBlocked(r.blockedBy);
      return;
    }
    tapRef.current = id;
  };

  const footsteps = useMemo(() => {
    if (guide !== 'footsteps' || done) return [];
    if (pos.node) return shortestPath(g, pos.node, targetNode)?.nodes ?? [];
    // 길 위: 앞·뒤 끝 중 목적지까지 더 가까운 쪽으로
    const len = Math.hypot(g.node.get(pos.to).x - g.node.get(pos.from).x, g.node.get(pos.to).y - g.node.get(pos.from).y);
    const ahead = shortestPath(g, pos.to, targetNode);
    const back = shortestPath(g, pos.from, targetNode);
    const viaAhead = ahead ? ahead.length + (len - pos.d) : Infinity;
    const viaBack = back ? back.length + pos.d : Infinity;
    return (viaAhead <= viaBack ? ahead?.nodes : back?.nodes) ?? [];
  }, [g, guide, pos, targetNode, done]);

  const character = pointOf(g, pos);
  // 지금 서 있거나 다가가는 교차점의 보행 신호 (큰 신호등 위젯)
  const nearSignals = useMemo(() => {
    let at = pos.node;
    if (!at) {
      const len = Math.hypot(g.node.get(pos.to).x - g.node.get(pos.from).x, g.node.get(pos.to).y - g.node.get(pos.from).y);
      const edge = g.edge.get(pos.edgeId);
      if (edge.kind === 'crosswalk') at = null;
      else if (len - pos.d < 110) at = pos.to;
      else if (pos.d < 40) at = pos.from;
    }
    if (!at) return [];
    return (g.adj.get(at) ?? []).map(({ edgeId }) => g.edge.get(edgeId))
      .filter((e) => e.kind === 'crosswalk' && e.signalId)
      .map((e) => ({ id: e.id, road: roadCrossed(map, g, e), state: sigStates[e.signalId] }));
  }, [g, map, pos, sigStates]);
  const tapNodes = mode === 'tap' && !done ? tapTargets(g, pos) : [];

  return (
    <div
      className={`walk-scene walk-scene--${mode}`}
      data-testid="walk-scene"
      data-pos={pos.node ?? `${pos.edgeId}:${Math.round(pos.d)}`}
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onPointerUp={onPointerUp}
      onPointerCancel={onPointerUp}
    >
      <MapView
        map={map}
        stops={stops}
        svgRef={svgRef}
        signalState={sigStates}
        character={character}
        characterImg={characterImg}
        targetNodeId={targetNode}
        footsteps={footsteps}
        tapNodes={tapNodes}
        onTapNode={onTapNode}
      />
      <SignalWidget items={nearSignals} showRed={showRedRemain(signalMode)} />
      <div className="walk-scene__goal" aria-live="polite">
        <span className="walk-scene__goal-icon">🚌</span>
        <span>
          <b>{targetStop?.name} 정류장</b>
          <small>{targetStop?.toward}</small>
        </span>
      </div>
      <button
        type="button"
        className="walk-scene__mode"
        onPointerDown={(e) => e.stopPropagation()}
        onClick={() => {
          if (isInputGuarded()) return;
          fingerRef.current = null; tapRef.current = null;
          statsRef.current.modeSwitches += 1;
          setMode((m) => (m === 'tap' ? 'drag' : 'tap'));
        }}
        aria-label={mode === 'tap' ? '끌며 걷기로 바꾸기' : '누르며 걷기로 바꾸기'}
      >
        {mode === 'tap' ? '👆 끌며 걷기' : '⭕ 누르며 걷기'}
      </button>
    </div>
  );
}

```

## src/scenes/walk/SignalWidget.jsx
```js
// 큰 보행 신호등 위젯 (M4 검토: 횡단보도에 다가가면 크게 보여 주기)
// items: [{ id, road, state: { phase, remain, walkRemain } }]
// 초록: 걷는 사람 + 건널 수 있는 남은 초 / 깜빡임: 걷는 사람 깜빡 + 남은 초 / 빨강: 서 있는 사람 (+ 1~2단계만 남은 초)
export default function SignalWidget({ items = [], showRed = true }) {
  if (!items.length) return null;
  return (
    <div className="signal-widget" aria-live="polite">
      {items.map(({ id, road, state }) => {
        const phase = state?.phase ?? 'red';
        const walkable = phase !== 'red';
        const sec = walkable ? Math.ceil(state.walkRemain) : showRed ? Math.ceil(state.remain) : null;
        const label = phase === 'green' ? '건너요' : phase === 'flash' ? '깜빡여요 · 새로 건너지 않아요' : '기다려요';
        return (
          <div key={id} className={`signal-widget__item is-${phase}`} role="status" aria-label={`${road} 건너는 신호: ${label}${sec ? `, ${sec}초` : ''}`}>
            <div className="signal-widget__head">
              <span className={`signal-widget__lamp is-red ${phase === 'red' ? 'is-on' : ''}`}>🧍</span>
              <span className={`signal-widget__lamp is-green ${walkable ? 'is-on' : ''} ${phase === 'flash' ? 'is-flash' : ''}`}>🚶</span>
            </div>
            <div className="signal-widget__info">
              <small>{road} 건너는 신호</small>
              <b>{label}</b>
            </div>
            {sec != null && <div className="signal-widget__sec">{sec}</div>}
          </div>
        );
      })}
    </div>
  );
}

```
