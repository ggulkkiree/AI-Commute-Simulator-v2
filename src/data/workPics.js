// 회사에서 쓰는 그림표: 이름 → 그림. 그린 그림이 있으면 img(images/cards)·item(images/items), 없으면 emoji
// 그림을 새로 그리면 여기 한 줄만 바꾸면 된다
const TIDY = { // label = 카드에 쓰는 한 낱말 (읽어 주는 말은 엔진의 긴 이름)
  'wash-tools': { emoji: '🧼', label: '도구 씻기' }, 'wash-cups': { emoji: '🧼', label: '컵 씻기' }, 'wash-mop': { emoji: '🧼', label: '걸레 빨기' },
  'remove-apron': { item: 'apron', label: '앞치마 벗기' }, 'remove-gloves': { item: 'work-gloves', label: '장갑 벗기' }, 'return-tag': { item: 'name-tag', label: '이름표 두기' },
  'wipe-desk': { img: 'tidy', label: '닦기' }, 'wipe-counter': { img: 'tidy', label: '닦기' }, 'wipe-table': { img: 'tidy', label: '닦기' }, 'front-shelf': { img: 'tidy', label: '닦기' }, 'clean-seat': { img: 'tidy', label: '닦기' },
  'return-cart': { emoji: '🛒', label: '제자리' }, 'sort-books': { emoji: '📚', label: '책 정리' }, 'tidy-seat': { emoji: '🪑', label: '의자 넣기' }, 'stack-boxes': { emoji: '📦', label: '상자 정리' }, 'store-scanner': { emoji: '🔦', label: '장비 두기' },
  'empty-basket': { emoji: '🧺', label: '바구니' }, 'store-tools': { emoji: '🧹', label: '도구 두기' }, 'put-away-tools': { emoji: '🧰', label: '도구 정리' }, 'check-belongings': { item: 'bag', label: '내 물건' },
  'skip-tidy': { img: 'door', label: '그냥 가요' },
};
export const TIDY_PIC = (id) => TIDY[id] ?? { img: 'tidy' };

const THING = {
  컵: { emoji: '🥤' }, 얼음: { emoji: '🧊' }, 커피: { emoji: '☕' }, 물: { emoji: '💧' }, 우유: { emoji: '🥛' }, 두유: { emoji: '🫘' }, 시럽: { emoji: '🍯' },
};
/** 일감 그림: 이름으로 찾고, 없으면 엔진이 준 아이콘 */
export const WORK_PIC = (name, icon) => THING[name] ?? { emoji: icon ?? '📦' };

const BREAD = { 'white-bread': '🍞', croissant: '🥐', bagel: '🥯', muffin: '🧁', scone: '🍪' };
export const breadPic = (typeId) => ({ emoji: BREAD[typeId] ?? '🍞' });
