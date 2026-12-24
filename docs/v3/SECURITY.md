# 보안·개인정보 문서

확인일: 2026-12-11. 실행 중인 앱의 통신을 측정한 보고서가 아니라, 현재 작업 폴더를 읽은 결과입니다.
`a551e20`의 변경과 현재 소스를 대조했습니다. 출시할 코드·기기에서는 다시 확인해야 합니다.
근거는 파일 경로와 함수 이름으로 적었습니다.
기획 문서의 예정 기능과 현재 구현이 다르면 현재 구현을 기준으로 설명합니다.

## 1. 한눈에 보기

- 학생 설정·연습 기록은 브라우저의 `haessal-v3`에 함께 저장합니다. 저장이 막히면 메모리만 사용합니다. (`src/storage/localStore.js`: `loadState`, `saveState`)
- 실명 대신 별명을 쓰도록 안내하지만, 실명 입력을 자동으로 막지는 않습니다. (`src/teacher/Settings.jsx`: `Settings`, `src/engine/records.js`: `normalizeStudent`)
- 선생님 메뉴는 길게 누르기와 PIN으로 엽니다. 학생 선택에는 PIN이 없습니다. (`src/ui/PauseOverlay.jsx`: `HoldButton`, `src/teacher/TeacherGate.jsx`: `TeacherGate`, `src/scenes/StudentSelect.jsx`: `StudentSelect`)
- 앱 자체의 기록 전송 API는 발견하지 못했습니다. 다만 음성 합성은 기기 밖에서 처리될 가능성이 있고, 백업·CSV는 파일로 나갑니다. (`src/ui/useSpeech.jsx`: `SpeechProvider`, `src/storage/backup.js`: `downloadBackup`, `src/teacher/CbmChart.jsx`: `downloadCsv`)
- 학생 한 명·졸업 대상 여러 명의 설정·기록·이어하기·오픈월드를 함께 지울 수 있습니다. 별명 또는 확인 글자 입력이 필요하며 적어도 한 명은 남겨야 합니다. (`src/engine/records.js`: `removeStudents`; `src/teacher/Settings.jsx`: `DeletePanel`)

## 2. 저장하는 정보 목록

아래 경로는 모두 `localStorage['haessal-v3']` 안의 필드입니다. 민감도는 교실 운영을 위한 판단입니다. 지원 수준·약 복용·감각 설정·평가 기록에는 장애·건강 관련 민감정보가 포함되거나 추론될 가능성이 있어 별도 검토가 필요합니다. 법적 분류·동의 방식이 확정되었다는 뜻은 아닙니다.
저장할 때 전체 상태를 `JSON.stringify`로 바꿉니다. 앱에서 저장 내용을 암호화하지 않습니다. (`src/storage/localStore.js`: `saveState`)

| 항목 | 예시 | 어디에(키·필드) | 민감도 | 근거 파일·함수 |
| --- | --- | --- | --- | --- |
| 학생 구분 | `s01`, `학생 1`, 생성 시각 | `students[].id`, `nickname`, `createdAt` | 보통: 별명도 교실에서는 누군지 알 수 있음 | `src/engine/records.js`: `defaultStudents`, `normalizeStudent` |
| 캐릭터 선택 | 피부·머리·옷·안경의 선택지 ID | `students[].avatar` | 낮음: 사진이 아닌 선택값 | `src/engine/records.js`: `normalizeStudent`; `src/engine/avatar.js`: `normalizeAvatar` |
| 지원 수준 | `ga`·`na`·`da` | `students[].level` | 높음: 필요한 지원을 드러냄 | `src/engine/records.js`: `normalizeStudent` |
| 생활 루틴 | 세수 5분, 약 먹기 5분 | `students[].routine[]`의 `activityId`, `minutes` | 높음: 약 복용 등 생활 정보를 유추할 수 있음 | `src/engine/records.js`: `ROUTINE_ACTIVITIES`, `defaultStudents`, `normalizeStudent` |
| 감각·시간 설정 | 움직임 줄이기, 고대비, 글자 크기, 음성 속도·크기, 효과음 저장값(UI 숨김), 느리게 | `students[].sensory`, `timing` | 높음: 개인별 지원 정보 | `src/engine/records.js`: `DEFAULT_SENSORY`, `normalizeStudent`; `src/teacher/Settings.jsx`: `Settings`, `SHOW_SFX_VOLUME` |
| 오늘 연습·선택 권한 | ORI, 단계, 회사, CBM 여부, 이 연습 계속 여부, 내가 고르기 | `students[].assignment`, `choice` | 보통 | `src/engine/records.js`: `normalizeAssignment`, `finishRun`, `choiceAllowed` |
| 교사의 측정 계획 | 목표 점수·측정 회차, 교수 방법 변경 시각·이름 | `students[].cbmPlan.goal`, `phases[]` | 높음: 교육 평가 계획 | `src/engine/records.js`: `normalizeCbmPlan` |
| 완료한 연습 기록 | 날짜, 회사, 지원 수준, 점수, 오류, 도움 횟수, 소요 초 | `records[]`의 `studentId`, `at`, `support`, `areaScores`, `sceneScores`, `errors`, `helpReasons`, `durationSec` 등 | 높음: 학생 수행 평가 | `src/App.jsx`: `Shell` 안 `finishPractice`; `src/engine/scoring.js`: `scoreRun` |
| 재현·집계 표시 | seed, 데이터·채점 버전, 실행·생략 장면, CBM, 제외 표시 | `records[].seed`, `dataVersion`, `scoringVersion`, `executedScenes`, `skippedScenes`, `cbm`, `excluded` 등 | 보통: 학생 기록과 연결됨 | `src/App.jsx`: `finishPractice`; `src/engine/records.js`: `setRecordExcluded` |
| 이어하기 | 판 명세, 장면 번호·상태, 시계, 진행 요약, 저장 시각 | `checkpoints[학생ID]`의 `runSpec`, `sceneIndex`, `sceneState`, `clock`, `practice`, `savedAt` 등 | 높음: 진행·선택 정보를 포함할 수 있음 | `src/App.jsx`: `sceneDone`; `src/storage/useAppState.jsx`: `saveCheckpoint`; `src/engine/records.js`: `saveCheckpoint` |
| 오픈월드 진행 | 기술, 직장·직급, 가상 저축·카드 잔액, 출근·면접 결과, 배지 | `students[].openWorld` | 높음: 가상 게임 상태지만 학생 수행과 연결됨 | `src/engine/openWorld.js`: `defaultOpenWorld`, `normalizeOpenWorld` |
| 동네 편집 | 정류장·회사·담당자 이름, 버스 번호, 추가 연습 | `custom.stops`, `routes`, `companies`, `people`, `levels` | 보통~높음: 실제 이름을 입력하면 개인정보가 될 수 있음 | `src/engine/customData.js`: `normalizeCustom`; `src/teacher/Editor.jsx`: `Editor` |
| 교실 공통 설정 | PIN·복구 번호 해시, 최대 음량, 학생 선택 허용 | `device.pinHash`, `recoveryHash`, `maxVolume`, `studentChoice` | 높음: 잠금 관련 값 | `src/engine/records.js`: `createDefaultState`, `migrate`; `src/engine/teacherLock.js`: `setPin` |
| 저장 형식·현재 학생 | 버전 2, 선택 학생 ID | `schemaVersion`, `activeStudentId` | 보통: 마지막 사용자 식별 | `src/engine/records.js`: `SCHEMA_VERSION`, `migrate`; `src/storage/useAppState.jsx`: `selectStudent` |

