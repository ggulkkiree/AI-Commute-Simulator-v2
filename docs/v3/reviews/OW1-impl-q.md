# OW1 구현 요청 — Antigravity (2026-12-08)

오픈월드(M11)의 기반 엔진과 테스트만 만들어 주세요. UI는 만들지 마세요(Claude가 합니다).
계획: docs/v3/GOAL.md "M11" 절, docs/v3/reviews/M11-plan-review.md, M11-plan-claude-notes.md

## 읽을 코드
- src/engine/records.js (SCHEMA_VERSION=1, migrate, normalizeStudent, makeBackup/readBackup)
- src/engine/scoring.js `unlockProgress(history, rule)` (이미 있음 — 재사용, 바꾸지 말 것)
- src/data/practice.js `unlockRule` (support: ['ga'], passes 3, distinctCompanies 2)
- src/engine/random.js `hashSeed`
- tests/engine/records.test.js (테스트 형식: node:test + assert/strict)

## 만들 것

### 1. 새 파일 src/engine/openWorld.js (순수 함수만)
- `OW_OVERRIDES = ['auto', 'open', 'lock']`
- `defaultOpenWorld()` → 
  `{ override: 'auto', phase: 'unemployed', day: 0, attempt: 0, trust: 50, savings: 0, cardBalance: 10000, centerAttendance: 0, skills: {}, job: null, offers: [], quests: {}, weekLog: [], badges: [], strikes: 0 }`
  - `phase`: 'unemployed' | 'employed'
  - `skills`: `{ [jobType]: { level 0~3, completed 정수>=0, recentAcc: 숫자 0~100 배열 최대 5개 } }`
  - `job`: null 또는 `{ companyId, jobType, rank 1~3, wage 정수, startTime 'HH:MM', hiredDay }`
  - `offers`: 최대 3개 `{ id, companyId, jobType, tier 'entry'|'mid'|'top', wage, startTime, receivedDay }`
  - `quests`: `{ [questId]: 'pending'|'active'|'done' }`
  - `weekLog`: 최대 5개 `{ day, onTime: bool, early: bool, lateMin: 정수>=0, workedHours, workAcc 0~100, missedCondition: bool }`
  - `strikes`: 근태 경고 횟수 0~3 (해고 규칙은 OW6에서 — 지금은 자리만)
- `normalizeOpenWorld(raw)` → 깨진 값·모르는 값은 기본값으로. 숫자는 records.js의 `clamp` 재사용(import). trust 0~100, savings·cardBalance 0~10,000,000 정수, day·attempt·centerAttendance 0 이상 정수. 'HH:MM' 형식 검사(00:00~23:59, 오후 허용). job이 있는데 phase가 'unemployed'면 phase='employed'로, job이 없으면 'unemployed'로 맞춤. offers는 3개까지, id 중복 제거.
- `canEnterOpenWorld({ history, support, override, rule })` → `{ allowed: boolean, reason: 'open'|'lock'|'unlocked'|'notYet'|'support' , progress }`
  - override 'open' → 항상 allowed(reason 'open'), 'lock' → 항상 막힘('lock')
  - 'auto': rule.support에 support가 없으면 막힘('support', 다 수준 등은 선생님이 열어야 함), 아니면 `unlockProgress(history, rule)`의 unlocked로 판정('unlocked' | 'notYet'). progress에는 unlockProgress 결과
- `makeDailySeed(studentId, day, attempt)` → 문자열 `ow-${studentId}-d${day}-t${attempt}` (같은 날 다시 하기는 attempt가 달라서 시드가 다름)
- `startDay(ow, { retry })` → 새 ow 반환: retry면 day 그대로 attempt+1, 아니면 day+1, attempt=1
- `setOpenWorldOverride(ow, override)` → 모르는 값이면 'auto'

### 2. src/engine/records.js 수정
- `SCHEMA_VERSION = 2`
- 학생마다 `openWorld` 필드: `normalizeStudent`에서 `openWorld: normalizeOpenWorld(s?.openWorld)` (없으면 기본값). defaultStudents에도 기본값
- migrate: v1 → v2는 학생에게 openWorld 기본값만 추가. **records(연습 판 기록)·checkpoints·custom·cbmPlan·assignment는 그대로**. migrated는 from !== 2
- 새 함수 `updateOpenWorld(state, studentId, fn)` → fn(ow)의 결과를 normalizeOpenWorld 해서 그 학생에만 저장 (불변)
- 순환 import 주의: openWorld.js가 records.js의 clamp를 쓰면 records.js가 openWorld.js를 import할 때 순환이 생김 → clamp를 openWorld.js 안에 복사하거나 작은 공용 파일(src/engine/clamp.js)로 빼고 records.js가 그걸 re-export. 기존 `import { clamp } from './records.js'` 하는 곳이 깨지지 않게.

### 3. 테스트 tests/engine/openWorld.test.js (+ records.test.js 보강)
- defaultOpenWorld/normalizeOpenWorld: 깨진 값(문자열 trust, 음수 savings, '25:00' 시간, offers 5개, job 있는데 phase unemployed) 고침
- canEnterOpenWorld: open/lock/support('da' 학생은 auto에서 막힘, open이면 들어감)/notYet/unlocked (unlockRule로 INT Lv2 ga 무오류 3판·회사 2곳 기록 만들어서)
- makeDailySeed: 같은 날 attempt 다르면 다름, 같으면 같음 / startDay 동작
- records v1 저장값(schemaVersion 1, 학생·records·checkpoints·custom 포함)을 migrate → schemaVersion 2, 학생마다 openWorld 기본값, records 길이·내용 그대로, migrated true
- 백업(makeBackup → readBackup) 왕복에서 openWorld 유지
- updateOpenWorld가 다른 학생은 안 바꾸고, 깨진 결과는 고쳐 저장

## 지키기
- 기존 테스트 모두 통과: `npm test` (node --test). 기존 테스트 중 SCHEMA_VERSION 1을 기대하는 것은 2로 고쳐도 됨
- 한국어 주석, 기존 코드 스타일. 다른 파일은 건드리지 말 것
- 끝나면 바꾼 파일 목록과 npm test 결과 요약을 답으로
