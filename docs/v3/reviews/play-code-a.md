# 코드 검사 1 — 답과 반영

> 물은 곳: 안티그래비티 gemini-4-neon-xhigh (읽기 전용) · 2026-12-24 새벽 · 아래 원문은 그대로 두고, 우리가 어떻게 했는지만 위에 적음

- **12가지 가운데 11가지 고침.** 3번은 확인해 보니 이미 막혀 있어 고칠 것이 없었음
- 가장 컸던 것: 걷다가 잠시 쉬면 길 가운데서 못 움직이던 것 → 가던 곳을 기억했다가 이어서 걸음

---

﻿첨부된 코드 기준으로 실제로 발생할 수 있는 문제 12건을 확실하고 영향이 큰 순서대로 정리했습니다. (`src/App.jsx` 하단이 잘려 있고 `busStop.js` 등이 미첨부된 부분은 **추측**으로 표시했습니다.)

---

### 1. [멈춤·막힘] 처음 배우기 걷기 도중 '잠시 쉬기 → 이어서'를 하면 길 한가운데서 영구 멈춤
- **파일·함수**: `src/scenes/walk/WalkScene.jsx` — `useEffect([paused])`, `nextNode`, `tapNodes`, `CamMap`의 `moving`
- **어떻게 하면 생기는지(순서)**:
  1. 처음 배우기(`quietStart = true`, 누르며 걷기)에서 다음 동그라미를 눌러 캐릭터가 두 교차점 사이를 걷기 시작함(`pos.node`가 없는 상태).
  2. 다음 교차점에 닿기 전에 **잠시 쉬기**(또는 **나의 출근 카드**·**선생님 설정**)를 열었다가 닫음(`paused: false → true → false`).
  3. `paused` 효과가 `tapRef.current = null`로 목적지를 지움.
  4. 이어서 할 때 `pos.node`가 없으므로 `nextNode`가 `null`이 되고 `tapNodes`가 `[]`가 됨.
- **학생에게 어떻게 보이는지**:
  - 캐릭터가 인도 한가운데서 제자리걸음(`moving = !pos.node && !done`)만 하고 누를 동그라미가 하나도 보이지 않음.
  - `quietStart`에서는 걷기 방식 전환 버튼(`walk-scene__mode`)도 숨겨져 있고 끌기 입력도 무시돼 아무 데나 눌러도 반응이 없음. 잠시 뒤 도움 사다리가 "다음 동그라미를 눌러요 / 여기를 눌러요"라고 안내하지만 누를 대상이 없어 영원히 못 넘어감.
- **고치는 방법(짧게)**:
  - `paused`일 때 `mode === 'tap'`이면 `tapRef.current`를 비우지 않거나(이어서 하면 원래 누른 노드까지 계속 걷게), `nextNode`를 `!pos.node`일 때도 `pos.to`로 계산해 동그라미가 사라지지 않게 함. `moving`도 실제 이동 중일 때만 `true`로 설정함.

---

### 2. [멈춤·막힘] `timing === 'unlimited'` 처음 배우기 버스 안에서 '다음 정류장으로 ▶'를 누르면 영구 막힘
- **파일·함수**: `src/scenes/busRide/BusRideScene.jsx` — `bus-ride__controls`의 `다음 정류장으로 ▶` 버튼, `pressBell`
- **어떻게 하면 생기는지(순서)**:
  1. 타이밍이 `unlimited`(제한 없음)인 학생이 처음 배우기(`guided = true`)로 `BusRideScene`에 들어감.
  2. 내릴 곳(`중앙시장`, `ride-3`, `hold: true`)에 도착했는데 `rolling && s.phase === 'riding' && timing === 'unlimited' && !s.bell` 조건 때문에 **`다음 정류장으로 ▶`** 버튼이 그대로 표시됨(게다가 `paused`일 때도 비활성화되지 않음).
  3. 학생이 하차벨 대신 **`다음 정류장으로 ▶`**를 누르면 `segmentDone` → `stopped`로 내릴 곳을 지나쳐 다음 구간으로 넘어감(`onTarget = false`).
