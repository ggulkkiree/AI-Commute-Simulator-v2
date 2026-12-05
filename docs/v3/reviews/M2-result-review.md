제시해 주신 M2 요약과 핵심 코드 6개만을 기준으로 검토했습니다. 전체적으로 지난 검토 항목(학생별 설정 분리, 4개 막 스포트라이트, 포인터 슬롭·연타 방지, 교사 PIN·복구 번호, 스키마 마이그레이션)의 방향이 잘 잡혀 있습니다. 다만 **M3에서 실제 시간 흐름과 연속 음성이 붙기 전에 잡아야 할 버그와 경계 상황**이 몇 군데 뚜렷하게 보입니다.

---

## 1. 지난 계획 검토 반영 상태 및 새로 생긴 위험

| 지난 검토 항목 | 반영 여부 및 새로 생긴 위험 |
|---|---|
| **녹음 1순위 음성** | 1순위(녹음)→2순위(TTS)→자막 구조는 잡혔으나, **녹음 재생 실패 시 TTS로 폴백하지 않고 바로 종료**됩니다. 또한 `unlock()`의 `<audio>`에 `src`가 없어 **실제 iOS/iPadOS에서 잠금 해제가 실패**할 위험이 큽니다. |
| **학생별 설정 분리** | `device`와 `students[]` 분리는 깔끔합니다. 다만 `records.js`의 `clamp()`가 `null`/`""`를 `0`으로 처리해 **결손 시 볼륨·최대 볼륨이 무음(`0`)으로 망가지는 위험**이 생겼고, **백업 복원 시 기기 PIN 해시까지 덮어쓰는 위험**이 있습니다. |
| **버튼 수치·터치 보정** | `isPrimary`, `slop(1.5em)`, `debounceMs`가 잘 들어갔습니다. 대신 `onClick` 없이 `pointerup` 좌표 검사에만 의존해 **VoiceOver·TalkBack·스위치 보조기기에서 버튼이 안 눌릴 위험**이 새로 생겼습니다. |
| **스포트라이트 감각 안전** | 0.6 딤·2초 쿨다운·4개 막·일시정지 통과 구조가 좋습니다. 단, ① 4개 막이 **키보드/스위치 Tab 포커스는 막지 못하고**, ② 말풍선 위치 계산이 **하단 13% 고정 자막 영역을 피하지 않으며**, ③ `geo === null`인 초기 0~500ms 사이에는 막 자체가 렌더링되지 않아 오터치가 통과합니다. |
| **교사 잠금 1.5초+PIN** | 해시·복구 번호·5회 30초 구조가 좋습니다. 그러나 **복구 번호 입력(`recover`)에 시도 제한이 전혀 없고**, 복구 후에도 기존 `lockState`가 초기화되지 않습니다. |
| **전환 가드 (400ms)** | `BigButton`에 통합된 점은 좋으나, **구석 일시정지 버튼**까지 전환 가드에 막히지 않도록 예외 처리가 되어 있는지 확인이 필요합니다. |

---

## 2. 코드별 버그·경계 상황

### A. `src/ui/BigButton.jsx`
1. **보조기기(VoiceOver / TalkBack / 스위치) 클릭 누락**
   - `onClick`이 없고 `onPointerUp`에서 `clientX/clientY`가 버튼 영역 안인지 검사합니다. 스크린리더 이중 탭이나 스위치 가상 클릭은 `pointerdown/up`을 생략하거나 `(0, 0)` 좌표로 보낼 수 있어 버튼이 아예 동작하지 않을 수 있습니다.
2. **마우스 우클릭 통과**
   - `e.isPrimary === false`만 막아서 마우스 우클릭(`e.button === 2`, `isPrimary === true`)으로도 `onPress`가 실행됩니다. `if (e.pointerType === 'mouse' && e.button !== 0) return;`이 필요합니다.
