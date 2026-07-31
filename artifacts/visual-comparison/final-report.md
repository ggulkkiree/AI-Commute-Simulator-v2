# 출근 시뮬레이터 화면 개선 최종 보고서

## 결과

| 화면 | 점수 | 핵심 결과 |
| --- | ---: | --- |
| BusStop | 92/100 | 실제 버스 번호와 대기 흐름을 장면 안의 표시판·버튼에 연결 |
| BusRide | 92/100 | 정류장 진행 상태와 실제 하차벨을 버스 내부 장면에 통합 |
| MorningPrep | 93/100 | 4개 준비 활동, 선택 학생, 완료 상태를 참고 화면 구조로 재구성 |
| DestinationMap | 94/100 | 지도 위 실제 목적지 버튼과 현재 위치, 선택 학생을 통합 |
| **평균** | **92.75/100** | 네 화면 모두 목표 점수 90점 이상 |

## 변경 파일

- `src/screens/BusStop.jsx`
- `src/screens/BusRide.jsx`
- `src/screens/MorningPrep.jsx`
- `src/screens/DestinationMap.jsx`
- `public/images/scenes/bus-stop-clean-v1.png`
- `public/images/scenes/bus-ride-clean-v1.png`
- `public/images/scenes/morning-prep-clean-v1.png`
- `public/images/scenes/destination-map-clean-v1.png`
- `public/images/mascot/ai_robot_guide_clean-v1.png`

기존 상태 관리, 화면 전환, 학생 선택, 버스·정류장·목적지 데이터는 유지했다. 참고 이미지는 분석과 비교에만 사용했으며 제품 코드에서 전체 참고 이미지를 배경으로 불러오지 않는다.

## 반복 개선 기록

각 화면에서 기준 캡처, 1차 구조 재구성, 2차 위치·크기 조정, 3차 실제 상태 흐름 검증을 완료했다. 화면별 상세 기록은 각 폴더의 `analysis.md`에 있다.

## 검증

- `npm.cmd run build`: 성공, Vite 7.3.6에서 67개 모듈 변환
- 1920×1080 레이아웃: 네 대상 화면 모두 문서 크기와 뷰포트 크기가 일치하며 넘침 없음
- 전체 흐름: 아침 준비 4/4 → 필수 가방 4개 → 버스 999 → 119 → 200 → 중앙시장 → 본앤하이리 앞 → 회사 선택 → 도착 장면 통과
- 접근성: 실제 `button` 요소, 상태별 `aria-pressed`/비활성화, 키보드 포커스 외곽선 확인
- 브라우저 콘솔: warning 0, error 0
- 정적 검사: `git diff --check` 통과, 제품 코드에서 참고 이미지 직접 사용·디버그 코드 없음

## 비교 산출물

각 화면 폴더에는 `reference.png`, `initial.png`, 반복 캡처, `final.png`, `overlay.png`, `diff.png`, `analysis.md`가 있다.

- `artifacts/visual-comparison/bus-stop/`
- `artifacts/visual-comparison/bus-ride/`
- `artifacts/visual-comparison/morning-prep/`
- `artifacts/visual-comparison/destination-map/`

## 남은 차이와 제한

- 선택 학생 원본 스프라이트의 자세가 참고 화면 속 고정 인물의 자세와 다르다.
- 재구성한 장면의 작은 소품·도로·좌석 질감은 참고 이미지와 완전히 동일하지 않다.
- 시나리오에는 아침 준비 항목이 4개이므로 참고 화면의 5개 타일 대신 2×2 구성을 사용했다.
- 지도 마커는 접근 가능한 HTML 버튼과 이모지 건물 기호로 만들었기 때문에 참고 화면의 회화식 건물 그림과 차이가 있다.
- 브라우저의 실제 레이아웃 뷰포트는 1920×1080으로 검증했지만, 인앱 캡처 표면이 PNG를 축소해 저장하므로 비교용 `final.png`는 동일 레이아웃의 축소된 16:9 래스터다.

커밋, 푸시, 배포는 수행하지 않았다.