- **학생에게 어떻게 보이는지**:
  - 코치는 `ride-3`(`busRide:bellPressed` 대기)에 멈춘 채 손이 빨간 벨을 가리키며 `"중앙시장이에요. 여기서 내려요! 빨간 벨을 눌러요."`라고 안내함.
  - 학생이 빨간 벨을 눌러도 `pressBell`의 `if (guided && !onTarget)`에 막혀 `"아직이에요. 중앙시장에서 눌러요."`만 반복되고, `hold: true` 때문에 버스는 계속 달리기만 함. 버튼을 더 눌러 강제 하차(`doorsOpen`)까지 가도 `ride-3`가 활성 상태라 `coach.js`가 뒤 단계(`ride-5`·`ride-6`)로 건너뛰지 못함.
- **고치는 방법(짧게)**:
  - `다음 정류장으로 ▶` 버튼은 `paused || hold`(또는 `guided && onTarget`)일 때 숨기거나 `disabled` 처리함.

---

### 3. [멈춤·막힘 / 기록] 정류장 처음 배우기 `stop-4`·`stop-5`에 `hold: true`가 빠져 버스가 떠나며 코치가 꼬임
- **파일·함수**: `src/data/orientationCoach.js` (`busStop`의 `stop-4`, `stop-5`), `src/scenes/busStop/BusStopScene.jsx` (`useSceneTimer`, `guaranteeAtLeast`, `choose`), `src/App.jsx` (`turnHold`)
- **어떻게 하면 생기는지(순서)**:
  1. `stop-1`·`ride-3`·`ride-4`와 달리 `stop-4`(다른 버스 보내기)·`stop-5`(내 버스 타기)에는 `hold: true`가 없음.
  2. 내 차례에 `turnHold`가 `false`가 되어 `BusStopScene`의 `dwell` 타이머가 그대로 흐름(`guided`일 때는 `guaranteeAtLeast(5000)` 연장도 꺼져 있음).
  3. 학생이 가만히 있어 3칸 도움 사다리(가 15초 / 나 18초 / 다 24초)를 기다리는 동안 `dwell` 타이머가 만료되면 `dispatch({ type: 'timeout' })`이 발생함(`timing !== 'unlimited'`일 때).
- **학생에게 어떻게 보이는지**:
  - **내 버스(`stop-5`)**: `"내 버스가 갔어요"` 결과 컷(`CutScene`)이 뜨는데 코치는 `stop-5`에 남아 있어 컷씬 위로 해봇이 튀어나와 `"내 버스는 200번이에요. 숫자가 같아요?"`라고 묻고, `"기다리기"` 후 다른 버스가 먼저 오면 `stop-5` 마지막 칸의 손이 **`'타요'`**를 가리킴(누르면 `choose`가 오답 처리해 카드만 흔들림).
  - **다른 버스(`stop-4`)**: `busStopReducer`가 `timeout` 시 `departing`으로 보내면 아무것도 안 눌렀는데 `busStop:passed`가 발생해 `'다른 버스 보내기'` 완료로 기록되고, `departing` 없이 바로 다음 버스로 보내면 `stop-4`가 활성 상태라 건너뛰지 못해 내 버스에서도 `'보내요'`를 가리킴(`busStop.js` 미첨부로 어느 분기인지는 **추측**).
- **고치는 방법(짧게)**:
  - `orientationCoach.js`의 `stop-4`, `stop-5`에 `hold: true`를 추가하고, `BusStopScene`에서도 `guided`일 때는 `TimerGauge`를 숨김.

---

