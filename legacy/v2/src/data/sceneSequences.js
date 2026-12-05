import { imageAssets } from './imageAssets.js';
import { bonHighleeScenario } from './scenarios/bonHighlee.js';

const targetStopName = bonHighleeScenario.commute.destinationStop.name;

export const sleepSequence = [
  {
    id: 'night',
    title: '밤이 되었어요',
    description: '선택한 학생이 침대에 누워 편안하게 잠들어요.',
    icon: 'moon',
    image: imageAssets.scenes.sleep,
    sceneType: 'sleep-night',
    studentVisual: {
      pose: 'sleeping',
      outfit: 'sleepwear',
      expression: 'calm',
    },
  },
  {
    id: 'dawn',
    title: '새벽이 지나가요',
    description: '학생은 계속 자고 있고 창밖만 조금씩 밝아져요.',
    icon: 'clock',
    image: imageAssets.scenes.sleep,
    sceneType: 'sleep-dawn',
    studentVisual: {
      pose: 'sleeping',
      outfit: 'sleepwear',
      expression: 'calm',
    },
  },
  {
    id: 'morning',
    title: '아침이에요',
    description: '알람이 울릴 시간이 되었어요.',
    icon: 'alarm',
    image: imageAssets.scenes.sleep,
    sceneType: 'sleep-morning',
    studentVisual: {
      pose: 'sleeping',
      outfit: 'sleepwear',
      expression: 'calm',
    },
  },
];

export const morningSceneFrames = {
  shower: {
    icon: 'shower',
    title: '깨끗하게 씻어요',
    description: '욕실로 이동해 샤워를 하고 수건으로 마무리해요.',
    image: imageAssets.scenes.morningShower,
    sceneType: 'activity-shower',
    timeLabel: '+10분',
    studentVisual: {
      pose: 'shampoo',
      outfit: 'sleepwear',
      expression: 'calm',
    },
  },
  breakfast: {
    icon: 'meal',
    title: '아침을 먹어요',
    description: '주방으로 이동해 식탁에 앉아 아침을 먹어요.',
    image: imageAssets.scenes.morningBreakfast,
    sceneType: 'activity-breakfast',
    timeLabel: '+10분',
    studentVisual: {
      pose: 'eating',
      outfit: 'sleepwear',
      expression: 'joyful',
    },
  },
  brushTeeth: {
    icon: 'brush',
    title: '이를 닦아요',
    description: '세면대로 이동해 거울을 보며 이를 닦아요.',
    image: imageAssets.scenes.morningBrush,
    sceneType: 'activity-brush',
    timeLabel: '+5분',
    studentVisual: {
      pose: 'brushing',
      outfit: 'sleepwear',
      expression: 'calm',
    },
  },
  changeClothes: {
    icon: 'clothes',
    title: '출근 옷을 입어요',
    description: '옷장 앞에서 출근할 옷으로 갈아입고 거울을 확인해요.',
    image: imageAssets.scenes.morningClothes,
    sceneType: 'activity-clothes',
    timeLabel: '+5분',
    studentVisual: {
      pose: 'standing',
      outfit: 'workwear',
      expression: 'joyful',
    },
  },
};

export const bagDepartureSequence = [
  {
    image: imageAssets.scenes.morning,
    icon: 'bag',
    title: '가방 지퍼를 닫아요',
    description: '준비물을 확인하고 가방을 닫았어요.',
  },
  {
    image: imageAssets.scenes.morning,
    icon: 'check',
    title: '가방을 멨어요',
    description: '출근 준비가 모두 끝났어요.',
  },
  {
    image: imageAssets.scenes.commuteStart,
    icon: 'walk',
    title: '이제 출발해요',
    description: '버스 정류장을 향해 걸어가요.',
  },
];

export function createBusCorrectionSequence(type, stopName) {
  if (type === 'earlyAlight') {
    return [
      {
        image: imageAssets.scenes.busRide,
        icon: 'warning',
        title: `${stopName}에서 잘못 내렸어요`,
        description: `${targetStopName} 정류장과 이름이 달라요.`,
      },
      {
        image: imageAssets.scenes.busRide,
        icon: 'route',
        title: '목표 정류장을 다시 확인해요',
        description: '돌아가는 버스를 타고 목표 경로로 복귀해요.',
      },
      {
        image: imageAssets.scenes.busRide,
        icon: 'stop',
        title: `${targetStopName}에 다시 도착해요`,
        description: '이번에는 하차벨을 누르고 올바르게 내려요.',
      },
    ];
  }

  return [
    {
      image: imageAssets.scenes.busRide,
      icon: 'warning',
      title: `${targetStopName}을 지나쳤어요`,
      description: '내릴 정류장을 놓쳐 다음 정류장까지 왔어요.',
    },
    {
      image: imageAssets.scenes.busRide,
      icon: 'route',
      title: '돌아가는 길을 확인해요',
      description: '반대 방향 버스로 목표 정류장까지 돌아가요.',
    },
    {
      image: imageAssets.scenes.busRide,
      icon: 'bell',
      title: '하차벨을 다시 준비해요',
      description: `${targetStopName}에서 올바르게 내리면 돼요.`,
    },
  ];
}
