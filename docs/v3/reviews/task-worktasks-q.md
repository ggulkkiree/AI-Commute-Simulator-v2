# 작업 요청: 근무 미니 과제 엔진 (순수 JS 모듈 + 테스트를 통째로 써 주세요)

배경: 특수교육대상 전공과(성인) 학생용 출근 시뮬레이터 v3. 하위 환경 E7(출근해서 일하기)과 나중의 오픈월드(취업 생활 모드)에서 함께 쓸 **회사별 간단한 근무 과제** 엔진. 태블릿 터치(끌기 또는 '물건 누르기 → 놓을 곳 누르기'), 한 판 30~60초, 가/나/다 지원 수준(가=독립, 나=부분 지원·힌트 1회, 다=집중 지원·누르기 전용·선택지 적게·제한 시간 없음).

회사 4곳: `sunshine-bakery`(제과 보조: 주문 수량대로 빵을 상자에 담기), `blue-library`(사서 보조: 책 라벨 색·번호대로 책장 칸에 꽂기), `byeolbit-cafe`(바리스타 보조: 레시피 순서대로 재료 누르기), `green-logistics`(포장·분류: 상자를 지역 바구니로, 찌그러진 상자는 '확인 필요'로).

## 코드 규칙 (이 프로젝트)
- ES 모듈, 순수 함수만(React·DOM·Math.random 사용 금지). 난수는 아래 시드 RNG를 인자로 받음:
  `import { createRng, pick, shuffle, randInt, sample } from './random.js'` — `createRng(seed)`는 `() => 0~1` 함수, `pick(rng, arr)`, `shuffle(rng, arr)`(새 배열), `randInt(rng, n)`(0~n-1), `sample(rng, arr, k)`.
- 상태 기계는 reducer 형태: `init(...) → state`, `reducer(state, action) → state`(불변), `summary(state) → 채점용 요약`.
- 테스트는 `node:test` + `node:assert/strict`, 파일 `tests/engine/workTasks.test.js`, import 경로 `../../src/engine/workTasks.js`.
- 주석은 한국어, 짧게.

## 써 줄 것
### 1) `src/engine/workTasks.js`
- `TASKS` 정의(회사 id → 과제 종류: `countPack` | `sortByLabel` | `sequence` | `sortWithReject`) 와 수준별 설정(라운드 수, 종류 수, 제한 시간(초, 다=null), 조작 'dragOrTap'|'tapOnly', 힌트 허용 횟수).
- `createWorkTask(companyId, { level: 'ga'|'na'|'da', seed, rounds? })` → 상태: `{ kind, companyId, level, round, rounds, items: [...], slots: [...], target(라운드 목표), placed, events: [], phase: 'working'|'roundDone'|'done', hintsUsed, errors }`
  - countPack: 주문 카드(예: 식빵 2·크루아상 3), 쟁반의 빵들 → 상자. 다=1종, 나=2종, 가=3종.
  - sortByLabel: 책 6권(라벨 `{ color, number }`), 책장 칸 3개(다=2칸·색만, 나=색+번호, 가=번호만 보고).
  - sequence: 음료 3잔, 레시피 단계 4개(컵→얼음→커피→물/우유). 다=다음 누를 재료 표시(hint 상시), 가=레시피 카드 접힘.
  - sortWithReject: 상자 8개(지역 스티커 햇살·별빛·중앙, 일부 찌그러짐). 다=바구니 2개(정상/확인 필요)·찌그러짐 1개, 나=3+1, 가=3+1·찌그러짐 2개.
- `workReducer(state, action)`: `{ type: 'place', itemId, slotId }`, `{ type: 'pressStep', stepId }`(sequence), `{ type: 'hint' }`, `{ type: 'submitRound' }`(countPack 포장 완료), `{ type: 'tick', seconds }`(제한 시간; 다는 무시), `{ type: 'timeUp' }`.
  - 틀린 곳에 놓으면 받아들이지 않고 `errors.push({ code, itemId })` + 물건은 제자리(놓기 실패). 다 수준은 틀리면 즉시 정답 칸 표시(`revealed`).
  - 라운드 완료 판정, 다음 라운드 생성(시드 기반으로 매번 다르게), 마지막 라운드 끝나면 `done`.
- `workSummary(state)` → `{ companyId, kind, completedRounds, rounds, correct, wrongPlacements, hintsUsed, revealed, timedOut, durationSec }` (채점 어댑터가 쓸 것: 끝까지 했는가=완수, 틀린 놓기 수, 도움 수).
- 같은 시드 → 같은 과제(재현), 다른 시드 → 다른 배치(외우기 방지).

### 2) `tests/engine/workTasks.test.js`
- 4종 모두: 생성 → 정답대로 놓아 완수 → summary 확인
- 틀리게 놓으면 거부·오류 기록, 다 수준은 revealed
- 시드 재현성, 다른 시드면 다름
- 제한 시간: 가/나는 timeUp 시 done+timedOut, 다는 tick 무시
- countPack 수량 초과·부족 상태에서 submitRound 시 오류
최소 10개 테스트.

답에는 **두 파일 전체 코드**를 각각 ```js 블록으로(파일 경로를 블록 바로 위 줄에 `### 경로`로 표시), 그 아래 설계 의도 5줄 이내.
