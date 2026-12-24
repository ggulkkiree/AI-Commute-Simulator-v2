// 완성본에서 뺀 그림을 게임이 찾지 않게 (vite.config.js)
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { ships } from '../../vite.config.js';

const files = (dir) => readdirSync(dir, { withFileTypes: true }).flatMap((x) => (x.isDirectory() ? files(`${dir}/${x.name}`) : /\.(jsx?|css)$/.test(x.name) ? [`${dir}/${x.name}`] : []));

// 진짜 폴더를 옮길 때처럼: 폴더가 걸리면 그 안의 것도 모두 빠짐
const walk = (rel) => readdirSync(`public/${rel}`, { withFileTypes: true }).flatMap((x) => { const p = rel ? `${rel}/${x.name}` : x.name; return !ships(p) ? [] : x.isDirectory() ? walk(p) : [p]; });
const shipped = new Set(walk(''));

test('게임 코드에 적힌 그림은 모두 있고, 완성본에도 들어감', () => {
  const lost = []; let n = 0;
  for (const f of files('src')) {
    for (const [, p] of readFileSync(f, 'utf8').matchAll(/['"`}(/]((?:images|town|avatars|wasm)\/[\w./-]+\.(?:webp|png|svg|json|wasm|glb))/g)) {
      n += 1;
      if (!existsSync(`public/${p}`) || !shipped.has(p)) lost.push(`${f}: ${p}`);
    }
  }
  assert.ok(n > 40, `찾은 그림 ${n}개`);
  assert.deepEqual(lost, []);
});

test('이름을 만들어 쓰는 폴더(카드·물건·사람·장면·동네)는 빼지 않음', () => {
  const lost = (dir) => readdirSync(`public/${dir}`, { withFileTypes: true }).filter((x) => x.isFile() && !shipped.has(`${dir}/${x.name}`)).map((x) => x.name);
  for (const dir of ['images/cards', 'images/items', 'images/people', 'images/haebot', 'town', 'town/map', 'town/front', 'voice/f1', 'avatars', 'wasm']) assert.deepEqual(lost(dir), [], dir);
  assert.deepEqual(lost('images/scenes/v4'), ['bus-inside.webp']);
  assert.ok(![...shipped].some((p) => /references|characters|prototypes/.test(p)));
});
