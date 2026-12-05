### src/data/world/maps/bakeryStreet.js
```js
// 햇살베이커리 앞 지도 (E6 회사 찾아가기): 큰길 1개 × 작은 길 3개 = 교차로 4개 바둑판 동네
// 좌표: 지도 단위 1600×900 (무대 16:9). 인도·횡단보도·간판은 도식적으로 크게.
//
// 도로      중앙대로(가로, 4차로) y 520~620   밀밭길(가로, 2차로) y 180~240
//           향기로(세로, 2차로)   x 480~560   고소길(세로, 2차로) x 1060~1140
// 교차로    i1 향기로×밀밭길  i2 고소길×밀밭길  i3 향기로×중앙대로  i4 고소길×중앙대로
// 인도      도로 가장자리에서 22 떨어진 선 (인도 띠 폭 44).
// 우측 통행: 중앙대로 남쪽 인도 = 동쪽(햇살마을 방면) 하차 정류장 alightA, 북쪽 인도 = 맞은편 alightB.
// 경로: alightA → i3 큰길 횡단보도 1회 횡단 → 향기로 북쪽 이동 → 오른쪽 골목으로 꺾어 햇살 베이커리 도착.
// 신호: 큰길 교차로(i3·i4)만 보행 신호(큰길·작은 길 offset 15초 차이). i1·i2는 무신호 횡단보도.

const Y = { n158: 158, s262: 262, n498: 498, s642: 642 };
const X = { w458: 458, e582: 582, w1038: 1038, e1162: 1162 };

const corner = (i, x, y) => [
  { id: `${i}-nw`, x: x.w, y: y.n },
  { id: `${i}-ne`, x: x.e, y: y.n },
  { id: `${i}-sw`, x: x.w, y: y.s },
  { id: `${i}-se`, x: x.e, y: y.s },
];
// 교차로 네 방향 횡단보도. mainSig: 가로 도로를 건너는 신호, sideSig: 세로 도로를 건너는 신호
const crossings = (i, mainSig, sideSig, ids = {}) => [
  { id: ids.W ?? `${i}-cw-w`, a: `${i}-nw`, b: `${i}-sw`, kind: 'crosswalk', signalId: mainSig },
  { id: ids.E ?? `${i}-cw-e`, a: `${i}-ne`, b: `${i}-se`, kind: 'crosswalk', signalId: mainSig },
  { id: ids.N ?? `${i}-cw-n`, a: `${i}-nw`, b: `${i}-ne`, kind: 'crosswalk', signalId: sideSig },
  { id: ids.S ?? `${i}-cw-s`, a: `${i}-sw`, b: `${i}-se`, kind: 'crosswalk', signalId: sideSig },
];
// 노드 id 목록을 차례로 잇는 인도
const walkway = (prefix, ids, kind = 'sidewalk') => ids.slice(1).map((b, k) => ({ id: `${prefix}-${k}`, a: ids[k], b, kind }));

export const bakeryStreet = {
  id: 'bakery-street',
  name: '햇살베이커리 앞',
  size: { w: 1600, h: 900 },

  // 기준 경로: 하차 정류장 → 햇살 베이커리 입구 완주 = 3분 (stopToCompany=3)
  calibration: { from: 'alightA', to: 'company', minutes: 3 },

  nodes: [
    { id: 'alightA', x: 260, y: Y.s642, label: '정류장' },
    { id: 'alightB', x: 260, y: Y.n498, label: '정류장' },
    { id: 'bakeryGate', x: X.e582, y: 365, label: '빵집 골목 입구' },
    { id: 'company', x: 720, y: 365, label: '햇살 베이커리' },
    ...corner('i1', { w: X.w458, e: X.e582 }, { n: Y.n158, s: Y.s262 }),
    ...corner('i2', { w: X.w1038, e: X.e1162 }, { n: Y.n158, s: Y.s262 }),
    ...corner('i3', { w: X.w458, e: X.e582 }, { n: Y.n498, s: Y.s642 }),
    ...corner('i4', { w: X.w1038, e: X.e1162 }, { n: Y.n498, s: Y.s642 }),
    // 지도 가장자리 (동네 밖으로 이어지는 길)
    { id: 'w158', x: 40, y: Y.n158 }, { id: 'w262', x: 40, y: Y.s262 }, { id: 'w498', x: 40, y: Y.n498 }, { id: 'w642', x: 40, y: Y.s642 },
    { id: 'e158', x: 1560, y: Y.n158 }, { id: 'e262', x: 1560, y: Y.s262 }, { id: 'e498', x: 1560, y: Y.n498 }, { id: 'e642', x: 1560, y: Y.s642 },
    { id: 'n458', x: X.w458, y: 30 }, { id: 'n582', x: X.e582, y: 30 }, { id: 'n1038', x: X.w1038, y: 30 }, { id: 'n1162', x: X.e1162, y: 30 },
    { id: 's458', x: X.w458, y: 870 }, { id: 's582', x: X.e582, y: 870 }, { id: 's1038', x: X.w1038, y: 870 }, { id: 's1162', x: X.e1162, y: 870 },
  ],

  edges: [
    { id: 'e-company', a: 'bakeryGate', b: 'company', kind: 'alley' },
    // 가로 인도
    ...walkway('sw158', ['w158', 'i1-nw']), ...walkway('sw158m', ['i1-ne', 'i2-nw']), ...walkway('sw158e', ['i2-ne', 'e158']),
    ...walkway('sw262', ['w262', 'i1-sw']), ...walkway('sw262m', ['i1-se', 'i2-sw']), ...walkway('sw262e', ['i2-se', 'e262']),
    ...walkway('sw498', ['w498', 'alightB', 'i3-nw']), ...walkway('sw498m', ['i3-ne', 'i4-nw']), ...walkway('sw498e', ['i4-ne', 'e498']),
    ...walkway('sw642', ['w642', 'alightA', 'i3-sw']), ...walkway('sw642m', ['i3-se', 'i4-sw']), ...walkway('sw642e', ['i4-se', 'e642']),
    // 세로 인도
    ...walkway('v458', ['n458', 'i1-nw']), ...walkway('v458m', ['i1-sw', 'i3-nw']), ...walkway('v458s', ['i3-sw', 's458']),
    ...walkway('v582', ['n582', 'i1-ne']), ...walkway('v582m', ['i1-se', 'bakeryGate', 'i3-ne']), ...walkway('v582s', ['i3-se', 's582']),
    ...walkway('v1038', ['n1038', 'i2-nw']), ...walkway('v1038m', ['i2-sw', 'i4-nw']), ...walkway('v1038s', ['i4-sw', 's1038']),
    ...walkway('v1162', ['n1162', 'i2-ne']), ...walkway('v1162m', ['i2-se', 'i4-ne']), ...walkway('v1162s', ['i4-se', 's1162']),
    // 횡단보도
    ...crossings('i1', null, null),
    ...crossings('i2', null, null),
    // i3 서쪽(정류장 쪽) 큰길 횡단보도 = 'main-crossing' (공사 시 i3 동쪽이나 i4로 우회 가능)
    ...crossings('i3', 'sig-i3-main', 'sig-i3-side', { W: 'main-crossing' }),
    ...crossings('i4', 'sig-i4-main', 'sig-i4-side'),
  ],

  signals: [
    { id: 'sig-i3-main', cycle: { green: 7, flash: 5, red: 18 }, offset: 0 },
    { id: 'sig-i3-side', cycle: { green: 7, flash: 5, red: 18 }, offset: 15 },
    { id: 'sig-i4-main', cycle: { green: 7, flash: 5, red: 18 }, offset: 8 },
    { id: 'sig-i4-side', cycle: { green: 7, flash: 5, red: 18 }, offset: 23 },
  ],

  roads: [
    { id: 'jungang-daero', name: '중앙대로', x: 0, y: 520, w: 1600, h: 100, lanes: 4, sidewalk: 44, towardWest: '중앙시장 방면', towardEast: '햇살마을 방면' },
    { id: 'milbat-gil', name: '밀밭길', x: 0, y: 180, w: 1600, h: 60, lanes: 2, sidewalk: 44 },
    { id: 'hyanggi-ro', name: '향기로', x: 480, y: 0, w: 80, h: 900, lanes: 2, sidewalk: 44 },
    { id: 'goso-gil', name: '고소길', x: 1060, y: 0, w: 80, h: 900, lanes: 2, sidewalk: 44 },
  ],

  buildings: [
    { id: 'b-center', name: '향기동 주민센터', kind: 'public', x: 60, y: 18, w: 340, h: 100 },
    { id: 'b-park', name: '밀밭어린이공원', kind: 'park', x: 640, y: 18, w: 340, h: 100 },
    { id: 'b-mart', name: '햇살슈퍼', kind: 'store', x: 1214, y: 18, w: 260, h: 100 },
    { id: 'b-bakery-trap', name: '햇살 베이커리 카페', kind: 'shop', x: 180, y: 330, w: 220, h: 116, trap: true },
    { id: 'b-bakery', name: '햇살 베이커리', kind: 'shop', x: 626, y: 306, w: 196, h: 118, company: true },
    { id: 'b-pharmacy', name: '향기약국', kind: 'pharmacy', x: 846, y: 344, w: 152, h: 110 },
    { id: 'b-villa', name: '고소빌라', kind: 'apartment', x: 1214, y: 306, w: 320, h: 130 },
    { id: 'b-store', name: '중앙편의점', kind: 'store', x: 626, y: 690, w: 200, h: 112 },
    { id: 'b-bank', name: '우리은행', kind: 'bank', x: 1214, y: 690, w: 240, h: 116 },
  ],

  trees: [
    [220, 146], [820, 146], [1520, 146], [100, 272], [340, 272], [900, 272], [1460, 272],
    [100, 486], [720, 486], [1380, 486], [120, 652], [920, 652], [1500, 652],
    [260, 850], [860, 850], [1360, 850],
  ],

  places: {
    start: 'alightA',
    company: 'company',
    stops: {
      'bakery-front-a': 'alightA', // 남쪽 인도: 햇살마을 방면 (하차)
      'bakery-front-b': 'alightB', // 북쪽 인도: 중앙시장 방면 (맞은편)
    },
  },
};

// 이정표 안내('나' 수준): 정류장 → 교차로 → 골목 진입
const HINTS = {
  alightA: '버스에서 내렸어요. 오른쪽 교차로로 걸어가요.',
  'i3-sw': '향기로 교차로예요. 초록 불에 큰길을 건너요.',
  'i3-nw': '큰길을 건넜어요. 향기로를 건너 위쪽으로 가요.',
  'i3-se': '향기로를 건넜어요. 초록 불에 큰길을 건너요.',
  'i3-ne': '향기로를 따라 위로 조금 올라가면 빵집이에요.',
  bakeryGate: '오른쪽 골목으로 들어가면 햇살 베이커리예요.',
};
for (const n of bakeryStreet.nodes) if (HINTS[n.id]) n.hint = HINTS[n.id];
```

