# 디자인 시스템·접근성·화면 규칙

확인일: 2026-12-11. 현재 소스의 값과 기획 원칙을 구분해 적었습니다.
`a551e20`의 변경과 현재 소스를 대조했습니다. 캐릭터 꾸미기는 연결되어 있고 3D 지도는 선택 시험 기능입니다.
실제 기기에서 크기·줄바꿈·보조기기 동작을 측정한 문서는 아닙니다.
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
| 기준 글자 | 바깥 `.stage-host`를 크기 컨테이너로 두고 `calc(min(100cqw, 100cqh * 16 / 9) / 80)`. 1em=무대 너비/80, 1280×720에서 16px. 옛 브라우저는 vw·vh 근사값 | `src/ui/stage.css`: `.stage-host`, `.stage`; `src/ui/Stage.jsx`: `Stage` |
| 상단 HUD | 위·왼쪽·오른쪽 `1.25em`, 가로 간격 `1.25em`; 고정 높이 한 줄을 선언한 구조는 아님 | `src/ui/hud.css`: `.hud` |
| 하단 자막 | 무대 아래 `height: 13%`, `bottom: 0`, 터치 통과 | `src/ui/subtitle.css`: `.subtitle`; `src/ui/Subtitle.jsx`: `Subtitle` |
| 컷·학생 선택 | `inset: 0 0 13% 0`으로 자막 자리 비움 | `src/ui/cutscene.css`: `.cut`; `src/scenes/studentSelect.css`: `.student-select` |
| 걷기 | 위 `6.4em`, 아래 `13%` 여백; 지도와 `15.5em` 옆 패널 | `src/scenes/walk/walkScene.css`: `.walk-scene` |
| 집·직장 | 집은 위 여백 `6.6em`(배너가 있으면 `10em`), 직장은 위 `10em`. 집은 `bottom:13%`·안쪽 스크롤, 직장은 아래 padding `13%` | `src/scenes/home/home.css`: `.home-scene`, `.home-scene:has(> .home-banner)`; `src/scenes/work/work.css`: `.wp-scene` |
| 버스 행동 버튼 | 아래에서 `14%` 위에 배치 | `src/scenes/busStop/busStop.css`: `.bus-stop__actions`; `src/scenes/busRide/busRide.css`: `.bus-ride__controls` |
| 세로 화면 | 가로로 돌리라는 전체 안내 표시 | `src/ui/stage.css`: `@media (orientation: portrait)`; `src/ui/Stage.jsx`: `Stage` |

자막 자리는 비어 있어도 유지됩니다. 모든 장면이 자동으로 13%를 피하는 공통 레이아웃은 아닙니다.
최신 스타일은 연습 홈·결과도 `bottom:13%`·아래 padding `1em`·안쪽 스크롤로 바꿉니다. 글자 확대·긴 내용에서 실제 겹침·잘림은 기기 확인이 필요합니다. (`src/scenes/home/practiceHome.css`: `.practice-home`; `src/scenes/result/result.css`: `.result`)

겹침 순서는 지도 위 할 일 30, 카드 찍기 40, 스포트라이트 50, 모달 55, 쉬기 60, 설정 62, 자막 65, HUD 쉬기 버튼 70입니다.
HUD 전체에는 별도 쌓임 맥락을 만들지 않습니다. 자막은 화면 위에 보여도 터치를 막지 않습니다.
근거: `src/ui/mission.css`, `cardTap.css`, `spotlight.css`, `modal.css`, `pause.css`, `subtitle.css`, `hud.css`의 해당 선택자, `src/teacher/settings.css`: `.settings`.

### 4:3 화면·세로 고정 거치대

기준(규칙): 4:3 태블릿·멀티태스킹 창에서도 글자·터치·자막을 실측합니다. 휠체어·책상의 세로 고정 거치대에서도 학습을 시작할 대안이 필요합니다. 화면비와 회전 지원은 최종 앱 포장의 심사 조건도 확인합니다.

현재 상태: 4:3 화면에도 16:9 무대가 들어가 위아래 여백이 생깁니다. em 버튼은 무대와 함께 작아지며 물리 크기는 보장하지 않습니다. 세로 화면은 회전 안내가 전체를 덮고, 세로 사용 대안은 없습니다. (`src/ui/stage.css`: `.stage`, `.stage-host__rotate`; `src/ui/Stage.jsx`: `Stage`)

## 3. 색 토큰

