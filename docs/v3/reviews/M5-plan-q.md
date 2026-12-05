# M5 계획 검토 요청

배경: 특수교육대상 전공과(성인) 학생용 출근 시뮬레이터 v3, 태블릿 터치, 한 판 약 5분, React 순수 함수 엔진 + 장면. 이미 있는 것: 정류장·버스 안·걷기 장면(상태 기계와 요약), 판 생성기 buildRun(단계 → RunSpec), 학생 기록 저장소(localStorage, schemaVersion 1, 백업), 선생님 설정 화면, 루브릭 데이터(아래).

## 현재 루브릭 데이터
```js
// 루브릭 (기획서 12-2). 시뮬레이터 안의 도움만으로 자동 채점한다.
export const rubric = {
  areas: [
    { id: 'time', no: 1, name: '시간 계획' },
    { id: 'prep', no: 2, name: '외출 준비' },
    { id: 'walk', no: 3, name: '길 찾기·보행 안전' },
    { id: 'board', no: 4, name: '버스 타기' },
    { id: 'alight', no: 5, name: '버스 내리기' },
    { id: 'problem', no: 6, name: '문제 해결·연락' },
  ],
  levels: [
    { score: 3, rule: 'noHelp', label: '시뮬레이터 도움 없이 한 번에 정확하게 수행' },
    { score: 2, rule: 'hintOrAsk', label: '힌트나 되묻기가 1번 나온 뒤 정확하게 수행' },
    { score: 1, rule: 'revealed', label: '정답 위치 강조 같은 직접 안내가 나온 뒤 수행' },
    { score: 0, rule: 'failed', label: '수행하지 못함, 또는 잘못된 결과' },
  ],
  // 학생 결과 화면 표현 (선생님 확인 필요: 성인 학습자용 표현으로 바꿀 수 있게 데이터로 분리)
  reward: { kind: 'stars', max: 3 },
};

```

# M5 계획 — 새 연습 틀 (환경·레벨·채점·오늘 연습·결과)

GOAL M5 항목:
1. 데이터: `stages.js` → 환경(E1~E8)·레벨·통합 단계·오리엔테이션 구조 + 무결성 검사, 기획서에 새 구조 반영
2. 오류 3등급 기록 + 루브릭 자동 채점 엔진
3. 선생님 '오늘 연습' 배정 + 학생 첫 화면(오늘의 연습 큰 버튼)
4. 결과 화면(별·스티커) + 선생님 요약 카드, 기록 저장

배경 결정(선생님): 하위 환경 8개 + 통합 단계, 오픈월드 전에는 모두 열려 있고 선생님이 골라 줌, 통합 단계 무오류 3회 → 오픈월드, 루브릭은 시뮬레이터가 자동 채점(선생님이 하나하나 체크하지 않음), 학생 결과는 별·스티커(표현은 데이터로 분리), CBM은 기본값 제안 + 선생님 수정. 재구성안 결정 8가지는 확정 전 추천안으로(누적 3회·기본 가 수준·통합 Lv.2·되묻기 후 수정은 무오류 아님·E1/E2 분리·학생 고르기는 토글·E7 직무 포함·CBM은 통합 단계 주 1회).

