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
