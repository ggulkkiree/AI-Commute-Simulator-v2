# 코드 검사 2 — 답과 반영

> 물은 곳: 안티그래비티 gemini-4-neon-xhigh (읽기 전용) · 2026-12-24 새벽 · 아래 원문은 그대로 두고, 우리가 어떻게 했는지만 위에 적음

- **1~11번 모두 코드로 확인되는 진짜 문제여서 다 고침.** (답이 길이 제한으로 11번에서 끊겨 12번은 받지 못함)
- 1 정류장 임시 이동 + 2000번 → 화면이 멈춤: 옮긴 정류장에도 서는 버스만 섞고, 보이지도 않던 "n정거장 전" 계산을 지움 (검사 추가)
- 2 버스 안 안내 카드에서 나갔다가 이어서 하면 빈 화면: 버스를 탄 시각을 정류장 기록에서 되찾음 (실제로 눌러 확인)
- 3 앞 장면에서 누른 힌트가 걷기·퇴근길에 또 세어짐: 새로 누른 것만 셈
- 4 버스 안에서 저절로 나온 도움이 점수에 안 들어감: 정류장과 같게 셈 (채점 버전 4, 검사 추가)
- 5 학생 바꾸기 뒤 앞 학생의 판이 남음: 하던 판을 모두 내려놓음 (이어하기 저장은 그대로, 실제로 눌러 확인)
- 6 내 카드를 여는 동안에도 일하기·면접 시간이 흐름: 함께 멈춤
- 7 계획을 만들 수 없는 날 멈춤: "선생님을 불러요" 안내
- 8 면접 도중 지원 수준이 바뀌면 화면이 사라짐: 시작한 방식 그대로
- 9 처음 배우기에 회사를 배정하면 해봇의 말과 어긋남: 늘 정해진 회사 (검사 추가)
- 10 안 늦는 날 연락하기 힌트가 사람을 찾으라고 함: "안 늦어요. 연락해야 할까요?"로 바꿈
- 11 내 카드의 시각(7:34)과 알람 정답(7:30)이 다름: 5분 단위로 같게 (검사 추가)

---

﻿읽기 전용으로 소스 파일을 확인해 실제로 발생할 수 있는 버그 12가지를 위험한 차례대로 정리했습니다. 모두 코드를 끝까지 따라가 **확인**한 항목만 적었습니다.

---

### 1. [확인] 실전 출근(Lv.2·3)에서 '정류장 임시 이동' + `2000번` 버스 조합 시 정류장 진입 즉시 화면 크래시
- **파일:줄**: `src/scenes/busStop/BusStopScene.jsx:68`, `src/scenes/busStop/BusStopScene.jsx:274-276`, `src/engine/runBuilder.js:64`, `src/engine/routes.js:25-28`, `src/engine/routes.js:200-202`, `src/App.jsx:683`
- **어떤 학생 행동에서**: `실전 출근(INT)` 2·3단계에서 '정류장 임시 이동(`stop-relocated`)' 사건이 걸린 판에, 임시 정류장(`햇살동주민센터`)까지 걸어가 정류장 장면에 들어설 때.
- **무슨 일이 일어나는지**:
  - `INT` 2·3단계는 `busPool: 'tricky'`(`src/data/practice.js:155-170`)와 `stageMin: 4`인 `stop-relocated`(`src/data/world/events.js:41`, `toStopId: 'community-center-a'`)를 함께 뽑을 수 있음.
  - `buildRun`(`src/engine/runBuilder.js:64`)은 임시 정류장이 아니라 원래 정류장(`home-front-a`) 기준으로 섞는 버스를 뽑아, `stopIds: ['home-front-a', 'metro-transfer']`뿐인 **`r2000`(2000번)**(`src/data/world/routes.js:63-68`)이 `busQueue`에 `etaMinutes >= 2`로 들어감.
  - 정류장 진입 시 `App.jsx`가 `boardStopId='community-center-a'`를 넘기고, `BusStopScene`이 전광판 렌더 도중 `stopsAwayFor(idx, b.routeId, b.direction, stop.id, b.etaMinutes)`를 호출함(CSS에서 `.bus-stop__bit-away`를 `display: none`으로 숨겼는데도 함수는 매 렌더마다 실행됨).
  - `positionOf`가 `r2000 outbound이 'community-center-a'에 서지 않음` 예외를 던져 **앱 전체가 흰 화면으로 죽음**.