### 4. [기록 오류 / 타이머 경쟁] 정답을 누른 뒤 이벤트 지연(0.45~2.85초) 사이에 도움 사다리가 올라가 '혼자'가 '도움'으로 기록됨
- **파일·함수**: `src/App.jsx` (`ladderWait` `useEffect`, `turnsRef`), `src/scenes/walk/WalkScene.jsx` (`pickCross`→`endCrossing`), `src/ui/CardTap.jsx` (`fly`→`succeed`), `src/scenes/leaveHome/LeaveHomeScene.jsx` (`pick`), `src/scenes/busRide/BusRideScene.jsx` (`going` `useEffect`, `pickWait`)
- **어떻게 하면 생기는지(순서)**:
  1. 아래 6개 단계는 정답 클릭 뒤 연출이 끝나야 `onCoachEvent`를 보내므로 그 사이 `pulse`가 갱신되지 않고 사다리 타이머가 계속 흐름:
     - `walk-6`(초록불에 건너기): `'건너요'` 클릭 → 350ms + `CROSS_WALK_MS`(2,500ms) = **2.85초** 뒤 `walk:crossed`
     - `stop-6`·`ride-6`(카드 찍기): 카드 탭 → `FLY_MS`(430ms) + 900ms = **1.33초** 뒤 `cardTap`
     - `home-1`(교통카드): **0.9초** 뒤 `home:card` / `ride-0`(자리): **0.8초** 뒤 `busRide:placed` / `ride-4`(앉아 있기): **0.45초** 뒤 `busRide:sat`
  2. 특히 `walk-6`은 가 2.2초 / 나 3.2초 / 다 5.2초만 고민하고 `'건너요'`를 눌러도 건너는 2.85초 사이에 `LADDER_WAIT`(5/6/8초)가 만료됨. 다른 5개 단계도 사다리 직전에 정답을 누르면 동일하게 겹침.
  3. `coachEscalate`가 `rung`을 먼저 올린 뒤 완료 이벤트가 도착해, 올라간 `rung` 기준으로 `helpOf`가 계산됨.
- **학생에게 어떻게 보이는지**:
  - 이미 횡단보도를 건너는 중인데 `"무슨 색이에요?"`, 이미 `"승차 완료"`가 떴는데 `"카드를 눌러요."`, 이미 교통카드를 집었는데 해봇이 튀어나와 `"버스에서 삑! 하고 찍는 거예요."`라고 말함.
  - 혼자 해냈는데도 `turns`에는 `'alone'` 대신 `'cued'`·`'told'`·`'shown'`으로 기록되고, `told`·`shown`으로 올라간 경우 큰 칭찬(`strong`)도 빠짐.
- **고치는 방법(짧게)**:
  - 학생이 정답을 누른 **즉시** 완료 이벤트(또는 사다리 타이머만 멈추는 잠금 이벤트)를 보내 `rung`을 입력 시점에 확정함.

---

### 5. [타이머·이벤트 경쟁 / 기록 누락] `LeaveHomeScene`에서 교통카드 선택 후 0.42~0.9초 사이 문을 누르면 열린 문에 `home-2`가 뜨고 기록이 빠짐
- **파일·함수**: `src/scenes/leaveHome/LeaveHomeScene.jsx` (`pick`, `door`, `useEffect([open, paused])`), `src/engine/coach.js` (`coachEvent`)
- **어떻게 하면 생기는지(순서)**:
  1. `home-1`에서 교통카드를 누르면 `pick('card')`가 420ms에 `setCard(true)`, 900ms에 `emit('home:card')`를 예약함.
  2. 420ms에 챙긴 카드가 뜨자마자(420~900ms 사이, 또는 두 손가락으로 카드 직후 문 터치) 학생이 현관문을 누름.
  3. `door()`가 `setOpen(true)`와 **`emit('home:door')`를 `home:card`보다 먼저** 실행함.
  4. 900ms에 `home:card`가 도착해 `home-2`로 넘어가지만 `coachEvent`는 `seen`이 아니라 방금 들어온 이벤트만 `advance.event`와 비교하므로 `home-2`가 완료되지 않음.
- **학생에게 어떻게 보이는지**:
  - 문이 이미 열리고 `"다녀오겠습니다!"`가 나오는데 해봇이 튀어나와 말을 끊고 `"이제 나가요. 문을 열어요!"`라며 이미 열려 비활성(`disabled={open}`)된 문 손잡이를 시범으로 누름.
  - 해봇이 나간 뒤 `OUT_MS`가 돌아 다음 장면으로 넘어가면서 **`'문 열고 나가기'`(`home-2`)가 `turns`에서 누락**됨.
- **고치는 방법(짧게)**:
  - `setCard(true)`와 `emit('home:card')`의 시점을 일치시키거나, `home:card` 전까지 문 클릭을 막음.

---