현재 캐릭터는 사진 대신 부품 선택값을 저장하며, 예전 `characterId`는 `avatar`로 옮깁니다. (`src/engine/records.js`: `normalizeStudent`; `src/engine/avatar.js`: `presetAvatar`)

### 민감정보·동의·교실 운영

기준(규칙): 필요한 정보만 별명으로 저장하고, 학생 본인이 이해할 쉬운 말로 목적·보관 기간·삭제·음성 및 파일 이동을 안내합니다. 동의 주체·방법은 기관 담당자가 확인하며, 성인 학생의 의사를 확인하지 않고 보호자 동의로 대신한다고 정하지 않습니다. 교사 교체 때 복구 번호·백업 관리자를 인계하고, 졸업·기기 반납 때 본 저장·사본·다운로드·동기화된 파일까지 정리하는 절차가 필요합니다.

현재 상태: 별명 안내와 학생 삭제는 있지만 동의·보관 기한·인계 절차 화면은 없습니다. 삭제는 복원 전 사본·손상 사본·내보낸 파일까지 지우지 않습니다. (`src/teacher/Settings.jsx`: `Settings`, `DeletePanel`; `src/engine/records.js`: `removeStudents`; `src/storage/localStore.js`: `saveBeforeRestore`, `preserveCorrupt`)

## 3. 데이터 흐름: 기기 밖으로 나가는 것이 있는가

### 앱의 네트워크 호출

현재 `src/`, `index.html`, `vite.config.js`, `package.json`에서 기록 업로드용 `fetch`, `XMLHttpRequest`, `WebSocket`, `sendBeacon`, 분석 도구 연결을 발견하지 못했습니다.
이는 소스 검색 결과입니다. 배포 서버 로그·운영체제 동기화·출시용 앱에 붙일 SDK까지 확인했다는 뜻은 아닙니다.
근거: `src/main.jsx`의 앱 진입, `src/storage/localStore.js`의 저장 경로, `src/App.jsx`의 `App`·`Shell`, `vite.config.js`의 설정.

웹으로 열면 HTML·스크립트·그림을 제공하는 곳에 요청할 수 있습니다. 학생 기록의 별도 업로드와는 구분해야 합니다.
장면 배경은 `/images/...` 같은 상대 경로를 씁니다. 실제 배포 호스트의 접속 로그 정책은 이 코드만으로 알 수 없습니다. (`index.html`: 모듈 script, `src/data/briefing.js`: `BG`)

### 외부 글꼴·CDN

`index.html`에 외부 글꼴·CDN 링크는 없습니다. `tokens.css`의 Pretendard는 글꼴 이름 선언이며, 내려받는 주소가 아닙니다.
`src/styles/`에서 `@import`·`@font-face` 외부 로딩도 확인되지 않았습니다. 기기에 없으면 다음 글꼴을 사용합니다. (`index.html`, `src/styles/tokens.css`: `--font`, `src/styles/base.css`: `html, body, #root`)
SVG의 `http://www.w3.org/2000/svg`는 형식 이름입니다. 그 문자열만으로 외부 통신이 발생하는 것은 아닙니다. (`src/ui/avatarArt.js`: `avatarSvg`)