- **가장 작은 고침**: `runBuilder.js:64`에서 `relocateStop` 사건이 있으면 `toStopId` 기준으로 `distractorIds`를 거르고, `BusStopScene.jsx:274-276`의 `stopsAwayFor` 호출도 방어(또는 숨겨 둔 계산 제거).

---

### 2. [확인] 버스 안(`busRide`) 안내 카드·라운드 전환·자리 고르기에서 나갔다 '이어서 하기'로 돌아오면 빈 화면으로 진행 불가
- **파일:줄**: `src/App.jsx:411`, `src/App.jsx:577`, `src/App.jsx:705`, `src/scenes/busRide/BusRideScene.jsx:90`
- **어떤 학생 행동에서**:
  - `처음 배우기`·`실전 출근`·`오픈월드`(출근길·퇴근길)에서 정류장을 마친 뒤 버스 안 안내 카드(`brief`)나 '어디로 갈까요?' 자리 고르기 화면에서 멈췄다가 나중에 **이어서 하기**를 누를 때.
  - 또는 `E5(버스 안)` 1라운드를 마친 뒤 라운드 전환 카드(`roundCut`)·2라운드 자리 고르기 화면에서 나갔다 **이어서 하기**를 누를 때.
- **무슨 일이 일어나는지**:
  - `sceneDone`(`src/App.jsx:411`)이 다음 장면 체크포인트를 저장할 때 **`boardClock`을 넣지 않음**.
  - `BusRideScene`의 `onProgress`(여기서 `boardClock`을 포함해 저장)는 학생이 자리를 고르고 앉아 `rolling === true`가 된 뒤에야 실행됨(`src/scenes/busRide/BusRideScene.jsx:90`).
  - 이어하기 시 `App.jsx:577`이 `setBoardClock(resumeCp.boardClock ?? null)`로 `boardClock`을 **`null`**로 두고 `go('busRide')`를 실행하는데, `App.jsx:705` 조건이 `{screen === 'busRide' && run && active && boardClock !== null && (<BusRideScene ...`이라 '계속하기'를 눌러도 **아무 장면도 그려지지 않는 빈 화면에 갇힘**.
- **가장 작은 고침**: `App.jsx:577`에서 `resumeCp.boardClock`이 없으면 이전 `busStop` 요약 시각 또는 `cpRun?.plan?.busArrival`을 fallback으로 복원하고, `App.jsx:411`에서도 `busRide` 진입 체크포인트에 `boardClock`을 함께 저장.

---

### 3. [확인] 앞 장면·앞 판·이전 학생이 힌트를 한 번이라도 눌렀으면 이후 모든 걷기(`WalkScene`)에서 힌트 미사용인데도 자동 1회 감점·무오류 박탈 (+ `OwHomeSide` 시작 안내 덮어씀)
- **파일:줄**: `src/App.jsx:159`, `src/App.jsx:521`, `src/scenes/walk/WalkScene.jsx:500-503`, `src/scenes/openWorld/OwHomeSide.jsx:44-46`, `src/engine/scoring.js:23`, `src/engine/scoring.js:68`, `src/engine/scoring.js:116`
- **어떤 학생 행동에서**: 앱을 켠 뒤 어느 장면(`card`·`weatherApp`·`busStop` 등)·이전 판·심지어 **다른 학생**이 상단 '힌트' 버튼을 한 번이라도 누른 다음, 걷기(`WalkScene`)나 퇴근길 정류장 고르기(`OwHomeSide`)에 들어갈 때.
- **무슨 일이 일어나는지**:
  - `App.jsx:159`의 `hintSignal`은 누적 증가만 하고 장면·판·학생이 바뀌어도 0으로 초기화되지 않음.
  - 다른 장면은 `lastHint = useRef(hintSignal)`로 마운트 이후 증가분만 처리하지만, `WalkScene.jsx:500-503`은 `if (!hintSignal) return; statsRef.current.hintsUsed += 1;`만 검사함.
  - 그래서 `hintSignal >= 1`인 상태로 `WalkScene`이 열리면 **학생이 힌트를 한 번도 안 눌렀는데 마운트 즉시 `hintsUsed`가 1이 되고** 1단계 힌트 음성이 시작 안내를 덮어씀.
  - 결과적으로 걷기가 3점→**2점(별 2개)**으로 감점되고 `scoreRun`의 `errorFree`가 **`false`**가 되어, 실전 출근(`INT`)을 실제로 무오류 완주해도 **오픈월드 입장 도장을 받지 못함**(새로고침 전까지 모든 걷기 장면에서 반복).
  - 같은 원인으로 `OwHomeSide.jsx:44-46`도 `if (hintSignal > 0)`만 검사해 진입 즉시 시작 안내 음성을 힌트 음성으로 끊고 덮어씀.
