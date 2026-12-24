# 버스 창밖 코드 검사: "창밖의 건물 = 안내판의 그림 = 읽어 주는 말"

발달장애 학생이 버스 타고 출근하는 연습을 하는 게임이에요 (React 19 + three.js 없이 2D로 그리는 버스 안 장면). 학생은 글을 거의 안 읽어요. 그래서 **안내판의 작은 건물 그림**과 **창밖에 보이는 건물**이 같아야 어디인지 알 수 있어요.
오늘 창밖을 새로 만들었어요. 전에는 건물이 정류장과 상관없이 돌아가며 나왔어요 (중앙시장에 다 왔는데 창밖에는 약국).

## 볼 파일
- `src/scenes/busRide/useStreet.js` (연습 버스: 달리다가 정류장을 저 앞에 놓고 그 앞에 섬)
- `src/engine/busView.js` (길·정류장·건물 계산), `src/scenes/busRide/BusCabin.jsx` (그리기), `src/scenes/busRide/BusRideScene.jsx` (장면·타이머·말)
- `src/engine/sceneMachines/busRide.js`, `src/engine/sceneTimer.js`, `src/ui/useSceneTimer.js`
- `src/scenes/openWorld/BusRide.jsx` (오픈월드 버스), `src/scenes/busRide/PlaceChoice.jsx`, `src/scenes/home/ContactScene.jsx` (버스에 서서 연락하는 장면)
- `tests/engine/busView.test.js`

## 찾아 주세요
1. **안 맞는 순간**: 창밖 건물·이름판 / 안내판 / 읽어 주는 말이 서로 다른 정류장을 가리키는 때. 특히 벨을 막 누른 때, 지나가기 바로 전에 벨을 누른 때, 벨을 잘못 누르고 계속 탈 때, 내릴 곳을 두 정류장 지나쳐 저절로 설 때, 종점, 이어하기(중간에 나갔다 들어옴), 시간 제한 없음(`unlimited`), 도움을 받아 시간이 늘어난 때
2. **멈춤과 섞일 때**: 잠시 쉬기(`paused`), 해봇이 말하는 동안, 다른 창에 갔다 와서 `requestAnimationFrame`이 오래 멈췄다 돌아온 때 → 버스가 정류장을 지나쳐 서거나, 아직 움직이는데 문이 열리거나, 영영 안 서는 경우
3. **움직임 줄이기**(`prefers-reduced-motion`, `.stage--reduce-motion`): 그림이 한 번도 안 그려지거나 지난 정류장이 남아 있는 경우
4. **느린 태블릿**: 프레임마다 새로 만드는 배열·그림 요소가 쌓이는 곳, 끝없이 커지는 목록
5. 시험(`busView.test.js`)이 놓치고 있는 중요한 규칙

## 답하는 방법
- 추측은 빼고 코드에서 확인한 것만. 문제마다: **파일:줄번호 / 어떻게 하면 생기는지(단계) / 화면에 보이는 것과 맞는 것 / 고치는 방법 한 줄**
- 심각한 것부터, 최대 8개. 확실하지 않으면 "확실하지 않음"이라고 표시
- 문제가 없으면 없다고 쓰세요. 취향이나 코드 모양 이야기는 쓰지 마세요