## 1. 데이터 `src/data/practice.js` (stages.js 대체)
```js
export const environments = [
  { id: 'E4', name: '정류장', icon: '🚏', rubricAreas: ['board'],
    taskAnalysis: ['정류장 표지에서 방면 확인', '도착 안내 전광판 보기', '버스 앞 번호·종점 확인', '맞는 버스면 타고 아니면 보내기', '앞문으로 타며 교통카드 찍기'],
    status: 'ready',            // ready | planned (아직 장면 없음 → 선생님 화면에 '준비 중')
    levels: {
      1: { title: '번호로 버스 고르기', companyId: 'sunshine-bakery', random: { startTime: true, weather: ['sunny'], incidents: 0, busPool: 'plain' }, street: { level: 1 },
           sequence: [{ scene: 'busStop', rubricArea: 'board', busCount: 3 }] },
      2: { title: '헷갈리는 번호·반대 방향', random: { ..., busPool: 'tricky', oppositeDirection: true }, sequence: [...] },
      3: { title: '전광판 고장·정류장 이동', random: { ..., incidents: 1, incidentPool: ['bit-broken', 'stop-moved'] }, ... },
    } },
  // E1 전날 준비(planned), E2 아침 준비(planned), E3 동네 걷기(ready: Lv.1 auto, Lv.2 self+길 건너편, Lv.3 차량·공사 planned),
  // E5 버스 안(ready), E6 회사 찾아가기(planned), E7 출근해서 일하기(planned), E8 돌발 대처(planned)
];
export const integration = { id: 'INT', name: '실전 출근', levels: { 1: {...sequence: card→walk→busStop→busRide→result}, 2: {...}, 3: {...} } };
export const orientation = { id: 'ORI', name: '오리엔테이션', guided: true, map: 'haessal-dong-tutorial', sequence: [...] };
export const unlockRule = { kind: 'integration', minLevel: 2, support: 'ga', passes: 3, mode: 'cumulative', distinctCompanies: 2 }; // 추천안
```
- `resolvePractice(world, { kind: 'env'|'integration'|'orientation', envId, level })` → 지금 `buildRun`이 받는 '단계 모양' 객체 `{ id: 'E4-L1', companyId, random, timePlan, street, contactRule, sequence }`로 펼침. `buildRun`은 stageId 대신 이 객체도 받게 함 → 기존 정류장·버스 안·걷기 장면 그대로 재사용.
- 아직 없는 장면(card·morning·weatherApp·entryItems·companyWalk·work·contact)은 시퀀스에 두되 실행기에서 '건너뜀'(M6~M8에서 채움). `status: 'planned'` 환경은 선생님 화면에서 고를 수 없게.
- 무결성 검사(validatePractice): 회사·버스 묶음·사건·지도 id 존재, 레벨 1~3 모두 있음, 시퀀스 scene 종류가 알려진 것, rubricArea가 루브릭에 있음, 통합 단계가 쓰는 장면이 환경들에 있음.
- dataVersion에 practice 포함(이어하기 호환).
- 기존 stages.js·stage1 '정류장 연습' 버튼은 새 구조로 옮긴 뒤 삭제.

## 2. 오류 3등급 + 자동 채점 `src/engine/scoring.js`
- 장면 요약(이미 있음)을 **표준 결과 이벤트**로 변환하는 어댑터:
  - busStop 요약 `{ boarded, errors, hints, asks, revealed, wrongBoards, missedTarget, restarts }`
  - busRide 요약 `{ status, trap, bellCorrect, wrongBells, selfCorrected, passedTarget, forced, hints, stopsFromTarget }`
  - walk 요약 `{ walked, optimal, detourRatio, wrongStopVisits, offPathHints, hintsUsed, signalViolations[], signalAutoStops, waitMinutes }`
- 오류 목록 `{ grade: 'critical'|'task'|'allowed'|'prompted', code, area, scene }`:
  - critical: 다른 버스 탑승(wrongBoards>0), 지나침/일찍 내림(status passed/early), 빨간불·깜빡임 진입 시도(signalViolations), 지각 확정 후 미연락(M8)
  - task: 맞는 버스 놓침(missedTarget), 반대편 정류장 방문 후 돌아옴(wrongStopVisits), 잘못 누른 벨을 안 고침, 교통카드 미태그(M6)
  - allowed: 확정 전 스스로 바꿈(busRide selfCorrected), 길 이탈 안내 1회 이하
  - prompted: '나' 되묻기 후 고침(asks>0이고 최종 정답), 정답 강조(revealed) 후 수행