### 음성 합성·마이크

`SpeechProvider`는 안내 글을 `SpeechSynthesisUtterance`에 넘깁니다. 한국어 음성 중 `localService`인 음성을 먼저 고릅니다.
로컬 음성이 없어도 다른 한국어 음성이 있으면 사용합니다. 따라서 안내 글이 OS·브라우저의 온라인 음성 서비스로 전달될 가능성을 배제할 수 없습니다.
실제 처리 위치·서비스의 보관 여부는 기기별로 확인해야 합니다. (`src/ui/useSpeech.jsx`: `play` 안 `speakTTS`, `src/ui/speechCore.js`: `pickKoreanVoice`)

학생 선택 시 별명을 넣어 인사합니다. 별명도 음성 서비스에 전달될 수 있는 글에 들어갑니다. (`src/scenes/StudentSelect.jsx`: `StudentSelect`의 `speech.say`)
자동 읽기를 끄는 가 수준도 다시 듣기·강제 안내는 음성을 쓸 수 있습니다. 음량이 0이면 `play`는 자막 시간 진행으로 돌아갑니다. (`src/App.jsx`: `WithStudentSettings`, `src/ui/useSpeech.jsx`: `say`, `repeat`, `play`)
녹음 파일 우선 재생 인터페이스는 있지만, 현재 `WithStudentSettings`는 `audioMap`을 전달하지 않습니다. 녹음 음성이 제공된다고 안내하면 안 됩니다. (`src/ui/useSpeech.jsx`: `SpeechProvider`, `src/App.jsx`: `WithStudentSettings`)

면접의 마이크 그림은 따라 말하기 안내입니다. 현재 코드에서 마이크 녹음·음성 인식 API를 발견하지 못했습니다.
구두 면접은 보기 선택과 기다림으로 진행합니다. (`src/scenes/openWorld/OwInterview.jsx`: `OralRun`, `src/engine/interview.js`: `interviewReducer`)

### 내보내기 파일·오프라인

JSON 백업과 CSV는 `Blob`·임시 객체 URL·다운로드 링크로 파일을 만듭니다. 업로드 동작은 없습니다.
이후 다운로드 폴더, USB, 클라우드 폴더로 옮기는 일은 앱이 통제하지 못합니다. (`src/storage/backup.js`: `downloadBackup`, `src/teacher/CbmChart.jsx`: `downloadCsv`)
서비스 워커 등록과 웹 앱 manifest 연결은 확인되지 않았습니다. 설치 후 완전 오프라인 사용을 보장할 수 없습니다.
`ARCHITECTURE.md`의 PWA 캐싱 설명은 구현 확인과 구분해야 합니다. (`src/main.jsx`, `index.html`, `vite.config.js`, `docs/v3/ARCHITECTURE.md`: 특수교육·태블릿 가드레일)

### OS·브라우저 백업과 동기화

기준(규칙): 기관의 OS 클라우드 백업·브라우저 로그인 동기화·다운로드 폴더 동기화 범위를 실제 기기에서 확인합니다. WebView·네이티브 포장 시 앱 데이터 백업 제외 설정도 검토합니다. 브라우저 로그인이 곧 `localStorage` 동기화를 뜻한다고 단정하지 않습니다.

현재 상태: 앱은 로컬 저장·파일 내보내기를 쓰지만 OS·브라우저의 백업이나 동기화를 통제하는 구현은 없습니다. 파일이 클라우드 폴더로 옮겨지는지와 출시 포장의 백업 정책은 별도 확인 대상입니다. (`src/storage/localStore.js`: `saveState`; `src/storage/backup.js`: `downloadBackup`; `package.json`: `scripts`, 의존성)

### 입력값을 화면에 넣는 방법

기준(규칙): 별명·동네 이름·가져온 JSON을 HTML로 실행하지 않고 글자로 표시합니다. SVG 부품은 허용 목록에서만 고르며, 새 표시 경로도 같은 규칙으로 검토합니다.

현재 상태: 별명·편집 이름은 React JSX의 글자·속성 값으로 전달되어 이스케이프됩니다. `src/` 검색에서 `innerHTML`·`dangerouslySetInnerHTML`·`insertAdjacentHTML` 사용은 없었습니다. 캐릭터 SVG 문자열은 `normalizeAvatar`와 고정 선택지의 색·도형으로 만들고 data URL로 표시합니다. 이는 소스 확인이며 모든 입력에 대한 보안 시험을 마쳤다는 뜻은 아닙니다. 별명·편집 입력의 자동완성 차단은 공통 적용되지 않았습니다. (`src/scenes/StudentSelect.jsx`: `StudentSelect`; `src/teacher/Editor.jsx`: `Editor`; `src/teacher/Settings.jsx`: `Settings`, `DeletePanel`; `src/engine/avatar.js`: `normalizeAvatar`, `avatarOption`; `src/ui/avatarArt.js`: `avatarSvg`, `avatarUrl`)

## 4. 접근 통제

