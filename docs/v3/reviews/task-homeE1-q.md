# 작업 요청 (1/2): 전날 준비 엔진 `src/engine/homeE1.js` + 테스트 `tests/engine/homeE1.test.js`

**중요: 이전 답은 너무 길어 잘렸어요. 이번엔 E1 장면(card·alarm·bag)만, 코드는 간결하게(파일당 400줄 이내), 테스트 10개 이상.** 내보낼 것: `initCard, cardReducer, cardSummary, makeWakeOptions, initAlarm, alarmReducer, alarmSummary, initBag, bagReducer, bagSummary, makeBagItems, fromCard, fromAlarm, fromBag, fmt`. import 경로: `./random.js`, 테스트는 `../../src/engine/homeE1.js`.

배경: 특수교육대상 전공과(성인) 학생용 출근 시뮬레이터 v3. 아래 '장면 명세'(당신이 이전에 쓴 E1·E2 명세)를 **순수 JS 상태 기계**로 구현해 주세요. 화면(React)은 다른 사람이 만들고, 이 엔진의 상태·액션·요약만 씁니다.

## 코드 규칙 (이 프로젝트)
- ES 모듈, 순수 함수만(React·DOM·Math.random·Date 금지). 난수: `import { createRng, pick, shuffle, randInt, sample } from './random.js'` — `createRng(seed)`는 `() => 0~1`, `pick(rng, arr)`, `shuffle(rng, arr)`(새 배열), `randInt(rng, n)`(0~n-1), `sample(rng, arr, k)`.
- 시각은 '자정부터 분'(예: 9:30 = 570). 시각 문자열 변환 도우미는 이 파일 안에 `fmt(min)` → 'H:MM'.
- 장면마다 `initXxx(input) → state`, `xxxReducer(state, action) → state`(불변), `xxxSummary(state) → 채점용 요약` 을 내보냄. 지원 수준 `level: 'ga'|'na'|'da'`(가=독립, 나=되묻기 1회·강조, 다=보기 2개·카드 비교·누르기 위주).
- 채점 어댑터도 내보냄: `fromCard(summary)`, `fromAlarm`, `fromBag`, `fromMorning`, `fromWeatherApp`, `fromEntryItems` → `{ errors: [{ grade: 'critical'|'task'|'allowed', code, n }], help: { hints, revealed, reasons: [] } }` (우리 채점 규칙: critical=안전·도착 실패(이 장면들에선 거의 없음: 지각 확정 정도), task=판단·절차 실패, allowed=스스로 고침(감점 없음); help hints 1번=2점, 2번 이상·revealed=1점).
- 테스트: `node:test` + `node:assert/strict`, 파일 `tests/engine/homeTasks.test.js`, import `../../src/engine/homeTasks.js`. 장면마다 정상/오답/되묻기 후 수정/다 수준/시드 재현 테스트, 최소 18개.
- 주석은 한국어, 짧게.

## 입력 데이터 모양 (이미 있음 — import 하지 말고 init 인자로 받기)
- plan(출근 계획): `{ startTime, wakeUp, leaveHome, atStop, busArrival, routineMinutes, arrivalBuffer: 10, busNumber, headsign }`
- routine: `[{ activityId, minutes }]` (세수·양치 wash 5, 샤워 shower 15, 옷 dress 10, 아침 breakfast 15, 약 medicine 2, 가방 bag 5, 머리 hair 5)
- items: `[{ id, name, imageKey, neutral?, distractor? }]` — transit-card, phone, umbrella, mask, coat, fan, water, boots(neutral), name-tag, apron, work-gloves, game·snack·pillow·doll(distractor)
- company: `{ id, name, requiredItems: [...], extraItems: [...], startTimes: ['09:00', ...], walkMinutes: { homeToStop, stopToCompany } }`
- weather: `{ id, name, effects: [{ type: 'requireItem', itemIds, mode: 'all'|'any' }, ...] }` (sunny, rain→umbrella, hot→water|fan(any), cold→coat, dust→mask, snow→coat)

## 내보낼 것 (이름 고정)
`initCard, cardReducer, cardSummary, makeWakeOptions` / `initAlarm, alarmReducer, alarmSummary` / `initBag, bagReducer, bagSummary, makeBagItems` / `initMorning, morningReducer, morningSummary` / `initWeatherApp, weatherAppReducer, weatherAppSummary` / `initEntryItems, entryItemsReducer, entryItemsSummary, requiredForDay` / `fromCard, fromAlarm, fromBag, fromMorning, fromWeatherApp, fromEntryItems` / `fmt`
- card: method 'A'(보기 고르기: 가 4개·나 3개·다 2개, 오답 보기 = 준비 시간 빼먹음/출근 시각 그대로/여유 없이 등), 'B'(타임라인 블록: 블록 목록·놓기·검증), 'C'(지도 앱 값 `{ walkMinutes, busMinutes, busNumber, headsign }`을 읽어 출발 시각 고르기).
- 답에는 **두 파일 전체 코드**를 각각 ```js 블록으로(블록 바로 위 줄에 `### 경로`), 그 아래 설계 의도 5줄 이내.

## 장면 명세 (당신의 이전 답)
# E1 전날 준비 · E2 아침 준비 장면 구현 명세 (M7용)

> **공통 전제**
> - **대상/톤**: 특수교육대상 전공과 성인 학습자, 태블릿 터치(최소 터치 영역 `56×56px` 이상), **성인 해요체**, 모든 안내 문구는 음성(TTS/녹음) 재생(20자 안팎).
> - **지원 수준(`supportLevel`) 공통 규칙**:
>   - `가` (독립): 힌트 버튼만 제공(직접 누르면 `asks++`). 오답 시 오류 안내만 주고 스스로 수정(1회 수정 성공 시 `allowed`).
>   - `나` (강조·되묻기 1회): 1차 오답 시 핵심 단서 하이라이트 + 되묻기(`hints++`). 2차 오답 시 정답 강조(`revealed = true`).
>   - `다` (보기 2개·카드 비교·누르기 위주): 드래그를 **누르기(탭) 배치**로 대체. 보기 2개 병렬 비교. 1차 오답 시 단서 강조 + 되묻기(`hints++`), 2차 오답 시 정답 테두리 강조(`revealed = true`).
> - **공통 시간 계산 기준(5분 정렬)**:
>   - `rawWakeMin = leaveTimeMin - prepMinutes`
>   - 알람이 5분 단위이므로 **정답 기상 시각(`correctWake`)은 늦지 않도록 5분 내림(`Math.floor(rawWakeMin / 5) * 5`)** 적용. (예: `약 2분` 포함으로 `07:13`이면 `07:10`이 정답)
> - **시드(`seed`) 기반 매판 변동 요소**: 회사(출근 시각 포함), 날씨, 방해 물건 2~3개 선정, 보기 카드 순서 및 오답 보기 조합.

---

## 1. E1 장면 흐름 (`card` → `alarm` → `bag`)

### 공통 요약 필드 베이스
```ts
type BaseSceneSummary = {
  sceneId: 'card' | 'alarm' | 'bag' | 'morning' | 'weatherApp' | 'entryItems';
  level: 1 | 2 | 3;
  supportLevel: '가' | '나' | '다';
  asks: number;          // 학생이 '도움말/다시 듣기 외 힌트' 버튼 누른 횟수
  hints: number;         // 시스템이 단서 강조·되묻기 제공 횟수
  revealed: boolean;     // 정답을 직접 강조·노출했는지 여부
  selfCorrected: boolean;// 힌트/정답 노출 전 스스로 오답을 고쳐 통과했는지 여부
  wrongAttempts: number; // 총 오답 제출 횟수
  elapsedSec: number;    // 장면 소요 시간(초)
};
```

---

### 1-1. `card` — 출근 안내 카드 (기상 시각 계산)

레벨에 따라 **방식 A(Lv.1) / 방식 B(Lv.2) / 방식 C(Lv.3)** 중 하나를 렌더링합니다.

#### (1) 방식 A (Lv.1): 카드 보고 일어날 시각 고르기
- **화면 구성**:
  - 좌측(또는 상단) **출근 안내 카드**: 회사 로고·이름, 출근 시각(`09:30`), 여유 10분, 이동 시간(버스 번호·소요 시간), 정류장 도착 시각, **집에서 나갈 시각**(굵게 강조), **내 준비 시간(`prepMinutes`분)** 요약 배지.
  - 우측(또는 하단) **일어날 시각 보기 카드**: `가` 4개 / `나` 3개 / `다` 2개. 각 카드에 `오전/오후 HH:MM` + 작은 아날로그 미니 시계 표시.
  - 상단 우측: `다시 듣기` 버튼, `도움` 버튼.
