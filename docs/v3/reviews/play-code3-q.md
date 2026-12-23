# 세 번째 코드 검사: "게임이 하는 말과 정답이, 학생이 방금 겪은 일과 맞는가"

발달장애 학생이 버스 타고 출근하는 연습을 하는 게임이에요 (React 19 + Vite, 화면 글은 쉬운 해요체, 학생은 글을 거의 안 읽고 소리와 그림을 봐요).
오늘 이런 문제를 하나 찾아 고쳤어요: 학생이 **버스를 잘못 타서** 늦었는데, 회사에 보내는 문자의 정답이 "버스가 늦어져서" 또는 "늦잠을 자서"로 나왔어요. 사실과 다른 말을 배우게 되는 문제예요 (`src/engine/contact.js`의 `lateWhy`, `src/scenes/home/ContactScene.jsx`).

**같은 종류의 문제가 더 있는지** 찾아 주세요. 즉, 화면 글·읽어 주는 말·그림·정답·점수·결과 문장이 그 판에서 실제로 일어난 일과 어긋나는 곳이에요.

## 볼 파일
- `src/App.jsx` (장면 순서, 게임 시계, 오픈월드 하루 끝내기, 연락 장면 끼워 넣기)
- `src/engine/contact.js`, `src/engine/scoring.js`, `src/engine/feedback.js`, `src/engine/homeTrip.js`, `src/engine/homeE2.js`, `src/engine/workTasks.js`, `src/engine/busView.js`, `src/engine/sceneMachines/*.js`
- `src/scenes/home/*.jsx`, `src/scenes/busStop/BusStopScene.jsx`, `src/scenes/busRide/BusRideScene.jsx`, `src/scenes/walk/WalkScene.jsx`, `src/scenes/work/WorkplaceScenes.jsx`, `src/scenes/result/ResultScreen.jsx`, `src/scenes/openWorld/*.jsx`
- `src/data/briefing.js`, `src/data/missions.js`, `src/data/practice.js`, `src/data/world/events.js`

## 이렇게 따라가 보세요
1. 버스를 잘못 탐 / 놓침 / 하차벨을 늦게 누름 / 내릴 곳을 지나침 / 반대 방향 정류장으로 감 → 그다음 장면의 시각, "늦어요" 말, 연락의 까닭, 결과의 별·칭찬 문장이 맞는지
2. 사건이 있는 판(늦잠, 버스 지연, 만원 버스, 잔액 부족, 갑자기 비, 전광판 고장, 정류장 이동, 공사) → 말과 그림이 그 사건과 맞는지, 두 가지가 함께 일어나면 맞는 말인데 틀렸다고 하지 않는지
3. 오픈월드 하루(일찍 옴 / 딱 맞게 / 늦음 / 못 옴 / 퇴근길 실수) → 결과 문장·일한 시간·돈·사장님 말이 서로 맞는지
4. 이어하기(중간에 나갔다 들어옴) 뒤에도 위의 값들이 그대로인지
5. 도움을 받아 해낸 것을 "실수 없이 해냈어요"라고 하지 않는지

## 답하는 방법
- 추측은 빼고, 코드에서 확인한 것만. 문제마다: **파일:줄번호 / 어떻게 하면 생기는지(단계) / 화면에 나오는 말과 실제 / 고치는 방법 한 줄**
- 심각한 것부터, 최대 12개. 확실하지 않으면 "확실하지 않음"이라고 표시
- 이미 고친 `lateWhy`에도 빈틈이 있으면 알려 주세요
- 취향이나 코드 모양 이야기는 쓰지 마세요