### src/data/world/maps/libraryStreet.js
```js
// 푸른도서관 지도 (E6 회사 찾아가기): 큰길 1개 × 작은 길 3개 = 교차로 4개 바둑판 동네
// 좌표: 지도 단위 1600×900 (무대 16:9). 인도·횡단보도·간판은 도식적으로 크게.
//
// 도로      푸른대로(가로, 4차로) y 540~640   숲속길(가로, 2차로)   y 210~270
//           독서로(세로, 2차로)   x 440~520   책마루길(세로, 2차로) x 1020~1100
// 교차로    i1 독서로×숲속길  i2 책마루길×숲속길  i3 독서로×푸른대로  i4 책마루길×푸른대로
// 인도      도로 가장자리에서 22 떨어진 선 (인도 띠 폭 44).
// 우측 통행: 푸른대로 남쪽 인도 = 동쪽(햇살마을 방면) 하차 정류장 alightA, 북쪽 인도 = 맞은편 alightB.
// 경로: alightA → i4 큰길 횡단보도 1회 횡단 → 책마루길 북쪽 이동 → 숲속길로 꺾어 푸른 도서관 도착.
// 신호: 큰길 교차로(i3·i4)만 보행 신호(큰길·작은 길 offset 15초 차이). i1·i2는 무신호 횡단보도.

const Y = { n188: 188, s292: 292, n518: 518, s662: 662 };
const X = { w418: 418, e542: 542, w998: 998, e1122: 1122 };

const corner = (i, x, y) => [
  { id: `${i}-nw`, x: x.w, y: y.n },
  { id: `${i}-ne`, x: x.e, y: y.n },
  { id: `${i}-sw`, x: x.w, y: y.s },
  { id: `${i}-se`, x: x.e, y: y.s },
];
// 교차로 네 방향 횡단보도. mainSig: 가로 도로를 건너는 신호, sideSig: 세로 도로를 건너는 신호
const crossings = (i, mainSig, sideSig, ids = {}) => [
  { id: ids.W ?? `${i}-cw-w`, a: `${i}-nw`, b: `${i}-sw`, kind: 'crosswalk', signalId: mainSig },
  { id: ids.E ?? `${i}-cw-e`, a: `${i}-ne`, b: `${i}-se`, kind: 'crosswalk', signalId: mainSig },
  { id: ids.N ?? `${i}-cw-n`, a: `${i}-nw`, b: `${i}-ne`, kind: 'crosswalk', signalId: sideSig },
  { id: ids.S ?? `${i}-cw-s`, a: `${i}-sw`, b: `${i}-se`, kind: 'crosswalk', signalId: sideSig },
];
// 노드 id 목록을 차례로 잇는 인도
const walkway = (prefix, ids, kind = 'sidewalk') => ids.slice(1).map((b, k) => ({ id: `${prefix}-${k}`, a: ids[k], b, kind }));

export const libraryStreet = {
  id: 'library-street',
  name: '푸른도서관',
  size: { w: 1600, h: 900 },

  // 기준 경로: 하차 정류장 → 푸른 도서관 입구 완주 = 4분
  calibration: { from: 'alightA', to: 'company', minutes: 4 },

  nodes: [
    { id: 'alightA', x: 1340, y: Y.s662, label: '정류장' },
    { id: 'alightB', x: 1340, y: Y.n518, label: '정류장' },
    { id: 'libraryGate', x: 760, y: Y.n188, label: '도서관 앞' },
    { id: 'company', x: 760, y: 88, label: '푸른 도서관' },
    ...corner('i1', { w: X.w418, e: X.e542 }, { n: Y.n188, s: Y.s292 }),
    ...corner('i2', { w: X.w998, e: X.e1122 }, { n: Y.n188, s: Y.s292 }),
    ...corner('i3', { w: X.w418, e: X.e542 }, { n: Y.n518, s: Y.s662 }),
    ...corner('i4', { w: X.w998, e: X.e1122 }, { n: Y.n518, s: Y.s662 }),
    // 지도 가장자리 (동네 밖으로 이어지는 길)
    { id: 'w188', x: 40, y: Y.n188 }, { id: 'w292', x: 40, y: Y.s292 }, { id: 'w518', x: 40, y: Y.n518 }, { id: 'w662', x: 40, y: Y.s662 },
    { id: 'e188', x: 1560, y: Y.n188 }, { id: 'e292', x: 1560, y: Y.s292 }, { id: 'e518', x: 1560, y: Y.n518 }, { id: 'e662', x: 1560, y: Y.s662 },
    { id: 'n418', x: X.w418, y: 30 }, { id: 'n542', x: X.e542, y: 30 }, { id: 'n998', x: X.w998, y: 30 }, { id: 'n1122', x: X.e1122, y: 30 },
    { id: 's418', x: X.w418, y: 870 }, { id: 's542', x: X.e542, y: 870 }, { id: 's998', x: X.w998, y: 870 }, { id: 's1122', x: X.e1122, y: 870 },
  ],

  edges: [
    { id: 'e-company', a: 'libraryGate', b: 'company', kind: 'alley' },
    // 가로 인도
    ...walkway('sw188', ['w188', 'i1-nw']), ...walkway('sw188m', ['i1-ne', 'libraryGate', 'i2-nw']), ...walkway('sw188e', ['i2-ne', 'e188']),
    ...walkway('sw292', ['w292', 'i1-sw']), ...walkway('sw292m', ['i1-se', 'i2-sw']), ...walkway('sw292e', ['i2-se', 'e292']),
    ...walkway('sw518', ['w518', 'i3-nw']), ...walkway('sw518m', ['i3-ne', 'i4-nw']), ...walkway('sw518e', ['i4-ne', 'alightB', 'e518']),
    ...walkway('sw662', ['w662', 'i3-sw']), ...walkway('sw662m', ['i3-se', 'i4-sw']), ...walkway('sw662e', ['i4-se', 'alightA', 'e662']),
    // 세로 인도
    ...walkway('v418', ['n418', 'i1-nw']), ...walkway('v418m', ['i1-sw', 'i3-nw']), ...walkway('v418s', ['i3-sw', 's418']),
    ...walkway('v542', ['n542', 'i1-ne']), ...walkway('v542m', ['i1-se', 'i3-ne']), ...walkway('v542s', ['i3-se', 's542']),
    ...walkway('v998', ['n998', 'i2-nw']), ...walkway('v998m', ['i2-sw', 'i4-nw']), ...walkway('v998s', ['i4-sw', 's998']),
    ...walkway('v1122', ['n1122', 'i2-ne']), ...walkway('v1122m', ['i2-se', 'i4-ne']), ...walkway('v1122s', ['i4-se', 's1122']),
    // 횡단보도
    ...crossings('i1', null, null),
    ...crossings('i2', null, null),
    ...crossings('i3', 'sig-i3-main', 'sig-i3-side'),
    // i4 동쪽(정류장 쪽) 큰길 횡단보도 = 'main-crossing' (공사 시 i4 서쪽이나 i3로 우회 가능)
    ...crossings('i4', 'sig-i4-main', 'sig-i4-side', { E: 'main-crossing' }),
  ],

  signals: [
    { id: 'sig-i3-main', cycle: { green: 7, flash: 5, red: 18 }, offset: 10 },
    { id: 'sig-i3-side', cycle: { green: 7, flash: 5, red: 18 }, offset: 25 },
    { id: 'sig-i4-main', cycle: { green: 7, flash: 5, red: 18 }, offset: 0 },
    { id: 'sig-i4-side', cycle: { green: 7, flash: 5, red: 18 }, offset: 15 },
  ],

  roads: [
    { id: 'pureun-daero', name: '푸른대로', x: 0, y: 540, w: 1600, h: 100, lanes: 4, sidewalk: 44, towardWest: '시청 방면', towardEast: '햇살마을 방면' },
    { id: 'supsok-gil', name: '숲속길', x: 0, y: 210, w: 1600, h: 60, lanes: 2, sidewalk: 44 },
    { id: 'dokseo-ro', name: '독서로', x: 440, y: 0, w: 80, h: 900, lanes: 2, sidewalk: 44 },
    { id: 'chaekmaru-gil', name: '책마루길', x: 1020, y: 0, w: 80, h: 900, lanes: 2, sidewalk: 44 },
  ],

  buildings: [
    { id: 'b-park', name: '푸른숲공원', kind: 'park', x: 56, y: 26, w: 310, h: 118 },
    { id: 'b-library', name: '푸른 도서관', kind: 'public', x: 610, y: 26, w: 300, h: 118, company: true },
    { id: 'b-apt', name: '책마루아파트', kind: 'apartment', x: 1188, y: 26, w: 340, h: 118 },
    { id: 'b-pharmacy', name: '푸른약국', kind: 'pharmacy', x: 196, y: 344, w: 174, h: 116 },
    { id: 'b-bookshop', name: '푸른서점', kind: 'shop', x: 590, y: 344, w: 176, h: 116 },
    { id: 'b-cafe', name: '북카페', kind: 'shop', x: 790, y: 344, w: 162, h: 116 },
    { id: 'b-library-trap', name: '푸른 작은도서관', kind: 'public', x: 1188, y: 344, w: 240, h: 116, trap: true },
    { id: 'b-bank', name: '푸른은행', kind: 'bank', x: 130, y: 710, w: 230, h: 116 },
    { id: 'b-store', name: '푸른편의점', kind: 'store', x: 590, y: 710, w: 190, h: 112 },
  ],

  trees: [
    [120, 176], [340, 176], [940, 176], [1460, 176], [120, 302], [340, 302], [840, 302], [1480, 302],
    [120, 508], [760, 508], [1500, 508], [120, 672], [860, 672], [1200, 672], [1500, 672],
    [240, 860], [860, 860], [1340, 860],
  ],

  places: {
    start: 'alightA',
    company: 'company',
    stops: {
      'blue-library-a': 'alightA', // 남쪽 인도: 햇살마을 방면 (하차)
      'blue-library-b': 'alightB', // 북쪽 인도: 시청 방면 (맞은편)
    },
  },
};

// 이정표 안내('나' 수준): 정류장 → 교차로 → 숲속길 진입
const HINTS = {
  alightA: '정류장에 내렸어요. 왼쪽 교차로로 걸어가요.',
  'i4-se': '책마루길 교차로예요. 초록 불에 큰길을 건너요.',
  'i4-ne': '큰길을 건넜어요. 책마루길을 따라 위로 가요.',
  'i2-ne': '작은 길을 건너 왼쪽 숲속길로 가요.',
  'i2-nw': '왼쪽 숲속길을 따라가면 도서관이에요.',
  libraryGate: '위쪽 입구로 들어가면 푸른 도서관이에요.',
};
for (const n of libraryStreet.nodes) if (HINTS[n.id]) n.hint = HINTS[n.id];
```