- **학생 조작(터치)**:
  - 보기 카드 1개 탭 → 선택 테두리 활성화 → 하단 `정했어요` 버튼 탭(또는 `다` 수준에서는 카드 2개 비교 영역에 선택한 카드가 확대되며 `이 시각으로 할까요?` 확인 버튼 탭).
- **오답 보기 생성 규칙** (정답 `W = correctWake`, 나갈 시각 `L = leaveTime`, 출근 시각 `S = workStart`, 준비 시간 `P = prepMinutes`, 모든 값은 5분 단위 정렬·중복 제거):
  1. **유형 1 — 준비 시간 누락(`L`)**: 집에서 나갈 시각 그대로. (`다` 수준 2개 보기일 때 **1순위 오답**)
  2. **유형 2 — 출근 시각 그대로(`S`)**: 이동·준비 시간 모두 무시. (`나` 수준 3개 보기일 때 2순위 추가)
  3. **유형 3 — 준비 시간 절반 누락 또는 너무 이른 시각**: `L - floor5(P / 2)` 또는 `W - 60`(1시간 너무 이름) 중 시드 선택. (`가` 수준 4개 보기일 때 3순위 추가)
  - **충돌 방지**: 생성된 오답이 정답 `W`와 같거나 5분 이내로 겹치면 `W + 30`, `W - 45`, `W + 60` 순으로 폴백. 보기 배치는 시드로 셔플.
- **정답/오답 판정 규칙**:
  - `chosenWake === correctWake` → 정답.
  - `chosenWake > correctWake` → 오답(유형: `late_wake`, 지각 위험).
  - `chosenWake < correctWake` → 오답(유형: `too_early`, 너무 이름).
- **오답 시 반응(가/나/다별)**:
  - `가`: 선택 카드 빨간 흔들림 + 오류 유형만 안내("시간이 부족해요" / "너무 빨라요"). 단서 강조 없음. 다시 선택 가능.
  - `나`: 1차 오답 시 안내 카드의 `나갈 시각`과 `내 준비 시간` 2곳 노란색 점멸(`hints++`) + 되묻기. 2차 오답 시 정답 카드 테두리 초록 점멸(`revealed = true`).
  - `다`: 2개 카드에 `나갈 시각 - 내 준비 시간` 비교 막대를 겹쳐 보여줌(`hints++`). 2차 오답 시 정답 카드에 손가락 아이콘+초록 테두리 강조(`revealed = true`).

#### (2) 방식 B (Lv.2): 타임라인에 블록 끌어 놓기
- **화면 구성**:
  - 상단 **가로(또는 세로) 역방향 타임라인**: 오른쪽 끝이 `출근 시각(S)`으로 고정. 10분/15분 눈금 표시. 타임라인 위에 **고정 슬롯(빈 점선 칸)**이 오른쪽→왼쪽 순으로 배치됨.
  - 하단 **블록 트레이**:
    - 고정 블록 3종: `여유 시간 (10분)`, `버스·걷기 이동 (예: 35분)`(또는 `걷기` + `버스 타기` 분리 가능 — **총 블록 3~4개로 제한해 5분 내 완료 보장**), `내 준비 활동 (예: 45분)`(내 루틴 아이콘 묶음 표시).
    - **블록 수 기준**:
      - `다`: 3블록 (`여유 10분`, `버스·걷기`, `내 준비`)
      - `나`/`가`: 4블록 (`여유 10분`, `버스 타기`, `정류장 걷기`, `내 준비`)
    - 시드로 `가` 수준에만 방해 블록 1개 추가 가능(예: `TV 보기 30분`) — 단, 놓으면 즉시 안내 후 트레이로 되돌림.
  - 좌측 끝 계산 결과 말풍선: 블록이 모두 채워지면 왼쪽 끝 눈금이 자동 계산되어 `일어날 시각: 오전 07:10`으로 표시되고, 확인 버튼(`이 시각 맞아요`) 활성화.
- **학생 조작(터치)**:
  - `가`/`나`: 트레이의 블록을 타임라인의 해당 슬롯에 **드래그 앤 드롭**(근접 시 자석 스냅, 클릭 후 슬롯 탭도 보조 허용).
  - `다`: **누르기 전용** — 현재 채울 슬롯이 반짝이고, 하단 블록 2개(정답 블록 vs 다른 블록) 중 맞는 블록을 탭하면 자동 이동.
- **놓는 규칙·검증**:
  - 역방향 배치 순서(오른쪽 출근 시각 기준):
    - 3블록: `[내 준비]` ← `[버스·걷기]` ← `[여유 10분]` ← `출근`
    - 4블록: `[내 준비]` ← `[정류장 걷기]` ← `[버스 타기]` ← `[여유 10분]` ← `출근`
  - **순서 유연성**: 타임라인 합계 시각(`correctWake`)을 구하는 게 목적이므로, `버스 타기`와 `정류장 걷기`가 인접 교환된 경우는 **허용(자동 정렬)**하고, `여유 10분`이 출근 직전이 아니거나 `내 준비`가 맨 왼쪽(집)이 아닌 경우에만 위치 오답 처리.
  - 모든 필수 블록 배치 완료 후, 학생이 왼쪽 끝 시각을 읽고 하단 2~3개 버튼 중 해당 시각을 최종 확정(또는 `확인` 탭).
- **오답 시 반응(가/나/다별)**:
  - `가`: 잘못 놓은 블록 원위치 탄성 복귀 + 짧은 피드백("집에서 먼저 준비해요").
  - `나`: 1차 오답 시 맞는 슬롯 점선 테두리 노란 강조(`hints++`). 2차 오답 시 블록-슬롯 연결 화살표 표시(`revealed = true`).
  - `다`: 1차 오답 시 오답 블록 흐리게 처리(`hints++`), 2차 오답 시 정답 블록 맥동 강조(`revealed = true`).

#### (3) 방식 C (Lv.3): 휴대폰 지도 앱으로 계산하기
- **화면 구성**:
  - 화면 중앙에 **가상 스마트폰 프레임(지도 앱 UI)** 표시:
    - 상단 검색바: 출발지 `우리 집` → 도착지 `[회사명]` (예: `햇살 베이커리`)
    - 경로 결과 카드 1개(또는 `가` 수준 2개 중 추천 경로 선택):
      - **총 소요 시간** (예: `40분`)
      - **버스 번호** (예: `200번`, 색상 배지) + **종점(방면)** (예: `중앙역 방면`)
      - 세부 타임라인 요약: `집 → (도보 5분) → 정류장 → (200번 25분) → 하차 → (도보 10분) → 회사`
  - 우측(또는 하단) **2단계 입력 패널**:
    - **1단계(정보 읽기 확인)**: "몇 번 버스를 타고, 몇 분 걸려요?" → 버스 번호 / 소요 시간 칩 고르기(시드 기반 2~4개 보기).
    - **2단계(출발·기상 시각 고르기)**: 지도에서 읽은 소요 시간 + 여유 10분 + 내 준비 시간을 보고 **집에서 나갈 시각** → **일어날 시각** 카드 선택(가 4개 / 나 3개 / 다 2개).
- **학생 조작(터치)**:
  - 지도 앱 경로 카드를 스크롤/탭해 정보 확인 → 1단계 칩 탭 → 2단계 시각 카드 탭 → `정했어요` 탭.
- **정답/오답 판정 규칙**:
  - 1단계: `chosenBus === company.busNo && chosenTravelMin === plan.travelMinutes`
  - 2단계: `chosenLeave === plan.leaveTime && chosenWake === correctWake`
- **오답 시 반응(가/나/다별)**:
  - `가`: 틀린 항목만 빨간 테두리("지도 앱을 다시 봐요").
  - `나`: 1차 오답 시 스마트폰 지도 앱 내 해당 수치(버스 번호 또는 소요 시간) 형광펜 강조(`hints++`). 2차 오답 시 계산식(`09:30 - 10분 - 40분 = 08:40`) 팝오버 표시(`revealed = true`).
  - `다`: 보기 2개로 축소, 1단계/2단계 모두 지도 앱의 해당 숫자에 화살표 표시(`hints++`), 2차 오답 시 정답 칩 강조(`revealed = true`).

#### `card` 음성 문구 (해요체, 20자 안팎)
| 상황 | 음성 문구 |
|---|---|
| 진입(방식 A) | "내일 몇 시에 일어나면 좋을까요?" |
| 진입(방식 B) | "시간 블록을 차례대로 놓아 보세요." |
| 진입(방식 C) | "지도 앱을 보고 나갈 시각을 정해요." |
| 오답(늦은 시각) | "그때 일어나면 출근이 늦어요." |
| 오답(너무 이름) | "조금 너무 일찍 일어나는 거예요." |
| 오답(블록 위치) | "준비와 이동 순서를 다시 봐요." |
| 되묻기(`나`/`다`) | "나갈 시각에서 준비 시간을 빼 봐요." |
| 정답 | "맞아요! 내일 기상 시각을 정했어요." |

