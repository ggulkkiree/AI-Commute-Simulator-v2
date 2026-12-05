첨부된 `E1Scenes.jsx`와 `E2Scenes.jsx` 기준으로 검토했습니다. (`homeE1.js`/`homeE2.js`, `home.css`, E6 화면 코드는 첨부되지 않아, 엔진·스타일 쪽 확인이 필요한 항목은 별도로 표시했습니다.)

---

## 1. 반드시 고칠 것

### 1) `E1Scenes` 전체에 텍스트 피드백 UI 누락 (음성 전용)
- **위치**: `E1Scenes.jsx` 전체 (`CardScene`, `CardBScene`, `CardCScene`, `AlarmScene`, `BagScene`)
- **문제**: `E2Scenes`는 `<Note fb={s.feedback} />`로 피드백을 화면에 보여주지만, `E1Scenes`는 `speech.say(state.feedback)`만 호출하고 화면에 글자를 띄우지 않습니다. 음소거·교실 소음·청각 지원이 필요한 학생은 오답 이유와 힌트를 전혀 알 수 없습니다.
- **엔진 확인 필요**: `E2`는 `feedback`이 `{ tone, text }` 객체인데 `E1`은 문자열로 가정합니다. `homeE1.js`의 `feedback` 형식과 일치하는지 확인하고, `E1`에도 `Note` 표시를 추가하세요. 또한 `ASK_HINT`를 여러 번 누르거나 같은 피드백이 반복될 때 `wrongAttempts`가 안 변하면 음성이 다시 안 나오므로, `feedbackSeq` 같은 카운터나 `hintCount`를 `useEffect` 의존성에 넣어야 합니다.

### 2) `BagScene` 힌트 배너의 `company.requiredItems` 직접 참조 (크래시·`extraItems` 누락 위험)
- **위치**: `E1Scenes.jsx` → `BagScene` 배너
  ```jsx
  s.hintTarget ? ` · 준비물: ${company.requiredItems.map(...).join(', ')}` : ''
  ```
- **문제**: Claude가 수정했다는 **"회사 준비물(`extraItems`)"** 이 엔진(`s.companyIds`)에는 반영되었더라도, 배너 힌트는 `company.requiredItems`만 보고 있습니다. `requiredItems`가 `undefined`이면 힌트 버튼 클릭 시 즉시 런타임 에러가 나고, `extraItems`가 있어도 힌트 문구에서 빠집니다.
- **수정**: 엔진이 이미 계산해 둔 `s.companyIds`를 사용해 `s.pool`이나 `items`에서 이름을 찾도록 통일하세요.

### 3) `CardBScene` 배치한 블록을 빼거나 수정할 방법이 없음
- **위치**: `E1Scenes.jsx` → `CardBScene` 슬롯 `onClick`
- **문제**:
  - `if (picked)`일 때만 `PLACE_BLOCK`을 보내므로, 이미 놓은 블록을 눌러 되돌리거나(`REMOVE_BLOCK` 등) 잘못 놓은 칸을 수정할 수 없습니다.
  - 선택된 블록(`picked`)을 다시 눌러 선택 취소하는 동작도 없습니다 (`setPicked(b.id)`만 호출).
  - 블록을 고르기 전에 빈 칸(`여기`)을 먼저 누르면 아무 반응·음성이 없어 학생이 고장 난 것으로 오해합니다.
- **수정**: 이미 놓인 슬롯 탭 시 빼기/교체(엔진 액션 확인), 같은 블록 재탭 시 선택 해제, `picked` 없이 빈 칸 탭 시 "먼저 아래 블록을 눌러요" 안내를 추가하세요.

### 4) `CardScene` 힌트 강조(`is-clue`)가 계산과 무관한 '출근 시각'까지 포함해 3줄 모두에 걸림
- **위치**: `E1Scenes.jsx` → `CardScene` `work-card__rows`
- **문제**: `s.hintTarget ? 'is-clue' : ''`가 **출근 시각 / 집에서 나갈 시각 / 나의 준비 시간** 3개 행 모두에 동일하게 적용되어 있습니다. 방식 A는 `집에서 나갈 시각 - 준비 시간`으로 푸는데, **출근 시각**까지 같이 반짝이면 학생이 출근 시각에서 준비 시간을 빼는 오답을 유도합니다.
- **수정**: 엔진 `s.hintTarget` 값에 맞춰 필요한 행(`집에서 나갈 시각`, `나의 준비 시간`)만 강조하세요.

