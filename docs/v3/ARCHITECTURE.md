# v3 앱 구조 (ARCHITECTURE)

> GOAL.md M0 "v3 앱의 새 폴더 구조 정하기"의 결과물. 기획서 14장(세계관)·15장(데이터 구조)을 코드 구조로 옮긴 것.

## 기본 방침

- **v3는 새로 짓는다.** v2 코드(`src/`, `tests/`)는 `legacy/v2/`로 옮겨 참고용으로만 두고 빌드·테스트에서 뺀다. v2 그림(`public/images/`)은 그대로 재사용한다.
- 기술: React 19 + Vite 7 (v2와 같음). Tailwind는 쓰지 않고 **CSS 변수 + CSS 모듈 없이 일반 CSS 파일**로 간다(시제품과 같은 방식, 의존성 최소화).
- **로직과 화면을 나눈다.** 규칙·계산은 `src/engine/`의 순수 함수로 두어 `node --test`로 화면 없이 검사한다.
- **내용은 데이터로.** 회사·정류장·노선·사건·단계는 `src/data/world/`에 두고, 코드는 이름(id)으로만 가리킨다.
- **같은 판을 다시 만들 수 있게.** 매판의 무작위(버스 순서, 날씨, 사건)는 **시드(seed) 기반 난수**로 만들고, 시드를 기록에 저장한다. 선생님이 "그 판"을 다시 재현할 수 있다.

## 폴더 구조

```
src/
  main.jsx                 앱 시작
  App.jsx                  화면 전환(라우팅 없이 상태 기반)
  data/
    world/                 ── 세계관 데이터 (기획서 14·15장)
      city.js              도시·구역
      stops.js             정류장 (id, 이름, 길의 어느 쪽, 지도 좌표)
      routes.js            버스 노선 (번호, 종류: 간선/지선, 양방향 정류장 순서, 구간 시간, 배차 간격)
      companies.js         회사 (가까운 정류장, 출근 시간 후보, 준비물, 담당자)
      people.js            인물 (AI 도우미, 기사님, 담당자 …)
      events.js            사건 요소 풀 (날씨, 늦잠, 지연, 만원, 공사 …) + 결과
      maps/                동네 지도 데이터 (길·인도·횡단보도·신호등·간판)
    stages.js              튜토리얼~5단계 정의 (회사 id, 직접 하는 결정 목록, 사건 뽑기 규칙, 거리 변수)
    rubric.js              루브릭 영역·채점 기준
    supportLevels.js       가/나/다 지원 설정
    index.js               데이터 묶음 + 검증(없는 id를 가리키면 오류)
  engine/                  ── 순수 로직 (테스트 대상)
    random.js              시드 난수, 섞기, 뽑기
    routes.js              종점·다음 정류장·반대 방향·구간 시간 계산
    clock.js               게임 시계 (분 단위, 실수 시 시간 경과)
    commutePlan.js         나의 아침 루틴 + 출근 시간 → 기상·출발 시각 (방식 A)
    runBuilder.js          단계 + 시드 → 이번 판 (출근 시간, 날씨, 버스 순서, 사건)
    decisions.js           결정 기록 (힌트·되묻기·강조·실수 이벤트)
    scoring.js             루브릭 자동 채점 (기획서 12-2), 별점
    cbm.js                 기초선·목표선·추세선·판단 규칙 (기획서 12-4)
    sceneMachines/         장면별 상태 전이 reducer (정류장, 버스 안, 걷기 …)
    records.js             기록 직렬화·검증·마이그레이션 (schemaVersion)
  storage/                 ── 기기 저장 (부수효과는 여기만)
    localStore.js          localStorage 어댑터 (나중에 IndexedDB로 교체 가능)
    backup.js              JSON 전체 백업/복원, CSV 내보내기
  ui/                      ── 공통 부품
    Stage.jsx              16:9 무대
    Hud.jsx                상단 바 (시계·내 카드·힌트·다시 듣기·설정)
    BigButton.jsx          큰 터치 버튼 (접근성 이름 필수)
    useSpeech.js           음성 안내 + 다시 듣기
    Spotlight.jsx          튜토리얼 스포트라이트
    CutScene.jsx           캐릭터 컷
    Modal.jsx
  scenes/                  ── 장면 (기획서의 결정 단위)
    home/                  출근 카드·알람, 날씨 앱, 현관 준비물
    walk/                  지도 걷기
    busStop/               정류장 (다가오는 버스, BIT, 교통카드)
    busRide/               버스 안 (전광판, 방송, 하차벨)
    result/                결과 (별·스티커)
  flow/
    StageRunner.jsx        단계 정의에 따라 장면을 순서대로 이어 붙임
  teacher/                 ── 선생님 기능
    Settings.jsx           학생·가나다·아침 루틴
    Records.jsx            기록함, 영역 그래프, CBM 그래프, CSV
    Editor.jsx             (M9) 정류장·버스·회사·단계 편집
  styles/
    tokens.css             색·글꼴·간격 변수
    base.css
tests/
  engine/*.test.js         엔진 단위 테스트 (node --test)
  data/*.test.js           데이터 무결성 테스트 (모든 id 연결 확인)
legacy/v2/                 v2 코드 보관 (빌드·테스트 제외)
public/
  images/                  v2 그림 재사용
  prototypes/              시제품
```