#### `card` 요약 필드
```ts
type E1CardSummary = BaseSceneSummary & {
  sceneId: 'card';
  method: 'A' | 'B' | 'C';
  correctWake: string;        // "07:10" (24h HH:MM)
  chosenWake: string;         // 학생 최종 선택
  firstChosenWake: string;    // 최초 시도값 (스스로 수정 판별용)
  wakeErrorType: 'none' | 'late' | 'too_early';
  // 방식 B 전용 (optional)
  placedBlocksCount?: number;
  blockMisplacements?: number;
  // 방식 C 전용 (optional)
  mapBusCorrect?: boolean;
  mapTravelCorrect?: boolean;
  chosenLeave?: string;
  correctLeave?: string;
};
```

---

### 1-2. `alarm` — 알람 맞추기

- **화면 구성**:
  - 중앙 **가상 스마트폰 알람 설정 화면**:
    - 상단 작은 리마인드 배지: `목표 시각: 오전 7시 10분` (`가` 수준은 숨김/접힘, 탭하면 확인 가능; `나`/`다`는 항상 표시).
    - **오전 / 오후** 토글 버튼 (2개 세그먼트).
    - **시(`HH`)** 조절기: 위 `+` 버튼 / 숫자 표시 / 아래 `-` 버튼 (1~12 순환, 12↔1 전환 시 오전/오후 자동 유지하고 명시적 탭으로 변경).
    - **분(`MM`)** 조절기: 위 `+` 버튼 / 숫자 표시 / 아래 `-` 버튼 (**5분 단위**: `00, 05, 10, ..., 55`).
    - **알람 켜짐 스위치**: `ON / OFF` 큰 토글 스위치 (초기값은 시드에 따라 50% 확률로 `OFF`로 시작해 스위치를 켜는 절차를 연습).
    - 하단 **저장** 버튼 (`알람 저장`).
- **학생 조작(터치)**:
  - `오전/오후` 탭, 시 `+`/`-` 탭, 분 `+`/`-` 탭(길게 누르기 금지·오입력 방지), 켜짐 스위치 탭, `알람 저장` 탭.
- **정답/오답 판정 규칙**:
  - **초기 알람 시각**: 정답에서 시드로 ±35~95분 떨어진 시각(예: `08:00`)으로 세팅.
  - **정답 조건**:
    1. `alarmEnabled === true` (스위치 ON)
    2. `alarmTimeMin === correctWakeMin` (정확히 일치. 단, **±5분 중 이른 쪽(-5분)** 예: `07:05`는 `allowed` 경고 없이 통과? → **명확화를 위해 정확 일치만 정답, -5분은 "5분 일찍 맞췄네요, 좋아요!"로 `allowed` 통과, +5분 이상은 지각 위험 `wrong` 처리**).
  - **오류 유형**:
    1. `alarm_off`: 시각은 맞든 틀리든 스위치가 `OFF`인 채로 저장.
    2. `wrong_ampm`: 시·분은 맞는데 오전/오후가 반대(예: 13:00 카페 출근 준비를 오전 11시가 아닌 오후 11시로 맞춤).
    3. `wrong_time_late`: 목표보다 늦은 시각.
    4. `wrong_time_early`: 목표보다 10분 이상 이른 시각.
- **오답 시 반응(가/나/다별)**:
  - `가`: 저장 차단 + 오류 원인만 음성·텍스트 안내("알람이 꺼져 있어요" / "시각을 다시 확인해요").
  - `나`: 1차 오답 시 틀린 컨트롤(스위치 또는 시/분 또는 오전/오후)에 노란 테두리 점멸 + 목표 시각 배지 강조(`hints++`). 2차 오답 시 목표 시·분 숫자 옆에 화살표 방향(`▲`/`▼`) 안내(`revealed = true`).
  - `다`: 1차 오답 시 틀린 부위만 크게 확대·강조(`hints++`). 2차 오답 시 `목표 시각으로 맞추기` 보조 버튼 활성화 또는 눌러야 할 `+`/`-`/스위치 버튼 직접 점멸(`revealed = true`).
- **음성 문구 (해요체, 20자 안팎)**:
  | 상황 | 음성 문구 |
  |---|---|
  | 진입 | "일어날 시각으로 알람을 맞춰요." |
  | 오답(꺼짐) | "알람 스위치가 꺼져 있어요." |
  | 오답(오전/오후) | "오전인지 오후인지 다시 봐요." |
  | 오답(늦은 시각) | "목표 시각보다 늦게 맞췄어요." |
  | 오답(이른 시각) | "목표 시각보다 너무 빨라요." |
  | 되묻기(`나`/`다`) | "위에 적힌 시각과 똑같이 맞춰요." |
  | 정답 | "좋아요! 알람을 잘 맞췄어요." |
- **요약 필드**:
```ts
type E1AlarmSummary = BaseSceneSummary & {
  sceneId: 'alarm';
  correctWake: string;       // "07:10"
  savedAlarm: string;        // "07:10"
  alarmEnabledOnSave: boolean;
  savedWhileOffCount: number;// 꺼진 채 저장 시도 횟수
  wrongAmPmCount: number;    // 오전/오후 오류 횟수
  wrongTimeCount: number;    // 시·분 오류 횟수
  earlyMarginAccepted: boolean; // -5분 허용 통과 여부
};
```

---

### 1-3. `bag` — 전날 가방 챙기기

- **화면 구성**:
  - 상단 **내일 예보 + 출근 정보 띠 배너**:
    - `[회사명]` 아이콘 + 회사 준비물 힌트(예: `가`=회사명만, `나`=회사 준비물 글자 표시, `다`=회사 준비물 아이콘 표시).
    - **내일 날씨 예보 배지**: 예) `내일 예보: 비 🌧️` (E1에서는 "내일 예보" 기준으로 날씨 물건을 미리 챙기되, 맑음(`sunny`)이면 날씨 물건 없음).
  - 중앙 좌측: **열린 가방 영역** (넣은 물건 칩/아이콘들이 가방 안에 차곡차곡 표시, 탭하면 다시 꺼내기 가능).
  - 중앙 우측(또는 하단 트레이): **물건 카드 8~10개** (시드로 순서 셔플):
    - **필수 공통 (2개)**: `교통카드`, `휴대폰`
    - **필수 회사 준비물 (0~2개)**:
      - 햇살 베이커리: `이름표`, `앞치마`
      - 푸른 도서관: `이름표`
      - 별빛 카페: 없음 (`[]`)
      - 초록 물류: `작업 장갑`
    - **내일 예보 날씨 물건 (0~2개)**:
      - `sunny`: 없음
      - `rain`: `우산` (필수) + `장화` (중립, 풀에 포함 가능)
      - `hot`: `손선풍기`, `물병` (2개 모두 필수, 단 `다` 수준은 1개 이상 또는 2개 표시)
      - `cold`: `두꺼운 겉옷` (필수)
      - `dust`: `마스크` (필수)
      - `snow`: `두꺼운 겉옷`, `우산` (필수) + `장화` (중립)
    - **방해 물건 (2~3개)**: `게임기`, `과자`, `베개`, `인형` 중 시드 선택.
    - **비해당 날씨 물건(오답 distractor, 1~2개)**: 내일 예보와 맞지 않는 날씨 물건으로 총 카드 수 **8~10개**를 맞춤 (`다`는 8개 고정, `나` 9개, `가` 10개).
  - 하단: `다 챙겼어요` 확인 버튼.
- **학생 조작(터치)**:
  - `가`/`나`: 물건 카드를 가방 영역으로 **드래그 앤 드롭**(탭해서 넣기/빼기도 병행 허용).
  - `다`: **누르기 전용** — 물건 카드를 탭하면 가방으로 쏙 들어가고, 가방 안 물건을 탭하면 밖으로 나옴.
- **정답/오답 판정 규칙**:
  - `requiredItems = ['교통카드', '휴대폰', ...companyItems, ...forecastRequiredItems]`
  - `neutralItems`: `rain` 또는 `snow`일 때 `장화`는 **중립(넣어도 안 넣어도 정답, 감점 없음)**. (그 외 날씨의 장화는 엣지 케이스 섹션 참조)
  - `forbiddenItems`: 방해 물건(`게임기`, `과자`, `베개`, `인형`) 및 내일 예보와 무관한 날씨 물건.
  - **정답 조건**: `requiredItems` 모두 포함 **AND** `forbiddenItems` 0개 포함.
  - **오류 유형**:
    - `missing_essential`: `교통카드` 또는 `휴대폰` 누락
    - `missing_company`: 회사 준비물 누락
    - `missing_weather`: 내일 예보 물건 누락
    - `distractor_packed`: 방해 물건 포함
    - `wrong_weather_item`: 예보와 맞지 않는 날씨 물건 포함