- 영역 점수(기존 루브릭 0~3): 3=도움 없이 정확, 2=힌트·되묻기 1번 뒤 정확, 1=정답 강조 뒤 수행, 0=실패·critical. 영역에 여러 장면이 있으면 가장 낮은 점수.
- 판 점수 = 채점된 영역 점수 합 / (영역 수×3) × 100 (반올림). 채점 안 된 영역(그 판에 없는 장면)은 빼고 계산.
- `errorFree` = critical·task·prompted가 0 (allowed는 괜찮음). 통합 단계 + 기준 레벨·지원 수준이면 오픈월드 통과 횟수에 셈.
- 루브릭 영역: 기존 6개(time·prep·walk·board·alight·problem)에 **work(직장 예절·직무, E7)** 추가 → 7개. (재구성안의 R1~R6 이름은 쓰지 않고 선생님이 이미 본 영역 이름 유지, 대응표만 문서에)

## 3. 선생님 '오늘 연습' 배정 + 학생 첫 화면
- 학생 기록에 `assignment: { kind, envId, level, companyId: 'random'|id, cbm: false }` (schemaVersion 1 그대로 기본값 채움 = 마이그레이션 함수에 추가).
- 선생님 설정 학생 탭에 '오늘 연습' 카드: 환경 8개 버튼(준비 중은 흐리게) + 통합 + 오리엔테이션, 레벨 1·2·3, CBM 측정 체크(통합 단계에서만). 3번 누르면 끝(10초 안).
- 학생 홈: 큰 버튼 "오늘의 연습: 🚏 정류장 · 레벨 1" + 작은 버튼(내 카드 보기). '내가 고르기' 토글(설정)이 켜져 있으면 아래에 환경 카드 목록.
- 홈의 임시 버튼(부품 확인·동네 지도·정류장 연습·걷기 연습)은 개발 메뉴로 숨김(?dev).

## 4. 실행기 + 결과 화면 + 기록
- `PracticeRunner`(App 안의 상태): resolvePractice → buildRun → 시퀀스의 장면을 차례로(walk → busStop → busRide), 장면마다 요약 모음, 이어하기 저장 지점은 기존대로.
- 결과 화면: 영역별 별(0~3, 데이터 reward.kind로 별/스티커/도장 바꿀 수 있게) + "잘한 점 1개·다음에 볼 점 1개" 문장(오류 코드별 문구 표), 다시 하기/홈으로.
- 선생님 요약 카드(설정 안 '기록' 탭의 최근 판): 날짜·연습·레벨·지원 수준·판 점수·영역 막대·오류 목록(등급 색)·무오류 여부.
- 기록 `history[]`: `{ at, kind, envId, level, support, seed, dataVersion, areaScores, total, errors, errorFree, cbm, durationSec }`, 학생당 최근 300판(오래된 것은 월별 요약으로 접기는 M9). 백업/복원에 포함.

## 테스트
- validatePractice(빠진 레벨·없는 회사 검출), resolvePractice가 기존 buildRun과 같은 RunSpec 모양을 만듦
- scoring: 장면 요약 → 오류 등급·영역 점수·판 점수·errorFree (정상/되묻기 후 고침/다른 버스/지나침/빨간불 위반/반대편 정류장)
- records: assignment·history 마이그레이션, 300판 자르기, 백업 포함
- 브라우저: 선생님 배정(E4 Lv.1) → 학생 홈 큰 버튼 → 정류장·(버스 안) → 결과 별 → 선생님 기록 카드

## 묻고 싶은 것
1. 오류 등급 분류(특히 반대편 정류장 방문을 task로, 길 이탈 안내를 allowed로)가 적절한가?
2. 영역 점수에서 여러 장면이 한 영역일 때 '가장 낮은 점수'가 맞나, 평균이 맞나?
3. 루브릭 영역을 기존 6개 + work로 두는 것과 재구성안 R1~R6으로 바꾸는 것 중 무엇이 CBM·교사 해석에 나은가?
4. 학생 첫 화면·선생님 배정 화면에서 빠진 것, 전공과 학생에게 어려운 점.
5. 데이터 구조의 빈틈(나중에 E1~E8 장면이 생길 때 다시 고치지 않으려면).


답은 '반드시 고칠 것 / 고치면 좋은 것 / 그대로 둘 것'으로 나누고, 묻고 싶은 것 5개에 각각 답해 주세요.