3. **`disabled` 전환·포인터 캡처 유실 시 상태 고착 및 오발동**
   - 버튼을 누른 채 `disabled`가 `true`로 바뀌면 `up`에서 `disabled`를 다시 확인하지 않아 `onPress`가 실행되거나, 브라우저가 `pointerup`을 생략해 `pressed` 스타일이 고착될 수 있습니다.
   - `setPointerCapture`가 실패한 기기에서 버튼 밖으로 손을 떼면 `onPointerUp`이 안 와 `pressed`/`active.current`가 남습니다. `onLostPointerCapture` 정리와 `disabled` 변화 시 `pressed` 해제가 필요합니다.
4. **키보드 `e.repeat` 및 `Space` 기본 스크롤 누수**
   - 키를 꾹 누르면 `e.repeat === true`로 `debounceMs`(교사 키패드는 80ms)마다 연속 입력됩니다.
   - `if ((e.key === 'Enter' || e.key === ' ') && accept()) { e.preventDefault(); ... }` 순서 때문에, 디바운스로 거절된 순간 `e.preventDefault()`가 실행되지 않아 `Space`가 기본 동작(스크롤/클릭)을 일으킵니다. `preventDefault()`를 `accept()` 밖으로 빼야 합니다.
5. **iOS `unlock()` 제스처 인정 여부**
   - 일부 iOS Safari/WebKit에서는 `pointerup`이 `<audio>.play()`/`speechSynthesis`의 사용자 제스처(User Activation)로 인정되지 않는 경우가 있습니다. 첫 시작 버튼의 `unlock()`은 `click` 또는 `touchend` 동기 핸들러와 묶는 편이 안전합니다.

### B. `src/ui/useSpeech.jsx`
1. **연속 `play()` 호출 시 레이스 컨디션 (가장 치명적)**
   - `play("A")` 직후 `play("B")`를 부르면 `stopAll()`이 `speechSynthesis.cancel()`과 `audio.pause()`를 호출합니다. 이때 브라우저가 **비동기로 이전 발화 A의 `onerror('canceled')`/`onend` 또는 이전 `audio.play()`의 `AbortError` `.catch(done)`**를 뒤늦게 실행하면서, **방금 시작한 발화 B의 `timeout.current`를 지우고 `speaking`을 `false`로 꺼 버립니다.**
   - 해결: `playSeqRef.current += 1` 같은 세대 토큰을 두어, `done`이 현재 세대와 일치할 때만 상태를 바꾸게 해야 합니다.
2. **녹음 파일 재생 실패 시 2순위 TTS 폴백 누락 + `onerror` 미등록**
   - `audioEl.current.play().catch(done)`만 있어 녹음 파일이 깨졌거나 404일 때 TTS로 내려가지 않고 무음(자막만)으로 끝납니다. `audioEl.current.onerror`도 연결하고 실패 시 TTS 경로로 폴백해야 합니다.
3. **iOS `unlock()`의 무효 `<audio>` 재생 및 첫 발화 충돌**
   - `<audio ref={audioEl}>`에 `src`가 비어 있어 `audioEl.current.play()`가 즉시 `NotSupportedError`로 reject되며 실제 잠금 해제가 안 됩니다(짧은 무음 WAV data URI 필요).
   - 첫 터치에서 `unlock()` 직후 같은 핸들러 안에서 `say()`를 부르면, `unlock()`이 건 `muted = true`와 `.then(() => pause())`가 첫 대사를 음소거하거나 끊어 버릴 수 있습니다.
4. **`auto === false`('가' 수준) 장면 전환 시 이전 음성 미중지**
   - `say()`가 `if (auto || force) play(...)`일 때만 `stopAll()`을 탑니다. 학습자가 이전 장면에서 '다시 듣기'를 눌러 듣다가 다음 장면으로 넘어가면, 새 자막이 떴는데도 이전 장면 음성이 계속 나옵니다. `say()` 시작 시 `stopAll()`을 먼저 부르는 편이 맞습니다.
5. **Chrome/Safari TTS 고유 함정 3가지**
   - `const u = new SpeechSynthesisUtterance(clean)`를 ref에 보관하지 않으면 Chrome에서 발화 도중 GC되어 `onend`가 안 올 수 있습니다.
   - `cancel()` 직후 같은 틱에 `speak()`를 부르면 일부 Chrome/Safari에서 새 발화가 무시됩니다.
   - iOS Safari에서는 `audioEl.volume`이 읽기 전용이라 `volume === 0`이 무시됩니다. `audioEl.current.muted = (volume === 0)` 처리가 필요합니다(그리고 `device.maxVolume` 상한이 Provider에 반영되는지 확인 필요).
