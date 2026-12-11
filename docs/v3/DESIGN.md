# 디자인 시스템·접근성·화면 규칙

확인일: 2026-12-11. 현재 소스의 값과 기획 원칙을 구분해 적었습니다.
다른 작업자가 화면을 바꾸는 중입니다. 특히 캐릭터 꾸미기·3D 걷기 지도는 아직 정해지지 않은 변화입니다.
줄 번호는 확인 당시 기준입니다. 실제 기기에서 크기·줄바꿈·보조기기 동작을 측정한 문서는 아닙니다.
근거 표기의 함수 이름은 화면 이름, CSS 선택자는 해당 스타일 규칙을 뜻합니다.

## 1. 원칙

학생은 지적장애·자폐 등으로 지원이 필요한 성인 학습자입니다. 성인에게 말하듯 존중하고, 지금 필요한 말만 씁니다.
이는 대상·설계 원칙이며, 모든 화면에서 이미 달성했다는 뜻은 아닙니다. (`docs/v3/v3_기획서_초안.md`: 1·2장, `docs/v3/reviews/task-art-style-answer.md`: 도입)

| 원칙 | 현재 코드에서 확인할 수 있는 예 | 근거 |
| --- | --- | --- |
| 짧은 해요체 | “여기가 나예요.”, “카드를 눌러요.” | `src/data/orientationCoach.js`: `coach.walk`, `coach.busStop`의 `levels.da` |
| 한 화면 한 가지 일 | 안내 카드에서 목표·할 일·조작 방법을 보여 주고 시작 버튼으로 진행 | `src/ui/BriefScene.jsx`: `BriefScene`; `src/data/briefing.js`: `briefOf` |
| 실패 대신 다시 연습 | 결과에 잘한 점·다음에 볼 점과 “한 번 더” 버튼 제공 | `src/scenes/result/ResultScreen.jsx`: `ResultScreen`; `src/data/feedback.js`: `feedbackFor` |
| 행동과 상황을 함께 알림 | “지금부터”, “이번에 할 일”, “이렇게 해요”를 나누어 표시 | `src/ui/BriefScene.jsx`: `BriefScene` |
| 필요한 도움부터 조금씩 | 스스로 고르게 한 뒤 볼 곳·비교할 것·정답 순서로 도움 | `src/data/orientationCoach.js`: `stop-4`, `stop-5`; `src/engine/coach.js`: `coachEscalate` |

기획의 동시 선택지는 기본 4개 이하이며, 가 수준 준비물은 5~6개 예외가 있습니다.
이는 기획 기준입니다. 코드의 `maxChoices` 선언만으로 모든 장면에 상한이 강제되는 것은 아닙니다. (`docs/v3/v3_기획서_초안.md`: 11장, `src/data/supportLevels.js`: `supportLevels`)

## 2. 화면 틀

| 영역 | 실제 선언·배치 | 근거 |
| --- | --- | --- |
| 바깥 화면 | `position: fixed; inset: 0`, `100vh` 뒤 `100dvh`, safe-area 여백, 가운데 정렬 | `src/ui/stage.css`: `.stage-host` |
| 무대 | `aspect-ratio: 16 / 9`, 너비 `min(100%, calc((100dvh - 위·아래 safe-area) * 16 / 9))`, 넘침 숨김 | `src/ui/stage.css`: `.stage` |
| 기준 글자 | `.stage { font-size: 1.25cqw }`. 코드 주석의 기준 환산은 1280×720에서 1em=16px | `src/ui/stage.css`: `.stage`; `src/ui/Stage.jsx`: `Stage` 주석 |
| 상단 HUD | 위·왼쪽·오른쪽 `1.25em`, 가로 간격 `1.25em`; 고정 높이 한 줄을 선언한 구조는 아님 | `src/ui/hud.css`: `.hud` |
| 하단 자막 | 무대 아래 `height: 13%`, `bottom: 0`, 터치 통과 | `src/ui/subtitle.css`: `.subtitle`; `src/ui/Subtitle.jsx`: `Subtitle` |
| 컷·학생 선택 | `inset: 0 0 13% 0`으로 자막 자리 비움 | `src/ui/cutscene.css`: `.cut`; `src/scenes/studentSelect.css`: `.student-select` |
| 걷기 | 위 `6.4em`, 아래 `13%` 여백; 지도와 `15.5em` 옆 패널 | `src/scenes/walk/walkScene.css`: `.walk-scene` |
| 집·직장 | 집은 위 `6.6em`, 직장은 위 `10em`, 아래는 각각 `13%` | `src/scenes/home/home.css`: `.home-scene`; `src/scenes/work/work.css`: `.wp-scene` |
| 버스 행동 버튼 | 아래에서 `14%` 위에 배치 | `src/scenes/busStop/busStop.css`: `.bus-stop__actions`; `src/scenes/busRide/busRide.css`: `.bus-ride__controls` |
| 세로 화면 | 가로로 돌리라는 전체 안내 표시 | `src/ui/stage.css`: `@media (orientation: portrait)`; `src/ui/Stage.jsx`: `Stage` |

