export const SCREEN_HINTS = {
  start: '준비가 되면 출근 연습 시작하기 버튼을 눌러요.',
  studentSelect: ({ selectedName }) =>
    selectedName
      ? `${selectedName} 학생을 선택했어요. 시작 버튼을 눌러요.`
      : '내 이름이 적힌 학생을 눌러요.',
  commuteInfo: ({ targetTime, baseMinutes, waitMinutes, scenarioMinutes }) =>
    `출근 시간은 ${targetTime}입니다. 기본 이동은 ${baseMinutes}분이고, 버스를 기다리는 시간은 ${waitMinutes}분입니다. 출근길에 필요한 시간은 ${scenarioMinutes}분입니다.`,
  aiPlanInput: ({ fieldLabel }) =>
    `${fieldLabel ?? '현재 항목'}을 출근 정보에서 다시 찾아보세요.`,
  aiPlanResult: ({ targetTime, expectedArrivalTime }) =>
    `출근 시간 ${targetTime}보다 먼저, ${expectedArrivalTime}에 도착하는 계획이에요.`,
  eveningPreparation: ({ ready }) =>
    ready
      ? '가방을 먼저 준비하고, 알람을 맞춘 뒤 잠을 자요.'
      : '먼저 출근 계획을 확인해요.',
  eveningBag: ({ weather }) =>
    `오늘은 ${weather} 날씨예요. 필요한 물건을 가방에 넣어요.`,
  alarm: ({ recommended }) =>
    `추천 기상 시각은 ${recommended}이에요. 같은 시각이나 5분 또는 10분 이르게 맞춰요.`,
  wake: '10분 더 자면 실제 현재 시각도 10분 늦어져요.',
  morning: ({ complete }) =>
    complete
      ? '아침 준비를 모두 마쳤어요. 이제 가방을 확인해요.'
      : '아직 하지 않은 활동을 하나씩 눌러요.',
  bag: ({ missingCount }) =>
    missingCount === 0
      ? '필요한 물건을 모두 챙겼어요. 가방을 메고 출발해요.'
      : `빠진 물건 ${missingCount}개만 가져오면 돼요.`,
  commute: '정류장 표지를 향해 이어지는 길을 찾아요.',
  busStop: ({ currentBus, targetBus }) =>
    `지금 온 ${currentBus}번과 내가 탈 ${targetBus}번을 비교해요.`,
  busRide: ({ currentStop, targetStop }) =>
    `현재는 ${currentStop}, 내릴 곳은 ${targetStop}이에요.`,
  destination: '건물 간판에서 본앤하이리를 찾아 이동해요.',
};

export function getScreenHint(screenId, context = {}) {
  const hint = SCREEN_HINTS[screenId];
  return typeof hint === 'function' ? hint(context) : (hint ?? '');
}