### 5) `MorningScene`에 `s.revealed`(정답 공개 힌트) 시각 표시 전면 누락
- **위치**: `E2Scenes.jsx` → `MorningScene` (`decide`, `decide_late`, `cut`, `contact`)
- **문제**: 다른 7개 장면은 힌트/오답 누적 시 `reveal` 또는 `is-reveal`로 정답 선택지를 시각적으로 알려주지만, `MorningScene`은 어디에도 `s.revealed` 처리가 없습니다. 나·다 수준 학생이 늦잠 대처나 담당자 문자 고르기에서 막히면 빠져나오기 어렵습니다.
- **수정**: `strategyChoices`, `activities`(줄일 항목), `messageChoices`에 `s.revealed` 기반 시각 강조를 추가하세요(엔진의 정답 필드명 확인 필요).

### 6) `BagScene` 날씨 아이콘이 `🌤️`로 고정됨
- **위치**: `E1Scenes.jsx` → `BagScene`
  ```jsx
  <p className="home-banner">🌤️ 내일 날씨: <b>{weather?.name ?? '맑음'}</b> ...
  ```
- **문제**: 비·눈·폭염 날에도 해가 뜬 구름 아이콘(`🌤️`)이 보입니다. 글자보다 그림 단서에 의존하는 전공과(나·다 수준) 학생은 맑음으로 오해해 우산·장화·외투를 놓치기 쉽습니다.
- **수정**: `E2Scenes`의 `WEATHER_ICON`을 공용 상수로 빼서 `WEATHER_ICON[weather?.id] ?? '☀️'`를 쓰세요.

### 7) `CardCScene`의 `"여유 10분"` 하드코딩 및 총 이동시간 중복 계산
- **위치**: `E1Scenes.jsx` → `CardCScene`
  - `🚪 출근 {fmt(plan.startTime)}, 여유 10분 — 집에서 몇 시에 나가요?`
  - `모두 <b>{m.walkMinutes + m.busMinutes}분</b>`
- **문제**: 엔진(`homeE1.js`)이나 `plan`에서 여유 시간이 10분이 아니거나(예: 수준별 5분/15분) `s.correctTravel`에 정류장→회사 도보·대기 시간이 포함돼 있다면 화면 안내와 정답이 어긋납니다.
- **수정**: 여유 시간은 엔진 상태(예: `s.bufferMinutes` / `plan.bufferMinutes`)에서, 총 소요 시간은 `s.correctTravel`(또는 `m.totalMinutes`)에서 직접 바인딩하세요.

### 8) 태블릿 터치 크기 부족 우려 (`CardBScene` 가로 슬롯, `AlarmScene` 시간 조작부)
- **위치**: `E1Scenes.jsx` → `CardBScene` (`.timeline__row`), `AlarmScene` (`.phone__time`)
- **문제**:
  - `CardBScene`: `기상(?)` + `slotOrder`(3~5개) + `출근` = **5~7개 요소가 한 가로줄**에 들어갑니다. 태블릿에서 슬롯이 좁아지면 터치가 어렵고 `"정류장 걷기 10분"` 같은 글자가 줄바꿈/잘림이 생깁니다.
  - `AlarmScene`: `.phone` 프레임 한 줄 안에 `오전`, `오후`, `시(▲/숫자/▼)`, `:`, `분(▲/숫자/▼)`이 모두 가로 배치되어 오터치 위험이 큽니다. `▲`/`▼`도 `BigButton`이 아닌 일반 `<button>`입니다.
- **수정**:
  - `AlarmScene`은 `오전/오후` 토글을 시·분 위쪽 별도 줄로 분리하고, `▲`/`▼` 터치 영역을 최소 `56×56px`(권장 `64px`) 이상으로 확보하세요.
  - `CardBScene`은 태블릿 폭에 따라 2줄 흐름 또는 충분한 최소 폭·화살표(`→`)를 두고, 방향("일어나기 → 회사 도착")이 한눈에 보이게 하세요.

---

## 2. 고치면 좋은 것

### 1) 완료 후 `1100ms` 자동 전환 — 음성 잘림 및 성취 확인 시간 부족
- **위치**: `E1Scenes.jsx` `useSceneShell`, `E2Scenes.jsx` `useShell`
- **문제**: 완료 피드백 문장(보통 2~3초)이 채 끝나기도 전에 1.1초 만에 다음 장면으로 넘어가 음성이 끊깁니다.
- **개선**: TTS 종료 콜백에 맞춰 넘기거나 최소 `2000~2500ms`로 늘리고, 가능하면 완료 후 `"다음으로"` 큰 버튼을 두는 편이 전공과 학생의 템포에 맞습니다.

