# 작업 요청: 오리엔테이션 코치 대본 데이터 (JS 파일 하나를 통째로 써 주세요)

배경: 특수교육대상 전공과(성인) 학생용 출근 시뮬레이터 v3. 태블릿 터치, 모든 문구는 음성으로도 읽음, 성인 해요체(유아 말투 금지), 한 문장 20자 안팎. 오리엔테이션 = 실패 없는 따라 하기: 화면이 어두워지고 지금 눌러야 할 곳만 밝게(스포트라이트). 엉뚱한 곳을 누르면 반응 없음 + 2초 뒤 한 번 부드럽게 재안내.

오리엔테이션 판 = 튜토리얼 지도(교차로 1개)에서 집 → 정류장 걷기 → 정류장(버스 2대 중 200번 타기) → 버스 안(내릴 곳에서 하차벨 → 완전히 멈추면 뒷문 카드) → 끝.

## 장면이 알려 주는 이벤트 (코치 단계가 기다릴 수 있는 것)
- 걷기: `walk:start`, `walk:dragStart`(손가락으로 끌기 시작), `walk:tapNode`(누르며 걷기에서 동그라미 누름), `walk:nearCrossing`(횡단보도 앞 도착), `walk:crossed`, `walk:nearStop`, `walk:arrived`
- 정류장: `busStop:sign`(정류장 표지 보임), `busStop:approaching`, `busStop:dwelling`(버스 정차, 타기/보내기 고를 때), `busStop:wrongBusDwelling`, `busStop:targetBusDwelling`, `busStop:cardTap`, `busStop:boarded`
- 버스 안: `busRide:riding`, `busRide:nextIsTarget`(다음 정류장이 내릴 곳), `busRide:thisIsTarget`(이번 정류장이 내릴 곳 → 벨 누를 때), `busRide:bellPressed`, `busRide:stopped`(완전히 멈춤), `busRide:cardTap`, `busRide:alighted`

## 밝게 할 수 있는 대상 (CSS 선택자, data-spot 속성)
- 걷기: `[data-spot="walk-target"]`(목적지 정류장 동그라미), `[data-spot="walk-me"]`(캐릭터), `[data-spot="walk-signal"]`(큰 신호등 위젯), `[data-spot="walk-goal"]`(왼쪽 아래 목적지 카드), `[data-spot="walk-mode"]`(조작 바꾸기 버튼)
- 정류장: `[data-spot="stop-sign"]`(정류장 표지판: 이름·방면), `[data-spot="stop-bit"]`(도착 안내 전광판), `[data-spot="bus-led"]`(버스 앞 번호+종점 전광판), `[data-spot="btn-board"]`(이 버스 타기), `[data-spot="btn-pass"]`(이 버스 보내기), `[data-spot="card"]`(교통카드)
- 버스 안: `[data-spot="ride-led"]`(이번/다음 정류장 전광판), `[data-spot="bell"]`(하차벨), `[data-spot="door-card"]`(뒷문 카드 단말기)
- 공통: `[data-spot="hud-repeat"]`(다시 듣기), `[data-spot="hud-hint"]`(힌트)

## 써 줄 파일: `src/data/orientationCoach.js`
```js
// 형식 예
export const coach = {
  walk: [
    { id: 'walk-1', target: '[data-spot="walk-target"]', message: '여기가 가야 할 정류장이에요.', advance: { tap: true } },          // 화면 아무 곳이나 누르면 다음
    { id: 'walk-2', target: '[data-spot="walk-me"]', message: '나를 손가락으로 끌어 걸어요.', advance: { event: 'walk:dragStart' }, block: false }, // block:false = 지도는 계속 조작 가능, 말풍선만
    ...
  ],
  busStop: [...],
  busRide: [...],
};
// 수준별 차이: 문장 뒤에 { da: '더 쉬운 말' } 처럼 덮어쓰기 가능
```
규칙:
- 각 단계: `id`, `target`(선택자, 없으면 null = 화면 전체 어둡게 없이 말풍선만), `message`(20자 안팎), `advance`(`{ tap: true }` 또는 `{ event: '...' }`), `block`(true면 대상 말고 못 누름, false면 말풍선만), 선택 `levels: { da: '...', na: '...' }`(지원 수준별 다른 문구).
- 장면별 4~8단계, 너무 길지 않게(오리엔테이션 전체 3~4분).
- 정류장: 먼저 오는 버스가 200번이 아닐 수 있음 → `busStop:wrongBusDwelling`이면 '보내기'를, `busStop:targetBusDwelling`이면 '타기'를 밝히는 갈래 단계를 넣어 주세요(`when: 'busStop:wrongBusDwelling'` 같은 조건 필드).
- 버스 안: 다음 정류장이 내릴 곳일 때 "아직이에요, 기다려요", 이번 정류장이 내릴 곳이면 벨, 멈추기 전에는 "멈출 때까지 기다려요".
- 파일 맨 위에 한국어 주석으로 형식 설명.
- 답에는 **파일 전체 코드만** ```js 블록 하나로 주고, 그 아래에 짧게 설계 의도 5줄 이내.