- **오답 시 반응(가/나/다별)**:
  - `가`: `다 챙겼어요` 탭 시 결과 피드백만 제공("빠진 물건이 있어요" / "출근에 필요 없는 물건이 있어요"). 무엇인지 특정하지 않음.
  - `나`: 1차 오답 시 불필요 물건은 가방 안에서 빨간 점멸, 빠진 물건은 상단 배너(예: `내일 예보: 비` 또는 `햇살 베이커리`) 노란 점멸(`hints++`). 2차 오답 시 빠진 물건 카드에 초록 테두리, 뺄 물건에 `✕` 배지 표시(`revealed = true`).
  - `다`: 방해 물건을 탭하는 즉시 흔들리며 안내("이건 집에 두고 가요") + 1차 확인 실패 시 빠진 물건 카드 1개씩 반짝임(`hints++`). 2차 실패 시 정답 물건 전체 체크 표시(`revealed = true`).
- **음성 문구 (해요체, 20자 안팎)**:
  | 상황 | 음성 문구 |
  |---|---|
  | 진입 | "내일 출근할 가방을 미리 챙겨요." |
  | 오답(방해 물건) | "회사에 안 가져가는 물건이 있어요." |
  | 오답(필수 누락) | "꼭 필요한 물건이 빠졌어요." |
  | 오답(예보 누락) | "내일 날씨에 맞는 물건을 챙겨요." |
  | 중립(장화 선택 시) | "장화도 좋아요. 편한 걸로 신어요." |
  | 되묻기(`나`/`다`) | "위 안내를 보고 빠진 걸 찾아봐요." |
  | 정답 | "잘 챙겼어요! 이제 푹 주무세요." |
- **요약 필드**:
```ts
type E1BagSummary = BaseSceneSummary & {
  sceneId: 'bag';
  forecastWeather: WeatherType;
  requiredItems: ItemId[];
  packedItems: ItemId[];
  missingEssential: ItemId[];  // 교통카드·휴대폰 누락
  missingCompany: ItemId[];    // 회사 준비물 누락
  missingWeather: ItemId[];    // 예보 날씨 물건 누락
  packedDistractors: ItemId[]; // 방해 물건 오투입
  packedWrongWeather: ItemId[];// 무관 날씨 물건 오투입
  packedNeutral: ItemId[];     // ['장화'] 등 중립 기록
};
```

---

## 2. E2 장면 흐름 (`morning` → `weatherApp` → `entryItems`)

> **E1 ↔ E2 연계 원칙**:
> - `morning` 기상 시각은 E1에서 확정된 `correctWake`를 기준으로 시작합니다.
> - **Lv.1**: 날씨 `sunny`, `rain` 중 시드 선택 (정상 기상).
> - **Lv.2**: 날씨 6종(`sunny`, `rain`, `hot`, `cold`, `dust`, `snow`) 중 시드 선택 (정상 기상).
> - **Lv.3**: **늦잠 잔 날(`+15분`)** 이벤트 발동 + 6종 날씨 중 시드 선택.

---

### 2-1. `morning` — 기상 및 아침 준비 (Lv.3 늦잠 흐름 포함)

#### (A) 정상 기상 (Lv.1 · Lv.2)
- **화면 구성**:
  - 침실 배경 + 울리는 스마트폰 알람 카드(현재 시각 = `correctWake`, 진동 애니메이션).
  - 버튼 2개: `일어나기 (알람 끄기)` (큰 초록 버튼) / `5분만 더 자기` (작은 회색 버튼, `다` 수준은 버튼 2개 나란히 비교).
  - `일어나기`를 누르면 **나의 아침 루틴 체크리스트** 화면으로 전환: 학생의 루틴 항목들이 시간과 함께 표시되고, `준비 시작` → 짧은 진행 바(3~4초 압축 연출) 완료 → 현재 시각 = `leaveTime` 확인 → 다음 장면(`weatherApp`)으로 이동.
- **학생 조작(터치)**:
  - `일어나기` 탭 → 루틴 확인 후 `준비하기` 탭.
- **정답/오답 판정 규칙**:
  - `일어나기` 선택 → 정답.
  - `5분만 더 자기` 선택 → 오답(경고: 지금 더 자면 늦을 수 있음).
- **오답 시 반응(가/나/다별)**:
  - `가`: 시계가 `+5분` 살짝 흔들리며 "더 자면 준비 시간이 부족해요" 안내, 다시 선택.
  - `나`: 1차 오답 시 `일어나기` 버튼 강조 + 되묻기(`hints++`). 2차 오답 시 `일어나기`만 활성화(`revealed = true`).
  - `다`: `일어나기` vs `더 자기` 결과 아이콘(웃는 출근 vs 뛰는 지각) 비교 표시(`hints++`), 2차 오답 시 `일어나기` 강조(`revealed = true`).

#### (B) 늦잠 잔 날 (Lv.3 전용 상세 흐름)
1. **이벤트 연출 (5초)**:
   - 알람이 울림 → 학생이 `알람 끄기`를 누르거나 자동 연출로 "깜빡 다시 잠들었어요..." 페이드 아웃 → 눈을 뜨니 시계가 **`correctWake + 15분`**으로 점프! (붉은 시계 경고 표시)
   - 상단 계산 바 표시:
     - `집에서 나갈 시각`: `leaveTime`
     - `지금 시각`: `correctWake + 15분`
     - `남은 준비 시간`: `remainingMin = prepMinutes - 15` (최소 0분)
     - `부족한 시간`: `deficitMin = 15` (또는 `prepMinutes < 15`이면 `15 - prepMinutes`만큼 이미 출발 시각 초과)
2. **분기 판정 규칙 (코드 분기 조건)**:
   - 나의 루틴 항목을 **필수 유지 활동(생략 불가)**과 **조절 가능 활동(생략/단축 가능)**으로 분류:
     - **절대 생략 불가(`mandatory`)**: `약(2분)` (건강·안전), `옷 입기(10분)` (사회적 필수), `가방(5분)` (이미 전날 쌌다면 0~2분 단축 가능, 기본 필수).
     - **생략/단축 가능(`optional`)**: `샤워(15분 → 세수로 대체 시 -10분 또는 생략 -15분)`, `아침(15분 → 생략 -15분)`, `머리(5분 → 생략 -5분)`, `세수·양치(5분 → 3분 단축 시 -2분, 단 생략 불가 권장)`.
   - 계산: `reducibleMin = sum(학생 루틴 중 optional 항목들의 절약 가능 분)`
   - **경로 ① `reducibleMin >= 15` (서두르면 정시 출발 가능)**:
     - **1단계(상황 판단)**: "15분 늦게 일어났어요. 어떻게 할까요?"
       - 보기: `① 덜 급한 준비 줄이기(서두르기)` / `② 평소대로 천천히 하기` / (`가`·`나` 추가) `③ 바로 회사에 늦는다고 연락하기`
       - **정답**: `① 서두르기` (시간을 줄여 정시 출근할 수 있으므로 우선 선택. ③을 고르면 "먼저 준비를 줄여볼 수 있어요" 안내; 단 ② 평소대로는 지각 오답).
     - **2단계(생략 활동 고르기)**:
       - 학생의 루틴 카드들이 체크된 상태로 표시. 학생이 생략할 활동을 탭해서 해제하면 상단 `남은 시간` 게이지가 실시간으로 초록색(여유 ≥ 0분)으로 변함.
       - **정답 조건**: `savedMin >= 15` **AND** `mandatory` 항목(`약`, `옷 입기`)을 해제하지 않음.
       - **오류 유형**:
         - `skipped_mandatory`: `약` 또는 `옷 입기`를 빼려고 함 (특히 `약` 생략 시 안전 경고!).
         - `insufficient_cut`: 15분 미만만 줄이고 `출발 준비 완료` 탭.
   - **경로 ② `reducibleMin < 15` (필수만 해도 15분을 못 줄여 지각 확정) OR 학생이 서두르기로 해결 못해 지각 확정 시**:
     - 화면에 `지각 예상 (+N분)` 빨간 배지 표시.
     - **상황 판단**: "서둘러도 조금 늦을 것 같아요. 어떻게 할까요?"
       - 보기: `① 회사에 먼저 연락하기` / `② 연락 없이 그냥 가기` / (`가`·`나` 추가) `③ 오늘 출근 안 하기`
       - **정답**: `① 회사에 먼저 연락하기`.
     - **회사 연락 미니 화면(전화 또는 문자 중 시드/선택)**:
       - 발신 대상 카드: `[회사명] 담당자님`
       - 말풍선(또는 문자) 선택지 (`가` 3개 / `나` 3개 / `다` 2개):
         - **정답**: `"늦잠을 자서 10분 정도 늦을 것 같아요. 죄송합니다."` (사유 + 예상 지연 시간 + 예의)
         - 오답 1: `"저 늦어요."` (예상 시간·예의 부족)
         - 오답 2: `"오늘 그냥 쉴게요."` (무단 결근)
       - 전송 완료 후 담당자 답장(`"알겠어요. 조심히 오세요."`) 표시 → `lateNotified = true`로 다음 장면 이동.
