// 햇살동 '차와 공사' 판 (E3 Lv.3, M8): 꿈길 교차로(i4)의 작은 길(꿈길)을 건너는 횡단보도에 신호등이 없음
// → 집에서 정류장까지 가는 길(평소 길·공사로 돌아가는 길 모두)에 신호 없는 횡단보도가 하나씩 있어
//   차가 지나갈 때까지 기다렸다가 건너는 연습을 한다. 큰길(햇살대로) 횡단보도는 그대로 신호가 있음.
import { haessalDong } from './haessalDong.js';

const SIDE = 'sig-i4-side';
const HINT = '꿈길 교차로예요. 꿈길에는 신호등이 없어요. 차가 지나가면 건너요.';
// 신호가 없어지는 횡단보도의 양 끝 모퉁이 — 평소 길·돌아가는 길 어느 쪽에서 와도 같은 안내 (M8 결과 검토)
const corners = new Set(haessalDong.edges.filter((e) => e.signalId === SIDE).flatMap((e) => [e.a, e.b]));

export const haessalDongTraffic = {
  ...haessalDong,
  id: 'haessal-dong-traffic',
  variantOf: 'haessal-dong', // 정류장 데이터의 지도 연결·사건(공사) 지도는 'haessal-dong' 그대로
  name: '햇살동 (차와 공사)',
  busyRoad: 'kkum-gil',      // 차가 오가는 작은 길 (집에서 정류장까지 어느 쪽으로 가도 한 번은 건넘)
  edges: haessalDong.edges.map((e) => (e.signalId === SIDE ? { ...e, signalId: null } : e)),
  signals: haessalDong.signals.filter((s) => s.id !== SIDE),
  nodes: haessalDong.nodes.map((n) => (corners.has(n.id) && (n.id === 'i4-nw' || !n.hint) ? { ...n, hint: HINT } : n)),
};
