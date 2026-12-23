import { avatarUrl } from './avatarArt.js';

const URL0 = import.meta.env?.BASE_URL ?? '/';
// 담당자: 일터 옷을 입은 어른을 따로 그림 — 학생 캐릭터와 헷갈리지 않게 (2026-12-24, scripts/avatar/cut_people.py)
const DRAWN = new Set(['bakery-manager', 'library-manager', 'cafe-manager', 'logistics-manager', 'mart-manager', 'laundry-manager', 'clean-manager', 'center-teacher']);
// 그 밖의 사람: 학생 캐릭터와 같은 그림을 다른 머리·옷으로 (id = data/world/people.js, engine/contact.js)
const LOOK = {
  c_mom: ['light', 'bob', 'brown', 'pink', 'none'],
  c_friend: ['fair', 'curly', 'black', 'sky', 'none'],
  c_teacher: ['fair', 'long', 'black', 'green', 'none'],
  c_other: ['tan', 'short', 'brown', 'navy', 'none'],
  c_center: ['light', 'pony', 'darkBrown', 'gray', 'thin'],
};

export function personUrl(id, pose = 'portrait') {
  const known = LOOK[id];
  if (!known) return `${URL0}images/people/${DRAWN.has(id) ? id : 'center-teacher'}${pose === 'portrait' ? '-face' : ''}.webp`;
  const [skin, hair, hairColor, top, glasses] = known;
  return avatarUrl({ skin, hair, hairColor, top, glasses }, pose);
}