아래는 실제 값입니다. 스타일 제안서의 팔레트와 현재 팔레트는 다릅니다.
제안서를 읽고 현재 구현에 그 색이 쓰인다고 가정하지 않습니다. (`src/styles/tokens.css`, `docs/v3/reviews/task-art-style-answer.md`: 시안 ①·공통 원칙)

| 역할 | 실제 변수·값 | 쓰임새·근거 |
| --- | --- | --- |
| 기본 글자 | `--ink: #1d2433` | 기본 글자·흰 버튼. `src/styles/tokens.css`, `src/ui/bigbutton.css`: `.big-btn--ghost` |
| 보조 글자 | `--ink-soft: #5b6476` | 설명·보조 정보. `src/styles/tokens.css`, `src/ui/hud.css`: `.hud__clock-label` |
| 밝은 카드 | `--paper: #fffdf8` | 모달·코치 말풍선. `src/styles/tokens.css`, `src/ui/modal.css`, `src/ui/spotlight.css` |
| 어두운 배경 | `--night: #121722`, 바깥 `#10141c` | 무대 배경 그라데이션·바깥 여백. `src/styles/tokens.css`, `src/ui/stage.css`: `.stage`, `.stage-host` |
| 주 색 주황 | 강조 `--brand: #ff8a1f`, `--brand-deep: #e56f00`; 버튼 `--brand-btn: #bf5400`, `--brand-btn-deep: #a94400` | 주 버튼은 버튼 전용 두 색의 그라데이션, 코치 다음은 `--brand-btn`. `src/styles/tokens.css`, `src/ui/bigbutton.css`: `.big-btn--primary`; `src/ui/spotlight.css`: `.spotlight__action` |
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

아래 표는 글자 크기 ‘보통’의 기준값입니다. 최신 코드의 보통·크게·아주 크게는 `--text-scale` 1·1.2·1.4를 지정하고 자막·안내·버튼 글자 등 선택된 요소에 곱합니다. 무대 기준 em은 너비/80을 유지하며, 교사 설정·게이트·편집은 배율 1입니다. 모든 글자·그림을 통째로 확대하는 기능은 아닙니다. (`src/ui/stage.css`: `.stage--text-large`, `.stage--text-xlarge`, `.settings, .gate, .editor`; `src/teacher/Settings.jsx`: `Settings`; `src/ui/bigbutton.css`: `.big-btn__label`)

em 값은 각 요소가 물려받는 글자 크기를 기준으로 합니다. 중첩되면 곱해집니다.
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
HUD 버튼은 최소 높이 `4.75em`에 글자 크기 `1.05em`도 곱해집니다. 최신 스타일은 최소 너비를 0으로 재정의하고 글자 span에 배율을 적용합니다. 시계는 제한 없음일 때 흐리게 표시하고 진행 막대를 숨깁니다. (`src/ui/Hud.jsx`: `Hud`; `src/ui/hud.css`: `.hud__btn`, `.hud__btn span`, `.hud__clock--quiet`)

자막은 현재 묶음만 보이고 `aria-live="polite"`, `aria-atomic="true"`를 사용합니다. 보통 설정은 상자 최대 너비 76%·두 줄, 크게·아주 크게는 너비 94%, 아주 크게는 세 줄로 늘립니다. (`src/ui/Subtitle.jsx`: `Subtitle`; `src/ui/subtitle.css`: `.subtitle__box`, `.subtitle__text`, `.stage--text-xlarge .subtitle__text`)
`useSpeech`가 쓰는 `splitSubtitle`은 문장 부호로 나누고 합계 44자 이내이면 문장을 묶습니다. 엄밀하게 ‘항상 한두 문장’으로 제한하지는 않습니다.
긴 한 문장은 쉼표·접속어·띄어쓰기 경계로 재분할합니다. 띄어쓰기 없는 긴 낱말은 그대로 남을 수 있습니다. CSS는 `word-break: keep-all`, 예외적으로 `overflow-wrap: anywhere`를 쓰며 줄 수를 넘으면 숨깁니다. 소리 없는 때도 글자 수·속도에 맞춰 넘기고 마지막 묶음은 남깁니다. (`src/ui/speechCore.js`: `splitLong`, `splitSubtitle`, `chunkMs`; `src/ui/useSpeech.jsx`: `play`, `showTimed`, `done`; `src/ui/subtitle.css`: `.subtitle__text`)

### 스포트라이트 코치