- **오답 시 반응(가/나/다별, Lv.3)**:
  - `가`: 오류 유형만 안내("약은 꼭 먹어야 해요" / "시간이 아직 부족해요" / "회사에 먼저 알려야 해요").
  - `나`: 1차 오답 시 생략 가능한 활동 카드(예: `아침 15분`, `샤워 15분`)에 점선 테두리 강조 또는 `회사에 연락하기` 버튼 강조(`hints++`). 2차 오답 시 줄여야 할 카드/올바른 연락 문구 초록 강조(`revealed = true`).
  - `다`: 보기 2개 비교, 생략 불가 항목(`약`, `옷 입기`)에 자물쇠 아이콘 미리 표시. 1차 오답 시 선택해야 할 카드 반짝임(`hints++`), 2차 오답 시 정답 강조(`revealed = true`).
- **음성 문구 (해요체, 20자 안팎)**:
  | 상황 | 음성 문구 |
  |---|---|
  | 정상 진입 | "아침이에요. 알람을 끄고 일어나요." |
  | 오답(더 자기) | "더 자면 출근 시간이 늦어져요." |
  | Lv.3 늦잠 연출 | "어머, 15분이나 늦게 일어났어요!" |
  | Lv.3 경로① 질문 | "늦지 않게 줄일 준비를 골라 봐요." |
  | Lv.3 필수 생략 오답 | "약과 옷 입기는 빼면 안 돼요." |
  | Lv.3 시간 부족 오답 | "조금 더 줄여야 제시간에 가요." |
  | Lv.3 경로② 질문 | "늦을 것 같아요. 어떻게 할까요?" |
  | Lv.3 연락 문구 | "회사에 보낼 알맞은 말을 골라요." |
  | 통과(정시/연락) | "잘 대처했어요! 날씨를 확인해요." |
- **요약 필드**:
```ts
type E2MorningSummary = BaseSceneSummary & {
  sceneId: 'morning';
  isOverslept: boolean;           // Lv.3 true
  oversleptMin: number;           // 0 or 15
  snoozeAttempts: number;         // '더 자기' 누른 횟수
  resolutionPath: 'normal' | 'rush_cut' | 'notify_company';
  // Lv.3 전용
  cutActivities: string[];        // 생략 선택한 루틴 ID 목록
  savedMinutes: number;           // 줄인 총 분
  triedSkipMandatory: boolean;    // 약·옷 입기 생략 시도 여부
  skippedMedAttempt: boolean;     // 특히 '약' 생략 시도 여부 (안전 관련)
  contactedCompany: boolean;      // 지각 확정 시 회사 연락 여부
  contactMessageQuality?: 'proper' | 'incomplete' | 'absent';
  leavingLateMin: number;         // 최종 출발 지연 분 (0이면 정시)
};
```

---

### 2-2. `weatherApp` — 아침 날씨 앱 확인

- **화면 구성**:
  - 중앙 **가상 스마트폰 날씨 앱 화면**:
    - 현재 지역(`우리 동네`), 현재 시각, 큰 **날씨 일러스트/아이콘**, 날씨 이름(`맑음 / 비 / 더움(폭염) / 추움(한파) / 미세먼지 / 눈`), 기온(예: `32°C`, `-4°C`), 미세먼지 등급(`나쁨` 등).
    - **전날 예보와 비교 배지**(선택적 변화 가능 — Lv.2/Lv.3에서 30% 확률로 전날 예보와 오늘 날씨가 바뀔 수 있음, 예: "어제 예보: 맑음 → 오늘: 비 🌧️").
  - 하단 **이해 확인 질문** ("오늘 날씨에 꼭 챙길 물건은 무엇일까요?"):
    - 보기 카드 (`가` 4개 / `나` 3개 / `다` 2개): 물건 아이콘 + 이름 + (맑음일 경우) `특별히 없음(가볍게 나가요)` 카드 포함.
- **학생 조작(터치)**:
  - 날씨 앱 화면 확인(음성으로 날씨 자동 읽어줌) → 하단에서 오늘 날씨에 맞는 물건 카드 탭(`hot`이나 `snow`처럼 2개가 필요한 경우 복수 선택 또는 세트 카드 제시 — **구현 단순화 및 `다` 수준 호환을 위해 `hot`은 `손선풍기·물병` 묶음 카드 또는 2개 선택 체크로 처리; 아래 판정 규칙 명시**) → `확인` 탭.
- **정답/오답 판정 규칙**:
  - `sunny`: `특별히 없음` 카드 선택이 정답.
  - `rain`: `우산` 선택이 정답 (`장화`는 보기에서 제외하거나 선택 시 "장화도 좋아요! 우산도 꼭 챙겨요" 안내 후 우산 선택 유도).
  - `hot`: `손선풍기`, `물병` (가/나: 2개 모두 탭 / 다: `손선풍기 + 물병` 묶음 카드 1개 탭).
  - `cold`: `두꺼운 겉옷` 선택이 정답.
  - `dust`: `마스크` 선택이 정답.
  - `snow`: `두꺼운 겉옷` + `우산` (가/나: 2개 모두 탭 / 다: 묶음 카드 1개 탭).
- **오답 시 반응(가/나/다별)**:
  - `가`: 오답 카드 빨간 흔들림 + "오늘 날씨를 다시 확인해요".
  - `나`: 1차 오답 시 스마트폰 앱 내 핵심 단서(예: 빗방울 아이콘, `33°C`, `미세먼지 나쁨`) 노란 원으로 강조 + 되묻기(`hints++`). 2차 오답 시 정답 물건 카드 초록 점멸(`revealed = true`).
  - `다`: 보기 2개 비교, 1차 오답 시 날씨 아이콘 옆에 물건 실루엣 힌트 표시(`hints++`), 2차 오답 시 정답 카드 강조(`revealed = true`).
- **음성 문구 (해요체, 20자 안팎)**:
  | 상황 | 음성 문구 |
  |---|---|
  | 진입 | "나가기 전에 오늘 날씨를 봐요." |
  | 날씨 변경 시 | "어제와 날씨가 달라졌어요!" |
  | 질문 | "오늘 날씨에 챙길 물건을 골라요." |
  | 오답 | "오늘 날씨와 잘 맞지 않아요." |
  | 일부 누락(`hot`/`snow`) | "하나 더 챙길 물건이 있어요." |
  | 되묻기(`나`/`다`) | "날씨 화면의 그림을 다시 봐요." |
  | 정답 | "맞아요! 이제 현관으로 나가요." |
- **요약 필드**:
```ts
type E2WeatherSummary = BaseSceneSummary & {
  sceneId: 'weatherApp';
  actualWeather: WeatherType;
  forecastChanged: boolean;      // E1 예보와 달라졌는지 여부
  expectedWeatherItems: ItemId[];// sunny면 []
  selectedWeatherItems: ItemId[];
  missedSecondItem: boolean;     // hot/snow에서 1개만 고른 이력
};
```

---

### 2-3. `entryItems` — 현관 최종 준비물 챙기기

- **화면 구성**:
  - 배경: **집 현관문 + 신발장/우산꽂이/옷걸이**.
  - 좌측 **출근 체크 영역(내가 들고 나갈 것)**: 어제 챙긴 가방 아이콘(탭하면 안의 물건 미리보기, 필수 공통+회사 준비물 표시) + 오늘 현관에서 추가로 챙길 슬롯.
  - 우측/하단 **현관 물건 카드 6~8개**:
    - **오늘 날씨 필수 물건** (예: `우산`, `두꺼운 겉옷`, `마스크`, `손선풍기`, `물병`) — 어제 예보와 달라져 가방에 없던 물건이나 현관에 두는 물건(겉옷·우산 등)은 반드시 여기서 챙겨야 함.
    - **시드 체크 누락 함정 (1개, `가`·`나` 수준)**: 어제 가방 옆에 두고 나온 `교통카드` 또는 `휴대폰` 또는 `회사 준비물` 1개가 현관 선반 위에 놓여 있는 상태로 출제(실제 출근 전 최종 점검 훈련).
    - **중립 물건**: `장화` (`rain`/`snow`일 때 현관 신발장에 배치).
    - **방해 물건 (2개)**: `게임기`, `과자`, `베개`, `인형` 중 시드 선택 + 맞지 않는 날씨 물건 1~2개.
  - 하단 큰 버튼: `출근하기` (문 열기 아이콘).