### 6. [타이머·이벤트 경쟁] `BusStopScene`·`CardTap`·`WalkScene`·`BusRideScene`의 미정리/`paused` 미반영 타이머와 드래그 중 `disabled` 고정
- **파일·함수**: `src/scenes/busStop/BusStopScene.jsx` (`s.phase === 'boarded'`·`departing` `useEffect`), `src/ui/CardTap.jsx` (`later`, `move`, `up`), `src/scenes/walk/WalkScene.jsx` (`done` `useEffect`, `pickCross`), `src/scenes/busRide/BusRideScene.jsx` (`going` `useEffect`, `pickWait`)
- **어떻게 하면 생기는지(순서)**:
  1. **언마운트 정리 누락**: `BusStopScene`의 `boarded` 900ms `setTimeout(() => onFinish?.(...), 900)`에 `clearTimeout`이 없음(`WalkScene.pickCross` 350/450ms, `BusRideScene.pickWait` 450ms도 미정리). 카드를 찍은 뒤 0.9초 안에 쉬기 → 홈 이동을 하면 언마운트 뒤 `onFinish`가 실행돼 `sceneDone`이 잘못 호출됨.
  2. **`paused` 무시**: `CardTap`(430ms+900ms), `BusStopScene`의 `boarded`(900ms)·`departing`(900ms), `WalkScene`의 `done`(1200ms), `BusRideScene`의 `going`(800ms)이 `paused`를 확인하지 않아, 직후 **잠시 쉬기**를 눌러도 쉬기 화면 뒤에서 콜백이 실행됨.
  3. **드래그 중 `disabled`**: `CardTap`에서 카드를 끌고 있는 중 `paused`(`disabled = true`)가 되면 브라우저가 비활성 버튼에 `pointerup`을 보내지 않아 `start.current`와 `drag`·`data-busy=""`가 풀리지 않음.
- **학생에게 어떻게 보이는지**:
  - 쉬기 창을 열었는데 뒤에서 `"삑, 감사합니다."`가 울리고 다음 장면(`BusRideScene`·`BusStopScene`)으로 넘어가 있거나, 홈으로 나갔는데 갑자기 버스 안 화면이 열림. 카드를 끌다 쉬고 돌아오면 카드가 공중에 멈춰 있음.
- **고치는 방법(짧게)**:
  - `BusStopScene.boarded`·`WalkScene.done`·`BusRideScene.going`에 `if (paused) return undefined;`와 `clearTimeout` 정리를 넣고(`LeaveHomeScene`의 `open`과 동일하게), `CardTap`은 `disabled`가 될 때 `start.current = null; setDrag(null);`로 초기화하며 `onDone` 타이머도 `disabled`를 보도록 분리함.

---

### 7. [실전 연습 / 기록 중복] `WalkScene` 실전 연습(`signalMode = 'auto'`)에서 빨간불에 '건너요'를 연타하면 `signalAutoStops`가 중복 기록됨
- **파일·함수**: `src/scenes/walk/WalkScene.jsx` — `pickCross`
- **어떻게 하면 생기는지(순서)**:
  1. 실전 연습(`quietStart = false`)의 자동 멈춤 단계(`signalMode = 'auto'`)에서 횡단보도 1인칭 화면(`CrossingView`)이 열림(`step === 'ask'` 동안 `sceneTRef`는 멈춤).
  2. 빨간불 또는 깜빡임 상태에서 학생이 `'건너요'`를 누름 → `decision === 'wait'` → `else statsRef.current.signalAutoStops += 1` 실행.
  3. `signalViolations`의 3초 중복 방지나 기존 `onSignalBlocked`의 `waitingRef.current !== edgeId` 1회 제한이 여기엔 빠져 있어, 650ms(`SHAKE_MS`)마다 누를 때마다 횟수가 계속 올라감.
- **학생에게 어떻게 보이는지**:
  - 학생은 한 횡단보도에서 `'건너요'`를 3~4번 눌러 본 것뿐인데 결과 기록의 **자동 멈춤 횟수(`signalAutoStops`)**가 3~4회로 과다 기록됨.
- **고치는 방법(짧게)**:
  - 현재 `crossing` 진입당 `signalAutoStops`가 최대 1회만 오르도록 `crossing` 상태 또는 ref 플래그로 중복을 막음.

