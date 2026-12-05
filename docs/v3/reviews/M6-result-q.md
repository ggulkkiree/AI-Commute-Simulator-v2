# M6(1차 MVP) 결과 검토 요청

배경: 특수교육대상 전공과(성인) 학생용 출근 시뮬레이터 v3, 태블릿 터치, 한 판 약 5분, 가/나/다(가=독립, 나=부분 지원, 다=집중 지원). M6 계획 검토(이전 회차) 반영 사항: 오리엔테이션 중 버스·신호 멈춤과 이벤트 동기화, 버스 순서 고정, 끌기 단계 구멍, 화면 영역 분리, 자동/실제 시간 구분, E3 Lv.2 수준별 단서, 시작·끝 컷, E5 탑승 컷에 내릴 곳.

## 만든 것
1. 걷기 화면 영역 분리: [상단 바] / [지도 | 옆 패널(가야 할 곳·큰 신호등·조작 바꾸기)] / [하단 자막] — 겹침 0 확인.
2. 오리엔테이션 스포트라이트 코치: 대본(Antigravity가 쓴 src/data/orientationCoach.js — 걷기 6·정류장 7·버스 안 6단계, 수준별 문구) + 진행 엔진(아래 coach.js). 장면이 코치 이벤트를 알리고 data-spot 대상을 가짐. 오리엔테이션: 버스 순서 고정(다른 번호 1대 → 200번), 신호 자동 멈춤, 되묻기 끔, 정류장 '제한 없음'·버스 안 '느리게', 설명 단계(누름으로 넘김)에서만 장면 멈춤, 행동 단계(타기·하차벨·카드)는 장면 이벤트로 넘김. 완주 확인.
   발견·수정한 버그: 스포트라이트 key와 장면 key 충돌로 정류장이 계속 새로 만들어짐 / 버튼을 가리키는 '누름 확인' 단계에서 투명 막이 실제 버튼을 가림 / 버스 안 '제한 없음'이면 다음 정류장 버튼을 코치 막이 가려 진행 불가 / 하차 단계 대상이 문 열림 전에 없어서 화면 전체가 막힘.
3. E3 Lv.2 길 건너편 고르기: 목적지 동그라미·발자국 숨김, 다=맞는 정류장 카드와 목적지 카드 같은 주황 테두리, 나=방면 글자 크게, 가=기본.
4. 버스 안 단독 판 탑승 컷(내릴 곳), 정류장 단독 판.
5. 통합 Lv.1: 시작에 '나의 출근 카드' 창 → 걷기 → 정류장 → 버스 안 → 결과. 자동 실측 2분 12초(통합), 환경 판은 너무 짧아(걷기 17초·정류장 6초) 라운드 반복 추가(걷기·정류장 3번, 버스 안 2번, 라운드마다 새 시드) → 정류장 32초.

## 질문
1. 오리엔테이션 코치 흐름에서 전공과 학생이 막히거나 헷갈릴 곳 (아래 코드·대본 기준)
2. 라운드 반복 방식의 문제(지루함, 채점 최저점 방식과의 충돌, 라운드 사이 안내)
3. E3 Lv.2 단서 방식(다 수준 색 짝짓기가 정답을 너무 쉽게 알려 주는지)
4. 1차 MVP로 교실에서 처음 써 보기 전에 꼭 고칠 것 3가지
'반드시 고칠 것 / 고치면 좋은 것 / 그대로 둘 것'으로.

