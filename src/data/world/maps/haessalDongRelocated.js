// 햇살동 '정류장 임시 이동' 판 (사건 stop-relocated, E8 Lv.3·통합): 공사로 햇살아파트 정류장(중앙시장 방면)을
// 햇살동주민센터 앞(같은 인도, 서쪽)으로 옮김. 늘 가던 정류장에는 안내문만 있고, 안내문을 보고 임시 정류장으로 가야 한다.
// 노선 데이터에서 주민센터 정류장(community-center-a)은 햇살아파트 정류장 바로 앞 정류장 → 같은 버스가 선다.
import { haessalDong } from './haessalDong.js';

// 안내문을 본 뒤의 길 안내 (안내문 앞에서는 늘 가던 정류장 쪽 말: haessalDong의 hint)
const MOVED = {
  'i4-nw': '신호를 보고 큰길을 건너요. 정류장은 왼쪽이에요.',
  'i4-ne': '신호를 보고 큰길을 건너요. 정류장은 왼쪽이에요.',
  'i4-se': '꿈길을 건너서 왼쪽으로 가요.',
  'i4-sw': '왼쪽으로 조금 가면 정류장이에요.',
  'i3-ne': '큰길을 건너서 오른쪽으로 가요.',
  'i3-se': '오른쪽으로 조금 가면 정류장이에요.',
};

const CENTER = '햇살동주민센터';
const noticeText = (name) => `정류장이 옮겨졌어요.\n왼쪽으로 가요. ${name} 앞이에요.`;

export const haessalDongRelocated = {
  ...haessalDong,
  id: 'haessal-dong-relocated',
  variantOf: 'haessal-dong',
  name: '햇살동 (정류장 임시 이동)',
  nodes: [
    ...haessalDong.nodes.map((n) => (n.id === 'stopA'
      ? { ...n, label: '정류장 (임시 이동)', notice: noticeText(CENTER) }
      : MOVED[n.id] ? { ...n, hintMoved: MOVED[n.id] } : n)),
    { id: 'stopTemp', x: 776, y: 592, label: '임시 정류장' },
  ],
  edges: [
    // 아래쪽 인도 가운데(i3-se ~ i4-sw)에 임시 정류장을 끼움
    ...haessalDong.edges.filter((e) => !e.id.startsWith('sw592m-')),
    { id: 'sw592m-0', a: 'i3-se', b: 'stopTemp', kind: 'sidewalk' },
    { id: 'sw592m-1', a: 'stopTemp', b: 'i4-sw', kind: 'sidewalk' },
  ],
  buildings: haessalDong.buildings.map((b) => (b.id === 'b-mart' ? { ...b, name: CENTER, kind: 'public' } : b)),
  places: {
    home: 'home',
    stops: {
      'community-center-a': 'stopTemp', // 임시 정류장 (중앙시장 방면)
      'home-front-b': 'stopB',
    },
    closedStops: { 'home-front-a': 'stopA' }, // 안내문이 붙은 원래 정류장: 지도에는 보이지만 여기서는 타지 않음
  },
};

/** 선생님이 임시 정류장의 이름을 바꿨으면 안내문과 건물 간판도 그 이름으로 (안 바꿨으면 같은 지도 그대로) */
export function relocatedMap(name) {
  if (name === CENTER) return haessalDongRelocated;
  return {
    ...haessalDongRelocated,
    nodes: haessalDongRelocated.nodes.map((n) => (n.notice ? { ...n, notice: noticeText(name) } : n)),
    buildings: haessalDongRelocated.buildings.map((b) => (b.name === CENTER ? { ...b, name } : b)),
  };
}
