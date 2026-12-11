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
