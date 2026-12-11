# 검토 요청: 보안·개인정보 문서와 디자인 시스템 문서 (AI 출근 시뮬레이터 v3)

배경: 특수교육 교사가 지적장애·자폐 성인 학습자(지원 수준 가=독립, 나, 다=가장 많은 지원)의 출근 연습에 쓰는 웹앱(React). 서버 없음, 모든 데이터는 브라우저 localStorage. 교실 공용 컴퓨터·태블릿(자리 고정). 나중에 앱스토어 출시 예정. 아래 두 문서는 코드를 읽고 쓴 초안이며 '빈틈' 표에 해야 할 일을 적었음.

부탁 (한국어로, 짧고 구체적으로):
1. 각 문서에서 빠진 중요한 항목 (특수교육 현장·공용 교실 기기·아동/장애 학습자 개인정보·앱스토어 심사 관점) 최대 5개씩
2. '빈틈' 우선순위가 맞는지: 바꿔야 할 것 (올리거나 내릴 것) 과 이유
3. 디자인 문서의 접근성 기준이 지적장애·자폐 학습자에게 충분한지: 추가할 기준 (예: 인지 부하, 예측 가능성, 감각 과부하, 읽기 쉬운 글) 최대 5개
4. 바로 고칠 것 Top 5 (두 문서 합쳐서)

---
## 문서 1: SECURITY.md
# 보안·개인정보 문서

확인일: 2026-12-11. 실행 중인 앱의 통신을 측정한 보고서가 아니라, 현재 작업 폴더를 읽은 결과입니다.
다른 작업자가 `src/`를 고치고 있으므로, 출시할 코드에서 다시 확인해야 합니다.
근거는 파일 경로와 함수 이름으로 적었습니다. 줄 번호는 확인 당시 기준입니다.
기획 문서의 예정 기능과 현재 구현이 다르면 현재 구현을 기준으로 설명합니다.

## 1. 한눈에 보기

- 학생 설정·연습 기록은 브라우저의 `haessal-v3`에 함께 저장합니다. 저장이 막히면 메모리만 사용합니다. (`src/storage/localStore.js`: `loadState`, `saveState`)
- 실명 대신 별명을 쓰도록 안내하지만, 실명 입력을 자동으로 막지는 않습니다. (`src/teacher/Settings.jsx`: `Settings`, `src/engine/records.js`: `normalizeStudent`)
- 선생님 메뉴는 길게 누르기와 PIN으로 엽니다. 학생 선택에는 PIN이 없습니다. (`src/ui/PauseOverlay.jsx`: `HoldButton`, `src/teacher/TeacherGate.jsx`: `TeacherGate`, `src/scenes/StudentSelect.jsx`: `StudentSelect`)
- 앱 자체의 기록 전송 API는 발견하지 못했습니다. 다만 음성 합성은 기기 밖에서 처리될 가능성이 있고, 백업·CSV는 파일로 나갑니다. (`src/ui/useSpeech.jsx`: `SpeechProvider`, `src/storage/backup.js`: `downloadBackup`, `src/teacher/CbmChart.jsx`: `downloadCsv`)
- 학생 삭제·졸업 시 일괄 삭제 기능은 확인되지 않았습니다. 출시 전에 보완해야 합니다. (`src/engine/records.js`, `src/storage/useAppState.jsx`, `src/teacher/Settings.jsx`의 학생 관리 함수·화면)

## 2. 저장하는 정보 목록

아래 경로는 모두 `localStorage['haessal-v3']` 안의 필드입니다. 민감도는 교실 운영을 위한 이 문서의 판단이며, 법적 분류가 아닙니다.
저장할 때 전체 상태를 `JSON.stringify`로 바꿉니다. 앱에서 저장 내용을 암호화하지 않습니다. (`src/storage/localStore.js`: `saveState`)

