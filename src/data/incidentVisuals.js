import { imageAssets } from './imageAssets.js';
import { bonHighleeScenario } from './scenarios/bonHighlee.js';

const sceneAsset = imageAssets.scenes.arrival;
const targetBusLabel = `${bonHighleeScenario.commute.busNumber}번`;
const targetStopName = bonHighleeScenario.commute.destinationStop.name;

function createIncident({
  icon,
  accent,
  title,
  description,
  mistake,
  correction,
  arrival,
  poses = ['surprised', 'confident', 'joyful'],
  spotlightRegion = 'company-entrance',
  foregroundLayers = [],
  rewardEffect = 'confetti',
}) {
  const beats = [
    { id: 'mistake', label: mistake, icon: 'warning', tone: 'rose' },
    { id: 'correction', label: correction, icon: 'check', tone: 'blue' },
    { id: 'arrival', label: arrival, icon: 'office', tone: 'green' },
  ];

  return {
    sceneAsset,
    studentFrames: poses.map((expression, index) => ({
      pose: index === 0 ? 'standing' : 'walking',
      outfit: 'workwear',
      expression,
    })),
    foregroundLayers,
    spotlightRegion,
    icon,
    accent,
    title,
    description,
    beats,
    tts: `${title}. ${description}`,
    rewardEffect,

    // 이전 결과 컴포넌트와 저장 데이터 복원 호환용 별칭
    expressionSequence: poses,
    highlight: spotlightRegion,
    correctionSteps: beats.map((beat) => beat.label),
  };
}