---

### 8. [접근성 / 멈춤] `CardTap`의 `e.detail === 0` 때문에 화면 낭독기에서 카드 찍기 불가 + `guide__shield` 뒤 키보드 입력 누출·벨 초점 유실
- **파일·함수**: `src/ui/CardTap.jsx` (`onClick`), `src/ui/CoachGuide.jsx` (`guide__shield`), `src/scenes/busRide/BusRideScene.jsx` (`bus-ride__bell`의 `key`, `다음 정류장으로 ▶`), `src/scenes/walk/WalkScene.jsx` (`walk-scene__mode`, `tapNodes`), `src/scenes/leaveHome/LeaveHomeScene.jsx` (`home-door`)
- **어떻게 하면 생기는지(순서)**:
  1. **`CardTap` 막힘**: `onClick={(e) => { if (e.detail === 0) fly(); }}`로 제한돼 있어, `pointerdown`/`pointerup` 없이 `click(e.detail === 1)`만 보내는 모바일 화면 낭독기(VoiceOver·TalkBack)나 일부 스위치 도구에서 탭해도 무시됨.
  2. **`guide__shield` 뒤 초점·입력 누출**: 해봇이 말하거나 시범을 보일 때 `guide__shield`는 포인터만 막고 뒷장면을 `inert` 처리하지 않음. `LeaveHomeScene`의 문(`disabled={open}`), `WalkScene`의 동그라미·모드 버튼, `BusRideScene`의 `다음 정류장으로 ▶`에 Tab/스위치 초점이 들어가며, `다음 정류장으로 ▶`와 `walk-scene__mode`는 `paused` 체크가 없어 키보드로 실제 실행됨.
  3. **하차벨 초점 유실**: `BusRideScene`에서 일찍 누르면 `key={'bell-' + early}`가 바뀌어 `<button>`이 언마운트→재마운트되면서 키보드·스위치 초점이 풀림.
- **학생에게 어떻게 보이는지**:
  - 화면 낭독기 사용 학생은 교통카드 화면에서 아무리 눌러도 카드가 안 찍혀 진행 불가. 스위치·키보드 학생은 해봇 말하기 중 뒤의 흐려진 버튼으로 초점이 넘어가거나, 벨을 일찍 누른 뒤 초점이 초기화됨.
- **고치는 방법(짧게)**:
  - `CardTap`은 `e.detail === 0` 대신 `wasDrag` ref로 "끌다 놓은 직후의 클릭만 무시"하게 바꿔 모든 `onClick`을 허용함. `guide.busy`일 때 뒤 장면에 `inert`를 걸고, `다음 정류장으로 ▶`·`walk-scene__mode`에 `disabled={paused}`를 추가하며, 하차벨은 `key` 변경 대신 CSS 클래스로 흔들림을 재생함.

---

### 9. [접근성] 도움 사다리 마지막 칸 오답 시 무음·자막 소거(화면 낭독 불가) + `CrossingView` 움직임 줄이기 미전달
- **파일·함수**: `src/ui/TurnCards.jsx` (`pick`), `src/ui/useGuide.js` (`key` `useEffect`), `src/engine/coach.js` (`coachEvent`), `src/scenes/walk/WalkScene.jsx` (`CrossingView` props)
- **어떻게 하면 생기는지(순서)**:
  1. **마지막 칸 오답 무음**: 처음 배우기 선택 단계(`home-1`, `walk-5`, `walk-6`, `stop-1`, `stop-4`, `stop-5`, `ride-0`, `ride-4`, `ride-5`)에서 사다리 최고 칸에 오른 뒤 학생이 오답 카드를 누르면 `TurnCards.pick`이 `speech.hush()`로 소리와 자막을 지움. 이어 `coachEscalate`는 이미 최고 칸이라 `rung`을 바꾸지 못하므로 `useGuide`의 `key`가 그대로여서 다시 말하지 않음. 장면 쪽도 `guided`일 때는 오답 안내를 생략하며, `TurnCards`에도 `aria-live` 알림이 없음.
  2. **움직임 줄이기 누락**: `WalkScene`이 `useReducedMotion()` 값을 `MapView3D`·`CamMap`에는 넘기지만, 애니메이션 정지용 `still` prop이 있는 `CrossingView`에는 `still={paused}`만 넘겨 빨간불 차 4대 애니메이션이 그대로 재생됨.
