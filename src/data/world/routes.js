// 버스 노선 (기획서 14-3, ARCHITECTURE 검토 반영, M1 데이터 검토 반영)
// - directions에 상·하행을 따로 적는다. stopIds는 순서대로, segmentMinutes는 정류장 사이 시간(길이 = stopIds - 1).
// - 대칭 노선은 symmetric()으로 하행을 만든다 (길가 a ↔ b를 바꾸고 순서를 뒤집음).
// - headsign: 버스 앞 전광판에 뜨는 종점 표기
// - busType: trunk(간선·파랑) / branch(지선·초록) / express(광역·빨강) / circular(순환·노랑) / village(마을·초록)
// - fare: 카드 기준. 간선·지선 1500, 마을 1200, 광역 3000
// - headway: 배차 간격(분). peak = 출근 시간대(07~09시), offPeak = 그 외
// - announce: TTS가 읽을 방식

const swapSide = (id) => (id.endsWith('-a') ? `${id.slice(0, -2)}-b` : id.endsWith('-b') ? `${id.slice(0, -2)}-a` : id);

function symmetric({ outboundHeadsign, inboundHeadsign, stopIds, segmentMinutes }) {
  return {
    outbound: { headsign: outboundHeadsign, stopIds, segmentMinutes },
    inbound: {
      headsign: inboundHeadsign,
      stopIds: [...stopIds].reverse().map(swapSide),
      segmentMinutes: [...segmentMinutes].reverse(),
    },
  };
}

const base = { firstBus: '05:30', lastBus: '23:00', transferEligible: true };

// 우리 동네 공통 구간 시간: 시청 →4→ 주민센터 →3→ 햇살아파트 →3→ 햇살약국 →4→ 중앙시장
export const routes = [
  {
    id: 'r200', number: '200', announce: '이백 번', busType: 'trunk', fare: 1500,
    ...base, headway: { peak: 10, offPeak: 15 },
    role: 'commute',
    directions: symmetric({
      outboundHeadsign: '햇살마을',
      inboundHeadsign: '시청',
      stopIds: ['city-hall-terminal', 'community-center-a', 'home-front-a', 'pharmacy-a', 'central-market-a', 'villa-front-a', 'bakery-front-a', 'village-terminal'],
      segmentMinutes: [4, 3, 3, 4, 5, 2, 4],
    }),
  },
  {
    id: 'r510', number: '510', announce: '오백십 번', busType: 'trunk', fare: 1500,
    ...base, firstBus: '06:00', lastBus: '22:40', headway: { peak: 15, offPeak: 20 },
    role: 'commute',
    directions: symmetric({
      outboundHeadsign: '별빛역',
      inboundHeadsign: '햇살동주민센터',
      stopIds: ['community-center-a', 'home-front-a', 'pharmacy-a', 'central-market-a', 'byeolbit-park-a', 'blue-library-a', 'byeolbit-station'],
      segmentMinutes: [3, 3, 4, 6, 3, 3],
    }),
  },

  // ── 함정·배경 버스: 햇살아파트를 지나가지만 회사로는 가지 않는다 ──
  {
    // 같은 파랑(간선) + 비슷한 번호: 색만 보고 고르면 틀리는 함정
    id: 'r202', number: '202', announce: '이백이 번', busType: 'trunk', fare: 1500,
    ...base, headway: { peak: 12, offPeak: 18 }, role: 'trap-similar',
    directions: symmetric({
      outboundHeadsign: '햇살공원',
      inboundHeadsign: '시청',
      stopIds: ['city-hall-terminal', 'community-center-a', 'home-front-a', 'haessal-park'],
      segmentMinutes: [4, 3, 8],
    }),
  },
  {
    // 4자리 00번 = 광역(빨강)
    id: 'r2000', number: '2000', announce: '이천 번', busType: 'express', fare: 3000,
    ...base, firstBus: '05:50', lastBus: '22:30', headway: { peak: 15, offPeak: 25 }, role: 'trap-similar',
    directions: symmetric({
      outboundHeadsign: '광역환승센터',
      inboundHeadsign: '햇살아파트',
      stopIds: ['home-front-a', 'metro-transfer'],
      segmentMinutes: [20],
    }),
  },
  {
    // 가지번호(-1) 노선 = 지선(초록)
    id: 'r200-1', number: '200-1', announce: '이백 다시 일 번', busType: 'branch', fare: 1500,
    ...base, firstBus: '06:10', lastBus: '22:00', headway: { peak: 15, offPeak: 25 }, role: 'trap-similar',
    directions: symmetric({
      outboundHeadsign: '별빛마을',
      inboundHeadsign: '햇살동주민센터',
      stopIds: ['community-center-a', 'home-front-a', 'central-market-a', 'byeolbit-village'],
      segmentMinutes: [3, 7, 12],
    }),
  },
  {
    id: 'r310', number: '310', announce: '삼백십 번', busType: 'trunk', fare: 1500,
    ...base, headway: { peak: 8, offPeak: 12 }, role: 'background',
    directions: symmetric({
      outboundHeadsign: '햇살산업단지',
      inboundHeadsign: '시청',
      stopIds: ['city-hall-terminal', 'community-center-a', 'home-front-a', 'central-market-a', 'industrial-terminal'],
      segmentMinutes: [4, 3, 7, 12],
    }),
  },
  {
    // 5단계 함정: 510번과 행선판(별빛역)이 같다 → 번호까지 봐야 함 (의도된 함정)
    id: 'r152', number: '152', announce: '백오십이 번', busType: 'trunk', fare: 1500,
    ...base, headway: { peak: 10, offPeak: 15 }, role: 'trap-same-headsign',
    directions: symmetric({
      outboundHeadsign: '별빛역',
      inboundHeadsign: '시청',
      stopIds: ['city-hall-terminal', 'community-center-a', 'home-front-a', 'byeolbit-station'],
      segmentMinutes: [4, 3, 22],
    }),
  },
  {
    id: 'r7211', number: '7211', announce: '칠천이백십일 번', busType: 'branch', fare: 1500,
    ...base, headway: { peak: 12, offPeak: 18 }, role: 'background',
    directions: symmetric({
      outboundHeadsign: '햇살산업단지',
      inboundHeadsign: '햇살동주민센터',
      stopIds: ['community-center-a', 'home-front-a', 'industrial-terminal'],
      segmentMinutes: [3, 25],
    }),
  },
  {
    id: 'rvillage06', number: '햇살06', announce: '햇살 공육 번', busType: 'village', fare: 1200,
    ...base, firstBus: '06:30', lastBus: '22:00', headway: { peak: 10, offPeak: 15 }, role: 'background',
    directions: symmetric({
      outboundHeadsign: '햇살공원',
      inboundHeadsign: '햇살동주민센터',
      stopIds: ['community-center-a', 'home-front-a', 'haessal-park'],
      segmentMinutes: [3, 6],
    }),
  },
];
