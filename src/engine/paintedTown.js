// 그림 마을(public/town/town.webp)의 자리: 문 앞, 걸을 수 있는 길, 사람 앞을 가리는 것 (순수 데이터·함수)
// 좌표 = 그림 위의 점 (그림 크기를 1344×756으로 봄). x 오른쪽, z 아래쪽. 화면은 src/scenes/openWorld/PaintedTown.jsx
import { createWalker } from './town.js';

export const PAINTED_SIZE = { w: 1344, h: 756 };

/** 일터: x,z = 문 앞에 서는 자리, tag = 이름표 자리(문 위 벽), npc = 맞아 주는 직원 자리, look = 직원 모습(피부·머리·머리색·옷·안경) */
export const PAINTED_PLACES = [
  { id: 'home', icon: '🏠', name: '우리 집', x: 372, z: 250, tag: [376, 126] },
  { id: 'job-center', icon: '🏫', name: '햇살 취업센터', x: 672, z: 256, tag: [672, 118], npc: [716, 254], look: ['fair', 'bob', 'black', 'beige', 'thin'] },
  { id: 'blue-library', icon: '📚', name: '푸른 도서관', x: 970, z: 256, tag: [970, 104], npc: [1014, 254], look: ['light', 'part', 'black', 'navy', 'round'] },
  { id: 'sunshine-bakery', icon: '🥐', name: '햇살 베이커리', x: 398, z: 417, tag: [352, 286], npc: [352, 414], look: ['fair', 'pony', 'brown', 'pink', 'none'] },
  { id: 'byeolbit-cafe', icon: '☕', name: '별빛 카페', x: 672, z: 414, tag: [672, 330], npc: [708, 412], look: ['medium', 'curly', 'lightBrown', 'beige', 'none'] },
  { id: 'haessal-mart', icon: '🛒', name: '햇살 마트', x: 994, z: 414, tag: [994, 338], npc: [1066, 418], look: ['medium', 'short', 'black', 'green', 'none'] },
  { id: 'pogeun-laundry', icon: '🧺', name: '포근 세탁소', x: 382, z: 588, tag: [332, 434], npc: [348, 582], look: ['light', 'long', 'red', 'sky', 'none'] },
  { id: 'banjjak-clean', icon: '🧹', name: '반짝 청소', x: 672, z: 588, tag: [672, 430], npc: [716, 590], look: ['tan', 'pony', 'black', 'gray', 'none'] },
  { id: 'green-logistics', icon: '🚚', name: '초록 물류', x: 1008, z: 603, tag: [1016, 436], npc: [1052, 602], look: ['tan', 'part', 'darkBrown', 'green', 'none'] },
];

/** 걸을 수 있는 땅 (다각형을 겹쳐 놓음) */
export const PAINTED_GROUND = [
  [[506, 182], [557, 182], [550, 262], [545, 350], [542, 425], [537, 470], [530, 560], [534, 622], [452, 622], [460, 560], [470, 480], [484, 380], [497, 262]], // 왼쪽 큰길
  [[786, 182], [843, 182], [848, 262], [860, 360], [866, 425], [882, 470], [887, 560], [886, 612], [812, 612], [814, 560], [806, 460], [799, 360], [792, 262]], // 오른쪽 큰길
  [[240, 264], [1108, 264], [1114, 293], [232, 293]], // 윗길
  [[205, 428], [1140, 428], [1144, 464], [204, 464]], // 가운뎃길
  [[452, 594], [886, 594], [886, 612], [826, 628], [452, 622]], // 아랫길
  [[348, 236], [394, 236], [396, 270], [346, 270]], // 우리 집 앞
  [[566, 246], [776, 246], [776, 270], [566, 270]], // 취업센터 앞
  [[884, 248], [1072, 248], [1072, 270], [884, 270]], // 도서관 앞
  [[262, 408], [470, 408], [476, 432], [258, 432]], // 베이커리 앞
  [[556, 411], [796, 411], [800, 432], [552, 432]], // 카페 앞
  [[648, 398], [694, 398], [694, 432], [648, 432]],
  [[872, 412], [1078, 412], [1082, 432], [868, 432]], // 마트 앞
  [[974, 394], [1012, 394], [1012, 432], [974, 432]],
  [[354, 576], [398, 576], [456, 600], [470, 622], [434, 618], [356, 602]], // 세탁소 앞
  [[646, 566], [698, 566], [700, 600], [644, 600]], // 반짝 청소 앞
  [[880, 584], [940, 590], [1072, 592], [1094, 616], [940, 616], [880, 612]], // 물류 앞
  [[566, 612], [776, 612], [770, 662], [744, 700], [702, 713], [640, 713], [600, 700], [572, 662]], // 분수 광장
];

