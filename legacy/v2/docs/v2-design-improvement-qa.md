# V2 디자인 개선 브라우저 QA

검증일: 2026-07-30  
검증 기준: `http://127.0.0.1:4173/` 실제 사용자 브라우저

## 결과

- 1920×1080 핵심 화면 캡처: 19개
- 1366×768 반응형 캡처: 2개
- 가·나·다 입력 화면 추가 확인: 완료
- 실제 로컬 서버 이미지 요청: 78건
- 이미지 404: 0건
- 래스터 디코드 오류: 0건
- SVG 파싱 오류: 0건
- 브라우저 콘솔 오류: 0건
- 자동 테스트: 8개 통과
- `npm run build`: 성공
- Git commit, push, 배포: 수행하지 않음

## 1920×1080 화면별 캡처

| 번호 | 화면 | 캡처 |
| --- | --- | --- |
| 01 | StartScreen | `artifacts/design-qa/final-1920/01-start.png` |
| 02 | StudentSelect | `artifacts/design-qa/final-1920/02-student-select.png` |
| 03 | CommuteInfo | `artifacts/design-qa/final-1920/03-commute-info.png` |
| 04 | AIPlanInput | `artifacts/design-qa/final-1920/04-ai-plan-input.png` |
| 05 | AIPlanResult | `artifacts/design-qa/final-1920/05-ai-plan-result.png` |
| 06 | EveningPreparation | `artifacts/design-qa/final-1920/06-evening-preparation.png` |
| 07 | EveningBagCheck | `artifacts/design-qa/final-1920/07-evening-bag.png` |
| 08 | AlarmSetup | `artifacts/design-qa/final-1920/08-alarm-setup.png` |
| 09 | SleepScene | `artifacts/design-qa/final-1920/09-sleep-scene.png` |
| 10 | WakeUpScene | `artifacts/design-qa/final-1920/10-wake-up.png` |
| 11 | MorningPrep | `artifacts/design-qa/final-1920/11-morning-prep.png` |
| 12 | BagPacking | `artifacts/design-qa/final-1920/12-bag-packing.png` |
| 13 | CommuteScreen | `artifacts/design-qa/final-1920/13-commute-direction.png` |
| 14 | BusStop | `artifacts/design-qa/final-1920/14-bus-stop.png` |
| 15 | BusRide | `artifacts/design-qa/final-1920/15-bus-ride.png` |
| 16 | DestinationMap | `artifacts/design-qa/final-1920/16-destination-map.png` |
| 17 | ResultCutscene | `artifacts/design-qa/final-1920/17-result-cutscene.png` |
| 18 | ResultScreen | `artifacts/design-qa/final-1920/18-result-screen.png` |
| 19 | TeacherReport | `artifacts/design-qa/final-1920/19-teacher-report.png` |

교사용 설정은 `artifacts/design-qa/final-1920/20-teacher-settings.png`에서 별도로 확인했다.

## 추가 반응형·수준별 캡처

- `artifacts/design-qa/final-1366/18-result-screen.png`
- `artifacts/design-qa/final-1366/19-teacher-report.png`
- `artifacts/design-qa/levels/ai-plan-input-ga.png`
- `artifacts/design-qa/levels/ai-plan-input-na.png`
- 다 수준: `artifacts/design-qa/final-1920/04-ai-plan-input.png`

## 확인한 핵심 동작

- 기존 `CORE_SCREEN_FLOW` 순서를 유지했다.
- 단순 선택은 시간을 증가시키지 않고 실제 걷기·대기·버스 이동·목적지 이동만 시간을 증가시켰다.
- 아침 활동 4개만 유지했고 스마트폰 활동을 추가하지 않았다.
- 학생 선택부터 잠옷·출근복·버스 착석 포즈가 같은 학생으로 이어졌다.
- 버스 정류장 → 버스 탑승 → 목표 정류장 하차 → 목적지 도착 흐름이 정상 완료됐다.
- 결과 판정은 실제 도착 시각과 최종 행동 완료 여부를 사용했다.
- 교사용 리포트의 상세 행동 로그만 내부 스크롤을 사용했다.