- **가장 작은 고침**: `WalkScene.jsx:500`과 `OwHomeSide.jsx:44`에 `const lastHint = useRef(hintSignal);`을 두고 `if (hintSignal === lastHint.current) return; lastHint.current = hintSignal;`으로 변경.

---

### 4. [확인] 버스 안(`BusRideScene`)에서 나·다 자동 도움 사다리(정답 강조 포함)를 끝까지 받아도 채점·결과가 '실수 없이 해냈어요!'(만점)로 기록됨
- **파일:줄**: `src/engine/scoring.js:49-58`, `src/engine/sceneMachines/busRide.js:102-105`, `src/engine/sceneMachines/busRide.js:139-140`, `src/scenes/busRide/BusRideScene.jsx:213-245`, `src/scenes/result/ResultScreen.jsx:33`
- **어떤 학생 행동에서**: `나`·`다` 수준 학생이 `E5(버스 안)` 또는 `실전 출근(INT)`에서 내릴 정류장에 와도 가만히 있어, 자동 도움 사다리(전광판 보기 → 내릴 곳 비교 → 다 수준은 "같아요. 벨을 눌러요"·"내려요" 정답 강조)를 다 받은 뒤 벨을 누르고 내릴 때.
- **무슨 일이 일어나는지**:
  - `BusRideScene.jsx:239-245`는 자동 도움 시 `dispatch({ type: 'hint', auto: true, rung })`를 보내고, `busRide.js:102-105`는 `auto`일 때 `s.hints`는 올리지 않고 `{ type: 'prompt', rung }` 이벤트만 쌓아 요약의 `autoPrompts`로 내보냄(`revealed` 필드는 아예 없음).
  - 정류장 채점 `fromBusStop`(`src/engine/scoring.js:45-46`)은 `autoPrompts`와 `revealed`를 모두 합산하지만, `fromBusRide`(`src/engine/scoring.js:57`)는 **`s.autoPrompts`를 무시하고 `revealed: 0`을 고정**해 둠.
  - 따라서 자동 도움을 2~3칸(정답 반짝임 포함) 다 받고 내려도 `hints: 0, revealed: 0` → `sceneScore: 3` → `errorFree: true`로 기록되어, 결과 화면에 별 3개·메달·**"실수 없이 해냈어요!"**가 나옴. (직접 힌트를 3번 눌러 정답 강조를 받은 경우에도 `revealed`는 0으로 기록됨.)
- **가장 작은 고침**: `busRideSummary`에 `revealed: s.events.some((e) => (e.type === 'hint' || e.type === 'prompt') && (e.rung ?? 0) >= 3)`를 추가하고, `fromBusRide`에서 `const hints = (s.hints ?? 0) + (s.autoPrompts ?? 0);` 및 `revealed: s.revealed ? 1 : 0`을 반영.

---

