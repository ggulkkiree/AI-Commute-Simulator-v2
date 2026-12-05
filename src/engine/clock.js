// 게임 시계: 분 단위 정수(하루 중 몇 분째)로 다룬다. 485 ↔ '08:05'

export function parseTime(hhmm) {
  const m = /^(\d{1,2}):(\d{2})$/.exec(String(hhmm ?? ''));
  if (!m) throw new Error(`시각 형식 오류: '${hhmm}'`);
  const h = Number(m[1]);
  const min = Number(m[2]);
  if (h > 23 || min > 59) throw new Error(`시각 범위 오류: '${hhmm}'`);
  return h * 60 + min;
}

export function formatTime(minuteOfDay) {
  const t = ((Math.round(minuteOfDay) % 1440) + 1440) % 1440;
  return `${String(Math.floor(t / 60)).padStart(2, '0')}:${String(t % 60).padStart(2, '0')}`;
}

/** 화면용 짧은 표기: '8:05' (앞자리 0 없음) */
export function formatClock(minuteOfDay) {
  const s = formatTime(minuteOfDay);
  return s.startsWith('0') ? s.slice(1) : s;
}