지금 볼 대상만 밝히고 나머지는 어둡게 합니다. 기본 어두움은 0.6, 대상 여유는 무대 글자 크기의 `.75em`입니다.
막이 있는 단계는 대상 밖 터치를 막고, 재안내는 2초 간격으로 제한합니다. 막이 없는 단계도 있습니다. (`src/ui/Spotlight.jsx`: `Spotlight`, `outside`)
말풍선은 자막 아래 13%를 고려해 위·아래 위치를 정합니다. 다른 위치 변화에는 ResizeObserver·화면 크기 변경·500ms 재측정을 사용합니다. (`src/ui/Spotlight.jsx`: `measure`, `SUBTITLE_SHARE`)
현재 앱은 보기만 하는 단계에 말풍선의 “다음” 버튼을 붙입니다. 신호등·표지판 자체를 눌러야 한다는 습관을 피하려는 구조입니다. (`src/App.jsx`: `Spotlight`의 `actionLabel`, `onAction`; `src/ui/Spotlight.jsx` 주석)
초점은 대상·말풍선 다음·쉬기·열린 교사/모달 화면을 허용합니다. 대상이 초점을 못 받으면 안쪽 조작 요소와 말풍선 버튼 순으로 시도하고, 둘 다 없으면 초점을 빼앗지 않습니다. (`src/ui/Spotlight.jsx`: `onFocus`, `tryFocus`)

### 안내 카드·지금 할 일

안내 카드는 “오늘 연습 순서 → 지금부터 할 일 → 조작 방법 → 시작하기”로 구성합니다.
할 일 개수는 데이터에 따릅니다. 걷기처럼 한 가지인 장면도 있고, 연락하기처럼 세 가지인 장면도 있습니다. (`src/ui/BriefScene.jsx`: `BriefScene`; `src/data/briefing.js`: `briefBase`)
걷기 카드의 지도 미리보기는 조작할 수 없습니다. 미리보기가 있으면 조작 방법은 카드 글에 남기고 음성에서는 뺍니다. (`src/ui/BriefScene.jsx`: `BriefScene`; `src/ui/brief.css`: `.brief__map`)
현재 실행기는 첫 라운드에 장면별 안내 카드를 넣고, 이후 라운드는 라운드 전환 카드로 알립니다. (`src/App.jsx`: `enterScene`)

지금 할 일은 순서 목록입니다. 지난 일은 체크·옅은 표시, 현재 일은 번호·굵은 글자, 다음 일은 옅은 표시입니다.
목록은 터치를 받지 않습니다. 오리엔테이션의 안내 코치와 일반 연습의 할 일 목록은 실행기에서 나누어 표시합니다. (`src/ui/MissionTracker.jsx`: `MissionTracker`; `src/ui/mission.css`; `src/App.jsx`: `enterScene`, `MISSION_SCREENS`)

### 모달·컷 장면

모달은 `role="dialog"`, `aria-modal="true"`, 기본 너비 44%입니다. 최신 스타일은 아래 13%를 비우고 카드 최대 높이를 그 영역의 96%로 재정의합니다. 넘치면 안에서 스크롤합니다.
열면 첫 버튼(없으면 카드)으로 초점을 옮기고 Tab·Shift+Tab을 안에서 순환시킵니다. 닫은 뒤 원래 요소가 남아 있으면 초점을 돌려줍니다. 바깥 터치로 닫히지 않으며 `onClose`가 있을 때만 닫기 버튼·Escape로 닫고 입력 보호 400ms를 둡니다. 별도 구현인 교사 게이트·설정·삭제·쉬기 화면에 자동 적용되는 것은 아닙니다. (`src/ui/Modal.jsx`: `Modal`, `onKeyDown`; `src/teacher/TeacherGate.jsx`: `TeacherGate`; `src/teacher/Settings.jsx`: `Settings`, `DeletePanel`; `src/ui/PauseOverlay.jsx`: `PauseOverlay`)

컷 장면은 왼쪽 그림·오른쪽 제목과 짧은 설명·다음 버튼입니다. 왼쪽 패널은 `left:7%; top:14%; width:46%; height:80%`, 오른쪽 글은 `left:57%; top:18%; width:36%`입니다. 글 영역은 아래 1%까지 스크롤하며, 글자 크게·아주 크게일 때 위를 6%로 당깁니다.
진입은 `.35s` 페이드이고, 앱 움직임 줄이기 모드는 이를 0초로 바꿉니다. (`src/ui/CutScene.jsx`: `CutScene`; `src/ui/cutscene.css`; `src/ui/stage.css`: `.stage--reduce-motion`)

