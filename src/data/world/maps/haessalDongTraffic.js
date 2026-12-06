// 햇살동 '차와 공사' 판 (E3 Lv.3, M8): 꿈길 교차로(i4)의 작은 길(꿈길)을 건너는 횡단보도에 신호등이 없음
// → 집에서 정류장까지 가는 길(평소 길·공사로 돌아가는 길 모두)에 신호 없는 횡단보도가 하나씩 있어
//   차가 지나갈 때까지 기다렸다가 건너는 연습을 한다. 큰길(햇살대로) 횡단보도는 그대로 신호가 있음.
import { haessalDong } from './haessalDong.js';

const SIDE = 'sig-i4-side';
export const haessalDongTraffic = {
  ...haessalDong,
  id: 'haessal-dong-traffic',
  variantOf: 'haessal-dong', // 정류장 데이터의 지도 연결·사건(공사) 지도는 'haessal-dong' 그대로
  name: '햇살동 (차와 공사)',
  edges: haessalDong.edges.map((e) => (e.signalId === SIDE ? { ...e, signalId: null } : e)),
  signals: haessalDong.signals.filter((s) => s.id !== SIDE),
  nodes: haessalDong.nodes.map((n) => (n.id === 'i4-nw' ? { ...n, hint: '꿈길 교차로예요. 꿈길에는 신호등이 없어요. 차가 지나가면 건너요.' } : n)),
};
