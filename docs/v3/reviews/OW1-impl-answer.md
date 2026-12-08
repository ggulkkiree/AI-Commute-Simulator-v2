아래는 제공해 주신 요청 내용만을 바탕으로 정리한 **OW1(오픈월드 M11 기반 엔진 및 테스트) 구현 계획**입니다. (도구·셸 명령 미사용)

---

## 1. 목표 및 범위

- **구현 대상**: 오픈월드(M11) 순수 엔진 모듈, 학생 기록 스키마 v1→v2 마이그레이션, 단위 테스트
- **제외 대상**: UI 코드 일체(Claude 담당), 지정되지 않은 기타 파일 수정
- **원칙**: 순수 함수 기반 불변 상태 관리, 기존 `unlockProgress` 수정 금지, 한국어 주석 및 기존 코드/테스트(`node:test` + `assert/strict`) 스타일 준수

---

## 2. 변경 파일 목록 (예정)

| 구분 | 파일 경로 | 역할 |
|---|---|---|
| 신규 | `src/engine/clamp.js` | `clamp` 공용 유틸 분리 (순환 import 방지) |
| 신규 | `src/engine/openWorld.js` | 오픈월드 기본값·정규화·진입 판정·시드·일차 진행 순수 함수 |
| 수정 | `src/engine/records.js` | `SCHEMA_VERSION = 2`, 학생 `openWorld` 통합, v1→v2 마이그레이션, `updateOpenWorld`, `clamp` re-export |
| 신규 | `tests/engine/openWorld.test.js` | `openWorld.js` 전체 단위 테스트 |
| 수정 | `tests/engine/records.test.js` | v1→v2 마이그레이션·백업 왕복·`updateOpenWorld` 테스트 보강 및 `SCHEMA_VERSION` 기대값 2로 갱신 |

> **순환 import 방지 설계**  
> `records.js`가 `openWorld.js`를 import하는 동시에 `openWorld.js`가 `records.js`의 `clamp`를 가져오면 순환 참조가 발생합니다. 이를 막기 위해 `clamp`를 `src/engine/clamp.js`로 분리하고, `records.js`에서 `export { clamp } from './clamp.js'`로 re-export하여 기존의 `import { clamp } from './records.js'` 호출부가 깨지지 않도록 유지합니다. (만약 새 파일 추가를 피해야 한다면 `openWorld.js` 내부에 `clamp`를 복제하는 대안도 가능합니다.)

---

## 3. 세부 구현 설계

### 3.1 `src/engine/openWorld.js` (신규, 순수 함수만)

#### 상수 및 기본 상태
- `export const OW_OVERRIDES = ['auto', 'open', 'lock']`
- `export function defaultOpenWorld()` — 호출마다 새 객체/배열 반환(공유 참조 방지):
  ```js
  {
    override: 'auto',
    phase: 'unemployed',
    day: 0,
    attempt: 0,
    trust: 50,
    savings: 0,
    cardBalance: 10000,
    centerAttendance: 0,
    skills: {},
    job: null,
    offers: [],
    quests: {},
    weekLog: [],
    badges: [],
    strikes: 0,
  }
  ```

#### `normalizeOpenWorld(raw)`
깨진 타입(문자열·`NaN`·`null` 등)과 허용 범위를 벗어난 값을 모두 안전하게 복구합니다. 숫자는 `typeof v === 'number' && Number.isFinite(v)`로 먼저 검증한 뒤 `clamp`를 적용해 `'50'` 같은 문자열 숫자가 조용히 통과하지 않도록 합니다.

