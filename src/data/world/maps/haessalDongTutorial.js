// 햇살동 튜토리얼 지도: 교차로 1개짜리 작은 동네 (선생님 결정 2026-12-05: 교차로 하나는 튜토리얼 수준)
// 1단계부터는 haessalDong.js(교차로 4개 바둑판 동네)를 쓴다.
// 좌표: 지도 단위 1600×900 (무대 16:9). 인도·횡단보도·간판은 도식적으로 크게.
// 우측 통행: 큰길(햇살대로)의 아래쪽(남쪽) 인도 = 동쪽(중앙시장·햇살마을 방면) 정류장 a,
//            위쪽(북쪽) 인도 = 서쪽(시청 방면) 정류장 b. 집은 위쪽 → 맞는 정류장에 가려면 길을 건넌다.
//
// edges.kind: 'sidewalk'(인도) | 'crosswalk'(횡단보도, signalId 또는 null=신호 없음) | 'alley'(골목)
// signals.cycle: 초 단위 { green, flash, red } (한국 보행 신호: 초록 → 깜빡임 → 빨강), offset: 시작 어긋남

export const haessalDongTutorial = {
  id: 'haessal-dong-tutorial',
  variantOf: 'haessal-dong', // 같은 동네의 작은 판: 정류장 데이터의 지도 연결은 'haessal-dong' 그대로
  name: '햇살동 (연습용)',
  size: { w: 1600, h: 900 },

  // 기준 경로: 집 → 맞는 정류장 완주 = 회사 데이터의 집→정류장 걷는 시간(분)
  calibration: { from: 'home', to: 'stopA', minutes: 5 },

  nodes: [
    { id: 'home', x: 1000, y: 250, label: '우리 집' },
    { id: 'gate', x: 1000, y: 392, hint: '아파트 정문을 나와 오른쪽으로 가요.' },
    { id: 'cwN', x: 1090, y: 392, hint: '횡단보도 앞이에요. 신호를 봐요.' },
    { id: 'stopB', x: 1260, y: 392 },
    { id: 'farEN', x: 1520, y: 392 },
    { id: 'ne', x: 880, y: 392, hint: '햇살로 횡단보도예요.' },
    { id: 'nw', x: 700, y: 392 },
    { id: 'farWN', x: 230, y: 392 },
    { id: 'neUp', x: 880, y: 90 },
    { id: 'nwUp', x: 700, y: 90 },
    { id: 'cwS', x: 1090, y: 578, hint: '길을 건넜어요. 오른쪽으로 가면 정류장이에요.' },
    { id: 'stopA', x: 1260, y: 578 },
    { id: 'farES', x: 1520, y: 578 },
    { id: 'se', x: 880, y: 578 },
    { id: 'sw', x: 700, y: 578 },
    { id: 'farWS', x: 230, y: 578 },
    { id: 'seDown', x: 880, y: 860 },
    { id: 'swDown', x: 700, y: 860 },
  ],

  edges: [
    { id: 'e-home', a: 'home', b: 'gate', kind: 'alley' },
    { id: 'e-gate-cwN', a: 'gate', b: 'cwN', kind: 'sidewalk' },
    { id: 'e-cwN-stopB', a: 'cwN', b: 'stopB', kind: 'sidewalk' },
    { id: 'e-stopB-farEN', a: 'stopB', b: 'farEN', kind: 'sidewalk' },
    { id: 'e-gate-ne', a: 'gate', b: 'ne', kind: 'sidewalk' },
    { id: 'e-ne-nw', a: 'ne', b: 'nw', kind: 'crosswalk', signalId: 'sig-side-n' },
    { id: 'e-nw-farWN', a: 'nw', b: 'farWN', kind: 'sidewalk' },
    { id: 'e-ne-up', a: 'ne', b: 'neUp', kind: 'sidewalk' },
    { id: 'e-nw-up', a: 'nw', b: 'nwUp', kind: 'sidewalk' },
    { id: 'main-crossing', a: 'cwN', b: 'cwS', kind: 'crosswalk', signalId: 'sig-main' },
    { id: 'e-cwS-stopA', a: 'cwS', b: 'stopA', kind: 'sidewalk' },
    { id: 'e-stopA-farES', a: 'stopA', b: 'farES', kind: 'sidewalk' },
    { id: 'e-cwS-se', a: 'cwS', b: 'se', kind: 'sidewalk' },
    { id: 'e-se-sw', a: 'se', b: 'sw', kind: 'crosswalk', signalId: 'sig-side-s' },
    { id: 'e-sw-farWS', a: 'sw', b: 'farWS', kind: 'sidewalk' },
    { id: 'e-se-down', a: 'se', b: 'seDown', kind: 'sidewalk' },
    { id: 'e-sw-down', a: 'sw', b: 'swDown', kind: 'sidewalk' },
    // 큰길 서쪽에도 횡단보도: 공사로 main-crossing이 막혀도 돌아갈 길이 남는다
    { id: 'west-crossing', a: 'nw', b: 'sw', kind: 'crosswalk', signalId: 'sig-west' },
  ],

  signals: [
    { id: 'sig-main', cycle: { green: 7, flash: 5, red: 18 }, offset: 0 },
    { id: 'sig-side-n', cycle: { green: 7, flash: 5, red: 18 }, offset: 10 },
    { id: 'sig-side-s', cycle: { green: 7, flash: 5, red: 18 }, offset: 20 },
    { id: 'sig-west', cycle: { green: 7, flash: 5, red: 18 }, offset: 15 },
  ],

  // 그리기용 차도 (사각형). dir: 차가 다니는 방향 표시
  roads: [
    { id: 'haessal-daero', name: '햇살대로', x: 0, y: 425, w: 1600, h: 120, lanes: 4, sidewalk: 66, towardWest: '시청 방면', towardEast: '중앙시장 방면' },
    { id: 'haessal-ro', name: '햇살로', x: 735, y: 0, w: 110, h: 900, lanes: 2, sidewalk: 70 },
  ],

  // 건물 (사각형 + 간판). kind는 지붕 색
  buildings: [
    { id: 'b-apt', name: '햇살아파트', kind: 'apartment', x: 900, y: 40, w: 260, h: 300, home: true },
    { id: 'b-stationery', name: '햇살문구', kind: 'shop', x: 1390, y: 220, w: 170, h: 100 },
    { id: 'b-store', name: '햇살편의점', kind: 'store', x: 1180, y: 702, w: 200, h: 104 },
    { id: 'b-pharmacy', name: '햇살약국', kind: 'pharmacy', x: 940, y: 625, w: 160, h: 100 },
    { id: 'b-flower', name: '꽃집', kind: 'shop', x: 420, y: 250, w: 200, h: 100 },
    { id: 'b-post', name: '햇살동 우체국', kind: 'public', x: 380, y: 625, w: 240, h: 110 },
    { id: 'b-school', name: '햇살초등학교', kind: 'public', x: 60, y: 60, w: 360, h: 160 },
    { id: 'b-bank', name: '햇살은행', kind: 'bank', x: 1400, y: 640, w: 170, h: 100 },
  ],

  trees: [[160, 330], [620, 330], [1440, 200], [160, 650], [1500, 800], [980, 800], [300, 820]],

  places: {
    home: 'home',
    stops: {
      'home-front-a': 'stopA', // 아래쪽 인도: 중앙시장 방면 (출근 방향)
      'home-front-b': 'stopB', // 위쪽 인도: 시청 방면 (반대 방향)
    },
  },
};
