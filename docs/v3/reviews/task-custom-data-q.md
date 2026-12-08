# 과제: M9 선생님 편집 화면용 '사용자 데이터' 엔진 (customData.js) + 테스트

햇살시 출근 시뮬레이터 v3 (React 19 + Vite 7, 특수교육 전공과 학생용 태블릿 앱). 데이터는 순수 JS 객체(`world`)이고, 선생님이 **학교 주변 실제 이름**으로 바꾸고 **하위 환경 연습 레벨을 직접 추가**할 수 있는 편집 화면을 만든다.
화면(Editor.jsx)·저장·앱 연결은 Claude가 한다. **당신은 순수 엔진 파일 1개와 테스트 파일 1개**를 써 주세요.

## 만들 파일
1. `src/engine/customData.js` — 순수 함수만 (Date·Math.random·localStorage 금지, 입력을 바꾸지 않음)
2. `tests/engine/customData.test.js` — `node:test` + `node:assert/strict`, 실제 데이터 `import { world } from '../../src/data/index.js'` 와 `import { validateWorld } from '../../src/data/index.js'` 사용

## 저장 모양 (custom)
```js
{
  version: 1,
  stops:     { [stopId]: { name?, arsId?, toward? } },          // 정류장 (짝 정류장 a/b는 화면에서 이름을 함께 바꿈 — 엔진은 id별로 받음)
  routes:    { [routeId]: { number? } },                          // 버스 번호
  companies: { [companyId]: { name?, job?, startTimes? } },       // 회사
  people:    { [personId]: { name? } },                           // 담당자 이름 (예: '김 팀장님')
  levels:    [ { targetId, baseLevel, title, easy?, companyId?, weather?, incidents?, incidentPool?, busCount? } ], // 하위 환경 레벨 추가
}
```

## 요구 함수
### `normalizeCustom(raw)` → 항상 올바른 모양
- raw가 없거나 이상하면 `{ version: 1, stops: {}, routes: {}, companies: {}, people: {}, levels: [] }`
- 문자열은 앞뒤 공백 제거, 빈 문자열인 필드는 버림(=기본값 사용). 이름류 최대 길이: 정류장 name 12, toward 16, 회사 name 14, job 20, 사람 name 10, 레벨 title 16, easy 20 (넘으면 자름)
- arsId: 숫자 5자리 문자열만 남김(아니면 버림). number(버스 번호): `^[0-9A-Za-z가-힣-]{1,6}$`만 남김
- startTimes: `HH:MM`(05:00~12:59) 문자열 배열, 중복 제거·정렬, 최대 4개, 비면 버림
- 키가 문자열이 아니거나 값이 객체가 아니면 버림. 비어 버린 항목 `{}`도 버림
- levels: 최대 12개. targetId는 `E1`~`E8`만(ORI·INT는 안 받음 — 통합 단계는 오픈월드 해금·CBM 기준이라 고정). baseLevel 1~3 정수. title 필수(없으면 버림). weather는 문자열 배열(최대 5). incidents 0~2 정수. incidentPool 문자열 배열 또는 null. busCount 2~5 정수 또는 생략. companyId 문자열 또는 생략.

### `applyCustom(world, custom)` → 새 world (원본 불변, 바뀐 배열·객체만 새로 만들고 나머지는 공유해도 됨)
1. **정류장**: name·arsId·toward 덮어쓰기.
   - 어떤 정류장 이름이 바뀌면, **다른 정류장들의 toward가 정확히 `${옛 이름} 방면`이면 `${새 이름} 방면`으로** 같이 바꿈 (단, 그 정류장에 toward 덮어쓰기가 따로 있으면 그것이 우선).
   - 노선 행선판(`directions.outbound/inbound.headsign`)은 **항상 그 방향 마지막 정류장의 (새) 이름**으로 다시 계산 (validateWorld가 같아야 함을 검사함).
