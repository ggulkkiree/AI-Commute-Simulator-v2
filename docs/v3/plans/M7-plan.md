# M7 계획 — 집 준비(E1·E2) + 회사 찾아가기(E6)

GOAL M7 항목:
1. E1 전날 준비: 출근 안내 카드, 시간 계획 A/B/C(레벨별), 알람 맞추기, 가방 챙기기
2. E2 아침 준비: 기상, 날씨 앱, 현관 준비물(날씨 물품·회사 준비물·방해 물건)
3. E6 회사 찾아가기: 회사 동네 지도(햇살베이커리 앞 등) + 랜드마크, Lv.3 휴대폰 지도 앱·처음 가는 동네

바탕 자료(Antigravity 초안, 이번 회차에 검토):
- 장면 명세: reviews/task-e1e2-spec-answer.md (card A/B/C·alarm·bag·morning(늦잠)·weatherApp·entryItems, 음성 문구, 요약 필드, 채점 대응표, 그림 필요 목록, 엣지 케이스)
- 회사 동네 지도 2개: reviews/task-company-maps-answer.md (bakeryStreet·libraryStreet)

## 나누기 (Claude ↔ Antigravity 병렬)
- **Antigravity**: 순수 엔진 `src/engine/homeTasks.js` + 테스트 — 명세의 각 장면을 상태 기계(init/reducer/summary)로: card(A 보기 만들기·B 블록 검증·C 지도 앱 값), alarm, bag(가방 물건 풀 생성·검사), morning(늦잠 흐름), weatherApp, entryItems(날씨·회사 준비물·방해 물건). 채점 어댑터(fromCard 등)도 같은 파일에서 내보냄 → scoring.js ADAPTERS에 등록만.
- **Claude**: 화면(React 장면 6개), 실행기 연결(IMPLEMENTED_SCENES 확장 → E1·E2·INT Lv.2가 자동으로 열림), 회사 지도 검토·연결(E6: 출발 노드 alight, 목적지 company, 지도 검증기에 places.start/company 허용), 브라우저 확인.

## 순서
1. 회사 지도 2개 검토·연결(E6 Lv.1~2 열림) — 데이터만이라 바로
2. homeTasks 엔진 도착 → 테스트 통과 확인 → 장면 화면 card(A)·alarm·bag → E1 Lv.1
3. weatherApp·entryItems·morning → E2 Lv.1~3, 통합 Lv.2(카드 B·날씨·준비물·걷기 Lv.2·정류장·버스·출근 도장은 optional)
4. card B(타임라인)·C(지도 앱) → E1 Lv.2~3, E6 Lv.3

## 묻고 싶은 것 (계획 검토)
1. 명세 초안(아래 첨부 요약)에서 전공과 학생에게 어려운 부분, 현실과 다른 부분
2. 엔진/화면 분업 경계가 적절한가
3. E6 회사 지도: 버스에서 내린 뒤 회사까지 '정류장 이름 확인 → 랜드마크 → 간판'의 순서가 과제분석과 맞는가
