전반적으로 순수 함수 설계가 깔끔하고, 종점 하차 전용 제외·함정 정류장 순서·행선판 동일 함정(152/510)까지 도메인 의도가 잘 녹아 있습니다. 요청하신 4가지 질문에 맞춰 검토 결과를 정리했습니다.

---

## 1. 실제 한국 시내버스와의 차이점 및 안내 문구 예시

### ① 버스 안 전광판(`display`) — **실제와 다른 부분**
* **종점일 때 `nextStop: '종점'`**
  * 현재 `bakery-front-a` 출발 시 `{ thisStop: '햇살마을', nextStop: '종점' }`이 됩니다.
  * 이미 `thisStop`이 종점(`햇살마을`)인데 `다음 정류장: 종점`이라고 뜨면 **“햇살마을 다음에 종점이라는 정류장이 하나 더 있나?”** 하고 오해하기 쉽습니다.
  * 실제 전광판처럼 `display: { thisStop: '햇살마을', nextStop: null }`로 두고, UI에서 `isLast`일 때 `이번 정류장: 햇살마을 (종점)` / `다음 정류장: 없음(또는 미표시)`로 그리는 편이 맞습니다.

### ② 버스 안내 방송(`speech`)
* **일반 정류장**: `"이번 정류장은 ○○입니다. 다음 정류장은 △△입니다."` — 실제 서울/수도권 시내버스 표준 말투와 거의 일치합니다.
* **종점 안내**: `"모두 내려 주세요."`는 학습용으로 짧아 인지 부담이 적은 장점이 있지만, 실제 버스 말투에 가깝게 하려면 아래처럼 다듬을 수 있습니다.
  * 현실형: `"이번 정류장은 햇살마을, 종점입니다. 두고 내리시는 물건은 없는지 확인하시고 내려 주시기 바랍니다. 이용해 주셔서 감사합니다."`
  * 학습용(간결형): `"이번 정류장은 햇살마을, 종점입니다. 마지막 정류장이니 모두 내려 주세요."`
* **M3에서 쓸 만한 실제 안내 방송 예시**
  * **하차 벨 누른 후**: `"잠시 후 하차합니다."` / `"내리실 문은 뒷문입니다."`
  * **단말기 승·하차 태그**: `"승차입니다."` / `"환승입니다."` / `"하차입니다."` / `"카드를 한 번만 대 주세요."`
  * **안전·하차 주의**: `"버스가 완전히 멈춘 뒤에 일어나 내려 주세요."` / `"내리실 때 교통카드를 단말기에 대고 내려 주세요."`
  * **환승 정류장 안내(필요 시)**: `"이번 정류장은 중앙시장입니다. ○○ 방면 버스로 갈아타실 분은 이번 정류장에서 내리시기 바랍니다."`

### ③ 버스 앞 행선판(`headsignOf`), 정류장 방면(`towardLabel`), 고유번호(`formatArsId`)
* **고유번호(`11-104`)**: 서울특별시 버스 정류소 ARS 번호 표기(`구 코드 2자리-3자리`)와 정확히 일치합니다.
* **정류장 방면(`towardLabel`)**: 일반 정류장의 `중앙시장 방면`, 종점의 `종점(하차 전용)`은 실제 표지판과 잘 맞습니다. 기점은 보통 `기점 · 햇살마을 방면` 또는 `햇살마을 방면 (기점)` 모두 자연스럽습니다.
* **버스 앞 전광판(`headsignOf`)**: 실제 버스는 `기점 ↔ 종점`을 함께 띄워 초보자가 헷갈리는 경우가 많습니다. 지금처럼 종점만 보여 주는 단순화는 교육 목적에 잘 맞고, UI에서 `200  → 햇살마을` 또는 `햇살마을행`처럼 방향 표시만 덧붙이면 더 자연스럽습니다. (간선 `trunk`에 3자리 번호 200·152·510을 배정한 것도 서울 번호 체계와 잘 어울립니다.)