export const incidentVisuals = {
  wrongBus: createIncident({
    icon: 'bus',
    accent: 'blue',
    title: '버스 번호를 다시 확인했어요',
    description: `다른 버스를 확인한 뒤 ${targetBusLabel}을 찾아 올바르게 탑승했어요.`,
    mistake: '다른 버스 확인',
    correction: `${targetBusLabel} 재확인·탑승`,
    arrival: '본앤하이리 도착',
    spotlightRegion: 'bus-number',
    foregroundLayers: [
      {
        id: 'bus-number',
        label: targetBusLabel,
        icon: 'bus',
        tone: 'blue',
      },
    ],
  }),
  missedBus: createIncident({
    icon: 'clock',
    accent: 'orange',
    title: `다음 ${targetBusLabel}을 기다렸어요`,
    description: `${targetBusLabel}을 놓쳤지만 다음 버스를 기다려 다시 탑승하고 도착했어요.`,
    mistake: `${targetBusLabel} 놓침`,
    correction: '다음 버스 기다림',
    arrival: '탑승·도착',
    spotlightRegion: 'road-and-clock',
    foregroundLayers: [
      { id: 'wait-clock', label: '+10분', icon: 'clock', tone: 'orange' },
    ],
  }),
  earlyAlight: createIncident({
    icon: 'stop',
    accent: 'orange',
    title: '내릴 정류장을 다시 찾았어요',
    description: '이른 정류장에서 내린 뒤 목표 정류장을 다시 확인해 돌아왔어요.',
    mistake: '이른 정류장 하차',
    correction: '목표 정류장 재확인',
    arrival: '올바른 하차·도착',
    spotlightRegion: 'target-stop',
    foregroundLayers: [
      { id: 'early-stop', label: '중앙시장', icon: 'stop', tone: 'rose' },
      {
        id: 'target-stop',
        label: targetStopName,
        icon: 'stop',
        tone: 'green',
      },
    ],
  }),
  missedStop: createIncident({
    icon: 'route',
    accent: 'orange',
    title: '지나친 정류장으로 돌아왔어요',
    description: '목표 정류장을 지나친 뒤 돌아가는 길을 확인하고 올바르게 내렸어요.',
    mistake: '목표 정류장 통과',
    correction: '돌아가는 경로 확인',
    arrival: '올바른 하차·도착',
    spotlightRegion: 'target-stop',
    foregroundLayers: [
      { id: 'return-route', label: '+20분', icon: 'route', tone: 'orange' },
    ],
  }),
  wrongDestination: createIncident({
    icon: 'map',
    accent: 'blue',
    title: '목적지를 다시 찾았어요',
    description: '다른 장소로 이동한 뒤 지도를 다시 확인하고 본앤하이리를 찾았어요.',
    mistake: '다른 장소 이동',
    correction: '지도 재확인',
    arrival: '본앤하이리 도착',
    poses: ['puzzled', 'confident', 'joyful'],
    spotlightRegion: 'company-sign',
    foregroundLayers: [
      { id: 'company-sign', label: '본앤하이리', icon: 'office', tone: 'green' },
    ],
  }),
  wrongDirection: createIncident({
    icon: 'walk',
    accent: 'blue',
    title: '정류장 방향을 다시 찾았어요',
    description: '잘못된 길로 걸은 뒤 표지를 다시 보고 올바른 방향으로 이동했어요.',
    mistake: '잘못된 길 진입',
    correction: '정류장 표지 확인',
    arrival: '올바른 이동·도착',
    poses: ['puzzled', 'confident', 'joyful'],
    spotlightRegion: 'direction-sign',
    foregroundLayers: [
      { id: 'direction-sign', label: '정류장 방향', icon: 'stop', tone: 'blue' },
    ],
  }),
  late: createIncident({
    icon: 'clock',
    accent: 'orange',
    title: '오늘은 조금 늦게 도착했어요',
    description: '필수 행동은 모두 마쳤고 실제 도착 시각이 출근 시각보다 늦었어요.',
    mistake: '행동 시간 확인',
    correction: '계획과 실제 비교',
    arrival: '늦게 도착 완료',
    poses: ['thoughtful', 'calm', 'relieved'],
    spotlightRegion: 'arrival-clock',
    foregroundLayers: [
      { id: 'arrival-clock', label: '실제 도착', icon: 'clock', tone: 'orange' },
    ],
    rewardEffect: 'soft-glow',
  }),
  bagSupplement: createIncident({
    icon: 'bag',
    accent: 'green',
    title: '빠진 준비물을 보완했어요',
    description: '아침에 빠진 물건을 확인하고 가져와 가방을 완성했어요.',
    mistake: '준비물 누락 발견',
    correction: '빠진 물건 가져오기',
    arrival: '가방 완료·도착',
    spotlightRegion: 'open-bag',
    foregroundLayers: [
      { id: 'open-bag', label: '가방 준비 완료', icon: 'bag', tone: 'green' },
    ],
  }),
  success: createIncident({
    icon: 'sparkles',
    accent: 'green',
    title: '계획대로 본앤하이리에 도착했어요',
    description: '출근 정보를 확인하고 시간을 관리해 출근 시각 안에 도착했어요.',
    mistake: '출근 계획 확인',
    correction: '올바르게 이동',
    arrival: '정시 도착',
    poses: ['confident', 'joyful', 'joyful'],
    spotlightRegion: 'company-entrance',
    foregroundLayers: [
      { id: 'company-sign', label: '본앤하이리', icon: 'office', tone: 'green' },
    ],
  }),
  needsPractice: createIncident({
    icon: 'hint',
    accent: 'rose',
    title: '남은 행동을 다시 확인해요',
    description: '필수 행동을 차근차근 완료하면 본앤하이리까지 도착할 수 있어요.',
    mistake: '남은 행동 확인',
    correction: '올바른 행동 연습',
    arrival: '최종 도착 준비',
    poses: ['calm', 'confident', 'relieved'],
    spotlightRegion: 'remaining-task',
    foregroundLayers: [
      { id: 'remaining-task', label: '남은 행동', icon: 'hint', tone: 'rose' },
    ],
    rewardEffect: 'soft-glow',
  }),
};

export const needsPracticeFallbackVisual = incidentVisuals.needsPractice;

export function resolveIncidentVisual(resultType, incidentId) {
  if (resultType === 'needsPractice') {
    return {
      ...incidentVisuals.needsPractice,
      baseScene: incidentVisuals.needsPractice.sceneAsset,
    };
  }

  const incident = incidentVisuals[incidentId] ?? incidentVisuals.success;
  return {
    ...incident,
    baseScene: incident.sceneAsset,
  };
}

export function getIncidentMeta(incidentId) {
  const incident = incidentVisuals[incidentId] ?? incidentVisuals.success;
  return {
    icon: incident.icon,
    title: incident.title,
    description: incident.description,
  };
}