선생님 메뉴 경로는 `잠시 쉬기 → 선생님 설정 1.5초 길게 누르기 → PIN`입니다. 포인터 또는 Enter·Space를 누른 채 유지하며, 키를 떼거나 초점을 잃으면 키보드 누르기가 취소됩니다. 단순 click만 보내는 스위치는 별도 확인이 필요합니다.
메뉴를 닫고 다시 들어갈 때도 게이트를 거칩니다. (`src/ui/PauseOverlay.jsx`: `HOLD_MS`, `HoldButton`; `src/App.jsx`: `Shell`의 `onTeacher`, `TeacherGate` 연결)

| 상황 | 현재 동작 | 근거 |
| --- | --- | --- |
| 처음 기기 설정 | PIN이 없으면 누구든 생성 화면에 들어갈 수 있음. 4자리 두 번 입력, 반복·연속 숫자 거절 | `src/teacher/TeacherGate.jsx`: `TeacherGate`, `finish`; `src/engine/teacherLock.js`: `isWeakPin` |
| PIN 분실 | 6자리 복구 번호를 생성 때 한 번 표시. 맞으면 새 PIN 생성 | `src/teacher/TeacherGate.jsx`: `finish`; `src/engine/teacherLock.js`: `makeRecoveryCode`, `checkRecovery` |
| 틀린 입력 | PIN·복구 번호 5회 실패 후 30초 대기. `haessal-v3-pinlock`에 실패 횟수·대기 종료를 저장해 새로고침 후에도 유지 | `src/engine/teacherLock.js`: `registerAttempt`, `loadLock`, `saveLock`; `src/teacher/TeacherGate.jsx`: `TeacherGate`, `finish` |
| 학생 바꾸기 | 별도 인증 없이 학생 목록에서 선택 가능 | `src/scenes/StudentSelect.jsx`: `StudentSelect`; `src/ui/PauseOverlay.jsx`: `PauseOverlay` |
| 상세 기록·내보내기 | 선생님 설정 안에 최근 기록·CBM·백업 제공 | `src/teacher/Settings.jsx`: `Settings`; `src/teacher/CbmChart.jsx`: `CbmChart` |
| 다른 학생의 정보 | 그 학생을 선택하면 오늘 연습·출근 카드·해금 진행과 허용된 오픈월드를 사용할 수 있음. 상세 기록함은 메뉴 잠금 뒤에 있음 | `src/scenes/home/PracticeHome.jsx`: `PracticeHome`; `src/App.jsx`: `Shell`; `src/scenes/StudentSelect.jsx`: `StudentSelect` |

학생별 저장 분리는 신원 확인이 아닙니다. 다른 학생 이름으로 연습하면 그 학생의 기록·진행에 반영될 수 있습니다. (`src/App.jsx`: `finishPractice`, `finishOwDay`)
공용 브라우저의 개발자 도구나 같은 사이트에서 실행되는 코드는 저장값을 읽거나 바꿀 수 있습니다. PIN은 저장 내용을 암호화하지 않습니다. (`src/storage/localStore.js`: `loadState`, `saveState`; `src/engine/teacherLock.js`: `hashCode`)
PIN 해시는 간단한 32비트 반복 계산이고, 개별 무작위 소금값이나 강한 비밀번호 해시 처리가 없습니다. 복구 번호 생성도 `Math.random`을 씁니다. 강한 보안 잠금으로 설명하면 안 됩니다. (`src/engine/teacherLock.js`: `hashCode`, `makeRecoveryCode`)
설정은 포인터·키·터치·휠 입력이 5분 없으면 닫힙니다. 10초 간격과 탭 표시 변경 때 확인하며, 장면 중이었다면 쉬기 화면으로 돌아갑니다. 문서 전체의 입력이 대기를 갱신하므로 즉시 잠금은 아닙니다. 저장소 삭제·조작이나 저장 차단은 PIN 대기 유지도 우회할 수 있습니다. (`src/App.jsx`: `Shell`, `SETTINGS_IDLE_MS`; `src/engine/teacherLock.js`: `browserLockStorages`, `saveLock`)

## 5. 백업·복원·삭제

### JSON 백업·복원

- 파일명은 `haessal-backup-YYYY-MM-DD.json`입니다. 내용은 `{ app, exportedAt, schemaVersion, state }`이고 `app`은 `haessal-commute-v3`입니다. (`src/engine/records.js`: `makeBackup`, `backupFileName`)
- 전체 `state`를 넣으므로 모든 학생·기록·이어하기·편집값과 PIN·복구 번호의 해시도 들어갑니다. 파일 암호화는 없습니다. (`src/engine/records.js`: `makeBackup`, `src/storage/backup.js`: `downloadBackup`)
- 파일을 고르면 읽고 검사한 뒤 학생 수·기록 수·백업 날짜를 표시합니다. `백업으로 바꾸기`를 눌러야 교체됩니다. 합치기가 아니라 교체입니다. (`src/teacher/Settings.jsx`: `Settings`의 `pending`, `replaceState` 연결)
- 복원 시 현재 기기의 PIN·복구 해시는 유지하고 선택 학생은 해제합니다. 나머지 기기 설정은 백업 내용에서 옵니다. (`src/storage/useAppState.jsx`: `replaceState`)
- 읽기 전에 5MB(`5 * 1024 * 1024`바이트) 초과를 거절합니다. 읽기·JSON 오류, 앱 식별자, `state` 객체와 학생·기록 배열 형태를 검사합니다. 보정·제외 결과인 `pending.problems`는 확인 화면의 ‘고친 것’으로 보여 줍니다. (`src/storage/backup.js`: `readBackupFile`; `src/engine/records.js`: `readBackup`; `src/teacher/Settings.jsx`: `Settings`)
- 학생 별명 길이·설정 범위를 보정하고, 중복 학생 ID와 없는 학생의 기록·이어하기를 거릅니다. 새 버전 데이터도 아는 부분을 읽습니다. (`src/engine/records.js`: `normalizeStudent`, `migrate`)
- 기록은 학생 ID·유한한 숫자 시각·`areaScores`의 객체 형태를 검사합니다. 예전 기록의 `areaScores` 누락은 허용합니다. 이어하기는 `runSpec`·버전·장면 번호·시계·연습 목록 등의 형태를 검사합니다. 모든 점수 범위·장면 내부 의미를 완전히 검증하는 것은 아닙니다. (`src/engine/records.js`: `validRecord`, `validCheckpoint`, `migrate`, `loadCheckpoint`)
- 교체 직전 상태 한 칸을 `haessal-v3-before-restore`에 보관하고 설정에서 확인 후 되돌릴 수 있습니다. 사본 저장 실패도 복원을 막지 않고 경고하며, 이전 사본이 남아 있을 수도 있어 이번 교체의 되돌리기를 보장하지는 않습니다. (`src/storage/localStore.js`: `saveBeforeRestore`, `readBeforeRestore`; `src/storage/useAppState.jsx`: `replaceState`, `undoRestore`; `src/teacher/Settings.jsx`: `Settings`)

