// 다시 만나는 사람들 (기획서 14-5)
export const people = [
  { id: 'ai-guide', name: 'AI 도우미', role: 'guide', imageKey: 'mascot' },
  { id: 'bus-driver', name: '버스 기사님', role: 'driver', imageKey: 'person-default',
    lines: { askRoute: '네, 이 버스 {headsign} 가요.', askRouteNo: '아니요, 이 버스는 {headsign} 가요. 길 건너편에서 타세요.' } },
  { id: 'bakery-manager', name: '김 팀장님', role: 'manager', companyId: 'sunshine-bakery', phone: '010-0000-1001', imageKey: 'person-default' },
  { id: 'library-manager', name: '이 주무관님', role: 'manager', companyId: 'blue-library', phone: '010-0000-1002', imageKey: 'person-default' },
  { id: 'cafe-manager', name: '박 매니저님', role: 'manager', companyId: 'byeolbit-cafe', phone: '010-0000-1003', imageKey: 'person-default' },
  { id: 'logistics-manager', name: '최 반장님', role: 'manager', companyId: 'green-logistics', phone: '010-0000-1004', imageKey: 'person-default' },
  { id: 'mart-manager', name: '윤 점장님', role: 'manager', companyId: 'haessal-mart', phone: '010-0000-1006', imageKey: 'person-default' },
  { id: 'laundry-manager', name: '한 실장님', role: 'manager', companyId: 'pogeun-laundry', phone: '010-0000-1007', imageKey: 'person-default' },
  { id: 'clean-manager', name: '오 반장님', role: 'manager', companyId: 'banjjak-clean', phone: '010-0000-1008', imageKey: 'person-default' },
  { id: 'center-teacher', name: '정 상담사님', role: 'manager', companyId: 'job-center', phone: '010-0000-1005', imageKey: 'person-default' },
  { id: 'store-clerk', name: '편의점 직원', role: 'clerk', imageKey: 'person-default' },
];
