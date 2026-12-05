// 루브릭 (기획서 12-2). 시뮬레이터 안의 도움만으로 자동 채점한다.
export const rubric = {
  areas: [
    { id: 'time', no: 1, name: '시간 계획' },
    { id: 'prep', no: 2, name: '외출 준비' },
    { id: 'walk', no: 3, name: '길 찾기·보행 안전' },
    { id: 'board', no: 4, name: '버스 타기' },
    { id: 'alight', no: 5, name: '버스 내리기' },
    { id: 'problem', no: 6, name: '문제 해결·연락' },
    { id: 'work', no: 7, name: '직장 예절·직무' }, // M5: 하위 환경 E7(출근해서 일하기)·오픈월드 근무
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