- **학생에게 어떻게 보이는지**:
  - 글을 못 읽거나 화면 낭독기를 쓰는 학생이 마지막 도움 단계에서 오답을 누르면 자막까지 지워진 채 무음으로 카드만 흔들려 이유를 알 수 없음. 움직임 줄이기를 켠 학생도 횡단보도 앞 차 애니메이션이 계속 움직임.
- **고치는 방법(짧게)**:
  - `coach`의 `wrong` 증가를 `useGuide` 재발화 조건에 포함해 최고 칸에서 틀렸을 때도 마지막 안내를 다시 읽어 주거나 `TurnCards`에 `role="status"` 오답 알림을 둠. `CrossingView`에는 `still={paused || reducedMotion}`을 넘김.

---

### 10. [실전 연습 망가짐] `BusRideScene` 실전 연습에서 '내릴 곳' 정답 카드가 미리 노출되고 비채점 턴 힌트가 `s.hints`에 합산됨
- **파일·함수**: `src/scenes/busRide/BusRideScene.jsx` (`showGoal`, `climb`), `src/engine/sceneMachines/busRide.js` (`busRideReducer`의 `hint`, `busRideSummary`)
- **어떻게 하면 생기는지(순서)**:
  1. `const showGoal = guided || !rolling || support.compareCard || rung >= 2;` 조건의 `!rolling` 때문에, 실전 연습(`guided = false`)에서 자리를 고르는 동안 `가` 수준("'내 카드'를 열어 확인")과 `나` 수준("비교 칸부터 표시")에게도 `StopMark`(내릴 곳 그림·이름)가 표시됨.
  2. `busRide.js`는 자리 고르기(`place`)·앉아 기다리기(`waitTurn`)를 채점 제외로 두었지만, 학생이 그 단계에서 상단 힌트 버튼을 누르면 `climb`가 `if (!rolling)` / `if (s.phase === 'arriving')` 분기보다 **앞에서** `dispatch({ type: 'hint', auto: false })`를 호출해 `s.hints`가 증가함.
- **학생에게 어떻게 보이는지**:
  - `가`·`나` 수준 실전 연습에서 출근 카드를 열어 보지 않아도 출발 전에 내릴 정류장 이름·그림이 그대로 보임. 반대로 자리 고르기나 감속 대기에서 힌트를 누르면 실전 정류장 하차 채점의 `hints` 감점에 반영됨.
- **고치는 방법(짧게)**:
  - `showGoal`에서 `!rolling`을 `guided` 쪽으로 묶고(`guided || support.compareCard || rung >= 2`), `climb`에서 `!rolling`과 `s.phase === 'arriving'`일 때는 `s.hints`를 올리는 `dispatch({ type: 'hint' })`를 보내지 않음(또는 별도 이벤트로 기록).

---

### 11. [기록 오류] 중간 이어하기 시 `turns` 누락·중복 및 반응 시간(`sec`)에 쉬기·설정·해봇 말하기 시간이 합산됨
- **파일·함수**: `src/App.jsx` (`turnsRef`, `turnAt`, `sceneDone`), `src/scenes/busStop/BusStopScene.jsx` (`onProgress`), `src/scenes/busRide/BusRideScene.jsx` (`onProgress`, `place`)
- **어떻게 하면 생기는지(순서)**:
  1. **이어하기 누락·중복**: `turnsRef.current`는 장면 종료(`sceneDone`) 때만 `practice.turns`로 옮겨지고, 장면 중간 저장(`onProgress`)에는 포함되지 않음. 또한 `BusStopScene`(다른 버스를 이미 보낸 `s.index = 1`)이나 `BusRideScene`을 중간부터 이어하면 `coach`가 `index: 0`부터 다시 시작함.
     - 새로고침 후 이어하면 이미 해낸 `'다른 버스 보내기'`(`stop-4`)는 `coach.js`가 건너뛰어 **영구 누락**됨.
     - 새로고침 없이 홈으로 나갔다 이어하면 `App.jsx` 하단 이어하기 핸들러(잘린 부분 — **추측**)가 `turnsRef`를 비우지 않을 경우 `stop-1`·`ride-0`가 **두 번 기록**되고, 비울 경우 앞선 `stop-4` 등이 **누락**됨.
  2. **`sec` 왜곡**: `turnAt`이 `Date.now() - turnAt.current.at`만 계산하므로 잠시 쉬기·출근 카드·선생님 설정·화면 꺼짐·사다리 해봇 말하기·연출 지연 시간이 전부 반응 시간(`sec`)에 포함됨.