자막 자리는 비어 있어도 유지됩니다. 모든 장면이 자동으로 13%를 피하는 공통 레이아웃은 아닙니다.
예를 들어 연습 홈·결과는 `padding-bottom: 4.5em`을 씁니다. 자막과 겹치는지는 기기에서 확인해야 합니다. (`src/scenes/home/practiceHome.css`: `.practice-home`; `src/scenes/result/result.css`: `.result`)

겹침 순서는 지도 위 할 일 30, 카드 찍기 40, 스포트라이트 50, 모달 55, 쉬기 60, 설정 62, 자막 65, HUD 쉬기 버튼 70입니다.
HUD 전체에는 별도 쌓임 맥락을 만들지 않습니다. 자막은 화면 위에 보여도 터치를 막지 않습니다.
근거: `src/ui/mission.css`, `cardTap.css`, `spotlight.css`, `modal.css`, `pause.css`, `subtitle.css`, `hud.css`의 해당 선택자, `src/teacher/settings.css`: `.settings`.

## 3. 색 토큰

아래는 실제 값입니다. 스타일 제안서의 팔레트와 현재 팔레트는 다릅니다.
제안서를 읽고 현재 구현에 그 색이 쓰인다고 가정하지 않습니다. (`src/styles/tokens.css`, `docs/v3/reviews/task-art-style-answer.md`: 시안 ①·공통 원칙)

| 역할 | 실제 변수·값 | 쓰임새·근거 |
| --- | --- | --- |
| 기본 글자 | `--ink: #1d2433` | 기본 글자·흰 버튼. `src/styles/tokens.css`, `src/ui/bigbutton.css`: `.big-btn--ghost` |
| 보조 글자 | `--ink-soft: #5b6476` | 설명·보조 정보. `src/styles/tokens.css`, `src/ui/hud.css`: `.hud__clock-label` |
| 밝은 카드 | `--paper: #fffdf8` | 모달·코치 말풍선. `src/styles/tokens.css`, `src/ui/modal.css`, `src/ui/spotlight.css` |
| 어두운 배경 | `--night: #121722`, 바깥 `#10141c` | 무대 배경 그라데이션·바깥 여백. `src/styles/tokens.css`, `src/ui/stage.css`: `.stage`, `.stage-host` |
| 주 색 주황 | `--brand: #ff8a1f`, `--brand-deep: #e56f00` | 강조·주 행동. 실제 주 버튼은 `#ffa043 → --brand-deep` 그라데이션. `src/styles/tokens.css`, `src/ui/bigbutton.css`: `.big-btn--primary` |
| 성공·직접 안내 | `--ok: #1f9d6b` | 정답 위치의 초록 테두리. `src/styles/tokens.css`, `src/ui/bigbutton.css`: `.big-btn--reveal` |
| 기본 경계 | `--line: rgba(29, 36, 51, 0.12)` | 구분선. `src/styles/tokens.css`, `src/ui/hud.css`: `.hud__clock-target` |
| 파랑 | `--bus-trunk: #1a4fd6` | 간선 버스·노선 배지. 걷기 목적지에도 같은 hex 직접 사용. `src/styles/tokens.css`, `src/scenes/busStop/busStop.css`, `src/scenes/walk/walkScene.css` |
| 버스 종류 | 지선 `#3a9d23`, 광역 `#d6262b`, 순환 `#f2b705`, 마을 `#5bb434` | `--bus-branch`, `--bus-express`, `--bus-circular`, `--bus-village`. `src/styles/tokens.css`, `src/scenes/busStop/busStop.css`: `.route-badge--*` |
| 전광판 주황 | `--led: #ffb020` | 버스 앞 번호·종점, 바탕 `#15171b`. `src/styles/tokens.css`, `src/scenes/busStop/busStop.css`: `.bus-stop__led` |
| 부드러운 경고 | 바탕 `#fff3c4`, 글자 `#8a5a00` | 공통 경고 변수는 없고 장면에 직접 선언. `src/scenes/home/home.css`: `.home-note.is-warn` |
| 다시 확인·성공 | 오류 바탕 `#ffe1e1` / 글자 `#a1161b`; 성공 바탕 `#dff7e8` / 글자 `#136b3a` | `src/scenes/home/home.css`: `.home-note.is-error`, `.home-note.is-success` |
| 고대비 모드 | `--ink-soft: #1d2433`, `--line: rgba(0,0,0,0.6)`, `filter: contrast(1.15)` | 무대 전체 필터. 다른 모든 색을 교체하는 별도 팔레트는 아님. `src/ui/stage.css`: `.stage--high-contrast` |

색만으로 뜻을 전달하지 않는 사례는 보행 신호등입니다. 위에는 서 있는 사람, 아래에는 걷는 사람이 있고 “기다려요/건너요” 글도 나옵니다.
완료한 할 일에는 색 외에 체크 표시가 있습니다. (`src/scenes/walk/SignalWidget.jsx`: `SignalWidget`, `Standing`, `Walking`; `src/ui/MissionTracker.jsx`: `MissionTracker`)

## 4. 글자

글꼴 순서는 `Pretendard → Apple SD Gothic Neo → Malgun Gothic → system-ui → sans-serif`입니다.
현재 별도 글꼴 다운로드 선언은 확인되지 않았습니다. Pretendard가 설치되지 않은 기기에서는 다음 글꼴로 보일 수 있습니다. (`src/styles/tokens.css`: `--font`, `src/styles/base.css`, `index.html`)