모습 꾸미기 화면은 왼쪽 미리보기·저장 버튼과 오른쪽 부품 선택을 씁니다. 색 버튼은 `4.4em` 정사각형, 얼굴 버튼은 `6.2em` 정사각형이며 선택 시 체크를 더합니다.
학생 화면은 아래 13%를 비우고, 교사 화면에서는 전체를 덮습니다. 최종 디자인 확정과는 구분합니다. (`src/ui/AvatarEditor.jsx`: `AvatarEditor`; `src/ui/avatarEditor.css`: `.avatar-edit`, `.avatar-edit--teacher`, `.avatar-edit__opt`)

## 6. 접근성 기준과 현재 적용 범위

| 항목 | 기준(규칙) | 현재 상태·근거 |
| --- | --- | --- |
| 터치 크기 | 최소 56px·권장 64px, 간격 12px. 토큰 `--touch-min`은 64px | 알람 ▲▼·연락 칩·직무 물건을 3.5em 이상으로 보강(기준 16px에서 56px). 토큰의 일괄 적용은 아니며 기기 실측 필요. `src/scenes/home/home.css`: `.phone__step`, `.chip`; `src/scenes/work/work.css`: `.wp-chip`; `src/styles/tokens.css` |
| 대비 | 일반 글자 4.5:1, 중요한 글자 7:1, 비텍스트 3:1을 목표로 함 | 흰 글자/주 버튼 `#bf5400` 약 4.684:1, `#a94400` 약 5.976:1. 코치 다음도 앞 색 사용. 전체 화면·그림 합성 측정은 아님. `src/styles/tokens.css`: `--brand-btn`, `--brand-btn-deep`; `src/ui/bigbutton.css`: `.big-btn--primary`; `src/ui/spotlight.css`: `.spotlight__action` |
| 소리와 자막 | 음성 없이도 지시를 읽고 수행 가능하게 함 | 가는 요청 시, 나·다는 자동 음성. 한국어 음성 없음·음량 0이면 자막 진행. `src/App.jsx`: `WithStudentSettings`; `src/ui/useSpeech.jsx`: `play` |
| 움직임 줄이기 | 학생·OS 어느 쪽 설정이든 감각 자극을 줄임 | 양쪽 조건으로 무대 하위 CSS 애니메이션·전환을 0초, 지도 신호 깜빡임·버스 흔들림도 끔. JS 걷기·3D는 미적용. `src/ui/stage.css`: `.stage--reduce-motion`, `@media (prefers-reduced-motion: reduce)`; `src/scenes/walk/mapView.css`: `.map-view__flash`; `src/scenes/busRide/busRide.css`: `.bus-ride__view.is-moving img` |
| 고대비 | 글자·경계·그림의 의미가 읽히게 함 | `highContrast`는 두 변수와 필터를 바꿈. 직접 지정 색·그림의 대비는 별도 확인 필요. `src/ui/stage.css`: `.stage--high-contrast` |
| 키보드·스위치 | 핵심 행동을 키보드·스위치로 수행하고 초점 위치를 알 수 있게 함 | BigButton·카드 찍기·SVG 지도 누를 점·코치 다음 지원. 교사 진입은 Enter·Space 1.5초 유지. 단순 click 스위치·전체 탐색은 실기기 확인 필요. `src/ui/BigButton.jsx`: `key`, `click`; `src/ui/CardTap.jsx`: `CardTap`; `src/scenes/walk/MapView.jsx`: `TapNode`; `src/ui/Spotlight.jsx`: `onFocus`; `src/ui/PauseOverlay.jsx`: `HoldButton` |
| 시간 여유 | 과제의 시간 압박을 학생 설정으로 줄임 | 버스와 직무는 느리게 1.6배·제한 없음 반영, 직무 제한 없음은 막대·시간 종료 없음. 면접 기다림·도움 대기는 별도. `src/engine/sceneTimer.js`: `durationFor`; `src/engine/workTasks.js`: `timeLimitFor`; `src/scenes/work/WorkplaceScenes.jsx`: `WorkScene` |
| 쉬기·다시 시작 | 쉬는 동안 과제를 진행하지 않고 돌아올 여유를 줌 | 공통 타이머는 쉬기·숨은 탭 정지, 재개 최소 4초. 직무는 자체 interval이며 `paused`만 확인하므로 숨은 탭·재개 여유 규칙은 같지 않음. `src/ui/useSceneTimer.js`: `useSceneTimer`; `src/engine/sceneTimer.js`: `resumeTimer`; `src/scenes/work/WorkplaceScenes.jsx`: `WorkScene` |
| 확대·화면 회전 | 실수 방지와 저시력·거치대 사용을 함께 고려 | 핀치 차단·세로 회전 안내 유지. 최신 소스에 학생별 글자 크기 값·선택 UI·1/1.2/1.4 CSS 배율 연결이 추가됨. 확대 범위·레이아웃의 기기 검증은 별도. `index.html`: viewport; `src/ui/Stage.jsx`: `Stage`; `src/ui/stage.css`: `--text-scale`; `src/teacher/Settings.jsx`: `Settings`; `docs/v3/GOAL.md`: ‘선생님 확인 필요’의 M12 항목 |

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