---

## 2. M2(공통 화면 틀)·M3(버스 장면)에서 추가로 필요한 엔진 함수

UI가 `world` 배열을 직접 순회하거나 계산하지 않도록 아래 함수를 엔진에 두는 것을 권장합니다.

1. **정류장 도착 안내(BIT) 계산 — `arrivalsAtStop(idx, stopId, minuteOfDay)`**
   * 각 `(routeId, direction)`별로 `etaMinutes`(n분 후 도착), `stopsAway`(몇 정류장 전), `status` (`'곧 도착'` / `'n분 후'` / `'기점 대기'`) 등을 계산.
   * **중요**: 랜덤 대신 **기점 출발 시각(배차 간격 기반) + 정류장까지의 누적 `rideMinutes`**처럼 결정론적으로 계산해야, “3분 기다리기”를 눌렀을 때 방금 3분 남았던 버스가 실제로 도착하는 일관성이 유지됩니다.
2. **목적지 대비 진행·오류 판정 — `tripStatus(idx, routeId, direction, currentStopId, targetStopId)`**
   * 현재 `goesFromTo`는 `true/false`만 반환해, **“아직 안 도착(n정류장 남음)” / “이번 정류장이 목적지” / “지나침(overshot)” / “이 노선이 안 서는 정류장(다른 노선·반대 방향)”**을 구분할 수 없습니다.
   * M3 하차 판정과 결과 피드백(루브릭 채점)에서 이 구분이 꼭 필요합니다.
3. **한 정류장 진행 헬퍼 — `advanceOneStop(idx, routeId, direction, currentStopId)`**
   * 다음 정류장 ID, 그 구간의 소요 시간(`segmentMinutes[i]`), 도착 안내 방송(`onboardAnnouncement`)을 한 번에 반환하면 M3 버스 주행 상태 관리가 단순해집니다.
4. **오류 복구용 정류장/노선 조회**
   * `acrossStreetStop(idx, stopId)`: 노선과 무관하게 길 건너편 정류장 정보 반환 (잘못 탔거나 반대편으로 건너가는 버튼 UI용).
   * `findDirectRoutes(idx, fromStopId, toStopId)`: 지금 내린 정류장에서 목적지로 바로 가는 버스 목록 (함정 정류장에 일찍 내렸을 때 대처 판정용).
5. **`routesAtStop` 반환값에 `busType` 포함 + 시각 포맷터**
   * 정류장 표지판·BIT에서 노선 번호 배지 색(간선 파랑/지선 초록 등)을 칠해야 하므로 `routesAtStop`이 `busType`을 같이 주는 편이 좋습니다.
   * M2 상단바 시계/지각 판정용 `formatTime(minuteOfDay)` (`485 → '08:05'`).

---

## 3. 놓친 경계 상황 및 잠재 버그

### 코드 버그·설계 허점
1. **`onboardAnnouncement`의 종점 `display.nextStop` 오류**
   * 종점 도착 안내인데 `display.nextStop`이 `'종점'`으로 들어가 중복·오해를 유발합니다.
2. **`onboardAnnouncement` 매개변수명 `currentStopId`의 혼동 위험**
   * 주석은 “지금 막 출발한 정류장”인데 변수명은 `currentStopId`입니다. M3에서 “방금 도착한 정류장”을 넘기면 안내 방송이 한 정류장씩 밀리는 버그가 나기 쉽습니다. `departedStopId`처럼 의도가 드러나는 이름이 안전합니다.
3. **`towardLabel`이 `s.isTerminal`에만 의존**
   * 어떤 정류장이 **A노선의 중간 정류장이면서 B노선의 기점/종점**인 경우(`isTerminal: false`) 기·종점 판정을 타지 못합니다.
   * 반대로 `isTerminal: true` 정류장에 **서지 않는 노선/방향**을 넘겨도 예외 없이 `s.toward ?? ''`를 조용히 반환합니다 (`nextStop`, `routeMapFrom`과 예외 정책 불일치).
   * `dir.stopIds.indexOf(stopId)`로 정차 여부와 위치(`0`, `length - 1`, 중간)를 먼저 확인하는 편이 정확합니다.