| 항목 | 예시 | 어디에(키·필드) | 민감도 | 근거 파일·함수 |
| --- | --- | --- | --- | --- |
| 학생 구분 | `s01`, `학생 1`, 생성 시각 | `students[].id`, `nickname`, `createdAt` | 보통: 별명도 교실에서는 누군지 알 수 있음 | `src/engine/records.js`: `defaultStudents`, `normalizeStudent` |
| 캐릭터 선택 | 피부·머리·옷·안경의 선택지 ID | `students[].avatar` | 낮음: 사진이 아닌 선택값 | `src/engine/records.js`: `normalizeStudent`; `src/engine/avatar.js`: `normalizeAvatar` |
| 지원 수준 | `ga`·`na`·`da` | `students[].level` | 높음: 필요한 지원을 드러냄 | `src/engine/records.js`: `normalizeStudent` |
| 생활 루틴 | 세수 5분, 약 먹기 5분 | `students[].routine[]`의 `activityId`, `minutes` | 높음: 약 복용 등 생활 정보를 유추할 수 있음 | `src/engine/records.js`: `ROUTINE_ACTIVITIES`, `defaultStudents`, `normalizeStudent` |
| 감각·시간 설정 | 움직임 줄이기, 고대비, 음성 속도·크기, 효과음 크기, 느리게 | `students[].sensory`, `timing` | 높음: 개인별 지원 정보 | `src/engine/records.js`: `DEFAULT_SENSORY`, `normalizeStudent` |
| 오늘 연습·선택 권한 | ORI, 단계, 회사, CBM 여부, 내가 고르기 | `students[].assignment`, `choice` | 보통 | `src/engine/records.js`: `normalizeAssignment`, `choiceAllowed` |
| 교사의 측정 계획 | 목표 점수·측정 회차, 교수 방법 변경 시각·이름 | `students[].cbmPlan.goal`, `phases[]` | 높음: 교육 평가 계획 | `src/engine/records.js`: `normalizeCbmPlan` |
| 완료한 연습 기록 | 날짜, 회사, 지원 수준, 점수, 오류, 도움 횟수, 소요 초 | `records[]`의 `studentId`, `at`, `support`, `areaScores`, `sceneScores`, `errors`, `helpReasons`, `durationSec` 등 | 높음: 학생 수행 평가 | `src/App.jsx`: `Shell` 안 `finishPractice`; `src/engine/scoring.js`: `scoreRun` |
| 재현·집계 표시 | seed, 데이터·채점 버전, 실행·생략 장면, CBM, 제외 표시 | `records[].seed`, `dataVersion`, `scoringVersion`, `executedScenes`, `skippedScenes`, `cbm`, `excluded` 등 | 보통: 학생 기록과 연결됨 | `src/App.jsx`: `finishPractice`; `src/engine/records.js`: `setRecordExcluded` |
| 이어하기 | 판 명세, 장면 번호·상태, 시계, 진행 요약, 저장 시각 | `checkpoints[학생ID]`의 `runSpec`, `sceneIndex`, `sceneState`, `clock`, `practice`, `savedAt` 등 | 높음: 진행·선택 정보를 포함할 수 있음 | `src/App.jsx`: `sceneDone`; `src/storage/useAppState.jsx`: `saveCheckpoint`; `src/engine/records.js`: `saveCheckpoint` |
| 오픈월드 진행 | 기술, 직장·직급, 가상 저축·카드 잔액, 출근·면접 결과, 배지 | `students[].openWorld` | 높음: 가상 게임 상태지만 학생 수행과 연결됨 | `src/engine/openWorld.js`: `defaultOpenWorld`, `normalizeOpenWorld` |
| 동네 편집 | 정류장·회사·담당자 이름, 버스 번호, 추가 연습 | `custom.stops`, `routes`, `companies`, `people`, `levels` | 보통~높음: 실제 이름을 입력하면 개인정보가 될 수 있음 | `src/engine/customData.js`: `normalizeCustom`; `src/teacher/Editor.jsx`: `Editor` |
| 교실 공통 설정 | PIN·복구 번호 해시, 최대 음량, 학생 선택 허용 | `device.pinHash`, `recoveryHash`, `maxVolume`, `studentChoice` | 높음: 잠금 관련 값 | `src/engine/records.js`: `createDefaultState`, `migrate`; `src/engine/teacherLock.js`: `setPin` |
| 저장 형식·현재 학생 | 버전 2, 선택 학생 ID | `schemaVersion`, `activeStudentId` | 보통: 마지막 사용자 식별 | `src/engine/records.js`: `SCHEMA_VERSION`, `migrate`; `src/storage/useAppState.jsx`: `selectStudent` |

