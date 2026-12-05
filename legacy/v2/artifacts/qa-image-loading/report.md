# 실제 브라우저 이미지 로딩 QA

## 원인

첨부 QA 상태를 재현했을 때 JSX 경로는 올바르게 보였지만 모든 이미지의 `naturalWidth`와 `naturalHeight`가 0이었다. 같은 URL을 직접 요청하자 서버 연결 거부가 발생했다. 이전 QA용 개발 서버가 120초 제한으로 종료된 뒤 이미지를 요청한 것이 직접 원인이었다.

개발 서버를 장시간 실행한 뒤 같은 경로를 다시 요청했을 때 모든 대상 파일이 HTTP 200 `image/png`으로 응답했고 실제 브라우저에서 정상 디코딩되었다.

## 경로 및 파일 대조

| 대상 | JSX 경로 | 실제 파일 | 결과 |
| --- | --- | --- | --- |
| BusStop 장면 | `/images/scenes/bus-stop-clean-v1.png` | `public/images/scenes/bus-stop-clean-v1.png` | 일치 |
| BusRide 장면 | `/images/scenes/bus-ride-clean-v1.png` | `public/images/scenes/bus-ride-clean-v1.png` | 일치 |
| MorningPrep 장면 | `/images/scenes/morning-prep-clean-v1.png` | `public/images/scenes/morning-prep-clean-v1.png` | 일치 |
| DestinationMap 장면 | `/images/scenes/destination-map-clean-v1.png` | `public/images/scenes/destination-map-clean-v1.png` | 일치 |
| 안내 로봇 | `/images/mascot/ai_robot_guide_clean-v1.png` | `public/images/mascot/ai_robot_guide_clean-v1.png` | 일치 |
| 학생 1 | `/images/characters/student_01_energetic_boy.png` | `public/images/characters/student_01_energetic_boy.png` | 일치 |
| 학생 2 | `/images/characters/student_02_calm_boy.png` | `public/images/characters/student_02_calm_boy.png` | 일치 |
| 학생 3 | `/images/characters/student_03_confident_boy.png` | `public/images/characters/student_03_confident_boy.png` | 일치 |
| 학생 4 | `/images/characters/student_04_relaxed_boy.png` | `public/images/characters/student_04_relaxed_boy.png` | 일치 |
| 학생 5 | `/images/characters/student_05_shy_girl.png` | `public/images/characters/student_05_shy_girl.png` | 일치 |

- 잘못된 `public/images/...` JSX 경로: 0개
- 실제 존재하지 않는 대상 파일: 0개
- 대소문자, 하이픈, 공백, 확장자, `-v1` 접미사 불일치: 0개
- PNG 파일 서명 및 로컬 디코딩 실패: 0개

## 수정

`SafeImage` 컴포넌트를 추가하고 네 화면의 장면, 학생, 안내 로봇 이미지에 적용했다.

- 로딩 실패 시 깨진 이미지 아이콘과 대체 텍스트를 표시하지 않는다.
- 장면 이미지 실패 시 화면별 밝은 CSS 그라데이션을 표시한다.
- 학생과 로봇 이미지 실패 시 의미가 분명한 시각적 fallback을 표시한다.
- 이미지 경로가 바뀌면 실패 상태를 초기화하고 다시 로딩한다.

## 실제 브라우저 검증

- 뷰포트: 1920×1080
- BusStop: 장면 1672×941, 학생 1024×1536, 로봇 1254×1254 디코딩
- BusRide: 장면 1672×941, 학생 1024×1536, 로봇 1254×1254 디코딩
- MorningPrep: 장면 1672×941, 학생 1024×1536, 로봇 1254×1254 디코딩
- DestinationMap: 장면 1672×941, 학생 1024×1536, 로봇 1254×1254 디코딩
- 네 화면의 깨진 이미지: 0개
- 대상 10개 파일 HTTP 404: 0개
- 대상 10개 파일 HTTP 200: 10개
- 이미지 decode 오류: 0개
- console warning/error: 0개
- BusStop → BusRide → DestinationMap 흐름: 통과
- MorningPrep 및 아침 준비 4/4: 통과
- `npm.cmd run build`: 성공

디자인 점수는 이번 작업에서 다시 산정하지 않았다.

## 스크린샷

- `bus-stop/actual-browser-1920x1080.png`
- `bus-ride/actual-browser-1920x1080.png`
- `morning-prep/actual-browser-1920x1080.png`
- `destination-map/actual-browser-1920x1080.png`
