## 1. 꼭 고쳐야 할 것 (버그 · 학생이 막히는 곳 · 안전 교육상 문제)

### 1-1. 신호 없는 횡단보도에서 억울한 '차량 위반(치명 오류)' 자동 발생
- **근거**: `src/scenes/walk/WalkScene.jsx` L116–126, L391–396
- **문제**: `signalMode === 'self'`에서 학생이 탭 이동으로 신호 없는 횡단보도를 건너려 하면 `canEnter`에서 `lookRef`(좌우 살피기)가 `trafficPlan`보다 먼저 실행됩니다. 이때 `lockUntilRef`가 걸리지 않아 `onTapNode`(L394)가 `tapRef.current = id`를 저장해 버립니다. 좌우 살피기 시간이 끝나자마자 게임 루프가 자동 재진입을 시도하고, 그 순간 차가 오고 있으면 **학생이 다시 누르지 않았는데도 `carViolations`(치명 오류)**가 찍힙니다. (차가 없을 때 탭했다가 좌우 살피는 사이 차가 다가와도 억울하게 위반 처리됨)
- **고치는 방법**:
  1. `canEnter`에서 `trafficPlan` 위험 검사를 `lookRef`보다 **먼저** 체크해 차가 오는 중 눌렀을 때 즉시 멈춤·안내가 나오게 합니다.
  2. `lookRef` 대기 후 `tapRef`로 자동 재진입하는 시점에 차가 위험 구간이면 위반(`carViolations`)을 기록하지 말고 `tapRef.current = null`로 풀고 `"차가 오고 있어요. 지나간 다음에 다시 눌러요."`로 안내합니다.

### 1-2. `signalMode === 'off'`일 때 차가 오는 횡단보도를 뚫고 건너감 (안전 교육 오류)
- **근거**: `src/scenes/walk/WalkScene.jsx` L61–64, L116–126
- **문제**: `trafficPlan` 검사가 `if (e.kind === 'crosswalk' && !e.signalId && signalMode !== 'off')` 블록 안에 들어 있습니다. `traffic = true`이면서 `signalMode === 'off'`인 조합이 되면 `CarLayer`에는 차가 지나가는데 캐릭터가 차를 뚫고 건넙니다.
- **고치는 방법**: `trafficPlan` 검사를 `signalMode !== 'off'` 블록 밖으로 빼서 차가 보이면 어떤 모드에서든 무조건 멈추게 하거나, `trafficPlan` 생성 조건(L61)에도 `signalMode !== 'off'`를 동일하게 겁니다.

### 1-3. 세로 찻길에서 차 이모지가 옆으로 미끄러지고, 엣지 방향에 따라 후진함
- **근거**: `src/scenes/walk/CarLayer.jsx` L27, L33–36 / `src/data/world/maps/haessalDongTraffic.js` L1–2
- **문제**: `CarLayer`가 회전(`rotate`) 없이 `scale(-1, 1)`만 써서, 찻길이 세로 방향(예: 햇살대로에 수직인 꿈길)일 때 차 이모지(`🚗🚌🚚`)가 **가로로 누운 채 위아래로 옆걸음**합니다. 또한 가로 찻길이라도 횡단보도 노드 순서(`a → b`)가 반대면 `rx` 부호가 뒤집혀 차가 뒤로 후진합니다.
- **고치는 방법**: 실제 이동 벡터 `(vx, vy)`로 각도를 계산해 변환합니다.
  ```jsx
  const sign = c.dir === 'L' ? 1 : -1;
  const s = sign * (c.progress * 2 - 1) * REACH;
  const cx = mx + rx * s;
  const cy = my + ry * s;
  const vx = rx * sign, vy = ry * sign; // 실제 진행 방향
  // 기본 이모지가 왼쪽(-x)을 보므로 진행 방향에 맞춰 회전/반전
  const isVertical = Math.abs(vy) > Math.abs(vx);
  const transform = isVertical
    ? `rotate(${vy > 0 ? -90 : 90}, ${cx}, ${cy})`
    : (vx > 0 ? `translate(${cx}, ${cy}) scale(-1, 1) translate(${-cx}, ${-cy})` : undefined);
  ```

### 1-4. 다 수준 '회사에 연락하기' 문장 2개에 음성 읽어주기(TTS) 없음
- **근거**: `src/scenes/home/ContactScene.jsx` L45–46, L107–113
- **문제**: 다 수준(`s.mode === 'sentence'`)은 완성 문장 2개 중 고르기인데, 문장 버튼을 눌러도 `SELECT_SENTENCE`만 실행되고 **문장을 읽어주지 않습니다**. 글 읽기가 어려운 다 수준 학생이 두 문장의 차이를 알 수 없어 찍게 됩니다.
- **고치는 방법**: 문장 버튼 클릭 시 `speech.say(c.text, { force: true })`로 즉시 읽어주고(또는 문장별 🔊 듣기 버튼 추가), 가/나 수준의 연락처(`c.name`, `c.role`)·슬롯 칩(`c.label`)과 `WorkplaceScenes`의 인사말(`Greets`, L45–50)에도 선택 전 듣기 또는 선택 시 읽기 지원을 붙입니다.

