// 도시와 구역 (기획서 14-2). 실제 동네로 바꿀 때는 name만 바꾼다.
export const city = {
  id: 'haessal-si',
  name: '햇살시',
  districts: [
    { id: 'haessal-dong', name: '햇살동', role: '우리 동네. 모든 출근이 시작되는 곳' },
    { id: 'central-market', name: '중앙시장', role: '여러 버스가 지나는 환승 거점' },
    { id: 'bakery-street', name: '햇살베이커리 앞', role: '첫 번째 회사가 있는 거리' },
    { id: 'haessal-village', name: '햇살마을', role: '200번 종점(차고지)' },
    { id: 'city-hall', name: '시청', role: '200번 반대 방향 종점' },
    { id: 'byeolbit-dong', name: '별빛동', role: '5단계 새 회사가 있는 동네, 지하철역' },
    { id: 'industrial', name: '햇살 산업단지', role: '확장용 회사' },
  ],
};