### 초점 표시·스위치 탐색 순서

기준(규칙): 현재 초점에 배경과 구별되는 테두리를 유지합니다. 순차 탐색은 화면의 읽는 순서와 맞추고, 핵심 행동·다음·쉬기로 이동할 수 있어야 합니다. 창 안에서는 순환하고 닫으면 원래 자리로 돌아갑니다. 스위치 자동 스캔은 실제 보조기기로 확인합니다.

현재 상태: `:focus-visible`은 파랑 `#1a4fd6`의 `.25em` 외곽선·`.15em` 간격·흰 `.55em` 그림자입니다. 파랑/흰색 대비는 약 6.7:1이며 배경별 실측은 별도입니다. 적용 선택자는 button·role=button·input·tabindex이고 select 등 모든 요소를 포괄하지는 않습니다. SVG 지도 점은 어두운 6단위·노랑 3단위 이중 원을 그립니다. 일반 Tab 순서는 DOM·지도 점 배열 순서이며, 별도 스캔 순서·전체 라디오 화살표 탐색은 없습니다. (`src/styles/base.css`: `:focus-visible`; `src/scenes/walk/MapView.jsx`: `TapNode`; `src/ui/Modal.jsx`: `onKeyDown`; `src/ui/AvatarEditor.jsx`: `AvatarEditor`)

### 오디오·공용 교실 음량

기준(규칙): 새 안내는 이전 안내를 중단해 겹치지 않게 하고, 장면 전환 때 지난 안내가 남지 않게 합니다. 갑작스러운 큰 경고음·날카로운 오답음은 쓰지 않습니다. 교실 기기 음량을 미리 맞추고 무음에서도 자막 읽을 시간을 줍니다.

현재 상태: `say`·재생 시작은 이전 TTS·오디오·자막 타이머를 중단하고 늦은 콜백은 세대값으로 거릅니다. 음량은 학생 음성 크기×기기 `maxVolume`, 무음·TTS 미지원 때는 `chunkMs`로 자막을 넘깁니다. OS 전체 음량은 통제하지 않으며 설정에 교실 최대 음량 조절은 없습니다. 효과음(2026-12-25)은 `src/ui/sfx.js`가 WebAudio로 그 자리에서 만들며(소리 파일 없음), 크기는 학생의 `sfxVolume`×`maxVolume`(설정의 '효과음 크기', 0이면 없음)이고 말하는 동안 작아지고 쉬는 동안 멈춥니다. (`src/ui/useSpeech.jsx`: `say`, `play`, `stopAll`; `src/ui/speechCore.js`: `chunkMs`; `src/App.jsx`: `WithStudentSettings`; `src/teacher/Settings.jsx`: `Settings`)

### 오류·중단·되돌리기

기준(규칙): 학생에게는 짧은 다음 행동·취소·재시도를 안내합니다. 저장·가져오기 같은 기술 오류의 상세 경고는 교사용으로 두고 수업을 갑자기 막지 않습니다. 파괴적 변경 전에는 대상·손실·되돌릴 수 있는 범위를 알려 줍니다.

