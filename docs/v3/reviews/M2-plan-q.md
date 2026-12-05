# 검토 요청: v3 M2 공통 화면 틀 계획 (마일스톤 시작 전)

배경: 특수교육대상 전공과 학생(성인)용 출근 시뮬레이터. 교실 태블릿(iPad·안드로이드)·대형 터치스크린, 터치 전용, 한 판 5분, 학생이 돌아가며 사용. 선생님이 옆에서 지도. React 19 + Vite, 일반 CSS.

# M2 공통 화면 틀 — 구현 계획

GOAL M2 항목: 16:9 무대·상단 바 / 음성·접근성·큰 버튼 / 스포트라이트 / 컷·1인칭 전환 / 학생 선택·가나다·아침 루틴 / 교사 잠금·감각 설정·일시정지 / 터치 가드레일·음성 속도·자막 / 저장소(schemaVersion·RunSpec·백업·이어하기)

## 부품과 약속(인터페이스)

| 부품 | 역할 | 주요 props / 반환 |
| :--- | :--- | :--- |
| `ui/Stage.jsx` | 16:9 무대. 화면 크기에 맞춰 비율 유지(레터박스). 핀치 줌·스크롤·길게 누르기 메뉴·드래그 저장 막기. 글자 크기를 무대 크기에 비례 | `children` |
| `ui/Hud.jsx` | 상단 바: 시계(지금 8:40) · 출근 시간 · 내 카드 · 힌트 · 다시 듣기 · 일시정지. 선생님 메뉴는 **길게 누르기(2초) + PIN** | `clock`, `targetTime`, `onCard`, `onHint`, `onRepeat`, `onPause`, `onTeacher`, `hintEnabled` |
| `ui/BigButton.jsx` | 큰 터치 버튼. **최소 64px**, `ariaLabel` 필수(없으면 개발 중 경고), **연타 방지 600ms**, 눌림 효과, `variant: primary/ghost/danger`, `reveal`(정답 강조 테두리) | `onPress`, `ariaLabel`, `variant`, `disabled`, `reveal` |
| `ui/useSpeech.js` | 음성 안내. `say(text, {force})`, `repeat()`. 설정의 속도(0.7~1.0)·음량·자동 재생 여부를 따름. **자막은 항상** `Subtitle`로 함께 표시. iOS는 첫 터치 이후에만 재생 → 첫 화면 "시작" 터치로 잠금 해제. 음성이 없으면 조용히 자막만. 녹음 파일 폴백: `audioMap[textId]`가 있으면 그 파일 재생 | `{ say, repeat, lastText, speaking }` |
| `ui/Subtitle.jsx` | 화면 아래 자막(최근 안내 문장). 큰 글씨, 반투명 배경 | `text` |
| `ui/Spotlight.jsx` | 튜토리얼 스포트라이트: 대상 요소(ref 또는 data-spot id) 위치를 구해 주변을 어둡게(SVG 마스크), 말풍선, 손가락 표시. 대상 밖 터치는 막고 대상만 통과 | `target`, `message`, `onTargetPress` |
| `ui/CutScene.jsx` | 캐릭터 컷(만화 컷 패널 + 제목·설명·다음 버튼) | `bg`, `character`, `tag`, `title`, `body`, `action` |
| `ui/Modal.jsx` | 내 카드·설정 등 | `open`, `onClose`, `label` |
| `teacher/TeacherGate.jsx` | 길게 누르기 → PIN 4자리 입력(숫자 큰 버튼). 기본 PIN은 첫 실행 때 선생님이 정함 | `onUnlock` |
| `teacher/Settings.jsx` | 학생 선택·추가(별명), 가/나/다, 나의 아침 루틴(활동·분), 감각 설정(애니메이션 줄이기·고대비·음성 속도·음량), 타이밍 여유(보통/느리게/제한 없음), 백업·복원 | — |

## 상태와 저장
- `storage/localStore.js`: `load()/save()` 비동기 인터페이스(나중에 IndexedDB). 키 하나(`haessal-v3`)에 `{ schemaVersion, settings, students[], records[], checkpoint }`.
- `engine/records.js`: `migrate(raw)`, `validate(state)` 순수 함수 + 테스트.
- `storage/backup.js`: JSON 전체 내보내기/가져오기(파일 저장·열기), 학생 이름 익명화 옵션.
- 기본 학생 5명(v2 캐릭터 그림)과 기본 아침 루틴을 둔다.

## 화면 흐름 (M2 끝 시점)
시작(“시작” 터치 = 음성 잠금 해제) → 학생 선택 → 단계 선택(아직 튜토리얼만 표시) → 빈 장면 자리(“M3에서 이어짐”). 상단 바·자막·선생님 메뉴·일시정지가 모든 화면에서 동작.

## 가나다·감각 설정 적용
- 가나다는 장면이 읽는 값(supportLevels.js). M2에선 설정·저장·표시까지.
- 감각 설정은 CSS 변수/클래스로 전역 적용: `reduce-motion`(전환 애니메이션 끔), `high-contrast`, 음성 속도.

## 테스트
- 엔진: records 마이그레이션·검증, 아침 루틴 합계 → 기상 시각(commutePlan, 방식 A) 계산.
- 화면: 브라우저에서 터치 크기·연타·자막·교사 잠금·일시정지·저장/새로고침 후 유지 확인.


## 질문
1. 특수교육 대상(지적장애·자폐 등 포함 가능) 성인 학습자에게 이 화면 틀에서 빠졌거나 위험한 점은? (상단 바 요소 수, 버튼 크기, 자막, 음성, 스포트라이트 등)
2. 교실 태블릿 환경(iPad Safari, 안드로이드 Chrome, 전자칠판)에서 특히 조심할 기술 함정은? (음성 합성, 전체 화면, 가로 고정, 터치 이벤트, 오디오 자동 재생 등)
3. 교사 잠금(길게 누르기+PIN), 연타 방지 600ms, 최소 64px 같은 수치가 적절한가요?
4. 구현 순서를 바꾸거나 합칠 것이 있나요? 우선순위 3가지.