아래 em 값은 각 요소가 물려받는 글자 크기를 기준으로 합니다. 중첩되면 곱해집니다.
예를 들어 안내 카드의 할 일 1.15em 안에 또 1.3em을 선언하면 무대의 1.3em과 같지 않습니다. 실제 선언을 읽을 때 부모도 확인합니다. (`src/ui/brief.css`, `src/ui/cutscene.css`, `src/ui/bigbutton.css`의 중첩 규칙)

| 용도 | 크기 | 굵기·줄 간격 | 근거 |
| --- | --- | --- | --- |
| 시작 제목 | `3.4em` | 별도 굵기·줄 간격 선언 없음: h1 기본값 상속·브라우저 기본값 영향 | `src/styles/base.css`: `.title-screen__title` |
| 컷 제목·본문 | 제목 `2.6em`, 본문 `1.3em` | 제목 줄 간격 `1.25`, 본문 `1.6` | `src/ui/cutscene.css`: `.cut__title`, `.cut__body` |
| 학생 주 버튼 | `1.35em` | `800` | `src/ui/bigbutton.css`: `.big-btn`, `.big-btn--main` |
| 보조 버튼·HUD | 보조 `1.1em`, HUD 버튼 `1.05em` | `800` | `src/ui/bigbutton.css`, `src/ui/hud.css`: `.hud__btn` |
| 자막 | `1.35em` | `700`, `1.45` | `src/ui/subtitle.css`: `.subtitle__box` |
| 코치 말풍선 | `1.3em` | `700`, `1.5` | `src/ui/spotlight.css`: `.spotlight__bubble` |
| 안내 카드 | 목표 `1.3em`, 할 일 `1.15em`, 조작 방법 `1.1em` | 목표 `800/1.4`, 할 일·조작 방법 줄 간격 `1.45` | `src/ui/brief.css`: `.brief__lead`, `.brief__todo`, `.brief__how` |
| 지금 할 일 | 컨테이너 `1.05em`, 제목은 그 안의 `.9em`, 현재 항목 `1.08em` | 제목·현재 항목 `800`, 목록 줄 간격 `1.35` | `src/ui/mission.css` |
| 시각·숫자 | HUD 시계 `1.7em`, 신호 남은 초 `2.6em`, 알람 숫자 `2.6em` | 신호 숫자 `900`, 알람 숫자 줄 간격 `1.1` | `src/ui/hud.css`, `src/scenes/walk/walkScene.css`, `src/scenes/home/home.css` |
| 지도 글자 | 간판 `20px`, 정류장 방면 `16px`, 나 표시 `22px` | 각각 `900`, `700`, `900`; SVG 좌표계에서 축소·확대됨 | `src/scenes/walk/mapView.css`: `.map-view__sign`, `.map-view__stop-toward`, `.map-view__me-label` |

신호 남은 초와 알람 숫자에는 `tabular-nums`가 있습니다. HUD 시계에는 같은 선언이 없습니다.
버스 앞 전광판은 Consolas·D2Coding·monospace이고 종점 글자는 다시 기본 글꼴을 씁니다. (`src/scenes/walk/walkScene.css`: `.signal-widget__sec`; `src/scenes/home/home.css`: `.phone__col b`; `src/ui/hud.css`; `src/scenes/busStop/busStop.css`: `.bus-stop__led`, `.bus-stop__led-dest`)

## 5. 컴포넌트 규칙

### BigButton: 큰 버튼과 입력 보호

- 주 버튼은 글자 `1.35em`, 최소 높이 `4.8em`, 최소 너비 `9em`입니다. 보조 버튼은 글자 `1.1em`, 최소 높이·너비 `4.3em`입니다. 기준 1em=16px 환산에서 높이는 약 104px·76px입니다. (`src/ui/bigbutton.css`: `.big-btn--main`, `.big-btn--sub`)
- 버튼 자신의 글자 크기의 `1.5em`만큼 바깥으로 미끄러져도 허용합니다. 최종 손을 뗀 위치로 눌림을 판단합니다. 범위를 벗어나면 눌림 모양이 풀립니다. (`src/ui/BigButton.jsx`: `within`, `move`, `up`)
- 기본 연타 간격은 700ms입니다. 화면 전환 보호 `guardInput`은 기본 400ms이며, 호출한 뒤 공통 게이트를 사용하는 입력에 적용됩니다. 모든 일반 `button`에 자동 적용되는 장치는 아닙니다. (`src/ui/inputGuard.js`: `guardInput`, `createPressGate`; `src/ui/BigButton.jsx`: `fire`)
- 주 포인터와 마우스 왼쪽 버튼을 받습니다. 포인터 취소를 처리하고, 보조기기의 click과 Enter·Space도 받습니다. 길게 누른 키 반복은 무시합니다. (`src/ui/BigButton.jsx`: `down`, `cancel`, `click`, `key`)
- `disabled`와 접근성 이름을 전달합니다. 이름 누락 경고는 개발 모드에서만 납니다. 시작 버튼은 `pressOn="click"`으로 오디오 잠금을 풉니다. (`src/ui/BigButton.jsx`: `BigButton`; `src/App.jsx`: 시작 버튼의 `speech.unlock`)

### HUD·자막

