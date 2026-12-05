# 작업 요청: 회사 동네 지도 데이터 2개 (JS 파일을 통째로 써 주세요)

배경: 특수교육대상 전공과(성인) 학생용 출근 시뮬레이터 v3. 하위 환경 E6 '회사 찾아가기' = 버스에서 내린 정류장에서 회사까지 동네 지도를 직접 걷기(끌며 걷기/교차점 누르기). 선생님 결정: 교차로 4개 이상, 인도·횡단보도로만, 실제 한국 동네처럼(우측 통행, 보행 신호, 간판). 아래 '햇살동' 지도 파일이 형식의 기준이에요. 같은 형식·같은 좌표계(1600×900)로 써 주세요.

## 만들 지도
1. `src/data/world/maps/bakeryStreet.js` — export `bakeryStreet`, id `'bakery-street'`, 이름 '햇살베이커리 앞'. 
   - 시작: 버스에서 내린 정류장 노드 `alightA`(정류장 데이터 id 'bakery-front-a', 큰길 남쪽 인도, '햇살마을 방면'), 맞은편 `alightB`('bakery-front-b').
   - 회사 '햇살 베이커리' 입구 노드 `company` — 정류장에서 큰길을 한 번 건너고 골목으로 한 번 꺾어야 닿는 위치(정류장 바로 앞이면 안 됨). 비슷한 간판 함정 건물 1개('햇살 베이커리 카페' 같은 이름, 다른 위치).
   - 랜드마크 건물 5~7개(간판), 신호 있는 큰길 교차로 2개 + 신호 없는 작은 길, 공사 우회가 가능한 구조(대체 경로).
   - places: `{ start: 'alightA', company: 'company', stops: { 'bakery-front-a': 'alightA', 'bakery-front-b': 'alightB' } }`, calibration `{ from: 'alightA', to: 'company', minutes: 3 }`(회사 데이터 stopToCompany=3).
   - 나 수준 이정표 hint(노드별 문장, 해요체 20자 안팎) 4~6개.
2. `src/data/world/maps/libraryStreet.js` — export `libraryStreet`, id `'library-street'`, '푸른도서관' 정류장('blue-library-a'/'blue-library-b')에서 '푸른 도서관' 입구까지, calibration minutes 4. 같은 조건.

## 형식 규칙
- 아래 햇살동 파일과 같은 키: id, name, size, calibration, nodes[{id,x,y,label?,hint?}], edges[{id,a,b,kind:'sidewalk'|'crosswalk'|'alley',signalId?}], signals[{id,cycle:{green:7,flash:5,red:18},offset}], roads[{id,name,x,y,w,h,lanes,sidewalk:44,towardWest?,towardEast?}], buildings[{id,name,kind:'apartment'|'shop'|'store'|'pharmacy'|'public'|'bank'|'park',x,y,w,h, company?:true, trap?:true}], trees[[x,y]...], places.
- 인도 노드는 도로 가장자리에서 22 떨어진 선(인도 띠 44) 위, 횡단보도는 교차로 모서리 노드끼리. 같은 교차로의 큰길 신호와 작은 길 신호는 offset 15초 차이(동시 초록 금지).
- 모든 노드가 이어져야 하고, 정류장 a에서 회사까지 큰길 횡단보도를 정확히 한 번 건너는 최단 경로가 있어야 함. 건물이 인도·도로와 겹치지 않게.
- 답에는 **두 파일 전체 코드**를 각각 ```js 블록으로(블록 위 줄에 `### 경로`), 그 아래 설계 의도 5줄 이내.