## src/engine/coach.js
```js
// 오리엔테이션 코치 진행 (M6) — 순수 함수
// 대본(data/orientationCoach.js)의 장면별 단계를 장면 이벤트·학생 누름에 맞춰 넘긴다.
// - when이 있는 단계는 그 이벤트가 오기 전까지 숨어서 기다림 (지도·버스는 계속 조작 가능)
// - 갈래: 기다리는 동안 뒤쪽 단계의 when 이벤트가 먼저 오면 그 단계로 건너뜀 (오답 버스/정답 버스)
// - advance: { tap } = 밝힌 곳(또는 화면)을 누르면 다음, { event } = 그 이벤트가 오면 다음
// - 'walk:dragStart'는 누르며 걷기(walk:tapNode)로도 통과 (손 협응이 어려운 학생 — M6 검토)
const ALIASES = { 'walk:dragStart': ['walk:dragStart', 'walk:tapNode', 'walk:moveStart'] };
const matches = (want, got) => want === got || (ALIASES[want] ?? []).includes(got);

export function initCoach(steps) {
  return { steps, index: 0, seen: [], done: steps.length === 0 };
}

/** 지금 보여 줄 단계 (기다리는 중이면 null) */
export function currentStep(c) {
  if (c.done) return null;
  const s = c.steps[c.index];
  if (s.when && !c.seen.includes(s.when)) return null;
  return s;
}

/** 지금 학생 입력을 기다리며 장면을 멈춰야 하나 (block 단계가 떠 있을 때 — 버스가 떠나거나 신호가 바뀌지 않게) */
// 누름으로 넘기는 설명 단계만 멈춤. 행동을 기다리는 단계(하차벨·타요 등)는 멈추면 그 행동을 못 하므로 멈추지 않음 — 대신 오리엔테이션은 타이밍 '제한 없음'
export const coachHolds = (c) => { const s = currentStep(c); return Boolean(s?.block && s.advance?.tap); };

function next(c, index) {
  return index >= c.steps.length ? { ...c, index, done: true } : { ...c, index };
}

export function coachEvent(c, ev) {
  if (c.done) return c;
  const seen = c.seen.includes(ev) ? c.seen : [...c.seen, ev];
  const s = c.steps[c.index];
  let out = { ...c, seen };
  const active = !s.when || seen.includes(s.when);
  if (active && s.advance?.event && matches(s.advance.event, ev)) return next(out, c.index + 1);
  // 기다리는 중(when 미충족)이거나 누름을 기다리는 중에 뒤쪽 갈래의 when 이벤트가 오면 그쪽으로
  if (!active || s.advance?.tap) {
    const k = c.steps.findIndex((x, i) => i > c.index && x.when === ev);
    if (k > 0 && (!active || c.steps.slice(c.index + 1, k).every((x) => x.when))) out = next(out, k);
  }
  return out;
}

export function coachTap(c) {
  const s = currentStep(c);
  if (!s || !s.advance?.tap) return c;
  return next(c, c.index + 1);
}

/** 지원 수준별 문구 */
export const stepMessage = (s, level) => (s ? s.levels?.[level] ?? s.message : null);

```

