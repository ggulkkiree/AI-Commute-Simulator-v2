코드에서 직접 확인한 **화면 글·음성·그림·정답·점수·시계가 실제 겪은 일과 어긋나는 문제 12가지**를 심각한 순서대로 정리했습니다. (`lateWhy`의 남은 빈틈은 5번에 포함했습니다.)

---

### 1. 안 늦은 날 연락 장면에서 회사 담당자를 고르면 "버스가 늦어져서 제시간에 도착할 것 같습니다"를 보내게 하고 만점·"실수 없이 해냈어요!"로 채점
- **파일:줄번호**: [contact.js](file:///C:/Users/user/Projects/AI-Commute-Simulator-v3/src/engine/contact.js#L39), [contact.js](file:///C:/Users/user/Projects/AI-Commute-Simulator-v3/src/engine/contact.js#L152-L154), [contact.js](file:///C:/Users/user/Projects/AI-Commute-Simulator-v3/src/engine/contact.js#L260-L286), [contact.js](file:///C:/Users/user/Projects/AI-Commute-Simulator-v3/src/engine/contact.js#L420-L431), [contact.js](file:///C:/Users/user/Projects/AI-Commute-Simulator-v3/src/engine/contact.js#L562-L589) / [ContactScene.jsx](file:///C:/Users/user/Projects/AI-Commute-Simulator-v3/src/scenes/home/ContactScene.jsx#L14), [ContactScene.jsx](file:///C:/Users/user/Projects/AI-Commute-Simulator-v3/src/scenes/home/ContactScene.jsx#L54-L56), [ContactScene.jsx](file:///C:/Users/user/Projects/AI-Commute-Simulator-v3/src/scenes/home/ContactScene.jsx#L118-L137)
- **어떻게 하면 생기는지**:
  1. `E4 Lv.3`(전광판 고장), `E8 Lv.2`(갑자기 비), `INT Lv.2·3`(여유 시간 덕분에 제시간) 등 `needsContact === false`(`lateMinutes === 0`)인 연락 장면에 들어간다.
  2. `'안 알려요'` 대신 회사 담당자(`target`)를 누른다(또는 엄마 등 다른 사람을 눌렀다가 `"회사 사람에게 알려요."` 안내를 듣고 담당자를 누른다).
  3. 문자 만들기(`compose`) 단계로 넘어가 문장을 완성해 보낸다.
- **화면에 나오는 말과 실제**:
  - **실제**: 안 늦는 날이므로 연락하지 않는 것이 정답이고, 버스 지연도 일어나지 않았다.
  - **화면·말·점수**: 휴대폰 상단에는 **`"안 늦어요"`**가 떠 있는데 `"왜 늦어요?"`라고 묻고, `lateFromIncidents` 기본값(`'버스 지연'`)과 `formatEta(0)`(`'제시간에'`)이 합쳐져 **`"○○님, 안녕하세요. 버스가 늦어져서 제시간에 도착할 것 같습니다. 죄송합니다."`**가 정답 문장이 된다. 보내고 나면 `fromContact`에 오류가 0건으로 남아 **별 3개·`"실수 없이 해냈어요!"`**가 나온다.
- **고치는 방법 한 줄**: `handleSelectContact`에서 `!state.needsContact`일 때는 어떤 연락처를 골라도 `compose`로 넘어가지 않고 `"오늘은 안 늦어서 연락하지 않아도 돼요."` 안내와 오답(`wrong_contact_unnecessary`)으로 처리한다.

---

### 2. `E2 Lv.3(늦잠 잔 날)`에서 아침 준비를 줄여 안 늦었는데(또는 이미 5분 지각 문자를 보냈는데) 연락 장면이 "15분쯤 늦어요"라고 거짓말함
- **파일:줄번호**: [practice.js](file:///C:/Users/user/Projects/AI-Commute-Simulator-v3/src/data/practice.js#L64-L65) / [homeE2.js](file:///C:/Users/user/Projects/AI-Commute-Simulator-v3/src/engine/homeE2.js#L76-L82), [homeE2.js](file:///C:/Users/user/Projects/AI-Commute-Simulator-v3/src/engine/homeE2.js#L158-L162), [homeE2.js](file:///C:/Users/user/Projects/AI-Commute-Simulator-v3/src/engine/homeE2.js#L187-L191), [homeE2.js](file:///C:/Users/user/Projects/AI-Commute-Simulator-v3/src/engine/homeE2.js#L210-L217) / [App.jsx](file:///C:/Users/user/Projects/AI-Commute-Simulator-v3/src/App.jsx#L842-L846) / [ContactScene.jsx](file:///C:/Users/user/Projects/AI-Commute-Simulator-v3/src/scenes/home/ContactScene.jsx#L31-L36)
- **어떻게 하면 생기는지**:
  1. 기본 학생 중 `s01·s03·s04·s05`(줄일 수 있는 루틴 20~30분 ≥ 15분)로 `E2 Lv.3`을 시작한다.
  2. `MorningScene`에서 `'빨리 준비해요'`를 골라 15분 이상 줄이고 제시간 출발(`leavingLateMin: 0`)로 마친다(여기서 `'회사에 알려요'`를 누르면 `"준비를 줄이면 안 늦어요."`라고 오답 처리된다).
  3. 날씨 보기 → 현관 준비물을 마치면 시퀀스에 고정된 `ContactScene`이 열린다. (`s02`처럼 줄일 시간이 10분뿐인 학생은 `MorningScene` 안에서 이미 **5분** 지각 문자를 보낸 뒤 `ContactScene`에 들어온다.)
- **화면에 나오는 말과 실제**:
  - **실제**: `s01·s03·s04·s05`는 준비를 줄여 **0분 지각(안 늦음)**이고, `s02`는 이미 **5분 지각** 문자를 보냈다. 심지어 직전 안내 카드의 HUD 시계도 정시 출발 시각(`rp.leaveHome + 0`)을 보여 준다.
  - **화면·말·점수**: `App.jsx`가 `morning` 요약을 넘기지 않고 `stopSeen`이 없어 `clockLate`가 `null`이 되므로, `ContactScene`은 `lateFromIncidents(['oversleep'])`의 **15분**을 그대로 써서 **`"15분쯤 늦어요. 누구에게 알릴까요?"`**라고 말하고 `'안 알려요'`를 치명적 오류(`contact_skipped`, 0점)로 채점한다.
- **고치는 방법 한 줄**: `App.jsx`에서 `morning` 요약의 `leavingLateMin`·`contactedCompany`를 반영해, 이미 `MorningScene`에서 연락했으면 `contact`를 건너뛰고 준비를 줄여 `leavingLateMin === 0`이면 `clockLate = 0`을 넘긴다.

---

### 3. `가` 수준에서 `E1`·`E2` 치명적 실수를 여러 번 하고 교정 안내를 받아도 힌트만 안 누르면 "실수 없이 해냈어요!" + 오픈월드 무오류 판 인정
- **파일:줄번호**: [homeE1.js](file:///C:/Users/user/Projects/AI-Commute-Simulator-v3/src/engine/homeE1.js#L23-L25), [homeE1.js](file:///C:/Users/user/Projects/AI-Commute-Simulator-v3/src/engine/homeE1.js#L241), [homeE1.js](file:///C:/Users/user/Projects/AI-Commute-Simulator-v3/src/engine/homeE1.js#L257-L261), [homeE1.js](file:///C:/Users/user/Projects/AI-Commute-Simulator-v3/src/engine/homeE1.js#L377-L384), [homeE1.js](file:///C:/Users/user/Projects/AI-Commute-Simulator-v3/src/engine/homeE1.js#L522), [homeE1.js](file:///C:/Users/user/Projects/AI-Commute-Simulator-v3/src/engine/homeE1.js#L539-L544) / [homeE2.js](file:///C:/Users/user/Projects/AI-Commute-Simulator-v3/src/engine/homeE2.js#L35-L53), [homeE2.js](file:///C:/Users/user/Projects/AI-Commute-Simulator-v3/src/engine/homeE2.js#L616-L657)
- **어떻게 하면 생기는지**:
  1. `가` 수준 학생으로 `E1`, `E2`, 또는 `INT Lv.2·3`(오픈월드 해금 대상은 `가` 수준 전용)을 실행한다.
  2. 상단 힌트 버튼을 누르지 않은 채, 약 먹기 빼기(`MORNING_SKIP_MEDS`)·무단결근 선택(`MORNING_NO_CONTACT`)·알람 꺼진 채 저장(`ALARM_SAVED_OFF`)·교통카드 없이 나가기(`ENTRY_LEFT_ESSENTIAL`)·방해 물건 챙기기를 여러 번 제출해 `"약은 꼭 먹어야 해요."`, `"교통카드, 휴대폰을 봐요."` 같은 교정 피드백을 받은 뒤 정답으로 고쳐 마친다.
- **화면에 나오는 말과 실제**:
  - **실제**: 학생은 치명적 오류를 여러 번 제출했고, 시뮬레이터가 그때마다 무엇이 틀렸는지 말로 알려 준 뒤에야 고쳤다.
  - **화면·말·점수**: `가` 수준에서는 `applyWrong`이 `hints`를 올리지 않으므로 `done && hints === 0 && !revealed` 조건에 걸려 `fromCard`·`fromAlarm`·`fromBag`·`fromMorning`·`fromWeatherApp`·`fromEntryItems`가 **모든 `critical`·`task` 오류를 건너뛰고 `allowed(*_SELF_FIXED)`로 덮어쓴다**. 결과 화면은 **별 3개·`"실수 없이 해냈어요!"`**를 띄우고, `INT Lv.2·3`에서는 오픈월드 해금용 무오류 판으로도 인정된다.
- **고치는 방법 한 줄**: `SUBMIT`·`SAVE`·`LEAVE_HOME`·`SEND_MESSAGE` 제출 뒤 게임의 오답 피드백을 받고 고친 것은 `selfCorrected`로 퉁치지 말고(`ContactScene`처럼 제출 전 변경만 자기 교정), 발생한 `critical`·`task` 오류를 `가` 수준에서도 그대로 채점한다.

---

### 4. `WalkScene`에서 늦어진 시간이 `BusStopScene` 시작과 동시에 계획 시각으로 되감김 (`stop-relocated`는 버스 추가 3분도 빠짐)
- **파일:줄번호**: [App.jsx](file:///C:/Users/user/Projects/AI-Commute-Simulator-v3/src/App.jsx#L321), [App.jsx](file:///C:/Users/user/Projects/AI-Commute-Simulator-v3/src/App.jsx#L845) / [busStop.js](file:///C:/Users/user/Projects/AI-Commute-Simulator-v3/src/engine/sceneMachines/busStop.js#L24) / [routes.js](file:///C:/Users/user/Projects/AI-Commute-Simulator-v3/src/data/world/routes.js#L29), [routes.js](file:///C:/Users/user/Projects/AI-Commute-Simulator-v3/src/data/world/routes.js#L40)
- **어떻게 하면 생기는지**:
  1. `INT Lv.2·3`(공사·정류장 이동·반대편 정류장) 또는 오픈월드에서 `WalkScene`을 진행한다.
  2. 반대편 정류장에 들르거나, 공사로 돌아가거나, 임시 정류장까지 더 걷거나, 신호를 여러 번 기다려 `WalkScene` 종료 시각이 `plan.atStop`보다 훨씬 늦어진다(예: 계획 `8:20` → 실제 도착 `8:32`).
  3. 바로 이어지는 `BusStopScene`에 진입한다.
- **화면에 나오는 말과 실제**:
  - **실제**: 정류장에 `8:32`에 도착해 `8:23` 계획 버스를 놓쳤어야 한다. 또 `stop-relocated`로 `햇살동주민센터(community-center-a)`에서 타면 실제 버스 탑승 시간이 `햇살아파트`보다 **3분 더 길다**.
  - **화면·말·시계**: `App.jsx:321`과 `initBusStop`이 앞 `WalkScene`의 `clock`을 무시하고 **`run.plan.atStop + lateStartMin`(`8:20`)으로 시계를 거꾸로 되돌리며**, 원래 `8:23` 버스가 그대로 온다. 그 결과 `INT`에서 공사·정류장 이동으로 늦어져도 `clockLate`가 음수가 되어 연락 장면이 **`"오늘은 안 늦어요"`**라고 하고, 오픈월드에서도 걷기 지각이 전부 사라져 **`"딱 맞게 왔어요!"`**가 된다. (`App.jsx:845`의 `clockLate`도 `run.plan.ride`만 더해 임시 정류장 추가 3분을 빠뜨린다.)
- **고치는 방법 한 줄**: `BusStopScene`에 직전 `walk` 요약의 `clock`을 초기 시각으로 넘기고 그 시각 이전 버스는 큐에서 지나간 것으로 처리(필요 시 다음 배차 생성)하며, `stop-relocated`일 때 `clockLate`에 실제 탑승 정류장 기준 `rideMinutes`를 사용한다.

---

### 5. 이미 고친 `lateWhy` 및 만원 버스·전광판 고장의 남은 빈틈
- **파일:줄번호**: [contact.js](file:///C:/Users/user/Projects/AI-Commute-Simulator-v3/src/engine/contact.js#L18), [contact.js](file:///C:/Users/user/Projects/AI-Commute-Simulator-v3/src/engine/contact.js#L33-L36), [contact.js](file:///C:/Users/user/Projects/AI-Commute-Simulator-v3/src/engine/contact.js#L49-L53), [contact.js](file:///C:/Users/user/Projects/AI-Commute-Simulator-v3/src/engine/contact.js#L159-L163) / [BusStopScene.jsx](file:///C:/Users/user/Projects/AI-Commute-Simulator-v3/src/scenes/busStop/BusStopScene.jsx#L290) / [busStop.js](file:///C:/Users/user/Projects/AI-Commute-Simulator-v3/src/engine/sceneMachines/busStop.js#L114-L118), [busStop.js](file:///C:/Users/user/Projects/AI-Commute-Simulator-v3/src/engine/sceneMachines/busStop.js#L131-L135)
- **어떻게 하면 생기는지**:
  - **(a) 전광판 고장(`bit-broken`) + 버스 실수**: `E4 Lv.3`·`INT Lv.2·3`에서 `bit-broken`이 뽑힌 판에 학생이 다른 버스를 타거나 버스를 놓쳐 늦은 뒤 `ContactScene`에 들어간다.
  - **(b) 만원 버스(`crowded-bus`)를 안 타 보고 보냄/시간 초과**: `E4 Lv.3`·`E8 Lv.2`·`INT Lv.2·3`에서 만원 버스가 정류장에 왔을 때 학생이 `'타요'` 대신 `'보내요'`를 누르거나 정차 시간이 끝나 지나간 뒤 다음 버스를 타고 `ContactScene`에 들어간다.
- **화면에 나오는 말과 실제**:
  - **(a)**: `lateHits`가 `minutes > 0`인 사건만 걸러 `INCIDENT_LATE['bit-broken']`(`minutes: 0`)이 `lateWhy`의 **`alsoTrue`에서 빠진다**. 그런데 `REASON_PHRASES`에는 `'전광판 고장': '버스 시간을 확인하느라'`가 들어 있어, 전광판이 실제로 고장 났던 판에서 **`"버스 시간을 확인하느라"`가 오답 보기로 출제**될 수 있다.
  - **(b)**: `<Crowd />` 그림은 `s.phase === 'crowdedFull'`(학생이 `'타요'`를 누른 뒤)에만 그려져, 버스가 오고 서 있는 동안엔 일반 빈 버스와 겉모습이 똑같다. `'보내요'`나 시간 초과로 넘기면 `crowdedFull` 안내도 안 뜨고 `missedTarget`도 기록되지 않아 학생은 만원 버스인지 전혀 몰랐는데, `lateWhy`는 `stop.missedTarget === 0`이므로 **`"버스가 만원이라 다음 차를 타서"`**를 유일한 정답으로 낸다.
- **고치는 방법 한 줄**: `lateWhy`의 `alsoTrue`에는 `minutes === 0`이라도 실제 발생한 사건(`INCIDENT_LATE[id]?.reason`)을 모두 포함하고, `BusStopScene`은 `bus?.crowded`이면 다가오기·정차 중에도 `<Crowd />`를 표시하며 `lateWhy`는 `stop.crowdedTried > 0`일 때만 `'만원 버스'`를 주된 까닭으로 삼는다.

---

### 6. 버스 안 강제 정차(종점·지나침) 때 "그냥 지나가요"라고 말한 직후 문이 열리고, 종점 회사는 0점(`forcedStop`)인데 "잘 내렸어요!"라고 칭찬함
- **파일:줄번호**: [BusRideScene.jsx](file:///C:/Users/user/Projects/AI-Commute-Simulator-v3/src/scenes/busRide/BusRideScene.jsx#L171), [BusRideScene.jsx](file:///C:/Users/user/Projects/AI-Commute-Simulator-v3/src/scenes/busRide/BusRideScene.jsx#L179), [BusRideScene.jsx](file:///C:/Users/user/Projects/AI-Commute-Simulator-v3/src/scenes/busRide/BusRideScene.jsx#L218), [BusRideScene.jsx](file:///C:/Users/user/Projects/AI-Commute-Simulator-v3/src/scenes/busRide/BusRideScene.jsx#L267-L273), [BusRideScene.jsx](file:///C:/Users/user/Projects/AI-Commute-Simulator-v3/src/scenes/busRide/BusRideScene.jsx#L321) / [busRide.js](file:///C:/Users/user/Projects/AI-Commute-Simulator-v3/src/engine/sceneMachines/busRide.js#L70-L79), [busRide.js](file:///C:/Users/user/Projects/AI-Commute-Simulator-v3/src/engine/sceneMachines/busRide.js#L97) / [scoring.js](file:///C:/Users/user/Projects/AI-Commute-Simulator-v3/src/engine/scoring.js#L54)
- **어떻게 하면 생기는지**:
  1. 종점이 내릴 곳인 회사(`초록 물류`→`햇살산업단지`, `반짝 청소`→`별빛역`)나, 내릴 곳에서 2정거장 지나 강제 정차되는 정류장까지 하차벨을 누르지 않는다.
  2. 버스가 감속(`arriving`)에 들어가고 1.8초 뒤 강제 정차(`doorsOpen`, `forced: 'terminal' | 'overshoot'`)가 된다.
  3. (지나침 강제 정차 상태에서) 힌트를 3번 누르거나, (종점 회사에서) 카드를 찍고 내린다.
- **화면에 나오는 말과 실제**:
  - **감속 시 음성 모순**: `stops`는 `true`라 버스가 멈추는 중인데 `!s.bell`만 검사해 **`"햇살산업단지. 벨을 안 눌러서 그냥 지나가요."`** / **`"○○, 지나가요."`**라고 말한 뒤, 1.8초 만에 문이 열리며 **`"종점이에요. 모두 내려 주세요."`** / **`"내릴 곳을 지났어요. 여기서 내려요."`**로 말을 바꾼다.
  - **종점 회사 칭찬·점수 모순**: 종점이 곧 `targetStopId`라 `status === 'arrived'`가 되어 결과 컷이 **`"잘 내렸어요!"`**라고 칭찬하지만, `fromBusRide`는 `forcedStop`으로 **치명적 오류(0점)**를 준다.
  - **강제 정차 힌트 모순**: `s.forced`일 때 화면에서 `'계속 타요'` 버튼이 숨겨지는데(`BusRideScene.jsx:321`), 3단계 힌트는 `onTarget`이 `false`라는 이유로 **`"내릴 곳이 아니에요. 계속 타요."`**라고 없는 버튼을 누르라고 한다.
- **고치는 방법 한 줄**: `BusRideScene.jsx:179`에서 `mustAlight`이면 `"지나가요"` 대신 정차 안내를 하고, `s.forced`일 때 결과 컷은 `"벨을 누르지 못했어요"`로, 3단계 힌트는 `"내려요"`로 분기한다.

---

### 7. `정류장 임시 이동(stop-relocated)` 걷기에서 임시 정류장으로 먼저 가면 "반대편 정류장 실수"로 감점하고 "길 건너편이에요"라고 거짓 안내
- **파일:줄번호**: [haessalDongRelocated.js](file:///C:/Users/user/Projects/AI-Commute-Simulator-v3/src/data/world/maps/haessalDongRelocated.js#L27-L32) / [WalkScene.jsx](file:///C:/Users/user/Projects/AI-Commute-Simulator-v3/src/scenes/walk/WalkScene.jsx#L98-L100), [WalkScene.jsx](file:///C:/Users/user/Projects/AI-Commute-Simulator-v3/src/scenes/walk/WalkScene.jsx#L397-L405)
- **어떻게 하면 생기는지**:
  1. `E8 Lv.3` 또는 `INT Lv.2·3`에서 `stop-relocated` 사건이 걸려 `haessalDongRelocated` 지도로 걷기를 시작한다.
  2. 원래 정류장(`stopA`)의 안내문을 보기 전에, 같은 남쪽 인도에 있는 실제 임시 정류장(`stopTemp`, `햇살동주민센터 · 중앙시장 방면`)으로 먼저 걸어간다(특히 `chooseSide: true`인 `INT Lv.2·3`에서는 목표 표시가 숨겨져 있어 표지판만 보고 이쪽으로 바로 가기 쉽다).
- **화면에 나오는 말과 실제**:
  - **실제**: `stopTemp`는 이번에 타야 할 **진짜 임시 정류장**이며 방향도 같은 **중앙시장 방면**(같은 인도)이다.
  - **화면·말·점수**: `beforeNotice`가 `true`라 `targetNode`가 `stopA`로 되어 있으므로, `reachNode`가 `stopTemp`를 `wrongStopVisits += 1`(`wrongSide` 오류 감점)으로 처리하고 비교 카드에 `햇살동주민센터(중앙시장 방면) ≠ 햇살아파트(중앙시장 방면)`을 띄우며, 나·다 수준에서는 **`"여기는 햇살동주민센터 정류장, 중앙시장 방면이에요. 중앙시장 방면 정류장은 길 건너편이에요."`**라고 사실과 반대되는 말을 한다.
- **고치는 방법 한 줄**: `reachNode`에서 `beforeNotice && id === map.places.stops[targetStopId]`이면 `wrongStopVisits`를 올리지 말고 안내문을 보여 주거나 바로 임시 정류장 도착으로 인정한다.

---

### 8. `INT Lv.3`의 미구현 사건 `shift-earlier`("오늘은 30분 일찍")와 `INT Lv.2·3`의 "비 오는 날 + 갑자기 비" 중복 모순
- **파일:줄번호**: [events.js](file:///C:/Users/user/Projects/AI-Commute-Simulator-v3/src/data/world/events.js#L47) / [practice.js](file:///C:/Users/user/Projects/AI-Commute-Simulator-v3/src/data/practice.js#L146), [practice.js](file:///C:/Users/user/Projects/AI-Commute-Simulator-v3/src/data/practice.js#L154) / [runBuilder.js](file:///C:/Users/user/Projects/AI-Commute-Simulator-v3/src/engine/runBuilder.js#L50-L52) / [incidents.js](file:///C:/Users/user/Projects/AI-Commute-Simulator-v3/src/engine/incidents.js#L187-L225) / [App.jsx](file:///C:/Users/user/Projects/AI-Commute-Simulator-v3/src/App.jsx#L421) / [briefing.js](file:///C:/Users/user/Projects/AI-Commute-Simulator-v3/src/data/briefing.js#L116) / [BusStopScene.jsx](file:///C:/Users/user/Projects/AI-Commute-Simulator-v3/src/scenes/busStop/BusStopScene.jsx#L172), [BusStopScene.jsx](file:///C:/Users/user/Projects/AI-Commute-Simulator-v3/src/scenes/busStop/BusStopScene.jsx#L247)
- **어떻게 하면 생기는지**:
  - **(a)** `INT Lv.3`(`order: 5`, `incidentPool` 미지정)을 시작해 `stageMin: 5`인 `'shift-earlier'`가 뽑힌다.
  - **(b)** `INT Lv.2·3`에서 날씨 `'rain'`과 사건 `'sudden-rain'`이 동시에 뽑힌다.
- **화면에 나오는 말과 실제**:
  - **(a)**: `shiftStartTime` 효과는 엔진·장면 어디에도 구현돼 있지 않아 출근 시각도 안 바뀌고 담당자 연락도 오지 않는데, `run.incidents.length > 0` 때문에 정류장 뒤 연락 장면이 끼어들어 안내 카드가 **`"오늘 출근길에 문제가 생겼어요."`**라고 말하고 연락 화면은 **`"오늘은 안 늦어요"`**라고 뜬다.
  - **(b)**: 아침 날씨 앱·현관부터 비가 오고 있었고 `BusStopScene`도 시작 순간부터 빗줄기(`run.weatherId === 'rain'`)가 내리고 있는데, 첫 버스가 지나가면 갑자기 **`"갑자기 비가 와요! 어떻게 할까요?"`**라고 묻는다.
- **고치는 방법 한 줄**: `runBuilder.js`에서 미구현 `shift-earlier`를 뽑지 않도록(`stageMin: 99` 등) 제외하고, `weatherId === 'rain'`일 때는 사건 풀에서 `'sudden-rain'`을 뺀다.

---

### 9. `다` 수준 근무 과제(`푸른 도서관`, `초록 물류`)에서 화면에 없는 '번호'·'스티커'를 보고 맞추라고 안내·오답 지적
- **파일:줄번호**: [workTasks.js](file:///C:/Users/user/Projects/AI-Commute-Simulator-v3/src/engine/workTasks.js#L225-L236), [workTasks.js](file:///C:/Users/user/Projects/AI-Commute-Simulator-v3/src/engine/workTasks.js#L285-L296) / [WorkplaceScenes.jsx](file:///C:/Users/user/Projects/AI-Commute-Simulator-v3/src/scenes/work/WorkplaceScenes.jsx#L99-L100), [WorkplaceScenes.jsx](file:///C:/Users/user/Projects/AI-Commute-Simulator-v3/src/scenes/work/WorkplaceScenes.jsx#L118-L119), [WorkplaceScenes.jsx](file:///C:/Users/user/Projects/AI-Commute-Simulator-v3/src/scenes/work/WorkplaceScenes.jsx#L153), [WorkplaceScenes.jsx](file:///C:/Users/user/Projects/AI-Commute-Simulator-v3/src/scenes/work/WorkplaceScenes.jsx#L171-L173)
- **어떻게 하면 생기는지**:
  1. `다` 수준 학생으로 `푸른 도서관`(도서 분류) 또는 `초록 물류`(배송 상자 분류) 일하기 장면을 시작한다.
  2. 잘못된 칸을 누르거나 1단계 힌트를 요청한다.
- **화면에 나오는 말과 실제**:
  - **`푸른 도서관` (`da`)**: 책장 칸에는 번호 범위가 아예 없고(`range: null`) 색깔 칸만 보이는데, 틀리면 **`"다른 칸이에요. 번호를 다시 봐요."`**, 힌트는 **`"책의 색과 번호를 봐요."`**라고 말한다.
  - **`초록 물류` (`da`)**: 놓을 칸이 지역 스티커 칸이 아니라 `'정상(✓)'`·`'확인(!)'` 두 칸뿐인데, 시작 안내가 **`"스티커가 같은 칸에 놓아요."`**, 오답 시 **`"스티커를 다시 봐요."`**, 힌트가 **`"상자의 스티커를 봐요."`**라고 말한다.
- **고치는 방법 한 줄**: `WorkplaceScenes.jsx`의 `HOW`·`WORK_MSG`·`hintLine`을 `s.level === 'da'`(도서관 `color` 기준, 물류 `정상/찌그러진 상자` 기준)에 맞게 문구를 분기한다.

---

### 10. 오픈월드 하루 정산의 말·일한 시간·시급·퇴근길 결과 모순
- **파일:줄번호**: [workLife.js](file:///C:/Users/user/Projects/AI-Commute-Simulator-v3/src/engine/workLife.js#L56-L85) / [openWorld.js](file:///C:/Users/user/Projects/AI-Commute-Simulator-v3/src/engine/openWorld.js#L235-L236), [openWorld.js](file:///C:/Users/user/Projects/AI-Commute-Simulator-v3/src/engine/openWorld.js#L260), [openWorld.js](file:///C:/Users/user/Projects/AI-Commute-Simulator-v3/src/engine/openWorld.js#L270-L277) / [homeTrip.js](file:///C:/Users/user/Projects/AI-Commute-Simulator-v3/src/engine/homeTrip.js#L94-L99) / [OpenWorldHub.jsx](file:///C:/Users/user/Projects/AI-Commute-Simulator-v3/src/scenes/openWorld/OpenWorldHub.jsx#L367), [OpenWorldHub.jsx](file:///C:/Users/user/Projects/AI-Commute-Simulator-v3/src/scenes/openWorld/OpenWorldHub.jsx#L391-L396), [OpenWorldHub.jsx](file:///C:/Users/user/Projects/AI-Commute-Simulator-v3/src/scenes/openWorld/OpenWorldHub.jsx#L412-L421), [OpenWorldHub.jsx](file:///C:/Users/user/Projects/AI-Commute-Simulator-v3/src/scenes/openWorld/OpenWorldHub.jsx#L434-L438), [OpenWorldHub.jsx](file:///C:/Users/user/Projects/AI-Commute-Simulator-v3/src/scenes/openWorld/OpenWorldHub.jsx#L458)
- **어떻게 하면 생기는지**:
  - **(a) 주급날 + 3번째 지각(해고) 동시 발생**: 경고 2번인 상태로 주 5일째 날에 지각한다. (또는 시급 상한 `최저임금+1,000원`에 닿은 상태에서 주급날 승급한다.)
  - **(b) 알람을 4시간 늦게 맞춰 240분 지각**: 오픈월드 `AlarmScene`에서 4시간 늦게 저장해 출근하면 `workedHours`가 `0`이 된다.
  - **(c) 퇴근길 버스 놓침**: 회사 퇴근길 `BusStopScene`에서 내 버스를 한 번 놓친 뒤(`missedTarget: 1`) 다음 버스를 타고 집 앞에서 내린다.
- **화면에 나오는 말과 실제**:
  - **(a)**: 주급 카드가 먼저 떠서 **`"다음 주부터 시급이 ○○원 올라요/내려가요"`**, 조건 충족 시 **`"축하해요! 정직원이 되었어요. 시급이 300원 올라요."`**까지 말한 바로 다음 화면에서 **`"일을 그만두게 됐어요"`**(해고, `job = null`)가 뜬다. 시급 상한에 걸려 `dw === 0`인 승급 날에도 주급 음성은 `"다음 주 시급은 그대로예요."`라는데 승급 칸은 `"시급이 300원 올라요."`라고 어긋난다.
  - **(b)**: 4시간 늦어 근무 시간이 끝났는데도 정상 출근·풀 근무(`"오늘 일을 다 했어요!"`)·정상 퇴근(`"오늘 하루도 수고 많으셨어요!"`)을 거친 뒤, 정산 제목은 **`"조금 늦었어요"`**, 일한 시간 칸은 **`"0시간"` + 별 3개(`"오늘 0시간 일했어요. 별 3개예요."`)**로 나오고 직무 기술 완료 횟수(+1)·레벨업까지 올라간다.
  - **(c)**: 퇴근길에 버스를 놓쳤는데 `evaluateHomeTrip`의 `ok`가 `missed`를 보지 않아(`rode && home && wrongBoards === 0`), 정산 카드가 ✓ 표시와 함께 **`"집 앞 정류장에서 잘 내렸어요"`**라고 말하고 `퇴근길 성공` 퀘스트·배지를 준다.
- **고치는 방법 한 줄**: 해고가 확정된 주급날은 승급·다음 주 시급 안내를 생략하고 승급 칸 금액은 실제 인상분(`wage2 - wage`)을 쓰며, `workedHours === 0`이면 제목·근무 표시를 지각 규모에 맞게 분기하고, `evaluateHomeTrip`의 `ok`와 `homeText`에 `missed === 0` 조건을 반영한다.

---

### 11. 장면 전환·이어하기에서 시계와 판(`runSpec`)이 어긋남 (퇴근길 아침 시계, 다라운드 1라운드 재실행, 하차 도보 시간 누락)
- **파일:줄번호**: [App.jsx](file:///C:/Users/user/Projects/AI-Commute-Simulator-v3/src/App.jsx#L297-L325), [App.jsx](file:///C:/Users/user/Projects/AI-Commute-Simulator-v3/src/App.jsx#L427), [App.jsx](file:///C:/Users/user/Projects/AI-Commute-Simulator-v3/src/App.jsx#L579-L599), [App.jsx](file:///C:/Users/user/Projects/AI-Commute-Simulator-v3/src/App.jsx#L747-L755) / [BusRideScene.jsx](file:///C:/Users/user/Projects/AI-Commute-Simulator-v3/src/scenes/busRide/BusRideScene.jsx#L264)
- **어떻게 하면 생기는지**:
  - **(a) 오픈월드 퇴근·이어하기**: 회사 근무를 마치고 `clockOut`→`homeSide`로 가거나, `homeSide`에서 나갔다 들어와 `'이어서 하기'`를 누른다.
  - **(b) 다라운드 연습 이어하기**: `E3`·`E4`·`E5`·`E6`(2~3라운드)에서 1라운드를 끝내고 `'1번째를 마쳤어요!'`(`roundCut`) 화면에서 나갔다 들어와 `'이어서 하기'`를 누른다.
  - **(c) 버스 일찍 내림/지나침 뒤 다음 장면**: `INT Lv.2`나 회사 동네 지도가 없는 오픈월드 회사에서 정류장을 잘못 내려(`+6~16분` 추가) 다음 장면(`clockIn` 등)으로 넘어가거나 이어하기 한다.
- **화면에 나오는 말과 실제**:
  - **(a)**: `clockOut`과 `homeSide` 진입 시 `gameClock`을 갱신하지 않아, 4시간 일하고 `"집에 갈 시간이에요"`라고 하는 동안 HUD 시계가 **아침 출근 시각(`8:42 · 출근 9:00`)** 그대로 멈춰 있다가 `busStop`에서 갑자기 `13:03`으로 뛴다. `homeSide` 이어하기에서도 저장된 `resumeCp.clock`이 아침 시각(non-null)이라 `App.jsx:598`의 `resumeCp.clock ?? cpRun.plan.atStop` 폴백이 동작하지 않고 아침 시각이 그대로 복원된다.
  - **(b)**: `App.jsx:427`의 `saveCheckpoint`가 `enterScene`에서 2라운드 새 `run`을 만들기 **전**에 실행되어 1라운드의 `runSpec`과 `gameClock`이 저장된다. 이어하기 시 2라운드가 새 판이 아니라 **1라운드와 같은 출근 시각·버스 순서·종료 시계**로 다시 돈다.
  - **(c)**: `BusRideScene.jsx:264`는 도보 시간을 더한 `clock: s.clock + add`를 `onFinish`로 넘기지만 `App.jsx:747-755`가 `setGameClock(summary.clock)`을 부르지 않아, 다음 장면 HUD 시계와 체크포인트에 추가 도보 시간(+6~16분)이 빠진다.
- **고치는 방법 한 줄**: `enterScene`에서 `clockOut`/`homeSide` 진입 시 퇴근 시각으로 `gameClock`을 맞추고, 새 라운드 `buildRun` 뒤에 체크포인트를 저장하며, `BusRideScene` `onFinish`에서 `setGameClock(summary.clock)`을 반영하고 이어하기에서 `cpRun !== resumeCp.runSpec`이면 `cpRun.plan.leaveHome`/`atStop`을 우선한다.

---

### 12. 도움을 받아 해낸 것을 별 3개 만점·메달·"혼자 했어요!"로 표시·칭찬함
- **파일:줄번호**: [scoring.js](file:///C:/Users/user/Projects/AI-Commute-Simulator-v3/src/engine/scoring.js#L107), [scoring.js](file:///C:/Users/user/Projects/AI-Commute-Simulator-v3/src/engine/scoring.js#L115) / [feedback.js](file:///C:/Users/user/Projects/AI-Commute-Simulator-v3/src/data/feedback.js#L76-L82) / [ResultScreen.jsx](file:///C:/Users/user/Projects/AI-Commute-Simulator-v3/src/scenes/result/ResultScreen.jsx#L31), [ResultScreen.jsx](file:///C:/Users/user/Projects/AI-Commute-Simulator-v3/src/scenes/result/ResultScreen.jsx#L49-L56) / [App.jsx](file:///C:/Users/user/Projects/AI-Commute-Simulator-v3/src/App.jsx#L194) / [coach.js](file:///C:/Users/user/Projects/AI-Commute-Simulator-v3/src/engine/coach.js#L88-L93)
- **어떻게 하면 생기는지**:
  - **(a) 3라운드 연습에서 1라운드 도움**: `E3 Lv.1·2` 또는 `E4 Lv.1·2`(3라운드)에서 1라운드에 힌트 1회·되묻기 1회·자동 촉구 1회·빨간불 자동 멈춤 1회 중 하나를 겪어 2점을 받고, 2·3라운드를 3점으로 마친다.
  - **(b) `처음 배우기(ORI)` 도움 사다리 1단계**: 내 차례에서 5~9초 동안 못 눌러 도움 사다리 1칸(`cued`: 화면 반짝임 + `"무슨 색이에요?"` / `"버스 앞 숫자를 봐요."` 등 음성 힌트)이 뜬 뒤 눌러 통과하고 결과 화면을 본다.
- **화면에 나오는 말과 실제**:
  - **(a)**: 1라운드에 도움을 받아 `errorFree: false`이고 라운드 표시도 `1↻ 2✓ 3✓`이며 끝 음성은 `"번호와 종점을 혼자 봐요"`라고 하는데, 평균 반올림 `Math.round((2 + 3 + 3) / 3) === 3` 때문에 **별 3개 중 3개(★★★)·`total: 100`·메달 그림·종이 가루**가 나오고 제목이 **`"다음 단계에 도전해 봐요"`**로 뜬다.
  - **(b)**: `helpOf`는 `cued`를 `"조금 도움(밝히기·말)"`으로 분류하지만 `ResultScreen.jsx:50`과 `App.jsx:194`가 `t.help === 'alone' || t.help === 'cued'`를 같은 취급해, 도움을 받은 단계에도 **별(★)**을 달고 누르면 **`"혼자 했어요!"`**라고 읽으며 강한 칭찬 애니메이션을 띄운다.
- **고치는 방법 한 줄**: 다라운드 평균이 3 미만이면 반올림으로 만점 3(및 `total === 100`·종이 가루)이 되지 않게 `Math.floor` 또는 `errorFree` 기준을 쓰고, `ORI` 결과·칭찬의 `alone` 판정에서 `'cued'`를 제외해 `'alone'`만 `"혼자 했어요!"`로 표시한다.
