export const SUPPORT_PROFILES = {
  ga: {
    id: 'ga',
    aiFields: [
      'arrivalTime',
      'startStopId',
      'destinationStopId',
      'busNumber',
      'travelMinutes',
      'boardingTime',
    ],
    hintAfterAttempts: 2,
    revealAfterAttempts: 3,
    choiceLimit: 4,
    directAiFields: [
      'arrivalTime',
      'busNumber',
      'travelMinutes',
      'boardingTime',
    ],
    destinationChoiceCount: 4,
    bagDistractorCount: 2,
    ttsCore: false,
    autoCompleteBag: false,
    alarm: {
      mode: 'direct',
      rangeBeforeMinutes: 30,
      rangeAfterMinutes: 30,
      stepMinutes: 5,
      allowedEarlyMinutes: 10,
    },
    bus: {
      autoTts: false,
      pauseOnHint: false,
      emphasizeNextStop: false,
    },
  },
  na: {
    id: 'na',
    aiFields: [
      'arrivalTime',
      'destinationStopId',
      'busNumber',
      'travelMinutes',
    ],
    hintAfterAttempts: 1,
    revealAfterAttempts: 2,
    choiceLimit: 3,
    directAiFields: ['travelMinutes'],
    destinationChoiceCount: 3,
    bagDistractorCount: 1,
    ttsCore: false,
    autoCompleteBag: false,
    alarm: {
      mode: 'direct',
      rangeBeforeMinutes: 10,
      rangeAfterMinutes: 10,
      stepMinutes: 5,
      allowedEarlyMinutes: 10,
    },
    bus: {
      autoTts: false,
      pauseOnHint: true,
      emphasizeNextStop: true,
    },
  },
  da: {
    id: 'da',
    aiFields: ['arrivalTime', 'destinationStopId', 'busNumber'],
    hintAfterAttempts: 0,
    revealAfterAttempts: 1,
    choiceLimit: 2,
    directAiFields: [],
    destinationChoiceCount: 2,
    bagDistractorCount: 0,
    ttsCore: true,
    autoCompleteBag: true,
    alarm: {
      mode: 'candidates',
      candidateOffsets: [-10, 0, 10],
      rangeBeforeMinutes: 10,
      rangeAfterMinutes: 10,
      stepMinutes: 5,
      allowedEarlyMinutes: 10,
    },
    bus: {
      autoTts: true,
      pauseOnHint: true,
      emphasizeNextStop: true,
    },
  },
};

export function getSupportProfile(level) {
  return SUPPORT_PROFILES[level] ?? SUPPORT_PROFILES.na;
}

export function getHintLevel(profile, incorrectAttempts = 0) {
  if (incorrectAttempts >= profile.revealAfterAttempts) return 2;
  if (incorrectAttempts >= profile.hintAfterAttempts) return 1;
  return 0;
}