### 1-5. '회사에 연락하기' 도움 3회(`REVEAL`) 반짝임 누락 및 조건 오류
- **근거**: `src/scenes/home/ContactScene.jsx` L88, L98, L104, L113
- **문제**:
  1. 늦지 않은 날(`!s.needsContact`)의 정답인 `'연락 안 해도 돼요'` 버튼(L88)에 `reveal` prop이 없어 `REVEAL` 시 반짝이지 않습니다.
  2. L98 `s.revealedTarget === slot && s.slots[slot] === c.id`는 `REVEAL` 시 엔진이 `s.slots[slot]`에 정답을 미리 채워주지 않으면 아무 칩도 반짝이지 않으며, 모든 슬롯을 채운 뒤 `'보내기'` 버튼(L104, L113)에도 `reveal`이 없습니다.
- **고치는 방법**: L88에 `reveal={s.revealedTarget === 'skip'}`(엔진 키에 맞춤), L104·L113에 `reveal={s.revealedTarget === 'send'}`를 추가하고, L98은 엔진의 `REVEAL` 반환 형태(`revealedTarget`이 칩 id인지 슬롯 자동 채움인지)에 맞춰 정답 칩이 실제로 반짝이도록 수정합니다.

### 1-6. 카페 음료(`sequence`)에서 레시피를 다시 볼 방법이 없음
- **근거**: `src/scenes/work/WorkplaceScenes.jsx` L118, L170–177
- **문제**: `recipeCardOpen`과 `alwaysShowHint`가 모두 `false`인 수준에서는 음료 이름만 뜨고 레시피가 숨겨져 있는데, 화면에 **레시피를 여는 버튼이 없습니다**. 그런데 틀리면 `'순서가 달라요. 레시피를 다시 봐요.'`(L118)라고 안내해 학생이 막힙니다.
- **고치는 방법**: `s.kind === 'sequence'`에 `!s.target.alwaysShowHint`일 때 `'📖 레시피 보기'` 버튼을 두어 엔진의 레시피 열기 액션을 연결합니다(도움 버튼으로만 열리게 설계했다면 안내 문구를 `'도움 버튼을 눌러 레시피를 봐요.'`로 변경).

### 1-7. 직무 화면(`WorkScene`)의 태블릿 막힘 3가지
- **근거**: `src/scenes/work/WorkplaceScenes.jsx` L134, L145, L156–168, L186–203
- **문제**:
  1. **제과점(`countPack`, L159–167)**: 힌트 시 `"반짝이는 곳을 봐요."`(L134)라고 말하지만 정작 진열대(`wp-tray`)·상자(`wp-box`) 안의 빵 버튼에 `is-reveal`이 없습니다(주문서 글자만 반짝임).
  2. **분류(`sortByLabel`/`sortWithReject`, L145)**: 물건을 먼저 안 누르고 칸(`wp-bin`)을 누르면 `if (picked)`가 거짓이라 **완전 무반응**입니다. 또한 틀린 칸에 넣어도 `setPicked(null)`로 선택이 풀려 학생이 바로 다른 칸을 눌렀을 때 먹통처럼 느낍니다.
  3. **도서 분류(`sortByLabel`, L191)**: 파란·초록 책장에 넣어야 할 책에도 **빨간 책 이모지(`📕`)**가 고정돼 있어 색 단서와 정면 충돌합니다.
- **고치는 방법**:
  1. `countPack` 진열대 빵 버튼에 `hint?.typeId === it.typeId`일 때 `is-reveal` 부여(빼야 할 때는 상자 안 버튼에도 적용).
  2. `place(slotId)`에서 `!picked`일 때 `"먼저 위에서 책(상자)을 눌러 골라요."` 안내 출력, 오답 시에는 선택(`picked`) 유지.
  3. `sortByLabel` 책 이모지를 색에 맞춰 `{ red: '📕', blue: '📘', green: '📗' }[it.label.color] ?? '📘'`로 변경.

### 1-8. `WorkScene` 제한시간 타이머가 일시정지(`paused`)를 무시함
- **근거**: `src/scenes/work/WorkplaceScenes.jsx` L125, L139–143, L151
- **문제**: `WorkScene`이 `paused` prop을 받지 않아, 수업 중 선생님이 일시정지하거나 설명하는 동안에도 제한시간이 계속 줄어 시간 초과(`timedOut`)가 납니다.
- **고치는 방법**: `paused = false` prop을 추가해 `if (s.timeLimitSec == null || done || paused) return undefined;`로 타이머를 멈추고, L151 막대 너비도 `Math.max(0, 100 - (s.elapsedSec / s.timeLimitSec) * 100)`으로 보정합니다.