/** 광장 안에서 못 가는 둥근 자리 [x, z, 가로 반지름, 세로 반지름] */
const PAINTED_ROUND = [[671, 652, 58, 38], [594, 674, 24, 20], [750, 674, 24, 20]];

/** 사람보다 앞에 있으면 가리는 것: base = 땅에 닿는 높이. 사람 z 가 base 보다 작으면(뒤에 있으면) 이 모양이 위에 그려짐 */
export const PAINTED_FRONT = [
  { base: 400, shape: [[283, 256], [431, 256], [439, 280], [432, 322], [280, 322]] }, // 베이커리 지붕
  { base: 400, shape: [[606, 259], [737, 259], [753, 296], [753, 324], [589, 324], [593, 296]] }, // 카페 지붕
  { base: 400, shape: [[909, 256], [1058, 256], [1070, 296], [1070, 320], [909, 320]] }, // 마트 지붕
  { base: 560, shape: [[262, 419], [417, 419], [418, 476], [248, 476]] }, // 세탁소 지붕
  { base: 560, shape: [[589, 420], [756, 420], [757, 476], [587, 476]] }, // 반짝 청소 지붕
  { base: 575, shape: [[928, 418], [1090, 418], [1104, 486], [930, 486]] }, // 물류 지붕
  // 나무: [가운데 x, z, 반지름] 둘레를 팔각형으로
  ...[[574, 294, 29], [774, 290, 29], [444, 466, 28], [780, 466, 28], [210, 462, 34], [1142, 478, 35]].map(([x, z, r]) => ({
    base: z + 60, shape: Array.from({ length: 10 }, (_, i) => [x + Math.cos((i * Math.PI) / 5) * r, z + Math.sin((i * Math.PI) / 5) * r]),
  })),
  { base: 535, shape: [[566, 446], [588, 505], [545, 505]] }, // 전나무
  { base: 535, shape: [[907, 430], [930, 488], [886, 488]] },
  { base: 655, shape: [[832, 586], [934, 584], [936, 612], [932, 650], [836, 654]] }, // 버스 정류장
];

const inside = (poly, x, z) => {
  let hit = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i, i += 1) {
    const [xi, zi] = poly[i];
    const [xj, zj] = poly[j];
    if ((zi > z) !== (zj > z) && x < ((xj - xi) * (z - zi)) / (zj - zi) + xi) hit = !hit;
  }
  return hit;
};

export function paintedFree(x, z) {
  if (PAINTED_ROUND.some(([cx, cz, rx, rz]) => ((x - cx) / rx) ** 2 + ((z - cz) / rz) ** 2 < 1)) return false;
  return PAINTED_GROUND.some((p) => inside(p, x, z));
}

const walker = createWalker({ bounds: { minX: 200, maxX: 1152, minZ: 180, maxZ: 716 }, cell: 7, isFree: paintedFree });
export const { findPath: paintedPath, clearLine: paintedClear, slide: paintedSlide } = walker;

/** 지금 서 있는 곳이 어느 일터 앞인지 (없으면 null) */
export function paintedNear(pos, radius = 26) {
  let best = null;
  let bd = radius;
  for (const p of PAINTED_PLACES) {
    const d = Math.hypot(pos.x - p.x, pos.z - p.z);
    if (d <= bd) { bd = d; best = p.id; }
  }
  return best;
}

/** 사람 키 (그림 위의 크기): 멀리(위)는 조금 작게 */
export const paintedHeight = (z) => 72 + ((z - 250) / 450) * 14;