- **학생에게 어떻게 보이는지**:
  - 이어하기를 했는데 이미 끝낸 `'200번 찾기'`(`stop-1`)나 `'자리 고르기'`(`ride-0`)를 다시 해야 하며, 선생님 과제분석표에는 단계가 빠지거나 중복되고 쉬고 온 시간까지 반응 초로 남음.
- **고치는 방법(짧게)**:
  - `turnAt`은 `frozen`·`guide.busy`·`hidden`이 아닐 때만 누적하는 경과 ms로 계산하고, 단계 완료 시 `turns`를 `practice`·체크포인트에 바로 반영하되 같은 `id`는 중복 저장하지 않음.

---

### 12. [타이머·이벤트 경쟁] 화면을 껐다 켜면(`visibilitychange`) 해봇 설명이 즉시 생략되고, 꺼진 사이 도움 사다리가 올라감
- **파일·함수**: `src/ui/useSpeech.jsx` (`onVis`), `src/ui/useGuide.js` (`phase === 'bot'` `setInterval`, `gap`/`leave`/`demo` `setTimeout`), `src/App.jsx` (`ladderWait` `useEffect`)
- **어떻게 하면 생기는지(순서)**:
  1. 해봇이 말하는 중(`phase === 'bot'`)에 학생이 기기 화면을 1.1초 이상 껐다가 다시 켬.
  2. `useSpeech`의 `onVis`가 `visible` 시점에 `stopAll()`을 호출해 `speaking`을 `false`로 만듦.
  3. `useGuide`는 `visibilitychange`를 감지하지 않으므로 `ms > MIN_SAY_MS && !speaking.current`가 즉시 참이 되어 140ms 안에 `to('leave')`로 넘어감.
  4. 반대로 내 차례(`phase === 'turn'`)에 화면을 5~8초 꺼 두면 `useSceneTimer`는 멈추지만 `App.jsx`의 `ladderWait` `setTimeout`은 멈추지 않아 꺼진 사이에 사다리가 올라가고, 올라간 칸이 해봇 말하기(`bot`)여도 화면을 켜는 순간 `stopAll()`이 그 말을 바로 끊어 버림.
- **학생에게 어떻게 보이는지**:
  - 화면을 잠깐 껐다 켰을 뿐인데 해봇이 할 말을 끝내지 못하고 바로 퇴장해 버리거나, 화면을 켜자마자 아무 설명 없이 도움 단계가 올라가 있음.
- **고치는 방법(짧게)**:
  - `useSceneTimer`처럼 `document.visibilityState === 'hidden'`을 `App.jsx`의 `frozen`에 포함해 화면이 꺼진 동안 `useGuide`와 `ladderWait`를 모두 일시정지하고, 다시 보일 때 현재 단계 말하기를 자연스럽게 재개함.

---

> **참고**: 소리가 막힌 기기(`vol === 0`·자동재생 차단·TTS `onend` 미발생)는 `useSpeech.jsx`의 `showTimed()`/`safetyMs`와 `useGuide.js`의 `maxSayMs` 안전망으로 멈춤이 방지되고 있습니다. 다만 `src/App.jsx` 하단(각 장면에 prop을 넘기는 JSX와 이어하기 복원부)이 첨부에서 잘려 있어, 그 부분에서 `guided` 시 `WalkScene`의 `support.walk.tapMode`를 강제로 `true`로 넘기지 않는다면 `tapMode: false` 수준에서 처음 배우기 걷기 동그라미가 안 뜰 가능성(**추측**)은 추가로 확인해 보시는 것이 좋습니다.