### 1-9. `bit-broken`(0분) 사건 + `clockLate > 0` 조합 시 잘못된 지각 사유 생성
- **근거**: `src/scenes/home/ContactScene.jsx` L18, L20–31
- **문제**: 전광판 고장(`bit-broken`, 0분) 사건이 있고 앞 장면 지각(`clockLate > 0`)이 발생하면 `late = { reason: '전광판 고장', minutes: 10 }`이 되어 지각 원인이 아닌 사건이 지각 사유로 들어갑니다.
- **고치는 방법**: `lateFromIncidents`에서 `minutes > 0`인 사건만 사유 후보로 필터링하고, 해당하는 사건이 없는데 `clockLate > 0`이면 기본 지각 사유(`'버스 지연'`)를 사용합니다.

---

## 2. 고치면 좋은 것 (최대 6개)

1. **장면 종료 후 1.3~1.4초 자동 전환으로 마지막 칭찬/종료 음성이 잘림**
   - 근거: `ContactScene.jsx` L58, `WorkplaceScenes.jsx` L26
   - `"오늘 일을 다 했어요! 수고했어요."` 등 종료 문구는 읽는 데 2.5초 안팎 걸립니다. 전환 지연을 2.2~2.5초로 늘리거나 TTS 종료 콜백 기준으로 전환하세요. (추가로 `finished.current = true`는 `setTimeout` 콜백 안에서 설정하는 편이 StrictMode 클린업에 안전합니다.)
2. **같은 실수를 반복할 때 음성 재안내 누락 및 퇴근 단말기 무반응**
   - 근거: `ContactScene.jsx` L46 (`SKIP`/빈 슬롯 `SEND` 반복), `WorkplaceScenes.jsx` L53 (`TAP_WRONG`/`IGNORE_MISSING` 반복), L101 (`onWrong={() => {}}`)
   - 같은 오류를 두 번 누르면 `msg`와 `sayKey`가 바뀌지 않아 음성이 안 나오고 먹통처럼 보입니다. 엔진의 이벤트 수나 시도 횟수(`attempts`)를 `sayKey`에 포함하고, `ClockOutScene` 단말기 화면 탭 시에도 `"아래 사원증 찍기 버튼을 눌러요."` 안내를 넣어 주세요.
3. **`WalkScene` 횡단보도 이탈 후 엉뚱한 위치에서 "차가 지나갔어요" 음성 출력 + 우회 힌트 누락**
   - 근거: `WalkScene.jsx` L285–287, `haessalDongTraffic.js` L13
   - `auto` 모드에서 차를 기다리다 다른 길로 이동해도 `carWaitRef`가 남아서 몇 초 뒤 엉뚱한 곳에서 `"차가 지나갔어요. 건너요."`를 말합니다. 다른 엣지/노드로 움직이면 `carWaitRef.current = null`로 초기화하세요. 또한 `haessalDongTraffic.js`에서 무신호 횡단보도 힌트가 `i4-nw` 한 곳에만 있어 공사 우회 경로 모서리 노드에도 같은 힌트를 넣어야 합니다.
4. **`ClockInScene` 준비물 확인 시 '필요한 물건 목록'이 보이지 않음**
   - 근거: `WorkplaceScenes.jsx` L64–77
   - 가방 속 물건(`s.bagItemIds`)만 보이고 오늘 필요한 물건 목록이 없어, `missingItem`이 있을 때 학생이 뭐가 빠졌는지 눈으로 확인하기 어렵습니다. 상단에 필요한 물건 체크리스트(또는 빠진 물건 빈 점선 칸)를 보여주면 이해가 훨씬 쉬워집니다.
5. **`OpenWorldStamps`에서 별이 꽉 찼는데도 안 열리는 혼란**
   - 근거: `OpenWorldStamps.jsx` L11–18
   - 같은 회사로만 3번 통과하면 별 3칸(`⭐⭐⭐`)이 다 찼는데도 `"다른 회사로 1번 더..."`라며 잠겨 있어 학생이 좌절할 수 있습니다. 회사 수 조건(`🏢 회사 1/2곳`)을 별 칸 옆에 따로 표시하거나, 2번째 도장 시점부터 `"다음엔 다른 회사로 해 봐요!"`로 미리 예고하세요.
