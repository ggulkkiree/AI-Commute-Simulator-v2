// 정류장 (기획서 14·15장, ARCHITECTURE 검토 반영, M1 데이터 검토 반영)
// - 길 건너편 정류장은 서로 다른 정류장이다. pairStopId로 짝을 잇는다.
// - arsId: 표지판·도착 안내 전광판의 5자리 고유번호. 화면에는 '11-104'처럼 끊어 보여 준다 (engine에서 포맷).
// - toward: 표지판의 "○○ 방면". 기점·종점(isTerminal)은 null → 화면에서 노선별로 '기점' / '종점(하차 전용)'으로 표시
// - side: 'A' = 햇살마을·별빛역 쪽으로 가는 길가, 'B' = 시청·햇살동 쪽으로 가는 길가, 'T' = 기·종점
// - 학생 집은 '햇살아파트'. 나의 출근 카드에는 "우리 집 앞 정류장: 햇살아파트"로 연결한다 (실제 정류장 이름 쓰기).

function pair(base, { name, district, arsA, arsB, towardA, towardB, landmarkA, landmarkB, hasBitA = false, hasBitB = false, mapId = null }) {
  const a = `${base}-a`;
  const b = `${base}-b`;
  const common = { name, district, isTerminal: false, imageKey: 'stop-default', map: mapId ? { mapId } : null };
  return [
    { id: a, ...common, arsId: arsA, toward: towardA, side: 'A', pairStopId: b, landmark: landmarkA, hasBit: hasBitA },
    { id: b, ...common, arsId: arsB, toward: towardB, side: 'B', pairStopId: a, landmark: landmarkB, hasBit: hasBitB },
  ];
}

function terminal(id, { name, district, arsId, landmark, hasBit = true }) {
  return { id, name, district, arsId, toward: null, side: 'T', pairStopId: null, landmark, hasBit, isTerminal: true, imageKey: 'stop-default', map: null };
}

export const HOME_STOP_IDS = { A: 'home-front-a', B: 'home-front-b' };

export const stops = [
  // 200번 노선 (시청 ↔ 햇살마을)
  terminal('city-hall-terminal', { name: '시청', district: 'city-hall', arsId: '11001', landmark: '시청 광장' }),
  ...pair('community-center', { name: '햇살동주민센터', district: 'haessal-dong', arsA: '11102', arsB: '11103', towardA: '중앙시장 방면', towardB: '시청 방면', landmarkA: '햇살동 주민센터 앞', landmarkB: '햇살동 우체국 앞', hasBitA: true }),
  ...pair('home-front', { name: '햇살아파트', district: 'haessal-dong', arsA: '11104', arsB: '11105', towardA: '중앙시장 방면', towardB: '시청 방면', landmarkA: '햇살편의점 앞', landmarkB: '햇살문구 앞', hasBitA: true, hasBitB: true, mapId: 'haessal-dong' }),
  ...pair('pharmacy', { name: '햇살약국', district: 'haessal-dong', arsA: '11106', arsB: '11107', towardA: '중앙시장 방면', towardB: '시청 방면', landmarkA: '햇살약국 앞', landmarkB: '꽃집 앞' }),
  ...pair('central-market', { name: '중앙시장', district: 'central-market', arsA: '12201', arsB: '12202', towardA: '햇살마을 방면', towardB: '시청 방면', landmarkA: '중앙시장 정문', landmarkB: '시장 주차장 앞', hasBitA: true, hasBitB: true }),
  // 함정: 이름이 비슷한 '햇살빌라 앞'이 회사 정류장 '바로 앞'에 있다 (성급하게 내리는 실수 연습)
  ...pair('villa-front', { name: '햇살빌라 앞', district: 'bakery-street', arsA: '12303', arsB: '12304', towardA: '햇살마을 방면', towardB: '중앙시장 방면', landmarkA: '햇살빌라 정문', landmarkB: '세탁소 앞' }),
  ...pair('bakery-front', { name: '햇살베이커리 앞', district: 'bakery-street', arsA: '12305', arsB: '12306', towardA: '햇살마을 방면', towardB: '중앙시장 방면', landmarkA: '햇살 베이커리 앞', landmarkB: '햇살은행 앞', hasBitA: true, hasBitB: true, mapId: 'bakery-street' }),
  terminal('village-terminal', { name: '햇살마을', district: 'haessal-village', arsId: '13001', landmark: '햇살마을 차고지' }),

  // 510번 노선 (햇살동주민센터 ↔ 별빛역)
  ...pair('blue-library', { name: '푸른도서관', district: 'byeolbit-dong', arsA: '14401', arsB: '14402', towardA: '별빛역 방면', towardB: '햇살동 방면', landmarkA: '푸른 도서관 정문', landmarkB: '별빛공원 입구', hasBitA: true, hasBitB: true, mapId: 'byeolbit-dong' }),
  ...pair('byeolbit-park', { name: '별빛공원', district: 'byeolbit-dong', arsA: '14403', arsB: '14404', towardA: '별빛역 방면', towardB: '햇살동 방면', landmarkA: '별빛공원 정문', landmarkB: '별빛중학교 앞' }),
  terminal('byeolbit-station', { name: '별빛역', district: 'byeolbit-dong', arsId: '14001', landmark: '별빛역 1번 출구' }),

  // 함정·배경 버스 종점
  terminal('haessal-park', { name: '햇살공원', district: 'haessal-dong', arsId: '15001', landmark: '햇살공원', hasBit: false }),
  terminal('byeolbit-village', { name: '별빛마을', district: 'byeolbit-dong', arsId: '15002', landmark: '별빛마을', hasBit: false }),
  terminal('industrial-terminal', { name: '햇살산업단지', district: 'industrial', arsId: '15003', landmark: '산업단지 입구', hasBit: false }),
  terminal('metro-transfer', { name: '광역환승센터', district: 'city-hall', arsId: '15004', landmark: '광역버스 환승센터' }),
];