### CSV와 보관 기간

CSV는 선택한 학생의 연습 기록입니다. 날짜·시각(한국 시각), 별명, 연습·단계·지원 수준·회사, 점수, 무오류·CBM·제외 표시, 영역 점수를 담습니다.
CBM 화면에 있지만 CSV에는 전달받은 그 학생의 전체 기록이 들어갑니다. 제외한 기록도 표시를 붙여 내보냅니다.
파일명에도 별명이 들어갑니다. CSV는 전체 복원용이 아닙니다. (`src/teacher/Settings.jsx`: `CbmChart`에 넘기는 `records`; `src/teacher/CbmChart.jsx`: `downloadCsv`; `src/engine/cbm.js`: `recordsToCsv`)

문자열 셀이 `=`, `+`, `-`, `@`, 탭, CR로 시작하면 앞에 작은따옴표를 붙입니다. 쉼표·따옴표·줄바꿈 이스케이프도 유지합니다. 이 방어가 모든 표 계산 앱의 해석을 보장한다는 뜻은 아닙니다. (`src/engine/cbm.js`: `csvCell`, `recordsToCsv`)

새 기록 추가와 가져오기 모두 학생당 300판 제한이 있습니다. 가져오기는 시각순 최근 300판을 골라 원래 배열 순서로 남깁니다. 날짜에 따른 자동 만료는 없습니다. (`src/engine/records.js`: `addRecord`, `migrate`)
오픈월드는 별도 상태입니다. 정규화 시 주간 기록 5개·면접 10개·출근 기록 30개로 자르지만, 다른 진행값 전체의 보관 기한은 없습니다. (`src/engine/openWorld.js`: `normalizeOpenWorld`)

### 삭제와 기기 교체

`기록에서 제외`는 삭제가 아닙니다. `excluded`만 바꾸고 기록은 남깁니다. (`src/engine/records.js`: `setRecordExcluded`)
판을 마치면 해당 학생의 이어하기를 지웁니다. 연습 과제가 바뀌면 그 학생의 이어하기를, 동네 편집값을 저장하면 전체 이어하기를 지웁니다. (`src/App.jsx`: `finishPractice`, `finishOwDay`; `src/engine/records.js`: `setAssignment`; `src/storage/useAppState.jsx`: `setCustom`)
학생 한 명 삭제·졸업 대상 여러 명 삭제는 설정·모습·오픈월드·연습 기록·이어하기를 함께 지웁니다. 삭제할 내용을 보여 주고 백업을 권한 뒤, 한 명은 별명(빈 별명은 ‘지우기’), 여러 명은 ‘지우기’를 입력해야 합니다. 백업 받기는 필수가 아니며 삭제 자체의 되돌리기는 없습니다. 마지막 한 명 삭제는 거절합니다. 별명만 바꾸면 기존 기록은 남습니다. (`src/teacher/Settings.jsx`: `DeletePanel`, `doDelete`; `src/engine/records.js`: `removeStudents`, `updateStudent`)
브라우저에서 해당 사이트의 저장 데이터를 지우고 앱을 다시 열면 기본 학생부터 시작하며, 저장된 PIN도 없어집니다. 다운로드한 백업·CSV는 별도로 남을 수 있습니다. (`src/storage/localStore.js`: `loadState`; `src/engine/records.js`: `createDefaultState`; `src/storage/backup.js`: `downloadBackup`)
저장 실패 때 메모리에 남은 값은 새로고침 후 잃을 수 있습니다. 학생 선택 화면 구석에 소리·차단 없이 ‘선생님 확인’을 표시하고, 설정에는 상세 경고가 있습니다. 연습 중 모든 화면의 상시 경고는 아닙니다. (`src/storage/localStore.js`: `saveState`; `src/storage/useAppState.jsx`: `AppStateProvider`; `src/scenes/StudentSelect.jsx`: `StudentSelect`; `src/teacher/Settings.jsx`: `Settings`)