6. **`ContactScene` 늦지 않은 날 질문 문구 오도 & `WorkScene` 제과점 빵 아이콘 단일화**
   - 근거: `ContactScene.jsx` L87 (`'📱 누구에게 연락할까요?'`), `WorkplaceScenes.jsx` L162 (`🍞 {it.label}`)
   - 늦지 않은 날에도 `"누구에게 연락할까요?"`라고 물으면 꼭 사람을 골라야 하는 것처럼 유도됩니다(`"📱 회사에 연락해야 할까요?"` 등 중립 문구 권장). 제과점 진열대 빵도 모두 `🍞`로 같아 글자 의존도가 높으므로 빵 종류별 이모지(`🥐🥖🥯🍩` 등)로 구분하면 태블릿 인지 부담이 크게 줄어듭니다.

---

## 3. 가 / 나 / 다 수준 차이가 적절한지

- **전반적 틀은 좋지만, '시각 보조 노출'과 '다 수준 음성 지원'에서 수준 차등이 흐려진 부분이 있습니다.**
  - **회사에 연락하기 (`ContactScene.jsx`)**:
    - 칩 수(가 4개 / 나 3개)와 문장 2택(다) 설계는 좋습니다.
    - **보완 필요**: ① 다 수준에 문장 읽어주기(TTS)가 없어 글 읽기가 어려운 학생에겐 오히려 가/나보다 어렵게 작동합니다. ② 상단 배너(L61)에 `⏰ 15분쯤 늦어요 (버스 지연)`처럼 정답(이유·시간)이 가/나/다 모두에게 그대로 적혀 있어 가 수준의 기억·판단 변별력이 떨어집니다. (가 수준은 배너에서 이유·시간을 숨기거나 시계만 표시 권장)
  - **출근해서 일하기 (`WorkplaceScenes.jsx`)**:
    - 다 수준의 제한시간 제거(`timeLimitSec == null`), 레시피 상시 표시(`alwaysShowHint`)는 매우 적절합니다.
    - **보완 필요**: ① 출퇴근 인사(`Greets`)와 정리 순서(`tidy`)가 텍스트 버튼 위주라 다 수준에 음성·아이콘 보조가 부족합니다. ② 물류 상자(`sortWithReject`, L191)에 `💥 찌그러짐` 글자가 가 수준까지 그대로 붙어 있어 시각 검수 난이도가 낮아집니다(가 수준은 찌그러진 그래픽/테두리만으로 판별).
  - **차량 통행 (`CarLayer.jsx` · `WalkScene.jsx`)**:
    - **보완 필요**: `CarLayer.jsx` L31의 **빨간 점선 위험 원(`st.danger`)이 가/나/다 모두에게 똑같이 표시**됩니다. 가 수준(자립)에서는 위험 원을 끄고 차의 움직임만 보고 건너야 실제 도로 안전으로 전이됩니다.

---

## 4. 선생님께 여쭤봐야 할 결정

1. **다 수준 학생의 오픈월드 입장 및 도장 표시 (`OpenWorldStamps.jsx` L9)**
   - 현재 `unlockRule.support`에 없는 다 수준은 도장 자체가 숨겨집니다. 교실에서 옆 학생 화면과 비교해 소외되지 않도록 다 수준도 완화 조건으로 오픈월드를 열게 할지, 아니면 오픈월드 대신 별도 칭찬 도장(예: '출근 완료 도장')을 보여줄지 확인이 필요합니다.
2. **가 수준에서 보조 신호를 어디까지 숨길지**
   - ① 무신호 횡단보도의 빨간 위험 원(`CarLayer.jsx` L31)을 가 수준에서 끌지(실전 도로 전이) vs 안전 강조를 위해 유지할지.
   - ② `ContactScene` 상단 배너의 지각 사유·시간(`15분쯤 늦어요 (버스 지연)`)을 가 수준에서 숨길지.
3. **도장 안내 문구의 '실수 없이' 기준 (`OpenWorldStamps.jsx` L18)**
   - 오픈월드 해금 조건이 '도움 버튼 0회 포함 만점'인지, '오류 0회(도움 사용은 허용)'인지에 따라 `"실수 없이"` / `"혼자 힘으로 실수 없이"`로 학생 안내 문구를 정확히 맞춰야 합니다.
4. **직무 제한시간 초과 시 흐름 및 퇴근 '정리 건너뛰기' 포함 여부 (`WorkplaceScenes.jsx`)**
   - `WorkScene`에서 제한시간이 다 됐을 때 현재처럼 `"오늘 일은 여기까지예요"`로 퇴근 단계로 자연스럽게 넘길지, 아니면 재도전 기회를 줄지.
   - `ClockOutScene` 엔진에 `skipTidy` 카운터는 있으나 현재 UI에 '정리 안 하고 나가기' 버튼이 없습니다. 정리 생략 실수까지 연습 항목에 넣을지, 지금처럼 순서 연습만 할지 결정이 필요합니다.
