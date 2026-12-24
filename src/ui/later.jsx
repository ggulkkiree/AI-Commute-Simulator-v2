import { useEffect, useState } from 'react';

/**
 * 처음 여는 데 필요 없는 화면을 나중에 받아 옴 (첫 화면이 빨리 뜨게).
 * - 첫 화면이 뜬 뒤 미리 받아 두므로(Later.load), 학생이 그 화면에 갈 때는 이미 와 있음 → 빈 화면 없이 바로 그려짐
 * - 아직 못 받았으면 받는 대로 그림. 아예 못 받으면 SafeStage의 '다시 해요' 화면 → 누르면 다시 받아 봄
 */
export function later(fetchModule) {
  let Screen = null;
  let wait = null;
  const get = () => (wait ??= fetchModule().then((m) => { Screen = m.default; }, (e) => { wait = null; throw e; }));
  function Later(props) {
    const [, again] = useState(0);
    useEffect(() => {
      let on = true;
      if (!Screen) get().then(() => { if (on) again(1); }, (e) => { if (on) again(() => { throw e; }); });
      return () => { on = false; };
    }, []);
    return Screen ? <Screen {...props} /> : null;
  }
  /** 미리 받기. 실패해도 조용히 (그 화면에 갈 때 다시 받음) */
  Later.load = () => get().catch(() => {});
  return Later;
}
