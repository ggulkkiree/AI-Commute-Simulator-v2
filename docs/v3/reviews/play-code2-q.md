# 코드 검사 2 (그림으로 바꾼 화면들과 새 진행)

너는 React 게임의 꼼꼼한 코드 검사원이야. 이 저장소를 직접 읽고 **진짜로 일어날 버그**만 찾아 줘. 파일을 고치지 마. 스타일 취향·이름 짓기·리팩터링 제안은 필요 없어.

## 배경
- React 19 + Vite. 화면 전환은 `src/App.jsx`의 `screen` 상태. 특수학교 학생이 버스로 출근하는 연습을 한다.
- 어젯밤부터 글 화면을 그림·선택으로 바꿨다(커밋 `162ab89` … 지금 작업본). 엔진(`src/engine/**`)은 거의 그대로이고 화면이 상태를 그리고 액션만 보낸다.
- 지원 수준: 가(혼자) / 나 / 다(도움 많이). 학생은 버튼을 두 번 빨리 누르거나, 아무것도 안 하고 있거나, 중간에 쉬었다가 이어서 할 수 있다.

## 이번에 볼 파일
- `src/ui/useGuide.js`, `src/ui/CoachGuide.jsx`, `src/engine/coach.js`, `src/data/orientationCoach.js` (처음 배우기의 해봇 진행)
- `src/scenes/busStop/BusStopScene.jsx`, `src/engine/sceneMachines/busStop.js` (버스 고르기·되묻기·만원·잔액 부족·비)
- `src/scenes/busRide/BusRideScene.jsx` 와 같은 폴더의 움직임 파일(`src/scenes/busRide/**`)
- `src/scenes/home/*.jsx`, `src/scenes/work/*.jsx` (집·회사 장면)
- `src/scenes/openWorld/OpenWorldHub.jsx`, `OwInterview.jsx`, `OwHomeSide.jsx`, `OwKit.jsx`, `CityWorld.jsx`
- `src/ui/MyCard.jsx`, `src/ui/TurnCards.jsx`, `src/ui/QuestTimeline.jsx`, `src/scenes/home/PracticeHome.jsx`, `src/scenes/result/**`
- `src/App.jsx` 에서 위 화면들을 잇는 부분

## 꼭 따져 볼 것
1. 학생이 더 진행할 수 없게 되는 경우(버튼이 안 나오거나 눌러도 반응이 없는 상태, 끝나지 않는 기다림)
2. 두 번 누르기·쉬었다 돌아오기·장면을 떠난 뒤 타이머가 울리기 → 두 번 넘어감, 다른 장면에서 말함
3. 기록·결과·별·돈·시각이 실제 한 일과 다르게 나오는 경우 (예: 도움을 받았는데 '실수 없이', 고른 것과 다른 채점)
4. 이어하기(`restore*`, `isBusStopSavePoint` 등)로 돌아왔을 때 화면과 상태가 안 맞는 경우
5. 데이터가 비었을 때(회사 없음, 계획 없음, 저축 0원, 잔액 0원, 제안 0개) 화면이 죽는 경우
6. 정리되지 않는 타이머·리스너·애니메이션 프레임

## 답하는 방법
- 한국어로, 위험한 차례대로 **최대 12가지**. 하나마다: 파일:줄 · 어떤 학생 행동에서 · 무슨 일이 일어나는지(코드를 따라간 근거) · 가장 작은 고침.
- 코드를 끝까지 따라가서 확인한 것만 '확인'이라고 쓰고, 아니면 '추측'이라고 써.
- 없으면 없다고 써. 숫자를 채우려고 만들지 마.