### 5. [확인] `잠시 쉬기 → 학생 바꾸기`로 장면 도중 빠져나오면 `practice`·`coach`·`run`이 남아 다른 화면에서 해봇이 계속 말하고 앞 학생의 '내 카드'가 보임
- **파일:줄**: `src/App.jsx:939`, `src/App.jsx:181-185`, `src/App.jsx:251-256`, `src/App.jsx:444-445`, `src/ui/useGuide.js:31-58`
- **어떤 학생 행동에서**: `처음 배우기(ORI)`나 일반 연습 도중에 상단 `❙❙(잠시 쉬기)` → **`학생 바꾸기`**를 눌렀을 때.
- **무슨 일이 일어나는지**:
  - `PauseOverlay`의 `onSwitchStudent`(`src/App.jsx:939`)는 `setPaused(false); go('select'); speech.say('내 이름을 골라요.');`만 호출하고 **`practice`, `run`, `coach`, `mission`, `active`를 비우지 않음**.
  - `ORI` 도중이었다면 `paused`가 `false`가 되는 즉시 `guided === true`, `coachStep !== null`, `frozen === false` 상태가 되어, **학생 선택 화면과 이어서 들어간 다른 학생의 홈 화면에서도** `useGuide`가 `"내 이름을 골라요."`를 끊고 해봇 대사를 말하며, `App.jsx:251-256`의 `ladderWait` 타이머가 5~8초마다 계속 올라가며 해봇 힌트를 끝까지(14초 반복 포함) 읽어 댐.
  - 일반 연습 도중이었다면 다른 학생으로 로그인해 홈에 들어가도 `App.jsx:444-445`의 `run && practice ? run.plan : ...`가 참으로 남아, **새 학생의 시계와 '내 카드'가 앞 학생이 하던 판의 계획과 회사를 보여 줌**.
- **가장 작은 고침**: `App.jsx:939`의 `onSwitchStudent`에서 `practice`, `run`, `coach`, `mission`, `brief`, `roundCut`, `restore`, `ow*` 상태를 모두 `null`로 정리하고 `selectStudent(null)` 호출.

---

### 6. [확인] `WorkScene`·`OwInterview`가 `frozen` 대신 `paused`만 받아 '내 카드'·'선생님 설정'을 여는 순간 타이머가 계속 흘러 시간 초과·면접 불합격됨
- **파일:줄**: `src/App.jsx:185`, `src/App.jsx:639`, `src/App.jsx:829`, `src/App.jsx:940`, `src/scenes/work/WorkplaceScenes.jsx:144-147`, `src/scenes/openWorld/OwInterview.jsx:67`, `src/scenes/openWorld/OwInterview.jsx:94-97`
- **어떤 학생 행동에서**: `가`·`나` 학생이 제한 시간(45~60초)이 있는 `일하기(WorkScene)`나 오픈월드 `면접(OwInterview)` 중에 상단 **'내 카드'**를 열거나, 화면을 끄거나, 선생님이 **`잠시 쉬기 → 선생님 설정`**(PIN 입력 포함)을 열었을 때.
- **무슨 일이 일어나는지**:
  - `PauseOverlay`에서 선생님 설정을 열면 `App.jsx:940`이 **`setPaused(false); setGateOpen(true);`**를 실행해 `paused`를 `false`로 바꿈.
  - 그런데 `OwInterview`(`src/App.jsx:639`)와 `WorkScene`(`src/App.jsx:829`)에 `frozen`이 아닌 `paused={paused}`만 넘겨, **PIN 화면·선생님 설정·내 카드가 열려 있는 동안에도 `WorkScene`의 `setInterval(..., 1000)`이 그대로 깎여 `timedOut: true`로 시간 초과 종료**됨.
  - 특히 나 수준 직무 수행 평가(`OwInterview` `sample` 모드)에서는 설정이나 내 카드를 열어 둔 사이 시간 초과로 **면접 불합격 기록(`onRecord`)까지 자동 저장**됨. 구두 면접의 10초 `repeat` 카운트다운도 동일하게 멈추지 않음.
- **가장 작은 고침**: `App.jsx:639`와 `829`에 `paused={frozen}`을 전달(`OpenWorldHub`, `OwTry`도 동일하게 `frozen`으로 통일).

---