6. **언마운트 정리 누락**
   - `visibilitychange` effect cleanup에서 `timeout`만 지우고 `stopAll()`을 부르지 않아, Provider 언마운트 시 음성이 남을 수 있습니다.

### C. `src/ui/Spotlight.jsx`
1. **500ms마다 무조건 리렌더**: `measure()`가 좌표 변화 비교 없이 매번 새 객체로 `setGeo(...)`를 호출합니다. 이전 `geo`와 값이 같으면 `setGeo`를 건너뛰어야 합니다.
2. **키보드/스위치 포커스 미차단**: 4개 `div`는 포인터만 막으므로 Tab/스위치 탐색으로 어두운 영역 뒤 버튼을 누를 수 있습니다.
3. **고정 `padding = 12` px vs `BigButton` `1.5em` slop**: 화면 크기·글꼴 비례(`em`)와 단위가 달라 큰 화면에서는 구멍이 타이트하고 작은 화면에서는 옆 버튼까지 열릴 수 있습니다.
4. **자막 영역 침범 가능성**: `bubblePlacement`가 하단 13% 고정 `Subtitle` 높이를 제외하지 않으면 말풍선이 자막과 겹칩니다. 또한 `svg` 마스크가 `Subtitle`까지 어둡게 덮는지(`z-index`) 확인이 필요합니다.
5. **초기 타깃 대기 중 무방비 상태**: `geo === null`일 때 아무 막도 렌더링되지 않아 0~500ms 사이 화면 어디든 눌립니다.

### D. `src/teacher/TeacherGate.jsx`
1. **복구 모드 브루트포스 무제한 & 잠금 상태 미초기화**: `mode === 'recover'`에는 `registerAttempt`/`lockedFor`가 적용되지 않고, 복구 성공 후 새 PIN을 만들어도 `lockState`가 리셋되지 않습니다.
2. **30초 잠금 중 UX 버그**: 잠겨 있어도 화면을 열 때 안내가 없고, 숫자 4자리를 다 입력한 뒤에야 "N초 뒤에 다시 해 주세요"라고 알려 줍니다.
3. **`recover`에서 `enter`로 돌아가는 버튼 없음**: 실수로 "PIN을 잊었어요"를 누르면 전체 취소 후 다시 열어야 합니다.
4. **초기 `mode` 고정 위험**: `useState(hasPin(device) ? 'enter' : 'create')`는 마운트 1회만 평가됩니다. `localStore`가 동기 로드라면 괜찮지만, 추후 비동기 로드가 되면 PIN이 있어도 `'create'`로 열려 덮어쓸 수 있습니다.
5. **모듈 전역 `lockState`**: 페이지 새로고침으로 우회 가능하며, 단위 테스트 간 상태 오염의 원인이 됩니다(테스트용 리셋 함수나 `localStore`/메모리 저장 분리 권장).

### E. `src/engine/records.js`
1. **`clamp()`의 `null`/`""`/`boolean` → `0` 변환 버그 (매우 위험)**
   ```js
   const clamp = (v, lo, hi, d) => (Number.isFinite(Number(v)) ? Math.min(hi, Math.max(lo, Number(v))) : d);
   ```
   JS에서 `Number(null) === 0`, `Number('') === 0`, `Number(false) === 0`이고 모두 `Number.isFinite`가 `true`입니다.
   - `voiceVolume: null` → 기본값 `1`이 아니라 **`0`(무음)**
   - `sfxVolume: null` → 기본값 `0.7`이 아니라 **`0`(무음)**
   - `device.maxVolume: null` → 기본값 `1`이 아니라 **`0`(기기 전체 무음)**
   - `speechRate: null` → 기본값 `1`이 아니라 **`0.7`**
   - `minutes: null` → 기본값 `5`가 아니라 **`1`**
   - 해결: `if (v === null || v === undefined || v === '' || typeof v === 'boolean') return d;`를 먼저 검사해야 합니다.
