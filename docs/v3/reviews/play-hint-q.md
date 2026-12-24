# 힌트 코드 검사: "힌트와 반짝이는 것만 따라가도 끝까지 갈 수 있나"

발달장애 학생이 출근하는 연습을 하는 게임이에요 (React 19, 2D 장면). 학생은 글을 거의 안 읽어요. 그래서 기준은 하나예요:
**학생이 아무거나 눌러 엉망으로 만든 다음에도, [힌트] 단추를 누르고 반짝이는 것만 눌러서 장면을 끝낼 수 있어야 해요.**

오늘 자동으로 돌려 보니 막히는 곳이 있었어요 (가방에 틀린 물건을 넣으면 힌트는 '넣을 것'만 반짝여서 영영 못 끝냄, 연락하기에서 문장을 다 고르면 아무것도 안 반짝임, 버스 안에서 힌트를 계속 누르면 시간이 계속 늘어나 버스가 안 감 등). 모두 고쳤고, 고친 코드를 다시 봐 주세요.

## 규칙
- 반짝임 = 지금 눌러야 하는 것. 한 번에 한 단계 (빼야 할 것 → 넣어야 할 것 → 끝내기 단추)
- 도움 사다리: 1칸 볼 곳(말만) → 2칸 구체적으로 → 3칸 정답이 반짝
- 수준: 가(혼자) / 나 / 다(도움 많이). 일하기 장면의 정답 힌트 횟수는 가 0 · 나 1 · 다 무제한 (선생님이 정한 것이라 그대로)
- 점수: 판단하는 차례의 힌트만 도움으로 셈. 기다리기·카드 찍기·자리 고르기는 세지 않음. 시간 제한 없음에서 천천히 생각하는 것은 점수를 깎지 않음

## 볼 파일
- 집: `src/engine/homeE1.js`, `src/engine/homeE2.js`, `src/scenes/home/E1Scenes.jsx`, `src/scenes/home/E2Scenes.jsx`, `src/scenes/home/ContactScene.jsx`, `src/engine/contact.js`, `src/scenes/home/RoomKit.jsx`
- 정류장: `src/engine/sceneMachines/busStop.js`, `src/scenes/busStop/BusStopScene.jsx`, `src/ui/CardTap.jsx`
- 버스 안: `src/engine/sceneMachines/busRide.js`, `src/scenes/busRide/BusRideScene.jsx`, `src/scenes/busRide/PlaceChoice.jsx`, `src/engine/sceneTimer.js`, `src/ui/useSceneTimer.js`
- 걷기: `src/scenes/walk/WalkScene.jsx`, `src/scenes/walk/CrossingView.jsx`
- 회사: `src/engine/workTasks.js`, `src/engine/workplace.js`, `src/scenes/work/WorkplaceScenes.jsx`
- 오픈월드: `src/scenes/openWorld/OwHomeSide.jsx`, `src/scenes/openWorld/OwInterview.jsx`
- 점수: `src/engine/scoring.js`, 시험: `tests/engine/helpLadder.test.js`

## 찾아 주세요
1. **막히는 상태**: 학생이 만들 수 있는 어떤 상태에서 힌트를 여러 번 눌러도 (가) 아무 일도 안 일어나거나 (나) 화면에 없는 것을 누르라고 하거나 (다) 반짝이는 것을 눌러도 앞으로 못 가는 곳. 특히 반짝이는 것을 눌렀더니 다시 앞 상태로 돌아가 끝없이 도는 경우
2. **거짓 반짝임**: 틀린 것이 반짝이거나, 다 했는데 다른 것이 반짝이는 경우
3. **점수**: 도움을 받았는데 안 세거나, 도움이 아닌데 세는 경우 (같은 힌트를 두 번 세는 것 포함)
4. **시간**: 힌트·쉬기·되묻기 창이 겹칠 때 시간이 멈춘 채 남거나, 답을 듣기도 전에 시간이 끝나는 경우
5. 시험(`helpLadder.test.js`)이 놓치고 있는 중요한 규칙

## 답하는 방법
- 추측은 빼고 코드에서 확인한 것만. 문제마다: **파일:줄번호 / 어떻게 하면 생기는지(단계) / 학생에게 보이는 것 / 고치는 방법 한 줄**
- 심각한 것부터, 최대 8개. 확실하지 않으면 "확실하지 않음"이라고 표시
- 문제가 없으면 없다고 쓰세요. 취향이나 코드 모양 이야기는 쓰지 마세요