- **학생 조작(터치)**:
  - `가`/`나`: 현관 선반의 필요한 물건을 내 출근 체크 영역(가방/손)으로 **드래그 앤 드롭**(탭 허용) → `출근하기` 탭.
  - `다`: **누르기 전용** — 챙길 물건 카드 탭(체크 표시 토글) → `출근하기` 탭.
- **정답/오답 판정 규칙**:
  - `mustGrabAtEntry`: 오늘 날씨 필수 물건(이미 가방에 없는 것 포함) + 현관 선반에 놓인 필수 물건(`교통카드`/`휴대폰`/회사 준비물 중 배치된 것).
  - **정답 조건**: `mustGrabAtEntry` 모두 선택 **AND** 방해 물건/무관 날씨 물건 0개.
  - **중립**: `장화`는 `rain`/`snow`에서 선택해도/안 해도 정답(감점 없음).
  - **오류 유형**:
    - `left_essential_behind`: `교통카드` 또는 `휴대폰` 두고 나감 (교통카드 없으면 버스 탑승 불가!).
    - `left_company_item`: 회사 준비물 두고 나감.
    - `left_weather_item`: 오늘 날씨 필수 물건 두고 나감.
    - `took_distractor`: 방해 물건 들고 나감.
- **오답 시 반응(가/나/다별)**:
  - `가`: 현관문이 잠깐 멈추며 음성 안내("현관에 두고 가는 물건이 있어요" / "필요 없는 물건을 들었어요").
  - `나`: 1차 오답 시 빠진 물건의 범주 힌트("오늘 날씨 물건을 봐요" / "버스 탈 때 필요한 카드요") + 상단 미니 배지 강조(`hints++`). 2차 오답 시 해당 물건 카드 초록 점멸(`revealed = true`).
  - `다`: 방해 물건 탭 시 즉시 해제 안내, 1차 `출근하기` 실패 시 빠진 물건 1개에 말풍선 강조(`hints++`), 2차 실패 시 정답 물건 자동 체크 강조(`revealed = true`).
- **음성 문구 (해요체, 20자 안팎)**:
  | 상황 | 음성 문구 |
  |---|---|
  | 진입 | "나가기 전에 현관에서 챙겨요." |
  | 오답(교통카드/폰) | "교통카드와 휴대폰을 확인해요." |
  | 오답(날씨 물건) | "오늘 날씨 물건이 빠졌어요." |
  | 오답(회사 준비물) | "회사 준비물을 두고 가려고 해요." |
  | 오답(방해 물건) | "이 물건은 집에 두고 가요." |
  | 되묻기(`나`/`다`) | "선반 위를 한 번 더 살펴봐요." |
  | 정답(출발) | "준비 끝! 조심히 출근해요." |
- **요약 필드**:
```ts
type E2EntrySummary = BaseSceneSummary & {
  sceneId: 'entryItems';
  actualWeather: WeatherType;
  mustGrabItems: ItemId[];
  grabbedItems: ItemId[];
  leftEssential: ItemId[];     // 교통카드·휴대폰 누락 이력
  leftCompanyItem: ItemId[];   // 회사 준비물 누락 이력
  leftWeatherItem: ItemId[];   // 날씨 물건 누락 이력
  grabbedDistractors: ItemId[];// 방해 물건 선택 이력
  grabbedNeutral: ItemId[];    // ['장화'] 등 중립 선택
};
```

---

## 3. 화면 그림 필요 목록 (일러스트 에셋 vs 코드 구현)

### 3-1. 사람이 그려야 할 그림 (일러스트 / 아이콘 에셋)
성인 학습자용이므로 **유아풍(파스텔·과장된 눈코입)을 피하고, 깔끔한 플랫/세미플랫 성인 생활 일러스트**로 통일합니다.

| 분류 | 파일/에셋명 (예시) | 사용 장면 | 필요한 변형/상태 | 권장 규격 |
|---|---|---|---|---|
| **배경 (4종)** | `bg_room_night.webp` | E1 전체 (`card`/`alarm`/`bag`) | 밤 창문(별/달), 책상·침대 | `1920×1080` (16:9) |
| | `bg_room_morning.webp` | E2 `morning` | 아침 햇살 창문, 침대 | `1920×1080` |
| | `bg_room_late.webp` | E2 `morning` Lv.3 | 햇빛 강한 늦은 아침(또는 오버레이 tint) | `1920×1080` |
| | `bg_entryway.webp` | E2 `entryItems` | 현관문, 신발장, 선반, 우산꽂이 | `1920×1080` |
| **회사 로고/간판 (4종)** | `logo_bakery.svg`, `logo_library.svg`, `logo_cafe.svg`, `logo_logistics.svg` | E1 `card`, E2 연락 화면 | 햇살 베이커리·푸른 도서관·별빛 카페·초록 물류 | `256×256` |
| **필수·회사 물건 (5종)** | `item_transit_card.png`, `item_phone.png`, `item_nametag.png`, `item_apron.png`, `item_gloves.png` | E1 `bag`, E2 `entryItems` | 투명 배경, 실물 인식 쉬운 형태 | `256×256` |
| **날씨·중립 물건 (6종)** | `item_umbrella.png`, `item_mask.png`, `item_coat.png`, `item_handfan.png`, `item_bottle.png`, `item_boots.png` | E1 `bag`, E2 `weatherApp`/`entryItems` | 투명 배경 (장화 포함) | `256×256` |
| **방해 물건 (4종)** | `item_game.png`, `item_snack.png`, `item_pillow.png`, `item_doll.png` | E1 `bag`, E2 `entryItems` | 투명 배경 | `256×256` |
| **루틴 활동 아이콘 (7종)** | `routine_wash.svg`, `routine_shower.svg`, `routine_clothes.svg`, `routine_breakfast.svg`, `routine_meds.svg`, `routine_bag.svg`, `routine_hair.svg` | E1 `card`(방식 B), E2 `morning` | 단순·명료한 컬러 아이콘 | `128×128` |
| **날씨 일러스트 (6종)** | `weather_sunny.svg`, `weather_rain.svg`, `weather_hot.svg`, `weather_cold.svg`, `weather_dust.svg`, `weather_snow.svg` | E1 `bag` 배너, E2 `weatherApp` | 큰 앱 표시용(해/비/폭염온도계/눈사람·바람/회색먼지/눈) | `256×256` |
| **소품 (2종)** | `prop_backpack_open.png`, `prop_backpack_closed.png` | E1 `bag`, E2 `entryItems` | 열린 가방(드롭존) / 닫힌 가방 | `512×512` |

### 3-2. 코드로 그릴 수 있는 것 (HTML/CSS/SVG/Canvas UI)
| UI 요소 | 사용 장면 | 구현 방식 |
|---|---|---|
| **출근 안내 카드** | E1 `card` 방식 A | CSS Grid/Flex 카드 컴포넌트 + 아이콘 조합 |
| **아날로그 미니 시계** | E1 `card` 보기 카드, E2 `morning` | 인라인 SVG (시침/분침 각도 동적 계산 `deg = (h%12)*30 + m*0.5`) |
| **역방향 타임라인 & 시간 블록** | E1 `card` 방식 B | CSS Flexbox/SVG 눈금자 + Pointer Events 드래그/스냅 + 블록 너비 비례 계산 |
| **스마트폰 프레임 & 지도 앱 UI** | E1 `card` 방식 C | CSS 디바이스 목업 + 버스 번호 컬러 배지 + 세로 경로 스텝퍼(CSS border-left) |
| **스마트폰 알람 앱 UI** | E1 `alarm` | 디지털 숫자 디스플레이, `+`/`-` 버튼, 오전/오후 토글, iOS/Android형 ON/OFF 스위치 |
| **스마트폰 날씨 앱 UI** | E2 `weatherApp` | 날씨별 CSS 그라데이션 배경(맑음=하늘색, 비=남회색, 폭염=주황, 미세먼지=황토색 등) + 기온 텍스트 |
| **회사 연락(전화/문자) UI** | E2 `morning` Lv.3 | 채팅 말풍선 컴포넌트 + 선택지 버튼 리스트 |
| **지원 수준 하이라이트·애니메이션** | 전 장면 | CSS `@keyframes` (노란 점멸 `hint-pulse`, 초록 강조 `reveal-glow`, 오답 흔들림 `shake-x`, 손가락 포인터) |
| **물건 카드 프레임 & 체크 배지** | E1 `bag`, E2 `entryItems` | 둥근 카드 UI + 체크(`✓`)/경고(`!`) SVG 배지 |

