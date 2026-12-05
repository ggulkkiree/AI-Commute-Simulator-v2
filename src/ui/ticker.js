// 매 프레임 호출 (requestAnimationFrame 우선, 프레임이 안 오면 타이머로 대신)
// 숨겨진 창·일부 웹뷰에서는 rAF가 멈춰서, 걷기 같은 움직임이 멈추지 않게 한다.
export function startTicker(cb, { fallbackMs = 50 } = {}) {
  let stopped = false;
  let raf = 0;
  let timer = 0;
  const run = () => {
    if (stopped) return;
    cancelAnimationFrame(raf);
    clearTimeout(timer);
    cb(performance.now());
    schedule();
  };
  const schedule = () => {
    if (stopped) return;
    raf = requestAnimationFrame(run);
    timer = setTimeout(run, fallbackMs);
  };
  schedule();
  return () => { stopped = true; cancelAnimationFrame(raf); clearTimeout(timer); };
}
