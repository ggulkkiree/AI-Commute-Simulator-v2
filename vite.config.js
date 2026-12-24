import { readdirSync } from 'node:fs';
import { defineConfig } from 'vite';

// 미리 받아 둘 작은 그림의 이름: 폴더에 있는 것을 그대로 (그림을 더하면 저절로 들어감) → src/ui/preload.js
const SMALL_PICS = ['images/cards', 'town/map', 'images/items', 'images/people'].flatMap((dir) => readdirSync(new URL(`./public/${dir}/`, import.meta.url))
  .filter((name) => name.endsWith('.webp')).map((name) => `${dir}/${name}`));

export default defineConfig({
  define: { __SMALL_PICS__: JSON.stringify(SMALL_PICS) },
  esbuild: {
    jsx: 'automatic',
  },
});
