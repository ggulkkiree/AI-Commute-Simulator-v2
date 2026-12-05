import {
  formatMinutesAsTime,
  parseTimeToMinutes,
} from '../../utils/time.js';

const startStop = {
  id: 'home-front',
  name: '우리 집 앞 정류장',
};

const destinationStop = {
  id: 'bon-highlee-front',
  name: '본앤하이리 앞',
  legacyNames: ['본하이리 정류장'],
};

const stops = [
  startStop,
  { id: 'market', name: '중앙시장' },
  destinationStop,
  { id: 'next', name: '다음 정류장' },
];

const requiredItemsByWeather = {
  맑음: ['교통카드', '스마트폰', '물병'],
  비: ['교통카드', '스마트폰', '물병', '우산'],
  더움: ['교통카드', '스마트폰', '물병', '손선풍기'],
  추움: ['교통카드', '스마트폰', '물병', '겉옷'],
};

export const bonHighleeScenario = {
  id: 'bonHighlee',
  title: '본앤하이리',
  companyName: '본앤하이리',
  destinationName: '본앤하이리',
  targetArrivalTimes: ['09:00', '10:00', '13:00'],
  defaultTargetArrivalTime: '10:00',
  weatherOptions: ['맑음', '비', '더움', '추움'],
  commute: {
    startStop,
    destinationStop,
    stops,
    busNumber: '200',
    arrivingBuses: ['999', '119', '200'],
    busStopIntervalSeconds: 10,
    durations: {
      morningPreparation: 30,
      walkToStop: 10,
      wrongBusWait: 5,
      missedTargetBusWait: 10,
      busSegments: {
        'home-front:market': 10,
        'market:bon-highlee-front': 15,
        'bon-highlee-front:next': 10,
      },
      walkToDestination: 10,
      wrongDirectionWalk: 5,
      earlyAlightRecovery: 10,
      missedTargetRecovery: 20,
      wrongDestinationWalk: 5,
      bagSupplement: 5,
      wakeUpDelay: 10,
      arrivalBuffer: 5,
    },
  },
  requiredItemsByWeather,
};

export function getRequiredItemsForWeather(weather) {
  return (
    bonHighleeScenario.requiredItemsByWeather[weather] ??
    bonHighleeScenario.requiredItemsByWeather.맑음
  );
}

export function getBusSegmentMinutes(fromStopId, toStopId) {
  const key = `${fromStopId}:${toStopId}`;
  return bonHighleeScenario.commute.durations.busSegments[key] ?? 0;
}

export function getBusJourneyMinutes(fromStopId, toStopId) {
  const stopList = bonHighleeScenario.commute.stops;
  const fromIndex = stopList.findIndex((stop) => stop.id === fromStopId);
  const toIndex = stopList.findIndex((stop) => stop.id === toStopId);

  if (fromIndex < 0 || toIndex < 0 || fromIndex >= toIndex) {
    return 0;
  }

  let totalMinutes = 0;
  for (let index = fromIndex; index < toIndex; index += 1) {
    totalMinutes += getBusSegmentMinutes(
      stopList[index].id,
      stopList[index + 1].id,
    );
  }
  return totalMinutes;
}

export function calculateCommutePlan(input = {}) {
  const arrivalTime =
    input.arrivalTime ?? bonHighleeScenario.defaultTargetArrivalTime;
  const durations = bonHighleeScenario.commute.durations;
  const learningWaitMinutes =
    (bonHighleeScenario.commute.arrivingBuses.length - 1) *
    durations.wrongBusWait;
  const busMinutes = getBusJourneyMinutes(startStop.id, destinationStop.id);
  const baseTravelMinutes =
    durations.walkToStop +
    busMinutes +
    durations.walkToDestination;
  const scenarioTravelMinutes = baseTravelMinutes + learningWaitMinutes;
  const targetMinutes = parseTimeToMinutes(arrivalTime);
  const expectedArrivalMinutes = targetMinutes - durations.arrivalBuffer;
  const leaveHomeMinutes = expectedArrivalMinutes - scenarioTravelMinutes;
  const boardingMinutes =
    leaveHomeMinutes + durations.walkToStop + learningWaitMinutes;
  const wakeUpMinutes =
    leaveHomeMinutes - durations.morningPreparation;

  return {
    recommendedWakeUpTime: formatMinutesAsTime(wakeUpMinutes),
    recommendedLeaveHomeTime: formatMinutesAsTime(leaveHomeMinutes),
    recommendedBoardingTime: formatMinutesAsTime(boardingMinutes),
    busNumber: bonHighleeScenario.commute.busNumber,
    expectedArrivalTime: formatMinutesAsTime(expectedArrivalMinutes),
    baseTravelMinutes,
    learningWaitMinutes,
    scenarioTravelMinutes,
    travelMinutes: scenarioTravelMinutes,
    busMinutes,
    walkToStopMinutes: durations.walkToStop,
    walkToDestinationMinutes: durations.walkToDestination,
    startStopId: startStop.id,
    startStopName: startStop.name,
    destinationStopId: destinationStop.id,
    destinationStopName: destinationStop.name,
    requiredItems: getRequiredItemsForWeather(input.weather),
    weather: input.weather ?? '맑음',
  };
}

export function isBonHighleeDestinationStop({ stopId, stopName } = {}) {
  if (stopId) {
    return stopId === destinationStop.id;
  }

  return (
    stopName === destinationStop.name ||
    destinationStop.legacyNames.includes(stopName)
  );
}

export function getBonHighleeStopDisplayName({ stopId, stopName } = {}) {
  return isBonHighleeDestinationStop({ stopId, stopName })
    ? destinationStop.name
    : stopName;
}