---

## 4. 엣지 케이스 명세

| # | 엣지 케이스 | 발생 조건 | 구체적 처리 규칙 (M7 구현 기준) |
|---|---|---|---|
| 1 | **오후 출근 (13:00 별빛 카페)** | `company === '별빛 카페'` (`workStart = 13:00`) | - **시각 표기**: 항상 `오전/오후` 명시(`오전 11:20`, `오후 1:00`). 12시는 `오후 12:00`(정오)로 표기.<br>- **알람 앱(`alarm`)**: 오전/오후가 `오전 11시` 근처에서 `오후 12시`로 넘어가는 경계 발생 가능. 시 `+`로 `11→12` 이동 시 **오전/오후를 자동 전환하지 않고** 별도 토글로 유지(혼동 방지), 오답 시 `wrong_ampm`으로 친절히 안내.<br>- **음성·텍스트 표현**: "아침이에요" 대신 `workStart >= 12:00`이면 `"일어날 시간이에요"` / `"출근 준비할 시간이에요"`로 분기.<br>- **루틴 이름**: `아침(15분)`은 그대로 두되 음성에서 `"식사"`로 읽거나 그대로 유지(학생이 자기 루틴 이름으로 익혔으므로 라벨 유지 권장). |
| 2 | **준비 시간이 길어 새벽 기상** | 예: 초록 물류(`08:30`) + 이동 `55분` + 여유 `10분` + 준비 `67분`(전 항목 선택) = `06:18` → 내림 `06:15` (또는 이동 65분이면 `05:55`) | - **시간 계산 하한선**: `wakeMin`이 `04:00(240분)` 미만으로 내려가지 않도록 데이터 생성 시드에서 이동 시간 상한 제한 (`travelMin <= 60`).<br>- **타임라인(방식 B) 눈금**: 고정 시간대(예: 07:00~10:00)를 쓰지 말고 `[correctWake - 30분, workStart]` 동적 범위로 렌더링.<br>- **오답 보기 생성(방식 A)**: `W - 60`이 `04:00`보다 이르면 `W + 30` 등 늦은 오답으로 대체.<br>- **알람 초기값**: 목표 시각 기준 `±35~95분` 오프셋 적용 시 `00:00`을 넘지 않도록 클램프. |
| 3 | **5분 단위가 아닌 준비 시간 합계** | `약(2분)` 포함 또는 학생이 분을 직접 조절해 합계가 `47분`, `52분` 등인 경우 | - `rawWake = leaveTime - prepMinutes`를 **항상 5분 내림(`floor5`)**하여 `correctWake` 산출.<br>- 예: `leaveTime = 08:00`, `prep = 47분` → `rawWake = 07:13` → `correctWake = 07:10`.<br>- 안내 카드(방식 A)와 지도 계산(방식 C)에 `"47분 → 여유 있게 50분 잡아요"` 또는 계산 결과 옆 작은 보조 문구(`5분 단위 맞춤`) 제공. |
| 4 | **`장화` (중립 물건) 처리** | E1 `bag` 또는 E2 `entryItems` | - **`rain` / `snow`일 때**: `장화`를 챙겨도 **정답**, 안 챙겨도 **정답** (`allowed`/감점 0). 단, `우산`을 빼고 `장화`만 챙긴 경우는 `missing_weather` 오답(우산은 필수).<br>- **`sunny` / `hot` / `cold` / `dust`일 때**: `장화`는 중립이므로 방해 물건(`게임기` 등)처럼 `critical`/`task` 오답 처리하지 않음 — 단, 시드상 `sunny` 등에서는 혼동을 줄이기 위해 `장화`를 카드 풀에서 제외하고, **`rain`/`snow` 시드에서만 노출**하는 것을 권장. (만약 노출되어 선택하더라도 감점 없이 `"오늘은 비가 안 와서 운동화가 편해요"` 중립 토스트만 표시.) |
| 5 | **회사 준비물이 없는 회사** | `별빛 카페` (`companyItems = []`) | - E1 `bag` 상단 배너에 `회사 준비물: 없음`으로 명시.<br>- 물건 풀에 `이름표`, `앞치마`, `작업 장갑`을 **오답 distractor로 넣지 않음**(불필요한 혼란 방지), 대신 방해 물건과 비예보 날씨 물건으로 8~10개 구성. |
| 6 | **`snow` (눈) 날씨 물건 매핑** | E1 `bag`, E2 `weatherApp`/`entryItems` | - `snow` 필수 물건은 **`두꺼운 겉옷` + `우산`** 2개로 고정 (`장화`는 중립).<br>- `hot`은 **`손선풍기` + `물병`** 2개로 고정. (`다` 수준 `weatherApp`에서는 2개를 1개 묶음 카드로 제공해 인지 부담 완화.) |
| 7 | **E1 예보 vs E2 실제 날씨 변경** | Lv.2 / Lv.3에서 시드 확률(30%)로 변경 | - E1 `bag`에서는 **어제 예보 기준**으로 채점(예: 맑음 예보라 우산 안 챙김 = E1 정답).<br>- E2 `weatherApp`에서 `"어제와 날씨가 달라졌어요!"` 배지 표시 → E2 `entryItems`에서 바뀐 날씨 물건(예: `우산`)을 현관에서 반드시 추가 챙겨야 정답. |
| 8 | **Lv.3 늦잠 시 학생 루틴이 너무 짧을 때** | 학생이 `세수(5)+옷(10)=15분`만 설정한 경우 (`optional` 합계 = `0분`) | - `reducibleMin(0) < 15`이므로 **자동으로 경로 ②(지각 확정 → 회사 연락)**로 진입.<br>- 반대로 `optional`을 다 빼도 `10분`만 줄어드는 경우(`5분 지각`)도 경로 ②로 진입시켜 **"지각 시 회사 연락"** 절차를 반드시 학습하게 함. |
| 9 | **태블릿 드래그 미숙 (운동·소근육 어려움)** | `가`/`나` 수준에서도 드래그 실패 반복 시 | - `가`/`나`에서도 **드래그 외에 '카드 탭 → 대상 영역 탭' 2-탭 방식**을 항상 병행 지원 (감점 없음).<br>- 드래그 2회 연속 영역 밖 드롭 시 자동으로 `"눌러서 옮길 수도 있어요"` 토스트 안내. |

---

## 5. 장면별 요약 → 채점 오류 등급 대응표

### 채점 기본 규칙
- **오류 등급**:
  - `critical` (**안전·도착 실패**): 안전 위협(약 생략), 교통수단 이용 불가(교통카드·휴대폰 누락), 지각 확정인데 무단 지각/결근, 알람 꺼진 채 저장·늦은 기상 등으로 **출근 도착 실패**로 직결되는 오류.
  - `task` (**판단·절차 실패**): 도착·안전에는 치명적이지 않으나 절차·계획·날씨 대응·준비물 선별이 틀린 오류(회사 준비물 누락, 날씨 물건 누락, 방해 물건 투입, 너무 이른 기상, 서두를 수 있는데 안 서두름 등).
  - `allowed` (**스스로 고침 / 허용 범위**): 도움(`hints=0`, `revealed=false`) 없이 본인이 오답을 인지하고 수정해 통과했거나, 허용된 마진(알람 `-5분`, 중립 `장화`)인 경우 → **감점 없음**.
- **항목별 점수 계산 (3점 만점 기준)**:
  | 상태 | 점수 | 판정 조건 |
  |---|---|---|
  | **독립 성공 (스스로 고침 포함)** | **3점** | 최종 통과 && `hints === 0` && `asks === 0` && `!revealed` && 최종 잔여 `critical`/`task` 없음 (`selfCorrected === true`는 `allowed` 기록, 감점 없음) |
  | **도움 1번** | **2점** | 최종 통과 && `(asks + hints) === 1` && `!revealed` |
  | **도움 2번 이상 또는 정답 강조** | **1점** | 최종 통과 && `((asks + hints) >= 2 || revealed === true)` |
  | **미완료 / 치명 실패 강제 종료** | **0점** | 해당 장면 통과 실패(또는 평가 모드에서 수정 기회 소진 후 `critical` 확정) |

> **구현 참고**: 연습/시뮬레이션 모드에서는 모든 장면이 수정 후 다음 장면으로 넘어가므로, **최초 오답을 힌트 없이 스스로 고치면 `allowed`(3점)**, **힌트/정답 강조를 받아 고쳤으면 해당 오류 유형(`critical` 또는 `task`)을 리포트 오류 로그에 기록하고 도움 규칙(2점/1점)을 적용**합니다.

### 장면별 요약 필드 → 오류 등급 · 코드 매핑표

