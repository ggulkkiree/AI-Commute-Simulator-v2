import test from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';

// 화면 파일에서 쓰는 부품(<Name>)과 훅(useName)은 불러왔거나 그 파일 안에 있어야 함.
// 빠지면 빌드는 되지만 그 화면이 뜨는 순간 게임이 멈춤 (2026-12-24: 늦잠 날 회사에 보낼 말 고르기의 '보내기')
const root = new URL('../../src/', import.meta.url);
const files = readdirSync(root, { recursive: true }).map((f) => String(f).replaceAll('\\', '/')).filter((f) => f.endsWith('.jsx'));
const codeOf = (f) => readFileSync(new URL(f, root), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '');

test('화면에서 쓰는 부품은 모두 불러왔음', () => {
  assert.ok(files.length > 30);
  const missing = [];
  for (const f of files) {
    const code = codeOf(f);
    for (const name of new Set([...code.matchAll(/<([A-Z]\w*)/g)].map((m) => m[1]))) {
      if (!new RegExp(`(?<!</?)\\b${name}\\b`).test(code)) missing.push(`${f}: <${name}>`);
    }
    for (const name of new Set([...code.matchAll(/\b(use[A-Z]\w*)\(/g)].map((m) => m[1]))) {
      if (!new RegExp(`function\\s+${name}\\b|\\b${name}\\b(?!\\s*\\()`).test(code)) missing.push(`${f}: ${name}()`);
    }
  }
  assert.deepEqual(missing, []);
});
