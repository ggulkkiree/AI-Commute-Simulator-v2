import { useEffect, useMemo } from 'react';
import { world } from '../data/index.js';
import { supportLevels } from '../data/supportLevels.js';
import { briefOf, ownPic } from '../data/briefing.js';
import { missionsOf } from '../data/missions.js';
import { applyIncidents } from '../engine/incidents.js';
import { sceneClock, lateAtWork } from '../engine/dayClock.js';
import { signalModeFor } from '../engine/signals.js';
import { tripCompany } from '../engine/homeTrip.js';
import { stopPicture } from '../engine/busView.js';
import { briefMapView } from '../engine/walkCam.js';
import { avatarUrl } from '../ui/avatarArt.js';
import BriefScene from '../ui/BriefScene.jsx';
import WeatherFall from '../ui/WeatherFall.jsx';
import LeaveHomeScene from './leaveHome/LeaveHomeScene.jsx';
import BusStopScene from './busStop/BusStopScene.jsx';
import { warmBus } from './bus3d/BusStage.jsx';
import BusRideScene from './busRide/BusRideScene.jsx';
import MapView from './walk/MapView.jsx';
import WalkScene from './walk/WalkScene.jsx';
import { prepareTown, townGoal, warmTown } from './street3d/townStore.js';
import { blockedEdgeFor, isRelocated, stopMapOf, walkMapOf } from './walk/runMap.js';
import { CardScene, CardBScene, CardCScene, AlarmScene, BagScene } from './home/E1Scenes.jsx';
import { MorningScene, WeatherAppScene, EntryItemsScene } from './home/E2Scenes.jsx';
import { WindowWeather } from './home/RoomKit.jsx';
import { ContactScene } from './home/ContactScene.jsx';
import { ClockInScene, WorkScene, ClockOutScene } from './work/WorkplaceScenes.jsx';
import OwHomeSide from './openWorld/OwHomeSide.jsx';

export { scoreRun } from '../engine/scoring.js'; // 장면이 끝나면 App이 채점할 때 씀

// 연습·출근 장면 하나를 그림 (어느 장면인지와 그 판의 자료는 App이 정함). 장면이 끝나면 onFinish(요약)
// 개발 확인용: 주소 뒤에 ?signal=self 를 붙이면 신호 스스로 지키기 모드로 걷기 (배포 빌드에서는 무시)
const DEV_SIGNAL = import.meta.env.DEV ? new URLSearchParams(location.search).get('signal') : null;

const byId = (list, id) => list.find((x) => x.id === id);
/** 회사 준비물 = 늘 챙길 것(requiredItems) + 이 회사만 필요한 것(extraItems: 이름표·앞치마·작업 장갑) — 집 준비 엔진은 requiredItems만 보므로 합쳐서 넘김 */
const withItems = (c) => (c ? { ...c, requiredItems: [...new Set([...(c.requiredItems ?? []), ...(c.extraItems ?? [])])] } : c);

