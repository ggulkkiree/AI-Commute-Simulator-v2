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