캐릭터 저장은 변경 중입니다. 현재 정규화 함수는 예전 `characterId`를 `avatar` 선택값으로 옮깁니다.
화면 전체의 전환 완료 여부는 별도로 확인해야 합니다. (`src/engine/records.js`: `normalizeStudent`, `src/engine/avatar.js`: `presetAvatar`)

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

## 4. 접근 통제

선생님 메뉴 경로는 `잠시 쉬기 → 선생님 설정 1.5초 길게 누르기 → PIN`입니다.
메뉴를 닫고 다시 들어갈 때도 게이트를 거칩니다. (`src/ui/PauseOverlay.jsx`: `HOLD_MS`, `HoldButton`; `src/App.jsx`: `Shell`의 `onTeacher`, `TeacherGate` 연결)

| 상황 | 현재 동작 | 근거 |
| --- | --- | --- |
| 처음 기기 설정 | PIN이 없으면 누구든 생성 화면에 들어갈 수 있음. 4자리 두 번 입력, 반복·연속 숫자 거절 | `src/teacher/TeacherGate.jsx`: `TeacherGate`, `finish`; `src/engine/teacherLock.js`: `isWeakPin` |
| PIN 분실 | 6자리 복구 번호를 생성 때 한 번 표시. 맞으면 새 PIN 생성 | `src/teacher/TeacherGate.jsx`: `finish`; `src/engine/teacherLock.js`: `makeRecoveryCode`, `checkRecovery` |
| 틀린 입력 | PIN·복구 번호 5회 실패 후 30초 대기. 새로고침하면 대기 상태 초기화 | `src/engine/teacherLock.js`: `registerAttempt`; `src/teacher/TeacherGate.jsx`: 모듈 변수 `lockState` |
| 학생 바꾸기 | 별도 인증 없이 학생 목록에서 선택 가능 | `src/scenes/StudentSelect.jsx`: `StudentSelect`; `src/ui/PauseOverlay.jsx`: `PauseOverlay` |
| 상세 기록·내보내기 | 선생님 설정 안에 최근 기록·CBM·백업 제공 | `src/teacher/Settings.jsx`: `Settings`; `src/teacher/CbmChart.jsx`: `CbmChart` |
| 다른 학생의 정보 | 그 학생을 선택하면 오늘 연습·출근 카드·해금 진행과 허용된 오픈월드를 사용할 수 있음. 상세 기록함은 메뉴 잠금 뒤에 있음 | `src/scenes/home/PracticeHome.jsx`: `PracticeHome`; `src/App.jsx`: `Shell`; `src/scenes/StudentSelect.jsx`: `StudentSelect` |

학생별 저장 분리는 신원 확인이 아닙니다. 다른 학생 이름으로 연습하면 그 학생의 기록·진행에 반영될 수 있습니다. (`src/App.jsx`: `finishPractice`, `finishOwDay`)
공용 브라우저의 개발자 도구나 같은 사이트에서 실행되는 코드는 저장값을 읽거나 바꿀 수 있습니다. PIN은 저장 내용을 암호화하지 않습니다. (`src/storage/localStore.js`: `loadState`, `saveState`; `src/engine/teacherLock.js`: `hashCode`)
PIN 해시는 간단한 32비트 반복 계산이고, 개별 무작위 소금값이나 강한 비밀번호 해시 처리가 없습니다. 복구 번호 생성도 `Math.random`을 씁니다. 강한 보안 잠금으로 설명하면 안 됩니다. (`src/engine/teacherLock.js`: `hashCode`, `makeRecoveryCode`)
설정을 열어 둔 채 자리를 비웠을 때 자동으로 닫는 시간 제한은 확인되지 않았습니다. (`src/App.jsx`: `settingsOpen`, `src/teacher/Settings.jsx`: `Settings`)

## 5. 백업·복원·삭제

### JSON 백업·복원

