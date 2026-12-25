import { lazy, Suspense, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import MapView from './MapView.jsx';
import PicIcon from '../../ui/PicIcon.jsx';
import { CardPic } from '../../ui/Haebot.jsx';
// 3D 걷기 지도 시험 (선생님 요청 2026-12-11): 주소에 ?walk3d 가 있을 때만. three.js는 그때만 불러옴
const MapView3D = lazy(() => import('./MapView3D.jsx'));
const WALK_PARAM = typeof location !== 'undefined' ? new URLSearchParams(location.search).get('walk3d') : null;
const WALK_3D = WALK_PARAM !== null;
// '땅에서 보기' 시험 (?walk3d=ground): 캐릭터 뒤 눈높이 카메라 + 화살표 버튼으로 걷기 + 작은 지도
const GROUND = WALK_PARAM === 'ground';
import GroundControls from './GroundControls.jsx';
import { groundArrows, headingBetween, initialHeading, minimapView } from './groundCamera.js';
import { coach as coachScript } from '../../data/orientationCoach.js';
import { applyGroundCoach } from './groundCoach.js';
// 땅에서 보기: 코치의 '끌어 봐요' 단계를 '화살표를 눌러 걸어가요.'(화살표 버튼을 밝힘)로 — App이 장면 시작 때 대본을 읽기 전에 바꿔 둠
if (GROUND) applyGroundCoach(coachScript);
import { buildGraph, shortestPath, minutesPerUnit } from '../../engine/mapGraph.js';
import { pointOf, tapTargets, dragStep, stepToward, distanceToPath } from '../../engine/walk.js';
import { useSpeech } from '../../ui/useSpeech.jsx';
import { isInputGuarded } from '../../ui/inputGuard.js';
import { startTicker } from '../../ui/ticker.js';
import { useReducedMotion } from '../../ui/useReducedMotion.js';
import { WALK_MS } from '../street3d/crossingPlan.js';
import { josa } from '../../engine/korean.js';
import { signalStates, crossingDecision, showRedRemain } from '../../engine/signals.js';
import SignalWidget from './SignalWidget.jsx';
import CrossingView, { warmCrossing } from './CrossingView.jsx';
import StreetWalk from './StreetWalk.jsx';
import { townGoal } from '../street3d/townStore.js';
import { WALK_VIEW } from '../../data/walkView.js';
import { placeOf } from '../../data/briefing.js';
import { preload } from '../../ui/preload.js';
import CarLayer from './CarLayer.jsx';
import { planRoad, decideCross, clearFor } from '../../engine/street.js';
import { planTown } from '../street3d/townPlan.js';
import { sfx, useLoop } from '../../ui/sfx.js';
import './walkScene.css';

// 동네 걷기 장면 (기획서 10장, M4)
// 조작 두 가지: 끌며 걷기(손가락을 대고 있으면 그쪽으로 길을 따라 걸음)
//               누르며 걷기(다음 교차점 동그라미를 누르면 거기까지 걸음, '다' 기본)
// 지원 수준: 가=목적지 표시만 / 나=교차점에서 이정표 안내 / 다=발자국 화살표
// 게임 시계: 걸은 거리 × 지도 보정(분/단위) + 신호를 기다려 건넌 횟수 × 1분
// 보행 신호(signalMode): off=판단 없음 / auto=빨간불이면 자동으로 멈췄다가 초록불에 다시 걸음 / self=빨간불에 들어가려 하면 한 걸음 뒤로 + 기록
//   이미 건너는 중이면 신호가 바뀌어도 끝까지 건넘(진입만 판단)
const SPEED = 220;           // 지도 단위/초
const STREET_SPEED = 7.5;    // 거리에서 걸을 때 1초에 가는 거리 (m, 가볍게 뛰는 빠르기)
const STREET_STEP = 1.7;     // 발을 바꾸는 거리 (m)
const OFF_PATH = 170;        // 손가락이 길에서 이만큼 떨어지면 안내
const OFF_PATH_COOLDOWN = 6000;
const URL0 = import.meta.env.BASE_URL;
// 횡단보도 앞 1인칭 화면 (선생님 2026-12-24: '플레이로 한 장면 한 장면에', '학생의 선택을 많이'): 신호 있는 횡단보도에 닿으면 [기다려요]/[건너요]
const CARS_STOP_SEC = 2.8;    // 초록불이 되기 이만큼 전부터 차들이 정지선에 섬
const CROSS_RED_MS = 2800;    // 처음 배우기: 기다리기를 고르면 이만큼 뒤 초록불
const CROSS_WAIT_SEC = 4;     // 연습: 기다리기를 고르면 남은 빨간불을 이만큼으로 줄여 줌 (턴제처럼)
const CROSS_LOOK_MS = 3000;   // 신호 스스로 지키기: 이만큼 뒤 다시 고름 (불이 바뀌었는지 스스로 봄)
const CAR_CLEAR_SEC = 2.5;    // 힌트: 차가 이만큼 안 올 때만 건널 곳이 반짝임 (보고 누를 시간)
const LOST_SAY = 3;           // 더 가까워지지 않고 이만큼 맴돌면 가는 쪽을 다시 말함
const LOST_SHOW = 5;          // 그래도 맴돌면 발자국 길을 보여 줌

// 횡단보도가 건너는 도로 (가운데 점이 들어 있는 도로)
function roadCrossed(map, g, e) {
  const a = g.node.get(e.a); const b = g.node.get(e.b);
  const mx = (a.x + b.x) / 2; const my = (a.y + b.y) / 2;
  return map.roads.find((r) => mx >= r.x && mx <= r.x + r.w && my >= r.y && my <= r.y + r.h) ?? null;
}

// 횡단보도 앞으로 보는 노드: 노드 위, 또는 횡단보도 앞 노드로 다가가는(110 이내)/막 떠난(40 이내) 인도 위
function approachNode(g, p) {
  if (p.node) return p.node;
  if (g.edge.get(p.edgeId)?.kind === 'crosswalk') return null;
  const len = Math.hypot(g.node.get(p.to).x - g.node.get(p.from).x, g.node.get(p.to).y - g.node.get(p.from).y);
  if (len - p.d < 110) return p.to;
  if (p.d < 40) return p.from;
  return null;
}
const ARROWS = (dx, dy) => (Math.abs(dx) > Math.abs(dy) ? (dx > 0 ? '→' : '←') : (dy > 0 ? '↓' : '↑'));

export default function WalkScene({
  map, stops, support, startClock, paused, characterImg, avatar = null, hintSignal = 0,
  targetStopId, signalMode = 'auto', onClock, onFinish, onCoachEvent, chooseSide = false,
  quietStart = false, // 처음 배우기: 장면이 말하지 않고 해봇만 말함, 갈 길의 동그라미만 나옴, 횡단보도 불은 학생이 고를 때까지 기다려 줌
  startNote = null,   // 시작할 때 먼저 알려 줄 일 (사건 늦잠: '계획보다 15분 늦게 나왔어요', M8)
  companyGoal = null, // E6 회사 찾아가기: { name, job } — 내린 정류장(places.start)에서 회사 입구(places.company)까지
  traffic = false,      // E3 Lv.3 (M8): 신호 없는 횡단보도에 차가 지나감 — 차가 다가오거나 지나가는 중에 건너려 하면 멈춤(self 모드는 기록)
  blockedEdgeId = null, // 공사로 막힌 길 (사건 construction) — 들어가려 하면 막고 기록, 안내·발자국은 돌아가는 길 기준
  usualStopId = null,   // 정류장 임시 이동: 늘 가던 정류장 id (지도에 notice 노드가 있을 때만 씀)
  seed = 1,
  sky = null,           // 바깥 날씨 (그림에만 씀): 비·눈·미세먼지
}) {
  // 오리엔테이션 코치에게 알리는 장면 이벤트 (M6) — 같은 이벤트는 한 번만
  const coachRef = useRef(onCoachEvent); coachRef.current = onCoachEvent;
  const sentRef = useRef(new Set());
  const emit = (ev, once = true) => { if (once && sentRef.current.has(ev)) return; sentRef.current.add(ev); coachRef.current?.(ev); };
  const speech = useSpeech();
  const reducedMotion = useReducedMotion();
  const g = useMemo(() => buildGraph(map), [map]);
  const mpu = useMemo(() => minutesPerUnit(map), [map]);
  // 길 찾기(발자국·힌트·최단 거리)는 막힌 길을 뺀 그래프로
  const gRoute = useMemo(() => (blockedEdgeId ? buildGraph(map, { blocked: [blockedEdgeId] }) : g), [map, g, blockedEdgeId]);
  const town = useMemo(() => planTown(map), [map]); // 약도를 실제 거리로 옮긴 설계도
  // 차가 오가는 작은 길 (map.busyRoad): 같은 차들이 그 길의 횡단보도를 차례로 지나감. 일정은 갈 곳에 가까운 횡단보도를 기준으로
  const stream = useMemo(() => {
    if (!traffic || !map.busyRoad) return null;
    const goal = town.at.get(map.places.stops[targetStopId]) ?? { x: 0, y: 0 }; const far = (c) => Math.hypot((c.a.x + c.b.x) / 2 - goal.x, (c.a.y + c.b.y) / 2 - goal.y);
    const crosswalks = town.crossings.filter((c) => c.road.id === map.busyRoad).sort((a, b) => far(a) - far(b)).map((c) => ({ id: c.id, at: c.c }));
    return planRoad({ road: map.busyRoad, crosswalks, level: support?.id ?? 'na', seed, durationSec: 900 });
  }, [traffic, map, town, support, seed]); // eslint-disable-line react-hooks/exhaustive-deps
  const trafficPlan = stream?.plan ?? null;
  const startNode = companyGoal ? map.places.start : map.places.home;
  // 정류장 임시 이동 (사건 stop-relocated, M8): 늘 가던 정류장(안내문 노드)에 먼저 가서 안내문을 읽어야 임시 정류장이 목표가 됨
  const noticeNode = useMemo(() => map.nodes.find((n) => n.notice)?.id ?? null, [map]);
  const [noticeSeen, setNoticeSeen] = useState(false);
  const beforeNotice = Boolean(noticeNode && usualStopId && !noticeSeen && !companyGoal);
  const hintAt = (id) => { const n = map.nodes.find((x) => x.id === id); return (noticeNode && !beforeNotice && n?.hintMoved) || n?.hint; }; // 정류장이 옮겨졌으면 새 정류장 쪽 말
  const targetNode = companyGoal ? map.places.company : beforeNotice ? noticeNode : map.places.stops[targetStopId];
  const targetStop = companyGoal ? null : stops.find((s) => s.id === (beforeNotice ? usualStopId : targetStopId));
  const goalName = companyGoal ? companyGoal.name : `${targetStop?.name ?? ''} 정류장`;
  const stopAtNode = useMemo(() => {
    const m = new Map();
    for (const [sid, nid] of Object.entries(map.places.stops)) m.set(nid, stops.find((s) => s.id === sid));
    return m;
  }, [map, stops]);
  const guide = support?.walk?.guide ?? 'destinationOnly';

  const [mode, setMode] = useState(GROUND || support?.walk?.tapMode ? 'tap' : 'drag');
  // 땅에서 보기: 바라보는 방향은 학생이 화살표를 고를 때만 바뀜 / 하늘에서 보기 선택은 이 장면 안에서만 기억 (채점과 무관)
  const [heading, setHeading] = useState(() => (GROUND ? initialHeading(g, startNode, targetNode) : 0));
  const [skyView, setSkyView] = useState(false);
  const [pos, setPos] = useState({ node: startNode });
  const [walked, setWalked] = useState(0);
  const [done, setDone] = useState(false);
  const camOn = mode === 'tap' && !WALK_3D && Boolean(avatar); // 화면 가득 따라가는 지도 (끌며 걷기는 지도 전체가 보이게 그대로)
  useEffect(() => { warmCrossing(); }, []); // 횡단보도의 3D 길과 차
  useEffect(() => preload('images/cards/wait.webp', 'images/cards/cross.webp'), []);

  const posRef = useRef(pos);
  const cameRef = useRef(null);
  const fingerRef = useRef(null);      // 끄는 중인 손가락 (지도 좌표)
  const tapRef = useRef(null);         // 누른 목적 교차점
  const walkedRef = useRef(0);
  const metersRef = useRef({ gone: 0, unit: .09 }); // 거리에서: 걸은 거리(m), 지금 걷는 곳의 지도 한 칸이 몇 m인가
  const statsRef = useRef({ wrongStopVisits: 0, offPathHints: 0, hintsUsed: 0, modeSwitches: 0, signalWaits: 0, signalAutoStops: 0, signalViolations: [], waitMinutes: 0, carViolations: [], carWaits: 0, constructionTries: 0, traffic, blockedEdgeId });
  const carWaitRef = useRef(null);      // 차가 지나가길 기다리는 횡단보도 (auto: 자동으로 기다림 / self: 다시 누르라고 안내)
  const userTapRef = useRef(false);     // 지금 학생이 직접 누른 순간인가 (onTapNode 안에서만 true)
  const streetNotedRef = useRef({});    // 차·공사 기록 중복 방지 (3초)
  const lastNodeRef = useRef(startNode);
  const hintSaidRef = useRef(null);
  const nearestRef = useRef(Infinity); // 지금까지 갈 곳에 가장 가까이 간 거리
  const lostRef = useRef(0);           // 더 가까워지지 않고 맴돈 횟수
  const showWayRef = useRef(() => {});
  const street3dGoal = useMemo(() => townGoal({ map, toCompany: Boolean(companyGoal), stopId: chooseSide ? null : usualStopId ?? targetStopId, blockedEdgeId }), []); // eslint-disable-line react-hooks/exhaustive-deps
  const streetRef = useRef(false);     // 지금 거리에서 걷는 중 (지도가 아니라)
  const [street, setStreet] = useState(false);
  const firstLook = useMemo(() => initialHeading(g, startNode, targetNode), []); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { nearestRef.current = shortestPath(gRoute, posRef.current.node ?? startNode, targetNode)?.length ?? Infinity; lostRef.current = 0; }, [gRoute, targetNode]); // eslint-disable-line react-hooks/exhaustive-deps
  const offPathAtRef = useRef(-Infinity); // 장면 시간(초) 기준
  const svgRef = useRef(null);
  const api3dRef = useRef(null); // 3D 지도: 화면 좌표 → 지도 좌표
  // 신호: 장면 시간(초, 잠시 쉬기 중엔 멈춤)으로 흐름
  const sceneTRef = useRef(0);
  const statesRef = useRef(signalStates(map, 0));
  const [sigStates, setSigStates] = useState(statesRef.current);
  const sigKeyRef = useRef('');
  const waitingRef = useRef(null);      // auto: 신호 기다리는 횡단보도 id
  const waitSinceRef = useRef({});      // 횡단보도 앞에서 빨간불을 보기 시작한 장면 시각
  const waitNodeRef = useRef(null);     // 대기 기록을 하고 있는 횡단보도 앞 노드
  const violatedAtRef = useRef({});     // 횡단보도별 마지막 위반 시각 (3초 안 중복 기록 방지)
  const lockUntilRef = useRef(0);       // 위반 직후 잠깐 입력 잠금 (장면 시간)
  const lookRef = useRef(null);         // 신호 없는 횡단보도: { edgeId, until } 잠깐 멈춰 좌우 보기
  const lookedRef = useRef(new Set());
  const carEdgeRef = useRef(null);      // 갈 길의 다음이 차가 다니는 횡단보도(신호 없음)면 그 id
  const [carNear, setCarNear] = useState(false); // 거기로 차가 오는 중 → 힌트가 건너라고 반짝이지 않음
  const [extraMin, setExtraMin] = useState(0);
  const [cueOn, setCueOn] = useState(false); // 다 수준 길 건너편 고르기의 늦게 켜는 단서
  const cueRef = useRef(false);
  const [wrongStop, setWrongStop] = useState(null); // 반대편 정류장 표지 비교 카드
  // 정류장·이정표·횡단보도 앞 노드는 빠르게 끌어도 지나치지 않고 한 번 멈춤 (M4 결과 검토)
  const stopNodes = useMemo(() => new Set(map.nodes.filter((n) => n.hint || stopAtNode.has(n.id)
    || (g.adj.get(n.id) ?? []).some(({ edgeId }) => g.edge.get(edgeId).kind === 'crosswalk')).map((n) => n.id)), [map, g, stopAtNode]);
  // ── 횡단보도 앞 1인칭 화면 ──
  // { edgeId, from, to, step: 'ask' 고르는 중 | 'waiting' 기다리는 중 | 'walking' 건너는 중, held: 멈춰 둔 불 색 }
  const crossOn = signalMode !== 'off' && !WALK_3D;
  const [crossing, setCrossing] = useState(null);
  const crossingRef = useRef(null); crossingRef.current = crossing;
  const wantCrossRef = useRef(null); // 끌며 걷기로 들어서려 한 횡단보도
  const [crossHelp, setCrossHelp] = useState(0); // 이 물음에서 힌트를 누른 횟수 (1 볼 곳 → 2 할 일이 반짝)
  const signaledEdge = (from, to) => {
    const id = (g.adj.get(from) ?? []).find((x) => x.to === to)?.edgeId;
    const e = id && g.edge.get(id);
    return e && e.kind === 'crosswalk' && e.signalId && e.id !== blockedEdgeId ? e : null;
  };
  function openCrossing(e, from) {
    fingerRef.current = null; tapRef.current = null; waitingRef.current = null; wantCrossRef.current = null; setCrossHelp(0);
    const next = { edgeId: e.id, from, to: e.a === from ? e.b : e.a, step: 'ask', held: quietStart ? 'red' : null };
    crossingRef.current = next; setCrossing(next);
    emit('walk:nearCrossing');
    if (!quietStart) speech.say('횡단보도예요. 신호등을 봐요.', { force: true });
  }
  const crossPhase = crossing ? crossing.held ?? sigStates[g.edge.get(crossing.edgeId).signalId]?.phase ?? 'red' : null;
  const crossRemain = crossing && !crossing.held ? sigStates[g.edge.get(crossing.edgeId).signalId]?.remain : null;
  const stepSoon = (next, ms) => setCrossing((x) => (x ? { ...x, soon: { next, ms } } : x)); // 고른 카드가 떠오른 모습을 잠깐 보여 준 뒤
  useEffect(() => { // 쉬는 동안에는 넘어가지 않음
    if (!crossing?.soon || paused) return undefined;
    const { next, ms } = crossing.soon;
    const t = setTimeout(() => setCrossing((x) => (x ? { ...x, ...next, soon: null } : x)), ms);
    return () => clearTimeout(t);
  }, [crossing?.soon, paused]);
  const pickCross = (id) => {
    const c = crossingRef.current;
    if (!c || c.step !== 'ask' || c.soon || paused) return false;
    const e = g.edge.get(c.edgeId);
    if (id === 'go') {
      const decision = quietStart ? (c.held === 'green' ? 'go' : 'wait') : crossingDecision(signalMode, e, statesRef.current);
      if (decision !== 'go') { // 차도로 나가지 않고 그 자리에 있음 (카드가 한 번 흔들림)
        emit('walk:crossWrong', false);
        if (quietStart) return false;
        const flash = crossPhase === 'flash';
        if (decision === 'violation') {
          const last = violatedAtRef.current[e.id];
          if (last == null || sceneTRef.current - last >= 3) { // 연타로 중복 기록하지 않음
            violatedAtRef.current[e.id] = sceneTRef.current;
            statsRef.current.signalViolations.push({ edgeId: e.id, phase: crossPhase, t: Math.round(sceneTRef.current) });
          }
        } else if (!c.noted) { c.noted = true; statsRef.current.signalAutoStops += 1; } // 한 횡단보도에서 여러 번 눌러도 한 번
        speech.say(flash ? '불이 깜빡여요. 다음 초록불을 기다려요.' : '빨간불이에요. 차가 와요!', { force: true });
        return false;
      }
      enteredCrosswalk({ node: c.from }, { edgeId: c.edgeId, from: c.from, to: c.to, d: 1 }); // 기다렸다 건너면 +1분
      emit('walk:stepOff');
      stepSoon({ step: 'walking', held: 'green' }, 350);
      return true;
    }
    if (quietStart) {
      if (c.held === 'green') { emit('walk:crossLate', false); return false; }
      emit('walk:crossWait');
      stepSoon({ step: 'waiting' }, 450);
      return true;
    }
    const st = statesRef.current[e.signalId];
    if (st?.phase !== 'green') {
      waitSinceRef.current[e.id] ??= sceneTRef.current - 1;
      const cyc = map.signals.find((x) => x.id === e.signalId)?.cycle;
      const left = (st?.remain ?? 0) + (st?.phase === 'flash' ? cyc?.red ?? 0 : 0); // 다음 초록불까지
      if (left > CROSS_WAIT_SEC) sceneTRef.current += left - CROSS_WAIT_SEC;
    }
    stepSoon({ step: 'waiting' }, 450);
    return true;
  };
  function endCrossing() {
    const c = crossingRef.current;
    if (!c) return;
    const a = g.node.get(c.from); const b = g.node.get(c.to);
    walkedRef.current += Math.hypot(b.x - a.x, b.y - a.y);
    setWalked(walkedRef.current);
    cameRef.current = c.edgeId;
    posRef.current = { node: c.to }; setPos(posRef.current);
    crossingRef.current = null; setCrossing(null);
    lastNodeRef.current = null;
    emit('walk:crossed');
    reachNode(c.to);
  }
  useEffect(() => { // 건너는 중 → 길 건너편 / 기다리는 중 → 다시 고르기
    if (!crossing || paused) return undefined;
    if (crossing.step === 'walking') { const t = setTimeout(endCrossing, WALK_MS); return () => clearTimeout(t); }
    if (crossing.step !== 'waiting') return undefined;
    if (!quietStart && signalMode === 'auto' && crossPhase !== 'green') return undefined; // 자동 멈춤 단계: 초록불이 되면 알려 줌
    const t = setTimeout(() => {
      setCrossHelp(0);
      setCrossing((x) => (x ? { ...x, step: 'ask', held: quietStart ? 'green' : null } : x));
      if (quietStart) emit('walk:crossGreen'); else if (signalMode === 'auto') speech.say('불이 바뀌었어요!', { force: true });
    }, quietStart ? CROSS_RED_MS : signalMode === 'auto' ? 300 : CROSS_LOOK_MS);
    return () => clearTimeout(t);
  }, [crossing?.step, !quietStart && signalMode === 'auto' && Boolean(crossing) && crossPhase === 'green', paused]); // eslint-disable-line react-hooks/exhaustive-deps

  const canEnter = (e) => {
    if (blockedEdgeId && e.id === blockedEdgeId) { noteConstruction(e.id); return false; }
    if (crossOn && e.kind === 'crosswalk' && e.signalId) { wantCrossRef.current = e.id; return false; } // 1인칭 화면에서 고름
    if (crossingDecision(signalMode, e, statesRef.current) !== 'go') return false;
    // 차가 지나가는 신호 없는 횡단보도: 어떤 모드든 차가 위험 구간이면 먼저 멈춤 (M8 결과 검토 1-1·1-2)
    if (e.kind === 'crosswalk' && !e.signalId && trafficPlan && !decideCross(trafficPlan, e.id, sceneTRef.current).ok) { noteCar(e.id); return false; }
    // 신호 없는 횡단보도: 처음 들어설 때 잠깐 멈춰 좌우를 살핌 (신호 판단이 있는 모드만)
    if (e.kind === 'crosswalk' && !e.signalId && signalMode !== 'off') {
      if (!lookedRef.current.has(e.id)) {
        lookedRef.current.add(e.id);
        lookRef.current = { edgeId: e.id, until: sceneTRef.current + 0.8 };
        speech.say('신호등이 없는 길이에요. 좌우를 살피고 건너요.', { force: true });
        return false;
      }
      if (lookRef.current?.edgeId === e.id && sceneTRef.current < lookRef.current.until) return false;
    }
    return true;
  };

  // 차가 다가오거나 지나가는 중에 신호 없는 횡단보도로 들어가려 함
  function noteCar(edgeId) {
    const t = sceneTRef.current;
    // 학생이 지금 직접 건너려 한 것(누름·끌기)만 위반 — 앞서 누른 것이 좌우 살피기 뒤 이어 걷다 차를 만난 경우는 멈추고 다시 누르게 함
    const deliberate = userTapRef.current || fingerRef.current != null;
    if (signalMode === 'self' && !deliberate) {
      tapRef.current = null;
      if (carWaitRef.current !== edgeId) { carWaitRef.current = edgeId; speech.say('차가 와요. 지나가면 건너요.', { force: true }); }
    } else if (signalMode === 'self') {
      fingerRef.current = null; tapRef.current = null;
      lockUntilRef.current = t + 1;
      const last = streetNotedRef.current[edgeId];
      if (last != null && t - last < 3) return;
      streetNotedRef.current[edgeId] = t;
      statsRef.current.carViolations.push({ edgeId, t: Math.round(t) });
      speech.say('멈춰요! 차가 와요.', { force: true });
    } else if (carWaitRef.current !== edgeId) {
      carWaitRef.current = edgeId;
      statsRef.current.carWaits += 1;
      speech.say('차가 오고 있어요. 기다려요.', { force: true });
    }
  }
  // 공사로 막힌 길로 들어가려 함
  function noteConstruction(edgeId) {
    fingerRef.current = null; tapRef.current = null;
    const t = sceneTRef.current;
    lockUntilRef.current = t + 0.5;
    const last = streetNotedRef.current[`c:${edgeId}`];
    if (last != null && t - last < 3) return;
    streetNotedRef.current[`c:${edgeId}`] = t;
    statsRef.current.constructionTries += 1;
    speech.say('공사 중이에요. 다른 길로 가요.', { force: true });
  }

  // 처음 안내
  useEffect(() => { emit('walk:start'); }, []); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    const where = companyGoal ? companyGoal.name : targetStop ? (chooseSide ? `${targetStop.name} 정류장, ${targetStop.toward}` : `${targetStop.name} 정류장`) : '정류장';
    const note = startNote ? `${startNote}\n` : '';
    const how = GROUND ? '화살표를 눌러요.' : mode === 'tap' ? '동그라미를 눌러요.' : '가고 싶은 쪽으로 손가락을 대고 있어요.';
    if (!quietStart) speech.say(`${note}${josa(where, '으로/로')} 걸어가요.\n${how}`);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // 횡단보도 앞 노드에서 빨간불·깜빡임을 본 시각 기록 (기다렸다 건너면 +1분)
  function noteRedWaits() {
    if (signalMode === 'off') return;
    const at = approachNode(g, posRef.current);
    if (at !== waitNodeRef.current) {
      waitNodeRef.current = at; waitSinceRef.current = {};
      // 다른 곳으로 가면 기다리던 신호도 잊음 (엉뚱한 때 '초록불이에요' 방지)
      const w = waitingRef.current && g.edge.get(waitingRef.current);
      if (w && w.a !== at && w.b !== at) waitingRef.current = null;
    }
    if (!at) return;
    for (const { edgeId } of g.adj.get(at) ?? []) {
      const e = g.edge.get(edgeId);
      if (e.kind !== 'crosswalk' || !e.signalId) continue;
      if (statesRef.current[e.signalId]?.phase !== 'green') waitSinceRef.current[edgeId] ??= sceneTRef.current;
    }
  }
  // 노드 → 횡단보도로 들어서는 순간
  function enteredCrosswalk(prev, next) {
    if (next.node || g.edge.get(next.edgeId)?.kind !== 'crosswalk' || (!prev.node && prev.edgeId === next.edgeId)) return;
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
    if (edgeId === blockedEdgeId) return; // 공사로 막힌 길: 신호와 상관없음 (noteConstruction이 안내·기록)
    if (!e.signalId) return; // 신호 없는 횡단보도에서 잠깐 멈춤 (기록 없음)
    const phase = statesRef.current[e.signalId]?.phase;
    const decision = crossingDecision(signalMode, e, statesRef.current);
    if (decision === 'wait') {
      if (waitingRef.current !== edgeId) {
        waitingRef.current = edgeId;
        statsRef.current.signalAutoStops += 1;
        emit('walk:crossWait'); // 3D 지도(1인칭 화면이 없음)에서도 처음 배우기가 이어지게
        if (autoSaidRef.current !== edgeId + sceneTRef.current.toFixed(0)) {
          autoSaidRef.current = edgeId + sceneTRef.current.toFixed(0);
          speech.say(phase === 'flash' ? '불이 깜빡여요. 다음 초록불을 기다려요.' : '빨간불이에요. 기다려요.', { force: true });
        }
      }
      return;
    }
    if (decision === 'violation') {
      fingerRef.current = null; tapRef.current = null;
      lockUntilRef.current = sceneTRef.current + 0.7;
      const last = violatedAtRef.current[edgeId];
      if (last != null && sceneTRef.current - last < 3) return; // 연타·재시도로 중복 기록하지 않음
      violatedAtRef.current[edgeId] = sceneTRef.current;
      statsRef.current.signalViolations.push({ edgeId, phase, t: Math.round(sceneTRef.current) });
      // 한 걸음 뒤로 (지금 노드에 이어진, 지나온 인도 쪽으로만)
      const p = posRef.current;
      const back = p.node && cameRef.current && g.edge.get(cameRef.current);
      if (back && back.kind !== 'crosswalk' && (back.a === p.node || back.b === p.node)) {
        const other = back.a === p.node ? back.b : back.a;
        const len = Math.hypot(g.node.get(other).x - g.node.get(p.node).x, g.node.get(other).y - g.node.get(p.node).y);
        const np = { edgeId: back.id, from: p.node, to: other, d: Math.min(16, len * 0.4) };
        posRef.current = np; setPos(np); lastNodeRef.current = null;
      }
      speech.say(phase === 'flash'
        ? '멈춰요! 불이 깜빡여요.'
        : '멈춰요! 빨간불이에요.', { force: true });
    }
  }

  // 노드에 닿았을 때: 도착·다른 정류장·이정표 안내
  const reachNode = useCallback((id) => {
    if (lastNodeRef.current === id) return;
    lastNodeRef.current = id;
    if (quietStart && crossOn) { // 처음 배우기: 갈 길의 횡단보도에 닿으면 바로 1인칭 화면으로
      const e = signaledEdge(id, shortestPath(gRoute, id, targetNode)?.nodes[1]);
      if (e) { openCrossing(e, id); return; }
    }
    if (beforeNotice && id === noticeNode) {
      // 늘 가던 정류장: 안내문을 보여 주고 목표를 임시 정류장으로 바꿈 (도착 아님)
      fingerRef.current = null; tapRef.current = null;
      lockUntilRef.current = sceneTRef.current + 1.5;
      setNoticeSeen(true);
      statsRef.current.noticeSeen = true;
      speech.say(g.node.get(id)?.notice ?? '', { force: true });
      return;
    }
    if (id === targetNode) {
      fingerRef.current = null; tapRef.current = null;
      setDone(true);
      emit('walk:arrived');
      speech.say(`${goalName}에 도착했어요.`, { force: true });
      return;
    }
    const other = stopAtNode.get(id);
    if (other && beforeNotice && other.id === targetStopId) { // 안내문을 보기 전에 임시 정류장부터 닿음: 틀린 것이 아니라 아직 모르는 것
      if (hintSaidRef.current !== id) { hintSaidRef.current = id; speech.say(`여기는 ${other.name} 정류장이에요.\n먼저 ${josa(goalName, '으로/로')} 가요.`, { force: true }); }
      return;
    }
    if (other && !companyGoal) {
      statsRef.current.wrongStopVisits += 1;
      setCueOn(true);
      setWrongStop({ here: other, target: targetStop });
      fingerRef.current = null; tapRef.current = null;
      const sign = `여기는 ${other.name} 정류장, ${other.toward}이에요.`;
      speech.say(guide === 'destinationOnly' ? `${sign} 내가 가는 방향이 맞나요?` : `${sign} ${targetStop?.toward ?? ''} 정류장은 길 건너편이에요.`, { force: true });
      return;
    }
    const hint = hintAt(id);
    if (!quietStart && guide !== 'destinationOnly' && hint && hintSaidRef.current !== id) {
      hintSaidRef.current = id; // 같은 교차점에서 서성여도 한 번만
      speech.say(hint);
    }
    // 나·다 수준: 같은 데서 맴돌면 가는 쪽을 다시 말하고, 그래도 맴돌면 발자국 길 (45번을 오가도 아무 도움이 없던 것, 사람 눈 QA 2026-12-25)
    const left = shortestPath(gRoute, id, targetNode)?.length ?? Infinity;
    if (left < nearestRef.current - 1) { nearestRef.current = left; lostRef.current = 0; return; }
    lostRef.current += 1;
    if (quietStart || !['na', 'da'].includes(support?.id)) return;
    if (lostRef.current === LOST_SAY) speech.say(hint ?? `'가야 할 곳' 그림을 봐요. 지도에서 ${josa(goalName, '을/를')} 찾아봐요.`, { force: true });
    else if (lostRef.current === LOST_SHOW) showWayRef.current();
  }, [g, gRoute, guide, speech, stopAtNode, targetNode, targetStop, targetStopId, beforeNotice, noticeNode]);

  /** 거리에서는 어디서나 같은 빠르기로 걸음: 약도에서 줄여 그린 곳(넓은 찻길, 정류장 앞)은 한 칸이 더 긺 */
  const measureUnit = () => {
    const a = pointOf(g, posRef.current); const b = g.node.get(tapRef.current ?? posRef.current.to ?? posRef.current.node); const len = Math.hypot(b.x - a.x, b.y - a.y); if (len < .5) return;
    const [p, q] = [a, { x: a.x + (b.x - a.x) / len, y: a.y + (b.y - a.y) / len }].map(town.place); metersRef.current.unit = Math.hypot(q.x - p.x, q.y - p.y);
  };

  // 걷기 고리 (손가락을 대고 있거나 누른 곳으로 가는 동안만)
  // Keep gameplay movement/timing in reduced motion; only the view's decorative motion stops.
  useEffect(() => {
    if (paused || done) return undefined;
    let last = performance.now();
    const tick = (t) => {
      const dt = Math.max(0, Math.min(0.1, (t - last) / 1000)); // rAF 시각과 now() 기준이 달라 첫 프레임이 음수일 수 있음
      last = t;
      if (streetRef.current) measureUnit();
      const step = (streetRef.current ? STREET_SPEED / metersRef.current.unit : SPEED) * dt;
      if (!(signalMode === 'auto' && crossingRef.current?.step === 'ask')) sceneTRef.current += dt; // 자동 멈춤 단계: 횡단보도에서 고르는 동안에는 신호도 기다려 줌 (내 차례)
      if (sceneTRef.current > 25 && !cueRef.current) { cueRef.current = true; setCueOn(true); }
      statesRef.current = signalStates(map, sceneTRef.current);
      const key = Object.entries(statesRef.current).map(([id, s]) => id + s.phase + Math.ceil(s.remain)).join('|');
      if (key !== sigKeyRef.current) { sigKeyRef.current = key; setSigStates(statesRef.current); }
      noteRedWaits();
      if (trafficPlan) setCarNear(Boolean(carEdgeRef.current) && !clearFor(trafficPlan, carEdgeRef.current, sceneTRef.current, CAR_CLEAR_SEC));
      // auto: 기다리던 신호가 초록이 되면 알려 주고 그대로 다시 걸음
      if (waitingRef.current) {
        const e = g.edge.get(waitingRef.current);
        if (crossingDecision(signalMode, e, statesRef.current) === 'go') { waitingRef.current = null; emit('walk:crossGreen'); speech.say('초록불이에요. 건너요.', { force: true }); }
      }
      if (carWaitRef.current) { // 기다리던 횡단보도에서 벗어나면 안내하지 않음 (M8 결과 검토)
        const ce = g.edge.get(carWaitRef.current); const at = posRef.current;
        if (!ce || (at.node ? at.node !== ce.a && at.node !== ce.b : at.edgeId !== ce.id)) carWaitRef.current = null;
      }
      if (carWaitRef.current && trafficPlan && decideCross(trafficPlan, carWaitRef.current, sceneTRef.current).ok) {
        carWaitRef.current = null; speech.say('차가 지나갔어요. 건너요.', { force: true });
      }
      let r = null;
      const opts = { canEnter };
      if (tapRef.current) {
        r = stepToward(g, posRef.current, tapRef.current, step, opts);
        if (r.moved > 0 && r.cameFrom) cameRef.current = r.cameFrom;
        if (r.arrived || r.invalid) tapRef.current = null;
      } else if (fingerRef.current) {
        r = dragStep(g, posRef.current, fingerRef.current, step, { ...opts, cameFrom: cameRef.current, stopAt: (id) => stopNodes.has(id) });
        cameRef.current = r.cameFrom;
        // 길에서 멀리 끌면 안내
        if (distanceToPath(g, posRef.current, fingerRef.current) > OFF_PATH && sceneTRef.current - offPathAtRef.current > OFF_PATH_COOLDOWN / 1000) {
          offPathAtRef.current = sceneTRef.current;
          statsRef.current.offPathHints += 1;
          speech.say('인도(보도블록)를 따라 손가락을 움직여요.', { force: true });
        }
      }
      if (wantCrossRef.current) { const w = g.edge.get(wantCrossRef.current); wantCrossRef.current = null; if (posRef.current.node && !crossingRef.current) { openCrossing(w, posRef.current.node); return; } }
      if (r) {
        if (r.blockedBy) onSignalBlocked(r.blockedBy);
        if (r.moved > 0) {
          const prevPos = posRef.current;
          enteredCrosswalk(posRef.current, r.pos);
          posRef.current = r.pos;
          walkedRef.current += r.moved; metersRef.current.gone += r.moved * metersRef.current.unit;
          setPos(r.pos);
          setWalked(walkedRef.current);
          if (r.pos.node && g.edge.get(prevPos.edgeId)?.kind === 'crosswalk') emit('walk:crossed');
          { const tn = g.node.get(targetNode); const pt = pointOf(g, r.pos); if (Math.hypot(pt.x - tn.x, pt.y - tn.y) < 230) emit('walk:nearStop'); }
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
    if (!done || paused || finished.current) return undefined;
    const optimal = shortestPath(gRoute, startNode, targetNode)?.length ?? walkedRef.current;
    const t = setTimeout(() => { finished.current = true; onFinish?.({
      status: 'arrived',
      stopId: targetStopId,
      clock: Math.floor(startClock + walkedRef.current * mpu + statsRef.current.waitMinutes), // 상단 시계와 같은 기준
      walked: Math.round(walkedRef.current),
      optimal: Math.round(optimal),
      detourRatio: Math.round((walkedRef.current / optimal) * 100) / 100,
      ...statsRef.current,
      signalMode,
    }); }, 1200);
    return () => clearTimeout(t);
  }, [done, paused]); // eslint-disable-line react-hooks/exhaustive-deps

  // 힌트 버튼 — 도움 사다리 (선생님 QA 2026-12-09: 정답부터 알려 주지 않기)
  //   1칸 볼 곳 → 2칸 구체적으로(다음 길·방면) → 3칸 정답(발자국 길 / 맞는 정류장 색 표시)
  const hintRungRef = useRef(0);
  const [hintReveal, setHintReveal] = useState(false);
  const lastHint = useRef(hintSignal); // 앞 장면(또는 앞 학생)이 누른 힌트는 세지 않음
  const showWay = () => { // 도움의 마지막 칸: 발자국 길 / 맞는 정류장 색 표시
    statsRef.current.revealed = true;
    setHintReveal(true);
    if (chooseSide) { cueRef.current = true; setCueOn(true); }
    speech.say(carNear ? '차가 와요. 지나가면 건너요.' : '주황색 발자국을 따라가요.', { force: true });
  };
  showWayRef.current = showWay;
  useEffect(() => {
    if (hintSignal === lastHint.current) return;
    lastHint.current = hintSignal;
    const step = crossingRef.current?.step;
    if (step && step !== 'ask') { speech.say(step === 'waiting' ? '초록불이 될 때까지 기다려요.' : '길을 건너고 있어요.', { force: true }); return; } // 고르는 차례가 아님 → 도움으로 세지 않음
    statsRef.current.hintsUsed += 1;
    if (step) { // 횡단보도 앞: 볼 곳 → 무엇을 할지
      const n = crossHelp + 1; setCrossHelp(n);
      const green = crossPhase === 'green';
      speech.say(n === 1 ? '신호등을 봐요. 무슨 색이에요?' : green ? '초록불이에요. 건너요.' : '빨간불이에요. 기다려요.', { force: true });
      return;
    }
    const rung = Math.min(hintRungRef.current + 1, 3);
    hintRungRef.current = rung;
    const here = posRef.current.node ?? posRef.current.to;
    const path = shortestPath(gRoute, here, targetNode);
    const next = path?.nodes[1] ? hintAt(path.nodes[1]) : null;
    if (rung === 1) {
      speech.say(chooseSide
        ? "'가야 할 곳' 카드를 봐요. 어느 방면이에요?"
        : `'가야 할 곳' 그림을 봐요. 지도에서 ${josa(goalName, '을/를')} 찾아봐요.`, { force: true });
    } else if (rung === 2) {
      if (chooseSide) {
        // 길 건너편 고르기: 목적지 동그라미가 숨겨져 있으니 '가야 할 곳' 카드의 방면을 보게 함 (학생 검토 2026-12-09)
        if (support?.id === 'da') { cueRef.current = true; setCueOn(true); }
        speech.say(`지도에서 ${targetStop?.toward ?? '같은 방면'} 정류장을 찾아가요.`, { force: true });
      } else if (next) speech.say(next, { force: true });
      else speech.say(`주황색 동그라미가 ${josa(goalName, '이에요/예요')}. 인도를 따라가요.`, { force: true });
    } else showWay();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [hintSignal]);

  // 잠시 쉬기 → 끌기는 멈춤. 누른 곳으로 가던 길은 기억해 두었다가 이어서 걸음 (길 가운데에 멈춰 못 가는 일이 없게)
  useEffect(() => {
    if (paused) { fingerRef.current = null; waitingRef.current = null; return; }
    if (quietStart && !posRef.current.node && !tapRef.current) tapRef.current = posRef.current.to;
  }, [paused]); // eslint-disable-line react-hooks/exhaustive-deps

  // 반대편 정류장 카드는 4초 뒤 사라짐
  useEffect(() => { if (!wrongStop) return undefined; const k = setTimeout(() => setWrongStop(null), 4000); return () => clearTimeout(k); }, [wrongStop]);

  // 화면 좌표 → 지도 좌표
  const toMap = (e) => {
    if (WALK_3D) return api3dRef.current?.toMap(e.clientX, e.clientY) ?? null;
    const svg = svgRef.current;
    const ctm = svg?.getScreenCTM();
    if (!ctm) return null;
    const p = svg.createSVGPoint();
    p.x = e.clientX; p.y = e.clientY;
    const q = p.matrixTransform(ctm.inverse());
    return { x: q.x, y: q.y };
  };

  const onPointerDown = (e) => {
    if (mode !== 'drag' || inputBlocked()) return;
    if (e.isPrimary === false) return; // 걷는 손가락 하나만 (손바닥이나 다른 손가락이 닿아도 튀지 않게)
    try { e.currentTarget.setPointerCapture(e.pointerId); } catch { /* 합성 포인터 */ }
    tapRef.current = null;
    fingerRef.current = toMap(e);
    emit('walk:dragStart');
  };
  const onPointerMove = (e) => { if (fingerRef.current && e.isPrimary !== false) fingerRef.current = toMap(e) ?? fingerRef.current; };
  const onPointerUp = (e) => { if (e.isPrimary === false) return; fingerRef.current = null; cameRef.current = null; waitingRef.current = null; };

  const inputBlocked = () => paused || done || crossingRef.current || isInputGuarded() || sceneTRef.current < lockUntilRef.current;
  const onTapNode = (id) => {
    if (inputBlocked()) return;
    if (tapRef.current !== id) waitingRef.current = null;
    emit('walk:tapNode', false);
    const cw = crossOn && posRef.current.node ? signaledEdge(posRef.current.node, id) : null;
    if (cw) { openCrossing(cw, posRef.current.node); return; }
    userTapRef.current = true;
    let r;
    try { r = stepToward(g, posRef.current, id, 0, { canEnter }); } finally { userTapRef.current = false; }
    if (r.invalid) return;
    if (r.blockedBy) {
      const decision = crossingDecision(signalMode, g.edge.get(r.blockedBy), statesRef.current);
      if (decision !== 'violation' && sceneTRef.current >= lockUntilRef.current) tapRef.current = id; // 자동 멈춤·좌우 보기: 끝나면 그대로 건넘 (차·공사로 막혀 잠기면 다시 눌러야 함)
      onSignalBlocked(r.blockedBy);
      return;
    }
    tapRef.current = id;
  };
  // 땅에서 보기: 화살표(또는 하늘에서 본 동그라미)를 누르면 그쪽을 바라보고, 걷기 규칙은 onTapNode 그대로
  const pressArrow = (id) => {
    if (inputBlocked()) return;
    const n = g.node.get(id);
    if (n) setHeading(headingBetween(pointOf(g, posRef.current), n));
    onTapNode(id);
  };

  const footsteps = useMemo(() => {
    if (done || !(hintReveal || (guide === 'footsteps' && !chooseSide))) return []; // 길 건너편 고르기: 정답 길을 보여 주지 않음 / 힌트 마지막 칸이면 발자국
    if (pos.node) return shortestPath(gRoute, pos.node, targetNode)?.nodes ?? [];
    // 길 위: 앞·뒤 끝 중 목적지까지 더 가까운 쪽으로
    const len = Math.hypot(g.node.get(pos.to).x - g.node.get(pos.from).x, g.node.get(pos.to).y - g.node.get(pos.from).y);
    const ahead = shortestPath(gRoute, pos.to, targetNode);
    const back = shortestPath(gRoute, pos.from, targetNode);
    const viaAhead = ahead ? ahead.length + (len - pos.d) : Infinity;
    const viaBack = back ? back.length + pos.d : Infinity;
    return (viaAhead <= viaBack ? ahead?.nodes : back?.nodes) ?? [];
  }, [g, guide, pos, targetNode, done, hintReveal]);

  const character = pointOf(g, pos);
  // 소리: 발걸음·새소리·찻길·비 (횡단보도 앞에서는 CrossingView가)
  const stepNo = Math.floor(street ? metersRef.current.gone / STREET_STEP : walked / 34); const outdoors = !crossing && !paused;
  useEffect(() => { if (stepNo > 0 && !pos.node) sfx.play('step', { n: stepNo }); }, [stepNo]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { if (done) sfx.play('good'); }, [done]);
  useLoop('birds', outdoors && sky !== 'rain' ? 1 : 0); useLoop('road', outdoors ? .3 : 0); useLoop('rain', outdoors && sky === 'rain' ? 1 : 0);
  const dir = pos.node ? { x: 0, y: 1 } : { x: g.node.get(pos.to).x - g.node.get(pos.from).x, y: g.node.get(pos.to).y - g.node.get(pos.from).y };
  // 길 건너편 고르기(E3 Lv.2, M6 검토): 목적지 동그라미를 숨기고 정류장 방면을 보고 스스로 고름
  //   나·다 = 방면 글자를 크게, 가 = 기본 표지만
  //   다 = 반대편 정류장에 다녀왔거나 25초 넘게 망설이면 그때 목적지 카드와 같은 색 짝짓기 단서를 켬
  //        (처음부터 켜면 방면을 읽지 않고 색만 맞추게 됨 — M6 결과 검토)
  const MATCH = '#e56f00';
  const stopStyle = useMemo(() => {
    if (!chooseSide) return {};
    const out = {};
    for (const sid of Object.keys({ ...map.places.stops, ...map.places.closedStops })) {
      if ((support?.id === 'da' || hintReveal) && cueOn) out[sid] = { big: true, color: sid === targetStop?.id ? MATCH : '#8a94a8' };
      else if (support?.id === 'da' || support?.id === 'na') out[sid] = { big: true };
    }
    return out;
  }, [chooseSide, map, support, targetStop, cueOn, hintReveal]);
  // 지금 서 있거나 다가가는 교차점의 보행 신호 (큰 신호등 위젯)
  const nearSignals = useMemo(() => {
    if (signalMode === 'off') return []; // 오리엔테이션: 신호 판단이 없으니 신호등도 크게 보여 주지 않음
    const at = approachNode(g, pos);
    if (!at) return [];
    const here = g.node.get(at);
    return (g.adj.get(at) ?? []).map(({ edgeId, to }) => ({ e: g.edge.get(edgeId), to: g.node.get(to) }))
      .filter(({ e }) => e.kind === 'crosswalk' && e.signalId)
      .map(({ e, to }) => ({ id: e.id, road: roadCrossed(map, g, e)?.name ?? '길', arrow: ARROWS(to.x - here.x, to.y - here.y), state: sigStates[e.signalId] }));
  }, [g, map, pos, sigStates, signalMode]);
  useEffect(() => { if (nearSignals.length && !crossOn) emit('walk:nearCrossing'); }, [nearSignals.length]); // eslint-disable-line react-hooks/exhaustive-deps
  // 처음 배우기: 걷는 동안에는 동그라미가 없고, 서면 갈 길의 다음 동그라미 하나만 (길을 잃지 않게)
  const nextNode = useMemo(() => (pos.node ? shortestPath(gRoute, pos.node, targetNode)?.nodes[1] ?? null : null), [gRoute, pos, targetNode]);
  const nextEdge = trafficPlan && nextNode ? g.edge.get((g.adj.get(pos.node) ?? []).find((x) => x.to === nextNode)?.edgeId) : null;
  carEdgeRef.current = nextEdge?.kind === 'crosswalk' && !nextEdge.signalId ? nextEdge.id : null;
  const nextTap = (quietStart || hintReveal) && !carNear ? nextNode : null; // 다음에 누를 동그라미 하나를 도드라지게: 처음 배우기 / 힌트 마지막 칸
  const tapNodes = mode !== 'tap' || done || crossing ? [] : quietStart ? (nextNode ? [nextNode] : []) : tapTargets(g, pos);
  // 신호 있는 횡단보도 화살표: 초록불이 아니면 '기다려요' 표시 (누를 수는 있음 — 규칙은 onTapNode가 그대로 판단)
  const arrows = useMemo(() => (GROUND && !done ? groundArrows(g, pos, heading).map((a) => {
    const sid = a.crosswalk ? g.edge.get(a.edgeId)?.signalId : null;
    return { ...a, wait: Boolean(sid && signalMode !== 'off' && sigStates[sid]?.phase !== 'green') };
  }) : []), [g, pos, heading, done, sigStates, signalMode]);
  const groundCam = GROUND && !skyView;
  const secret = chooseSide && !hintReveal; // 길 건너편 고르기: 어느 쪽인지 스스로 찾게 갈 곳을 안 보여 줌 (힌트 마지막 칸 전까지)
  const miniTarget = secret ? null : g.node.get(targetNode);
  // 갈 곳의 자리 (회사 = 건물까지, 정류장 = 둘레): 가까워지면 화면에 함께 보이게
  const goalBox = useMemo(() => {
    if (secret) return null;
    const n = g.node.get(targetNode); const b = companyGoal ? map.buildings?.find((x) => x.company) : null;
    const box = { l: n.x - 52, r: n.x + 52, t: n.y - 62, b: n.y + 44 };
    return b ? { l: Math.min(box.l, b.x), r: Math.max(box.r, b.x + b.w), t: Math.min(box.t, b.y), b: Math.max(box.b, b.y + b.h) } : box;
  }, [g, map, targetNode, secret, Boolean(companyGoal)]); // eslint-disable-line react-hooks/exhaustive-deps

  // 화면 영역 분리 (M6 검토): [상단 바] / [지도 | 옆 패널] / [하단 자막] — 상단 바·자막·위젯이 지도를 가리지 않게
  return (
    <div
      className={`walk-scene walk-scene--${mode} ${camOn ? 'is-cam' : ''} ${camOn && !quietStart ? 'has-mini' : ''}`}
      data-testid="walk-scene"
      data-pos={pos.node ?? `${pos.edgeId}:${Math.round(pos.d)}`}
    >
      <div
        className="walk-scene__map"
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={onPointerUp}
        onPointerCancel={onPointerUp}
      >
        {WALK_3D ? (
          <Suspense fallback={null}>
            <MapView3D
              reducedMotion={reducedMotion}
              map={map}
              stops={stops}
              apiRef={api3dRef}
              signalState={sigStates}
              character={character}
              characterImg={characterImg}
              targetNodeId={secret ? null : targetNode}
              stopStyle={stopStyle}
              footsteps={footsteps}
              tapNodes={tapNodes}
              onTapNode={GROUND ? pressArrow : onTapNode}
              blocked={blockedEdgeId ? [blockedEdgeId] : []}
              nearCrosswalks={nearSignals.map((x) => x.id)}
              camera={groundCam ? 'ground' : 'overhead'}
              heading={heading}
              tapsInside={!GROUND}
            />
          </Suspense>
        ) : camOn ? <StreetWalk
          calm={reducedMotion} start={firstLook} goal={street3dGoal}
          traffic={stream ? { stream, tRef: sceneTRef, showDanger: support?.id !== 'ga' } : null} still={paused} cheer={done}
          onReady={(on) => { streetRef.current = on; setStreet(on); }}
          map={map} stops={stops} view={quietStart ? WALK_VIEW.guided : WALK_VIEW.practice}
          character={character} avatar={avatar} dir={dir} moving={!pos.node && !done} stepN={reducedMotion ? 0 : stepNo}
          signalState={sigStates} targetNodeId={secret ? null : targetNode} stopStyle={stopStyle} footsteps={footsteps}
          tapNodes={tapNodes} nextNodeId={nextTap} onTapNode={onTapNode}
          blocked={blockedEdgeId ? [blockedEdgeId] : []} nearCrosswalks={nearSignals.map((x) => x.id)}
          mini={!quietStart} miniTarget={secret ? null : { ...g.node.get(targetNode), img: companyGoal ? placeOf(companyGoal.id) : 'stop' }}
          goalBox={goalBox} sky={sky}
          childKey={`${paused || done}`}
        >
          {stream && <CarLayer map={map} stream={stream} tRef={sceneTRef} paused={paused || done} showDanger={support?.id !== 'ga'} />}
        </StreetWalk> : <MapView
          map={map}
          stops={stops}
          svgRef={svgRef}
          signalState={sigStates}
          character={character}
          characterImg={characterImg}
          targetNodeId={secret ? null : targetNode}
          stopStyle={stopStyle}
          footsteps={footsteps}
          tapNodes={tapNodes}
          nextNodeId={nextTap}
          onTapNode={onTapNode}
          blocked={blockedEdgeId ? [blockedEdgeId] : []}
          nearCrosswalks={nearSignals.map((x) => x.id)}
        >
          {stream && <CarLayer map={map} stream={stream} tRef={sceneTRef} paused={paused || done} showDanger={support?.id !== 'ga'} />}
        </MapView>}
        {groundCam && (
          // 작은 지도 (누를 수 없음): 나·목적지·발자국. 코치의 '나' 자리(walk-me)·목적지(walk-target)는 여기서
          <div className="ground-minimap" aria-hidden="true">
            <MapView
              map={map}
              stops={stops}
              signalState={sigStates}
              character={character}
              characterImg={characterImg}
              targetNodeId={secret ? null : targetNode}
              stopStyle={stopStyle}
              footsteps={footsteps}
              blocked={blockedEdgeId ? [blockedEdgeId] : []}
              view={minimapView(map.size, character, miniTarget)}
            />
          </div>
        )}
        {GROUND && (
          <GroundControls arrows={arrows} onPress={pressArrow} sky={skyView} onToggleSky={() => setSkyView((v) => !v)} />
        )}
        {wrongStop && (
          <div className="walk-scene__compare" role="status">
            <div className="walk-scene__compare-card is-here"><small>여기</small><b>{wrongStop.here.name}</b><span>{wrongStop.here.toward}</span></div>
            <div className="walk-scene__compare-vs">≠</div>
            <div className="walk-scene__compare-card is-target"><small>내가 갈 곳</small><b>{wrongStop.target?.name}</b><span>{wrongStop.target?.toward}</span></div>
          </div>
        )}
      </div>
      <aside className="walk-scene__side">
        <div className="walk-scene__goal" aria-live="polite" data-spot="walk-goal" style={chooseSide && cueOn ? { border: `.3em solid ${MATCH}` } : undefined}>
          <img className="walk-scene__goal-pic" src={`${URL0}images/cards/${companyGoal ? placeOf(companyGoal.id) : 'stop'}.webp`} alt="" draggable="false" />
          <span>
            <small>가야 할 곳</small>
            <b>{companyGoal ? companyGoal.name : targetStop?.name}</b>
            {chooseSide && <small className="walk-scene__toward">{targetStop?.toward}</small>}
          </span>
        </div>
        {noticeSeen && noticeNode && <p className="walk-scene__notice is-moved" role="status" aria-label="정류장이 옮겨졌어요"><CardPic img="stop" className="is-not" /><i aria-hidden="true">▸</i><CardPic img="stop" /><b>{targetStop?.name}</b></p>}
        {startNote && !(noticeSeen && noticeNode) && <p className="walk-scene__notice"><CardPic img="alarm" /><span>{startNote}</span></p>}
        {!crossOn && <div data-spot="walk-signal"><SignalWidget items={nearSignals} showRed={showRedRemain(signalMode)} /></div>}
        {!GROUND && !quietStart && <button
          type="button"
          className="walk-scene__mode" disabled={paused}
          data-spot="walk-mode"
          onClick={() => {
            if (isInputGuarded()) return;
            fingerRef.current = null; tapRef.current = null; waitingRef.current = null; cameRef.current = null;
            statsRef.current.modeSwitches += 1;
            setMode((m) => (m === 'tap' ? 'drag' : 'tap'));
          }}
          aria-label={mode === 'tap' ? '지금은 누르며 걷기. 지도 전체를 보며 끌며 걷기로 바꾸기' : '지금은 끌며 걷기. 거리에서 누르며 걷기로 바꾸기'}
        >
          <PicIcon name={mode === 'tap' ? 'drag' : 'press'} /><span>{mode !== 'tap' ? '거리 보기' : street ? '지도 보기' : '끌어서 걷기'}</span>
        </button>}
      </aside>
      {crossing && (
        <CrossingView
          lanes={roadCrossed(map, g, g.edge.get(crossing.edgeId))?.lanes ?? 2}
          phase={crossPhase} remain={crossRemain != null && signalMode === 'self' ? Math.ceil(crossRemain) : null} still={paused}
          soon={crossPhase === 'red' && (quietStart ? crossing.step === 'waiting' : crossRemain != null && crossRemain <= CARS_STOP_SEC)}
          walking={crossing.step === 'walking'} colored={quietStart || support?.id === 'da'} sky={sky} ask={crossing.step === 'ask' && !paused} help={crossHelp} askKey={`${crossing.step}-${crossing.held ?? ''}`} onPick={pickCross}
        />
      )}
    </div>
  );
}