저장 읽기 중 예외가 나면 원문을 `haessal-v3-corrupt-<시각>`에 복사하고 최근 두 사본을 남깁니다. 복사 실패 시 메모리에 원문을 두고, 다음 저장에서도 복사에 성공하기 전에는 본 저장을 덮어쓰지 않습니다. 정상 JSON의 일부 보정마다 원본을 보관하는 것은 아니며, 손상 사본을 직접 복구·내보내는 UI는 없습니다. (`src/storage/localStore.js`: `loadState`, `preserveCorrupt`, `saveState`)

### 저장소 자동 삭제·잠금 정보 동시 분실

기준(규칙): Safari/WebKit 등에서 미사용·저장 공간·기기 정책에 따른 저장소 정리 가능성을 점검하고, 방학 전·교사 교체 전 백업과 복원 시험을 합니다. 저장소의 용량·보존 기간을 일률적으로 보장하지 않습니다. PIN과 복구 번호를 모두 잊으면 기관 관리자가 백업 유무·초기화에 따른 손실을 확인한 뒤 처리하는 절차가 필요합니다.

현재 상태: 주 1회 백업 안내는 있지만 자동 백업·저장소 영구 보존 요청은 없습니다. PIN 재설정은 복구 번호가 있어야 하며, 둘 다 분실했을 때의 앱 내 복구 경로는 없습니다. 사이트 데이터 초기화는 PIN과 기록·사본을 함께 잃게 하고, 백업 파일이 있어도 잠긴 설정에 들어가지 못하면 바로 가져올 수 없습니다. (`src/teacher/Settings.jsx`: `Settings`; `src/teacher/TeacherGate.jsx`: `finish`; `src/storage/localStore.js`: `loadState`; `src/engine/records.js`: `createDefaultState`)

## 6. 위협 모델: 공용 교실 기기

가능성·영향은 사용 환경을 가정한 정성 판단입니다. 실제 사고 빈도를 측정한 값이 아닙니다.

| 위협 | 가능성 | 영향 | 지금 대책 | 빈틈·근거 |
| --- | --- | --- | --- | --- |
| 다른 학생 이름으로 사용 | 높음 | 기록 혼동·학습 상태 노출 | 상세 기록함은 교사 게이트 뒤 | 학생 선택 인증 없음. `src/scenes/StudentSelect.jsx`: `StudentSelect`, `src/App.jsx`: `finishPractice` |
| 설정을 열어 둔 자리 사용 | 보통 | 모든 학생 정보·백업 접근 | 5분 유휴 후 닫힘, 재진입 PIN | 닫히기 전 접근 가능. `src/App.jsx`: `Shell`, `SETTINGS_IDLE_MS` |
| PIN 추측·저장값 수정 | 보통 | 교사 메뉴 우회·기록 변조 | 쉬운 번호 거절, 5회 후 대기·저장 | 단순 해시·평문 저장, 저장소 조작 가능. `src/engine/teacherLock.js`: `hashCode`, `saveLock`; `src/storage/localStore.js`: `saveState` |
| 내려받은 백업·CSV 유출 | 보통 | 여러 학생 평가·생활 정보 노출 | 내보내기는 교사 메뉴 | 암호화·내보낸 파일 회수 없음. `src/storage/backup.js`: `downloadBackup`, `src/teacher/CbmChart.jsx`: `downloadCsv` |
| 잘못된·큰 백업 복원 | 보통 | 기록 교체·화면 중단·메모리 부담 | 5MB·형태 검사, 보정 표시·교체 전 사본 | 내부 의미의 완전 검증은 아니며 사본 저장도 실패 가능. `src/storage/backup.js`: `readBackupFile`; `src/engine/records.js`: `validRecord`, `validCheckpoint`; `src/storage/localStore.js`: `saveBeforeRestore` |
| 저장소 삭제·용량 초과·손상 | 보통 | 기록·설정·PIN 손실 | 수동 백업·경고·읽기 예외 시 원문 보관 | 자동 복구·기기 밖 사본 보장 없음. `src/storage/localStore.js`: `loadState`, `saveState` |
| 온라인 음성 서비스 사용 | 기기별 불확실 | 별명·안내 글의 외부 처리 가능 | 로컬 한국어 음성 우선 | 로컬 전용 제한 없음. `src/ui/speechCore.js`: `pickKoreanVoice` |

## 7. 앱스토어 출시 체크리스트

아래는 현재 코드에 맞춘 작성 초안입니다. 실제 스토어 양식의 분류·최종 앱의 SDK·기기 음성 동작을 확인한 뒤 제출해야 합니다.
스토어 규정 충족이나 심사 통과를 판정한 문서는 아닙니다. (`package.json`, `index.html`, `src/main.jsx`: 현재 웹 앱 구성)

### 개인정보 처리방침에 넣을 내용 초안