HUD 학생 버튼은 “다시 듣기·힌트·내 카드”입니다. 쉬기 버튼은 오른쪽 구석입니다.
HUD 버튼은 최소 높이·너비 `4.75em`이지만 글자 크기 `1.05em`도 곱해집니다. 시계는 제한 없음일 때 흐리게 표시하고 진행 막대를 숨깁니다. (`src/ui/Hud.jsx`: `Hud`; `src/ui/hud.css`: `.hud__btn`, `.hud__clock--quiet`)

자막은 현재 묶음만 보이고 `aria-live="polite"`, `aria-atomic="true"`를 사용합니다. 상자는 최대 너비 76%, 최대 두 줄 표시입니다. (`src/ui/Subtitle.jsx`: `Subtitle`; `src/ui/subtitle.css`: `.subtitle__box`, `.subtitle__text`)
`useSpeech`가 쓰는 `splitSubtitle`은 문장 부호로 나누고 합계 44자 이내이면 문장을 묶습니다. 엄밀하게 ‘항상 한두 문장’으로 제한하지는 않습니다.
긴 한 문장은 44자를 넘어도 잘게 자르지 않습니다. 소리 없는 때도 글자 수·속도에 맞춰 넘기며, 마지막 묶음은 남깁니다. (`src/ui/speechCore.js`: `splitSubtitle`, `chunkMs`; `src/ui/useSpeech.jsx`: `play`, `showTimed`, `done`)

### 스포트라이트 코치

지금 볼 대상만 밝히고 나머지는 어둡게 합니다. 기본 어두움은 0.6, 대상 여유는 무대 글자 크기의 `.75em`입니다.
막이 있는 단계는 대상 밖 터치를 막고, 재안내는 2초 간격으로 제한합니다. 막이 없는 단계도 있습니다. (`src/ui/Spotlight.jsx`: `Spotlight`, `outside`)
말풍선은 자막 아래 13%를 고려해 위·아래 위치를 정합니다. 다른 위치 변화에는 ResizeObserver·화면 크기 변경·500ms 재측정을 사용합니다. (`src/ui/Spotlight.jsx`: `measure`, `SUBTITLE_SHARE`)
현재 앱은 보기만 하는 단계에 말풍선의 “다음” 버튼을 붙입니다. 신호등·표지판 자체를 눌러야 한다는 습관을 피하려는 구조입니다. (`src/App.jsx`: `Spotlight`의 `actionLabel`, `onAction`; `src/ui/Spotlight.jsx` 주석)

### 안내 카드·지금 할 일

안내 카드는 “오늘 연습 순서 → 지금부터 할 일 → 조작 방법 → 시작하기”로 구성합니다.
할 일 개수는 데이터에 따릅니다. 걷기처럼 한 가지인 장면도 있고, 연락하기처럼 세 가지인 장면도 있습니다. (`src/ui/BriefScene.jsx`: `BriefScene`; `src/data/briefing.js`: `briefBase`)
걷기 카드의 지도 미리보기는 조작할 수 없습니다. 미리보기가 있으면 조작 방법은 카드 글에 남기고 음성에서는 뺍니다. (`src/ui/BriefScene.jsx`: `BriefScene`; `src/ui/brief.css`: `.brief__map`)
현재 실행기는 첫 라운드에 장면별 안내 카드를 넣고, 이후 라운드는 라운드 전환 카드로 알립니다. (`src/App.jsx`: `enterScene`)

지금 할 일은 순서 목록입니다. 지난 일은 체크·옅은 표시, 현재 일은 번호·굵은 글자, 다음 일은 옅은 표시입니다.
목록은 터치를 받지 않습니다. 오리엔테이션의 안내 코치와 일반 연습의 할 일 목록은 실행기에서 나누어 표시합니다. (`src/ui/MissionTracker.jsx`: `MissionTracker`; `src/ui/mission.css`; `src/App.jsx`: `enterScene`, `MISSION_SCREENS`)

### 모달·컷 장면

모달은 `role="dialog"`, `aria-modal="true"`, 기본 너비 44%, 최대 높이 84%입니다. 넘치면 안에서 스크롤합니다.
열면 첫 버튼으로 초점을 옮깁니다. 바깥 터치로 닫히지 않고 닫기 버튼으로 닫습니다. 닫을 때 입력 보호 400ms를 둡니다. (`src/ui/Modal.jsx`: `Modal`; `src/ui/modal.css`)
초점을 모달 안에 가두기·닫은 뒤 원래 버튼으로 돌리기·Escape 처리는 이 컴포넌트에서 확인되지 않았습니다. 이는 빈틈입니다. (`src/ui/Modal.jsx`: `Modal`)

컷 장면은 왼쪽 그림·오른쪽 제목과 짧은 설명·다음 버튼입니다. 왼쪽 패널은 `left:7%; top:14%; width:46%; height:80%`, 오른쪽 글은 `left:57%; top:18%; width:36%`입니다.
진입은 `.35s` 페이드이고, 앱 움직임 줄이기 모드는 이를 0초로 바꿉니다. (`src/ui/CutScene.jsx`: `CutScene`; `src/ui/cutscene.css`; `src/ui/stage.css`: `.stage--reduce-motion`)

