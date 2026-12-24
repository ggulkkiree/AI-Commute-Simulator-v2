// 다음에 나올 그림을 미리 불러 둠 (장면이 바뀔 때 빈 화면이 잠깐 보이지 않게)
const URL0 = import.meta.env?.BASE_URL ?? '/';
const kept = new Map();

export function preload(...paths) {
  if (typeof Image === 'undefined') return;
  for (const p of paths) {
    if (kept.has(p)) continue;
    const im = new Image();
    im.src = `${URL0}${p}`;
    kept.set(p, im); // 놓아 주면 브라우저가 불러오다 그만둘 수 있음
  }
}

/** 고르기 카드에 나오는 작은 그림을 모두 미리 (이름은 vite.config.js 가 폴더에서 읽음). 글을 못 읽는 학생에게는 그림이 전부라 빈 카드가 잠깐이라도 보이면 안 됨 */
export function preloadPics(names = typeof __SMALL_PICS__ === 'undefined' ? [] : __SMALL_PICS__, lanes = 4) {
  if (typeof Image === 'undefined') return;
  let at = 0;
  const next = () => { // 한 번에 몇 장씩만: 지금 화면에 필요한 그림이 먼저 오게
    while (at < names.length && kept.has(names[at])) at += 1;
    if (at >= names.length) return;
    const p = names[at];
    at += 1;
    const im = new Image();
    im.onload = next;
    im.onerror = next;
    im.src = `${URL0}${p}`;
    kept.set(p, im);
  };
  for (let i = 0; i < lanes; i += 1) next();
}