2. **노선**: number 덮어쓰기, 이때 `announce`는 `${number}번`으로.
3. **회사**: name·job·startTimes 덮어쓰기.
4. **사람**: name 덮어쓰기.
5. **레벨 추가**: `world.practice.environments`에서 targetId 환경을 찾아, `levels[baseLevel]`을 깊은 복사한 뒤 덮어써서 **다음 빈 번호(4, 5, …, 최대 9)** 로 추가. 같은 환경에 여러 개면 4, 5, 6 순서.
   - 덮어쓰기: `title`, `easy`(없으면 `'선생님이 만든 연습'`), `companyId`(있으면; `'random'` 또는 회사 id), `random.weather`(있으면), `random.incidents`(있으면), `random.incidentPool`(있으면, null이면 키 삭제), busCount(있으면 sequence 안 모든 `scene: 'busStop'` 항목의 `params.busCount`), `custom: true` 표시.
   - `random.incidents > 0`인데 `contactRule`이 없으면 `contactRule: 'whenLate'`를 넣어 줌 (validateWorld 규칙).
   - 새 practice 객체를 만들고 `world.stages`는 `expandPractice(newPractice)`(import from './practice.js')로 다시 만듦. `world.practice`도 새 객체로.
   - 존재하지 않는 targetId·baseLevel이면 그 레벨은 건너뜀.
6. 결과 world에 `customApplied: true`.

### `validateCustom(world, custom)` → `{ ok, errors: string[] }` (한국어 문장, 선생님이 읽음)
- `applyCustom` 결과에 `validateWorld`(아래 시그니처)를 돌린 오류 + 추가 검사:
  - arsId 중복은 validateWorld가 잡음(그대로 사용).
  - **버스 번호 중복**: 서로 다른 노선이 같은 number면 `버스 번호 '200'이 두 노선에 있어요` 같은 문장.
  - **정류장 이름 중복**: 짝(pairStopId)이 아닌 서로 다른 정류장이 같은 이름이면 오류 (`정류장 이름 '중앙시장'이 겹쳐요`) — 학생이 헷갈리지 않게. 단 원래 데이터에 이미 있는 중복(예: 기존 데이터끼리)은 원래 world에서도 중복이면 무시.
  - 레벨: weather id가 world.weather에 없으면, incidentPool id가 world.incidents에 없으면, companyId가 'random'도 아니고 world.companyPool에도 없으면 오류.
- `ok = errors.length === 0`

### `diffCount(custom)` → 바꾼 항목 수 (화면 표시용: stops+routes+companies+people 키 수 + levels 길이)

### `pairBaseOf(stopId)` → `'home-front-a'` → `'home-front'`, 끝이 `-a`/`-b`가 아니면 그대로

## 참고 코드
`validateWorld(w)` 는 `src/data/index.js`에서 export, 오류 문자열 배열을 돌려줌 (id 중복, arsId 5자리·중복, 짝 정류장, 노선 headsign = 마지막 정류장 이름, 회사 노선 순서, 레벨 1~3 존재, 단계 날씨·사건 id 존재, 사건 있으면 contactRule 'whenLate' 등).

`expandPractice(p)` (src/engine/practice.js):
```js
export const targetsOf = (p) => [p.orientation, ...p.environments, p.integration];
export const stageIdOf = (targetId, level) => (targetId === 'ORI' ? 'ORI' : `${targetId}-L${level}`);
export function expandPractice(p) {
  const out = [];
  for (const t of targetsOf(p)) {
    for (const [lv, L] of Object.entries(t.levels)) {
      out.push({ id: stageIdOf(t.id, Number(lv)), targetId: t.id, level: Number(lv), title: `${t.name} · ${L.title}`, easy: L.easy, order: L.order,
        companyId: L.companyId, random: L.random, timePlan: L.timePlan ?? 'A', street: L.street ?? { level: 1 }, contactRule: L.contactRule ?? null,
        guided: Boolean(t.guided), planned: L.planned ?? t.planned ?? null, rounds: L.rounds ?? 1, sequence: L.sequence });
    }
  }
  return out;
}
```
(`custom: true`도 stage에 실리도록 expandPractice는 그대로 두고, applyCustom에서 만든 stage 중 custom 레벨에 해당하는 것에 `custom: true`를 붙여 주세요.)

world 모양 (src/data/index.js):
```js
const practice = { ...practiceModule }; // { COMPANY_POOL, orientation, environments: [...], integration, busPools, IMPLEMENTED_SCENES, ... }
const stages = expandPractice(practice);
export const world = { city, stops, routes, companies, items, people, weather, incidents, recoveries, stages, practice, busPools: practice.busPools, companyPool: practice.COMPANY_POOL, rubric, supportLevels };
```