### 2) `AlarmScene` 시작 음성과 배지 숨김(`showTargetBadge`)의 어긋남 + 현실성
- **위치**: `E1Scenes.jsx` → `AlarmScene`
- **문제**:
  - `s.showTargetBadge`가 `false`인 경우(앞 장면에서 정한 기상 시각을 기억해서 맞추는 의도라면) 화면 배지는 숨기면서 시작 음성은 `휴대폰 알람을 ${fmt(s.correctWake)}에 맞춰요`라고 답을 바로 읽어줍니다. 기억 과제인지 조작 과제인지 의도를 통일하세요.
  - 현실 스마트폰에서는 새 알람을 저장하면 자동으로 켜집니다. "켜짐 스위치 확인"을 훈련하려면 화면에 **"어제 꺼 둔 알람을 다시 켜요"** 같은 맥락 문구를 주면 현실과 자연스럽게 이어집니다.

### 3) `MorningScene` 늦잠 대처(`cut`·`wake`·`routine`) 문구와 엔진 필드 점검
- **위치**: `E2Scenes.jsx` → `MorningScene`
- **문제**:
  - `줄인 시간 {s.savedMinutes}분 / 필요한 시간 {s.oversleptMin}분`: **"필요한 시간"** 은 "준비에 필요한 총 시간"으로 오해하기 쉽습니다. **"줄여야 할 시간 {s.oversleptMin}분"**(또는 "앞으로 N분 더 줄여요")이 훨씬 직관적입니다.
  - `disabled={a.locked}`와 `a.mandatory ? '꼭 해요' : ''`가 따로 쓰이고 있습니다. `locked`와 `mandatory`의 역할을 엔진과 확인하세요(높은 수준에서 `mandatory`도 누를 수 있게 열어두고 오답 피드백을 주려는 의도라면 `'꼭 해요'` 라벨을 숨겨야 합니다).
  - 현실적으로 "세수·양치 10분"에 `✂️ 줄임`을 눌렀을 때 **전부 건너뛰는 건지, 일부만 줄이는 건지** 카드에 표시되지 않습니다(`-10분`처럼 줄어드는 분수를 명시하면 이해가 쉽습니다).
  - `wake` 단계에서 `5분만 더`를 누를 때 `나갈 시각`까지 **남은 시간(예: 35분 남음)** 을 같이 보여주면 늦잠의 위험을 체감하기 좋습니다.
  - `routine` 단계는 목록만 보고 `준비 다 했어요` 한 번 누르면 끝나 다소 단조롭습니다.

### 4) `CardCScene` 정보 과밀 및 2단계 음성·선택 표시 보완
- **위치**: `E1Scenes.jsx` → `CardCScene`
- **문제**:
  - `step === 'read'`에서 질문 2개(버스 번호 + 걸리는 시간)와 `다 찾았어요` 버튼이 한 화면에 몰려 있습니다. 나·다 수준에서는 한 문항씩 단계를 나누거나 여백을 넉넉히 두는 게 좋습니다.
  - 선택된 버튼이 `✔ ` 문자만 붙고 `aria-pressed`나 별도 선택 스타일(`variant`)이 없어 한눈에 구분이 약합니다.
  - `step`이 2단계(나갈 시각 고르기)로 넘어갈 때 새 질문을 읽어주는 음성 안내가 `s.feedback`에 포함되어 있는지 확인이 필요합니다.
  - 현실 지도 앱처럼 `정류장까지 걷기` / `내려서 걷기` 구분이 없어 단순화되어 있는데, 최소한 `🚶 정류장까지 걷기`로 적으면 문맥이 또렷해집니다.

### 5) `CardScene` 수준 분기(`level !== 'ga'`) 확인 및 뺄셈 안내 문구
- **위치**: `E1Scenes.jsx` → `CardScene`
- **확인 필요**: `level !== 'ga'`는 `ga`가 가장 자립적인 수준(힌트 최소화)일 때만 맞습니다. 반대로 `ga`가 가장 기초 수준이라면 조건이 반대(`level !== 'da'`)가 되어야 합니다. 프로젝트의 `ga/na/da` 난이도 방향과 일치하는지 꼭 확인하세요.
- **문구**: `"나갈 시각에서 준비 시간만큼 빼요"`는 60진법 시간 뺄셈이 어려운 학생에게 추상적입니다. `"나갈 시각보다 준비 시간만큼 일찍 일어나요"`처럼 일상어로 풀어쓰는 편이 낫습니다.