- 파일명은 `haessal-backup-YYYY-MM-DD.json`입니다. 내용은 `{ app, exportedAt, schemaVersion, state }`이고 `app`은 `haessal-commute-v3`입니다. (`src/engine/records.js`: `makeBackup`, `backupFileName`)
- 전체 `state`를 넣으므로 모든 학생·기록·이어하기·편집값과 PIN·복구 번호의 해시도 들어갑니다. 파일 암호화는 없습니다. (`src/engine/records.js`: `makeBackup`, `src/storage/backup.js`: `downloadBackup`)
- 파일을 고르면 읽고 검사한 뒤 학생 수·기록 수·백업 날짜를 표시합니다. `백업으로 바꾸기`를 눌러야 교체됩니다. 합치기가 아니라 교체입니다. (`src/teacher/Settings.jsx`: `Settings`의 `pending`, `replaceState` 연결)
- 복원 시 현재 기기의 PIN·복구 해시는 유지하고 선택 학생은 해제합니다. 나머지 기기 설정은 백업 내용에서 옵니다. (`src/storage/useAppState.jsx`: `replaceState`)
- 읽기·JSON 문법 오류는 오류 문구로 처리합니다. 앱 식별자가 다르거나 `state`가 없으면 거절합니다. 확장자 선택 제한 자체는 내용 검증이 아닙니다. (`src/storage/backup.js`: `readBackupFile`, `src/engine/records.js`: `readBackup`, `src/teacher/Settings.jsx`: 파일 input)
- 학생 별명 길이·설정 범위를 보정하고, 중복 학생 ID와 없는 학생의 기록·이어하기를 거릅니다. 새 버전 데이터도 아는 부분을 읽습니다. (`src/engine/records.js`: `normalizeStudent`, `migrate`)
- 기록은 학생 ID와 객체 여부 위주로 거릅니다. 이어하기 내부도 정밀 검증하지 않습니다. 이어하기 사용 때는 데이터 버전·장면 번호 일부를 확인합니다. (`src/engine/records.js`: `migrate`, `loadCheckpoint`)

### CSV와 보관 기간

CSV는 선택한 학생의 연습 기록입니다. 날짜·시각(한국 시각), 별명, 연습·단계·지원 수준·회사, 점수, 무오류·CBM·제외 표시, 영역 점수를 담습니다.
CBM 화면에 있지만 CSV에는 전달받은 그 학생의 전체 기록이 들어갑니다. 제외한 기록도 표시를 붙여 내보냅니다.
파일명에도 별명이 들어갑니다. CSV는 전체 복원용이 아닙니다. (`src/teacher/Settings.jsx`: `CbmChart`에 넘기는 `records`; `src/teacher/CbmChart.jsx`: `downloadCsv`; `src/engine/cbm.js`: `recordsToCsv`)

새 기록 추가 때 학생당 최근 300판으로 줄입니다. 날짜에 따른 자동 만료는 없습니다. 백업 가져오기에는 같은 300판 제한이 적용되지 않습니다. (`src/engine/records.js`: `addRecord`, `migrate`)
오픈월드는 별도 상태입니다. 정규화 시 주간 기록 5개·면접 10개·출근 기록 30개로 자르지만, 다른 진행값 전체의 보관 기한은 없습니다. (`src/engine/openWorld.js`: `normalizeOpenWorld`)

### 삭제와 기기 교체

`기록에서 제외`는 삭제가 아닙니다. `excluded`만 바꾸고 기록은 남깁니다. (`src/engine/records.js`: `setRecordExcluded`)
판을 마치면 해당 학생의 이어하기를 지웁니다. 연습 과제가 바뀌면 그 학생의 이어하기를, 동네 편집값을 저장하면 전체 이어하기를 지웁니다. (`src/App.jsx`: `finishPractice`, `finishOwDay`; `src/engine/records.js`: `setAssignment`; `src/storage/useAppState.jsx`: `setCustom`)
학생 삭제·졸업 일괄 삭제·기록 영구 삭제 버튼은 확인되지 않았습니다. 별명만 바꾸어 다음 학생에게 넘기면 기존 기록이 남습니다. (`src/teacher/Settings.jsx`: 별명 수정; `src/engine/records.js`: `updateStudent`, `addStudent`, `setRecordExcluded`)
브라우저에서 해당 사이트의 저장 데이터를 지우고 앱을 다시 열면 기본 학생부터 시작하며, 저장된 PIN도 없어집니다. 다운로드한 백업·CSV는 별도로 남을 수 있습니다. (`src/storage/localStore.js`: `loadState`; `src/engine/records.js`: `createDefaultState`; `src/storage/backup.js`: `downloadBackup`)
저장 실패 때 메모리에 남은 값은 새로고침 후 잃을 수 있습니다. 경고는 현재 선생님 설정 안에 있습니다. (`src/storage/localStore.js`: `saveState`; `src/teacher/Settings.jsx`: `persistent` 경고)