| 장면 | 요약 필드 조건 | 오류 코드 | 오류 등급 | 도움/감점 처리 규칙 |
|---|---|---|---|---|
| **E1 `card`** | `firstChosenWake === correctWake` | `OK` | — | 3점 (독립 성공) |
| | `wrongAttempts > 0 && selfCorrected && !revealed && (asks+hints)===0` | `CARD_SELF_FIXED` | `allowed` | 감점 없음 (3점) |
| | `wakeErrorType === 'late'` (도움/노출 필요) | `CARD_WAKE_LATE` | `critical` | 지각→도착 실패 위험. 힌트 1회=2점, 2회+/`revealed`=1점 |
| | `wakeErrorType === 'too_early'` (도움/노출 필요) | `CARD_WAKE_EARLY` | `task` | 계획 판단 오류. 힌트 1회=2점, 2회+/`revealed`=1점 |
| | `(방식 B) blockMisplacements > 0` (도움/노출 필요) | `CARD_TIMELINE_ORDER` | `task` | 절차/순서 오류. 힌트 규칙 적용 |
| | `(방식 C) !mapBusCorrect \|\| !mapTravelCorrect` (도움/노출 필요) | `CARD_MAP_READ_FAIL` | `task` | 지도 정보 읽기 오류. 단, 잘못된 버스 번호를 끝까지 유지하면 `critical` |
| **E1 `alarm`** | `savedAlarm === correctWake && alarmEnabledOnSave && wrongAttempts === 0` | `OK` | — | 3점 |
| | `earlyMarginAccepted === true` (`-5분` 이내 이른 알람) | `ALARM_EARLY_5M` | `allowed` | 감점 없음 (3점) |
| | `wrongAttempts > 0 && selfCorrected && (asks+hints)===0` | `ALARM_SELF_FIXED` | `allowed` | 감점 없음 (3점) |
| | `savedWhileOffCount > 0` (도움/노출 필요) | `ALARM_SAVED_OFF` | `critical` | 알람 꺼짐→기상 실패(도착 실패). 힌트 규칙 적용 |
| | `wrongAmPmCount > 0` (도움/노출 필요) | `ALARM_WRONG_AMPM` | `critical` | 오전/오후 착각→기상 실패. 힌트 규칙 적용 |
| | `wrongTimeCount > 0` (늦은 시각, 도움/노출 필요) | `ALARM_TIME_LATE` | `critical` | 늦은 알람→도착 실패. 힌트 규칙 적용 |
| | `wrongTimeCount > 0` (10분+ 이른 시각, 도움/노출 필요) | `ALARM_TIME_EARLY` | `task` | 과도한 조기 기상(판단 오류). 힌트 규칙 적용 |
| **E1 `bag`** | 모든 필수 포함 && 방해/무관 0 && `wrongAttempts === 0` | `OK` | — | 3점 |
| | `packedNeutral.includes('장화')` (다른 오류 없음) | `BAG_NEUTRAL_BOOTS` | `allowed` | 중립 물건, 감점 없음 (3점) |
| | `wrongAttempts > 0 && selfCorrected && (asks+hints)===0` | `BAG_SELF_FIXED` | `allowed` | 감점 없음 (3점) |
| | `missingEssential.length > 0` (`교통카드`·`휴대폰`, 도움/노출 필요) | `BAG_MISS_ESSENTIAL` | `critical` | 탑승·비상연락 불가→도착/안전 실패. 힌트 규칙 적용 |
| | `missingCompany.length > 0` (도움/노출 필요) | `BAG_MISS_COMPANY` | `task` | 회사 준비물 누락(절차 실패). 힌트 규칙 적용 |
| | `missingWeather.length > 0` (도움/노출 필요) | `BAG_MISS_WEATHER` | `task` | 예보 대비 누락(판단 실패). 힌트 규칙 적용 |
| | `packedDistractors.length > 0 \|\| packedWrongWeather.length > 0` (도움/노출 필요) | `BAG_DISTRACTOR` | `task` | 불필요 물건 선별 실패. 힌트 규칙 적용 |
| **E2 `morning`** | 정상 기상 && `snoozeAttempts === 0` | `OK` | — | 3점 |
| | `wrongAttempts > 0 && selfCorrected && (asks+hints)===0` | `MORNING_SELF_FIXED` | `allowed` | 감점 없음 (3점) |
| | `snoozeAttempts > 0` (도움/노출 필요) | `MORNING_SNOOZE` | `task` | 절차 지연(반복 시 지각 위험). 힌트 규칙 적용 |
| | `(Lv.3) skippedMedAttempt === true` (도움/노출 필요) | `MORNING_SKIP_MEDS` | `critical` | **건강·안전 실패**(`약` 생략 시도). 힌트 규칙 적용 |
| | `(Lv.3) triedSkipMandatory && !skippedMedAttempt` (도움/노출 필요) | `MORNING_SKIP_CLOTHES` | `task` | 필수 준비(`옷 입기`) 생략 시도. 힌트 규칙 적용 |
| | `(Lv.3) resolutionPath === 'rush_cut' && savedMinutes < 15` (도움/노출 필요) | `MORNING_CUT_SHORT` | `task` | 시간 조절 계산 실패. 힌트 규칙 적용 |
| | `(Lv.3) resolutionPath === 'notify_company' && !contactedCompany` (무단 지각/결근 시도, 도움/노출 필요) | `MORNING_NO_CONTACT` | `critical` | 지각 미보고·무단결근(도착/직무 실패). 힌트 규칙 적용 |
| | `(Lv.3) contactMessageQuality !== 'proper'` (도움/노출 필요) | `MORNING_MSG_IMPROPER` | `task` | 보고 내용 미흡(판단·의사소통 절차). 힌트 규칙 적용 |
| **E2 `weatherApp`** | `selectedWeatherItems` 정확 일치 && `wrongAttempts === 0` | `OK` | — | 3점 |
| | `wrongAttempts > 0 && selfCorrected && (asks+hints)===0` | `WEATHER_SELF_FIXED` | `allowed` | 감점 없음 (3점) |
| | 오답 선택 또는 `missedSecondItem === true` (도움/노출 필요) | `WEATHER_ITEM_MISMATCH` | `task` | 날씨 판단/물건 연결 실패. 힌트 규칙 적용 |
| **E2 `entryItems`** | `mustGrabItems` 전부 선택 && 방해 0 && `wrongAttempts === 0` | `OK` | — | 3점 |
| | `grabbedNeutral.includes('장화')` (다른 오류 없음) | `ENTRY_NEUTRAL_BOOTS` | `allowed` | 중립 물건, 감점 없음 (3점) |
| | `wrongAttempts > 0 && selfCorrected && (asks+hints)===0` | `ENTRY_SELF_FIXED` | `allowed` | 감점 없음 (3점) |
| | `leftEssential.length > 0` (`교통카드`·`휴대폰`, 도움/노출 필요) | `ENTRY_LEFT_ESSENTIAL` | `critical` | 버스 탑승·연락 불가→도착/안전 실패. 힌트 규칙 적용 |
| | `leftCompanyItem.length > 0` (도움/노출 필요) | `ENTRY_LEFT_COMPANY` | `task` | 회사 준비물 누락. 힌트 규칙 적용 |
| | `leftWeatherItem.length > 0` (도움/노출 필요) | `ENTRY_LEFT_WEATHER` | `task` | 오늘 날씨 대비 누락 (`cold`/`hot`/`dust` 극한 날씨는 교사 리포트에 안전 주의 태그 병기 가능). 힌트 규칙 적용 |
| | `grabbedDistractors.length > 0` (도움/노출 필요) | `ENTRY_DISTRACTOR` | `task` | 방해 물건 지참(판단 실패). 힌트 규칙 적용 |

### 채점기 구현용 의사코드 (참고)
```ts
function scoreScene(summary: BaseSceneSummary, errorCodes: { code: string; severity: 'critical' | 'task' | 'allowed' }[]) {
  const totalHelp = summary.asks + summary.hints;
  // 도움 없이 스스로 고쳐 통과했다면 allowed 처리 (감점 없음)
  if (totalHelp === 0 && !summary.revealed) {
    return {
      score: 3,
      grade: summary.wrongAttempts > 0 ? 'allowed' : 'clean',
      loggedErrors: summary.wrongAttempts > 0 ? [{ code: 'SELF_CORRECTED', severity: 'allowed' }] : [],
    };
  }
  const score = (summary.revealed || totalHelp >= 2) ? 1 : 2;
  const highestSeverity = errorCodes.some(e => e.severity === 'critical')
    ? 'critical'
    : errorCodes.some(e => e.severity === 'task')
      ? 'task'
      : 'allowed';

  return { score, grade: highestSeverity, loggedErrors: errorCodes };
}
```
