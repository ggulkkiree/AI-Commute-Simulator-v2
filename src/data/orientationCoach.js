/**
 * 처음 배우기 대본 (해봇이 들어와 한마디 → 나감 → 학생이 해 봄. 선생님 2026-12-24)
 *
 * 기준: "글을 못 읽는 학생도 처음 배우기를 혼자 끝까지 할 수 있다."
 *   장면마다 글은 많아야 한 줄, 할 일이나 고를 것은 적어도 하나. 해봇은 '무엇을 할지'만 말하고 답은 말하지 않는다.
 *
 * 구조: coach = { leaveHome, walk, busStop, busRide } — 장면마다 단계(Step) 목록
 * 단계 하나의 차례 (화면은 src/ui/CoachGuide.jsx, 진행은 src/ui/useGuide.js·src/engine/coach.js):
 *   ① bot   해봇이 들어와 message를 말하고 나감 (자세 이름). 없으면 바로 내 차례
 *   ② demo  흰 장갑 손이 target을 눌러 보임 — 처음 해 보는 동작에만
 *   ③ 내 차례: 장면의 진짜 버튼·카드를 누름. glow면 target이 빛남. hold면 고를 때까지 장면 시간이 기다려 줌
 * 필드:
 * - message (40자 이하, 해요체, 한 문장) · levels: 지원 수준별 말 · pic/pics/num: 말풍선 그림(images/cards)·번호판
 * - cards: 해봇이 내는 그림 카드 [{ id, img|num, label, ok, min }] (min: 그 수준부터 나옴 — da < na < ga). 맞으면 'pick:ok', 아니면 'pick:no'
 * - hi: 해봇을 눌러 인사하는 단계 ('bot:hi') · show: 보여 주기만 하고 저절로 넘어가는 단계 ('guide:shown')
 * - when: 이 이벤트가 올 때까지 숨어서 기다림 · advance: { event } 가 오면 다음 단계
 * - skill: 기록·칭찬할 단계 이름 (혼자/도움 몇 칸에서 해냈는지 선생님 기록에 남음)
 * - escalateOn + ladder: 도움 사다리. 못 하고 시간이 지나면 한 칸씩, 틀리게 고르면 마지막 바로 앞 칸(비교)으로.
 *     칸마다 { after(초), message, bot, pic, glow, point, target }. point = 손이 답을 가리킴 (마지막 칸)
 */
import { josa } from '../engine/korean.js';

const spot = (name) => `[data-spot="${name}"]`;

/** 결과 화면에서 돌아볼 그림 (images/cards) — 기록에 남는 내 차례(skill이 있는 단계)마다 하나 */
export const TURN_PIC = {
  'home-1': 'buscard', 'home-2': 'door', 'walk-1': 'walk', 'walk-5': 'wait', 'walk-6': 'cross', 'stop-1': 'number', 'stop-4': 'leave', 'stop-5': 'board', 'stop-6': 'tap',
  'ride-0': 'seat', 'ride-3': 'bell', 'ride-4': 'sit', 'ride-5': 'getoff', 'ride-6': 'buscard',
};

/** 대본 속 이름: 탈 버스 번호(num), 함께 내는 다른 번호(others: 모두에게 · 나부터 · 가부터), 내릴 정류장(stop) */
const NAMES = { num: '200', others: ['510', '300', '201'], stop: '중앙시장' };