정류장 데이터 예:
```js
// pair('home-front', { name: '햇살아파트', arsA: '11104', arsB: '11105', towardA: '중앙시장 방면', towardB: '시청 방면', ... }) →
{ id: 'home-front-a', name: '햇살아파트', district: 'haessal-dong', isTerminal: false, arsId: '11104', toward: '중앙시장 방면', side: 'A', pairStopId: 'home-front-b', landmark: '햇살편의점 앞', hasBit: true, imageKey: 'stop-default', map: { mapId: 'haessal-dong' } }
{ id: 'city-hall-terminal', name: '시청', district: 'city-hall', arsId: '11001', toward: null, side: 'T', pairStopId: null, landmark: '시청 광장', hasBit: true, isTerminal: true, imageKey: 'stop-default', map: null }
```
실제 정류장 id: city-hall-terminal, community-center-a/b, home-front-a/b, pharmacy-a/b, central-market-a/b, villa-front-a/b, bakery-front-a/b, village-terminal, blue-library-a/b, byeolbit-park-a/b, byeolbit-station, haessal-park, byeolbit-village 등 (기·종점은 toward null).

노선 예:
```js
{ id: 'r200', number: '200', announce: '이백 번', busType: 'trunk', fare: 1500, firstBus: '05:30', lastBus: '23:00', transferEligible: true, headway: { peak: 10, offPeak: 15 }, role: 'commute',
  directions: { outbound: { headsign: '햇살마을', stopIds: ['city-hall-terminal', 'community-center-a', 'home-front-a', 'pharmacy-a', 'central-market-a', 'villa-front-a', 'bakery-front-a', 'village-terminal'], segmentMinutes: [4,3,3,4,5,2,4] },
                inbound:  { headsign: '시청', stopIds: [...reverse, a↔b 바꿈], segmentMinutes: [...] } } }
```
노선 id: r200, r510, r202, r2000, r200-1, r310, r152, r7211, rvillage06.

회사 예: `{ id: 'sunshine-bakery', name: '햇살 베이커리', job: '제과·제빵 보조', startTimes: ['09:00', '09:30', '10:00'], contactPersonId: 'bakery-manager', routeId: 'r200', ... }` (회사: sunshine-bakery, blue-library, byeolbit-cafe, green-logistics. companyPool = ['sunshine-bakery', 'blue-library'])
사람 예: `{ id: 'bakery-manager', name: '김 팀장님', role: 'manager', companyId: 'sunshine-bakery' }`
날씨 id: sunny, rain, hot, cold, dust, snow. 사건 id: oversleep, bus-delay, crowded-bus, construction, stop-relocated, bit-broken, card-low-balance, sudden-rain, shift-earlier.

연습 레벨 예 (E4):
```js
{ id: 'E4', name: '정류장', icon: '🚏', rubricAreas: ['board'], taskAnalysis: [...],
  levels: {
    1: { title: '번호 보고 타기', easy: '내 버스 번호를 찾아요', order: 1, rounds: 3, companyId: 'sunshine-bakery', random: { startTime: true, weather: ['sunny'], incidents: 0, busPool: 'plain' }, street: { level: 1 },
      sequence: [{ scene: 'busStop', rubricArea: 'board', params: { busCount: 3 } }, { scene: 'result' }] },
    2: { ..., random: { startTime: true, weather: ['sunny'], incidents: 0, busPool: 'tricky' }, ... },
    3: { ... } } }
```
주의: `random` 객체는 여러 레벨이 같은 객체(`sunny`)를 공유하므로 **반드시 복사 후 수정**.

## 테스트 (최소 14개)
- normalizeCustom: 빈 입력, 길이 자르기, 잘못된 arsId·번호·시간 버리기, startTimes 정렬·중복 제거, ORI/INT 레벨 거부, levels 최대 12
- applyCustom: 원본 불변(깊은 동결 후 적용), 정류장 이름 바꾸면 행선판·다른 정류장 toward가 따라 바뀜(예: 'central-market-a/b' 이름을 '시장역'으로 → 'home-front-a'.toward '시장역 방면'), 종점 이름 바꾸면 노선 headsign이 바뀜(village-terminal → r200 outbound headsign), 버스 번호와 announce, 회사·사람 덮어쓰기, 레벨 추가 → `E4-L4` 단계 생기고 custom: true·title·busCount 반영·원래 E4-L1의 random이 안 바뀜, 사건 넣으면 contactRule 'whenLate'
- validateCustom: 기본(빈 custom)은 ok, 버스 번호 중복 오류, 정류장 이름 중복 오류(짝은 괜찮음), arsId 중복 오류, 없는 날씨·회사 오류, applyCustom 결과가 validateWorld를 통과(오류 0)
- diffCount, pairBaseOf

## 답 형식
각 파일마다 블록 바로 위 줄에 `### src/engine/customData.js`, `### tests/engine/customData.test.js` 처럼 경로를 쓰고 ```js 코드 블록. 설명은 짧게.
