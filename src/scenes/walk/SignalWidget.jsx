// 큰 보행 신호등 위젯 (M4 검토: 횡단보도에 다가가면 크게 보여 주기)
// items: [{ id, road, state: { phase, remain, walkRemain } }]
// 초록: 걷는 사람 + 건널 수 있는 남은 초 / 깜빡임: 걷는 사람 깜빡 + 남은 초 / 빨강: 서 있는 사람 (+ 1~2단계만 남은 초)
export default function SignalWidget({ items = [], showRed = true }) {
  if (!items.length) return null;
  return (
    <div className="signal-widget" aria-live="polite">
      {items.map(({ id, road, state }) => {
        const phase = state?.phase ?? 'red';
        const walkable = phase !== 'red';
        const sec = walkable ? Math.ceil(state.walkRemain) : showRed ? Math.ceil(state.remain) : null;
        const label = phase === 'green' ? '건너요' : phase === 'flash' ? '깜빡여요 · 새로 건너지 않아요' : '기다려요';
        return (
          <div key={id} className={`signal-widget__item is-${phase}`} role="status" aria-label={`${road} 건너는 신호: ${label}${sec ? `, ${sec}초` : ''}`}>
            <div className="signal-widget__head">
              <span className={`signal-widget__lamp is-red ${phase === 'red' ? 'is-on' : ''}`}>🧍</span>
              <span className={`signal-widget__lamp is-green ${walkable ? 'is-on' : ''} ${phase === 'flash' ? 'is-flash' : ''}`}>🚶</span>
            </div>
            <div className="signal-widget__info">
              <small>{road} 건너는 신호</small>
              <b>{label}</b>
            </div>
            {sec != null && <div className="signal-widget__sec">{sec}</div>}
          </div>
        );
      })}
    </div>
  );
}