4. **`sameRouteAcrossStreet`가 반대 방향의 ‘종점(하차 전용)’을 걸러내지 못함**
   * `dir.stopIds.includes(s.pairStopId)`만 확인하므로, 건너편 정류장이 반대 방향의 마지막 정류장(하차 전용)이어도 탈 수 있는 것처럼 반환합니다. `routesAtStop`처럼 `i >= 0 && i < dir.stopIds.length - 1` 조건이 필요합니다.
5. **`routesAtStop`이 존재하지 않는 `stopId`를 검증하지 않음**
   * `getStop(idx, stopId)` 호출이 없어 오타가 난 `stopId`를 넘기면 에러 대신 조용히 `[]`를 반환합니다.
6. **`formatArsId`에 숫자(`11104`)나 `null`/`undefined`가 들어오면 크래시**
   * `/^\d{5}$/.test(11104)`는 암묵적 문자열 변환으로 `true`가 되지만, 바로 다음 `arsId.slice(0, 2)`에서 `TypeError`가 발생합니다. `typeof arsId === 'string'` 체크 또는 `String(arsId)` 변환이 필요합니다.
7. **`indexOf` 기반 탐색의 순환 노선 제약**
   * 모든 함수가 `indexOf`를 쓰므로 한 방향에 같은 정류장이 두 번 나오면(순환/회차 노선) 오작동합니다. 편도 비순환 노선만 지원한다면 `validateWorld`에 중복 정류장 금지 규칙이 있는지 확인하고 주석으로 전제를 남겨 두는 것이 좋습니다.

### 테스트에서 빠진 경계 케이스
* `onboardAnnouncement` 종점일 때 `last.display` 내용 검증.
* `headwayAt` 경계 시각: `6 * 60 + 59`(비첨두), `7 * 60`(첨두 시작), `8 * 60 + 59`(첨두 끝), `9 * 60`(비첨두 전환).
* `goesFromTo`·`stopsBetween`에서 출발=도착(`a === b`) 및 `stopsBetween`의 역방향/미정차 예외 테스트.
* `routesAtStop`에 존재하지 않는 `stopId` 전달 시 동작.
* `formatArsId`에 숫자/빈 문자열/`null` 전달 시 동작.

---

## 4. 우선 고칠 점 3가지

1. **`onboardAnnouncement` 종점 전광판 수정 및 매개변수 명확화**
   * 종점일 때 `display.nextStop`을 `null`(또는 빈 값)로 고쳐 “다음 정류장: 종점” 오표를 없애고, `currentStopId` → `departedStopId`로 바꿔 M3에서의 한 정류장 밀림 버그를 예방하세요.
2. **정류장·종점 검증 일관성 정리 (`towardLabel`, `sameRouteAcrossStreet`, `routesAtStop`) + `busType` 추가**
   * `towardLabel`은 `s.isTerminal` 대신 `dir.stopIds.indexOf(stopId)` 기준으로 판정(미정차 시 예외).
   * `sameRouteAcrossStreet`에서 반대 방향 종점 제외.
   * `routesAtStop`에 `getStop(idx, stopId)` 검증과 `busType` 필드 추가, `formatArsId` 비문자열 안전 처리.
3. **M2/M3 진입 전 핵심 누락 함수 2종 + 경계값 테스트 추가**
   * 정류장 BIT용 **결정론적 도착 예정 계산(`arrivalsAtStop`)**과, 버스 탑승·하차 피드백용 **목적지 대비 상태 판정(`tripStatus`: 남음/도착/지나침/미경유)**을 엔진에 추가하고, `headwayAt` 경계 시각·`last.display` 테스트를 보강해 두면 M2/M3 화면 작업이 훨씬 매끄러워집니다.