### 7. [확인] 출근 계획을 만들 수 없을 때(`plan === null`) '시작하기'·'출발해요'가 미포착 `PlanError`로 먹통 + '내 카드' 빈 창
- **파일:줄**: `src/App.jsx:332`, `src/App.jsx:353`, `src/App.jsx:440-445`, `src/engine/runBuilder.js:58`, `src/engine/commutePlan.js:46`, `src/engine/commutePlan.js:53`, `src/ui/MyCard.jsx:25`
- **어떤 학생 행동에서**: 선생님이 학생의 아침 루틴 합계를 길게 설정(예: 5개 활동 × 50~60분 → 새벽 4시 이전 기상)하거나, 편집 화면에서 회사 출근 시각을 첫차(05:30/06:00)보다 이른 `05:00`으로 저장(`src/engine/customData.js:11`이 `05:00`을 허용하고 `validateCustom`도 `planCommute`를 검사하지 않음)한 뒤, 학생이 홈에서 **'시작하기'** 또는 오픈월드에서 **'출발해요'**·**'내 카드'**를 누를 때.
- **무슨 일이 일어나는지**:
  - `App.jsx:443`은 `tryPlanCommute`를 써서 `plan`이 `null`이 되지만, 정작 `startPractice`(`src/App.jsx:332`)와 `startOwDay`(`src/App.jsx:353`)는 `buildRun` → `planCommute`를 `try/catch` 없이 호출함.
  - 버튼을 누르면 `Uncaught PlanError('tooEarly' | 'noBus')`가 던져져 아무 화면 전환도 일어나지 않고 학생이 진행할 수 없음.
  - 이때 상단 **'내 카드'**를 누르면 `MyCard.jsx:25`가 `null`을 반환해 모달 안이 텅 빈 채 '확인했어요' 버튼만 표시됨. (또한 `world.companies`에 `homeCompanyId`가 없으면 `App.jsx:442`의 `c.startTimes[0]`에서 렌더 크래시.)
- **가장 작은 고침**: `startPractice`·`startOwDay`의 `buildRun` 호출을 `try/catch`로 감싸 실패 시 안내 음성/문구를 띄우고, `MyCard.jsx:25`에 `!plan` 안내를 넣으며, `App.jsx:442`에 `if (!c?.startTimes?.length) return null;` 방어 추가.

---

### 8. [확인] 오픈월드 면접(`OwInterview`) 도중 선생님 설정에서 지원 수준을 `다`로 바꾸면 즉시 크래시
- **파일:줄**: `src/scenes/openWorld/OwInterview.jsx:60-79`, `src/scenes/openWorld/OwInterview.jsx:185`, `src/App.jsx:639`
- **어떤 학생 행동에서**: `가`·`나` 학생이 오픈월드 면접 화면에 들어온 뒤(`intro` 또는 `run`), 선생님이 `잠시 쉬기 → 선생님 설정`에서 지원 수준을 **`다`**로 바꾼 다음 설정을 닫고 진행('시작해요' 등)할 때.
- **무슨 일이 일어나는지**:
  - `active.level`이 `'da'`가 되면 `App.jsx:639`가 넘기는 `mode`가 `'skip'`으로 바뀜.
  - `stage === 'run'`이 되는 순간 `OwInterview.jsx:60`(`mode === 'oral'`)과 `65`(`mode === 'sample'`)를 모두 통과해 74줄 `<SampleEnd sample={sample} ... />`가 렌더됨.
  - `sample`은 `null`이므로 `SampleEnd`(`src/scenes/openWorld/OwInterview.jsx:185`)가 `sample.passed`를 읽다 `TypeError: Cannot read properties of null`로 **화면이 즉시 죽음**.
- **가장 작은 고침**: `OwInterview` 내부에서 `const [fixedMode] = useState(mode);`로 면접 시작 시의 모드를 고정하고, 74줄 앞에 `if (!sample) return null;` 방어를 추가.

---

### 9. [확인] '처음 배우기(`ORI`)'에 회사가 지정돼 있으면 해봇은 `200번·중앙시장`만 안내하는데 실제 버스는 `510번·푸른도서관` 등으로 어긋남
- **파일:줄**: `src/teacher/TodayPractice.jsx:31-33`, `src/teacher/TodayPractice.jsx:90-98`, `src/engine/practice.js:69`, `src/data/orientationCoach.js:84-160`, `src/scenes/busRide/BusRideScene.jsx:250`
- **어떤 학생 행동에서**: 선생님 설정에서 회사로 `푸른 도서관`(510번) 또는 `햇살 베이커리`(200번·햇살베이커리 앞)가 선택된 학생에게 `처음 배우기(ORI)`를 배정(다른 연습에서 `ORI`로 바꿔도 `a.companyId`가 유지됨)하고 학생이 처음 배우기를 진행할 때.
- **무슨 일이 일어나는지**:
  - `resolvePractice`(`src/engine/practice.js:69`)가 `ORI`의 고정 회사(`haessal-mart`, 200번·중앙시장)를 학생의 `assignment.companyId`로 덮어씀.
  - 반면 `orientationCoach.js`는 `200`번 카드(`ok: true`)와 `'중앙시장'` 문구가 하드코딩되어 있음.
  - `푸른 도서관` 배정 시 정류장 `stop-1`에서는 해봇이 `200`을 고르게 하고(`510`은 오답 처리), 바로 뒤 화면의 '내 버스' 번호판과 실제 타야 할 버스는 **`510번`**으로 나와 `510번` 버스 앞에서 해봇이 `"내 버스는 200번이에요. 숫자가 같아요. 타요!"`라고 안내함. 버스 안에서도 해봇은 `"중앙시장에서 내려요"`라고 말하지만, 중앙시장에서 벨을 누르면 `BusRideScene.jsx:250`이 `"아직이에요. 푸른도서관에서 눌러요."`라며 막음.