export default function PlayScene({
  screen, run, practice, student, step, stage, relocation, guided, frozen, paused, hold, sky,
  clock, boardClock, restore, hintSignal, onClock, onSceneState, onCoachEvent, onProgress, onFinish, say,
  brief, briefCtx, briefReveal, onStart,
}) {
  const index = practice?.index ?? 0;
  const { level, avatar, routine } = student;
  const company = byId(world.companies, run.companyId);
  const person = byId(world.people, company?.contactPersonId);
  const weather = byId(world.weather, run.weatherId);
  const summaries = practice?.summaries ?? [];
  const lastOf = (scene) => [...summaries].reverse().find((x) => x.scene === scene)?.summary ?? null;
  const thisRound = (scene, ok = () => true) => summaries.find((x) => x.scene === scene && ok(x.summary) && (x.round ?? 1) === (step?.round ?? 1))?.summary ?? null;
  const stopSeen = thisRound('busStop'); // 이번 판 정류장에서 겪은 일
  // 정류장 장면용 run: 사건(지연·만원·잔액 부족·갑자기 비)을 버스 큐에 반영 + 이번 판에 챙긴 물건(우산 여부) — M8
  const stopRun = useMemo(() => applyIncidents(world, { ...run, packedItemIds: thisRound('entryItems')?.grabbedItems ?? [] }), [run, practice?.summaries, step?.round]); // eslint-disable-line react-hooks/exhaustive-deps
  const map = useMemo(() => walkMapOf(world, { company, step, relocation }), [company, step, relocation?.toStopId]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => { // 걷는 판이면 3D 거리를, 정류장이 있는 판이면 3D 버스를 미리 받아 둠
    if (practice?.scenes?.some((x) => x.scene === 'walk')) warmTown();
    if (practice?.scenes?.some((x) => x.scene === 'busStop')) warmBus([...new Set((run.busQueue ?? []).map((b) => b.busType))]);
  }, [run]); // eslint-disable-line react-hooks/exhaustive-deps

  // 걷기 안내 그림을 보는 동안(처음 배우기는 현관에 있는 동안) 3D 거리를 미리 세워 둠 (시작하면 바로 거리)
  const next3d = screen === 'brief' ? brief.p.scenes[brief.p.index] : screen === 'leaveHome' ? practice?.scenes?.[index + 1] : null;
  /** 걷는 장면의 동네 { map, goal } */
  const townOf = (walk) => {
    const m = walkMapOf(world, { company, step: walk, relocation }); const moved = relocation && isRelocated(m);
    return { map: m, goal: townGoal({ map: m, toCompany: walk.params?.from === 'alight', stopId: walk.params?.chooseSide ? null : moved ? relocation.fromStopId : company?.boardStopId, blockedEdgeId: blockedEdgeFor(world, run.incidents, m) }) };
  };
  /** 정류장까지 걸어왔으면 그 동네 (정류장 장면이 이어서 씀) */
  const walkedTo = (at) => { const w = (practice?.scenes ?? []).slice(0, at).reverse().find((x) => x.scene === 'walk'); return w && w.params?.from !== 'alight' ? townOf(w) : null; };
  useEffect(() => {
    if (!['walk', 'busStop'].includes(next3d?.scene)) return undefined;
    let place = null;
    if (next3d.scene === 'walk') place = townOf(next3d);
    else { const from = walkedTo(index); const co = tripCompany(world, run); const id = relocation?.toStopId ?? co?.boardStopId; const m = stopMapOf(world, id, from?.map); place = m && { map: m, goal: from && m === from.map ? from.goal : townGoal({ map: m, stopId: id }) }; }
    if (!place) return undefined;
    const t = setTimeout(() => prepareTown({ ...place, stops: world.stops, sky, calm: student.sensory.reduceMotion || matchMedia('(prefers-reduced-motion: reduce)').matches }), screen === 'brief' ? 350 : 1600);
    return () => clearTimeout(t);
  }, [next3d, screen]); // eslint-disable-line react-hooks/exhaustive-deps

  if (screen === 'brief') {
    const { p, r } = brief;
    const next = p.scenes[p.index];
    const b = { ...briefOf(next, briefCtx) };
    if (next.scene === 'busStop') b.bg = stopPicture(relocation?.toStopId ?? tripCompany(world, r)?.boardStopId); // 곧 설 그 정류장
    // 걷기: 화면 가득한 그림 = 곧 걸을 실제 지도 (나 = 내 얼굴, 갈 곳 = 주황 점선). 길 건너편 고르기는 정답 정류장을 미리 보여 주지 않음
    let picture = null;
    if (b.mapPreview && next.scene === 'walk') {
      const toCo = next.params?.from === 'alight';
      const me = byId(map.nodes, toCo ? map.places.start : map.places.home);
      const goalId = toCo ? map.places.company
        : relocation && isRelocated(map) ? (map.nodes.find((n) => n.notice)?.id ?? null) // 정류장 임시 이동: 걷기도 늘 가던 정류장(안내문)부터
          : map.places.stops[byId(world.companies, r.companyId)?.boardStopId];
      picture = (
        <div className="brief__map" aria-label="걸어갈 지도">
          <MapView map={map} stops={world.stops} character={me} characterImg={avatarUrl(avatar, 'portrait')}
            targetNodeId={next.params?.chooseSide ? null : goalId} view={briefMapView(me, byId(map.nodes, goalId) ?? me)} />
          <WeatherFall id={sky} />
        </div>
      );
    }
    return (
      <BriefScene
        key={`brief-${p.index}`} map={picture} over={/\/room-(morning|wake)/.test(b.bg ?? '') ? <WindowWeather id={sky} art={/room-\w+/.exec(b.bg)[0]} /> : null} sky={sky} brief={b} avatar={avatar} say={(text) => say(text, { force: true })} onStart={onStart} reveal={briefReveal}
        steps={(missionsOf(next, briefCtx) ?? []).map((m) => ({ ...m, pic: ownPic(m.pic, r.companyId, p.ow?.quest?.trainingCompanyId ?? r.companyId) }))}
      />
    );
  }

  // 방·일터에서 고르는 장면들이 함께 받는 것
  const key = `scene-${screen}-${index}`;
  const seat = (name) => ({ level, seed: `${run.seed}:${name}`, hintSignal, onSceneState, onFinish });

  switch (screen) {
    case 'leaveHome': return <LeaveHomeScene key={key} level={level} clock={clock ?? run.plan.leaveHome} paused={paused} onCoachEvent={onCoachEvent} onFinish={onFinish} />;

    case 'busStop': return (
      <BusStopScene
        key={key} world={world} run={stopRun} guided={guided} level={level} avatar={avatar}
        boardStopId={relocation?.toStopId ?? null} near={walkedTo(index)}
        overslept={Boolean(run.incidents?.includes('oversleep') && run.lateStartMin > 0 && !practice?.scenes?.some((x) => x.scene === 'walk' && x.params?.from !== 'alight'))} /* 걷기부터 하는 판은 걷기에서 이미 알려 줌 */
        timing={guided ? 'unlimited' : student.timing} paused={paused} hold={hold} hintSignal={hintSignal} initialState={restore}
        onCoachEvent={onCoachEvent} onClock={onClock} onProgress={onProgress} onFinish={onFinish}
      />
    );

    // 처음 배우기: 버스는 저절로 달리고, 내릴 곳에서는 벨을 누를 때까지 기다려 줌(hold). 해봇이 말하는 동안에는 멈춤
    case 'busRide': {
      if (boardClock === null) return null;
      const seated = thisRound('contact', (s) => s?.place); // 버스에서 연락할 때 고른 자리
      return (
        <BusRideScene
          key={key} world={world} run={run} guided={guided} level={level} avatar={avatar} sky={sky}
          boardStopId={relocation?.toStopId ?? null} boardClock={boardClock} startPlace={seated?.place ?? null} startUnsafe={seated?.unsafe ?? 0}
          timing={guided ? 'normal' : student.timing} paused={paused} hold={hold} hintSignal={hintSignal} initialState={restore}
          onCoachEvent={onCoachEvent} onClock={onClock} onProgress={onProgress} onFinish={onFinish}
        />
      );
    }

    case 'walk': {
      const toCompany = step?.params?.from === 'alight';
      const moved = relocation && isRelocated(map);
      const note = toCompany ? null
        : run.alarmShift > 0 ? `알람이 늦어서 ${run.alarmShift}분 늦게 나왔어요.`
          : run.alarmShift < 0 ? `알람이 일러서 ${-run.alarmShift}분 일찍 나왔어요.`
            : run.lateStartMin > 0 ? `늦잠을 자서 ${run.lateStartMin}분 늦게 나왔어요.` : null;
      return (
        <WalkScene
          key={key} map={map} stops={world.stops} support={supportLevels[level]} avatar={avatar} characterImg={avatarUrl(avatar, 'portrait')} sky={sky}
          companyGoal={toCompany ? { id: company.id, name: company.name, job: company.job } : null}
          targetStopId={moved ? relocation.toStopId : company.boardStopId} usualStopId={moved ? relocation.fromStopId : null}
          chooseSide={Boolean(step?.params?.chooseSide)} quietStart={guided} startNote={note} startClock={sceneClock(practice, run) ?? run.plan.leaveHome}
          signalMode={DEV_SIGNAL ?? signalModeFor(stage?.street?.level)} traffic={Boolean(step?.params?.vehicles)} blockedEdgeId={blockedEdgeFor(world, run.incidents, map)}
          seed={`${run.seed}:walk${index}`} paused={paused} hintSignal={hintSignal}
          onCoachEvent={onCoachEvent} onClock={onClock} onFinish={onFinish}
        />
      );
    }

    case 'homeSide': return run.trip ? <OwHomeSide key={key} world={world} run={run} level={level} say={say} hintSignal={hintSignal} onFinish={onFinish} /> : null;

    // E1 전날 준비 (M7)
    case 'card': {
      const Card = { B: CardBScene, C: CardCScene }[step?.params?.timePlan] ?? CardScene;
      return <Card key={key} {...seat('card')} plan={run.plan} routine={routine} company={company} />;
    }
    case 'alarm': return <AlarmScene key={key} {...seat('alarm')} plan={run.plan} correctWake={lastOf('card')?.correctWake ?? run.plan.wakeUp} owQuest={practice?.ow?.quest ?? null} />;
    case 'bag': return <BagScene key={key} {...seat('bag')} items={world.items} company={withItems(company)} weather={weather} />;

    // E2 아침 준비 (M7)
    case 'morning': return <MorningScene key={key} {...seat('morning')} plan={run.plan} routine={routine} company={company} weather={weather} overslept={run.incidents?.includes('oversleep')} />;
    case 'weatherApp': return <WeatherAppScene key={key} {...seat('weather')} weather={weather} items={world.items} />;
    case 'entryItems': return <EntryItemsScene key={key} {...seat('entry')} company={withItems(company)} weather={weather} items={world.items} bagItems={lastOf('bag')?.packedItems ?? null} /* 앞에서 챙긴 가방을 이어서 (학생 검토 2026-12-09) */ />;

    // E8 회사에 연락하기 (M8)
    case 'contact': {
      const morning = thisRound('morning'); // 이번 판 아침 준비 (서둘러서 안 늦었는지)
      return (
        <ContactScene key={key} {...seat('contact')} stop={stopSeen} sky={sky} boardStop={byId(world.stops, relocation?.toStopId ?? company?.boardStopId)} company={company} person={person}
          incidents={run.incidents} walkLateMin={run.walkLateMin ?? 0} paused={paused}
          clockLate={stopSeen ? lateAtWork(world, run, stopSeen.clock, relocation?.toStopId) : morning ? morning.leavingLateMin ?? 0 : null} />
      );
    }

    // E7 출근해서 일하기 (M8)
    case 'clockIn': {
      const spare = world.items.filter((x) => x.distractor).slice(index % 3, (index % 3) + 2); // 필요 없는 물건도 두 개
      return <ClockInScene key={key} {...seat('clockIn')} company={withItems(company)} person={person} items={world.items} missingItem={!!step?.params?.missingItem} packedItemIds={[...new Set([...withItems(company).requiredItems, ...spare.map((x) => x.id)])]} />;
    }
    case 'work': return <WorkScene key={key} {...seat('work')} company={(step?.params?.training && byId(world.companies, practice?.ow?.quest?.trainingCompanyId)) || company} rounds={step?.params?.rounds} paused={frozen} />;
    case 'clockOut': return <ClockOutScene key={key} {...seat('clockOut')} company={company} person={person} errorless={Boolean(step?.params?.errorless)} />;
    default: return null;
  }
}
