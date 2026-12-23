import { avatarUrl } from './avatarArt.js';

// 게임 속 어른·친구의 모습: 학생 캐릭터와 같은 그림을 다른 머리·옷으로 (id = data/world/people.js, engine/contact.js)
const LOOK = {
  'bakery-manager': ['fair', 'part', 'darkBrown', 'beige', 'thin'],
  'library-manager': ['light', 'bob', 'black', 'green', 'round'],
  'cafe-manager': ['fair', 'pony', 'brown', 'gray', 'none'],
  'logistics-manager': ['tan', 'short', 'black', 'green', 'none'],
  'mart-manager': ['light', 'part', 'black', 'green', 'square'],
  'laundry-manager': ['fair', 'bob', 'darkBrown', 'sky', 'none'],
  'clean-manager': ['medium', 'curly', 'darkBrown', 'navy', 'none'],
  'center-teacher': ['light', 'long', 'brown', 'pink', 'thin'],
  c_mom: ['light', 'bob', 'brown', 'pink', 'none'],
  c_friend: ['fair', 'curly', 'black', 'sky', 'none'],
  c_teacher: ['fair', 'long', 'black', 'beige', 'round'],
  c_other: ['medium', 'part', 'black', 'navy', 'square'],
  c_center: ['light', 'pony', 'darkBrown', 'gray', 'thin'],
};

export function personUrl(id, pose = 'portrait') {
  const [skin, hair, hairColor, top, glasses] = LOOK[id] ?? LOOK['center-teacher'];
  return avatarUrl({ skin, hair, hairColor, top, glasses }, pose);
}
