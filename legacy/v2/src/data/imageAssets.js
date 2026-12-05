export const studentCharacterImages = {
  student01: '/images/characters/student_01_energetic_boy.png',
  student02: '/images/characters/student_02_calm_boy.png',
  student03: '/images/characters/student_03_confident_boy.png',
  student04: '/images/characters/student_04_relaxed_boy.png',
  student05: '/images/characters/student_05_shy_girl.png',
};

export const imageAssets = {
  mascot: {
    guide: '/images/mascot/ai_robot_guide_clean-v1.png',
  },
  scenes: {
    start: '/images/start/start-screen-background-v2.png',
    studentSelect: '/images/scenes/student-select-campus-v3.png',
    commuteInfo: '/images/scenes/commute-info-clean-v2.svg',
    plan: '/images/scenes/plan-route-clean-v2.svg',
    evening: '/images/scenes/evening-bedroom-v3.png',
    sleep: '/images/scenes/sleep-bedroom-v3.png',
    wake: '/images/scenes/wake-bedroom-v3.png',
    morning: '/images/scenes/morning-prep-clean-v1.png',
    morningShower: '/images/scenes/v3/morning-shower-clean-v3.png',
    morningBreakfast: '/images/scenes/v3/morning-breakfast-clean-v3.png',
    morningBrush: '/images/scenes/v3/morning-brush-clean-v3.png',
    morningClothes: '/images/scenes/v3/morning-clothes-clean-v3.png',
    commuteStart: '/images/scenes/commute-start-clean-v2.svg',
    busStop: '/images/scenes/bus-stop-clean-v1.png',
    busRide: '/images/scenes/bus-ride-clean-v1.png',
    destination: '/images/scenes/destination-map-clean-v1.png',
    arrival: '/images/scenes/v3/bon-highlee-arrival-clean-v3.png',
    resultSuccess: '/images/scenes/result-success-clean-v2.svg',
    resultLate: '/images/scenes/result-late-clean-v2.svg',
    resultNeedsPractice: '/images/scenes/result-practice-clean-v2.svg',
  },
  items: {
    교통카드: 'card',
    스마트폰: 'phone',
    물병: 'bottle',
    우산: 'umbrella',
    손선풍기: 'fan',
    겉옷: 'coat',
  },
  activities: {
    shower: 'shower',
    breakfast: 'meal',
    brushTeeth: 'brush',
    changeClothes: 'clothes',
  },
};

export const studentVisualRegistry = Object.fromEntries(
  Object.entries(studentCharacterImages).map(([avatarId, fallback]) => [
    avatarId,
    {
      fallback,
      portrait: `/images/characters/poses/${avatarId}-portrait-v2.png`,
      standing: {
        sleepwear: `/images/characters/poses/${avatarId}-standing-sleepwear-v2.png`,
        workwear: `/images/characters/poses/${avatarId}-standing-workwear-v2.png`,
      },
      sleeping: `/images/characters/poses/v3/${avatarId}-sleeping-v3.png`,
      eating: `/images/characters/poses/v4/${avatarId}-eating-v4.png`,
      brushing: `/images/characters/poses/v4/${avatarId}-brushing-v4.png`,
      shampoo: `/images/characters/poses/v4/${avatarId}-shampoo-v4.png`,
      seated: `/images/characters/poses/${avatarId}-seated-bus-v2.png`,
    },
  ]),
);

export const studentAvatarOptions = [
  { id: 'student01', label: '캐릭터 1', image: studentCharacterImages.student01 },
  { id: 'student02', label: '캐릭터 2', image: studentCharacterImages.student02 },
  { id: 'student03', label: '캐릭터 3', image: studentCharacterImages.student03 },
  { id: 'student04', label: '캐릭터 4', image: studentCharacterImages.student04 },
  { id: 'student05', label: '캐릭터 5', image: studentCharacterImages.student05 },
];

export const DEFAULT_STUDENT_AVATAR_ID = studentAvatarOptions[0].id;

export function getDefaultStudentAvatarId(index = 0) {
  const safeIndex = Number.isInteger(index) && index >= 0 ? index : 0;

  return studentAvatarOptions[safeIndex % studentAvatarOptions.length].id;
}

export function resolveStudentAvatarId(avatarId, fallbackIndex = 0) {
  return studentCharacterImages[avatarId]
    ? avatarId
    : getDefaultStudentAvatarId(fallbackIndex);
}

export function getStudentAvatarImage(avatarId, fallbackIndex = 0) {
  return studentCharacterImages[
    resolveStudentAvatarId(avatarId, fallbackIndex)
  ];
}

export function getStudentVisual(
  avatarId,
  { pose = 'standing', outfit = 'workwear' } = {},
  fallbackIndex = 0,
) {
  const resolvedId = resolveStudentAvatarId(avatarId, fallbackIndex);
  const visual = studentVisualRegistry[resolvedId];
  const resolvedPose = pose === 'walking' ? 'standing' : pose;
  const candidate =
    resolvedPose === 'standing'
      ? visual?.standing?.[outfit] ?? visual?.standing?.workwear
      : visual?.[resolvedPose];

  return candidate ?? visual?.fallback ?? getStudentAvatarImage(resolvedId);
}
