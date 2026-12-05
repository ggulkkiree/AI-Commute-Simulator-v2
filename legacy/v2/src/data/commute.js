import {
  bonHighleeScenario,
  getBusSegmentMinutes,
} from './scenarios/bonHighlee.js';

const destinationStop = bonHighleeScenario.commute.destinationStop;

export const commuteConfig = {
  scenarioId: 'bonHighlee',
  companyName: bonHighleeScenario.companyName,
  destinationName: bonHighleeScenario.destinationName,
  targetArrivalTimes: bonHighleeScenario.targetArrivalTimes,
  defaultTargetArrivalTime: bonHighleeScenario.defaultTargetArrivalTime,
  busNumber: bonHighleeScenario.commute.busNumber,
  wrongBusNumbers: bonHighleeScenario.commute.arrivingBuses.filter(
    (busNumber) => busNumber !== bonHighleeScenario.commute.busNumber,
  ),
  startStop: bonHighleeScenario.commute.startStop.name,
  destinationStop: destinationStop.name,
  stopList: bonHighleeScenario.commute.stops.map((stop) => stop.name),
  estimatedWalkMinutes:
    bonHighleeScenario.commute.durations.walkToStop +
    bonHighleeScenario.commute.durations.walkToDestination,
  estimatedBusMinutes:
    getBusSegmentMinutes('home-front', 'market') +
    getBusSegmentMinutes('market', destinationStop.id),
  weatherOptions: bonHighleeScenario.weatherOptions,
};