## 데이터 형식 원칙

- 데이터 파일은 **순수 JS 객체를 export**한다(JSON과 같은 모양, 주석 가능). 나중에 편집 화면(M9)에서 고친 내용은 기기 저장소에 "덮어쓰기"로 저장하고, 기본 데이터와 합쳐 쓴다.
- 모든 항목은 `id`(영문)와 화면에 보이는 `name`(한국어)을 따로 가진다. 실제 동네로 바꿀 때는 `name`만 바꾸면 된다.
- 노선은 `stops`(한 방향 순서)만 적고, 반대 방향·종점은 `engine/routes.js`가 계산한다.

## Antigravity 검토 반영 (M0, 2026-12-05)

검토 원문: [reviews/M0-architecture-review.md](./reviews/M0-architecture-review.md)

### 반영함
1. **노선은 상·하행을 따로 적는다.** `routes.js`는 `directions: { outbound: { headsign, stopIds }, inbound: { headsign, stopIds } }`. 길 건너편 정류장은 **서로 다른 정류장(id·좌표 다름)**이고 `pairStopId`로 짝을 잇는다. 대칭 노선만 헬퍼로 만든다. (위 "노선은 한 방향만" 원칙 폐기)
2. **정류장 필드 추가**: `arsId`(5자리 고유번호), `toward`(○○ 방면), `pairStopId`, `landmark`, `hasBit`(도착 안내 전광판 유무), `isCentralLane`(중앙차로, 선택).
3. **노선 필드 추가**: `busType`(간선/지선/광역/순환/마을 → 표준 색), 방향별 `headsign`, `firstBus`·`lastBus`, `headway: { peak, offPeak }`, `fare`·`transferEligible`, `announce`(TTS 발음 교정용 읽기).
4. **단계는 장면 시퀀스로.** `stages.js`는 `[{ scene: 'walk', from: 'home', to: 'stop:home-front' }, { scene: 'busStop', ... }, ...]`처럼 장면 배열 + 파라미터. 환승·마지막 도보·되돌아가기를 데이터로 구성 가능.
5. **사건은 선언적 효과 타입으로.** `events.js`의 효과는 정해진 종류만 쓴다: `requireItem`, `addMinutes`, `skipBus`(만원), `delayBus`, `relocateStop`, `speedFactor`, `blockPath`(공사). 장면은 이 효과 종류만 해석한다.
6. **`storage`는 엔진 밖으로.** `src/storage/`(localStorage 어댑터, 나중에 IndexedDB 교체 가능한 인터페이스). `engine/`에는 직렬화·검증·마이그레이션 순수 함수만.
7. **기록에 `schemaVersion` + 판 명세서(`RunSpec` 스냅샷) 저장.** 재현은 스냅샷으로 보장하고 시드는 생성·디버깅용. **JSON 전체 백업/복원**을 CSV와 함께 기본 기능으로.
8. **장면 진행은 순수 reducer로.** 버스 접근·하차벨 같은 초 단위 타이밍도 `engine/`의 상태 전이 함수로 두고, 화면은 시간 흐름(tick)만 넘긴다 → 테스트·일시정지·느리게 가능.
9. **CSS 이름 규칙**: 파일별 접두사 BEM(`.bus-ride__bell`). 공통 변수는 `styles/tokens.css`.
10. **그림 폴백**: 데이터 항목은 `imageKey`를 갖고, 없으면 카테고리 기본 그림(회사/정류장/인물 실루엣)을 쓴다.
11. **특수교육·태블릿 가드레일**
    - **교사 잠금**: 설정·기록함·편집기는 길게 누르기 + PIN으로만 진입.
    - `Stage.jsx`: 핀치 줌·스크롤 바운스·길게 눌러 저장 메뉴 막기. `BigButton.jsx`: 연타 방지(cooldown), 최소 터치 크기.
    - `useSpeech.js`: 속도 조절(0.7~1.0), **자막 항상 표시**, 녹음 오디오 폴백 인터페이스, iOS 첫 터치 후 재생.
    - **일시정지**와 타이밍 여유(보통/느리게/제한 없음) 설정.
    - 가/나/다와 별개의 **감각·접근성 설정**(애니메이션 줄이기, 고대비, 음성·효과음 볼륨).
    - **이어하기**: 판 진행 상태 체크포인트 저장.
    - **오프라인(PWA)**: 서비스 워커 캐싱, 홈 화면 추가, 가로 모드.

### 반영 안 함 / 보류
- **별·스티커 → 출근 도장·근태 달력으로 교체** 제안: 학생 보상 표현은 선생님이 "별·스티커"로 정한 결정이므로 바꾸지 않는다. 다만 표현을 데이터로 분리해 바꿀 수 있게 하고, "성인 학습자에게 출근 도장 표현은 어떤지"를 선생님 확인 필요로 올린다.
- **지도 도로 템플릿 방식**: 핵심 무대(햇살동)는 기획서 결정대로 넓은 손그림 지도로 만든다. 템플릿 조립은 M9(편집기로 새 회사 추가)에서 "새 지도 없이 회사 추가"용 보조 수단으로 검토한다.

## 테스트·빌드

- `npm test` → `node --test tests/` (엔진·데이터 테스트)
- `npm run build` → Vite 빌드
- 화면 확인은 개발 서버 + 브라우저 플레이로 한다.
