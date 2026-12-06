# 작업 요청: 거리 변수 엔진 `src/engine/street.js` + 테스트 `tests/engine/street.test.js` (각 330줄 이내, 답 전체 28KB 이내)

전공과(성인 특수교육) 학생용 출근 시뮬레이터의 걷기 장면(E3 Lv.3 '차와 공사')에 넣을 **순수 로직**만 만들어 주세요. 화면·지도 그리기는 Claude가 합니다.
두 가지입니다: ① 신호등 없는 횡단보도의 차량 통행 판정, ② 공사로 막힌 길과 돌아가기 판정.

## 공통 규칙
- ES 모듈, 순수 함수(Math.random·Date 금지). 시간은 호출하는 쪽이 넘기는 초(`t`, 장면 시작부터 지난 초). 난수: `import { createRng, randInt, pick } from './random.js'` (`createRng(seed)` → rng, `randInt(rng, max)` = 0..max-1 정수, `pick(rng, list)`).
- 지원 수준 `level`: `'ga' | 'na' | 'da'`.
- 지도 그래프는 이미 있는 `import { buildGraph, shortestPath } from './mapGraph.js'`:
  - `buildGraph(map, { blocked = [] })` → `{ map, node: Map<id,{id,x,y}>, edge: Map<id,{id,a,b,...}>, adj: Map<nodeId, [{edgeId, to}]>, blocked: Set }` (blocked 길은 adj에서 빠짐)
  - `shortestPath(g, from, to)` → `{ nodes: [...], length } | null`
  - 지도 형식: `{ id, nodes: [{id,x,y}], edges: [{id, a, b, kind?: 'road'|'crosswalk', signal?: string}] }`. `kind:'crosswalk'`이고 `signal`이 없으면 **신호등 없는 횡단보도**.

## ① 차량 통행 `traffic`
1차원 진행도 타이머 방식(물리 없음). 횡단보도마다 차 일정표를 seed로 미리 만듭니다.
- `planTraffic({ crosswalkIds, level, seed, durationSec = 300 })` → `{ [crosswalkId]: [{ carId, enterAt, passSec, dir: 'L'|'R', kind: 'car'|'bus'|'truck' }] }`
  - 차 사이 간격 4~9초(다는 8~12초로 여유), 한 대가 지나가는 데 `passSec` 2.5~3.5초. `다`는 연속 2대가 붙어 오는 패턴 없음, `가`는 가끔(30%) 연속 2대(간격 1초) — 기다렸다가 두 번째 차도 보내야 하는 연습.
- `carState(plan, crosswalkId, t)` → `{ danger: boolean, cars: [{ carId, progress /*0..1*/, dir, kind }], nextSafeAt /* 지금 위험하면 다시 안전해지는 시각, 아니면 t */, approaching: boolean }`
  - progress ∈ [0.15, 0.80]인 차가 하나라도 있으면 `danger`. progress ∈ [0, 0.15)면 `approaching`(다가오는 중: 이때 건너면 위험 — 역시 danger로 침).
- `decideCross(plan, crosswalkId, t)` → `{ ok: boolean, code: null | 'cross_while_car', message }`. 위험하면 ok false, 메시지 "차가 지나갈 때까지 기다려요." (차분한 말투).
- 대기 기록 리듀서: `initCrossing({ crosswalkId, level })`, `crossingReducer(state, action)`:
  - `{ type:'ARRIVE', t }`(횡단보도 앞 도착), `{ type:'TRY_CROSS', t, plan }`, `{ type:'LOOK', t }`(좌우 보기 버튼, 가는 필수 아님·다는 첫 횡단 때 안내)
  - 위험할 때 TRY_CROSS → `errors.crossWhileCar+1`, 상태 `blocked`(1.5초 동안 다시 못 누름: `blockedUntil = t+1.5`)
  - 안전할 때 TRY_CROSS → `crossed: true`. 도착 후 한 번도 안 보고(LOOK 없이) 0.5초 안에 건넜으면 allowed `no_look`(나·다만).
  - `crossingSummary(state)` → `{ crosswalkId, crossed, counts: { crossWhileCar, noLook }, waitSec }`

## ② 공사 길 `construction`
- `planConstruction({ map, from, to, blockedEdgeId = null, seed })` → `{ blockedEdgeId, detour: { nodes, length } , direct: { nodes, length } }`
  - `blockedEdgeId`가 없으면 `from→to` 최단 경로 위의 길 중 하나(횡단보도 아닌 'road' 우선, 시작·끝 길은 제외)를 seed로 고름. 막아도 다른 길로 갈 수 있어야 함(없으면 다른 길 선택, 끝까지 없으면 null).
- `detourCheck({ map, blockedEdgeId, pos, to })` → 지금 노드 `pos`에서 갈 수 있는 길 각각에 대해 `{ edgeId, to, blocked, closerToGoal }` 배열 (closerToGoal = 그 길로 가면 막힌 그래프 기준 남은 최단 거리가 줄어드는가). 화면에서 '다' 수준 힌트 화살표용.
- 걷기 기록 리듀서: `initDetour({ map, blockedEdgeId, from, to, level })`, `detourReducer(state, action)`:
  - `{ type:'TRY_EDGE', edgeId }`: 막힌 길이면 `errors.enterConstruction+1`, 피드백 "공사 중이에요. 다른 길로 가요." (이동 안 함). 아니면 이동(`pos` 갱신, `path`에 추가).
  - 같은 노드를 3번째 다시 지나가면 allowed `detour_backtrack`(헤매는 중) 1번 기록.
  - `pos === to`면 `done`.
  - `detourSummary(state)` → `{ blockedEdgeId, done, steps, counts: { enterConstruction, backtrack }, extraLength /* 걸은 길이 - 우회 최단 길이 */ }`

## ③ 채점 어댑터 `fromStreet({ crossings: crossingSummary[], detour: detourSummary | null })`
반환 `{ errors: [{grade, code, n}], help: { hints: 0, revealed: 0, reasons: [] } }`
- 차 다가올 때 건너려 함 → **critical** `cross_while_car` (n=횟수)
- 공사 길로 들어가려 함 → task `enter_construction`
- no_look, detour_backtrack → allowed

## 테스트 (node:test + node:assert/strict, 16개 이상)
같은 seed → 같은 일정표, 다 수준 간격 ≥ 8초, 가 수준에 연속 2대가 나올 수 있음(여러 seed로 확인), 위험/안전 판정 경계(0.15·0.80), nextSafeAt 이후 안전, blocked 1.5초, 공사 길 고르기(막아도 도달 가능), 막힌 길 시도 오류, 우회 완주 done, 되돌아가기 allowed, 어댑터 등급.
테스트용 작은 지도(노드 6~8개, 2×3 격자 + 신호 없는 횡단보도 1개)는 테스트 파일 안에 직접 적어 주세요.

## 답 형식
각 파일마다 블록 바로 위 줄에 `### src/engine/street.js`, `### tests/engine/street.test.js` 를 쓰고 ```js 코드 블록. 설명은 짧게.