2. **백업/복원 시 교사 PIN 덮어쓰기**
   - `makeBackup`이 `state.device.pinHash`/`recoveryHash`까지 통째로 내보내고, `readBackup`이 그대로 복원합니다. 다른 태블릿 백업을 불러오거나 옛 백업을 복원하면 현재 기기의 교사 PIN이 바뀌어 **교사가 자기 태블릿에서 잠길 수 있습니다.** 복원 시 `device.pinHash`/`recoveryHash`는 현재 기기 값을 유지하는 편이 안전합니다.
3. **`normalizeStudent` 세부 누락**
   - `nickname`이 `""` 또는 `"   "`이면 빈 이름으로 저장됩니다(`trim()` 후 빈 문자열이면 기본값 대체 필요).
   - `routine`에 같은 `activityId`가 중복 들어와도 걸러지지 않습니다.
   - `characterId`가 허용된 캐릭터 목록인지 검증하지 않아 깨진 백업 복원 시 이미지가 깨질 수 있습니다.

### F. `src/engine/commutePlan.js`
1. **기상 시각(`wakeUp`) 음수·비현실적 새벽 및 `throw` 크래시**
   - 루틴 합계가 길거나 출근 시각이 이르면 `wakeUp < 0`(전날 시각)이 그대로 반환되어 시계 표기가 깨질 수 있습니다.
   - 첫차보다 이른 경우 `throw new Error(...)`를 던지는데, 설정 화면에서 조합을 바꾸다 예외가 UI로 바로 터지지 않게 `{ ok: true, plan } | { ok: false, reason }` 형태로 돌려주거나 입력 범위를 선검증하는 편이 안전합니다.
2. **`candidates[candidates.length - 1]`의 정렬 가정**: `arrivalsAtStop` 결과가 `delayByRoute`/`offsets` 적용 후에도 반드시 오름차순이라는 보장이 깨지면 잘못된 버스를 고릅니다. `reduce`로 `arrivalMinute` 최댓값을 고르는 편이 안전합니다.
3. **실시간 지연(`delayByRoute`)과 사전 계획 카드의 경계**: M3에서 당일 돌발 지연이 생길 때, 아침에 미리 본 "나의 출근 안내 카드"까지 몰래 바뀌지 않도록 계획 생성 시점(`delayByRoute: {}`)과 실제 운행 시뮬레이션을 명확히 분리해 두셔야 합니다.

---

## 3. 특수교육 대상 성인 학습자 관점의 화면 문구·흐름 개선점

1. **손가락 미끄러짐(`slop`) 취소 시 중간 시각 피드백**
   - 지금 `BigButton`은 누른 채 버튼 밖으로 멀리 미끄러져도 `pointerup` 전까지 계속 눌린 모양(`big-btn--pressed`)을 유지하다가 뗄 때 아무 반응이 없습니다. 학습자 입장에서는 "눌렸는데 왜 안 넘어가지?"라는 혼란이 생깁니다. `onPointerMove`에서 slop 밖으로 나가면 눌림 시각 효과만 부드럽게 풀어 주면 훨씬 예측 가능합니다.
2. **스포트라이트 말풍선과 하단 고정 자막의 이중 텍스트 정리**
   - 하단 13% 자막과 스포트라이트 말풍선에 문장이 동시에 2개 뜨면 읽기 부담이 큰 학습자의 시선이 분산됩니다.
   - **자막은 주 안내 문장(1~2줄), 말풍선은 아주 짧은 지시("여기 누르기") 또는 생략**으로 역할을 분명히 나누고, 스포트라이트가 켜져도 **자막과 '다시 듣기' 버튼은 가려지지 않게** 두는 편이 좋습니다.
