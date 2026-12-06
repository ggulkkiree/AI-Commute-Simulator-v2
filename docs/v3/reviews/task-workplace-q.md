# 작업 요청: E7 출근해서 일하기 엔진 `src/engine/workplace.js` + 테스트 `tests/engine/workplace.test.js` (각 380줄 이내, 답 전체 30KB 이내)

전공과(성인 특수교육) 학생용 출근 시뮬레이터입니다. E7 '출근해서 일하기'는 장면 3개로 이어집니다:
`clockIn`(출근 도장 → 준비물 점검 → 출근 인사) → `work`(회사별 직무, 이미 있는 `workTasks.js`) → `clockOut`(정리 → 퇴근 도장 → 퇴근 인사).
여기서는 **clockIn·clockOut 엔진과 세 장면의 채점 어댑터**만 만들어 주세요. 화면(React)은 Claude가 만듭니다.

## 공통 규칙
- ES 모듈, 순수 함수(Math.random·Date 금지). 난수는 `import { createRng, pick, shuffle, sample } from './random.js'` — 시그니처는 `createRng(seed)`, `pick(rng, list)`, `shuffle(rng, list)`(새 배열), `sample(rng, list, n)`.
- 지원 수준 `level`은 `'ga' | 'na' | 'da'` (가=혼자, 나=부분 도움, 다=많은 도움).
- 상태의 `feedback`은 `{ tone: 'info'|'success'|'warn'|'error', text }` (화면에 글자 + 음성으로 그대로 나감, 짧고 쉬운 존댓말, 학생을 탓하지 않는 말투).
- 상태에 `done: true`가 되면 장면 끝. 힌트는 액션 `ASK_HINT`(누를 때마다 `hints+1`, 3번째부터는 정답 보여 주기 = `revealed+1`, 정답 대상 id를 `state.revealTarget`에).
- 채점 어댑터 반환: `{ errors: [{ grade: 'critical'|'task'|'allowed', code, n }], help: { hints, revealed, reasons: string[] } }`. 장면 점수는 critical이 있으면 0, task나 정답 보기·힌트 2번 이상이면 1, 힌트 1번이면 2, 아니면 3입니다.

## 1) clockIn
`initClockIn({ company, items, packedItemIds, level, seed, missingItem = false })`
- `company`: `{ id, name, job, requiredItems: string[], extraItems: string[] }` (예: 햇살 베이커리, extraItems `['name-tag']`)
- `items`: 물건 목록 `{ id, name }[]`, `packedItemIds`: 앞 장면에서 챙긴 물건 id (없으면 회사 필요 물건 전부 챙겼다고 봄)
- `missingItem: true`면 회사 extraItems 하나를 일부러 가방에서 뺌 (E7 Lv.3 과제: 빠진 걸 담당자께 말씀드리기)
- 단계(`phase`): `'stamp'` → `'items'` → `'greet'` → done
  - **stamp**: 단말기에 사원증 찍기. 액션 `STAMP_CARD`(정답) / `TAP_WRONG`(엉뚱한 곳 탭 = 다 수준은 오류 아님, 가·나는 allowed `wrong_tap`). 도장 시각 안내 피드백.
  - **items**: 오늘 필요한 물건(회사 requiredItems+extraItems) 체크리스트. 학생이 가방 속 물건을 하나씩 눌러 확인(`CHECK_ITEM {itemId}`). 필요 없는 물건을 '필요해요'라고 누르면 task `wrong_item_check`. 다 확인하면 `ITEMS_DONE`. 빠진 물건이 있을 때는 선택지 `REPORT_MISSING`(담당자께 말씀드리기, 정답) / `IGNORE_MISSING`(그냥 일하기 = task `missing_item_unreported`) 중 하나를 골라야 다음으로.
  - **greet**: 담당자에게 출근 인사 고르기. 선택지 3개(가) / 3개(나) / 2개(다) 중 정답 1개: "안녕하세요, 오늘도 잘 부탁드립니다." 같은 출근 인사. 오답 예: 퇴근 인사("수고하셨습니다, 먼저 가보겠습니다"), 반말("안녕~"), 무시하고 바로 일하기. 액션 `GREET {optionId}`. 오답은 task `wrong_greeting`, 다시 고르게 함. 첫 오답 뒤 맞히면 오류는 그대로 남음(스스로 고침 아님).
- `clockInSummary(state)` → `{ scene:'clockIn', level, stamped, missingItemId, reportedMissing, counts: { wrongTap, wrongItemCheck, unreported, wrongGreeting }, help }`
- `fromClockIn(summary)`

## 2) clockOut
`initClockOut({ company, level, seed })`
- 단계: `'tidy'` → `'stamp'` → `'greet'` → done
  - **tidy**: 정리 순서 고르기(회사별 3단계, 예: 베이커리 "도구 씻기 → 앞치마 벗기 → 자리 닦기"는 순서 자유가 아니라 데이터에 정한 순서). 가=4개 중 3개 순서대로 누르기(방해 1개: 예 "그냥 집에 가기"), 나=3개, 다=3개 중 다음 할 일 하나씩(이미 한 건 흐리게). 액션 `TIDY_STEP {stepId}`. 순서 틀림 task `wrong_tidy_order`, 방해 항목 task `skip_tidy`.
  - **stamp**: 퇴근 도장 `STAMP_CARD`. 도장 없이 `LEAVE`(바로 나가기)를 누르면 task `missed_clock_out`, 그리고 "퇴근 도장을 찍어요" 안내 후 다시 stamp.
  - **greet**: 퇴근 인사 (정답 "수고하셨습니다. 내일 뵙겠습니다." 류, 오답: 출근 인사·반말·인사 없이 나가기). task `wrong_greeting`.
- 회사 4곳 각각의 정리 단계 데이터를 `TIDY_STEPS` 상수로 (id: `sunshine-bakery`, `blue-library`, `byeolbit-cafe`, `green-logistics`; 모르는 회사는 기본 세트).
- `clockOutSummary`, `fromClockOut`

## 3) work 어댑터 `fromWork(summary)`
이미 있는 `workTasks.js`의 `workSummary(state)`가 돌려주는 값:
`{ companyId, kind, completedRounds, rounds, correct, wrongPlacements, hintsUsed, revealed, timedOut, durationSec }`
- `wrongPlacements` > 0 → task `work_wrong_placement` (n = 개수). 단 1개뿐이면 allowed로(실수 한 번은 허용).
- `timedOut` → task `work_timeout`. `completedRounds < rounds` → task `work_incomplete`.
- help: `{ hints: hintsUsed, revealed, reasons: [] }`

## 테스트 (node:test + node:assert/strict, 15개 이상)
`import { test } from 'node:test'`. 같은 seed → 같은 상태, 각 단계 정답 흐름 끝까지 done, 각 오류 코드가 어댑터에 나오는지, 다 수준 선택지 개수, missingItem 시 빠진 물건이 회사 extraItems 중 하나, 힌트 3번째에 revealTarget, 모르는 회사 기본 정리 세트.
테스트용 회사·물건 데이터는 테스트 파일 안에 직접 적어 주세요.

## 답 형식
각 파일마다 블록 바로 위 줄에 `### src/engine/workplace.js`, `### tests/engine/workplace.test.js` 를 쓰고 ```js 코드 블록. 설명은 짧게.