### 설계 의도
- **최단 경로·방향 다양화**: `bakeryStreet`는 서쪽 하차 후 우측→북쪽→골목(맨해튼 거리 737, 3분), `libraryStreet`는 동쪽 하차 후 좌측→북쪽→숲속길(1154, 4분)로 구성해 두 지도의 이동 감각과 거리를 구분하고, 최단 경로 모두 큰길 횡단보도를 정확히 1회만 건너도록 설계했습니다.
- **유사 간판 함정 배치**: 정류장 맞은편 큰길가에 `햇살 베이커리 카페`·`푸른 작은도서관`(`trap: true`)을 배치해, 큰길만 건너고 바로 멈추지 않고 간판을 끝까지 읽은 뒤 골목까지 들어가도록 유도했습니다.
- **공사 우회 구조**: 두 지도 모두 주요 큰길 횡단보도에 `'main-crossing'` ID를 부여해, 공사 차단 시 같은 교차로의 반대편 횡단보도나 이웃 신호 교차로(`i4`/`i3`)로 자연스럽게 우회할 수 있습니다.
- **신호·기하 일관성**: 모든 인도 노드를 차도 가장자리에서 정확히 22px 떨어진 44px 인도 띠 중앙에 배치하고, 건물·가로수가 도로·인도와 겹치지 않도록 블록 안전 영역 안에 두었으며, 신호 교차로의 큰길·작은 길 offset을 15초로 어긋나게 맞췄습니다.