### 6) `WeatherAppScene` 현실성 및 빈 제출 방지
- **위치**: `E2Scenes.jsx` → `WeatherAppScene`
- **문제**:
  - 실제 날씨 앱에는 `맑음/추움/더움` 같은 감정어 대신 **기온(예: `3°C`, `33°C`), 미세먼지(`나쁨`), 강수확률(`비 80%`)** 이 뜹니다. 실제 스마트폰 화면 형태(숫자·수치)에 쉬운 말(`추워요`, `비 와요`)을 보조로 붙이면 실제 출근 전이 효과가 커집니다.
  - 아무것도 안 고른 상태(`s.selected.length === 0`)에서도 `이걸로 챙겨요`가 활성화되어 실수 제출이 가능합니다. 또한 `필요 없어요` 옵션과 다른 물건을 동시에 선택할 때 엔진이 상호 배타 처리하는지 확인하세요.

### 7) `EntryItemsScene` 피드백 위치 및 E1 가방과의 현실적 연결
- **위치**: `E2Scenes.jsx` → `EntryItemsScene`
- **문제**:
  - `<Note fb={s.feedback} />`가 오른쪽 `챙긴 물건` 박스 안에 있어 피드백이 길어지면 챙긴 물건과 `🚪 나가요` 버튼이 아래로 밀립니다. 상단 배너 아래 고정 위치로 빼는 편이 안정적입니다.
  - 전날(E1) 이미 가방에 챙긴 회사 준비물·필수품이 다음 날 아침(E2) 현관 신발장 위에 또 놓여 있으면 현실과 어긋납니다. `initEntryItems`가 **가방(전날 챙긴 것) + 현관/당일 물건(우산·외투·휴대폰 등)** 중심으로 구성되어 있는지 확인해 보세요.

### 8) 코드 정리 (`useSceneShell`/`useShell` 중복, 진입 음성 확인)
- `E1Scenes`의 `useSceneShell`(미사용 `speechKey` 파라미터 포함)과 `E2Scenes`의 `useShell`이 중복되어 있고, `E2Scenes`는 `E1Scenes`와 달리 별도의 초기 진입 `speech.say`가 없습니다(`initMorning`/`initWeatherApp`/`initEntryItems`가 초기 `feedback.text`를 반드시 채워주는지 확인 필요).
- `ITEM_EMOJI`, `WEATHER_ICON`은 `E1Scenes`에 두지 말고 공용 파일(예: `homeAssets.js`)로 분리하고, `extraItems`의 모든 아이템 ID가 `ITEM_EMOJI`에 빠짐없이 들어 있는지(없으면 `📦` 표시) 점검하세요.

---

## 3. 그대로 둘 것

- **`CardBScene`의 드래그 대신 "블록 누르기 → 칸 누르기" 조작**: 태블릿 터치에서 드래그 앤 드롭은 소근육 조절이 어려운 전공과 학생에게 실패율이 높습니다. 탭-투-플레이스 방식 선택은 매우 적절합니다(취소·수정 동작만 보완).
- **엔진-화면 분리 구조**: 화면 컴포넌트가 `useReducer(reducer, null, () => init(...))`로 상태만 그리고 선언적 액션만 dispatch하는 구조가 깔끔해 테스트와 유지보수에 유리합니다.
- **늦잠 날 2갈래 대처 설계 (`MorningScene`)**: "준비 시간 줄이기(`cut`)"와 "회사 담당자에게 연락하기(`contact`)"로 현실적인 직업인 대처를 분기한 흐름이 교육적으로 매우 좋습니다.
- **기본 접근성과 한국어 조사 처리**: `BigButton` 활용, `josa(company.name, '은/는')` 조사 자동 보정, `role="status"` / `role="switch"` / `aria-live="polite"` / `aria-label` 적용이 전반적으로 잘 잡혀 있습니다.
- **일관된 힌트 강조 패턴**: `CardScene`, `BagScene`, `WeatherAppScene`, `EntryItemsScene`에서 `s.revealed`일 때 정답 항목을 `is-reveal`로 강조해 주는 방식은 학생이 실패에 머무르지 않게 돕는 좋은 장치입니다(`MorningScene`에도 동일하게 확장하면 됩니다).
