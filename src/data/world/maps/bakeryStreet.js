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
    { id: 'b-center', name: '향기동 주민센터', kind: 'public', art: 'community', x: 60, y: 18, w: 340, h: 100 },
    { id: 'b-park', name: '밀밭어린이공원', kind: 'park', x: 640, y: 18, w: 340, h: 100 },
    { id: 'b-mart', name: '햇살슈퍼', kind: 'store', x: 1214, y: 18, w: 260, h: 100 },
    { id: 'b-bakery-trap', name: '햇살 베이커리 카페', kind: 'shop', art: 'cafe', x: 178, y: 290, w: 224, h: 116, trap: true },
    { id: 'b-bakery', name: '햇살 베이커리', kind: 'shop', art: 'bakery', x: 626, y: 306, w: 196, h: 118, company: true },
    { id: 'b-pharmacy', name: '향기약국', kind: 'pharmacy', x: 846, y: 344, w: 152, h: 110 },
    { id: 'b-villa', name: '고소빌라', kind: 'apartment', art: 'villa', x: 1214, y: 306, w: 320, h: 130 },
    { id: 'b-store', name: '중앙편의점', kind: 'store', x: 626, y: 690, w: 200, h: 112 },
    { id: 'b-bank', name: '햇살은행', kind: 'bank', x: 1214, y: 690, w: 240, h: 116 },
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