## 6. 위협 모델: 공용 교실 기기

가능성·영향은 사용 환경을 가정한 정성 판단입니다. 실제 사고 빈도를 측정한 값이 아닙니다.

| 위협 | 가능성 | 영향 | 지금 대책 | 빈틈·근거 |
| --- | --- | --- | --- | --- |
| 다른 학생 이름으로 사용 | 높음 | 기록 혼동·학습 상태 노출 | 상세 기록함은 교사 게이트 뒤 | 학생 선택 인증 없음. `src/scenes/StudentSelect.jsx`: `StudentSelect`, `src/App.jsx`: `finishPractice` |
| 설정을 열어 둔 자리 사용 | 보통 | 모든 학생 정보·백업 접근 | 다시 들어갈 때 PIN | 열린 설정 자동 잠금 없음. `src/App.jsx`: `settingsOpen`, `src/teacher/Settings.jsx`: `Settings` |
| PIN 추측·저장값 수정 | 보통 | 교사 메뉴 우회·기록 변조 | 쉬운 번호 거절, 5회 후 대기 | 새로고침으로 대기 초기화, 단순 해시, 평문 저장. `src/teacher/TeacherGate.jsx`: `lockState`; `src/engine/teacherLock.js`: `hashCode`; `src/storage/localStore.js`: `saveState` |
| 내려받은 백업·CSV 유출 | 보통 | 여러 학생 평가·생활 정보 노출 | 내보내기는 교사 메뉴 | 암호화·내보낸 파일 회수 없음. `src/storage/backup.js`: `downloadBackup`, `src/teacher/CbmChart.jsx`: `downloadCsv` |
| 잘못된·큰 백업 복원 | 보통 | 기록 교체·화면 중단·메모리 부담 | JSON 오류 처리·앱 ID 검사·확인 버튼 | 파일 크기·기록 내부 검증 부족. `src/storage/backup.js`: `readBackupFile`, `src/engine/records.js`: `readBackup`, `migrate` |
| CSV를 표 계산 앱에서 열기 | 보통 | 별명 등이 수식으로 해석될 수 있음 | 쉼표·따옴표·줄바꿈 이스케이프 | `=`, `+`, `-`, `@` 등 시작값 무력화 없음. `src/engine/cbm.js`: `csvCell` |
| 저장소 삭제·용량 초과·손상 | 보통 | 기록·설정·PIN 손실 | 수동 백업·저장 실패 경고 | 손상 원본 보존·자동 복구 없음. `src/storage/localStore.js`: `loadState`, `saveState` |
| 온라인 음성 서비스 사용 | 기기별 불확실 | 별명·안내 글의 외부 처리 가능 | 로컬 한국어 음성 우선 | 로컬 전용 제한 없음. `src/ui/speechCore.js`: `pickKoreanVoice` |

## 7. 앱스토어 출시 체크리스트

아래는 현재 코드에 맞춘 작성 초안입니다. 실제 스토어 양식의 분류·최종 앱의 SDK·기기 음성 동작을 확인한 뒤 제출해야 합니다.
스토어 규정 충족이나 심사 통과를 판정한 문서는 아닙니다. (`package.json`, `index.html`, `src/main.jsx`: 현재 웹 앱 구성)

### 개인정보 처리방침에 넣을 내용 초안