변경 중인 모습 꾸미기 화면은 왼쪽 미리보기·저장 버튼과 오른쪽 부품 선택을 씁니다. 색 버튼은 `4.4em` 정사각형, 얼굴 버튼은 `6.2em` 정사각형이며 선택 시 체크를 더합니다.
학생 화면은 아래 13%를 비우고, 교사 화면에서는 전체를 덮습니다. 최종 디자인 확정과는 구분합니다. (`src/ui/AvatarEditor.jsx`: `AvatarEditor`; `src/ui/avatarEditor.css`: `.avatar-edit`, `.avatar-edit--teacher`, `.avatar-edit__opt`)

## 6. 접근성 기준과 현재 적용 범위

| 항목 | 기준·현재 동작 | 제한·근거 |
| --- | --- | --- |
| 터치 크기 | 토큰은 최소 64px. 그림 검토안은 최소 56px·권장 64px, 간격 12px | `--touch-min` 사용처는 확인되지 않음. 개별 버튼·축소 기기를 따로 확인해야 함. `src/styles/tokens.css`, `docs/v3/reviews/task-art-style-answer.md`: 2-1 |
| 대비 | 검토안의 목표는 일반 글자 4.5:1, 중요한 글자 7:1, 비텍스트 3:1 | 현재 전체 화면이 통과했다는 측정은 없음. 주황/흰색은 아래 빈틈 참조. `docs/v3/reviews/task-art-style-answer.md`: 2-1; `src/ui/bigbutton.css` |
| 소리와 자막 | 안내 글은 자막으로 표시. 가 수준은 요청 시 음성, 나·다는 자동 음성 | 한국어 음성이 없거나 음량이 0이면 자막만 가능. `src/App.jsx`: `WithStudentSettings`; `src/ui/useSpeech.jsx`: `play`; `src/ui/speechCore.js`: `pickKoreanVoice` |
| 움직임 줄이기 | 학생별 `sensory.reduceMotion`을 무대에 적용. 하위 CSS 애니메이션·전환을 0초로 | JS·WebGL 움직임까지 자동으로 끄는 규칙은 아님. `src/App.jsx`: `Shell`; `src/ui/stage.css`: `.stage--reduce-motion` |
| OS 움직임 설정 | 할 일·오픈월드 일부 CSS는 `prefers-reduced-motion`을 직접 읽음 | 전역 자동 연동은 확인되지 않음. `src/ui/mission.css`, `src/scenes/openWorld/openWorld.css`, `src/ui/Stage.jsx` |
| 고대비 | 학생별 `highContrast`로 글자·경계 변수와 전체 대비 필터 변경 | 장면의 직접 지정 색·그림까지 충분한 대비를 보장하지 않음. `src/ui/stage.css`: `.stage--high-contrast` |
| 키보드·스위치 | BigButton은 Enter·Space와 click 지원, 카드 찍기에 누르기 대안 제공 | 지도 SVG·교사 길게 누르기·코치 초점은 보완 필요. `src/ui/BigButton.jsx`, `src/ui/CardTap.jsx`, `src/ui/PauseOverlay.jsx`, `src/ui/Spotlight.jsx` |
| 시간 여유 | 버스 장면 타이머는 보통·1.6배 느리게·제한 없음. 기본 정차 12초, 정류장 사이 13초 | 직무 제한 시간은 별도이며 같은 설정을 받지 않음. `src/engine/sceneTimer.js`: `durationFor`; `src/scenes/work/WorkplaceScenes.jsx`: `WorkScene` |
| 쉬기·다시 시작 | 공통 타이머는 쉬기·숨은 탭에서 멈추고 재개 시 최소 4초 여유 | 모든 장면이 같은 훅을 쓰는 것은 아님. `src/ui/useSceneTimer.js`: `useSceneTimer`; `src/engine/sceneTimer.js`: `resumeTimer`; `src/scenes/work/WorkplaceScenes.jsx`: 자체 interval |
| 확대·화면 회전 | 현재 핀치·다중 터치 확대를 막고, 세로면 가로 안내를 덮어 표시 | 저시력 확대·기기 고정 방향 사용에는 제약. `index.html`: viewport; `src/ui/Stage.jsx`: 제스처 차단; `src/ui/stage.css`: 세로 안내 |

지원 수준은 학생별로 저장합니다. 아래는 공통 설정값입니다. 장면별 실제 선택지 수가 늘 이 숫자와 같다는 뜻은 아닙니다. (`src/engine/records.js`: `normalizeStudent`; `src/data/supportLevels.js`: `supportLevels`)

| 항목 | 가: 독립 수행 | 나: 부분 지원 | 다: 집중 지원 | 근거 |
| --- | --- | --- | --- | --- |
| 자동 음성 | 요청할 때 | 자동 | 자동, 기본 속도 0.85 | `src/data/supportLevels.js`, `src/App.jsx`: `WithStudentSettings` |
| 강조·되묻기 | 둘 다 끔 | 둘 다 켬 | 둘 다 켬, 카드 비교도 켬 | `src/data/supportLevels.js`: `emphasize`, `askAgain`, `compareCard` |
| 오류 후 정답 표시 기준값 | 없음 | 2회 | 1회 | `src/data/supportLevels.js`: `revealAfterErrors` |
| 선택지 상한 선언 | 6 | 4 | 2 | `src/data/supportLevels.js`: `maxChoices` |
| 걷기 안내 | 목적지, 벗어난 뒤 안내 | 랜드마크, 바로 안내 | 발자국, 바로 안내, 누르며 걷기 기본 | `src/data/supportLevels.js`: `walk`; `src/scenes/walk/WalkScene.jsx`: `mode`, `guide` |
| 교통카드 | 끌기·누르기 제공 | 누르기 크게 | 누르기 크게 | `src/data/supportLevels.js`: `tapMode`; `src/ui/CardTap.jsx`: `CardTap` |

