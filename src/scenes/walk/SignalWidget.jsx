// 큰 보행 신호등 위젯 (M4 검토: 횡단보도에 다가가면 크게 보여 주기)
// items: [{ id, road, arrow, state: { phase, remain, walkRemain } }]
// M4 결과 검토 반영:
//  - 행동 지시를 단순하게: 초록 = "건너요"(새로 출발할 수 있는 남은 초) / 깜빡임 = 노란 카드 "멈춰요 · 다음 초록불" / 빨강 = "기다려요"
//    (초록일 때 깜빡임까지 합친 초를 보여 주면 '아직 6초나 남았네' 하고 출발했다가 깜빡임에 걸림)
//  - 이모지 대신 실제 보행 신호등 같은 단색 실루엣 (서 있는 사람 / 걷는 사람)
//  - 건너는 방향 화살표로 지도 위 횡단보도와 짝짓기
export function Standing() {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="4" r="2.6" /><path d="M8.6 8h6.8l.8 7h-2.2l-.6 7h-2.8l-.6-7H7.8z" /></svg>
  );
}
export function Walking() {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="13" cy="3.8" r="2.5" /><path d="M11 7.5l3.2.4 2.4 3.6 2.6 1-.8 1.9-3.4-1.3-1-1.4-.8 3.3 2.6 2.9.6 5h-2.4l-.6-3.9-2.6-2.5-1.2 3.6-3.4 2.8-1.5-1.8 2.8-2.4 1.6-6.1-1.8 1-.9 3H4.7l1.3-4.6z" /></svg>
  );
}

export default function SignalWidget({ items = [], showRed = true }) {
  if (!items.length) return null;
  return (
    <div className="signal-widget" aria-live="polite">
      {items.map(({ id, road, arrow, state }) => {
        const phase = state?.phase ?? 'red';
        const sec = phase === 'red' ? (showRed ? Math.ceil(state.remain) : null) : Math.ceil(state.remain);
        const label = phase === 'green' ? '건너요' : phase === 'flash' ? '멈춰요 · 다음 초록불' : '기다려요';
        return (
          <div key={id} className={`signal-widget__item is-${phase}`} role="status" aria-label={`${road} 건너는 신호 ${arrow ?? ''}: ${label}${sec ? `, ${sec}초` : ''}`}>
            <div className="signal-widget__head">
              <span className={`signal-widget__lamp is-red ${phase === 'red' ? 'is-on' : ''}`}><Standing /></span>
              <span className={`signal-widget__lamp is-green ${phase !== 'red' ? 'is-on' : ''} ${phase === 'flash' ? 'is-flash' : ''}`}><Walking /></span>
            </div>
            <div className="signal-widget__info">
              <small><span className="signal-widget__arrow">{arrow}</span> {road} 건너기</small>
              <b>{label}</b>
            </div>
            {sec != null && <div className="signal-widget__sec">{sec}</div>}
          </div>
        );
      })}
    </div>
  );
}