| 주제 | 설명 초안 | 코드 근거·남은 확인 |
| --- | --- | --- |
| 처리 항목 | 별명·학생 ID·캐릭터 선택, 지원·감각·시간 설정, 생활 루틴, 연습 과제·점수·오류·도움 기록, 이어하기, 오픈월드 진행, 교실 편집값, PIN 관련 해시를 기기에 저장합니다. | `src/engine/records.js`: `normalizeStudent`, `migrate`; `src/engine/openWorld.js`: `normalizeOpenWorld` |
| 목적 | 학생별 출근 연습, 이어하기, 지원 조절, 교사의 성장 확인과 백업에 사용합니다. | `src/App.jsx`: `WithStudentSettings`, `finishPractice`; `src/teacher/Settings.jsx`: `Settings` |
| 보관 | 같은 브라우저에 보관합니다. 새 기록은 학생당 최근 300판으로 정리합니다. 별도 기간 만료는 없습니다. | `src/storage/localStore.js`: `saveState`; `src/engine/records.js`: `addRecord`, `migrate` |
| 제3자 제공 없음의 범위 | 현재 앱 코드에는 개발자 서버로 기록을 보내거나 제3자에게 자동 제공하는 기능이 발견되지 않았습니다. 교사가 직접 파일을 내보낼 수 있습니다. 음성 서비스의 외부 처리는 별도 확인 중입니다. | `src/storage/localStore.js`, `src/storage/backup.js`; `src/ui/useSpeech.jsx`: `play` |
| 아동·지원이 필요한 학습자 | 별명을 사용하고 꼭 필요한 루틴만 입력하도록 안내합니다. 현재 나이 확인·보호자 확인·동의 이력 저장 기능은 확인되지 않았습니다. 아동에게 배포할 때의 설명·운영 절차는 빈틈으로 남깁니다. | `src/teacher/Settings.jsx`: `Settings`; `src/engine/records.js`: `normalizeStudent` |
| 삭제·문의 | 현재 앱 안의 학생별 삭제는 미구현입니다. 사이트 저장 데이터 삭제는 전체 학생·PIN에 영향을 줍니다. 운영자 연락처·삭제 요청 절차는 정해야 합니다. | `src/storage/localStore.js`: `loadState`; `src/engine/records.js`: `createDefaultState`; `src/teacher/Settings.jsx` |

### 스토어 ‘데이터 안전’ 답변 초안

| 질문 성격 | 현재 답변 초안 | 제출 전 조건·근거 |
| --- | --- | --- |
| 개발자 서버로 데이터 수집·전송 | 현재 소스에서 학생 기록의 서버 전송은 확인되지 않음 | 최종 앱 SDK·배포 환경 확인. `src/storage/localStore.js`, `src/main.jsx`, `package.json` |
| 제3자 공유 | 앱 자체 자동 공유는 확인되지 않음. 사용자가 파일을 내보낼 수 있음 | 음성 서비스까지 확인한 뒤 양식의 공유 정의에 맞춰 판단. `src/storage/backup.js`: `downloadBackup`; `src/ui/speechCore.js`: `pickKoreanVoice` |
| 기기에서 처리하는 정보 | 학생 구분·교육 수행·생활 루틴·지원 설정 등 위 표의 항목 | 저장을 곧바로 스토어의 ‘수집’으로 단정하지 않기. `src/engine/records.js`: `migrate` |
| 광고·사용자 추적 | 현재 분석·광고·추적 연결은 발견되지 않음 | 출시 포장 후 재검사. `src/main.jsx`, `src/App.jsx`, `index.html`, `package.json` |
| 계정 생성·삭제 | 앱 내 서버 계정은 없음. 학생 프로필 삭제 기능은 별도 미구현 | 두 개념을 구분해 작성. `src/engine/records.js`: `addStudent`; `src/teacher/Settings.jsx`: `Settings` |
| 전송 암호화 | 현재 학생 기록 전송 경로가 없어 해당 경로의 암호화를 평가할 수 없음 | HTTPS 배포·음성 처리 조건 미확인. `vite.config.js`, `src/ui/useSpeech.jsx`: `speakTTS` |
| 마이크·위치·연락처 권한 | 현재 소스에서 해당 권한 요청은 발견되지 않음 | 최종 네이티브 권한 목록 확인. `src/scenes/openWorld/OwInterview.jsx`: `OralRun`; `src/main.jsx` |

## 8. 빈틈(해야 할 일)