| 주제 | 설명 초안 | 코드 근거·남은 확인 |
| --- | --- | --- |
| 처리 항목 | 별명·학생 ID·캐릭터 선택, 지원·감각·시간 설정, 생활 루틴, 연습 과제·점수·오류·도움 기록, 이어하기, 오픈월드 진행, 교실 편집값, PIN 관련 해시를 기기에 저장합니다. | `src/engine/records.js`: `normalizeStudent`, `migrate`; `src/engine/openWorld.js`: `normalizeOpenWorld` |
| 목적 | 학생별 출근 연습, 이어하기, 지원 조절, 교사의 성장 확인과 백업에 사용합니다. | `src/App.jsx`: `WithStudentSettings`, `finishPractice`; `src/teacher/Settings.jsx`: `Settings` |
| 보관 | 같은 브라우저에 보관합니다. 새 기록 추가·가져오기는 학생당 300판으로 정리합니다. 복원 전·손상 사본도 같은 저장소에 남으며 별도 기간 만료는 없습니다. | `src/storage/localStore.js`: `saveState`, `saveBeforeRestore`, `preserveCorrupt`; `src/engine/records.js`: `addRecord`, `migrate` |
| 제3자 제공 없음의 범위 | 현재 앱 코드에는 개발자 서버로 기록을 보내거나 제3자에게 자동 제공하는 기능이 발견되지 않았습니다. 교사가 직접 파일을 내보낼 수 있습니다. 음성 서비스의 외부 처리는 별도 확인 중입니다. | `src/storage/localStore.js`, `src/storage/backup.js`; `src/ui/useSpeech.jsx`: `play` |
| 아동·지원이 필요한 학습자 | 별명을 사용하고 꼭 필요한 루틴만 입력하도록 안내합니다. 현재 나이 확인·보호자 확인·동의 이력 저장 기능은 확인되지 않았습니다. 아동에게 배포할 때의 설명·운영 절차는 빈틈으로 남깁니다. | `src/teacher/Settings.jsx`: `Settings`; `src/engine/records.js`: `normalizeStudent` |
| 삭제·문의 | 앱 안에서 학생 한 명·여러 명을 삭제할 수 있지만 마지막 한 명은 남겨야 합니다. 사본·내보낸 파일은 별도 정리가 필요합니다. 사이트 데이터 삭제는 전체 학생·PIN에 영향을 줍니다. 운영자 연락처·삭제 요청 절차는 미정입니다. | `src/engine/records.js`: `removeStudents`, `createDefaultState`; `src/teacher/Settings.jsx`: `DeletePanel`; `src/storage/localStore.js`: `saveBeforeRestore`, `preserveCorrupt` |

### 스토어 ‘데이터 안전’ 답변 초안

| 질문 성격 | 현재 답변 초안 | 제출 전 조건·근거 |
| --- | --- | --- |
| 개발자 서버로 데이터 수집·전송 | 현재 소스에서 학생 기록의 서버 전송은 확인되지 않음 | 최종 앱 SDK·배포 환경 확인. `src/storage/localStore.js`, `src/main.jsx`, `package.json` |
| 제3자 공유 | 앱 자체 자동 공유는 확인되지 않음. 사용자가 파일을 내보낼 수 있음 | 음성 서비스까지 확인한 뒤 양식의 공유 정의에 맞춰 판단. `src/storage/backup.js`: `downloadBackup`; `src/ui/speechCore.js`: `pickKoreanVoice` |
| 기기에서 처리하는 정보 | 학생 구분·교육 수행·생활 루틴·지원 설정 등 위 표의 항목 | 저장을 곧바로 스토어의 ‘수집’으로 단정하지 않기. `src/engine/records.js`: `migrate` |
| 광고·사용자 추적 | 현재 분석·광고·추적 연결은 발견되지 않음 | 출시 포장 후 재검사. `src/main.jsx`, `src/App.jsx`, `index.html`, `package.json` |
| 계정 생성·삭제 | 앱 내 서버 계정은 없음. 로컬 학생 프로필은 한 명·여러 명 삭제 가능 | 두 개념을 구분해 작성. `src/engine/records.js`: `addStudent`, `removeStudents`; `src/teacher/Settings.jsx`: `DeletePanel` |
| 전송 암호화 | 현재 학생 기록 전송 경로가 없어 해당 경로의 암호화를 평가할 수 없음 | HTTPS 배포·음성 처리 조건 미확인. `vite.config.js`, `src/ui/useSpeech.jsx`: `speakTTS` |
| 마이크·위치·연락처 권한 | 현재 소스에서 해당 권한 요청은 발견되지 않음 | 최종 네이티브 권한 목록 확인. `src/scenes/openWorld/OwInterview.jsx`: `OralRun`; `src/main.jsx` |

### 출시 포장의 실제 확인

| 항목 | 기준(규칙) | 현재 상태·근거 |
| --- | --- | --- |
| 개인정보처리방침·연락처 | 실제로 열리는 방침 URL·운영자 연락처를 정하고 앱·스토어 안내를 맞춤 | 앱 진입 화면에 방침 링크·연락처 연결 없음. `src/App.jsx`: `Shell`; `index.html` |
| 파일 권한·임시 파일 | 최종 포장의 가져오기·내보내기 권한을 최소화하고 임시 파일 정리 확인 | 웹 파일 input·Blob 다운로드만 확인. 객체 URL은 해제하지만 내려받은 파일 삭제·네이티브 권한은 별개. `src/teacher/Settings.jsx`: `Settings`; `src/storage/backup.js`: `downloadBackup`; `src/teacher/CbmChart.jsx`: `downloadCsv` |
| 외부 이동·교사 게이트 | 학생의 외부 링크 이동을 막거나 교사 확인 뒤 허용하고 포장에서도 유지 | 현재 `src/`에 외부 페이지로 여는 링크·`window.open`은 발견되지 않음. 외부 이동 차단 장치가 있다는 뜻은 아님. `src/App.jsx`: `Shell`; `src/ui/PauseOverlay.jsx`: `HoldButton`; `src/teacher/TeacherGate.jsx`: `TeacherGate` |

