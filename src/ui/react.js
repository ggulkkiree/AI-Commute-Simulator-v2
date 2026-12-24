// 내 캐릭터가 고른 것에 반응함 (2026-12-25 '파는 게임처럼'): 맞으면 폴짝, 아니면 갸웃
// 장면마다 따로 만들지 않고, 화면에 서 있는 캐릭터를 찾아 한 번 움직임. '움직임 줄이기'면 가만히
const ME = '.room__me, .street-me__body, .cut__who';
const HOP = [{ transform: 'translateY(0) scale(1.05, .94)' }, { transform: 'translateY(-8.5%) scale(.97, 1.04)', offset: .4 }, { transform: 'translateY(0) scale(1.04, .955)', offset: .74 }, { transform: 'translateY(0) scale(1, 1)' }];
const TILT = [{ transform: 'rotate(0)' }, { transform: 'rotate(-2.6deg) translateX(-1%)', offset: .22 }, { transform: 'rotate(2.4deg) translateX(1%)', offset: .52 }, { transform: 'rotate(-1.1deg)', offset: .78 }, { transform: 'rotate(0)' }];

let last = 0;
export function meReact(ok) {
  if (typeof document === 'undefined' || typeof matchMedia !== 'function') return;
  const el = [...document.querySelectorAll(ME)].at(-1);
  if (!el?.animate || el.closest('.stage--reduce-motion') || matchMedia('(prefers-reduced-motion: reduce)').matches || performance.now() - last < 350) return; // 카드와 장면이 함께 부르면 한 번만
  last = performance.now(); el.animate(ok ? HOP : TILT, { duration: ok ? 520 : 560, easing: 'ease-out', composite: 'add' });
}