## src/data/orientationCoach.js
```js
/**
 * 오리엔테이션 코치 대본 데이터 (`src/data/orientationCoach.js`)
 *
 * 구조:
 *   coach = { walk: Step[], busStop: Step[], busRide: Step[] }
 *
 * 각 단계(Step) 필드:
 * - id: 단계 고유 식별자
 * - target: 스포트라이트로 밝힐 CSS 선택자. `null`이면 화면을 어둡게 하지 않고 말풍선만 표시
 * - message: 기본 안내 문구 (성인 해요체, 20자 안팎, TTS 낭독 겸용)
 * - advance: 다음 단계로 넘어가는 조건
 *     - `{ tap: true }`: 화면(또는 `block: true`일 때 밝힌 대상)을 누르면 진행
 *     - `{ event: '장면:이벤트' }`: 해당 장면 이벤트가 발생하면 진행
 * - block: `true`면 `target` 외 터치 차단(오터치 시 무반응 + 2초 뒤 부드럽게 재안내), `false`면 말풍선만 띄우고 조작 허용
 * - when (선택): 이 단계를 표시하기 위해 기다리는 장면 이벤트.
 *     정류장 갈래(`busStop:wrongBusDwelling` / `busStop:targetBusDwelling`)처럼
 *     조건에 맞는 이벤트가 발생한 단계만 실행하고, 맞지 않는 갈래는 건너뜀
 * - levels (선택): 지원 수준별 덮어쓰기 문구 (`{ na: '...', da: '...' }`, 생략 시 `message` 사용)
 */

export const coach = {
  walk: [
    {
      id: 'walk-1',
      target: '[data-spot="walk-target"]',
      message: '여기가 가야 할 정류장이에요.',
      advance: { tap: true },
      block: true,
      levels: {
        na: '표시된 정류장까지 걸어가요.',
        da: '저기 정류장으로 가요.',
      },
    },
    {
      id: 'walk-2',
      target: '[data-spot="walk-goal"]',
      message: '어디로 갈지 여기서 확인해요.',
      advance: { tap: true },
      block: true,
      levels: {
        na: '목적지를 여기서 다시 봐요.',
        da: '갈 곳을 여기서 봐요.',
      },
    },
    {
      id: 'walk-3',
      target: '[data-spot="hud-repeat"]',
      message: '다시 들으려면 여기를 눌러요.',
      advance: { tap: true },
      block: true,
      levels: {
        na: '설명을 다시 들을 수 있어요.',
        da: '누르면 다시 들려줘요.',
      },
    },
    {
      id: 'walk-4',
      target: '[data-spot="walk-me"]',
      message: '나를 손가락으로 끌어 걸어요.',
      advance: { event: 'walk:dragStart' },
      block: false,
      levels: {
        na: '나를 길 따라 끌어 보세요.',
        da: '나를 꾹 눌러서 끌어요.',
      },
    },
    {
      id: 'walk-5',
      when: 'walk:nearCrossing',
      target: '[data-spot="walk-signal"]',
      message: '초록불이 되면 길을 건너요.',
      advance: { event: 'walk:crossed' },
      block: false,
      levels: {
        na: '초록불로 바뀌면 건너가요.',
        da: '초록불일 때 건너요.',
      },
    },
    {
      id: 'walk-6',
      when: 'walk:nearStop',
      target: '[data-spot="walk-target"]',
      message: '정류장까지 마저 걸어가요.',
      advance: { event: 'walk:arrived' },
      block: false,
      levels: {
        na: '앞에 있는 정류장으로 가요.',
        da: '정류장으로 들어가요.',
      },
    },
  ],

  busStop: [
    {
      id: 'stop-1',
      when: 'busStop:sign',
      target: '[data-spot="stop-sign"]',
      message: '정류장 이름과 방향을 확인해요.',
      advance: { tap: true },
      block: true,
      levels: {
        na: '맞는 정류장인지 확인해요.',
        da: '정류장 표지판을 봐요.',
      },
    },
    {
      id: 'stop-2',
      target: '[data-spot="stop-bit"]',
      message: '전광판에서 200번을 확인해요.',
      advance: { tap: true },
      block: true,
      levels: {
        na: '200번 버스가 언제 오는지 봐요.',
        da: '화면에서 200번을 찾아요.',
      },
    },
    {
      id: 'stop-3',
      when: 'busStop:approaching',
      target: '[data-spot="bus-led"]',
      message: '오는 버스 앞 번호를 확인해요.',
      advance: { event: 'busStop:dwelling' },
      block: false,
      levels: {
        na: '버스 앞 숫자가 200번인지 봐요.',
        da: '버스 앞 숫자를 봐요.',
      },
    },
    {
      id: 'stop-4',
      when: 'busStop:wrongBusDwelling',
      target: '[data-spot="btn-pass"]',
      message: '200번이 아니에요. 보내기를 눌러요.',
      advance: { event: 'busStop:approaching' }, // 실제 버튼을 눌러야 다음 버스가 옴 (Claude 수정: tap이면 막이 버튼을 가림)
      block: true,
      levels: {
        na: '다른 버스예요. 보내기를 눌러요.',
        da: '아니에요. 보내기를 눌러요.',
      },
    },
    {
      id: 'stop-5',
      when: 'busStop:targetBusDwelling',
      target: '[data-spot="btn-board"]',
      message: '200번이에요. 타기를 눌러요.',
      advance: { event: 'busStop:boarding' }, // 타요를 눌러 카드 찍기로 넘어가면
      block: true,
      levels: {
        na: '맞는 버스예요. 타기를 눌러요.',
        da: '200번이에요. 여기를 눌러요.',
      },
    },
    {
      id: 'stop-6',
      target: '[data-spot="card"]',
      message: '교통카드를 눌러 요금을 찍어요.',
      advance: { event: 'busStop:cardTap' },
      block: true,
      levels: {
        na: '교통카드를 눌러 찍어요.',
        da: '카드를 눌러요.',
      },
    },
    {
      id: 'stop-7',
      target: null,
      message: '카드를 찍었어요. 버스에 타요.',
      advance: { event: 'busStop:boarded' },
      block: false,
      levels: {
        na: '잘 찍었어요. 이제 버스에 타요.',
        da: '찍었어요. 버스에 타요.',
      },
    },
  ],

  busRide: [
    {
      id: 'ride-1',
      when: 'busRide:riding',
      target: '[data-spot="ride-led"]',
      message: '전광판에서 내릴 정류장을 봐요.',
      advance: { tap: true },
      block: true,
      levels: {
        na: '화면에 나오는 정류장을 봐요.',
        da: '위쪽 화면을 잘 봐요.',
      },
    },
    {
      id: 'ride-2',
      when: 'busRide:nextIsTarget',
      target: '[data-spot="ride-led"]',
      message: '다음이 내릴 곳이에요. 아직 기다려요.',
      advance: { event: 'busRide:thisIsTarget' },
      block: true,
      levels: {
        na: '아직이에요. 조금 더 기다려요.',
        da: '아직이에요. 기다려요.',
      },
    },
    {
      id: 'ride-3',
      target: '[data-spot="bell"]',
      message: '이번에 내려요. 하차벨을 눌러요.',
      advance: { event: 'busRide:bellPressed' },
      block: true,
      levels: {
        na: '내릴 곳이에요. 벨을 눌러요.',
        da: '지금 벨을 눌러요.',
      },
    },
    {
      id: 'ride-4',
      target: null,
      message: '버스가 멈출 때까지 기다려요.',
      advance: { event: 'busRide:stopped' },
      block: false,
      levels: {
        na: '완전히 멈출 때까지 기다려요.',
        da: '멈출 때까지 기다려요.',
      },
    },
    {
      id: 'ride-5',
      target: '[data-spot="door-card"]',
      message: '멈췄어요. 뒷문 카드를 찍어요.',
      advance: { event: 'busRide:cardTap' },
      block: true,
      levels: {
        na: '버스가 멈췄어요. 카드를 찍어요.',
        da: '멈췄어요. 카드를 눌러요.',
      },
    },
    {
      id: 'ride-6',
      target: null,
      message: '안전하게 내렸어요. 수고했어요.',
      advance: { event: 'busRide:alighted' },
      block: false,
      levels: {
        na: '잘 내렸어요. 연습을 마쳐요.',
        da: '다 끝났어요. 수고했어요.',
      },
    },
  ],
};

```