| 우선순위 | 해야 할 일 | 확인 근거 |
| --- | --- | --- |
| 높음 | 학생 삭제 때 설정·기록·이어하기·오픈월드를 함께 지우는 기능과 졸업 절차 만들기. 내보낸 파일 삭제 안내도 제공하기 | `src/engine/records.js`: `addStudent`, `updateStudent`, `setRecordExcluded`; `src/teacher/Settings.jsx`: 학생 관리에 삭제 없음 |
| 높음 | 공용 기기에서 다른 학생 선택·사용을 어떻게 통제할지 정하기. 열린 선생님 화면의 자동 잠금 추가하기 | `src/scenes/StudentSelect.jsx:28`, `StudentSelect`; `src/App.jsx:137`, `Shell` |
| 높음 | PIN을 강한 개인정보 보호라고 안내하지 않기. 기기·브라우저 관리와 저장·백업 보호 방식을 출시 환경에서 정하기 | `src/engine/teacherLock.js:10`, `hashCode`; `src/storage/localStore.js:45`, `saveState`; `src/teacher/TeacherGate.jsx:13`, `lockState` |
| 높음 | 온라인 음성 여부를 기기에서 확인하고, 필요하면 로컬 음성 전용 또는 자막 전용 선택 제공하기 | `src/ui/speechCore.js`: `pickKoreanVoice`; `src/scenes/StudentSelect.jsx`: 별명을 넣는 `speech.say` |
| 높음 | 백업 파일 크기·state 형태·기록·이어하기 내부를 검증하고, 교체 전 원본 보존하기. 보정 경고도 보여 주기 | `src/storage/backup.js:19`, `readBackupFile`; `src/engine/records.js`: `readBackup`, `migrate`; `src/teacher/Settings.jsx`: `pending.problems` 표시 없음 |
| 높음 | 손상된 저장 JSON을 조용히 새 상태로 덮어쓰지 않도록 원본 보존·복구 안내 만들기 | `src/storage/localStore.js:30`, `loadState`; `src/storage/useAppState.jsx`: 상태 변경 후 `saveState` |
| 높음 | CSV의 수식 시작 문자를 무력화하기. 별명 `=1+1`이 그대로 나오는 것을 순수 함수 호출로 확인함 | `src/engine/cbm.js:273`, `csvCell`, `recordsToCsv` |
| 보통 | 저장 실패 경고를 교사 메뉴 밖에서도 교사가 알아볼 수 있게 하고, 백업 성공·복원 점검 안내 보강하기 | `src/teacher/Settings.jsx`: `persistent` 경고; `src/storage/backup.js`: `downloadBackup` |
| 보통 | 가져오기에도 기록 수·보관 정책 적용하기. 현재 301개 기록 백업이 301개로 복원되는 것을 함수 호출로 확인함 | `src/engine/records.js`: `migrate`, `addRecord`, `readBackup` |
| 보통 | 개인정보 안내·운영자 연락처·아동 배포 절차를 정하고, 출시 포장의 SDK·권한·음성·OS 백업을 검사하기 | `src/main.jsx`, `index.html`, `package.json`에는 출시 포장 정책이 드러나지 않음 |
| 낮음 | PWA·오프라인 지원 범위를 결정하고 실제 manifest·캐시·삭제 정책과 안내를 맞추기 | `docs/v3/ARCHITECTURE.md`: PWA 계획; `src/main.jsx`, `index.html`, `vite.config.js`: 등록 확인 안 됨 |

### 가장 중요한 빈틈 5줄

1. [높음] 졸업·학생 삭제 기능이 없어 기록이 남습니다. (`src/teacher/Settings.jsx`, `src/engine/records.js`: `updateStudent`)
2. [높음] 다른 학생 선택과 열린 교사 화면을 통한 접근을 보완해야 합니다. (`src/scenes/StudentSelect.jsx`: `StudentSelect`; `src/App.jsx`: `settingsOpen`)
3. [높음] PIN·평문 백업은 강한 데이터 보호가 아니며, CSV 수식 방어도 없습니다. (`src/engine/teacherLock.js`: `hashCode`; `src/storage/backup.js`: `downloadBackup`; `src/engine/cbm.js`: `csvCell`)
4. [높음] 복원 검증과 손상 원본 보존을 보강해야 합니다. (`src/engine/records.js`: `readBackup`, `migrate`; `src/storage/localStore.js`: `loadState`)
5. [높음] 온라인 음성의 외부 처리 여부를 확인한 뒤 개인정보·스토어 답변을 확정해야 합니다. (`src/ui/speechCore.js`: `pickKoreanVoice`; `src/ui/useSpeech.jsx`: `play`)

---
## 문서 2: DESIGN.md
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

