# 작업 요청: CBM 진전도 계산 엔진 `src/engine/cbm.js` + 테스트 `tests/engine/cbm.test.js` (각 330줄 이내, 답 전체 28KB 이내)

전공과(성인 특수교육) 학생용 출근 시뮬레이터 v3의 **선생님 화면용 CBM(교육과정 중심 측정) 그래프 계산**입니다.
그래프 그리기(SVG)는 Claude가 하고, 여기서는 **순수 계산**만 만들어 주세요. 당신이 쓴 연습 과정 재구성안의 'CBM 이원화' 설계를 따릅니다:
- **통합 단계 CBM**(주 그래프): 선생님이 'CBM 측정' 체크하고 한 통합 단계(targetId `'INT'`) 판의 점수(total 0~100)
- **하위 환경 숙달 맵**: E1~E8 × Lv.1~3 칸마다 숙달 상태

## 공통 규칙
ES 모듈, 순수 함수(Date·Math.random 금지 — 날짜는 기록의 `at`(밀리초)만 씀, 주 계산은 `weekOf(at, weekStartsOn = 1)` 같은 순수 함수로 KST(UTC+9) 기준). 테스트는 node:test + node:assert/strict.

## 기록 형식 (학생 1명의 기록 배열, 순서 보장 안 됨)
```js
{ at: 1765000000000, targetId: 'INT', level: 2, support: 'ga'|'na'|'da', companyId: 'sunshine-bakery',
  cbm: true|false, total: 83 /* 0~100, null 가능 */, errorFree: true|false, isFullSequence: true|false,
  excluded: true|false /* 선생님이 기록에서 뺌 */, areaScores: { time: 3, prep: 2, walk: 3, board: 1, alight: 3, problem: 2, work: 3 } }
```
`excluded`나 `total == null`, `isFullSequence === false` 인 기록은 CBM 점에서 빼 주세요.

## 1) 통합 단계 CBM 시계열 `cbmSeries(records, { phaseChanges = [], goal = null, baselineCount = 3 })`
- 점: `targetId === 'INT' && cbm === true`인 기록을 시각 순으로 → `points: [{ i /*1부터*/, at, total, level, support, companyId }]`
- **기초선**: 처음 `baselineCount`개 점의 **중앙값** → `baseline: { median, count, complete: boolean }` (3개 미만이면 complete false, median은 있는 점의 중앙값 또는 null)
- **목표선(aim line)**: 기초선 마지막 점 (i=baselineCount, y=median)에서 `goal: { total, byIndex }` (byIndex번째 측정까지 total 도달)로 잇는 직선 → `aimLine: { from: {i, y}, to: {i, y} } | null`
- **추세선**: 기초선 이후 점들(위상 구분 있으면 **마지막 위상의 점들만**)의 최소제곱 직선 → `trend: { slope, intercept, from: {i,y}, to: {i,y}, n } | null` (점 3개 미만이면 null)
- **위상 변경선**: `phaseChanges: [{ at, label }]` (예: 지원 수준 변경, 교수 전략 변경) → `phases: [{ startI, label }]` (그 시각 이후 첫 점의 i). 기초선 끝도 위상으로 넣어 주세요(label '중재').
- **판단 도움말** `decision`: 최근 연속 4개 점과 목표선 비교 (흔히 쓰는 4점 규칙)
  - 4개 모두 목표선 위 → `{ code: 'raise_goal', text: '목표를 올려도 좋아요.' }`
  - 4개 모두 목표선 아래 → `{ code: 'change_teaching', text: '가르치는 방법을 바꿔 볼 때예요.' }`
  - 섞임 → `{ code: 'keep', text: '지금처럼 계속해요.' }`
  - 점이 부족하거나 목표선 없음 → `{ code: 'need_data', text: '측정이 더 필요해요.' }`
  - 추세선 기울기도 함께: 기울기 < 목표선 기울기 × 0.5 이고 최근 점 6개 이상이면 'change_teaching' 우선
- 반환: `{ points, baseline, aimLine, trend, phases, decision, yMax: 100 }`

## 2) 하위 환경 숙달 맵 `masteryMap(records, { targets = ['E1',...,'E8'], levels = [1,2,3], window = 3, masteryTotal = 80 })`
칸마다 (그 targetId·level 기록, excluded 제외, 시각 순):
- `tries`(전체 횟수), `last`(최근 total), `recentAvg`(최근 window개 평균, 반올림)
- `state`: 기록 없음 `'none'` / 최근 window개 모두 total ≥ masteryTotal 이고 그중 errorFree가 1번 이상 `'mastered'` / 기록 있는데 아니면 `'practicing'`
- 반환 `{ [targetId]: { [level]: { tries, last, recentAvg, state } } }`

## 3) 영역별 약점 `weakAreas(records, { lastN = 5 })`
최근 lastN개 기록(전체 대상, excluded 제외)의 areaScores를 영역별 평균(0~3, 소수 1자리) → 낮은 순 정렬 `[{ area, avg, n }]`

## 4) CSV `recordsToCsv(records, { studentName })`
열: `날짜(YYYY-MM-DD KST),시각(HH:MM),학생,연습,단계,지원수준(가/나/다),회사,점수,무오류(O/X),CBM(O/X),제외(O/X),시간관리,준비,걷기,버스타기,내리기,문제해결,직장` — 쉼표·따옴표 들어간 값은 CSV 규칙대로 감싸기, 줄바꿈 `\r\n`, 맨 앞 BOM(`﻿`)으로 엑셀 한글 깨짐 방지. 영역 키: time, prep, walk, board, alight, problem, work.

## 테스트 18개 이상
기초선 중앙값(홀·짝 개수), 3개 미만 complete false, 목표선 양 끝, 추세선 기울기(정확한 숫자로), 위상 변경 후 마지막 위상만 추세, 4점 규칙 3가지 + need_data + 기울기 규칙, excluded·total null·isFullSequence false 제외, 숙달 맵 3상태, 약점 정렬, CSV BOM·이스케이프·KST 날짜(UTC 자정 직전 기록이 KST로는 다음 날).

## 답 형식
각 파일마다 블록 바로 위 줄에 `### src/engine/cbm.js`, `### tests/engine/cbm.test.js` 를 쓰고 ```js 코드 블록. 설명은 짧게.