현재 상태: 저장 문제는 학생 선택 구석의 ‘선생님 확인’과 설정 상세 경고로 나눕니다. 백업 읽기 실패·보정·복원 전 사본·되돌리기는 설정에 있고, 학생 삭제는 확인 글자 입력 후 실행하며 삭제 자체는 되돌리지 못합니다. 이어하기는 처음부터/이어서를 고르고 쉬기 화면에서 재개합니다. TTS 미지원은 자막으로 진행합니다. 모든 학생 행동의 공통 undo나 오프라인 상태 안내는 없습니다. (`src/scenes/StudentSelect.jsx`: `StudentSelect`; `src/teacher/Settings.jsx`: `DeletePanel`, `Settings`; `src/storage/useAppState.jsx`: `replaceState`, `undoRestore`; `src/App.jsx`: `Shell`의 `resumeCp`; `src/ui/useSpeech.jsx`: `play`)

### 선생님 화면 기준

기준(규칙): 설정·편집·차트도 키보드와 충분한 터치 크기·초점 표시를 제공하고, 중요한 값·삭제를 분명히 구분합니다. CBM은 색각 차이가 있어도 선 모양·기호·글자로 읽혀야 합니다. 다른 학생의 기록을 옆 학생에게 불필요하게 보이지 않도록 합니다.

현재 상태: 교사 패널은 학생 화면보다 촘촘한 `.95em`·`.92em`이고 일부 CBM 조절은 최소 `2.4em`입니다. CBM은 목표선 점선·추세선 실선·기초선 빈 점·범례·숫자를 이미 쓰지만 색각별 판독성은 미검증이며, 점의 상세 선택은 click만 있습니다. 교사 게이트 뒤에서도 기록 가리기 모드는 없습니다. (`src/teacher/settings.css`: `.settings__panel`, `.editor__panel`, `.cbm__controls`; `src/teacher/CbmChart.jsx`: `CbmChart`; `src/teacher/Settings.jsx`: `Settings`)

### 인지 접근성: 다섯 기준

아래는 앞으로 지킬 규칙과 현재 적용 범위입니다. 구현 완료 목록이 아닙니다. (`docs/v3/reviews/docs-security-design-a.md`: 3장)

| 항목 | 기준(규칙) | 현재 상태·근거 |
| --- | --- | --- |
| 선택지·인지 부하 | 과제 선택지는 다 2·나 4·가 6개 이하로 나누고, 공통 도움 버튼과 구분해 점검. 복잡한 배경과 조작 대상을 시각적으로 분리 | `maxChoices` 선언은 있지만 모든 장면 강제는 아님. 코치는 딤으로 대상을 분리하며, 직무는 자체 `variety` 사용. `src/data/supportLevels.js`: `supportLevels`; `src/engine/workTasks.js`: `TASKS`; `src/ui/Spotlight.jsx`: `Spotlight` |
| 예측 가능성 | 다시 듣기·힌트·내 카드·쉬기 위치를 유지하고 다음 행동을 예고. 예고 없는 자동 전환을 피하며 오답은 중립적인 재시도·취소로 안내 | HUD·안내 카드·할 일 순서 제공. 장면 완료 후 자동 전환도 있고 다음 버튼 위치·undo는 전 화면 공통이 아님. `src/ui/Hud.jsx`: `Hud`; `src/ui/BriefScene.jsx`: `BriefScene`; `src/App.jsx`: `sceneDone`, `enterScene`; `src/data/feedback.js`: `feedbackFor` |
| 감각 부하 | 초당 깜빡임은 3회 이하, 급격한 플래시·날카로운 경고음 금지. 저자극 모드는 채도·소리·CSS·JS·3D 움직임까지 점검 | SVG 신호는 1초 주기이며 학생·OS 줄이기로 끔. 통합 저자극/채도 완화 모드는 없고 JS 걷기·3D 보간·깜빡임은 설정 미적용. `src/scenes/walk/mapView.css`: `.map-view__flash`; `src/ui/stage.css`; `src/scenes/walk/WalkScene.jsx`: `WalkScene`; `src/scenes/walk/MapView3D.jsx`: `animate` |
| 쉬운 한국어·그림 | 해요체·긍정 행동문(‘기다려요’)·한 문장 한 행동. 다 수준은 15~20자 안팎을 초안 목표로 하고 핵심 행동에 일관된 픽토그램을 병기. 어절 줄바꿈 | 짧은 수준별 안내·HUD 그림·자막 keep-all은 있음. 모든 대사 길이·긍정문·픽토그램의 일괄 보장은 없음. `src/data/orientationCoach.js`: `coach`; `src/ui/Hud.jsx`: `Hud`; `src/ui/speechCore.js`: `splitSubtitle`; `src/ui/subtitle.css`: `.subtitle__text` |
| 시간 압박 제거·주의 유지 | 모든 과제 타이머에 느리게·제한 없음 적용, 도움 대기는 학생 반응에 맞춰 조절. 카운트다운 숨김과 분명한 초점 제공 | 버스·직무에 timing 적용, 제한 없음은 HUD 진행·직무 막대 숨김. 면접 따라 말하기는 고정 10초 대기 후 버튼 활성, 도움 사다리 대기는 개별 설정 없음. 막대만 따로 숨기는 설정도 없음. `src/engine/workTasks.js`: `timeLimitFor`; `src/ui/Hud.jsx`: `Hud`; `src/scenes/openWorld/OwInterview.jsx`: `OralRun`; `src/data/orientationCoach.js`: `stop-4`, `stop-5`; `src/App.jsx`: 도움 사다리 effect |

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
| 직접 꾸미는 캐릭터 | 피부·머리 모양·머리색·옷 색·안경 선택을 SVG로 생성. 홈·교사 편집과 학생 선택·안내·지도·버스 표시 연결. 그림 톤 확정과는 구분 | `src/engine/avatar.js`: `AVATAR_PARTS`, `normalizeAvatar`; `src/ui/avatarArt.js`: `avatarSvg`, `avatarUrl`; `src/scenes/home/PracticeHome.jsx`: `PracticeHome`; `src/teacher/Settings.jsx`: `Settings`; `src/scenes/walk/MapView.jsx`: `MapView` |
| 3D 걷기 지도 시험 | 진행 중. `walk3d` URL 인자로 3D 표시를 고르는 코드가 있음. 기본 지도 교체·정식 채택은 아직 정해지지 않음 | `src/scenes/walk/WalkScene.jsx`: `WALK_3D`, `WalkScene`; `src/scenes/walk/MapView3D.jsx`: `MapView3D` |