## 8. 고친 것과 남은 빈틈

### 고친 것 (2026-12-11, a551e20)

- CSV 수식 시작 문자 방어. (`src/engine/cbm.js`: `csvCell`)
- 백업 5MB·형태 검사, 보정 결과 표시, 가져오기에도 학생당 300판. (`src/storage/backup.js`: `readBackupFile`; `src/engine/records.js`: `readBackup`, `migrate`; `src/teacher/Settings.jsx`: `Settings`)
- 복원 전 한 칸 보관·되돌리기, 읽기 예외 시 손상 원문 별도 보관. (`src/storage/localStore.js`: `saveBeforeRestore`, `preserveCorrupt`; `src/storage/useAppState.jsx`: `undoRestore`)
- 학생 삭제·졸업 여러 명 삭제와 확인 글자 입력. (`src/engine/records.js`: `removeStudents`; `src/teacher/Settings.jsx`: `DeletePanel`)
- 설정 5분 유휴 후 닫힘, PIN 대기 저장, 키보드 길게 누르기. (`src/App.jsx`: `Shell`; `src/engine/teacherLock.js`: `loadLock`, `saveLock`; `src/ui/PauseOverlay.jsx`: `HoldButton`)
- 저장 문제를 학생 선택 화면에서도 작게 표시. (`src/scenes/StudentSelect.jsx`: `StudentSelect`)

### 빈틈(해야 할 일)

검토의 우선순위 조정은 남은 위험에 적용했습니다. 저장 경고는 일부 해결되었지만 수업 중 인지 경로는 높음, 학생 선택 관련 운영 확인은 독립 시작과의 균형 때문에 보통으로 둡니다. (`docs/v3/reviews/docs-security-design-a.md`: 2장)

| 우선순위 | 해야 할 일 | 확인 근거 |
| --- | --- | --- |
| 높음·출시 전 | 민감정보 가능성 검토, 쉬운 말 안내·동의·연락처·보관 및 인계·반납 절차 확정. 아동에게 배포한다면 해당 절차도 별도 확인 | `src/engine/records.js`: `normalizeStudent`; `src/teacher/Settings.jsx`: `Settings`, `DeletePanel` |
| 높음·출시 전 | 방침 URL·최종 SDK·권한·외부 이동·OS 및 브라우저 백업 범위 검사 | `src/main.jsx`; `src/App.jsx`: `Shell`; `src/storage/backup.js`: `downloadBackup`; `package.json` |
| 높음 | 수업 도중 저장 실패를 교사가 알아볼 경로와 백업 파일 실제 저장·복원 점검 안내 보강 | `src/scenes/StudentSelect.jsx`: `StudentSelect`에 경고, 연습 중 공통 경고는 없음; `src/storage/backup.js`: `downloadBackup`은 다운로드 요청 |
| 높음 | PIN을 강한 보호로 안내하지 않기. 기기 잠금·평문 저장·내보낸 파일·복원 전 및 손상 사본의 보관·삭제 정책 확정 | `src/engine/teacherLock.js`: `hashCode`; `src/storage/localStore.js`: `saveState`, `saveBeforeRestore`, `preserveCorrupt`; `src/engine/records.js`: `removeStudents` |
| 높음·출시 전 | 별명을 포함한 TTS의 외부 처리 여부를 실제 교실 기기에서 확인 | `src/ui/speechCore.js`: `pickKoreanVoice`; `src/scenes/StudentSelect.jsx`: `StudentSelect`의 `speech.say` |
| 보통·선생님 확인 | M12의 학생 선택 인증·글자 크기·로컬 전용 TTS 확인 항목 유지. 최신 GOAL에는 학생 선택은 교사가 확인하고 인증을 넣지 않음, 핀치는 막고 글자 크기 설정을 넣음으로 답이 추가됨. 로컬 전용 TTS는 답 대기이며 기기 확인 필요 | `docs/v3/GOAL.md`: ‘선생님 확인 필요’의 M12 항목; `src/scenes/StudentSelect.jsx`: `StudentSelect`; `src/engine/records.js`: `normalizeStudent`; `src/ui/speechCore.js`: `pickKoreanVoice` |
| 보통 | WebKit 등 저장소 정리·용량 부족·PIN과 복구 번호 동시 분실 시 기관 복구/초기화 절차 마련 | `src/storage/localStore.js`: `saveState`, `loadState`; `src/teacher/TeacherGate.jsx`: `finish` |
| 보통 | 입력 자동완성 잔존·다운로드 폴더 정리, 새 입력 표시 경로의 스크립트 주입 방어 점검 | `src/teacher/Settings.jsx`: `Settings`; `src/teacher/Editor.jsx`: `Editor`; `src/ui/avatarArt.js`: `avatarSvg` |
| 낮음 | PWA·오프라인 지원 범위를 결정하고 실제 manifest·캐시·삭제 정책과 안내를 맞추기 | `docs/v3/ARCHITECTURE.md`: PWA 계획; `src/main.jsx`, `index.html`, `vite.config.js`: 등록 확인 안 됨 |