다 수준 음성 속도는 교사 설정이 기본 1일 때 0.85를 씁니다. 교사가 다른 속도를 정하면 그 값을 씁니다. (`src/App.jsx`: `WithStudentSettings`)
오픈월드 면접 방식 선언은 가=구두, 나=작업표본, 다=건너뛰기입니다. 현재 다 수준 하루 결과는 취업 제안 없이 취업센터 훈련 쪽으로 제한합니다. (`src/engine/interview.js`: `interviewMode`; `src/App.jsx`: `finishOwDay`; `src/engine/openWorld.js`: `applyDayResult`의 `centerOnly`)

## 7. 학생에게 보이는 글 쓰기 규칙

좋은 문장은 무엇을 보고 손으로 무엇을 할지 알려 줍니다. 아래 인용은 실제 코드 문구입니다.
‘나쁜 예’는 새로 지어낸 학생 문구가 아니라, 다른 상황·지원 수준에 그대로 쓰면 맞지 않는 실제 문구 또는 코드 주석의 피해야 할 표현입니다.

| 상황 | 좋은 예 | 나쁜 예·주의할 재사용 | 근거 |
| --- | --- | --- | --- |
| 다 수준 걷기 | “길 위의 하얀 점을 누르면 그쪽으로 걸어가요.” | “지도 위의 내 얼굴을 손가락으로 끌어서 길을 따라 걸어요.”를 누르기 모드에 쓰면 조작이 다름 | `src/data/briefing.js`: `HOW.walk`의 실제 두 분기 |
| 나를 가리키기 | “여기가 나예요.” | “동그라미”는 정류장 표시와 헷갈릴 수 있어 피함. 현재 학생 대사가 아니라 수정 이유를 적은 주석임 | `src/data/orientationCoach.js`: `walk-0`; `src/data/briefing.js`: `HOW.walk` 앞 주석 |
| 짧게 고르도록 묻기 | 다 수준 “내 버스일까요? 눌러 봐요.” | 공통 문구 “버스가 섰어요. 내 버스일까요? 골라서 눌러 봐요.”를 짧은 말이 필요한 학생에게 그대로 쓰지 않기 | `src/data/orientationCoach.js`: `stop-4`, `stop-5` |
| 답을 바로 주지 않기 | “버스 앞 숫자를 봐요. 몇 번이에요?” | “200번이에요. 타요를 눌러요.”를 첫 도움으로 쓰면 정답을 바로 줌. 현재는 마지막 도움 문구 | `src/data/orientationCoach.js`: `stop-5.ladder` |
| 다시 시도하기 | “한 번 더 연습해요” | 학생 결과를 평가용 오류 코드 그대로 말하지 않기. 오류 코드는 교사 기록·채점용 | `src/scenes/openWorld/OwInterview.jsx`: `OralRun`; `src/engine/scoring.js`: `scoreRun`; `src/teacher/RecentRecords.jsx`: `RecentRecords` |

도움 사다리의 실제 예는 다음과 같습니다. 오리엔테이션의 200번 버스 문구이며, 모든 연습 장면의 공통 대본은 아닙니다. (`src/data/orientationCoach.js`: `stop-5`)

1. 먼저 선택: “버스가 섰어요. 내 버스일까요? 골라서 눌러 봐요.”
2. 볼 곳: “버스 앞 숫자를 봐요. 몇 번이에요?”
3. 구체적으로 비교: “내 버스는 200번이에요. 이 버스도 200번이에요?”
4. 마지막 정답: “200번이에요. 타요를 눌러요.”

앞 도움 단계의 대기는 각각 8초로 선언되어 있고, 잘못 고르는 사건도 도움을 올릴 수 있습니다.
실행기는 쉬기·카드·교사 화면 중에는 도움 대기 진행을 멈춥니다. (`src/data/orientationCoach.js`: `stop-4`, `stop-5`의 `after`, `escalateOn`; `src/engine/coach.js`: `ladderDelay`, `coachEvent`; `src/App.jsx`: 도움 사다리 effect)

## 8. 그림 방침과 진행 중인 변화

기준 방침은 v2 일러스트를 재사용하고, 없는 그림은 같은 톤의 SVG로 만드는 것입니다.
사람 손이 필요한 그림은 목록에 남기고 임시 그림으로 진행한다는 계획입니다. (`docs/v3/GOAL.md`: 그림(아트) 방침)
판단 순간은 1인칭, 전환·결과는 캐릭터 컷, 지도는 위에서 내려다보는 넓은 도식 지도라는 구분이 기획 기준입니다.
지도를 보고 직접 길을 따라가는 경험을 목표로 하므로, 단순 갈림길 선택 약도로 바꾸는 뜻은 아닙니다. (`docs/v3/v3_기획서_초안.md`: 9·10장)

