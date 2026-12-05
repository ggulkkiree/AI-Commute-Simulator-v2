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
      advance: { tap: true },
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
      advance: { tap: true },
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

**설계 의도**
- 걷기 6단계·정류장 7단계·버스 안 6단계(총 19단계)로 구성해 3~4분 안에 핵심 동선과 `다시 듣기` 사용법까지 익히도록 조절했습니다.
- 이동·대기 구간은 `block: false`로 화면 조작을 열어 두고, 버튼 선택과 미리 벨 누르기 방지(`ride-2`) 구간은 `block: true`로 실패 없는 따라 하기를 보장했습니다.
- 정류장 갈래(`stop-4`/`stop-5`)에 `when` 조건을 두어 200번이 먼저 오든 나중에 오든 자연스럽게 분기되며, 앞 단계 `advance` 이벤트와 다음 단계 `when` 이벤트가 중복 대기하지 않게 연결했습니다.
- 모든 문구는 성인 해요체·20자 안팎의 짧은 구어체로 작성해 음성 낭독 호흡을 맞추고, `levels.na`/`levels.da`로 갈수록 추상어를 줄이고 직접 행동 지시만 남겼습니다.