| 필드 | 정규화 규칙 |
|---|---|
| `override` | `OW_OVERRIDES`에 없으면 `'auto'` |
| `day`, `attempt`, `centerAttendance` | 0 이상 정수 (`clamp(Math.trunc(v), 0, Number.MAX_SAFE_INTEGER)`), 비숫자면 `0` |
| `trust` | `0~100` (`clamp(v, 0, 100)`), 비숫자면 `50` |
| `savings` | `0~10,000,000` 정수, 비숫자면 `0` |
| `cardBalance` | `0~10,000,000` 정수, 비숫자면 `10000` |
| `strikes` | `0~3` 정수, 비숫자면 `0` |
| `skills` | plain object만 허용. 각 `jobType`별로 `{ level: 0~3 정수, completed: >=0 정수, recentAcc: 0~100 유한 숫자 배열 최대 5개(최근 5개 유지) }` |
| `job` | `null` 또는 `{ companyId, jobType, rank: 1~3 정수, wage: >=0 정수, startTime: 'HH:MM', hiredDay: >=0 정수 }`. 필수 문자열(`companyId`, `jobType`) 누락 또는 `startTime`이 `00:00~23:59`(`/^([01]\d|2[0-3]):[0-5]\d$/`)에 맞지 않으면 `null` 처리 |
| `phase` | `job !== null`이면 무조건 `'employed'`, `job === null`이면 무조건 `'unemployed'`로 강제 일치 |
| `offers` | 배열만 허용. 항목별 `id`·`companyId`·`jobType`(비어있지 않은 문자열), `tier`(`'entry'|'mid'|'top'`), `wage`(정수), `startTime`(`00:00~23:59`), `receivedDay`(0 이상 정수) 검증 → 깨진 항목 제외 → `id` 기준 중복 제거 → 최대 3개 유지 |
| `quests` | plain object만 허용. 값이 `'pending' | 'active' | 'done'`인 키만 유지 |
| `weekLog` | 배열만 허용. 항목별 `{ day: >=0 정수, onTime: bool, early: bool, lateMin: >=0 정수, workedHours: >=0 숫자, workAcc: 0~100 숫자, missedCondition: bool }` 정규화 후 최대 5개 유지 |
| `badges` | 배열만 허용. 비어있지 않은 문자열만 추려 중복 제거 |

#### `canEnterOpenWorld({ history, support, override, rule })`
- `src/engine/scoring.js`의 `unlockProgress(history, rule)`을 그대로 import해 호출하며, 반환 객체는 항상 `{ allowed, reason, progress }` 형태를 유지합니다.
- 판정 우선순위:
  1. `override === 'open'` → `{ allowed: true, reason: 'open', progress }`
  2. `override === 'lock'` → `{ allowed: false, reason: 'lock', progress }`
  3. 그 외(`'auto'` 포함):
     - `rule.support`에 `support`가 없으면 → `{ allowed: false, reason: 'support', progress }`
     - `progress.unlocked === true` → `{ allowed: true, reason: 'unlocked', progress }`
     - 그 외 → `{ allowed: false, reason: 'notYet', progress }`

#### 시드·일차·오버라이드 함수
- `makeDailySeed(studentId, day, attempt)` → `` `ow-${studentId}-d${day}-t${attempt}` ``
- `startDay(ow, { retry = false } = {})`
  - `base = normalizeOpenWorld(ow)`
  - `retry`가 참이면 `{ ...base, attempt: base.attempt + 1 }` (`day` 유지)
  - 거짓이면 `{ ...base, day: base.day + 1, attempt: 1 }`
- `setOpenWorldOverride(ow, override)`
  - `base = normalizeOpenWorld(ow)`
  - `OW_OVERRIDES.includes(override) ? override : 'auto'`를 적용한 새 객체 반환

---

### 3.2 `src/engine/records.js` (수정)

1. **`SCHEMA_VERSION = 2`** 로 상향.
2. **`clamp` re-export**: `src/engine/clamp.js`에서 import 후 `export { clamp }` 유지.
3. **학생 정규화 및 기본값**:
   - `defaultStudents`의 각 학생에 `openWorld: defaultOpenWorld()` 추가.
   - `normalizeStudent(s)`에서 `openWorld: normalizeOpenWorld(s?.openWorld)` 반영.
4. **v1 → v2 마이그레이션 (`migrate`)**:
   - `migrated`는 `from !== 2` 기준으로 판정.
   - 각 학생 객체에 `openWorld` 기본값만 보강(`normalizeStudent` 경유).
   - `records`(연습 판 기록), `checkpoints`, `custom`, `cbmPlan`, `assignment` 등 기존 필드는 값·길이·순서 모두 변경 없이 보존.
5. **백업 호환 (`makeBackup` / `readBackup`)**:
   - 백업 생성·복원 경로에서 학생의 `openWorld` 필드가 누락되지 않는지 확인하고 왕복 보존 보장.
6. **새 함수 `updateOpenWorld(state, studentId, fn)`**:
   - `state`를 변경하지 않고(불변), `studentId`와 일치하는 학생만 찾아 `fn(normalizeOpenWorld(student.openWorld))` 호출.
   - `fn` 반환값을 다시 `normalizeOpenWorld`로 정규화해 저장.
   - 일치하지 않는 다른 학생 객체와 최상위 `records`·`checkpoints` 등은 그대로 유지.