## 기준 파일: src/data/world/maps/haessalDong.js
```js// 햇살동 지도 (1단계부터): 큰길 2개 × 작은 길 2개 = 교차로 4개 바둑판 동네
// (선생님 요청 2026-12-05: 교차로가 최소 4개는 보이게. 교차로 1개짜리는 haessalDongTutorial.js)
// 좌표: 지도 단위 1600×900 (무대 16:9). 인도·횡단보도·간판은 도식적으로 크게.
//
// 도로      햇살대로(가로, 4차로) y 470~570   새싹길(가로, 2차로) y 170~230
//           햇살로(세로, 2차로) x 520~600     꿈길(세로, 2차로) x 1080~1160
// 교차로    i1 햇살로×새싹길  i2 꿈길×새싹길  i3 햇살로×햇살대로  i4 꿈길×햇살대로
// 인도      도로 가장자리에서 22 떨어진 선 (인도 띠 폭 44). 모서리 노드 이름: i4-nw = 꿈길×햇살대로 교차로의 북서쪽 모서리
// 우측 통행: 햇살대로 아래쪽(남쪽) 인도 = 동쪽(중앙시장 방면) 정류장 a, 위쪽 = 서쪽(시청 방면) 정류장 b.
//           집(햇살아파트)은 햇살대로 위쪽 → 맞는 정류장에 가려면 큰길을 건너야 한다.
// 신호: 큰길 교차로(i3·i4)만 보행 신호. 큰길을 건너는 횡단보도(main)와 작은 길을 건너는 횡단보도(side)는 엇갈려 켜짐.
//       작은 길 교차로(i1·i2)는 신호 없는 횡단보도.

const Y = { n148: 148, s252: 252, n448: 448, s592: 592 };
const X = { w498: 498, e622: 622, w1058: 1058, e1182: 1182 };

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

export const haessalDong = {
  id: 'haessal-dong',
  name: '햇살동',
  size: { w: 1600, h: 900 },

  // 기준 경로: 집 → 맞는 정류장 완주 = 회사 데이터의 집→정류장 걷는 시간(분)
  calibration: { from: 'home', to: 'stopA', minutes: 5 },

  nodes: [
    { id: 'home', x: 840, y: 350, label: '우리 집' },
    { id: 'gate', x: 840, y: Y.n448, label: '아파트 정문', hint: '아파트 정문이에요. 큰길 건너편 정류장으로 가요. 오른쪽에 꿈길 교차로가 있어요.' },
    { id: 'backGate', x: 840, y: Y.s252, label: '아파트 뒷문', hint: '아파트 뒷문이에요. 정류장은 큰길(햇살대로) 쪽이에요.' },
    { id: 'stopB', x: 1300, y: Y.n448, label: '정류장' },
    { id: 'stopA', x: 1300, y: Y.s592, label: '정류장' },
    ...corner('i1', { w: X.w498, e: X.e622 }, { n: Y.n148, s: Y.s252 }),
    ...corner('i2', { w: X.w1058, e: X.e1182 }, { n: Y.n148, s: Y.s252 }),
    ...corner('i3', { w: X.w498, e: X.e622 }, { n: Y.n448, s: Y.s592 }),
    ...corner('i4', { w: X.w1058, e: X.e1182 }, { n: Y.n448, s: Y.s592 }),
    // 지도 가장자리 (동네 밖으로 이어지는 길)
    { id: 'w148', x: 40, y: Y.n148 }, { id: 'w252', x: 40, y: Y.s252 }, { id: 'w448', x: 40, y: Y.n448 }, { id: 'w592', x: 40, y: Y.s592 },
    { id: 'e148', x: 1560, y: Y.n148 }, { id: 'e252', x: 1560, y: Y.s252 }, { id: 'e448', x: 1560, y: Y.n448 }, { id: 'e592', x: 1560, y: Y.s592 },
    { id: 'n498', x: X.w498, y: 30 }, { id: 'n622', x: X.e622, y: 30 }, { id: 'n1058', x: X.w1058, y: 30 }, { id: 'n1182', x: X.e1182, y: 30 },
    { id: 's498', x: X.w498, y: 870 }, { id: 's622', x: X.e622, y: 870 }, { id: 's1058', x: X.w1058, y: 870 }, { id: 's1182', x: X.e1182, y: 870 },
  ],

  edges: [
    { id: 'e-home', a: 'home', b: 'gate', kind: 'alley' },
    { id: 'e-home-back', a: 'home', b: 'backGate', kind: 'alley' },
    // 가로 인도
    ...walkway('sw148', ['w148', 'i1-nw']), ...walkway('sw148m', ['i1-ne', 'i2-nw']), ...walkway('sw148e', ['i2-ne', 'e148']),
    ...walkway('sw252', ['w252', 'i1-sw']), ...walkway('sw252m', ['i1-se', 'backGate', 'i2-sw']), ...walkway('sw252e', ['i2-se', 'e252']),
    ...walkway('sw448', ['w448', 'i3-nw']), ...walkway('sw448m', ['i3-ne', 'gate', 'i4-nw']), ...walkway('sw448e', ['i4-ne', 'stopB', 'e448']),
    ...walkway('sw592', ['w592', 'i3-sw']), ...walkway('sw592m', ['i3-se', 'i4-sw']), ...walkway('sw592e', ['i4-se', 'stopA', 'e592']),
    // 세로 인도
    ...walkway('v498', ['n498', 'i1-nw']), ...walkway('v498m', ['i1-sw', 'i3-nw']), ...walkway('v498s', ['i3-sw', 's498']),
    ...walkway('v622', ['n622', 'i1-ne']), ...walkway('v622m', ['i1-se', 'i3-ne']), ...walkway('v622s', ['i3-se', 's622']),
    ...walkway('v1058', ['n1058', 'i2-nw']), ...walkway('v1058m', ['i2-sw', 'i4-nw']), ...walkway('v1058s', ['i4-sw', 's1058']),
    ...walkway('v1182', ['n1182', 'i2-ne']), ...walkway('v1182m', ['i2-se', 'i4-ne']), ...walkway('v1182s', ['i4-se', 's1182']),
    // 횡단보도
    ...crossings('i1', null, null),
    ...crossings('i2', null, null),
    ...crossings('i3', 'sig-i3-main', 'sig-i3-side'),
    // i4 동쪽(정류장 쪽) 큰길 횡단보도 = 'main-crossing' (공사 사건이 막는 길, 서쪽으로 돌아갈 수 있음)
    ...crossings('i4', 'sig-i4-main', 'sig-i4-side', { E: 'main-crossing' }),
  ],

  signals: [
    { id: 'sig-i3-main', cycle: { green: 7, flash: 5, red: 18 }, offset: 8 },
    { id: 'sig-i3-side', cycle: { green: 7, flash: 5, red: 18 }, offset: 23 },
    { id: 'sig-i4-main', cycle: { green: 7, flash: 5, red: 18 }, offset: 0 },
    { id: 'sig-i4-side', cycle: { green: 7, flash: 5, red: 18 }, offset: 15 },
  ],

  // 그리기용 차도 (사각형). sidewalk = 양쪽 인도 띠 폭, lanes = 차로 수
  roads: [
    { id: 'haessal-daero', name: '햇살대로', x: 0, y: 470, w: 1600, h: 100, lanes: 4, sidewalk: 44, towardWest: '시청 방면', towardEast: '중앙시장 방면' },
    { id: 'saessak-gil', name: '새싹길', x: 0, y: 170, w: 1600, h: 60, lanes: 2, sidewalk: 44 },
    { id: 'haessal-ro', name: '햇살로', x: 520, y: 0, w: 80, h: 900, lanes: 2, sidewalk: 44 },
    { id: 'kkum-gil', name: '꿈길', x: 1080, y: 0, w: 80, h: 900, lanes: 2, sidewalk: 44 },
  ],

  // 건물 (사각형 + 간판). kind는 지붕 색
  buildings: [
    { id: 'b-school', name: '햇살초등학교', kind: 'public', x: 40, y: 16, w: 400, h: 96 },
    { id: 'b-park', name: '햇살공원', kind: 'park', x: 660, y: 12, w: 360, h: 102 },
    { id: 'b-library', name: '햇살도서관', kind: 'public', x: 1222, y: 16, w: 340, h: 96 },
    { id: 'b-flower', name: '꽃집', kind: 'shop', x: 40, y: 290, w: 190, h: 118 },
    { id: 'b-stationery', name: '햇살문구', kind: 'shop', x: 256, y: 290, w: 200, h: 118 },
    { id: 'b-apt', name: '햇살아파트', kind: 'apartment', x: 664, y: 280, w: 352, h: 130, home: true },
    { id: 'b-snack', name: '햇살분식', kind: 'store', x: 1412, y: 290, w: 160, h: 118 },
    { id: 'b-post', name: '햇살동 우체국', kind: 'public', x: 40, y: 636, w: 220, h: 120 },
    { id: 'b-pharmacy', name: '햇살약국', kind: 'pharmacy', x: 284, y: 636, w: 176, h: 110 },
    { id: 'b-mart', name: '햇살마트', kind: 'store', x: 660, y: 636, w: 230, h: 120 },
    { id: 'b-cafe', name: '햇살카페', kind: 'shop', x: 906, y: 636, w: 130, h: 110 },
    { id: 'b-store', name: '햇살편의점', kind: 'store', x: 1412, y: 636, w: 160, h: 110 },
    { id: 'b-bank', name: '햇살은행', kind: 'bank', x: 1222, y: 730, w: 176, h: 110 },
  ],

  trees: [[256, 140], [1260, 140], [1480, 140], [300, 262], [1260, 262], [1500, 262], [240, 438], [380, 438], [1480, 438],
    [240, 602], [760, 602], [960, 602], [1500, 602], [150, 860], [800, 860], [1020, 860], [1480, 860]],

  places: {
    home: 'home',
    stops: {
      'home-front-a': 'stopA', // 아래쪽 인도: 중앙시장 방면 (출근 방향)
      'home-front-b': 'stopB', // 위쪽 인도: 시청 방면 (반대 방향)
    },
  },
};

// 이정표 안내('나' 수준): 정류장 쪽 교차로 모서리
const HINTS = {
  'i4-nw': '꿈길 교차로예요. 신호를 보고 큰길을 건너요.',
  'i4-ne': '꿈길을 건넜어요. 신호를 보고 큰길을 건너면 정류장 쪽이에요.',
  'i4-sw': '큰길을 건넜어요. 꿈길을 건너 오른쪽으로 가면 정류장이에요.',
  'i4-se': '오른쪽으로 조금 가면 정류장이에요.',
  'i3-ne': '햇살로 교차로예요. 정류장은 반대쪽(오른쪽)이에요.',
};
for (const n of haessalDong.nodes) if (HINTS[n.id]) n.hint = HINTS[n.id];

```