3. **학습자가 실수로 `TeacherGate`에 들어갔을 때의 탈출 동선**
   - 현재 `취소` 버튼이 숫자 `0` 옆에 똑같은 모양(`ghost`, `sub`)으로 섞여 있습니다. 학습자가 실수로 1.5초를 눌러 잠금 화면에 들어왔을 때 바로 빠져나올 수 있도록, 키패드와 분리된 위치에 명확한 **"돌아가기"** 버튼을 두는 편이 좋습니다.
   - 문구도 `"PIN"` 대신 **"선생님 비밀번호(4자리)"**(필요 시 PIN 병기)가 교사에게도 직관적이며, 6자리 복구 번호는 `482 913`처럼 3자리씩 띄어 보여 주어야 받아 적을 때 오기를 줄일 수 있습니다.
4. **에러/제한 상황의 쉬운 안내 문구**
   - `commutePlan`의 `'출근 시간에 맞는 버스가 없음 (첫차보다 이름)'` 같은 개발자식 문구 대신, 교사 설정 화면에서 바로 이해할 수 있는 안내(*"아침 준비 시간이 길어 첫차보다 일찍 일어나야 해요. 준비 시간이나 출근 시각을 조정해 주세요."*)로 이어지게 설계해 두면 좋습니다.
5. **감각 설정(`reduceMotion`) 일관성 확인**
   - `Spotlight`에서 바깥을 눌렀을 때 `key={nudge}`로 테두리 애니메이션(`spotlight__ring--nudge`)을 재시작합니다. `reduceMotion`이 켜진 학생에게는 움직임/반짝임 없이 정적인 테두리 강조와 부드러운 음성 재안내만 나가도록 CSS·로직을 확인해 두세요.

---

## 4. M3(버스 장면 정식 구현) 전에 꼭 고쳐야 할 것 3가지 (우선순위)

### 1순위: `useSpeech` 재생 세대 토큰(레이스 컨디션) + iOS `unlock()` + 녹음→TTS 폴백
- **이유**: M3 버스 장면은 정류장 안내·도착 알림·승하차 피드백이 연속으로 겹쳐 들어옵니다. 지금 상태에서는 앞선 음성의 `onerror`/`onend`가 다음 음성의 `speaking` 상태와 타임아웃을 깨뜨리고, iOS에서 무음 `<audio>` 잠금 해제가 실패하며, 녹음 누락 시 TTS 폴백도 빠집니다. M3 시계·음성 연동을 얹기 전에 음성 엔진을 먼저 단단하게 잠가야 합니다.
- **최소 수정 범위**: `seqRef` 세대 검사, `Utterance` ref 보관, `say()` 진입 시 무조건 `stopAll()`, 녹음 실패→TTS 폴백, 무음 data URI로 `unlock()` 분리, `volume === 0` 시 `muted = true`.

### 2순위: `BigButton` 접근성(`onClick`/키보드) 및 포인터 경계 버그 수정
- **이유**: M3의 모든 핵심 상호작용(승차, 카드 태그, 하차 벨, 내리기)이 `BigButton` 위에 올라갑니다. 보조기기 클릭 불가, `disabled` 중 오발동·눌림 고착, 우클릭 통과, `Space` 키 반복/스크롤 누수를 지금 고쳐 두어야 M3 장면 전체에서 같은 버그가 반복되지 않습니다.
- **최소 수정 범위**: `e.button !== 0` 차단, `up` 내 `disabled` 재확인 + `onLostPointerCapture`/언마운트 정리, `key`에서 `e.repeat` 무시 및 `preventDefault()` 선실행, 보조기기용 `onClick` 폴백(포인터로 이미 처리된 클릭만 중복 차단).

### 3순위: `records.js`의 `clamp(null → 0)` 버그 수정 및 백업 복원 시 교사 PIN 보호 (+ `commutePlan` 안전 반환)
- **이유**: M3에서 `RunSpec` 스냅샷과 학생별 `checkpoints`(이어하기)가 저장 스키마에 본격적으로 붙습니다. `clamp()`의 `null`/`""` → `0` 버그를 안고 가면 부분 마이그레이션이나 저장 복원 시 학생 음성이 조용히 무음(`0`)으로 망가집니다. 함께 백업 복원 시 현재 기기 `pinHash`/`recoveryHash`를 보존하도록 막아 두고, `commutePlan`의 `wakeUp < 0`·첫차 이전 예외를 안전하게 처리해 두면 M3 진입 기반이 깔끔해집니다.
