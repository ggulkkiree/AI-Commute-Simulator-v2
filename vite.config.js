import { cpSync, readdirSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vite';

const PUBLIC = fileURLToPath(new URL('./public', import.meta.url));

// 미리 받아 둘 작은 그림의 이름: 폴더에 있는 것을 그대로 (그림을 더하면 저절로 들어감) → src/ui/preload.js
const SMALL_PICS = ['images/cards', 'town/map', 'images/items', 'images/people'].flatMap((dir) => readdirSync(path.join(PUBLIC, dir))
  .filter((name) => name.endsWith('.webp')).map((name) => `${dir}/${name}`));

// 게임이 쓰지 않는 옛 그림·밑그림 (약 120MB): 저장소에는 그대로 두고 완성본에만 넣지 않음. 다시 쓰게 되면 여기서 빼기
// (src에서 쓰는 그림이 여기에 걸리면 tests/ui/shippedPics.test.js가 알려 줌)
const NOT_SHIPPED = [/^prototypes(\/|$)/, /^images\/(references|characters|mascot|start)(\/|$)/, /^images\/scenes\/(?!v4(\/|$))/, /^images\/scenes\/v4\/bus-inside\.webp$/];
/** public 안의 이 파일·폴더가 완성본에 들어가나 */
export const ships = (rel) => !NOT_SHIPPED.some((re) => re.test(rel));

/** public 폴더를 완성본으로 옮기되 위의 것은 뺌 */
const shipPublic = () => ({
  name: 'ship-public',
  apply: 'build',
  writeBundle({ dir }) {
    cpSync(PUBLIC, dir, { recursive: true, filter: (from) => ships(path.relative(PUBLIC, from).replaceAll('\\', '/')) });
  },
});

export default defineConfig({
  define: { __SMALL_PICS__: JSON.stringify(SMALL_PICS) },
  esbuild: {
    jsx: 'automatic',
  },
  build: { copyPublicDir: false },
  plugins: [shipPublic()],
});