## src/App.jsx (코치·실행기 일부)
```js
  // ── 오리엔테이션 코치 ──
  const guided = Boolean(practice && world.stages.find((x) => x.id === practice.stageId)?.guided);
  const coachStep = coach ? currentStep(coach) : null;
  const coachHold = Boolean(guided && coach && coachHolds(coach));
  const onCoachEvent = (ev) => setCoach((c) => (c ? coachEvent(c, ev) : c));
  const coachMsg = coachStep ? stepMessage(coachStep, active?.level) : null;
  useEffect(() => { if (coachMsg) speech.say(coachMsg, { force: true }); }, [coachStep?.id]); // eslint-disable-line react-hooks/exhaustive-deps

  // ── 연습 실행기 ──
  const stageOfRun = run ? world.stages.find((s) => s.id === run.stageId) : null;
  const sceneStep = practice ? practice.scenes[practice.index] : null;
  function enterScene(p, r0) {
    const step = p.scenes[p.index];
    if (!step) { setCoach(null); finishPractice(p); return; }
    // 새 라운드: 새 시드로 판을 다시 만듦 (출근 시간·버스 순서가 바뀜 — 외우기 방지)
    let r = r0;
    const prev = p.scenes[p.index - 1];
    if (prev && step.round !== prev.round) {
      r = buildRun(world, { stageId: p.stageId, student: active, seed: `${p.seed}:r${step.round}`, companyId: p.companyId });
      setRun(r);
      speech.say(`한 번 더 해요. ${step.round}번째예요.`, { force: true });
    }
    const st = world.stages.find((x) => x.id === p.stageId);
    setCoach(st?.guided ? initCoach(coachScript[step.scene] ?? []) : null);
    setRestore(null);
    if (step.scene === 'walk') setGameClock(r.plan.leaveHome);
    if (step.scene === 'busStop') setGameClock(r.plan.atStop);
    if (step.scene === 'busRide') {
      const prevStop = [...p.summaries].reverse().find((x) => x.scene === 'busStop' && x.round === step.round);
      setBoardClock(prevStop?.summary?.clock ?? r.plan.busArrival);
    }
    // 버스 안 연습만 할 때(정류장 장면 없음): 탑승 컷에 '내릴 곳'을 먼저 보여 줌 (M6 검토 — 작업기억 부담 줄이기)
    if (step.scene === 'busRide' && !p.summaries.some((x) => x.scene === 'busStop' && x.round === step.round)) { go('boardCut'); return; }
    go(step.scene);
  }
  function startPractice(assignment, companyId) {
    const seed = homeSeed;
    const resolved = resolvePractice(world, companyId ? { ...assignment, companyId } : assignment, seed);
    const r = buildRun(world, { stageId: resolved.stage.id, student: active, seed, companyId: resolved.companyId });
    const seq = runnableSequence(resolved.stage, IMPLEMENTED_SCENES);
    const p = {
      stageId: resolved.stage.id, targetId: resolved.stage.targetId, level: resolved.stage.level, companyId: resolved.companyId, seed,
      assignedCompanyId: (companyId ?? assignment.companyId) || 'random',
      cbm: Boolean(assignment.cbm), index: 0, summaries: [], rounds: resolved.stage.rounds ?? 1,
      // 라운드만큼 장면을 이어 붙임 (환경 판이 너무 짧지 않게 — M6 실측)
      scenes: Array.from({ length: resolved.stage.rounds ?? 1 }, (_, k) => seq.executed.filter((x) => x.scene !== 'result').map((x) => ({ ...x, round: k + 1 }))).flat(),
      skipped: seq.skipped, isFullSequence: seq.isFullSequence, startedAt: Date.now(),
    };
    setRun(r); setPractice(p); setHomeSeed(newSeed());
    enterScene(p, r);
    if (resolved.stage.guided) speech.say('실패 없는 연습이에요. 밝게 보이는 곳을 따라 해 봐요.', { force: true });
    // 통합 단계에서 출근 카드 장면(M7 전)을 건너뛰면: 시작할 때 '나의 출근 카드'를 한 번 보여 주고 확인하면 출발 (M6 검토)
    else if (resolved.stage.targetId === 'INT' && seq.skipped.includes('card')) { setCardOpen(true); speech.say('오늘의 출근 카드를 확인해요.', { force: true }); }
  }

```
