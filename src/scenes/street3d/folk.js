import { avatarUrl } from '../../ui/avatarArt.js';

// 길에서 만나는 이웃들 (꾸미기 부품으로 그림 — 우리 반 학생이 아님). 걷는 거리와 정류장이 함께 씀
const FOLK = [
  { skin: 'light', hair: 'bob', hairColor: 'black', top: 'navy', glasses: 'none' }, { skin: 'fair', hair: 'part', hairColor: 'darkBrown', top: 'gray', glasses: 'thin' }, { skin: 'medium', hair: 'curly', hairColor: 'black', top: 'green', glasses: 'none' },
  { skin: 'light', hair: 'long', hairColor: 'lightBrown', top: 'pink', glasses: 'none' }, { skin: 'fair', hair: 'short', hairColor: 'black', top: 'sky', glasses: 'round' }, { skin: 'tan', hair: 'pony', hairColor: 'darkBrown', top: 'beige', glasses: 'none' },
];
const PEOPLE = [...FOLK, FOLK[3], FOLK[1]];
const POSES = ['side1', 'side2', 'walk1', 'walk2', 'back1', 'back2'];
const drawn = new Map();
/** 그림을 작은 캔버스로 (한 번만) */
const draw = (a) => {
  const key = JSON.stringify(a);
  if (!drawn.has(key)) {
    drawn.set(key, Promise.all(POSES.map(async (p) => {
      const im = new Image(); im.src = avatarUrl(a, p); await im.decode();
      const c = document.createElement('canvas'); c.width = 210; c.height = 280; c.getContext('2d').drawImage(im, 0, 0, 210, 280);
      return [p, c];
    })).then(Object.fromEntries).catch((e) => { drawn.delete(key); throw e; }));
  }
  return drawn.get(key);
};

/** 동네가 보인 다음에 이웃들을 하나씩 불러냄 (이미 나온 만큼은 건너뜀). @returns 그만 부르기 */
export function callFolk(town) {
  let off = false;
  const t = setTimeout(async () => {
    try {
      for (let i = town.folks; i < PEOPLE.length; i += 1) {
        const art = await draw(PEOPLE[i]);
        if (off) return;
        town.crowd([art]);
        await new Promise((ok) => { setTimeout(ok, 120); });
      }
    } catch (e) { if (import.meta.env.DEV) console.error(e); }
  }, 500);
  return () => { off = true; clearTimeout(t); };
}
