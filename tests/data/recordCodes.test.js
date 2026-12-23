import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { codeText } from '../../src/data/feedback.js';

// 선생님 기록 화면: 실수·도움 코드가 영어 그대로 보이지 않게 (예: CARD_WAKE_LATE)
const files = (dir) => readdirSync(dir).flatMap((f) => { const p = join(dir, f); return statSync(p).isDirectory() ? files(p) : /\.jsx?$/.test(f) ? [p] : []; });
const KO = /[가-힣]/;

test('기록에 남는 실수 코드는 모두 우리말이 있음', () => {
  const codes = new Set();
  for (const f of files('src')) {
    const t = readFileSync(f, 'utf8');
    for (const m of t.matchAll(/grade: (?:'(?:critical|task|allowed)'|[^,{}]{1,60}), code: '([^']+)'/g)) codes.add(m[1]);
    for (const m of t.matchAll(/\bE\('(?:critical|task|allowed)', ([^;]*?)\)\)/g)) for (const c of m[1].matchAll(/'([^']+)'/g)) codes.add(c[1]);
  }
  assert.ok(codes.size > 40, `찾은 코드 ${codes.size}개`);
  const bare = [...codes].filter((c) => !KO.test(codeText(c)));
  assert.deepEqual(bare, []);
});

test('도움 코드도 우리말로: 힌트와 정답 보여 줌을 나눠 적음', () => {
  assert.equal(codeText('hint:contact'), '연락할 사람 · 힌트');
  assert.equal(codeText('reveal:reason'), '늦은 까닭 · 정답을 보여 줌');
  assert.equal(codeText('greet:hint'), '인사 · 힌트');
  assert.equal(codeText('tidy:reveal'), '정리 순서 · 정답을 보여 줌');
  // 집 준비(E2)의 까닭은 붙여 쓴 말 그대로 보이지 않게
  const t = readFileSync('src/engine/homeE2.js', 'utf8');
  const why = new Set([...t.matchAll(/'([가-힣]+(?:기|답|도|족|택|락|흡))'/g)].map((m) => m[1]));
  assert.ok(why.size >= 14, [...why].join());
  for (const w of why) {
    assert.match(codeText(`되묻기:${w}`), / · 힌트$/, w);
    assert.match(codeText(`정답강조:${w}`), / · 정답을 보여 줌$/, w);
  }
});