| 구분 | 현재 확인·방침 | 근거 |
| --- | --- | --- |
| 장면 배경 | 출근 준비·정류장·버스 안 배경은 `/images/scenes/...` 경로를 사용 | `src/data/briefing.js`: `BG`, `briefBase` |
| 기본 걷기 지도 | SVG로 도로·인도·횡단보도·건물·정류장·나를 표시. 배치는 지도 데이터에서 가져옴 | `src/scenes/walk/MapView.jsx`: `MapView`; `src/data/world/maps/haessalDong.js` |
| 스타일 검토안 | 단순한 플랫을 기본으로 전광판·신호등·단말기·벨에 현실 단서를 보완하는 추천안 | `docs/v3/reviews/task-art-style-answer.md`: 3장. 확정·전체 적용으로 읽지 않기 |
| 직접 꾸미는 캐릭터 | 진행 중. 피부·머리·옷·안경 선택값과 SVG 생성, 홈·교사 화면 편집 연결이 들어오는 중. 최종 그림 톤·전환 완료는 아직 정해지지 않음 | `src/engine/avatar.js`: `AVATAR_PARTS`, `normalizeAvatar`; `src/ui/avatarArt.js`: `avatarSvg`, `avatarUrl`; `src/scenes/home/PracticeHome.jsx`: `PracticeHome`; `src/teacher/Settings.jsx`: `Settings` |
| 3D 걷기 지도 시험 | 진행 중. `walk3d` URL 인자로 3D 표시를 고르는 코드가 있음. 기본 지도 교체·정식 채택은 아직 정해지지 않음 | `src/scenes/walk/WalkScene.jsx`: `WALK_3D`, `WalkScene`; `src/scenes/walk/MapView3D.jsx`: `MapView3D` |

캐릭터를 모두 기존 5명 PNG로 표시한다고 설명하면 현재 변경과 어긋납니다.
반대로 3D 지도나 커스텀 캐릭터를 최종 확정된 디자인으로 적어도 안 됩니다. 확인 시점에 저장·표시 방식이 바뀌는 중입니다. (`src/engine/records.js`: `normalizeStudent`; `src/ui/BriefScene.jsx`: `BriefScene`; `src/scenes/walk/WalkScene.jsx`: `WALK_3D`)

## 9. 빈틈(해야 할 일)

아래 수치는 CSS 선언을 기준으로 계산한 값입니다. 실제 터치 판정·줄바꿈·대비는 사용 기기에서 다시 확인해야 합니다.
대비 수치는 일반 sRGB 상대 밝기 계산이며, 실제 배경 그림·고대비 필터가 합성된 화면 전체 측정값은 아닙니다.