캐릭터를 모두 기존 5명 PNG로 표시한다고 설명하면 현재 변경과 어긋납니다.
반대로 3D 지도나 캐릭터의 그림 톤을 최종 확정된 디자인으로 적어도 안 됩니다. 저장·표시 연결과 최종 채택은 구분합니다. (`src/engine/records.js`: `normalizeStudent`; `src/ui/BriefScene.jsx`: `BriefScene`; `src/scenes/walk/WalkScene.jsx`: `WALK_3D`; `docs/v3/GOAL.md`: ‘선생님 확인 필요’의 커스텀 캐릭터 항목)

## 9. 고친 것과 남은 빈틈

아래 수치는 CSS 선언을 기준으로 계산한 값입니다. 실제 터치 판정·줄바꿈·대비는 사용 기기에서 다시 확인해야 합니다.
대비 수치는 일반 sRGB 상대 밝기 계산이며, 실제 배경 그림·고대비 필터가 합성된 화면 전체 측정값은 아닙니다.

### 고친 것 (2026-12-11, a551e20)

- 알람·연락·직무 물건 최소 3.5em(기준 56px), 주 버튼·코치 다음 흰 글자 대비 4.5:1 이상, 공통 초점 테두리. (`src/scenes/home/home.css`: `.phone__step`, `.chip`; `src/scenes/work/work.css`: `.wp-chip`; `src/styles/tokens.css`: `--brand-btn`; `src/styles/base.css`: `:focus-visible`)
- SVG 지도 점 Tab·Enter·Space, 코치 다음 초점 허용, 교사 진입 키보드 1.5초 유지, 공통 Modal의 Tab 순환·Escape·초점 복귀. (`src/scenes/walk/MapView.jsx`: `TapNode`; `src/ui/Spotlight.jsx`: `onFocus`; `src/ui/PauseOverlay.jsx`: `HoldButton`; `src/ui/Modal.jsx`: `Modal`)
- 직무도 느리게·제한 없음 반영, 학생·OS 줄이기 모두 CSS에 적용. (`src/engine/workTasks.js`: `timeLimitFor`; `src/scenes/work/WorkplaceScenes.jsx`: `WorkScene`; `src/ui/stage.css`)
- 긴 문장 의미 단위 분할·자막 keep-all, 기준 글자 1em=무대 너비/80 수정. (`src/ui/speechCore.js`: `splitLong`, `splitSubtitle`; `src/ui/subtitle.css`: `.subtitle__text`; `src/ui/stage.css`: `.stage-host`, `.stage`)

### 빈틈(해야 할 일)