- **가장 작은 고침**: `practice.js:69`에 `!stage.guided` 조건을 추가해 처음 배우기에서는 `stage.companyId`를 고정 유지하고, `TodayPractice.jsx:90`에서도 `target.id !== 'ORI'`일 때만 회사 선택을 노출.

---

### 10. [확인] 회사 연락(`ContactScene`)에서 ① 안 늦는 날 1·2번째 힌트가 담당자를 찾으라고 오안내, ② 오답 칸이 남았는데 3번째 힌트(REVEAL) 뒤 '보내기'가 반짝여 오답 제출 유도
- **파일:줄**: `src/scenes/home/ContactScene.jsx:68-69`, `src/scenes/home/ContactScene.jsx:108-112`, `src/scenes/home/ContactScene.jsx:174`, `src/engine/contact.js:395-397`
- **어떤 학생 행동에서**:
  1. `E8`·`INT`에서 여유 시간 덕분에 늦지 않는 날(`needsContact === false`, 정답은 '안 알려요')에 학생이 상단 '힌트'를 1~2번 누를 때.
  2. `가`·`나` 학생이 누구·왜·언제 세 칸을 틀리게 골라 '보내기'에 실패한 뒤, '힌트'를 3번 눌러 정답 채우기(`REVEAL`)를 받았을 때.
- **무슨 일이 일어나는지**:
  1. `ContactScene.jsx:68-69`는 3번째 힌트(`revealedTarget != null`) 때만 `revealSkip`으로 문구를 바꿈. 1·2번째 `REQUEST_HINT` 때는 `contact.js:395-397`의 **`"${state.person}님을 찾아요."`**가 그대로 읽혀, 학생이 그 말대로 담당자를 누르면 '문자 만들기' 단계로 들어가 '안 알려요'를 고를 수 없게 됨.
  2. `REVEAL`이 첫 번째 오답 칸(`who`)만 정답으로 채운 뒤, `ContactScene.jsx:110`이 `s.slots[k] == null`인 칸만 찾음. 나머지 오답 칸(`reason`, `eta`)은 `null`이 아니라 기존 오답 id가 들어 있으므로 `ask`가 `null`이 되고, 174줄의 `[보내기]` 버튼이 **`reveal={s.revealedTarget != null && full}`(`true`)로 반짝임**. 학생이 반짝이는 '보내기'를 누르면 다시 오답 처리되어 감점됨.
- **가장 작은 고침**:
  1. `ContactScene.jsx:68-69`에서 `!s.needsContact && s.phase === 'pickContact' && s.activeHint`일 때 1·2번째 힌트도 `"늦지 않았어요. 연락해야 할까요?"`로 덮어쓰기.
  2. `ContactScene.jsx:110`을 `s.slots[k] == null || s.slots[k] !== s.answer[k]`로 바꾸고, 174줄의 `reveal`은 세 칸이 모두 정답(`s.slots[k] === s.answer[k]`)일 때만 켜기.

---

### 11. [확인] '내 카드'는 5분 내림 전 시각(예: `7:34`)을 보여 주는데 알람 장면은 5분 단위 + 내림(`7:30`)만 정답으로 쳐서 `7:35`를 맞춘 학생이 오답·지각 처리됨
- **파일:줄**: `src/ui/MyCard.jsx:32-33`, `src/scenes/home/E1Scenes.jsx:143`, `src/engine/homeE1.js:76-77`, [homeE1.js](file:///src/engine/homeE