| 우선순위 | 어긋난 곳·해야 할 일 | 파일:줄·근거 |
| --- | --- | --- |
| 높음 | 알람 ▲▼는 기준 환산 약 41.6×35.2px로 56px·64px 기준보다 작음. 연락 선택 `.chip`도 최소 높이 2.75em≈44px. 터치 영역과 간격 키우기 | `src/scenes/home/home.css:31` `.phone__step`, `src/scenes/home/home.css:98` `.chip`; 기준 `src/styles/tokens.css`: `--touch-min` |
| 높음 | 직무 물건 `.wp-chip` 최소 높이 3.2em≈51.2px, 상자 안은 2.6em≈41.6px. 취소·옮기기도 충분히 크게 만들기 | `src/scenes/work/work.css:30`, `src/scenes/work/work.css:32` |
| 높음 | 흰 글자/주황 `#ff8a1f` 대비 약 2.36:1. 주 버튼 위쪽 `#ffa043`도 약 2.03:1. 검토안 대비 목표에 못 미치는 부분이 있음. 글자·바탕 조합 수정 | `src/ui/spotlight.css:32` `.spotlight__action`; `src/ui/bigbutton.css:19` `.big-btn--primary`; 기준 `docs/v3/reviews/task-art-style-answer.md`: 2-1 |
| 높음 | 지도 SVG의 누를 지점은 `role="button"`·click만 있고 tabIndex·키 입력 처리가 없음. 키보드·스위치로 같은 이동이 되게 보완 | `src/scenes/walk/MapView.jsx:258`, `MapView`; `src/scenes/walk/WalkScene.jsx`: `onPointerDown`, `onPointerMove` |
| 높음 | 코치의 focusin 규칙은 대상·쉬기·교사 화면 외 초점을 대상으로 돌림. 말풍선 ‘다음’을 예외로 허용하지 않아 대상이 포커스 가능할 때 진행이 막힐 수 있음. 해당 버튼 허용·비포커스 대상도 처리 | `src/ui/Spotlight.jsx:50`, `onFocus`; `src/ui/Spotlight.jsx`: `spotlight__action` |
| 높음 | 교사 설정 길게 누르기는 포인터 이벤트만 있음. 키보드·스위치용 진입 대안을 PIN 보호와 함께 제공 | `src/ui/PauseOverlay.jsx:60`, `HoldButton` |
| 높음 | ‘제한 없음’이 직무에는 적용되지 않음. 가 45~50초·나 60초 제한이 남음. timing을 반영하거나 적용 범위를 설정에 명확히 설명 | `src/scenes/work/WorkplaceScenes.jsx:161`, `WorkScene`; `src/engine/workTasks.js:9` 이후 회사별 설정, `createWorkTask` |
| 높음 | 확대가 막혀 있음. 저시력 학생이 확대해도 읽고 조작할 수 있는 방법 마련 | `index.html:5` viewport; `src/ui/Stage.jsx:18` 이후 `gesturestart`·`touchmove` 차단 |
| 보통 | 모달은 첫 버튼 초점만 옮김. 초점 가두기·닫은 뒤 복귀·Escape를 보완. 교사 게이트·쉬기 화면도 함께 점검 | `src/ui/Modal.jsx:12` effect; `src/teacher/TeacherGate.jsx`: `TeacherGate`; `src/ui/PauseOverlay.jsx`: `PauseOverlay` |
| 보통 | 44자보다 긴 한 문장을 나누지 않고 자막은 두 줄 이후 숨김. 긴 회사·정류장 이름과 안내에서 글이 잘릴 위험. 의미 단위 분할·넘김 방식 보강 | `src/ui/speechCore.js:7` `splitSubtitle`; `src/ui/subtitle.css:30` line-clamp; `src/data/briefing.js`: 동적 이름을 넣는 `briefBase` |
| 보통 | reduceMotion은 전역 CSS만 처리하고 OS 설정은 일부 화면만 반영. 신호 깜빡임·버스 흔들림·JS 이동·3D를 기기에서 함께 점검하고 OS 설정 연동 | `src/ui/stage.css:32`; `src/scenes/walk/mapView.css:16`; `src/scenes/busRide/busRide.css:5`; `src/scenes/walk/WalkScene.jsx`: 이동 처리; `src/scenes/walk/MapView3D.jsx`: `MapView3D` |
| 보통 | 고대비 모드는 두 변수와 필터만 바꿈. 장면의 직접 지정 색·그림까지 읽히는지 확인하고 필요한 색을 개별 교체 | `src/ui/stage.css:39`; `src/scenes/busStop/busStop.css`: 전광판·배지; `src/scenes/home/home.css`: 직접 지정 색 |
| 보통 | 무대 자신에 둔 `1.25cqw`가 의도한 무대 너비 기준으로 계산되는지 확인. 이 무대 안의 container 선언이 자기 글자 크기의 기준이 된다고 가정하면 안 됨. 창이 아주 넓거나 작은 기기에서 글자·버튼 실측 필요 | `src/ui/stage.css:21` `container-type`, `src/ui/stage.css:22` `font-size`; `src/ui/Stage.jsx`: 바깥 구조. 현재 computed 값 미측정 |
| 보통 | 연습 홈·결과는 자막 13% 대신 아래 4.5em 여백. 긴 내용에서 겹침·잘림 여부 확인하고 예약 영역을 일관되게 적용 | `src/scenes/home/practiceHome.css:1`; `src/scenes/result/result.css:1`; `src/ui/subtitle.css:7` |
| 낮음 | 효과음 음량은 저장·설정 UI가 있지만 현재 음성 재생과 별도 효과음 적용 연결은 확인되지 않음. 실제 기능·설명을 맞추기 | `src/teacher/Settings.jsx`: 효과음 range; `src/engine/records.js`: `DEFAULT_SENSORY`; `src/ui/useSpeech.jsx`: `vol` 계산 |
| 낮음 | 글꼴·숫자·아이콘 규칙을 정리하기. Pretendard는 로드가 보장되지 않고, 고정폭 숫자도 일부만 적용 | `src/styles/tokens.css`: `--font`; `src/ui/hud.css`: `.hud__clock-time`; `src/scenes/home/home.css`: `.phone__col b`; `docs/v3/reviews/task-art-style-answer.md`: 공통 원칙 |
| 낮음 | 변경 중인 모습 꾸미기의 색 선택에는 눈에 보이는 색 이름이 없고 title·접근성 이름만 있음. 색 이름과 키보드 라디오 탐색을 함께 점검 | `src/ui/AvatarEditor.jsx:39` 이후 `role="radio"`, `title`, `!color` 조건; `src/ui/avatarEditor.css:34` |

### 가장 중요한 빈틈 5줄

1. [높음] 알람·연락·직무의 작은 터치 영역을 키워야 합니다. (`src/scenes/home/home.css:31`, `src/scenes/work/work.css:30`)
2. [높음] 주황 바탕의 흰 글자는 대비를 높여야 합니다. (`src/ui/bigbutton.css:19`, `src/ui/spotlight.css:32`)
3. [높음] 지도·코치 ‘다음’·교사 길게 누르기에 키보드·스위치 경로가 필요합니다. (`src/scenes/walk/MapView.jsx`: `MapView`; `src/ui/Spotlight.jsx`: `onFocus`; `src/ui/PauseOverlay.jsx`: `HoldButton`)
4. [높음] ‘제한 없음’의 직무 적용과 저시력 확대 방법을 보완해야 합니다. (`src/scenes/work/WorkplaceScenes.jsx`: `WorkScene`; `index.html:5`; `src/ui/Stage.jsx`: `Stage`)
5. [보통] 긴 자막 잘림과 움직임·고대비 설정의 실제 적용 범위를 확인해야 합니다. (`src/ui/speechCore.js`: `splitSubtitle`; `src/ui/subtitle.css:30`; `src/ui/stage.css:32`)
