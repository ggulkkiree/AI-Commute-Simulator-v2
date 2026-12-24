// 늦은 까닭과 시간 (회사에 연락하기, 연락 장면을 끼워 넣을지)
// 사건 → 늦는 이유(REASON_PHRASES 키)·늦는 시간(분). 0분이면 연락할 필요 없음
export const INCIDENT_LATE = Object.freeze({
  'bus-delay': { reason: '버스 지연', minutes: 15 },
  'bus-delay-short': { reason: '버스 지연', minutes: 10 },
  'bus-delay-long': { reason: '버스 지연', minutes: 25 },
  oversleep: { reason: '늦잠', minutes: 15 },
  'crowded-bus': { reason: '만원 버스', minutes: 10 },
  construction: { reason: '도로 공사', minutes: 5 },
  'stop-relocated': { reason: '정류장 이동', minutes: 10 },
  'card-low-balance': { reason: '잔액 부족', minutes: 5 },
  'bit-broken': { reason: '전광판 고장', minutes: 0 },
  'sudden-rain': { reason: '갑자기 비', minutes: 0 }, // 지붕 아래에서 기다려도 버스는 제시간 — 늦으면 게임 시계(clockLate)로
});
const lateHits = (incidents) => incidents.map((id) => INCIDENT_LATE[id]).filter((x) => x && x.minutes > 0); // 늦게 만들지 않는 사건(전광판 고장 등)은 이유가 아님 (M8 결과 검토 1-9)

export function lateFromIncidents(incidents = []) {
  const hit = lateHits(incidents);
  if (!hit.length) return { reason: '버스 지연', minutes: 0 };
  return hit.reduce((a, b) => (b.minutes > a.minutes ? b : a));
}

/**
 * 늦은 까닭 — 학생이 겪은 그대로 (사실과 다른 말을 정답으로 내지 않음, 2026-12-24)
 * 버스를 잘못 탔거나 놓쳤으면 그것이 까닭. 함께 일어난 다른 일도 맞는 말이므로 alsoTrue → 틀린 보기로 내지 않음
 * (늦게 만들지는 않은 일 — 전광판 고장처럼 — 도 있었던 일이므로 alsoTrue)
 * stop: 앞 정류장 장면의 결과 요약 (busStopSummary), walkLateMin: 정류장까지 걷다가 늦은 분
 */
export function lateWhy(incidents = [], stop = null, walkLateMin = 0) {
  const own = [stop?.wrongBoards > 0 && '다른 버스', stop?.missedTarget > 0 && '버스 놓침'].filter(Boolean);
  const worst = lateFromIncidents(incidents);
  const lost = walkLateMin > 0 ? ['길 헤맴'] : [];
  const reason = own[0] ?? (worst.minutes > 0 ? worst.reason : lost[0] ?? worst.reason);
  const happened = incidents.map((id) => INCIDENT_LATE[id]?.reason).filter(Boolean);
  return { reason, alsoTrue: [...new Set([...own, ...happened, ...lost])].filter((x) => x !== reason) };
}