자막 겹침과 JS·3D 움직임은 높음으로 올렸습니다. 글자 기준·대비·키보드·효과음 UI의 고친 항목은 위 목록으로 옮겼으며, 실기기 검증과 남은 적용 범위만 아래에 남깁니다. (`docs/v3/reviews/docs-security-design-a.md`: 2장)

| 우선순위 | 어긋난 곳·해야 할 일 | 파일·함수·근거 |
| --- | --- | --- |
| 높음 | JS 걷기 이동·3D 보간/깜빡임에도 학생·OS 움직임 줄이기를 적용 | `src/scenes/walk/WalkScene.jsx`: `WalkScene`의 `startTicker`; `src/scenes/walk/MapView3D.jsx`: `animate` |
| 높음 | 연습 홈·결과의 최신 하단 13% 예약·스크롤과 자막 겹침을 기기에서 검증. 긴 이름·띄어쓰기 없는 자막은 보통 두 줄·아주 크게 세 줄 제한에서 잘리는지 확인 | `src/scenes/home/practiceHome.css`: `.practice-home`; `src/scenes/result/result.css`: `.result`; `src/ui/subtitle.css`: `.subtitle__text`; `src/ui/speechCore.js`: `splitLong` |
| 높음 | 다·나·가 선택지 상한의 장면별 적용, 예고 없는 자동 전환·그림/행동 문구 일치 점검 | `src/data/supportLevels.js`: `maxChoices`; `src/engine/workTasks.js`: `TASKS`; `src/App.jsx`: `sceneDone`, `enterScene`; 위 인지 접근성 기준 |
| 보통·선생님 확인 | M12의 학생 선택 인증·글자 크기·로컬 전용 TTS 확인 항목 유지. 최신 GOAL의 답은 학생 선택 인증 없이 교사가 확인, 핀치 차단 유지·글자 크기 설정 추가. 글자 크기는 새 연결의 실제 효과를 검증하고, 로컬 전용 TTS는 답 대기 | `docs/v3/GOAL.md`: ‘선생님 확인 필요’의 M12 항목; `src/teacher/Settings.jsx`: `Settings`; `src/ui/Stage.jsx`: `Stage`; `src/ui/speechCore.js`: `pickKoreanVoice` |
| 보통 | 4:3·와이드·작은 창에서 글자·터치 실측, 세로 고정 거치대 대안 마련 | `src/ui/stage.css`: `.stage`, `.stage-host__rotate`; `src/ui/Stage.jsx`: `Stage` |
| 보통 | 별도 구현인 게이트·쉬기·설정·삭제 창의 초점 순환·복귀·Escape 점검, 단순 click 스위치의 교사 진입 대안 확인 | `src/teacher/TeacherGate.jsx`: `TeacherGate`; `src/ui/PauseOverlay.jsx`: `PauseOverlay`, `HoldButton`; `src/teacher/Settings.jsx`: `Settings`, `DeletePanel` |
| 보통 | 고대비·직접 지정 색·그림 판독성, 교사 조절 크기·CBM 색각 대응 및 점 선택 키보드 경로·기록 가리기 점검 | `src/ui/stage.css`: `.stage--high-contrast`; `src/teacher/settings.css`: `.cbm__controls`; `src/teacher/CbmChart.jsx`: `CbmChart`; `src/teacher/Settings.jsx`: `Settings` |
| 보통 | 도움 대기 조절·막대만 숨기기, 면접 고정 기다림·직무 숨은 탭/재개 시간 정책을 함께 정함 | `src/data/orientationCoach.js`: `stop-5`; `src/scenes/openWorld/OwInterview.jsx`: `OralRun`; `src/scenes/work/WorkplaceScenes.jsx`: `WorkScene`; `src/ui/Hud.jsx`: `Hud` |
| 보통 | 기술 오류의 교사 인지 경로·파일 실제 저장 확인·학생 실수 취소 범위를 정리하고, 교실 음량·TTS 중단/재생을 기기에서 검증 | `src/scenes/StudentSelect.jsx`: `StudentSelect`; `src/teacher/Settings.jsx`: `Settings`; `src/ui/useSpeech.jsx`: `play`, `stopAll` |
| 낮음 | 글꼴·고정폭 숫자·아이콘 일관성, 꾸미기 색 이름의 눈에 보이는 표기와 라디오 화살표 탐색 점검 | `src/styles/tokens.css`: `--font`; `src/ui/hud.css`: `.hud__clock-time`; `src/ui/AvatarEditor.jsx`: `AvatarEditor` |
