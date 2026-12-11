// 학생이 직접 꾸미는 캐릭터 (2026-12-11, 선생님 요청: 정해진 5명 대신 커스텀)
// 순수 데이터·함수만. 그림은 src/ui/avatarArt.js 가 이 값으로 SVG를 그린다 (종이인형: 부품을 겹침)
// avatar = { skin, hair, hairColor, top, glasses } — 각 값은 아래 선택지 id

export const AVATAR_PARTS = [
  {
    id: 'skin', label: '피부',
    options: [
      { id: 'light', label: '밝은 색', color: '#fde6d4' },
      { id: 'fair', label: '연한 색', color: '#f6d0b1' },
      { id: 'medium', label: '중간 색', color: '#e9b88f' },
      { id: 'tan', label: '구릿빛', color: '#c98f62' },
      { id: 'deep', label: '진한 색', color: '#9a6644' },
    ],
  },
  {
    id: 'hair', label: '머리 모양',
    options: [
      { id: 'short', label: '짧은 머리' },
      { id: 'part', label: '가르마' },
      { id: 'curly', label: '곱슬 머리' },
      { id: 'bob', label: '단발' },
      { id: 'long', label: '긴 머리' },
      { id: 'pony', label: '묶은 머리' },
    ],
  },
  {
    id: 'hairColor', label: '머리색',
    options: [
      { id: 'black', label: '검은색', color: '#2a2320' },
      { id: 'darkBrown', label: '진한 갈색', color: '#4b3224' },
      { id: 'brown', label: '갈색', color: '#7b4d2b' },
      { id: 'lightBrown', label: '밝은 갈색', color: '#a8733f' },
      { id: 'red', label: '붉은 갈색', color: '#80362c' },
    ],
  },
  {
    id: 'top', label: '옷 색',
    options: [
      { id: 'navy', label: '남색', color: '#30497a' },
      { id: 'sky', label: '하늘색', color: '#86bde6' },
      { id: 'green', label: '초록색', color: '#4f9a77' },
      { id: 'beige', label: '베이지', color: '#d7b78a' },
      { id: 'pink', label: '분홍색', color: '#ee9fb3' },
      { id: 'gray', label: '회색', color: '#8b929b' },
    ],
  },
  {
    id: 'glasses', label: '안경',
    options: [
      { id: 'none', label: '안 써요' },
      { id: 'round', label: '동그란 안경' },
      { id: 'square', label: '네모 안경' },
      { id: 'thin', label: '얇은 금테' },
    ],
  },
];

export const AVATAR_PART_IDS = AVATAR_PARTS.map((p) => p.id);

/** 처음 모습 5가지 — 예전 캐릭터 student01~05 와 비슷하게 (저장된 characterId 를 옮길 때 씀) */
export const AVATAR_PRESETS = [
  { skin: 'fair', hair: 'short', hairColor: 'brown', top: 'beige', glasses: 'none' },
  { skin: 'light', hair: 'part', hairColor: 'black', top: 'sky', glasses: 'round' },
  { skin: 'medium', hair: 'curly', hairColor: 'black', top: 'navy', glasses: 'none' },
  { skin: 'fair', hair: 'short', hairColor: 'darkBrown', top: 'gray', glasses: 'square' },
  { skin: 'light', hair: 'long', hairColor: 'darkBrown', top: 'pink', glasses: 'none' },
];

export const OLD_CHARACTER_IDS = ['student01', 'student02', 'student03', 'student04', 'student05'];

/** 예전 characterId(또는 순번)에 맞는 처음 모습 */
export function presetAvatar(characterId, index = 0) {
  const k = OLD_CHARACTER_IDS.indexOf(characterId);
  const i = k >= 0 ? k : ((Number(index) || 0) % AVATAR_PRESETS.length + AVATAR_PRESETS.length) % AVATAR_PRESETS.length;
  return { ...AVATAR_PRESETS[i] };
}

/** 저장 값 고치기: 모르는 값은 fallback(없으면 첫 처음 모습)으로 */
export function normalizeAvatar(a, fallback = AVATAR_PRESETS[0]) {
  const out = {};
  for (const part of AVATAR_PARTS) {
    const ok = part.options.some((o) => o.id === a?.[part.id]);
    const fb = part.options.some((o) => o.id === fallback?.[part.id]) ? fallback[part.id] : part.options[0].id;
    out[part.id] = ok ? a[part.id] : fb;
  }
  return out;
}

/** 부품 하나의 선택지 정보 (색 등) */
export function avatarOption(partId, optionId) {
  const part = AVATAR_PARTS.find((p) => p.id === partId);
  return part?.options.find((o) => o.id === optionId) ?? part?.options[0] ?? null;
}

export const AVATAR_POSES = ['portrait', 'work', 'sleep', 'seated'];