---

### 3.3 테스트 계획

#### `tests/engine/openWorld.test.js` (신규)
- **`defaultOpenWorld` / `normalizeOpenWorld`**:
  - 기본값 필드 및 호출 간 독립성(배열/객체 참조 분리) 확인
  - 문자열 `trust`, 음수 `savings`·`cardBalance`, 범위 초과 숫자 보정
  - `'25:00'` 등 잘못된 시각 차단 vs `'00:00'`·`'14:30'`·`'23:59'` 허용
  - `offers` 5개 → 3개 절단 및 `id` 중복 제거
  - `job` 있음 + `phase: 'unemployed'` → `'employed'` 교정 / `job: null` + `phase: 'employed'` → `'unemployed'` 교정
  - `skills`·`weekLog` 최대 길이 및 범위, `quests`·`strikes` 정규화
- **`canEnterOpenWorld`**:
  - `override: 'open'` / `'lock'` 우선 판정
  - `support: 'da'` 학생이 `'auto'`에서 `reason: 'support'`로 막히고 `'open'`이면 허용됨
  - `support: 'ga'` + 기록 부족 → `reason: 'notYet'`
  - `unlockRule` 기준(INT Lv2 `ga` 무오류 3판, 서로 다른 회사 2곳) 충족 기록 → `allowed: true, reason: 'unlocked'` 및 `progress` 검증
- **`makeDailySeed` / `startDay` / `setOpenWorldOverride`**:
  - 동일 `(studentId, day, attempt)`는 동일 시드, 같은 날 `attempt`가 다르면 다른 시드
  - `startDay` 일반 진행(`day+1, attempt=1`) 및 재시도(`day` 유지, `attempt+1`)와 불변성
  - `setOpenWorldOverride` 유효값 반영 및 모르는 값 `'auto'` 폴백

#### `tests/engine/records.test.js` (수정/보강)
- 기존 `SCHEMA_VERSION === 1` 기대 단언을 `2`로 업데이트.
- **v1 → v2 마이그레이션**: `schemaVersion: 1` 데이터(학생·`records`·`checkpoints`·`custom` 포함) 입력 시 `schemaVersion: 2`, `migrated: true`, 학생별 `openWorld` 기본값 부여, `records` 길이·내용 및 `checkpoints`·`custom` 무손실 확인.
- **백업 왕복**: `makeBackup` → `readBackup` 후 학생의 커스텀 `openWorld` 데이터 유지 확인.
- **`updateOpenWorld`**: 대상 학생만 업데이트(타 학생 불변), `fn`이 깨진 값을 반환해도 정규화되어 저장됨을 검증.

---

## 4. 구현 착수 전 확인 사항 (파일 미열람 기준)

실제 코드 작성 단계에 들어가면 아래 항목을 먼저 읽고 세부 시그니처를 맞춘 뒤 구현합니다.

1. `src/engine/records.js`: `clamp`의 정확한 구현, `migrate`의 반환 형식, `makeBackup`/`readBackup`의 직렬화·필드 필터링 여부
2. `src/engine/scoring.js` & `src/data/practice.js`: `unlockProgress(history, rule)`의 정확한 입력 레코드 필드명·반환 shape와 `unlockRule`의 export 이름
3. `docs/v3/GOAL.md`(M11 절), `docs/v3/reviews/M11-plan-review.md`, `M11-plan-claude-notes.md`: 세부 필드명·경계값(예: `weekLog`/`recentAcc` 절단 방향을 최근 5개로 할지 등)에 대한 추가 합의 사항
4. 전체 테스트 스위트에서 `SCHEMA_VERSION === 1`을 검사하는 다른 테스트 파일 존재 여부 (`npm test`로 검증)

---

## 5. 검증 계획

- `npm test` (`node --test`) 실행으로 신규 테스트(`openWorld.test.js`), 보강된 `records.test.js`, 기존 전체 테스트 통과 확인
- 완료 후 수정/신규 파일 목록과 `npm test` 결과 요약 보고

> 이 계획대로 구현을 진행해도 될지 확인해 주시면, 파일 읽기부터 테스트 통과까지 순서대로 진행하겠습니다.