const script = ({ num, others, stop }) => ({
  // 우리 집 현관: 인사 → 버스에 필요한 것 고르기 → 문 열기
  leaveHome: [
    {
      id: 'home-hi', bot: 'wave', hi: true, message: '나는 해봇이에요. 나를 눌러 인사해요!',
      target: spot('haebot'), advance: { event: 'bot:hi' },
      ladder: [{ point: true, message: '나를 눌러 봐요.' }],
    },
    {
      id: 'home-1', bot: 'talk', pic: 'bus', message: '버스를 타러 가요. 무엇이 있어야 해요?', skill: '교통카드 챙기기',
      advance: { event: 'home:card' }, escalateOn: ['home:wrong'],
      ladder: [
        { bot: 'talk', pic: 'tap', message: '버스에서 삑! 하고 찍는 거예요.' },
        { point: true, target: spot('home-card'), message: '교통카드예요. 눌러요.' },
      ],
    },
    {
      id: 'home-2', bot: 'point', pic: 'door', message: '이제 나가요. 문을 열어요!', skill: '문 열고 나가기',
      target: spot('home-door'), demo: true, glow: true, advance: { event: 'home:door' },
      ladder: [{ point: true, message: '손잡이를 눌러요.' }],
    },
  ],

  // 정류장까지: 동그라미를 누르며 걷기 → 횡단보도에서 기다릴지 건널지 고르기
  walk: [
    {
      id: 'walk-1', bot: 'point', pic: 'stop', message: '정류장까지 걸어가요. 동그라미를 눌러요.', skill: '길 따라 걷기',
      target: spot('walk-next'), demo: true, glow: true, advance: { event: 'walk:dragStart' },
      ladder: [{ point: true, message: '동그라미를 눌러요.' }],
    },
    {
      id: 'walk-2', advance: { event: 'walk:nearCrossing' }, target: spot('walk-next'),
      ladder: [{ after: 9, glow: true, message: '다음 동그라미를 눌러요.' }, { point: true, message: '여기를 눌러요.' }],
    },
    {
      id: 'walk-5', when: 'walk:nearCrossing', bot: 'talk', pics: ['red', 'green'], message: '횡단보도예요. 신호등을 봐요!', skill: '빨간불에 기다리기',
      advance: { event: 'walk:crossWait' }, escalateOn: ['walk:crossWrong'],
      ladder: [
        { glow: true, target: spot('walk-signal'), message: '무슨 색이에요?' },
        { bot: 'talk', pic: 'red', message: '빨간불이에요. 건너도 될까요?' },
        { point: true, target: spot('cross-wait'), message: '빨간불이에요. 기다려요.' },
      ],
    },
    {
      id: 'walk-6', when: 'walk:crossGreen', skill: '초록불에 건너기',
      advance: { event: 'walk:crossed' }, escalateOn: ['walk:crossLate'],
      ladder: [
        { glow: true, target: spot('walk-signal'), message: '무슨 색이에요?' },
        { point: true, target: spot('cross-go'), message: '초록불이에요. 건너요.' },
      ],
    },
    {
      id: 'walk-7', advance: { event: 'walk:arrived' }, target: spot('walk-next'),
      ladder: [{ after: 7, glow: true, message: '정류장까지 가요. 동그라미를 눌러요.' }, { point: true, message: '여기를 눌러요.' }],
    },
  ],

  // 정류장: 내 버스 번호 찾기 → 다른 버스 보내기 → 내 버스 타기 → 카드 찍기
  busStop: [
    {
      id: 'stop-1', when: 'busStop:sign', hold: true, bot: 'talk', num, message: `내 버스는 ${num}번이에요. ${josa(num, '을/를')} 찾아요!`, skill: '내 버스 번호 알기',
      cards: [
        { id: others[0], num: others[0], label: '' },
        { id: num, num, label: '', ok: true },
        { id: others[1], num: others[1], label: '', min: 'na' },
        { id: others[2], num: others[2], label: '', min: 'ga' },
      ],
      advance: { event: 'pick:ok' }, escalateOn: ['pick:no'],
      ladder: [
        { bot: 'talk', num, message: `${num}! 똑같은 숫자를 골라요.` },
        { point: true, target: spot(`pick-${num}`), message: `이거예요. ${josa(num, '을/를')} 눌러요.` },
      ],
    },
    // 정답을 바로 알려 주지 않기 (선생님 QA 2026-12-09): 스스로 고르게 두고 → 볼 곳 → 비교 → 마지막에 정답
    {
      id: 'stop-4', when: 'busStop:wrongBusDwelling', bot: 'talk', pic: 'number', message: '버스가 왔어요. 내 버스일까요?', skill: '다른 버스 보내기',
      advance: { event: 'busStop:passed' }, escalateOn: ['busStop:wrongChoice'],
      ladder: [
        { glow: true, target: spot('bus-led'), message: '버스 앞 숫자를 봐요.' },
        { bot: 'talk', num, message: `내 버스는 ${num}번이에요. 숫자가 같아요?` },
        { point: true, target: spot('btn-pass'), message: '숫자가 달라요. 보내요.' },
      ],
    },
    {
      id: 'stop-5', when: 'busStop:targetBusDwelling', skill: '내 버스 타기',
      advance: { event: 'busStop:boarding' }, escalateOn: ['busStop:wrongChoice'],
      ladder: [
        { glow: true, target: spot('bus-led'), message: '버스 앞 숫자를 봐요.' },
        { bot: 'talk', num, message: `내 버스는 ${num}번이에요. 숫자가 같아요?` },
        { point: true, target: spot('btn-board'), message: '숫자가 같아요. 타요!' },
      ],
    },
    {
      id: 'stop-6', when: 'busStop:cardReady', bot: 'point', pic: 'tap', message: '카드를 단말기에 대요. 삑!', skill: '탈 때 카드 찍기',
      target: spot('card'), demo: true, glow: true, advance: { event: 'busStop:cardTap' },
      ladder: [{ point: true, message: '카드를 눌러요.' }],
    },
  ],

  // 버스 안: 자리 고르기 → 내릴 곳 듣고 벨 누르기 → 멈출 때까지 앉아 있기 → 내리기
  busRide: [
    {
      id: 'ride-0', when: 'busRide:place', bot: 'talk', pics: ['seat', 'strap'], message: '버스를 탔어요. 어디로 갈까요?', skill: '안전한 자리 고르기',
      advance: { event: 'busRide:placed' }, escalateOn: ['busRide:unsafePlace'],
      ladder: [
        { bot: 'talk', pics: ['seat', 'strap'], message: '앉거나, 손잡이를 꼭 잡아요.' },
        { point: true, target: spot('place-seat'), message: '빈자리에 앉아요.' },
      ],
    },
    {
      id: 'ride-1', when: 'busRide:riding', bot: 'point', pic: 'bell', message: `${stop}에서 내려요. 벨은 이렇게 눌러요.`,
      target: spot('bell'), demo: true, show: true, advance: { event: 'guide:shown' },
    },
    {
      id: 'ride-3', when: 'busRide:thisIsTarget', hold: true, skill: '내릴 곳에서 벨 누르기',
      advance: { event: 'busRide:bellPressed' },
      ladder: [
        { after: 9, glow: true, target: spot('ride-led'), message: '여기는 어디예요? 내릴 곳이에요?' },
        { bot: 'talk', pic: 'getoff', message: `${josa(stop, '이에요/예요')}. 여기서 내려요!` },
        { point: true, target: spot('bell'), message: '빨간 벨을 눌러요.' },
      ],
    },
    {
      id: 'ride-4', when: 'busRide:standTurn', hold: true, skill: '멈출 때까지 앉아 있기',
      advance: { event: 'busRide:sat' }, escalateOn: ['busRide:stoodUp'],
      ladder: [
        { bot: 'talk', pic: 'sit', message: '버스가 아직 움직여요. 일어나도 될까요?' },
        { point: true, target: spot('ride-sit'), message: '멈출 때까지 기다려요.' },
      ],
    },
    {
      id: 'ride-5', when: 'busRide:stopped', skill: '내리기',
      advance: { event: 'busRide:alighting' }, escalateOn: ['busRide:wrongChoice'],
      ladder: [
        { bot: 'talk', pic: 'getoff', message: `${josa(stop, '이에요/예요')}. 내릴까요, 계속 탈까요?` },
        { point: true, target: spot('btn-alight'), message: '내릴 곳이에요. 내려요.' },
      ],
    },
    {
      id: 'ride-6', when: 'busRide:cardReady', skill: '내릴 때 카드 찍기',
      target: spot('door-card'), advance: { event: 'busRide:cardTap' },
      ladder: [{ glow: true, message: '내릴 때도 카드를 찍어요.' }, { point: true, message: '카드를 눌러요.' }],
    },
  ],
});

export const coach = script(NAMES);

/** 선생님이 버스 번호나 정류장 이름을 바꿨으면 그 이름으로 말하는 대본 (names: engine/coach.js coachNames) */
export function coachOf(names) {
  if (JSON.stringify(names) === JSON.stringify(NAMES)) return coach;
  const { busStop, busRide } = script(names);
  return { ...coach, busStop, busRide };
}
