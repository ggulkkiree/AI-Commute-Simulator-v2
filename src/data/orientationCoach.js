/**
 * 오리엔테이션 코치 대본 데이터 (`src/data/orientationCoach.js`)
 *
 * 구조:
 *   coach = { leaveHome: Step[], walk: Step[], busStop: Step[], busRide: Step[] }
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
 * - ladder (선택): 도움 사다리(최소→최대 촉구). 처음 문구는 묻기만 하고, after초 동안 못 하거나
 *     escalateOn 이벤트(틀린 선택)가 오면 한 칸씩 더 분명하게: [{ after, message, levels, target, block }]. 마지막 칸 = 정답 알려 주기
 */

export const coach = {
  // 우리 집 현관 (2026-12-23): 첫 화면에서 '밝은 곳 누르기'를 두 번 해 보고 나감
  leaveHome: [
    {
      id: 'home-1',
      target: '[data-spot="home-card"]',
      message: '버스를 타려면 교통카드가 있어야 해요. 눌러서 챙겨요.',
      advance: { event: 'home:card' },
      block: true,
      levels: {
        na: '교통카드를 눌러서 챙겨요.',
        da: '교통카드를 눌러요.',
      },
    },
    {
      id: 'home-2',
      target: '[data-spot="home-door"]',
      message: '이제 문손잡이를 눌러서 문을 열어요.',
      advance: { event: 'home:door' },
      block: true,
      levels: {
        na: '문손잡이를 눌러요.',
        da: '문손잡이를 눌러요.',
      },
    },
    {
      id: 'home-3',
      target: null,
      message: '밖으로 나가요. 정류장으로 가요.',
      advance: { event: 'home:left' },
      block: false,
      levels: {
        da: '밖으로 나가요.',
      },
    },
  ],

  // 3자 검토(2026-12-10): 첫 안내는 나 → 갈 곳 → 직접 한 번 움직이기. '다음'만 누르다 끝나지 않게, 설명 단계는 둘만
  walk: [
    {
      id: 'walk-0',
      target: '[data-spot="walk-me"]',
      message: '여기가 나예요. 지금 집 앞이에요.',
      advance: { tap: true },
      block: true,
      levels: {
        da: '여기가 나예요.',
      },
    },
    {
      id: 'walk-1',
      target: '[data-spot="walk-target"]',
      keep: ['[data-spot="walk-me"]'], // 갈 곳을 밝힐 때도 '나'는 보이게 (어디서 어디로 가는지)
      message: '여기가 가야 할 정류장이에요.',
      advance: { tap: true },
      block: true,
      levels: {
        da: '저기가 정류장이에요.',
      },
    },
    {
      id: 'walk-4',
      target: '[data-spot="walk-me"]',
      levelTargets: { da: '[data-spot="walk-taps"]' }, // 다 = 누를 점을 밝힘
      keep: ['[data-spot="walk-target"]', '[data-spot="walk-me"]'],
      message: '나를 손가락으로 끌어서 정류장 쪽으로 걸어요.',
      advance: { event: 'walk:dragStart' }, // 누르며 걷기(tapNode)로도 통과
      block: false,
      levels: {
        na: '나를 길을 따라 끌어 봐요.',
        da: '길 위의 하얀 점을 눌러요. 그쪽으로 걸어가요.', // 다 수준은 '누르며 걷기'로 시작 (QA 2026-12-09: 끌라고 하면 맞지 않음)
      },
    },
    // 선생님 QA(2026-12-09): 스포트라이트가 나오면 게임이 잠깐 멈춰야 — 횡단보도 앞에서 멈추고 신호등을 먼저 보게 한 뒤([다음]) 건너기
    {
      id: 'walk-5',
      when: 'walk:nearCrossing',
      target: '[data-spot="walk-signal"]',
      message: '횡단보도예요. 잠깐 멈춰요. 여기 신호등을 봐요.',
      advance: { tap: true },
      block: true,
      levels: {
        na: '횡단보도예요. 잠깐! 신호등을 봐요.',
        da: '잠깐! 신호등을 봐요.',
      },
    },
    {
      id: 'walk-5b',
      target: '[data-spot="walk-signal"]',
      message: '빨간불이면 기다려요. 초록불이 되면 건너요.',
      advance: { event: 'walk:crossed' },
      block: false,
      levels: {
        na: '빨간불은 기다려요. 초록불에 건너요.',
        da: '초록불에 건너요.',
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
    // 선생님 QA(2026-12-09): 정답을 바로 알려 주지 않기 — 먼저 스스로 고르게 묻고(두 버튼 다 열림),
    // 못 하거나 틀리면 한 칸씩: 볼 곳 → 비교 → 마지막에 정답
    {
      id: 'stop-4',
      when: 'busStop:wrongBusDwelling',
      target: '[data-spot="bus-choice"]',
      keep: ['[data-spot="bus-led"]'], // 버스 번호는 고를 때도 밝게
      message: '버스가 섰어요. 내 버스일까요? 골라서 눌러 봐요.',
      advance: { event: 'busStop:passed' }, // 보내기를 누르면 바로 다음으로 (M6 결과 검토)
      block: true,
      levels: {
        na: '버스가 섰어요. 탈까요, 보낼까요?',
        da: '내 버스일까요? 눌러 봐요.',
      },
      escalateOn: ['busStop:wrongChoice'],
      ladder: [
        { after: 8, target: '[data-spot="bus-led"]', block: false, message: '버스 앞 숫자를 봐요. 몇 번이에요?', levels: { da: '버스 앞 숫자를 봐요.' } },
        { after: 8, target: '[data-spot="bus-choice"]', block: true, message: '내 버스는 200번이에요. 이 버스도 200번이에요?', levels: { da: '200번이에요? 아니에요?' } },
        { target: '[data-spot="btn-pass"]', block: true, message: '200번이 아니에요. 보내요를 눌러요.', levels: { da: '아니에요. 보내요를 눌러요.' } },
      ],
    },
    {
      id: 'stop-5',
      when: 'busStop:targetBusDwelling',
      target: '[data-spot="bus-choice"]',
      keep: ['[data-spot="bus-led"]'], // 버스 번호는 고를 때도 밝게
      message: '버스가 섰어요. 내 버스일까요? 골라서 눌러 봐요.',
      advance: { event: 'busStop:boarding' }, // 타요를 눌러 카드 찍기로 넘어가면
      block: true,
      levels: {
        na: '버스가 섰어요. 탈까요, 보낼까요?',
        da: '내 버스일까요? 눌러 봐요.',
      },
      escalateOn: ['busStop:wrongChoice'],
      ladder: [
        { after: 8, target: '[data-spot="bus-led"]', block: false, message: '버스 앞 숫자를 봐요. 몇 번이에요?', levels: { da: '버스 앞 숫자를 봐요.' } },
        { after: 8, target: '[data-spot="bus-choice"]', block: true, message: '내 버스는 200번이에요. 이 버스도 200번이에요?', levels: { da: '200번이에요? 아니에요?' } },
        { target: '[data-spot="btn-board"]', block: true, message: '200번이에요. 타요를 눌러요.', levels: { da: '200번이에요. 타요를 눌러요.' } },
      ],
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
      message: '위쪽 화면에서 지금 정류장 이름을 봐요.',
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
      block: false, // 기다리는 단계는 어둡게 막지 않음 (누르는 단계와 구분 — M6 결과 검토)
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
