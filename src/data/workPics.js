// 회사에서 쓰는 그림표: 이름 → 그림. 그린 그림이 있으면 img(images/cards)·item(images/items), 없으면 emoji
// 그림을 새로 그리면 여기 한 줄만 바꾸면 된다 (그림 자르기: scripts/avatar/cut_cards.py)
const TIDY = { // label = 카드에 쓰는 한 낱말 (읽어 주는 말은 엔진의 긴 이름)
  'wash-tools': { img: 'wash-tools', label: '도구 씻기' }, 'wash-cups': { img: 'wash-cups', label: '컵 씻기' }, 'wash-mop': { img: 'wash-mop', label: '걸레 빨기' },
  'remove-apron': { img: 'apron-off', label: '앞치마 벗기' }, 'remove-gloves': { img: 'gloves-off', label: '장갑 벗기' }, 'return-tag': { img: 'put-badge', label: '이름표 두기' },
  'wipe-desk': { img: 'tidy', label: '닦기' }, 'wipe-counter': { img: 'tidy', label: '닦기' }, 'wipe-table': { img: 'tidy', label: '닦기' }, 'front-shelf': { img: 'tidy', label: '닦기' }, 'clean-seat': { img: 'tidy', label: '닦기' },
  'return-cart': { img: 'cart', label: '제자리' }, 'sort-books': { img: 'sort-books', label: '책 정리' }, 'tidy-seat': { img: 'tidy-seat', label: '의자 넣기' }, 'stack-boxes': { img: 'boxes', label: '상자 정리' }, 'store-scanner': { img: 'store-tools', label: '장비 두기' },
  'empty-basket': { img: 'basket', label: '바구니' }, 'store-tools': { img: 'store-tools', label: '도구 두기' }, 'put-away-tools': { img: 'store-tools', label: '도구 정리' }, 'check-belongings': { item: 'bag', label: '내 물건' },
  'skip-tidy': { img: 'skip-tidy', label: '그냥 가요' },
};
export const TIDY_PIC = (id) => TIDY[id] ?? { img: 'tidy' };

const THING = { // 종류 이름(과일·윗옷 …) = 여러 개가 함께 있는 그림, 물건 이름 = 하나만 있는 그림
  컵: { img: 'cup' }, 얼음: { img: 'ice' }, 커피: { img: 'coffee' }, 물: { img: 'pour-water' }, 두유: { img: 'soymilk' }, 시럽: { img: 'syrup' },
  '안내판 세우기': { img: 'sign' }, '쓰레기 줍기': { img: 'pick-trash' }, '빗자루로 쓸기': { img: 'sweep' }, '걸레로 닦기': { img: 'mop' }, '세제 뿌리기': { img: 'spray' }, '마른 수건으로 닦기': { img: 'wipe' }, '의자에서 쉬기': { img: 'rest' },
  과일: { img: 'fruits' }, 사과: { img: 'apple' }, 바나나: { img: 'banana' }, 포도: { img: 'grape' }, 귤: { img: 'mandarin' },
  음료: { img: 'drinks' }, 우유: { img: 'milk' }, 주스: { img: 'juice' }, 콜라: { img: 'cola' }, 생수: { img: 'water' },
  과자: { img: 'snacks' }, 쿠키: { img: 'cookie' }, 사탕: { img: 'candy' }, 초콜릿: { img: 'chocolate' }, 팝콘: { img: 'popcorn' },
  채소: { img: 'veggies' }, 당근: { img: 'carrot' }, 오이: { img: 'cucumber' }, 감자: { img: 'potato' }, 양파: { img: 'onion' },
  윗옷: { img: 'tops' }, 티셔츠: { img: 'tshirt' }, 셔츠: { img: 'shirt' }, 블라우스: { img: 'blouse' },
  바지: { img: 'trousers' }, 청바지: { img: 'jeans' }, 반바지: { img: 'shorts' },
  양말: { img: 'socks' }, '긴 양말': { img: 'long-socks' }, '짧은 양말': { img: 'short-socks' },
  겉옷: { img: 'outerwear' }, 코트: { img: 'coat' }, 가운: { img: 'gown' },
};
const POUR = { 우유: { img: 'pour-milk' } }; // 음료 만들기에서는 따르는 그림
/** 일감 그림: 이름으로 찾고, 없으면 엔진이 준 아이콘. making = 차례대로 만들기(음료) */
export const WORK_PIC = (name, icon, making = false) => (making && POUR[name]) || THING[name] || { emoji: icon ?? '📦' };

const BREAD = { 'white-bread': { img: 'bread' }, croissant: { img: 'croissant' }, bagel: { img: 'bagel' }, muffin: { img: 'muffin' }, scone: { img: 'scone' } };
export const breadPic = (typeId) => BREAD[typeId] ?? BREAD['white-bread'];
